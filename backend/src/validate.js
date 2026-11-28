'use strict';

/**
 * validate.js — small input-validation helpers.
 * Every failure throws a plain error object understood by the central
 * error handler: { status: 400, code: 'VALIDATION', message, details }.
 */

function validationError(message, details) {
  return { status: 400, code: 'VALIDATION', message, details };
}

function requireFields(obj, fields) {
  const missing = fields.filter((f) => {
    const v = obj ? obj[f] : undefined;
    return v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
  });
  if (missing.length) {
    throw validationError(`Missing required field(s): ${missing.join(', ')}`, { fields: missing });
  }
}

function isEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function requireEmail(value) {
  if (!isEmail(value)) {
    throw validationError('Invalid email address', { field: 'email' });
  }
}

function maxLen(value, max, field) {
  if (typeof value === 'string' && value.length > max) {
    throw validationError(`${field} must be at most ${max} characters`, { field, max });
  }
}

function minLen(value, min, field) {
  if (typeof value !== 'string' || value.length < min) {
    throw validationError(`${field} must be at least ${min} characters`, { field, min });
  }
}

function oneOf(value, allowed, field) {
  if (!allowed.includes(value)) {
    throw validationError(`${field} must be one of: ${allowed.join(', ')}`, { field, allowed });
  }
}

module.exports = { validationError, requireFields, isEmail, requireEmail, maxLen, minLen, oneOf };
