const { Router } = require('express');
const multer = require('multer');
const sharp = require('sharp');
const axios = require('axios');
const FormData = require('form-data');
const { z } = require('zod');
const { pool } = require('../config/database');
const { requireAuth } = require('../middleware/auth');
const { sendError, sendSuccess } = require('../utils/messages');

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter(req, file, done) {
    if (!file.mimetype.startsWith('image/')) return done(new Error('IMAGE_REQUIRED'));
    return done(null, true);
  },
});
const itemFields = z.object({
  titleEn: z.string().trim().min(2).max(180),
  titleHi: z.string().trim().max(180).optional().nullable(),
  category: z.string().trim().min(1).max(60),
  description: z.string().trim().min(8).max(4000),
  rentPerDay: z.coerce.number().min(0).max(100000),
  deposit: z.coerce.number().min(0).max(1000000),
  condition: z.enum(['new', 'like_new', 'good', 'fair']),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().max(100).optional().nullable(),
  area: z.string().trim().max(150).optional().nullable(),
  pickupAddress: z.string().trim().max(300).optional().nullable(),
  pincode: z.string().trim().regex(/^\d{6}$/).optional().nullable().or(z.literal('')),
  lat: z.coerce.number().min(-90).max(90).optional().nullable(),
  lng: z.coerce.number().min(-180).max(180).optional().nullable(),
  availableFrom: z.string().date().optional().nullable().or(z.literal('')),
  availableTill: z.string().date().optional().nullable().or(z.literal('')),
});

router.use(requireAuth);

router.post('/classify-image', upload.single('image'), async (req, res) => {
  if (!req.file) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const form = new FormData();
    form.append('image', req.file.buffer, { filename: 'upload-image', contentType: req.file.mimetype });
    const serviceUrl = (process.env.AI_SERVICE_URL || 'http://127.0.0.1:5001').replace(/\/$/, '');
    const response = await axios.post(`${serviceUrl}/classify-image`, form,
      { headers: form.getHeaders(), timeout: 10000, maxBodyLength: 6 * 1024 * 1024 });
    return res.json(response.data);
  } catch (error) {
    return res.json({ label: 'unknown', category: 'others', confidence: 0, fallback: true });
  }
});

router.get('/mine', async (req, res, next) => {
  try {
    const [items] = await pool.execute(
      `SELECT i.id, i.title_en, i.title_hi, i.description, i.rent_per_day, i.deposit,
        i.item_condition, i.city, i.state, i.area, i.is_available, c.slug AS category_slug,
        c.name_en AS category_en, c.name_hi AS category_hi,
        EXISTS(SELECT 1 FROM item_images im WHERE im.item_id=i.id) AS has_image
       FROM items i JOIN categories c ON c.id=i.category_id WHERE i.owner_id=? ORDER BY i.created_at DESC`,
      [req.user.id],
    );
    return res.json({ items });
  } catch (error) { return next(error); }
});

