const { Router } = require('express');
const Razorpay = require('razorpay');
const crypto = require('node:crypto');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/messages');
const { calculateQuote } = require('../utils/pricing');
const { sendReceiptEmail } = require('../utils/email');

const router = Router();
const paymentMode = () => process.env.PAYMENT_MODE === 'upi_qr' ? 'upi_qr' : 'razorpay';

router.post('/webhook', async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const signature = req.get('x-razorpay-signature') || '';
  if (!secret || !Buffer.isBuffer(req.body) || !safeSignature(req.body, signature, secret)) {
    return res.status(400).json({ received: false });
  }
  try {
    const event = JSON.parse(req.body.toString('utf8'));
    if (['payment.captured', 'order.paid'].includes(event.event)) {
      const orderId = event.payload?.payment?.entity?.order_id || event.payload?.order?.entity?.id;
      if (orderId) await markPaidByOrder(orderId, event.payload?.payment?.entity?.id || null);
    }
    return res.json({ received: true });
  } catch (error) {
    console.error('Payment webhook could not be processed:', error.message);
    return res.status(400).json({ received: false });
  }
});

router.use(requireAuth);

router.post('/create-order', async (req, res, next) => {
  const parsed = z.object({ requestId: z.coerce.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const [rows] = await pool.execute(
      `SELECT br.id, br.borrower_id, br.owner_id, br.status, br.start_date, br.end_date, br.expires_at,
        i.rent_per_day, i.deposit FROM borrow_requests br JOIN items i ON i.id = br.item_id
       WHERE br.id = ? LIMIT 1`,
      [parsed.data.requestId],
    );
    if (!rows.length) return sendError(res, 404, 'REQUEST_NOT_FOUND', req);
    const booking = rows[0];
    if (booking.borrower_id !== req.user.id) return sendError(res, 403, 'OWNER_ONLY', req);
    if (booking.status !== 'accepted') return sendError(res, 409, 'REQUEST_STATE', req);
    if (booking.expires_at && new Date(booking.expires_at).getTime() <= Date.now()) {
      await pool.execute("UPDATE borrow_requests SET status = 'expired' WHERE id = ?", [booking.id]);
      return sendError(res, 409, 'REQUEST_STATE', req);
    }

    const quote = calculateQuote({ startDate: booking.start_date, endDate: booking.end_date,
      rentPerDay: booking.rent_per_day, deposit: booking.deposit });
    if (quote.total === 0) {
      await pool.execute("UPDATE borrow_requests SET status = 'paid' WHERE id = ?", [booking.id]);
      return res.json({ free: true, status: 'paid', quote });
    }

    let mode = paymentMode();
    if (mode === 'razorpay' && (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET)) mode = 'upi_qr';
    if (mode === 'upi_qr') {
      if (!process.env.UPI_VPA) return sendError(res, 503, 'PAYMENT_CONFIG', req);
      const upiLink = `upi://pay?pa=${encodeURIComponent(process.env.UPI_VPA)}&pn=ShareKaro&am=${quote.total.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`ShareKaro request ${booking.id}`)}`;
      await pool.execute(
        `INSERT INTO payments (request_id, mode, amount_rent, platform_fee, amount_deposit, total, status)
         VALUES (?, 'upi_qr', ?, ?, ?, ?, 'created') ON DUPLICATE KEY UPDATE mode='upi_qr',
         razorpay_order_id=NULL, amount_rent=VALUES(amount_rent), platform_fee=VALUES(platform_fee),
         amount_deposit=VALUES(amount_deposit), total=VALUES(total), status='created', upi_txn_ref=NULL`,
        [booking.id, quote.rent, quote.platformFee, quote.deposit, quote.total],
      );
      return res.json({ mode, upiLink, quote, requestId: booking.id, manualVerification: true });
    }

    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
    const order = await razorpay.orders.create({
      amount: Math.round(quote.total * 100), currency: 'INR', receipt: `sharekaro_${booking.id}`,
      notes: { request_id: String(booking.id), borrower_id: String(req.user.id) },
    });
    await pool.execute(
      `INSERT INTO payments (request_id, mode, razorpay_order_id, amount_rent, platform_fee, amount_deposit, total, status)
       VALUES (?, 'razorpay', ?, ?, ?, ?, ?, 'created') ON DUPLICATE KEY UPDATE mode='razorpay',
       razorpay_order_id=VALUES(razorpay_order_id), razorpay_payment_id=NULL, amount_rent=VALUES(amount_rent),
       platform_fee=VALUES(platform_fee), amount_deposit=VALUES(amount_deposit), total=VALUES(total), status='created'`,
      [booking.id, order.id, quote.rent, quote.platformFee, quote.deposit, quote.total],
    );
    return res.json({ mode, orderId: order.id, keyId: process.env.RAZORPAY_KEY_ID,
      amount: order.amount, currency: order.currency, quote, requestId: booking.id });
  } catch (error) { return next(error); }
});

router.post('/verify', async (req, res, next) => {
  const parsed = z.object({
    requestId: z.coerce.number().int().positive(),
    razorpay_order_id: z.string().min(1).max(100),
    razorpay_payment_id: z.string().min(1).max(100),
    razorpay_signature: z.string().min(1).max(200),
  }).safeParse(req.body);
  if (!parsed.success || !process.env.RAZORPAY_KEY_SECRET) return sendError(res, 400, 'PAYMENT_INVALID', req);

  try {
    const input = parsed.data;
    const [rows] = await pool.execute(
      `SELECT p.id, p.total, br.borrower_id FROM payments p JOIN borrow_requests br ON br.id = p.request_id
       WHERE p.request_id = ? AND p.razorpay_order_id = ? AND p.mode = 'razorpay' LIMIT 1`,
      [input.requestId, input.razorpay_order_id],
    );
    if (!rows.length || rows[0].borrower_id !== req.user.id) return sendError(res, 403, 'PAYMENT_INVALID', req);
    const expected = crypto.createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`).digest('hex');
    if (!safeHexEqual(expected, input.razorpay_signature)) return sendError(res, 400, 'PAYMENT_INVALID', req);

    const razorpay = new Razorpay({ key_id: process.env.RAZORPAY_KEY_ID, key_secret: process.env.RAZORPAY_KEY_SECRET });
    const captured = await razorpay.payments.fetch(input.razorpay_payment_id);
    if (captured.order_id !== input.razorpay_order_id || Number(captured.amount) !== Math.round(Number(rows[0].total) * 100) ||
        captured.status !== 'captured') {
      return sendError(res, 400, 'PAYMENT_INVALID', req);
    }
    await recordPaid(rows[0].id, input.requestId, input.razorpay_payment_id);
    return res.json({ paid: true, requestId: input.requestId, paymentId: rows[0].id });
  } catch (error) { return next(error); }
});

router.post('/upi-confirm', async (req, res, next) => {
  const parsed = z.object({
    requestId: z.coerce.number().int().positive(),
    upiTxnRef: z.string().trim().min(6).max(100),
  }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const [rows] = await pool.execute(
      `SELECT p.id AS payment_id, p.mode, p.status AS payment_status, br.owner_id, br.status AS request_status
       FROM payments p JOIN borrow_requests br ON br.id = p.request_id WHERE p.request_id = ? LIMIT 1`,
      [parsed.data.requestId],
    );
    if (!rows.length) return sendError(res, 404, 'PAYMENT_NOT_FOUND', req);
    const payment = rows[0];
    if (req.user.role !== 'admin' && payment.owner_id !== req.user.id) return sendError(res, 403, 'OWNER_ONLY', req);
    if (payment.mode !== 'upi_qr' || payment.payment_status !== 'created' || payment.request_status !== 'accepted') {
      return sendError(res, 409, 'REQUEST_STATE', req);
    }
    await pool.execute('UPDATE payments SET upi_txn_ref = ? WHERE id = ?', [parsed.data.upiTxnRef, payment.payment_id]);
    return res.json({ submitted: true, message: 'UPI_PENDING_CONFIRMATION' });
  } catch (error) { return next(error); }
});

router.post('/confirm-upi', async (req, res, next) => {
  const parsed = z.object({ requestId: z.coerce.number().int().positive() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const [rows] = await pool.execute(
      `SELECT p.id AS payment_id, p.upi_txn_ref, p.mode, p.status AS payment_status,
        br.owner_id, br.status AS request_status FROM payments p JOIN borrow_requests br ON br.id = p.request_id
       WHERE p.request_id = ? LIMIT 1`, [parsed.data.requestId],
    );
    if (!rows.length) return sendError(res, 404, 'PAYMENT_NOT_FOUND', req);
    const payment = rows[0];
    if (req.user.role !== 'admin' && payment.owner_id !== req.user.id) return sendError(res, 403, 'OWNER_ONLY', req);
    if (payment.mode !== 'upi_qr' || payment.payment_status !== 'created' || !payment.upi_txn_ref || payment.request_status !== 'accepted') {
      return sendError(res, 409, 'REQUEST_STATE', req);
    }
    await recordPaid(payment.payment_id, parsed.data.requestId, null);
    return res.json({ paid: true });
  } catch (error) { return next(error); }
});

router.get('/history', async (req, res, next) => {
  try {
    const [payments] = await pool.execute(
      `SELECT p.id, p.request_id, p.mode, p.amount_rent, p.platform_fee, p.amount_deposit, p.total,
        p.status, p.refund_status, p.created_at, i.title_en, i.title_hi,
        borrower.id AS borrower_id, borrower.name AS borrower_name, owner.name AS owner_name
       FROM payments p JOIN borrow_requests br ON br.id = p.request_id JOIN items i ON i.id = br.item_id
       JOIN users borrower ON borrower.id = br.borrower_id JOIN users owner ON owner.id = br.owner_id
       WHERE br.borrower_id = ? OR br.owner_id = ? ORDER BY p.created_at DESC`, [req.user.id, req.user.id],
    );
    return res.json({ payments });
  } catch (error) { return next(error); }
});

router.get('/earnings', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT we.id, we.request_id, we.amount, we.status, we.created_at, i.title_en, i.title_hi
       FROM wallet_earnings we JOIN borrow_requests br ON br.id = we.request_id
       JOIN items i ON i.id = br.item_id WHERE we.owner_id = ? ORDER BY we.created_at DESC`, [req.user.id],
    );
    const totals = rows.reduce((sum, row) => ({
      pending: sum.pending + (row.status === 'pending' ? Number(row.amount) : 0),
      paidOut: sum.paidOut + (row.status === 'paid_out' ? Number(row.amount) : 0),
    }), { pending: 0, paidOut: 0 });
    return res.json({ earnings: rows, totals });
  } catch (error) { return next(error); }
});

