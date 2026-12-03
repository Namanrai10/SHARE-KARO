const { Router } = require('express');
const multer = require('multer');
const axios = require('axios');
const FormData = require('form-data');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/messages');

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
router.use(requireAuth);

router.post('/', async (req, res, next) => {
  const parsed = z.object({ query: z.string().trim().min(1).max(200), city: z.string().trim().max(100).optional() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const { query, city } = parsed.data;
    await pool.execute('INSERT INTO search_history (user_id, query_text) VALUES (?, ?)', [req.user.id, query]);
    const [items] = await pool.execute(
      `SELECT i.id, i.title_en AS title, i.title_hi AS title_hi, i.description,
        c.name_en AS category, c.name_hi AS category_hi, i.city, i.state, i.rent_per_day, i.deposit
       FROM items i JOIN categories c ON c.id = i.category_id WHERE i.is_available = 1
       ORDER BY i.created_at DESC LIMIT 200`,
    );
    let rankedIds = [];
    let intent = {};
    try {
      const response = await axios.post(`${aiBase()}/semantic-search`, { query, items }, { timeout: 10000 });
      rankedIds = response.data.ids || [];
      intent = response.data.intent || {};
    } catch (error) { console.warn('AI search fallback used:', error.code || error.message); }

    const [blockedRows] = await pool.execute('SELECT blocked_id FROM blocked_users WHERE blocker_id=?', [req.user.id]);
    const blocked = new Set(blockedRows.map((row) => Number(row.blocked_id)));
    let results = [];
    if (rankedIds.length) {
      const idSet = [...new Set(rankedIds.map(Number).filter(Number.isFinite))].slice(0, 60);
      if (idSet.length) {
        const placeholders = idSet.map(() => '?').join(',');
        const [matches] = await pool.execute(listingQuery(`i.id IN (${placeholders}) AND i.is_available=1`, Boolean(city)), city ? [...idSet, city] : idSet);
        const byId = new Map(matches.map((item) => [item.id, item]));
        results = idSet.map((id) => byId.get(id)).filter((item) => item && !blocked.has(Number(item.owner_id)));
      }
    }
    if (!results.length) {
      const words = query.toLowerCase().split(/\s+/).filter((word) => word.length > 2).slice(0, 5);
      const clauses = words.map(() => '(i.title_en LIKE ? OR i.title_hi LIKE ? OR i.description LIKE ? OR c.name_en LIKE ? OR c.name_hi LIKE ?)');
      const values = words.flatMap((word) => { const pattern = `%${word}%`; return [pattern, pattern, pattern, pattern, pattern]; });
      const filter = clauses.length ? clauses.join(' OR ') : '1=1';
      const [matches] = await pool.execute(listingQuery(`(${filter}) AND i.is_available=1`, Boolean(city)), city ? [...values, city] : values);
      results = matches.filter((item) => !blocked.has(Number(item.owner_id)));
    }
    if (!results.length) {
      const [newest] = await pool.execute(listingQuery('i.is_available=1', Boolean(city)), city ? [city] : []);
      results = newest.filter((item) => !blocked.has(Number(item.owner_id)));
    }
    if (intent.free) results = results.filter((item) => Number(item.rent_per_day) === 0);
    if (intent.max_price !== null && intent.max_price !== undefined) {
      results = results.filter((item) => Number(item.rent_per_day) <= Number(intent.max_price));
    }
    return res.json({ items: results, intent, ai: rankedIds.length > 0 });
  } catch (error) { return next(error); }
});

router.post('/classify-image', upload.single('image'), async (req, res) => {
  if (!req.file) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const form = new FormData();
    form.append('image', req.file.buffer, { filename: 'upload-image', contentType: req.file.mimetype });
    const response = await axios.post(`${aiBase()}/classify-image`, form, { headers: form.getHeaders(), timeout: 10000, maxBodyLength: 6 * 1024 * 1024 });
    return res.json(response.data);
  } catch (error) {
    return res.json({ label: 'unknown', category: 'others', confidence: 0, fallback: true });
  }
});

router.get('/', recommendations);
router.get('/recommendations', recommendations);

async function recommendations(req, res, next) {
  try {
    const [history] = await pool.execute('SELECT query_text FROM search_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 10', [req.user.id]);
    const [borrowed] = await pool.execute(
      `SELECT i.title_en AS title, c.name_en AS category FROM borrow_requests br
       JOIN items i ON i.id = br.item_id JOIN categories c ON c.id = i.category_id
       WHERE br.borrower_id = ? ORDER BY br.created_at DESC LIMIT 10`, [req.user.id],
    );
    const [blockedRows] = await pool.execute('SELECT blocked_id FROM blocked_users WHERE blocker_id=?', [req.user.id]);
    const blocked = new Set(blockedRows.map((row) => Number(row.blocked_id)));
    const [catalog] = await pool.execute(listingQuery('i.is_available = 1', false), []);
    const newest = catalog.filter((item) => !blocked.has(Number(item.owner_id)));
    let rankedIds = [];
    try {
      const response = await axios.post(`${aiBase()}/recommend`, {
        history: history.map((entry) => entry.query_text), borrowed, items: newest,
      }, { timeout: 10000 });
      rankedIds = response.data.ids || [];
    } catch (error) { console.warn('AI recommendations fallback used:', error.code || error.message); }
    const byId = new Map(newest.map((item) => [item.id, item]));
    const results = rankedIds.map((id) => byId.get(Number(id))).filter(Boolean);
    return res.json({ items: (results.length ? results : newest).slice(0, 12), ai: results.length > 0 });
  } catch (error) { return next(error); }
}

function listingQuery(filter, includeCity) {
  const cityClause = includeCity ? ' AND i.city = ?' : '';
  return `SELECT i.id, i.title_en, i.title_hi, i.description, i.rent_per_day, i.deposit,
    i.item_condition, i.city, i.state, i.area, i.lat, i.lng, c.slug AS category_slug,
        c.name_en AS category_en, c.name_hi AS category_hi, u.id AS owner_id, u.name AS owner_name,
    COALESCE(r.avg_rating,0) AS owner_rating,
    EXISTS(SELECT 1 FROM item_images im WHERE im.item_id=i.id) AS has_image
    FROM items i JOIN categories c ON c.id=i.category_id JOIN users u ON u.id=i.owner_id
    LEFT JOIN (SELECT reviewee_id, AVG(rating) avg_rating FROM reviews GROUP BY reviewee_id) r ON r.reviewee_id=u.id
    WHERE ${filter}${cityClause} ORDER BY i.created_at DESC LIMIT 60`;
}

function aiBase() {
  return (process.env.AI_SERVICE_URL || 'http://127.0.0.1:5001').replace(/\/$/, '');
}

module.exports = router;
