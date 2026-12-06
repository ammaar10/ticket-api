const express = require('express');
const { errorHandler } = require('./errors');

const app = express();
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// routes
app.use("/api/auth", require("./routes/auth"));

app.use('/api/events', require('./routes/events'));
app.use('/api/bookings', require('./routes/bookings'));

app.use(errorHandler);

module.exports = app;