router.get('/', async (req, res, next) => {
  try {
    const where = ['i.is_available = 1'];
    const values = [req.user.id];
    where.push('NOT EXISTS (SELECT 1 FROM blocked_users bu WHERE bu.blocker_id = ? AND bu.blocked_id = i.owner_id)');
    if (req.query.category) { where.push('c.slug = ?'); values.push(String(req.query.category)); }
    if (req.query.city) { where.push('i.city = ?'); values.push(String(req.query.city)); }
    if (req.query.startDate && req.query.endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.startDate)) && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.endDate))) {
      where.push(`NOT EXISTS (SELECT 1 FROM borrow_requests br WHERE br.item_id=i.id
        AND br.status IN ('accepted','paid') AND br.start_date <= ? AND br.end_date >= ?
        AND (br.status='paid' OR br.expires_at > UTC_TIMESTAMP()))`);
      values.push(String(req.query.endDate), String(req.query.startDate));
    }
    if (req.query.q) {
      where.push('(i.title_en LIKE ? OR i.title_hi LIKE ? OR i.description LIKE ?)');
      const term = `%${String(req.query.q).slice(0, 80)}%`;
      values.push(term, term, term);
    }
    if (req.query.maxPrice !== undefined && req.query.maxPrice !== '') {
      const maxPrice = Number(req.query.maxPrice);
      if (Number.isFinite(maxPrice) && maxPrice >= 0) { where.push('i.rent_per_day <= ?'); values.push(maxPrice); }
    }
    if (req.query.free === 'true') where.push('i.rent_per_day = 0');
    const limit = Math.min(Math.max(Number(req.query.limit) || 60, 1), 100);
    const [rows] = await pool.execute(
      `SELECT i.id, i.title_en, i.title_hi, i.description, i.rent_per_day, i.deposit,
        i.item_condition, i.city, i.state, i.area, i.lat, i.lng, i.available_from, i.available_till,
        c.slug AS category_slug, c.name_en AS category_en, c.name_hi AS category_hi,
        u.id AS owner_id, u.name AS owner_name, u.avatar_url,
        COALESCE(r.avg_rating, 0) AS owner_rating, COALESCE(r.review_count, 0) AS review_count,
        EXISTS(SELECT 1 FROM item_images im WHERE im.item_id = i.id) AS has_image
       FROM items i JOIN categories c ON c.id = i.category_id JOIN users u ON u.id = i.owner_id
       LEFT JOIN (SELECT reviewee_id, AVG(rating) avg_rating, COUNT(*) review_count FROM reviews GROUP BY reviewee_id) r
        ON r.reviewee_id = u.id
       WHERE ${where.join(' AND ')} ORDER BY i.created_at DESC LIMIT ${limit}`,
      values,
    );
    const userLat = Number(req.query.lat);
    const userLng = Number(req.query.lng);
    let items = rows.map((item) => ({
      ...item,
      distance_km: Number.isFinite(userLat) && Number.isFinite(userLng) && item.lat !== null && item.lng !== null
        ? haversine(userLat, userLng, Number(item.lat), Number(item.lng)) : null,
    }));
    const [blockedRows] = await pool.execute('SELECT blocked_id FROM blocked_users WHERE blocker_id = ?', [req.user.id]);
    const blocked = new Set(blockedRows.map((row) => Number(row.blocked_id)));
    items = items.filter((item) => !blocked.has(Number(item.owner_id)));
    if (req.query.maxDistance) {
      const maxDistance = Number(req.query.maxDistance);
      if (Number.isFinite(maxDistance) && maxDistance > 0) items = items.filter((item) => item.distance_km !== null && item.distance_km <= maxDistance);
    }
    return res.json({ items });
  } catch (error) { return next(error); }
});

