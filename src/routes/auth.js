
//Imports and Router Setup
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { pool } = require("..//db");
const { HttpError } = require("..//errors");
const { validate } = require("..//validate");

const router = express.Router();

//Validation Schema
const credentials = z.object({
    email: z.string().trim().toLowerCase().email(),
    password: z.string().min(8, "Password must be at least 8 characters").max(72),
});

//POST /register
router.post("/register", validate(credentials), async (req, res) => {
    const { email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    try {
        const { rows } = await pool.query(
            "INSERT INTO users (email,password_hash) VALUES ($1,$2) RETURNING id, email, role",
            [email, hash]
        );
        res.status(201).json(rows[0]);
    } catch (err) {
        if (err.code === "23505") {
            throw new HttpError(409, "EMAIL_TAKEN", "That email is already registered");
        }
        throw err;
    }
})

//POST /login - Sign In & Issue Token
router.post("/login", validate(credentials), async (req, res) => {
    const { email, password } = req.body;
    const { rows } = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    const user = rows[0];

    // Same messages for wrong email and password so attacker gets less info when vague
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
        throw new HttpError(401, "BAD_CREDENTIALS", "Wrong email or password");
    }
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, {
        expiresIn: "1h",
    });
    res.json({ token });
})

module.exports = router;