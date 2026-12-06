const express = require('express');
const { pool, withTransaction } = require('../db');
const { HttpError } = require('../errors');
const { requireAuth } = require('../auth');

const router = express.Router();
router.use(requireAuth);

// My bookings
router.get('/', async (req, res) => {
    const { rows } = await pool.query(
        `SELECT b.id, b.quantity, b.status, b.created_at, e.name AS event_name, e.starts_at
     FROM bookings b JOIN events e ON e.id = b.event_id
     WHERE b.user_id = $1 ORDER BY b.created_at DESC`,
        [req.user.id]
    );
    res.json(rows);
});

// Cancel one of my bookings and give the seats back
router.delete('/:id', async (req, res) => {
    const result = await withTransaction(async (client) => {
        const { rows } = await client.query(
            `UPDATE bookings SET status = 'cancelled'
       WHERE id = $1 AND user_id = $2 AND status = 'confirmed'
       RETURNING event_id, quantity`,
            [Number(req.params.id) || 0, req.user.id]
        );
        if (rows.length === 0) {
            throw new HttpError(404, 'NOT_FOUND', 'No active booking with that id');
        }
        await client.query(
            'UPDATE events SET seats_available = seats_available + $1 WHERE id = $2',
            [rows[0].quantity, rows[0].event_id]
        );
        return rows[0];
    });
    res.json({ cancelled: true, ...result });
});

module.exports = router;