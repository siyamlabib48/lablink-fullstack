'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { authorEmbed } = require('../access');

const router = express.Router();
const notifications = db.collection('notifications');

function present(notification) {
  return {
    ...notification,
    actor: notification.actor_id ? authorEmbed(notification.actor_id) : null,
  };
}

router.get('/', (req, res) => {
  const mine = notifications
    .find((n) => n.user_id === req.user.id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  res.json({
    notifications: mine.slice(0, 50).map(present),
    unread_count: mine.filter((n) => !n.read).length,
  });
});

router.post('/read-all', (req, res) => {
  const mine = notifications.find((n) => n.user_id === req.user.id && !n.read);
  for (const n of mine) notifications.update(n.id, { read: true });
  res.json({ read: true, unread_count: 0 });
});

router.post('/:id/read', (req, res) => {
  const notification = notifications.findById(req.params.id);
  if (!notification || notification.user_id !== req.user.id) {
    throw { status: 404, code: 'NOT_FOUND', message: 'Notification not found' };
  }
  notifications.update(notification.id, { read: true });
  res.json({ read: true });
});

module.exports = router;
