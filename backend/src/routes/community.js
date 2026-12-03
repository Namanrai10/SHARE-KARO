const { Router } = require('express');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError, sendSuccess } = require('../utils/messages');

const router = Router();
router.use(requireAuth);

router.post('/reviews', async (req, res, next) => {
  const parsed = z.object({ requestId: z.coerce.number().int().positive(), rating: z.coerce.number().int().min(1).max(5), comment: z.string().trim().max(1000).optional() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const [rows] = await pool.execute(
      `SELECT borrower_id, owner_id, status FROM borrow_requests WHERE id = ? LIMIT 1`, [parsed.data.requestId],
    );
    if (!rows.length || rows[0].status !== 'returned' || ![rows[0].borrower_id, rows[0].owner_id].includes(req.user.id)) {
      return sendError(res, 409, 'REQUEST_STATE', req);
    }
    const revieweeId = rows[0].borrower_id === req.user.id ? rows[0].owner_id : rows[0].borrower_id;
    await pool.execute(
      `INSERT INTO reviews (request_id, reviewer_id, reviewee_id, rating, comment) VALUES (?, ?, ?, ?, ?)`,
      [parsed.data.requestId, req.user.id, revieweeId, parsed.data.rating, parsed.data.comment || null],
    );
    return res.status(201).json({ created: true });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'REQUEST_STATE', req);
    return next(error);
  }
});

router.post('/reports', async (req, res, next) => {
  const parsed = z.object({ itemId: z.coerce.number().int().positive().optional(), userId: z.coerce.number().int().positive().optional(), reason: z.string().trim().min(8).max(1000) }).refine((value) => value.itemId || value.userId).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    await pool.execute(
      'INSERT INTO reports (reporter_id, reported_user_id, item_id, reason) VALUES (?, ?, ?, ?)',
      [req.user.id, parsed.data.userId || null, parsed.data.itemId || null, parsed.data.reason],
    );
    return sendSuccess(res, 201, 'REPORT_SENT', req);
  } catch (error) { return next(error); }
});

router.post('/blocks', async (req, res, next) => {
  const parsed = z.object({ userId: z.coerce.number().int().positive() }).safeParse(req.body);
  if (!parsed.success || parsed.data.userId === req.user.id) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    await pool.execute('INSERT IGNORE INTO blocked_users (blocker_id, blocked_id) VALUES (?, ?)', [req.user.id, parsed.data.userId]);
    return res.json({ blocked: true });
  } catch (error) { return next(error); }
});

module.exports = router;
