const { wantsHtml } = require('../utils/requestType');
const { logger } = require('../utils/logger');

function getSafeErrorMessage(err, isProduction) {
  if (!err) return isProduction ? 'An internal error occurred.' : 'Unknown error';

  const isClientError = err.status && err.status >= 400 && err.status < 500;
  if (!isClientError && isProduction) {
    return 'An internal error occurred.';
  }

  const message = err.message || (isClientError ? 'Bad Request' : 'Internal server error');
  if (isProduction && isClientError) {
    return sanitizeClientErrorMessage(message);
  }

  return message;
}

function sanitizeClientErrorMessage(message) {
  if (!message || typeof message !== 'string') return 'Bad Request';

  const safePatterns = [
    'validation',
    'not found',
    'unauthorized',
    'forbidden',
    'bad request',
    'conflict',
    'duplicate',
    'required',
    'invalid',
  ];

  const lowerMessage = message.toLowerCase();
  const isSafeMessage = safePatterns.some(pattern => lowerMessage.includes(pattern));

  return isSafeMessage ? message : 'Bad Request';
}

function errorHandler(err, req, res, next) {
  const isProduction = process.env.NODE_ENV === 'production';

  if (err.name === 'CastError') {
    err.status = 400;
    err.message = `Invalid ${err.path || 'format'}`;
  } else if (err.name === 'ValidationError') {
    err.status = 400;
    const messages = err.errors ? Object.values(err.errors).map(val => val.message) : [];
    err.message = messages.join(', ') || 'Validation Error';
  } else if (err.code === 11000) {
    err.status = 409;
    err.message = 'Duplicate field value entered';
  }

  const logPayload = {
    status: err.status || 500,
    message: err.message,
    method: req.method,
    path: req.path,
    ip: req.ip,
    requestId: req.requestId,
    traceId: req.traceContext?.traceId,
    err,
  };
  if (req.log && typeof req.log.error === 'function') {
    req.log.error('http_error', logPayload);
  } else {
    logger.error('http_error', logPayload);
  }

  if (res.headersSent) return next(err);

  const status = err.status && Number.isInteger(err.status) ? err.status : 500;
  const message = getSafeErrorMessage(err, isProduction);
  if (status === 503 && err.retryAfter === 2) res.set("Retry-After", "2");
  res.set("X-Robots-Tag", "noindex, nofollow");

  if (wantsHtml(req)) {
    return res.status(status).render('error', {
      error: message
    });
  }

  res.status(status).json({ success: false, message, error: message });
}

module.exports = errorHandler;
