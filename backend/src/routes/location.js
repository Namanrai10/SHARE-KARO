const { Router } = require('express');
const axios = require('axios');
const { z } = require('zod');
const { requireAuth } = require('../middleware/auth');
const { sendError } = require('../utils/messages');

const router = Router();
router.use(requireAuth);

// Nominatim asks clients to cache lookups and stay under one request per second.
const cache = new Map();
let lastLookupAt = 0;

router.post('/geocode', async (req, res, next) => {
  const parsed = z.object({ city: z.string().trim().min(2).max(100), area: z.string().trim().max(150).optional(), pincode: z.string().trim().max(6).optional() }).safeParse(req.body);
  if (!parsed.success) return sendError(res, 400, 'INVALID_INPUT', req);
  const query = [parsed.data.area, parsed.data.city, parsed.data.pincode, 'India'].filter(Boolean).join(', ');
  const cacheKey = query.toLowerCase();
  if (cache.has(cacheKey)) return res.json({ ...cache.get(cacheKey), cached: true });
  const wait = 1000 - (Date.now() - lastLookupAt);
  if (wait > 0) return sendError(res, 429, 'RATE_LIMITED', req);
  lastLookupAt = Date.now();
  try {
    const response = await axios.get('https://nominatim.openstreetmap.org/search', {
      params: { q: query, format: 'jsonv2', limit: 1 },
      headers: {
        'User-Agent': process.env.NOMINATIM_USER_AGENT || 'ShareKaro/1.0 (student resource-sharing project)',
        Referer: (process.env.CLIENT_URL || '').split(',')[0].trim() || 'https://sharekaro.example',
      },
      timeout: 8000,
    });
    const result = response.data?.[0];
    if (!result) return res.json({ found: false });
    const value = { found: true, lat: Number(result.lat), lng: Number(result.lon), displayName: result.name || parsed.data.area || parsed.data.city };
    cache.set(cacheKey, value);
    if (cache.size > 1000) cache.delete(cache.keys().next().value);
    return res.json(value);
  } catch (error) { return next(error); }
});

module.exports = router;
