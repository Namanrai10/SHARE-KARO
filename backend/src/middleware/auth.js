const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');
const { sendError } = require('../utils/messages');

async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7)
    : null;

  if (!token) return sendError(res, 401, 'AUTH_REQUIRED', req);

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const [rows] = await pool.execute(
      `SELECT id, name, email, phone, city, college, role, is_verified
       FROM users WHERE id = ? LIMIT 1`,
      [payload.sub],
    );
    if (!rows.length || !rows[0].is_verified) return sendError(res, 401, 'AUTH_REQUIRED', req);
    req.user = rows[0];
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return sendError(res, 401, 'AUTH_REQUIRED', req);
    }
    next(error);
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return sendError(res, 403, 'ADMIN_REQUIRED', req);
  return next();
}

module.exports = { requireAuth, requireAdmin };
