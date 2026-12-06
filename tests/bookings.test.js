const request = require('supertest');
const { app, pool, resetDb, createUser, createEvent } = require('./helpers');

beforeEach(resetDb);
afterAll(() => pool.end());

function book(token, eventId, quantity = 1) {
    return request(app)
        .post(`/api/events/${eventId}/bookings`)
        .set('Authorization', `Bearer ${token}`)
        .send({ quantity });
}

test('booking reduces available seats', async () => {
    const admin = await createUser('admin@example.com', { admin: true });
    const user = await createUser('user@example.com');
    const event = await createEvent(admin, 10);

    const res = await book(user, event.id, 3);
    expect(res.statusCode).toBe(201);

    const after = await request(app).get(`/api/events/${event.id}`);
    expect(after.body.seats_available).toBe(7);
});

test('cannot book more seats than remain', async () => {
    const admin = await createUser('admin@example.com', { admin: true });
    const user = await createUser('user@example.com');
    const event = await createEvent(admin, 2);

    const res = await book(user, event.id, 3);
    expect(res.statusCode).toBe(409);
    expect(res.body.error.code).toBe('SOLD_OUT');
});

test('cancelling gives the seats back, and only once', async () => {
    const admin = await createUser('admin@example.com', { admin: true });
    const user = await createUser('user@example.com');
    const event = await createEvent(admin, 5);
    const booking = (await book(user, event.id, 2)).body;

    const first = await request(app)
        .delete(`/api/bookings/${booking.id}`)
        .set('Authorization', `Bearer ${user}`);
    expect(first.statusCode).toBe(200);
    const second = await request(app)
        .delete(`/api/bookings/${booking.id}`)
        .set('Authorization', `Bearer ${user}`);
    expect(second.statusCode).toBe(404);

    const after = await request(app).get(`/api/events/${event.id}`);
    expect(after.body.seats_available).toBe(5);
});

test("a user cannot cancel someone else's booking", async () => {
    const admin = await createUser('admin@example.com', { admin: true });
    const alice = await createUser('alice@example.com');
    const bob = await createUser('bob@example.com');
    const event = await createEvent(admin, 5);
    const booking = (await book(alice, event.id, 1)).body;

    const res = await request(app)
        .delete(`/api/bookings/${booking.id}`)
        .set('Authorization', `Bearer ${bob}`);
    expect(res.statusCode).toBe(404);
});

test("50 simultaneous requests for 10 seats: exactly 10 succeed", async () => {
    const admin = await createUser("admin@example.com", { admin: true });
    const user = await createUser("user@example.com");
    const event = await createEvent(admin, 10);

    const results = await Promise.all(Array.from({ length: 50 }, () => book(user, event.id, 1)));
    const ok = results.filter((r) => r.statusCode === 201).length;
    const soldOut = results.filter((r) => r.statusCode === 409).length;
    expect(ok).toBe(10);
    expect(soldOut).toBe(40);

    const after = await
        request(app).get(`/api/events/${event.id}`);
    expect(after.body.seats_available).toBe(0);
});
