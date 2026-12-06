const express = require('express');
const { z } = require('zod');
const { pool, withTransaction } = require('../db');
const { HttpError } = require('../errors');
const { validate } = require('../validate');
const { requireAuth, requireAdmin } = require('../auth');

const router = express.Router();

// Make sure an :id in the URL is a positive whole number
function parseId(value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1) {
        throw new HttpError(400, 'BAD_ID', 'Id must be a positive whole number');
    }
    return id;
}

const newEvent = z.object({
    name: z.string().trim().min(1).max(200),
    venue: z.string().trim().max(200).optional(),
    starts_at: z.coerce.date(),
    capacity: z.number().int().min(1).max(100000),
});

const newBooking = z.object({
    quantity: z.number().int().min(1).max(10),
});

// Public: list upcoming events, soonest first, with pagination
router.get('/', async (req, res) => {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);
    const { rows } = await pool.query(
        `SELECT id, name, venue, starts_at, capacity, seats_available
     FROM events WHERE starts_at > now()
     ORDER BY starts_at ASC LIMIT $1 OFFSET $2`,
        [limit, (page - 1) * limit]
    );
    res.json({ page, limit, data: rows });
});

router.get('/:id', async (req, res) => {
    const { rows } = await pool.query(
        'SELECT id, name, venue, starts_at, capacity, seats_available FROM events WHERE id = $1',
        [parseId(req.params.id)]
    );
    if (rows.length === 0) throw new HttpError(404, 'NOT_FOUND', 'Event not found');
    res.json(rows[0]);
});

// Admin only: create an event
router.post('/', requireAuth, requireAdmin, validate(newEvent), async (req, res) => {
    const { name, venue, starts_at, capacity } = req.body;
    const { rows } = await pool.query(
        `INSERT INTO events (name, venue, starts_at, capacity, seats_available, created_by)
     VALUES ($1, $2, $3, $4, $4, $5) RETURNING *`,
        [name, venue || null, starts_at, capacity, req.user.id]
    );
    res.status(201).json(rows[0]);
});

router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM events WHERE id = $1', [parseId(req.params.id)]);
    if (rowCount === 0) throw new HttpError(404, 'NOT_FOUND', 'Event not found');
    res.status(204).end();
});

// Book seats. The conditional UPDATE is what stops overselling.
router.post('/:id/bookings', requireAuth, validate(newBooking), async (req, res) => {
    const { quantity } = req.body;
    const eventId = parseId(req.params.id);

    const booking = await withTransaction(async (client) => {
        // Takes seats only if enough remain. Postgres locks the row while doing it,
        // so two requests can never both take the last seat.
        const taken = await client.query(
            `UPDATE events SET seats_available = seats_available - $1
       WHERE id = $2 AND seats_available >= $1`,
            [quantity, eventId]
        );
        if (taken.rowCount === 0) {
            const exists = await client.query('SELECT 1 FROM events WHERE id = $1', [eventId]);
            if (exists.rowCount === 0) throw new HttpError(404, 'NOT_FOUND', 'Event not found');
            throw new HttpError(409, 'SOLD_OUT', 'Not enough seats left');
        }
        const { rows } = await client.query(
            `INSERT INTO bookings (user_id, event_id, quantity) VALUES ($1, $2, $3) RETURNING *`,
            [req.user.id, eventId, quantity]
        );
        return rows[0];
    });

    res.status(201).json(booking);
});

module.exports = router;

