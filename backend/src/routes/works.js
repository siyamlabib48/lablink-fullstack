'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { VISIBILITIES, authorEmbed, canViewContent, canModerateContent } = require('../access');

const router = express.Router();
const works = db.collection('works');

const WORK_TYPES = ['social_post', 'word_sheet', 'illustrator', 'wordpress', 'other'];
const QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB per member

function usedBytes(userId) {
  return works
    .find((w) => w.author_id === userId && !w.deleted)
    .reduce((sum, w) => sum + (w.size_bytes || 0), 0);
}

function presentWork(work) {
  return { ...work, author: authorEmbed(work.author_id) };
}

router.get('/quota', (req, res) => {
  const used = usedBytes(req.user.id);
  res.json({
    quota: { used_bytes: used, quota_bytes: QUOTA_BYTES, remaining_bytes: QUOTA_BYTES - used },
  });
});

router.get('/', (req, res) => {
  const viewer = req.user;
  let list;
  if (req.query.view === 'mine') {
    list = works.find((w) => w.author_id === viewer.id && !w.deleted);
  } else {
    list = works.find((w) => canViewContent(w, viewer));
  }
  list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ works: list.map(presentWork) });
});

router.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['type', 'title']);
  oneOf(body.type, WORK_TYPES, 'type');
  maxLen(body.title, 200, 'title');
  const size = body.size_bytes === undefined ? 0 : body.size_bytes;
  if (!Number.isInteger(size) || size < 0) {
    throw { status: 400, code: 'VALIDATION', message: 'size_bytes must be a non-negative integer', details: { field: 'size_bytes' } };
  }
  const visibility = body.visibility || 'academy';
  oneOf(visibility, VISIBILITIES, 'visibility');
  const used = usedBytes(req.user.id);
  if (used + size > QUOTA_BYTES) {
    throw {
      status: 400,
      code: 'QUOTA_EXCEEDED',
      message: 'This upload would exceed your 500 MB storage quota',
      details: { used_bytes: used, quota_bytes: QUOTA_BYTES },
    };
  }
  const work = works.insert({
    author_id: req.user.id,
    type: body.type,
    title: body.title,
    description: body.description || '',
    link: body.link || '',
    cover_url: body.cover_url || '',
    size_bytes: size,
    visibility,
    batch_id: req.user.batch_id,
    lab: req.user.lab || '',
    deleted: false,
  });
  res.status(201).json({ work: presentWork(work) });
});

router.delete('/:id', (req, res) => {
  const work = works.findById(req.params.id);
  if (!work || work.deleted) throw { status: 404, code: 'NOT_FOUND', message: 'Work not found' };
  if (!canModerateContent(work, req.user)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot delete this work' };
  }
  works.update(work.id, { deleted: true });
  res.json({ deleted: true });
});

module.exports = router;
