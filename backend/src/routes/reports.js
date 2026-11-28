'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { shapeUser, isStaff, isOwner } = require('../access');

const router = express.Router();
const reports = db.collection('reports');
const users = db.collection('users');

const TARGET_COLLECTIONS = { post: 'posts', work: 'works', user: 'users' };
const REPORT_STATUSES = ['open', 'resolved', 'dismissed'];

function targetSummary(report) {
  const collection = db.collection(TARGET_COLLECTIONS[report.target_type]);
  const target = collection.findById(report.target_id);
  if (!target) return { id: report.target_id, type: report.target_type, missing: true };
  if (report.target_type === 'post') {
    return { id: target.id, type: 'post', body: String(target.body || '').slice(0, 120), author_id: target.author_id };
  }
  if (report.target_type === 'work') {
    return { id: target.id, type: 'work', title: target.title, author_id: target.author_id };
  }
  return { id: target.id, type: 'user', full_name: target.full_name };
}

router.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['target_type', 'target_id', 'reason']);
  oneOf(body.target_type, Object.keys(TARGET_COLLECTIONS), 'target_type');
  maxLen(body.reason, 1000, 'reason');
  const target = db.collection(TARGET_COLLECTIONS[body.target_type]).findById(body.target_id);
  if (!target) throw { status: 404, code: 'NOT_FOUND', message: 'Report target not found' };
  const report = reports.insert({
    reporter_id: req.user.id,
    target_type: body.target_type,
    target_id: body.target_id,
    reason: body.reason,
    status: 'open',
  });
  res.status(201).json({ report });
});

router.get('/', (req, res) => {
  if (!isStaff(req.user)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only staff can review reports' };
  }
  const list = reports
    .all()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((r) => ({
      ...r,
      reporter: shapeUser(users.findById(r.reporter_id), req.user),
      target: targetSummary(r),
    }));
  res.json({ reports: list });
});

router.patch('/:id', (req, res) => {
  if (!isOwner(req.user) && req.user.staff_role !== 'coordinator') {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only the owner or a coordinator can update reports' };
  }
  const report = reports.findById(req.params.id);
  if (!report) throw { status: 404, code: 'NOT_FOUND', message: 'Report not found' };
  const body = req.body || {};
  requireFields(body, ['status']);
  oneOf(body.status, REPORT_STATUSES, 'status');
  res.json({ report: reports.update(report.id, { status: body.status }) });
});

module.exports = router;
