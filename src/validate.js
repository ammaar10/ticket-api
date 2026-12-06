const { HttpError } = require('./errors');

// Check req.body against a zod schema, and replace it with the cleaned data
function validate(schema) {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);
        if (!result.success) {
            const details = result.error.issues.map((i) => ({
                field: i.path.join('.'),
                message: i.message,
            }));
            throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid input', details);
        }
        req.body = result.data;
        next();
    };
}

module.exports = { validate };