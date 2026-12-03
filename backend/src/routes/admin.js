const { Router } = require('express');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');
const { sendError } = require('../utils/messages');

const router = Router();
router.use(requireAuth, requireAdmin);

router.get('/stats', async (req, res, next) => {
  try {
    const [[users]] = await pool.query('SELECT COUNT(*) AS total FROM users');
    const [[items]] = await pool.query('SELECT COUNT(*) AS total FROM items WHERE is_available = 1');
    const [[requests]] = await pool.query("SELECT COUNT(*) AS total FROM borrow_requests WHERE status IN ('paid','returned')");
    const [[money]] = await pool.query("SELECT COALESCE(SUM(platform_fee),0) AS fees, COALESCE(SUM(amount_rent),0) AS rent FROM payments WHERE status IN ('paid','partial_refund','refunded')");
    const [[reports]] = await pool.query("SELECT COUNT(*) AS total FROM reports WHERE status IN ('open','reviewing')");
    const [[pendingPayments]] = await pool.query("SELECT COUNT(*) AS total FROM payments WHERE mode='upi_qr' AND status='created' AND upi_txn_ref IS NOT NULL");
    const [categories] = await pool.query(
      `SELECT c.slug, c.name_en, c.name_hi, COUNT(i.id) AS total FROM categories c
       LEFT JOIN items i ON i.category_id=c.id GROUP BY c.id ORDER BY total DESC LIMIT 8`,
    );
    const [[savings]] = await pool.query(
      `SELECT COALESCE(SUM(p.amount_rent * 2),0) AS estimate FROM payments p
       WHERE p.status IN ('paid','partial_refund','refunded')`,
    );
    return res.json({ stats: { users: users.total, items: items.total, requests: requests.total,
      fees: Number(money.fees), rent: Number(money.rent), estimatedSavings: Number(savings.estimate),
      openReports: reports.total, pendingPayments: pendingPayments.total }, categories });
  } catch (error) { return next(error); }
});

router.get('/payments', async (req, res, next) => {
  try {
    const [payments] = await pool.execute(
      `SELECT p.id, p.request_id, p.total, p.mode, p.status, p.upi_txn_ref, p.created_at,
        i.title_en, i.title_hi, borrower.name AS borrower_name, owner.name AS owner_name
       FROM payments p JOIN borrow_requests br ON br.id=p.request_id JOIN items i ON i.id=br.item_id
       JOIN users borrower ON borrower.id=br.borrower_id JOIN users owner ON owner.id=br.owner_id
       WHERE p.mode='upi_qr' AND p.status='created' ORDER BY p.created_at DESC LIMIT 100`,
    );
    return res.json({ payments });
  } catch (error) { return next(error); }
});

router.get('/reports', async (req, res, next) => {
  try {
    const [reports] = await pool.query(
      `SELECT r.id, r.reason, r.status, r.created_at, reporter.name AS reporter_name,
        reported.name AS reported_name, i.title_en, i.title_hi, r.item_id
       FROM reports r JOIN users reporter ON reporter.id=r.reporter_id
       LEFT JOIN users reported ON reported.id=r.reported_user_id LEFT JOIN items i ON i.id=r.item_id
       WHERE r.status IN ('open','reviewing') ORDER BY r.created_at DESC LIMIT 100`,
    );
    return res.json({ reports });
  } catch (error) { return next(error); }
});

router.get('/earnings', async (req, res, next) => {
  try {
    const [earnings] = await pool.query(
      `SELECT we.id, we.owner_id, we.request_id, we.amount, we.created_at,
        owner.name AS owner_name, i.title_en, i.title_hi
       FROM wallet_earnings we JOIN users owner ON owner.id=we.owner_id
       JOIN borrow_requests br ON br.id=we.request_id JOIN items i ON i.id=br.item_id
       WHERE we.status='pending' ORDER BY we.created_at ASC LIMIT 100`,
    );
    return res.json({ earnings });
  } catch (error) { return next(error); }
});

router.get('/refunds', async (req, res, next) => {
  try {
    const [refunds] = await pool.query(
      `SELECT p.id, p.request_id, p.amount_deposit, p.refund_status, p.status,
        i.title_en, borrower.name AS borrower_name, owner.name AS owner_name
       FROM payments p JOIN borrow_requests br ON br.id=p.request_id JOIN items i ON i.id=br.item_id
       JOIN users borrower ON borrower.id=br.borrower_id JOIN users owner ON owner.id=br.owner_id
       WHERE p.refund_status='pending_manual' ORDER BY p.updated_at ASC LIMIT 100`,
    );
    return res.json({ refunds });
  } catch (error) { return next(error); }
});

router.put('/refunds/:id/complete', async (req, res, next) => {
  try {
    const [result] = await pool.execute(
      `UPDATE payments SET refund_status='completed', status=IF(amount_deposit >= total,'refunded','partial_refund')
       WHERE id=? AND refund_status='pending_manual'`, [req.params.id],
    );
    if (!result.affectedRows) return sendError(res, 404, 'NOT_FOUND', req);
    return res.json({ completed: true });
  } catch (error) { return next(error); }
});

router.put('/reports/:id/resolve', async (req, res, next) => {
  try {
    const [result] = await pool.execute("UPDATE reports SET status='resolved' WHERE id=? AND status IN ('open','reviewing')", [req.params.id]);
    if (!result.affectedRows) return sendError(res, 404, 'NOT_FOUND', req);
    return res.json({ resolved: true });
  } catch (error) { return next(error); }
});

router.put('/earnings/:id/paid-out', async (req, res, next) => {
  const parsed = z.object({}).safeParse(req.body || {});
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const [result] = await pool.execute("UPDATE wallet_earnings SET status='paid_out' WHERE id=? AND status='pending'", [req.params.id]);
    if (!result.affectedRows) return sendError(res, 404, 'NOT_FOUND', req);
    return res.json({ paidOut: true });
  } catch (error) { return next(error); }
});

module.exports = router;
