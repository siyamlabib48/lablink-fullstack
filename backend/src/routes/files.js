'use strict';

/**
 * files.js — real file uploads.
 *
 * Files are stored on disk under backend/uploads/ (gitignored) and their
 * metadata lives in the `files` collection of the dummy DB, so the data
 * layer stays the only place business code reads from. Any approved
 * member can fetch a file's content — this is an academy-internal app;
 * visibility of the post/work/message a file is attached to is enforced
 * by those routes, and the content route requires a valid login token
 * (header, or ?token= so <img> tags can load images).
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const multer = require('multer');
const { db } = require('../../db/mockDb');
const { requireAuth, requireAuthFlexible, requireApproved } = require('../middleware');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB per file

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').slice(0, 12);
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: MAX_FILE_BYTES } });

const files = db.collection('files');

function presentFile(record) {
  return {
    id: record.id,
    name: record.original_name,
    mime: record.mime,
    size_bytes: record.size_bytes,
    is_image: String(record.mime || '').startsWith('image/'),
    src: `/api/files/${record.id}/content`,
    created_at: record.created_at,
  };
}

const router = express.Router();

// Upload — JSON APIs use the normal header guard.
router.post('/', requireAuth, requireApproved, (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next({
          status: 400,
          code: 'FILE_TOO_LARGE',
          message: `Files can be at most ${MAX_FILE_BYTES / (1024 * 1024)} MB`,
        });
      }
      return next({ status: 400, code: 'UPLOAD_FAILED', message: err.message || 'Upload failed' });
    }
    if (!req.file) {
      return next({
        status: 400,
        code: 'VALIDATION',
        message: 'Attach a file in the "file" form field',
        details: { field: 'file' },
      });
    }
    const record = files.insert({
      owner_id: req.user.id,
      original_name: req.file.originalname,
      stored_name: req.file.filename,
      mime: req.file.mimetype || 'application/octet-stream',
      size_bytes: req.file.size,
    });
    return res.status(201).json({ file: presentFile(record) });
  });
});

// Content — header token OR ?token= (for <img>/<a>), still login-gated.
router.get('/:id/content', requireAuthFlexible, requireApproved, (req, res, next) => {
  const record = files.findById(req.params.id);
  if (!record) {
    return next({ status: 404, code: 'NOT_FOUND', message: 'File not found' });
  }
  const filePath = path.join(UPLOAD_DIR, record.stored_name);
  if (!fs.existsSync(filePath)) {
    return next({ status: 404, code: 'NOT_FOUND', message: 'File content is missing' });
  }
  res.type(record.mime || 'application/octet-stream');
  const disposition = String(record.mime || '').startsWith('image/') ? 'inline' : 'attachment';
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="${String(record.original_name || 'file').replace(/"/g, '')}"`,
  );
  return res.sendFile(filePath);
});

// Metadata lookup (used by clients to render an attachment chip).
router.get('/:id', requireAuth, requireApproved, (req, res) => {
  const record = files.findById(req.params.id);
  if (!record) throw { status: 404, code: 'NOT_FOUND', message: 'File not found' };
  res.json({ file: presentFile(record) });
});

module.exports = router;
module.exports.presentFile = presentFile;
