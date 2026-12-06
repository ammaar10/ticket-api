const request = require('supertest');
const { app, pool, resetDb, createUser, createEvent } = require('./helpers');

beforeEach(resetDb);
afterAll(() => pool.end());

test('only admins can create events', async () => {
    const userToken = await createUser('user@example.com');
    const adminToken = await createUser('admin@example.com', { admin: true });
    const payload = { name: 'Gig', starts_at: '2030-01-01T18:00:00Z', capacity: 50 };

    const forbidden = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send(payload);
    expect(forbidden.statusCode).toBe(403);

    const ok = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);
    expect(ok.statusCode).toBe(201);
    expect(ok.body.seats_available).toBe(50);
});

test('lists events publicly with pagination', async () => {
    const adminToken = await createUser('admin@example.com', { admin: true });
    for (let i = 0; i < 3; i++) await createEvent(adminToken, 10);
    const res = await request(app).get('/api/events?limit=2&page=1');
    expect(res.statusCode).toBe(200);
    expect(res.body.data).toHaveLength(2);
});

test('rejects invalid event data and bad ids', async () => {
    const adminToken = await createUser('admin@example.com', { admin: true });
    const bad = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ name: '', capacity: -5 });
    expect(bad.statusCode).toBe(400);
    const badId = await request(app).get('/api/events/abc');
    expect(badId.statusCode).toBe(400);
    const missing = await request(app).get('/api/events/9999');
    expect(missing.statusCode).toBe(404);
});

test('non-admin cannot delete an event', async () => {
    const adminToken = await createUser('admin@example.com', { admin: true });
    const userToken = await createUser('user@example.com');
    const event = await createEvent(adminToken, 20);

    const res = await request(app)
        .delete(`/api/events/${event.id}`)
        .set('Authorization', `Bearer ${userToken}`);

    expect(res.statusCode).toBe(403);
});