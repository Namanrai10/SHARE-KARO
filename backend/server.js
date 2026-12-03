require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');
const authRoutes = require('./src/routes/auth');
const itemRoutes = require('./src/routes/items');
const searchRoutes = require('./src/routes/search');
const requestRoutes = require('./src/routes/requests');
const { router: paymentRoutes } = require('./src/routes/payments');
const communityRoutes = require('./src/routes/community');
const adminRoutes = require('./src/routes/admin');
const locationRoutes = require('./src/routes/location');
const { notFound, errorHandler } = require('./src/middleware/errors');
const { sendError } = require('./src/utils/messages');
const { pool } = require('./src/config/database');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error('CORS_ORIGIN_DENIED'));
    },
    credentials: true,
  }),
);
app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => sendError(res, 429, 'RATE_LIMITED', req),
});
app.use('/api', apiLimiter);

const openApi = {
  openapi: '3.0.3',
  info: {
    title: 'ShareKaro API',
    version: '1.0.0',
    description: 'Authentication, listings, borrowing, payments, community safety, and admin endpoints.',
  },
  servers: [{ url: '/api' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      AuthError: {
        type: 'object',
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          messages: { type: 'object', properties: { en: { type: 'string' }, hi: { type: 'string' } } },
        },
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Check API and database status',
        responses: { 200: { description: 'Service is ready' }, 503: { description: 'Database unavailable' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Create an account and send a verification code',
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object' } } } },
        responses: { 201: { description: 'Account created; verify the code' }, 400: { description: 'Invalid input' } },
      },
    },
    '/auth/verify-otp': {
      post: { summary: 'Verify an email code', responses: { 200: { description: 'Email verified' } } },
    },
    '/auth/resend-otp': {
      post: { summary: 'Resend an email code', responses: { 200: { description: 'Request handled' } } },
    },
    '/auth/login': {
      post: { summary: 'Sign in and receive a seven-day JWT', responses: { 200: { description: 'Signed in' } } },
    },
    '/auth/forgot-password': {
      post: { summary: 'Send a password reset code', responses: { 200: { description: 'Request handled' } } },
    },
    '/auth/reset-password': {
      post: { summary: 'Set a new password using the reset code', responses: { 200: { description: 'Password changed' } } },
    },
    '/auth/change-password': {
      post: {
        summary: 'Change the signed-in user password',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Password changed' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get the signed-in user profile',
        security: [{ bearerAuth: [] }],
        responses: { 200: { description: 'Current user' } },
      },
    },
    '/items': {
      get: { summary: 'Browse available items', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Item list' } } },
      post: { summary: 'Create an item listing', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Item listed' } } },
    },
    '/requests': {
      post: { summary: 'Request an item for selected dates', security: [{ bearerAuth: [] }], responses: { 201: { description: 'Request created with server quote' } } },
    },
    '/payments/create-order': {
      post: { summary: 'Create a Razorpay order or UPI QR payment', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Checkout information' } } },
    },
    '/search': {
      post: { summary: 'Search with Hindi, Hinglish, or English text', security: [{ bearerAuth: [] }], responses: { 200: { description: 'Ranked results' } } },
    },
  },
};

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (error) {
    const errorCode = error && typeof error === 'object' && 'code' in error ? error.code : 'unknown';
    console.error('Database health check failed:', errorCode || 'unknown');
    return sendError(res, 503, 'SERVICE_UNAVAILABLE', req, { status: 'unavailable' });
  }
});
app.get('/api/openapi.json', (req, res) => res.json(openApi));
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApi));
app.use('/api/auth', authRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/recommendations', searchRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api', communityRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/location', locationRoutes);
app.use(notFound);
app.use(errorHandler);

const port = Number(process.env.PORT) || 5000;
app.listen(port, '0.0.0.0', () => {
  console.log(`ShareKaro API listening on port ${port}`);
});

const expiryJob = setInterval(async () => {
  try {
    await pool.execute(
      `UPDATE borrow_requests SET status='expired' WHERE status='accepted' AND expires_at < UTC_TIMESTAMP()`,
    );
  } catch (error) {
    console.error('Request expiry job could not run:', error.message);
  }
}, 60 * 60 * 1000);
expiryJob.unref();
