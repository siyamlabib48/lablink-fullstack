'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const {
  ALL_ROLES,
  PRIVACY_FIELDS,
  PRIVACY_AUDIENCES,
  isOwner,
  isStaff,
  shapeUser,
  areFriends,
  canPlaceUser,
  canAssignRole,
} = require('../access');
const { requireEmail } = require('../validate');

const router = express.Router();
const users = db.collection('users');
const batches = db.collection('batches');
const friendRequests = db.collection('friend_requests');
const invites = db.collection('invites');

function requireStaff(req) {
  if (!isStaff(req.user)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only staff can manage invites' };
  }
}

/** Invite a new member by email. The invite is tracked until they register. */
router.post('/invites', (req, res) => {
  requireStaff(req);
  const body = req.body || {};
  requireFields(body, ['email']);
  requireEmail(body.email);
  const email = String(body.email).trim().toLowerCase();
  const existingUser = users.findOne((u) => u.email.toLowerCase() === email);
  if (existingUser) {
    throw { status: 409, code: 'EMAIL_TAKEN', message: 'That email already has an account' };
  }
  const open = invites.findOne((i) => i.email === email && i.status === 'pending');
  if (open) {
    throw { status: 409, code: 'INVITE_EXISTS', message: 'That email already has a pending invite' };
  }
  const invite = invites.insert({ email, invited_by: req.user.id, status: 'pending' });
  res.status(201).json({ invite });
});

router.get('/invites', (req, res) => {
  requireStaff(req);
  const list = invites
    .find(() => true)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({ invites: list });
});

function friendshipStatus(viewer, target) {
  if (viewer.id === target.id) return 'none';
  if (areFriends(viewer.id, target.id)) return 'friends';
  const open = friendRequests.findOne(
    (r) =>
      ((r.from_id === viewer.id && r.to_id === target.id) ||
        (r.from_id === target.id && r.to_id === viewer.id)) &&
      (r.status === 'pending_approval' || r.status === 'pending_acceptance'),
  );
  if (!open) return 'none';
  if (open.status === 'pending_approval') return 'approval_pending';
  return open.from_id === viewer.id ? 'request_sent' : 'request_received';
}

/** Directory: who the viewer is allowed to browse. */
router.get('/', (req, res) => {
  const viewer = req.user;
  let list = users.find((u) => u.approval_status === 'approved');
  if (!isOwner(viewer)) {
    // Members and batch staff browse their own batch (plus the owner,
    // who is academy-wide staff).
    list = list.filter((u) => u.batch_id === viewer.batch_id || u.staff_role === 'owner');
  }
  if (req.query.batch_id) {
    list = list.filter((u) => u.batch_id === req.query.batch_id);
  }
  if (req.query.search) {
    const q = String(req.query.search).toLowerCase();
    list = list.filter(
      (u) => u.full_name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q),
    );
  }
  res.json({ users: list.map((u) => shapeUser(u, viewer)) });
});

router.get('/:id', (req, res) => {
  const target = users.findById(req.params.id);
  if (!target) throw { status: 404, code: 'NOT_FOUND', message: 'User not found' };
  res.json({
    user: { ...shapeUser(target, req.user), friendship_status: friendshipStatus(req.user, target) },
  });
});

router.patch('/me', (req, res) => {
  const body = req.body || {};
  const patch = {};
  for (const field of ['full_name', 'headline', 'bio', 'institution', 'links']) {
    if (body[field] !== undefined) {
      maxLen(body[field], field === 'bio' ? 1000 : 200, field);
      patch[field] = String(body[field]);
    }
  }
  if (body.privacy !== undefined) {
    if (typeof body.privacy !== 'object' || body.privacy === null) {
      throw { status: 400, code: 'VALIDATION', message: 'privacy must be an object', details: { field: 'privacy' } };
    }
    const privacy = { ...(req.user.privacy || {}) };
    for (const [field, audience] of Object.entries(body.privacy)) {
      if (!PRIVACY_FIELDS.includes(field)) {
        throw { status: 400, code: 'VALIDATION', message: `Unknown privacy field: ${field}`, details: { field } };
      }
      oneOf(audience, PRIVACY_AUDIENCES, `privacy.${field}`);
      privacy[field] = audience;
    }
    patch.privacy = privacy;
  }
  const updated = users.update(req.user.id, patch);
  res.json({ user: shapeUser(updated, updated) });
});

/** Place a (usually pending) user into a batch + lab and approve them. */
router.post('/:id/place', (req, res) => {
  const target = users.findById(req.params.id);
  if (!target) throw { status: 404, code: 'NOT_FOUND', message: 'User not found' };
  const body = req.body || {};
  requireFields(body, ['batch_id', 'lab']);
  const batch = batches.findById(body.batch_id);
  if (!batch) throw { status: 404, code: 'NOT_FOUND', message: 'Batch not found' };
  if (!batch.labs.includes(body.lab)) {
    throw { status: 400, code: 'VALIDATION', message: `Lab ${body.lab} does not exist in this batch`, details: { field: 'lab', allowed: batch.labs } };
  }
  if (!canPlaceUser(req.user, body.batch_id, body.lab)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot place users into this batch/lab' };
  }
  const updated = users.update(target.id, {
    batch_id: body.batch_id,
    lab: body.lab,
    approval_status: 'approved',
  });
  res.json({ user: shapeUser(updated, req.user) });
});

router.patch('/:id/role', (req, res) => {
  const target = users.findById(req.params.id);
  if (!target) throw { status: 404, code: 'NOT_FOUND', message: 'User not found' };
  const body = req.body || {};
  requireFields(body, ['staff_role']);
  oneOf(body.staff_role, ALL_ROLES, 'staff_role');
  if (!canAssignRole(req.user, target, body.staff_role)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot assign this role to this user' };
  }
  const updated = users.update(target.id, { staff_role: body.staff_role });
  res.json({ user: shapeUser(updated, req.user) });
});

module.exports = router;
