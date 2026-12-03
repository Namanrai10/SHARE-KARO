const { Router } = require('express');
const { z } = require('zod');
const Razorpay = require('razorpay');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError, sendSuccess } = require('../utils/messages');
const { calculateQuote } = require('../utils/pricing');
const { sendRequestStatusEmail } = require('../utils/email');

const router = Router();
router.use(requireAuth);

router.post('/', async (req, res, next) => {
  const parsed = z.object({
    itemId: z.coerce.number().int().positive(),
    startDate: z.string().date(),
    endDate: z.string().date(),
  }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'DATES_INVALID', req);
  const { itemId, startDate, endDate } = parsed.data;
  const quote = calculateQuote({ startDate, endDate, rentPerDay: 0, deposit: 0 });
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const firstDay = new Date(`${startDate}T00:00:00Z`);
  const lastDay = new Date(`${endDate}T00:00:00Z`);
  if (firstDay < today || lastDay < firstDay || quote.days > 30) return sendError(res, 400, 'DATES_INVALID', req);

  try {
    const [items] = await pool.execute(
      `SELECT i.id, i.owner_id, i.rent_per_day, i.deposit, i.is_available,
        DATE_FORMAT(i.available_from, '%Y-%m-%d') AS available_from,
        DATE_FORMAT(i.available_till, '%Y-%m-%d') AS available_till
       FROM items i WHERE i.id = ? LIMIT 1`,
      [itemId],
    );
    if (!items.length || !items[0].is_available) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    const item = items[0];
    if (item.owner_id === req.user.id) return sendError(res, 400, 'INVALID_INPUT', req);
    const [blocked] = await pool.execute(
      'SELECT blocker_id FROM blocked_users WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1',
      [req.user.id, item.owner_id, item.owner_id, req.user.id],
    );
    if (blocked.length) return sendError(res, 403, 'USER_BLOCKED', req);
    if ((item.available_from && startDate < String(item.available_from).slice(0, 10)) ||
        (item.available_till && endDate > String(item.available_till).slice(0, 10))) {
      return sendError(res, 409, 'DATES_UNAVAILABLE', req);
    }
    const [overlaps] = await pool.execute(
      `SELECT id FROM borrow_requests WHERE item_id = ? AND status IN ('accepted', 'paid')
       AND start_date <= ? AND end_date >= ? AND (status = 'paid' OR expires_at > UTC_TIMESTAMP()) LIMIT 1`,
      [itemId, endDate, startDate],
    );
    if (overlaps.length) return sendError(res, 409, 'DATES_UNAVAILABLE', req);
    const [result] = await pool.execute(
      `INSERT INTO borrow_requests (item_id, borrower_id, owner_id, start_date, end_date, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`,
      [itemId, req.user.id, item.owner_id, startDate, endDate],
    );
    const price = calculateQuote({ startDate, endDate, rentPerDay: item.rent_per_day, deposit: item.deposit });
    return res.status(201).json({ id: result.insertId, quote: price });
  } catch (error) { return next(error); }
});

router.get('/sent', async (req, res, next) => {
  try {
    const [requests] = await pool.execute(`${requestSelect()} WHERE br.borrower_id = ? ORDER BY br.created_at DESC`, [req.user.id, req.user.id]);
    return res.json({ requests });
  } catch (error) { return next(error); }
});

router.get('/received', async (req, res, next) => {
  try {
    const [requests] = await pool.execute(`${requestSelect()} WHERE br.owner_id = ? ORDER BY br.created_at DESC`, [req.user.id, req.user.id]);
    return res.json({ requests });
  } catch (error) { return next(error); }
});