router.get('/:id/image', async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT image_data, mime_type FROM item_images WHERE item_id = ? ORDER BY id DESC LIMIT 1', [req.params.id]);
    if (!rows.length) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    res.set('Content-Type', rows[0].mime_type);
    res.set('Cache-Control', 'public, max-age=86400');
    return res.send(rows[0].image_data);
  } catch (error) { return next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT i.*, c.slug AS category_slug, c.name_en AS category_en, c.name_hi AS category_hi,
        u.id AS owner_id, u.name AS owner_name, u.city AS owner_city, u.avatar_url,
        COALESCE(r.avg_rating, 0) AS owner_rating, COALESCE(r.review_count, 0) AS review_count
       FROM items i JOIN categories c ON c.id = i.category_id JOIN users u ON u.id = i.owner_id
       LEFT JOIN (SELECT reviewee_id, AVG(rating) avg_rating, COUNT(*) review_count FROM reviews GROUP BY reviewee_id) r
        ON r.reviewee_id = u.id WHERE i.id = ? LIMIT 1`,
      [req.params.id],
    );
    if (!rows.length) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    const item = rows[0];
    const [blocked] = await pool.execute(
      'SELECT blocker_id FROM blocked_users WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1',
      [req.user.id, item.owner_id, item.owner_id, req.user.id],
    );
    if (blocked.length) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    const [paid] = await pool.execute(
      `SELECT id FROM borrow_requests WHERE item_id = ? AND borrower_id = ? AND status IN ('paid','returned') LIMIT 1`,
      [item.id, req.user.id],
    );
    const maySeePickup = item.owner_id === req.user.id || paid.length > 0;
    if (maySeePickup) {
      item.pickup_address = item.pickup_address;
      const [owner] = await pool.execute('SELECT phone FROM users WHERE id = ?', [item.owner_id]);
      item.owner_phone = owner[0]?.phone || null;
    } else {
      delete item.pickup_address;
      delete item.owner_phone;
    }
    const [reviews] = await pool.execute(
      `SELECT r.rating, r.comment, r.created_at, u.name AS reviewer_name FROM reviews r
       JOIN users u ON u.id = r.reviewer_id WHERE r.reviewee_id = ? ORDER BY r.created_at DESC LIMIT 10`,
      [item.owner_id],
    );
    return res.json({ item, reviews });
  } catch (error) { return next(error); }
});

router.post('/', (req, res, next) => upload.single('photo')(req, res, (error) => {
  if (error) return sendError(res, 400, 'INVALID_INPUT', req);
  return next();
}), async (req, res, next) => {
  const parsed = itemFields.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req, { fields: parsed.error.flatten().fieldErrors });
  const value = parsed.data;
  try {
    const [categories] = await pool.execute('SELECT id FROM categories WHERE slug = ? LIMIT 1', [value.category]);
    if (!categories.length) return sendError(res, 400, 'INVALID_INPUT', req);
    const [result] = await pool.execute(
      `INSERT INTO items (owner_id, category_id, title_en, title_hi, description, rent_per_day, deposit,
        item_condition, city, state, area, pickup_address, pincode, lat, lng, available_from, available_till)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, categories[0].id, value.titleEn, value.titleHi || null, value.description,
        value.rentPerDay, value.deposit, value.condition, value.city, value.state || null, value.area || null,
        value.pickupAddress || null, value.pincode || null, value.lat ?? null, value.lng ?? null,
        value.availableFrom || null, value.availableTill || null],
    );
    if (req.file) {
      const image = await sharp(req.file.buffer).rotate().resize(800, 800, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
      await pool.execute('INSERT INTO item_images (item_id, mime_type, image_data) VALUES (?, ?, ?)', [result.insertId, 'image/webp', image]);
    }
    return res.status(201).json({ id: result.insertId, message: 'ITEM_CREATED' });
  } catch (error) { return next(error); }
});

router.put('/:id', async (req, res, next) => {
  const parsed = itemFields.safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  try {
    const value = parsed.data;
    const [result] = await pool.execute(
      `UPDATE items i JOIN categories c ON c.slug = ? SET i.category_id = c.id, i.title_en = ?,
       i.title_hi = ?, i.description = ?, i.rent_per_day = ?, i.deposit = ?, i.item_condition = ?,
       i.city = ?, i.state = ?, i.area = ?, i.pickup_address = ?, i.pincode = ?, i.lat = ?, i.lng = ?,
       i.available_from = ?, i.available_till = ? WHERE i.id = ? AND i.owner_id = ?`,
      [value.category, value.titleEn, value.titleHi || null, value.description, value.rentPerDay,
       value.deposit, value.condition, value.city, value.state || null, value.area || null, value.pickupAddress || null,
       value.pincode || null, value.lat ?? null, value.lng ?? null, value.availableFrom || null,
       value.availableTill || null, req.params.id, req.user.id],
    );
    if (!result.affectedRows) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    return sendSuccess(res, 200, 'ITEM_CREATED', req);
  } catch (error) { return next(error); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const [result] = await pool.execute('UPDATE items SET is_available = 0 WHERE id = ? AND owner_id = ?', [req.params.id, req.user.id]);
    if (!result.affectedRows) return sendError(res, 404, 'ITEM_NOT_FOUND', req);
    return res.json({ ok: true });
  } catch (error) { return next(error); }
});

module.exports = router;

function haversine(lat1, lng1, lat2, lng2) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitude = radians(lat2 - lat1);
  const longitude = radians(lng2 - lng1);
  const value = Math.sin(latitude / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(longitude / 2) ** 2;
  return Number((6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value))).toFixed(1));
}
