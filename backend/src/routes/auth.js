const { Router } = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError, sendSuccess } = require('../utils/messages');
const { sendOtpEmail } = require('../utils/email');

const router = Router();
const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => sendError(res, 429, 'RATE_LIMITED', req),
});
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => sendError(res, 429, 'RATE_LIMITED', req),
});

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const password = z.string().min(8).max(72);
const otpSchema = z.string().trim().regex(/^\d{6}$/);
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email,
  phone: z.string().trim().regex(/^\+?91[6-9]\d{9}$/),
  city: z.string().trim().min(2).max(100),
  college: z.string().trim().min(2).max(150),
  password,
});

router.post('/register', otpLimiter, async (req, res, next) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req, { fields: parsed.error.flatten().fieldErrors });

  try {
    const input = parsed.data;
    const [existing] = await pool.execute('SELECT id FROM users WHERE email = ? LIMIT 1', [input.email]);
    if (existing.length) return sendError(res, 409, 'EMAIL_IN_USE', req);

    const passwordHash = await bcrypt.hash(input.password, 12);
    const otp = makeOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const [result] = await pool.execute(
      `INSERT INTO users (name, email, phone, city, college, password_hash, role, is_verified,
        otp_hash, otp_expires_at, otp_attempts, otp_sent_at)
       VALUES (?, ?, ?, ?, ?, ?, 'user', 0, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE), 0, UTC_TIMESTAMP())`,
      [input.name, input.email, input.phone, input.city, input.college, passwordHash, otpHash],
    );

    try {
      await sendOtpEmail({ email: input.email, name: input.name, otp, purpose: 'verify' });
    } catch (mailError) {
      await pool.execute('DELETE FROM users WHERE id = ?', [result.insertId]);
      return sendError(res, 502, 'SERVER_ERROR', req);
    }

    return sendSuccess(res, 201, 'ACCOUNT_CREATED', req);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'EMAIL_IN_USE', req);
    return next(error);
  }
});

router.post('/verify-otp', otpLimiter, async (req, res, next) => {
  const parsed = z.object({ email, otp: otpSchema }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute(
      'SELECT id, is_verified, otp_hash, otp_expires_at, otp_attempts FROM users WHERE email = ? LIMIT 1',
      [parsed.data.email],
    );
    if (!rows.length || rows[0].is_verified || !rows[0].otp_hash) return sendError(res, 400, 'OTP_INVALID', req);
    const user = rows[0];
    if (user.otp_attempts >= 5) return sendError(res, 429, 'OTP_ATTEMPTS', req);
    if (new Date(user.otp_expires_at).getTime() <= Date.now()) return sendError(res, 400, 'OTP_EXPIRED', req);

    const matches = await bcrypt.compare(parsed.data.otp, user.otp_hash);
    if (!matches) {
      await pool.execute('UPDATE users SET otp_attempts = otp_attempts + 1 WHERE id = ?', [user.id]);
      const code = user.otp_attempts + 1 >= 5 ? 'OTP_ATTEMPTS' : 'OTP_INVALID';
      return sendError(res, code === 'OTP_ATTEMPTS' ? 429 : 400, code, req);
    }

    await pool.execute(
      'UPDATE users SET is_verified = 1, otp_hash = NULL, otp_expires_at = NULL, otp_attempts = 0, otp_sent_at = NULL WHERE id = ?',
      [user.id],
    );
    return sendSuccess(res, 200, 'EMAIL_VERIFIED', req);
  } catch (error) {
    return next(error);
  }
});

router.post('/resend-otp', otpLimiter, async (req, res, next) => {
  const parsed = z.object({ email }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute(
      'SELECT id, name, is_verified, otp_sent_at FROM users WHERE email = ? LIMIT 1',
      [parsed.data.email],
    );
    if (!rows.length || rows[0].is_verified) return sendSuccess(res, 200, 'OTP_SENT', req);
    const user = rows[0];
    if (user.otp_sent_at && Date.now() - new Date(user.otp_sent_at).getTime() < 60_000) {
      return sendError(res, 429, 'OTP_COOLDOWN', req);
    }
    const otp = makeOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    await pool.execute(
      `UPDATE users SET otp_hash = ?, otp_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE),
       otp_attempts = 0, otp_sent_at = UTC_TIMESTAMP() WHERE id = ?`,
      [otpHash, user.id],
    );
    await sendOtpEmail({ email: parsed.data.email, name: user.name, otp, purpose: 'verify' });
    return sendSuccess(res, 200, 'OTP_SENT', req);
  } catch (error) {
    return next(error);
  }
});

