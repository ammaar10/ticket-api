const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/db');

async function resetDb() {
    await pool.query('TRUNCATE bookings, events, users RESTART IDENTITY CASCADE');
}

// Register + log in, optionally making the user an admin. Returns a JWT.
async function createUser(email, { admin = false } = {}) {
    await request(app).post('/api/auth/register').send({ email, password: 'password123' });
    if (admin) await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [email]);
    const res = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
    return res.body.token;
}

async function createEvent(adminToken, capacity) {
    const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: 'Test Concert', venue: 'Hall', starts_at: '2030-01-01T18:00:00Z', capacity });
    return res.body;
}

module.exports = { app, pool, resetDb, createUser, createEvent };