router.put('/:id/accept', async (req, res, next) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      `SELECT br.*, i.rent_per_day, i.deposit FROM borrow_requests br
       JOIN items i ON i.id = br.item_id WHERE br.id = ? FOR UPDATE`,
      [req.params.id],
    );
    if (!rows.length) { await connection.rollback(); return sendError(res, 404, 'REQUEST_NOT_FOUND', req); }
    const booking = rows[0];
    if (booking.owner_id !== req.user.id && req.user.role !== 'admin') {
      await connection.rollback(); return sendError(res, 403, 'OWNER_ONLY', req);
    }
    if (booking.status !== 'pending') { await connection.rollback(); return sendError(res, 409, 'REQUEST_STATE', req); }
    const [overlaps] = await connection.execute(
      `SELECT id FROM borrow_requests WHERE item_id = ? AND id <> ? AND status IN ('accepted', 'paid')
       AND start_date <= ? AND end_date >= ? AND (status = 'paid' OR expires_at > UTC_TIMESTAMP()) LIMIT 1`,
      [booking.item_id, booking.id, booking.end_date, booking.start_date],
    );
    if (overlaps.length) { await connection.rollback(); return sendError(res, 409, 'DATES_UNAVAILABLE', req); }
    const quote = calculateQuote({ startDate: booking.start_date, endDate: booking.end_date,
      rentPerDay: booking.rent_per_day, deposit: booking.deposit });
    const nextStatus = quote.total === 0 ? 'paid' : 'accepted';
    await connection.execute(
      `UPDATE borrow_requests SET status = ?, expires_at = ${nextStatus === 'paid' ? 'NULL' : 'DATE_ADD(UTC_TIMESTAMP(), INTERVAL 24 HOUR)'} WHERE id = ?`,
      [nextStatus, booking.id],
    );
    await connection.commit();
    if (nextStatus === 'accepted') {
      const [notice] = await pool.execute(
        `SELECT borrower.email, borrower.name, i.title_en FROM borrow_requests br
         JOIN users borrower ON borrower.id=br.borrower_id JOIN items i ON i.id=br.item_id WHERE br.id=?`, [booking.id],
      );
      if (notice[0]) sendRequestStatusEmail({ email: notice[0].email, name: notice[0].name, itemTitle: notice[0].title_en, status: 'accepted' }).catch((error) => console.warn('Request email could not be sent:', error.message));
    }
    return res.json({ requestId: booking.id, status: nextStatus, quote });
  } catch (error) {
    await connection.rollback();
    return next(error);
  } finally { connection.release(); }
});

router.put('/:id/reject', async (req, res, next) => updateRequest(req, res, next, ['pending'], 'rejected', true));
router.put('/:id/cancel', cancelRequest);

router.put('/:id/return', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT br.id, br.owner_id, br.status, p.id AS payment_id, p.mode, p.razorpay_payment_id,
        p.total, p.amount_deposit, p.status AS payment_status FROM borrow_requests br
       LEFT JOIN payments p ON p.request_id = br.id WHERE br.id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!rows.length) return sendError(res, 404, 'REQUEST_NOT_FOUND', req);
    const booking = rows[0];
    if (booking.owner_id !== req.user.id && req.user.role !== 'admin') return sendError(res, 403, 'OWNER_ONLY', req);
    if (booking.status !== 'paid') return sendError(res, 409, 'REQUEST_STATE', req);

    let refundStatus = 'none';
    if (Number(booking.amount_deposit) > 0 && booking.payment_id) {
      refundStatus = 'pending_manual';
      if (booking.mode === 'razorpay' && booking.razorpay_payment_id && process.env.RAZORPAY_KEY_SECRET) {
        try {
          const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
          const refund = await razorpay.payments.refund(booking.razorpay_payment_id, {
            amount: Math.round(Number(booking.amount_deposit) * 100),
            notes: { request_id: String(booking.id), reason: 'Refundable deposit after return' },
          });
          refundStatus = 'completed';
          await pool.execute('UPDATE payments SET refund_id = ? WHERE id = ?', [refund.id, booking.payment_id]);
        } catch (refundError) {
          console.error('Deposit refund needs manual review:', refundError.message);
        }
      }
      const paymentStatus = Number(booking.amount_deposit) >= Number(booking.total) ? 'refunded' : 'partial_refund';
      await pool.execute('UPDATE payments SET status = ?, refund_status = ? WHERE id = ?', [paymentStatus, refundStatus, booking.payment_id]);
    }
    await pool.execute("UPDATE borrow_requests SET status = 'returned' WHERE id = ?", [booking.id]);
    return res.json({ status: 'returned', refundStatus });
  } catch (error) { return next(error); }
});

