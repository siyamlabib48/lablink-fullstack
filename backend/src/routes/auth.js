'use strict';

const express = require('express');
const bcrypt = require('bcryptjs');
const { db } = require('../../db/mockDb');
const { requireFields, requireEmail, minLen, maxLen, oneOf } = require('../validate');
const { shapeUser } = require('../access');
const { signToken, requireAuth } = require('../middleware');
const { verifyPassword } = require('../passwords');

const router = express.Router();
const users = db.collection('users');

const DEFAULT_PRIVACY = {
  email: 'friends',
  headline: 'academy',
  bio: 'academy',
  institution: 'academy',
  links: 'academy',
  gender: 'academy',
};

router.post('/register', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['full_name', 'email', 'password']);
  requireEmail(body.email);
  minLen(body.password, 8, 'password');
  maxLen(body.full_name, 120, 'full_name');
  if (body.gender !== undefined && body.gender !== null) {
    oneOf(body.gender, ['male', 'female'], 'gender');
  }
  const email = body.email.trim().toLowerCase();
  const taken = users.findOne((u) => u.email.toLowerCase() === email);
  if (taken) {
    throw { status: 409, code: 'EMAIL_TAKEN', message: 'An account with this email already exists' };
  }
  // If staff invited this email, mark the invite as registered.
  const invite = db
    .collection('invites')
    .findOne((i) => i.email === email && i.status === 'pending');
  if (invite) db.collection('invites').update(invite.id, { status: 'registered' });
  const user = users.insert({
    full_name: body.full_name.trim(),
    email,
    password: bcrypt.hashSync(body.password, 10),
    gender: body.gender ?? null,
    staff_role: 'member',
    batch_id: null,
    lab: '',
    approval_status: 'pending',
    headline: '',
    bio: '',
    institution: '',
    links: '',
    privacy: { ...DEFAULT_PRIVACY },
  });
  res.status(201).json({ user: shapeUser(user, user) });
});

router.post('/login', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['email', 'password']);
  const email = String(body.email).trim().toLowerCase();
  const user = users.findOne((u) => u.email.toLowerCase() === email);
  if (!user || !verifyPassword(body.password, user.password)) {
    throw { status: 401, code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' };
  }
  res.json({ token: signToken(user), user: shapeUser(user, user) });
});

// Works for pending users too — it is how the frontend learns the
// account is still waiting for approval.
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: shapeUser(req.user, req.user) });
});

module.exports = router;
