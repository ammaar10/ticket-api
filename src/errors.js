class HttpError extends Error {
    constructor(status, code, message, details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

// Express calls this for any error thrown in a route
function errorHandler(err, req, res, next) {
    if (err instanceof HttpError) {
        return res.status(err.status).json({
            error: { code: err.code, message: err.message, details: err.details },
        });
    }
    // Bad JSON sent by the client
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
    }
    console.error(err);
    res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong' } });
}

module.exports = { HttpError, errorHandler };