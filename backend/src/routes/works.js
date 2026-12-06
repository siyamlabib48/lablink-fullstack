'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { VISIBILITIES, authorEmbed, canViewContent, canModerateContent, isStaff } = require('../access');
const { notify, actorName } = require('../notify');
const { presentFile } = require('./files');

const router = express.Router();
const works = db.collection('works');
const files = db.collection('files');
const feedbackRows = db.collection('work_feedback');

/** Validate an uploaded file owned by the requester (optionally images only). */
function loadOwnFile(fileId, userId, { imageOnly = false } = {}) {
  const file = files.findById(fileId);
  if (
    !file ||
    file.owner_id !== userId ||
    (imageOnly && !String(file.mime || '').startsWith('image/'))
  ) {
    throw {
      status: 400,
      code: 'VALIDATION',
      message: imageOnly
        ? 'cover_file_id must be one of your own uploaded images'
        : 'file_id must be one of your own uploaded files',
      details: { field: imageOnly ? 'cover_file_id' : 'file_id' },
    };
  }
  return file;
}

const WORK_TYPES = ['social_post', 'word_sheet', 'illustrator', 'wordpress', 'other'];
const QUOTA_BYTES = 500 * 1024 * 1024; // 500 MB per member

function usedBytes(userId) {
  return works
    .find((w) => w.author_id === userId && !w.deleted)
    .reduce((sum, w) => sum + (w.size_bytes || 0), 0);
}

function presentWork(work) {
  const file = work.file_id ? files.findById(work.file_id) : null;
  const cover = work.cover_file_id ? files.findById(work.cover_file_id) : null;
  return {
    ...work,
    author: authorEmbed(work.author_id),
    file: file ? presentFile(file) : null,
    cover_src: cover ? presentFile(cover).src : work.cover_url || '',
    feedback_count: feedbackRows.find((f) => f.work_id === work.id).length,
  };
}

function presentFeedback(row) {
  return { ...row, author: authorEmbed(row.author_id) };
}

function loadVisibleWork(id, viewer) {
  const work = works.findById(id);
  if (!work || !canViewContent(work, viewer)) {
    throw { status: 404, code: 'NOT_FOUND', message: 'Work not found' };
  }
  return work;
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

router.get('/:id', (req, res) => {
  const work = loadVisibleWork(req.params.id, req.user);
  const feedback = feedbackRows
    .find((f) => f.work_id === work.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map(presentFeedback);
  res.json({ work: { ...presentWork(work), feedback } });
});

/** Teacher review: staff who can see the work (not its author) give feedback. */
router.post('/:id/feedback', (req, res) => {
  const work = loadVisibleWork(req.params.id, req.user);
  const body = req.body || {};
  requireFields(body, ['body']);
  maxLen(body.body, 2000, 'body');
  if (work.author_id === req.user.id || !isStaff(req.user)) {
    throw {
      status: 403,
      code: 'FORBIDDEN',
      message: 'Only teachers and staff can review someone else\'s work',
    };
  }
  const row = feedbackRows.insert({ work_id: work.id, author_id: req.user.id, body: body.body });
  notify(work.author_id, {
    actor_id: req.user.id,
    type: 'feedback',
    text: `${actorName(req.user.id)} gave feedback on your work “${work.title}”`,
    link: '/gallery',
  });
  res.status(201).json({ feedback: presentFeedback(row) });
});

router.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['type', 'title']);
  oneOf(body.type, WORK_TYPES, 'type');
  maxLen(body.title, 200, 'title');
  const attached = body.file_id ? loadOwnFile(body.file_id, req.user.id) : null;
  const cover = body.cover_file_id
    ? loadOwnFile(body.cover_file_id, req.user.id, { imageOnly: true })
    : null;
  const size = attached ? attached.size_bytes : body.size_bytes === undefined ? 0 : body.size_bytes;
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
    cover_file_id: cover ? cover.id : null,
    file_id: attached ? attached.id : null,
    file_name: attached ? attached.original_name : '',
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
