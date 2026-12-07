# Ticket API

A REST API for booking event tickets, built with Node.js, Express, and PostgreSQL. Users register and log in, admins create and delete events, and users book and cancel tickets. Bookings stay safe under heavy load: 50 simultaneous requests for 10 seats result in at most 10 booked seats and never oversell an event.

## Features

- Register and log in with hashed passwords (`bcryptjs`) and JWT tokens
- Role-based access (`user` and `admin`), restricting event creation and deletion to admins
- Public, paginated upcoming event listings
- Atomic ticket booking and cancellation inside PostgreSQL transactions
- Input validation (`zod`), one consistent JSON error format, and rate limiting on auth routes
- Version-controlled database schema migrations
- 15 automated integration tests across 3 suites with Jest and Supertest, including a concurrency test

## Tech stack

Node.js, Express 5, PostgreSQL 16, `pg`, `node-pg-migrate`, `bcryptjs`, `jsonwebtoken`, `zod`, `express-rate-limit`, Jest, Supertest, and Docker Compose (for Postgres).

## Getting started

You need Node 20+ and Docker.

```bash
git clone [https://github.com/your-username/ticket-api.git](https://github.com/your-username/ticket-api.git)
cd ticket-api
npm install
```

Create `.env`:

```env
DATABASE_URL=postgres://app:secret@localhost:5432/tickets
JWT_SECRET=change-me
PORT=4000
```

Create `.env.test`:

```env
DATABASE_URL=postgres://app:secret@localhost:5432/tickets_test
JWT_SECRET=test-secret
```

Start Postgres, create the test database, run migrations, and start the API:

```bash
docker compose up -d
docker compose exec -T db psql -U app -d tickets -c "CREATE DATABASE tickets_test;"
npm run migrate:up
npm run migrate:test
npm run dev
```

Run the tests:

```bash
npm test
```

## API

| Method | Route | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | none | Create an account |
| POST | `/api/auth/login` | none | Get a JWT (valid for 1 hour) |
| GET | `/api/events` | none | List upcoming events (`?page=1&limit=20`) |
| GET | `/api/events/:id` | none | Get one event |
| POST | `/api/events` | admin | Create an event |
| DELETE | `/api/events/:id` | admin | Delete an event |
| POST | `/api/events/:id/bookings` | user | Book seats (`{"quantity": 2}`) |
| GET | `/api/bookings` | user | List my bookings |
| DELETE | `/api/bookings/:id` | user | Cancel my booking and release the seats |
| GET | `/health` | none | Health check |

Errors always use this JSON structure:

```json
{ "error": { "code": "SOLD_OUT", "message": "Not enough seats left" } }
```

## Example requests

Register and log in:

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}'

curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"me@example.com","password":"password123"}'
```

Create an event (admin token) and book seats:

```bash
curl -X POST http://localhost:4000/api/events \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Rock Night","venue":"City Hall","starts_at":"2030-01-01T18:00:00Z","capacity":5}'

curl -X POST http://localhost:4000/api/events/1/bookings \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"quantity":2}'
```

Promote a user to admin:

```bash
docker compose exec -T db psql -U app -d tickets -c "UPDATE users SET role = 'admin' WHERE email = 'me@example.com';"
```

## Design decisions

- **No overselling.** Booking runs a conditional `UPDATE ... WHERE seats_available >= quantity` inside a database transaction. PostgreSQL locks the target event row so concurrent requests queue cleanly, and a zero-row update returns a sold-out error instead of overbooking.
- **Safety net in the database.** `CHECK (seats_available >= 0)` ensures application bugs or raw queries can never drive available seats below zero.
- **Passwords and tokens.** Passwords are salted and hashed with `bcryptjs` and never returned in responses, while failed logins return a generic error to avoid leaking whether an email exists. Signed JWTs carry the user ID and role for stateless auth checks.
- **One error format.** Every handled error maps to `{ "error": { "code", "message" } }` so clients parse failures uniformly. Unexpected server errors are logged internally while returning a safe generic message to callers.
- **Migrations.** Schema changes live in versioned SQL migrations so local setups, test databases, and CI stay reproducible.

## Testing

`npm test` runs 15 passing tests across 3 test suites against a separate `tickets_test` database. Its concurrency test fires 50 simultaneous booking requests against a 10-seat event and verifies that booked seats never exceed 10 and excess requests are rejected.

## Project structure

```text
src/
  app.js          express app and routes
  server.js       starts the server
  db.js           connection pool and transactions
  auth.js         login and admin middleware
  errors.js       error class and handler
  validate.js     zod validation middleware
  routes/         auth, events, bookings
migrations/       SQL schema
tests/            Jest + Supertest tests
```

## What I'd improve

- Add idempotency keys on booking requests so network retries do not double-book seats.
- Add refresh tokens and token revocation alongside short-lived access tokens, plus OpenAPI/Swagger docs and a GitHub Actions CI workflow.

## What I learned

- **Integration tests catch runtime bugs fast:** A `ReferenceError: rows is not defined` inside `src/routes/events.js` inside `withTransaction` caused a `500` error during booking tests—the central error handler caught it without leaking stack traces, and running the test suite exposed the bug immediately so I could fix it.

- **Atomic SQL beats read-then-check:** Relying on application-level checks fails under concurrent requests; running a conditional `UPDATE` inside a transaction with a database `CHECK` constraint keeps seat counts accurate.