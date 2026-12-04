const express = require('express');
const { errorHandler } = require('./errors');

const app = express();
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

// routes will be added here

app.use(errorHandler);

module.exports = app;