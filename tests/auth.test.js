const request = require('supertest');
const { app, pool, resetDb } = require('./helpers');

beforeEach(resetDb);
afterAll(() => pool.end());

test('registers a user and never returns the password hash', async () => {
    const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'A@Example.com', password: 'password123' });
    expect(res.statusCode).toBe(201);
    expect(res.body.email).toBe('a@example.com');
    expect(res.body.password_hash).toBeUndefined();
});

test('rejects a duplicate email', async () => {
    const body = { email: 'a@example.com', password: 'password123' };
    await request(app).post('/api/auth/register').send(body);
    const res = await request(app).post('/api/auth/register').send(body);
    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
});

test('rejects a short password', async () => {
    const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'a@example.com', password: 'short' });
    expect(res.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
});

test('logs in with the right password and rejects the wrong one', async () => {
    await request(app)
        .post('/api/auth/register')
        .send({ email: 'a@example.com', password: 'password123' });
    const good = await request(app)
        .post('/api/auth/login')
        .send({ email: 'a@example.com', password: 'password123' });
    expect(good.statusCode).toBe(200);
    expect(good.body.token).toBeDefined();
    const bad = await request(app)
        .post('/api/auth/login')
        .send({ email: 'a@example.com', password: 'wrongpassword' });
    expect(bad.statusCode).toBe(401);
});

test('protected routes reject missing or bad tokens', async () => {
    const none = await request(app).get('/api/bookings');
    expect(none.statusCode).toBe(401);
    const bad = await request(app).get('/api/bookings').set('Authorization', 'Bearer nonsense');
    expect(bad.statusCode).toBe(401);
});

test("non-admin cannot create an event", async () => {
    const { createUser } = require("./helpers");
    const userToken = await createUser("member@example.com");

    const res = await request(app)
        .post("/api/events")
        .set("Authorization", `Bearer ${userToken}`)
        .send({
            name: "Member Event",
            venue: "Hall",
            starts_at: '2030-01-01T18:00:00Z',
            capacity: 50,
        });

    expect(res.statusCode).toBe(403);
})