router.get('/:id/receipt', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT p.*, br.borrower_id, br.owner_id, br.start_date, br.end_date,
        i.title_en, i.title_hi, i.city, i.area, borrower.name AS borrower_name, owner.name AS owner_name
       FROM payments p JOIN borrow_requests br ON br.id = p.request_id JOIN items i ON i.id = br.item_id
       JOIN users borrower ON borrower.id = br.borrower_id JOIN users owner ON owner.id = br.owner_id
       WHERE p.id = ? LIMIT 1`, [req.params.id],
    );
    if (!rows.length) return sendError(res, 404, 'PAYMENT_NOT_FOUND', req);
    const receipt = rows[0];
    if (![receipt.borrower_id, receipt.owner_id].includes(req.user.id) && req.user.role !== 'admin') {
      return sendError(res, 403, 'OWNER_ONLY', req);
    }
    delete receipt.borrower_id;
    delete receipt.owner_id;
    return res.json({ receipt });
  } catch (error) { return next(error); }
});

async function recordPaid(paymentId, requestId, razorpayPaymentId) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute('SELECT request_id, amount_rent FROM payments WHERE id = ? FOR UPDATE', [paymentId]);
    if (!rows.length) throw new Error('PAYMENT_NOT_FOUND');
    await connection.execute(
      `UPDATE payments SET status = 'paid', razorpay_payment_id = COALESCE(?, razorpay_payment_id), refund_status = 'none'
       WHERE id = ?`, [razorpayPaymentId, paymentId],
    );
    await connection.execute("UPDATE borrow_requests SET status = 'paid', expires_at = NULL WHERE id = ?", [requestId]);
    const [booking] = await connection.execute('SELECT owner_id FROM borrow_requests WHERE id = ?', [requestId]);
    await connection.execute(
      `INSERT INTO wallet_earnings (owner_id, request_id, amount, status) VALUES (?, ?, ?, 'pending')
       ON DUPLICATE KEY UPDATE amount = VALUES(amount)`,
      [booking[0].owner_id, requestId, rows[0].amount_rent],
    );
    await connection.commit();
    const [notice] = await pool.execute(
      `SELECT borrower.email, borrower.name, i.title_en, p.total FROM borrow_requests br
       JOIN users borrower ON borrower.id=br.borrower_id JOIN items i ON i.id=br.item_id
       JOIN payments p ON p.request_id=br.id WHERE br.id=?`, [requestId],
    );
    if (notice[0]) sendReceiptEmail({ email: notice[0].email, name: notice[0].name,
      title: notice[0].title_en, amount: notice[0].total, requestId }).catch((error) => console.warn('Receipt email could not be sent:', error.message));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

async function markPaidByOrder(orderId, paymentId) {
  const [rows] = await pool.execute('SELECT id, request_id FROM payments WHERE razorpay_order_id = ? LIMIT 1', [orderId]);
  if (rows.length) await recordPaid(rows[0].id, rows[0].request_id, paymentId);
}

function safeHexEqual(expected, actual) {
  if (typeof actual !== 'string' || !/^[a-f\d]+$/i.test(actual) || actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'));
}

function safeSignature(body, actual, secret) {
  if (typeof actual !== 'string' || !/^[a-f\d]+$/i.test(actual)) return false;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex');
  return safeHexEqual(expected, actual);
}

module.exports = { router, markPaidByOrder };
