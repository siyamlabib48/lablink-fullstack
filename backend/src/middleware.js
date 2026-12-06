'use strict';

const jwt = require('jsonwebtoken');
const { db } = require('../db/mockDb');

function jwtSecret() {
  return process.env.JWT_SECRET || 'dev-secret';
}

function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, jwtSecret(), { expiresIn: '7d' });
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return next({ status: 401, code: 'UNAUTHORIZED', message: 'Missing bearer token' });
  }
  try {
    const payload = jwt.verify(header.slice('Bearer '.length), jwtSecret());
    const user = db.collection('users').findById(payload.sub);
    if (!user) {
      return next({ status: 401, code: 'UNAUTHORIZED', message: 'Account no longer exists' });
    }
    req.user = user;
    return next();
  } catch (err) {
    return next({ status: 401, code: 'INVALID_TOKEN', message: 'Invalid or expired token' });
  }
}

/**
 * Like requireAuth, but also accepts the token as a `?token=` query
 * parameter. Used ONLY by the file-content route so the browser can load
 * uploaded images/files with <img>/<a> tags, which cannot set headers.
 */
function requireAuthFlexible(req, res, next) {
  if (!req.headers.authorization && req.query && req.query.token) {
    req.headers.authorization = `Bearer ${req.query.token}`;
  }
  return requireAuth(req, res, next);
}

/** Blocks accounts whose sign-up has not been approved yet. */
function requireApproved(req, res, next) {
  if (!req.user) {
    return next({ status: 401, code: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  if (req.user.approval_status !== 'approved') {
    return next({
      status: 403,
      code: 'NOT_APPROVED',
      message: 'Your account is waiting for approval',
    });
  }
  return next();
}

function notFound(req, res, next) {
  next({ status: 404, code: 'NOT_FOUND', message: `No route for ${req.method} ${req.originalUrl}` });
}

/** Central error handler — every error leaves as { error: { code, message, details? } }. */
function errorHandler(err, req, res, next) {
  // eslint-disable-line no-unused-vars
  const status = err && err.status ? err.status : 500;
  const body = {
    error: {
      code: (err && err.code) || (status === 500 ? 'INTERNAL' : 'ERROR'),
      message: (err && err.message) || 'Internal server error',
    },
  };
  if (err && err.details) body.error.details = err.details;
  if (status === 500) {
    // eslint-disable-next-line no-console
    console.error(err);
  }
  res.status(status).json(body);
}

module.exports = { signToken, requireAuth, requireAuthFlexible, requireApproved, notFound, errorHandler };