function requestSelect() {
  return `SELECT br.id, br.item_id, br.borrower_id, br.owner_id,
    DATE_FORMAT(br.start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(br.end_date, '%Y-%m-%d') AS end_date,
    br.status, br.expires_at, br.created_at, i.title_en, i.title_hi, i.rent_per_day, i.deposit, i.city, i.area,
    c.slug AS category_slug,
    borrower.name AS borrower_name, owner.name AS owner_name,
    p.id AS payment_id, p.mode AS payment_mode, p.status AS payment_status, p.refund_status, p.upi_txn_ref,
    CASE WHEN br.status IN ('paid', 'returned') THEN
      CASE WHEN br.borrower_id = ? THEN owner.phone ELSE borrower.phone END ELSE NULL END AS contact_phone
    FROM borrow_requests br JOIN items i ON i.id = br.item_id JOIN categories c ON c.id=i.category_id
    JOIN users borrower ON borrower.id = br.borrower_id JOIN users owner ON owner.id = br.owner_id
    LEFT JOIN payments p ON p.request_id = br.id`;
}

async function cancelRequest(req, res, next) {
  try {
    const [rows] = await pool.execute(
      `SELECT br.id, br.borrower_id, br.status, br.start_date, p.id AS payment_id,
        p.mode, p.razorpay_payment_id FROM borrow_requests br
       LEFT JOIN payments p ON p.request_id = br.id WHERE br.id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!rows.length) return sendError(res, 404, 'REQUEST_NOT_FOUND', req);
    const booking = rows[0];
    if (booking.borrower_id !== req.user.id && req.user.role !== 'admin') return sendError(res, 403, 'OWNER_ONLY', req);
    if (!['pending', 'accepted', 'paid'].includes(booking.status)) return sendError(res, 409, 'REQUEST_STATE', req);
    if (booking.status === 'paid' && booking.start_date <= new Date().toISOString().slice(0, 10)) {
      return sendError(res, 409, 'REQUEST_STATE', req);
    }

    if (booking.status === 'paid' && booking.payment_id) {
      let refundStatus = 'pending_manual';
      let paymentStatus = 'partial_refund';
      if (booking.mode === 'razorpay' && booking.razorpay_payment_id && process.env.RAZORPAY_KEY_SECRET) {
        try {
          const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
          const refund = await razorpay.payments.refund(booking.razorpay_payment_id, { notes: { request_id: String(booking.id), reason: 'Cancelled before start' } });
          refundStatus = 'completed';
          paymentStatus = 'refunded';
          await pool.execute('UPDATE payments SET refund_id = ? WHERE id = ?', [refund.id, booking.payment_id]);
        } catch (refundError) {
          console.error('Cancellation refund needs manual review:', refundError.message);
        }
      }
      await pool.execute('UPDATE payments SET status = ?, refund_status = ? WHERE id = ?', [paymentStatus, refundStatus, booking.payment_id]);
      await pool.execute('DELETE FROM wallet_earnings WHERE request_id = ?', [booking.id]);
    }
    await pool.execute("UPDATE borrow_requests SET status = 'cancelled', expires_at = NULL WHERE id = ?", [booking.id]);
    return res.json({ status: 'cancelled' });
  } catch (error) { return next(error); }
}

async function updateRequest(req, res, next, allowed, status, isOwnerAction) {
  try {
    const [rows] = await pool.execute('SELECT borrower_id, owner_id, status FROM borrow_requests WHERE id = ? LIMIT 1', [req.params.id]);
    if (!rows.length) return sendError(res, 404, 'REQUEST_NOT_FOUND', req);
    const booking = rows[0];
    const canAct = isOwnerAction
      ? booking.owner_id === req.user.id || req.user.role === 'admin'
      : booking.borrower_id === req.user.id || req.user.role === 'admin';
    if (!canAct) return sendError(res, 403, 'OWNER_ONLY', req);
    if (!allowed.includes(booking.status)) return sendError(res, 409, 'REQUEST_STATE', req);
    await pool.execute('UPDATE borrow_requests SET status = ?, expires_at = NULL WHERE id = ?', [status, req.params.id]);
    if (status === 'rejected') {
      const [notice] = await pool.execute(
        `SELECT borrower.email, borrower.name, i.title_en FROM borrow_requests br
         JOIN users borrower ON borrower.id=br.borrower_id JOIN items i ON i.id=br.item_id WHERE br.id=?`, [req.params.id],
      );
      if (notice[0]) sendRequestStatusEmail({ email: notice[0].email, name: notice[0].name, itemTitle: notice[0].title_en, status }).catch((error) => console.warn('Request email could not be sent:', error.message));
    }
    return res.json({ status });
  } catch (error) { return next(error); }
}

module.exports = router;