router.post('/login', loginLimiter, async (req, res, next) => {
  const parsed = z.object({ email, password: z.string().min(1).max(72) }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute(
      `SELECT id, name, email, phone, city, college, password_hash, role, is_verified
       FROM users WHERE email = ? LIMIT 1`,
      [parsed.data.email],
    );
    if (!rows.length || !(await bcrypt.compare(parsed.data.password, rows[0].password_hash))) {
      return sendError(res, 401, 'INVALID_CREDENTIALS', req);
    }
    const user = rows[0];
    if (!user.is_verified) return sendError(res, 403, 'EMAIL_NOT_VERIFIED', req);
    const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
    delete user.password_hash;
    return res.json({ token, user });
  } catch (error) {
    return next(error);
  }
});

router.post('/forgot-password', otpLimiter, async (req, res, next) => {
  const parsed = z.object({ email }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute(
      'SELECT id, name, is_verified, otp_sent_at FROM users WHERE email = ? LIMIT 1',
      [parsed.data.email],
    );
    if (!rows.length || !rows[0].is_verified) return sendSuccess(res, 200, 'OTP_SENT', req);
    const user = rows[0];
    if (user.otp_sent_at && Date.now() - new Date(user.otp_sent_at).getTime() < 60_000) {
      return sendSuccess(res, 200, 'OTP_SENT', req);
    }
    const otp = makeOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    await pool.execute(
      `UPDATE users SET otp_hash = ?, otp_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE),
       otp_attempts = 0, otp_sent_at = UTC_TIMESTAMP() WHERE id = ?`,
      [otpHash, user.id],
    );
    await sendOtpEmail({ email: parsed.data.email, name: user.name, otp, purpose: 'reset' });
    return sendSuccess(res, 200, 'OTP_SENT', req);
  } catch (error) {
    return next(error);
  }
});

router.post('/reset-password', otpLimiter, async (req, res, next) => {
  const parsed = z.object({ email, otp: otpSchema, newPassword: password }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute(
      `SELECT id, otp_hash, otp_expires_at, otp_attempts FROM users
       WHERE email = ? AND is_verified = 1 LIMIT 1`,
      [parsed.data.email],
    );
    if (!rows.length || !rows[0].otp_hash) return sendError(res, 400, 'OTP_INVALID', req);
    const user = rows[0];
    if (user.otp_attempts >= 5) return sendError(res, 429, 'OTP_ATTEMPTS', req);
    if (new Date(user.otp_expires_at).getTime() <= Date.now()) return sendError(res, 400, 'OTP_EXPIRED', req);
    if (!(await bcrypt.compare(parsed.data.otp, user.otp_hash))) {
      await pool.execute('UPDATE users SET otp_attempts = otp_attempts + 1 WHERE id = ?', [user.id]);
      const code = user.otp_attempts + 1 >= 5 ? 'OTP_ATTEMPTS' : 'OTP_INVALID';
      return sendError(res, code === 'OTP_ATTEMPTS' ? 429 : 400, code, req);
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await pool.execute(
      `UPDATE users SET password_hash = ?, otp_hash = NULL, otp_expires_at = NULL,
       otp_attempts = 0, otp_sent_at = NULL WHERE id = ?`,
      [passwordHash, user.id],
    );
    return sendSuccess(res, 200, 'PASSWORD_UPDATED', req);
  } catch (error) {
    return next(error);
  }
});

router.post('/change-password', requireAuth, async (req, res, next) => {
  const parsed = z.object({ currentPassword: z.string().min(1).max(72), newPassword: password }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);

  try {
    const [rows] = await pool.execute('SELECT password_hash FROM users WHERE id = ? LIMIT 1', [req.user.id]);
    if (!rows.length || !(await bcrypt.compare(parsed.data.currentPassword, rows[0].password_hash))) {
      return sendError(res, 400, 'CURRENT_PASSWORD_WRONG', req);
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
    await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, req.user.id]);
    return sendSuccess(res, 200, 'PASSWORD_UPDATED', req);
  } catch (error) {
    return next(error);
  }
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user }));

router.put('/profile', requireAuth, async (req, res, next) => {
  const parsed = z.object({
    name: z.string().trim().min(2).max(100),
    phone: z.string().trim().regex(/^\+?91[6-9]\d{9}$/),
    city: z.string().trim().min(2).max(100),
    college: z.string().trim().min(2).max(150),
  }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    await pool.execute('UPDATE users SET name=?, phone=?, city=?, college=? WHERE id=?',
      [parsed.data.name, parsed.data.phone, parsed.data.city, parsed.data.college, req.user.id]);
    const [rows] = await pool.execute(
      'SELECT id, name, email, phone, city, college, role, is_verified FROM users WHERE id=? LIMIT 1', [req.user.id],
    );
    return res.json({ user: rows[0] });
  } catch (error) { return next(error); }
});

function makeOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

module.exports = router;
