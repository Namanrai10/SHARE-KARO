const { sendError } = require('../utils/messages');

function notFound(req, res) {
  return sendError(res, 404, 'NOT_FOUND', req);
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  if (error.message === 'CORS_ORIGIN_DENIED') return sendError(res, 403, 'CORS_DENIED', req);
  console.error('Request failed:', error.message);
  return sendError(res, 500, 'SERVER_ERROR', req);
}

module.exports = { notFound, errorHandler };
