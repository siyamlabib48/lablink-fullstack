'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { shapeUser, isOwner, isStudentRole, canManageProgress } = require('../access');

const router = express.Router();
const users = db.collection('users');
const milestones = db.collection('milestones');
const works = db.collection('works');

const MILESTONE_STATUSES = ['not_started', 'in_progress', 'completed'];
const PROGRESS_MANAGERS = ['owner', 'coordinator', 'dedicated_teacher'];

function entryFor(student, viewer) {
  const own = milestones
    .find((m) => m.student_id === student.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const completed = own.filter((m) => m.status === 'completed').length;
  const percent = own.length ? Math.round((completed / own.length) * 100) : 0;
  return { student: shapeUser(student, viewer), milestones: own, percent };
}

router.get('/', (req, res) => {
  const viewer = req.user;
  let students;
  if (PROGRESS_MANAGERS.includes(viewer.staff_role)) {
    students = users.find((u) => u.approval_status === 'approved' && isStudentRole(u));
    if (viewer.staff_role === 'coordinator') {
      students = students.filter((u) => u.batch_id === viewer.batch_id);
    } else if (viewer.staff_role === 'dedicated_teacher') {
      students = students.filter((u) => u.batch_id === viewer.batch_id && u.lab === viewer.lab);
    }
  } else {
    students = [viewer];
  }
  res.json({ progress: students.map((s) => entryFor(s, viewer)) });
});

router.post('/:studentId/milestones', (req, res) => {
  const student = users.findById(req.params.studentId);
  if (!student) throw { status: 404, code: 'NOT_FOUND', message: 'Student not found' };
  if (!canManageProgress(req.user, student)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot manage progress for this student' };
  }
  const body = req.body || {};
  requireFields(body, ['title']);
  maxLen(body.title, 200, 'title');
  const milestone = milestones.insert({
    student_id: student.id,
    title: body.title,
    status: 'not_started',
    created_by: req.user.id,
  });
  res.status(201).json({ milestone });
});

function loadManageableMilestone(id, actor) {
  const milestone = milestones.findById(id);
  if (!milestone) throw { status: 404, code: 'NOT_FOUND', message: 'Milestone not found' };
  const student = users.findById(milestone.student_id);
  if (!student || !canManageProgress(actor, student)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot manage this milestone' };
  }
  return milestone;
}

router.patch('/milestones/:id', (req, res) => {
  const milestone = loadManageableMilestone(req.params.id, req.user);
  const body = req.body || {};
  requireFields(body, ['status']);
  oneOf(body.status, MILESTONE_STATUSES, 'status');
  const patch = { status: body.status };
  if (body.title !== undefined) {
    maxLen(body.title, 200, 'title');
    patch.title = body.title;
  }
  res.json({ milestone: milestones.update(milestone.id, patch) });
});

router.delete('/milestones/:id', (req, res) => {
  const milestone = loadManageableMilestone(req.params.id, req.user);
  milestones.remove(milestone.id);
  res.json({ deleted: true });
});

/** Mounted separately at /api/leaderboard by app.js. */
const leaderboardRouter = express.Router();

leaderboardRouter.get('/', (req, res) => {
  const viewer = req.user;
  const scope = req.query.scope || 'batch';
  oneOf(scope, ['lab', 'batch', 'global'], 'scope');
  if (scope === 'global' && !isOwner(viewer)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'The global leaderboard is owner-only' };
  }
  let pool = users.find((u) => u.approval_status === 'approved');
  if (scope === 'lab') {
    pool = pool.filter((u) => u.batch_id === viewer.batch_id && u.lab === viewer.lab);
  } else if (scope === 'batch') {
    pool = pool.filter((u) => u.batch_id === viewer.batch_id);
  }
  const rows = pool
    .map((u) => ({
      user: shapeUser(u, viewer),
      works_count: works.find((w) => w.author_id === u.id && !w.deleted).length,
    }))
    .sort((a, b) => b.works_count - a.works_count || a.user.full_name.localeCompare(b.user.full_name));
  res.json({ leaderboard: rows });
});

module.exports = router;
module.exports.leaderboard = leaderboardRouter;
