'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { isOwner, canDeleteBatch } = require('../access');

const router = express.Router();
const batches = db.collection('batches');
const users = db.collection('users');

const BATCH_STATUSES = ['active', 'upcoming', 'archived'];

function validateLabs(labs) {
  if (labs === undefined) return [];
  if (!Array.isArray(labs) || labs.some((l) => typeof l !== 'string' || !l.trim())) {
    throw { status: 400, code: 'VALIDATION', message: 'labs must be an array of non-empty strings', details: { field: 'labs' } };
  }
  return labs.map((l) => l.trim());
}

function withMemberCounts(list) {
  return list.map((batch) => ({
    ...batch,
    member_count: users.find((u) => u.batch_id === batch.id).length,
  }));
}

router.get('/', (req, res) => {
  res.json({ batches: withMemberCounts(batches.all()) });
});

router.post('/', (req, res) => {
  const actor = req.user;
  if (!isOwner(actor) && actor.staff_role !== 'coordinator') {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only the owner or a coordinator can create batches' };
  }
  const body = req.body || {};
  requireFields(body, ['name', 'course']);
  maxLen(body.name, 120, 'name');
  maxLen(body.course, 120, 'course');
  if (body.status !== undefined) oneOf(body.status, BATCH_STATUSES, 'status');
  const batch = batches.insert({
    name: body.name.trim(),
    course: body.course.trim(),
    description: body.description || '',
    labs: validateLabs(body.labs),
    status: body.status || 'active',
  });
  res.status(201).json({ batch: withMemberCounts([batch])[0] });
});

router.patch('/:id', (req, res) => {
  const batch = batches.findById(req.params.id);
  if (!batch) throw { status: 404, code: 'NOT_FOUND', message: 'Batch not found' };
  const actor = req.user;
  const allowed = isOwner(actor) || (actor.staff_role === 'coordinator' && actor.batch_id === batch.id);
  if (!allowed) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You can only edit your own batch' };
  }
  const body = req.body || {};
  const patch = {};
  if (body.name !== undefined) { maxLen(body.name, 120, 'name'); patch.name = String(body.name).trim(); }
  if (body.course !== undefined) { maxLen(body.course, 120, 'course'); patch.course = String(body.course).trim(); }
  if (body.description !== undefined) patch.description = String(body.description);
  if (body.labs !== undefined) patch.labs = validateLabs(body.labs);
  if (body.status !== undefined) { oneOf(body.status, BATCH_STATUSES, 'status'); patch.status = body.status; }
  const updated = batches.update(batch.id, patch);
  res.json({ batch: withMemberCounts([updated])[0] });
});

router.delete('/:id', (req, res) => {
  const batch = batches.findById(req.params.id);
  if (!batch) throw { status: 404, code: 'NOT_FOUND', message: 'Batch not found' };
  const memberCount = users.find((u) => u.batch_id === batch.id).length;
  const verdict = canDeleteBatch(req.user, batch, memberCount);
  if (!verdict.allowed) {
    throw { status: 403, code: verdict.code, message: verdict.message };
  }
  batches.remove(batch.id);
  res.json({ deleted: true });
});

module.exports = router;
