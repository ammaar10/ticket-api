// Imports
const jwt = require("jsonwebtoken");
const { HttpError } = require("./errors");

//requireAuth 
function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");
    if (scheme !== "Bearer" || !token) {
        throw new HttpError(401, "UNAUTHORIZED", "Missing token");
    }
    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { id: Number(payload.sub), role: payload.role };
        next();
    } catch {
        throw new HttpError(401, "UNAUTHORIZED", "Invalid or expired token");
    }
}

// Are you an admin?
function requireAdmin(req, res, next) {
    if (req.user.role !== "admin") {
        throw new HttpError(403, "FORBIDDEN", "Admins only");
    }
    next();
}

module.exports = { requireAuth, requireAdmin };

