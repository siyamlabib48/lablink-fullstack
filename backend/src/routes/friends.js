'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen } = require('../validate');
const { shapeUser, isStudentRole, isFriendApprover, friendApproversFor } = require('../access');
const { notify, actorName } = require('../notify');

const router = express.Router();
const users = db.collection('users');
const requests = db.collection('friend_requests');
const friendships = db.collection('friendships');

const OPEN_STATUSES = ['pending_approval', 'pending_acceptance'];

function presentRequest(request, viewer) {
  const from = users.findById(request.from_id);
  const to = users.findById(request.to_id);
  return {
    ...request,
    from: from ? shapeUser(from, viewer) : null,
    to: to ? shapeUser(to, viewer) : null,
  };
}

function loadRequest(id) {
  const request = requests.findById(id);
  if (!request) throw { status: 404, code: 'NOT_FOUND', message: 'Friend request not found' };
  return request;
}

function requireStatus(request, status) {
  if (request.status !== status) {
    throw {
      status: 400,
      code: 'INVALID_STATE',
      message: `Request is ${request.status}, expected ${status}`,
    };
  }
}

router.post('/request', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['to_user_id']);
  if (body.note !== undefined) maxLen(body.note, 500, 'note');
  const viewer = req.user;
  const target = users.findById(body.to_user_id);
  if (!target) throw { status: 404, code: 'NOT_FOUND', message: 'User not found' };
  if (target.id === viewer.id) {
    throw { status: 400, code: 'VALIDATION', message: 'You cannot send a friend request to yourself', details: { field: 'to_user_id' } };
  }
  if (target.approval_status !== 'approved') {
    throw { status: 400, code: 'VALIDATION', message: 'That account is not approved yet', details: { field: 'to_user_id' } };
  }
  const alreadyFriends = friendships.findOne(
    (f) =>
      (f.user_a === viewer.id && f.user_b === target.id) ||
      (f.user_a === target.id && f.user_b === viewer.id),
  );
  if (alreadyFriends) {
    throw { status: 409, code: 'ALREADY_FRIENDS', message: 'You are already friends' };
  }
  const open = requests.findOne(
    (r) =>
      ((r.from_id === viewer.id && r.to_id === target.id) ||
        (r.from_id === target.id && r.to_id === viewer.id)) &&
      OPEN_STATUSES.includes(r.status),
  );
  if (open) {
    throw { status: 409, code: 'REQUEST_EXISTS', message: 'An open friend request already exists between you' };
  }
  // Approval is needed only when BOTH sides are students and the two
  // genders differ (or either gender is unknown). Staff never need it.
  const bothStudents = isStudentRole(viewer) && isStudentRole(target);
  const needsApproval =
    bothStudents && (!viewer.gender || !target.gender || viewer.gender !== target.gender);
  const request = requests.insert({
    from_id: viewer.id,
    to_id: target.id,
    note: body.note || '',
    status: needsApproval ? 'pending_approval' : 'pending_acceptance',
    needs_approval: needsApproval,
  });
  if (needsApproval) {
    for (const approver of friendApproversFor(request)) {
      notify(approver.id, {
        actor_id: viewer.id,
        type: 'friend_approval',
        text: `${actorName(viewer.id)}'s friend request needs your approval`,
        link: '/friends',
      });
    }
  } else {
    notify(target.id, {
      actor_id: viewer.id,
      type: 'friend_request',
      text: `${actorName(viewer.id)} sent you a friend request`,
      link: '/friends',
    });
  }
  res.status(201).json({ request: presentRequest(request, viewer) });
});

router.get('/', (req, res) => {
  const viewer = req.user;
  const friends = friendships
    .find((f) => f.user_a === viewer.id || f.user_b === viewer.id)
    .map((f) => users.findById(f.user_a === viewer.id ? f.user_b : f.user_a))
    .filter(Boolean)
    .map((u) => shapeUser(u, viewer));
  const incoming = requests
    .find((r) => r.to_id === viewer.id && OPEN_STATUSES.includes(r.status))
    .map((r) => presentRequest(r, viewer));
  const outgoing = requests
    .find((r) => r.from_id === viewer.id && OPEN_STATUSES.includes(r.status))
    .map((r) => presentRequest(r, viewer));
  const approvalQueue = requests
    .find((r) => r.status === 'pending_approval' && isFriendApprover(viewer, r))
    .map((r) => presentRequest(r, viewer));
  res.json({ friends, incoming, outgoing, approval_queue: approvalQueue });
});

router.post('/:id/approve', (req, res) => {
  const request = loadRequest(req.params.id);
  requireStatus(request, 'pending_approval');
  if (!isFriendApprover(req.user, request)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You are not an approver for this request' };
  }
  const updated = requests.update(request.id, { status: 'pending_acceptance' });
  notify(request.to_id, {
    actor_id: request.from_id,
    type: 'friend_request',
    text: `${actorName(request.from_id)} sent you a friend request`,
    link: '/friends',
  });
  res.json({ request: presentRequest(updated, req.user) });
});

router.post('/:id/reject', (req, res) => {
  const request = loadRequest(req.params.id);
  requireStatus(request, 'pending_approval');
  if (!isFriendApprover(req.user, request)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You are not an approver for this request' };
  }
  const updated = requests.update(request.id, { status: 'rejected' });
  res.json({ request: presentRequest(updated, req.user) });
});

router.post('/:id/accept', (req, res) => {
  const request = loadRequest(req.params.id);
  if (request.to_id !== req.user.id) {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only the recipient can accept this request' };
  }
  requireStatus(request, 'pending_acceptance');
  friendships.insert({ user_a: request.from_id, user_b: request.to_id });
  const updated = requests.update(request.id, { status: 'accepted' });
  notify(request.from_id, {
    actor_id: req.user.id,
    type: 'friend_accepted',
    text: `${actorName(req.user.id)} accepted your friend request`,
    link: '/friends',
  });
  res.json({ request: presentRequest(updated, req.user) });
});

router.post('/:id/decline', (req, res) => {
  const request = loadRequest(req.params.id);
  if (request.to_id !== req.user.id) {
    throw { status: 403, code: 'FORBIDDEN', message: 'Only the recipient can decline this request' };
  }
  requireStatus(request, 'pending_acceptance');
  const updated = requests.update(request.id, { status: 'declined' });
  res.json({ request: presentRequest(updated, req.user) });
});

module.exports = router;
