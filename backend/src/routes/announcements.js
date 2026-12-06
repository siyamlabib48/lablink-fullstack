'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { authorEmbed, canViewAnnouncement, announcementTarget } = require('../access');
const { notify } = require('../notify');

const router = express.Router();
const announcements = db.collection('announcements');
const reads = db.collection('announcement_reads');
const users = db.collection('users');

function present(announcement, viewer) {
  const allReads = reads.find((r) => r.announcement_id === announcement.id);
  return {
    ...announcement,
    author: authorEmbed(announcement.author_id),
    read: allReads.some((r) => r.user_id === viewer.id),
    read_count: allReads.length,
  };
}

router.get('/', (req, res) => {
  const list = announcements
    .find((a) => canViewAnnouncement(a, req.user))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((a) => present(a, req.user));
  res.json({ announcements: list });
});

router.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['title', 'body', 'scope']);
  maxLen(body.title, 200, 'title');
  maxLen(body.body, 5000, 'body');
  oneOf(body.scope, ['batch', 'lab'], 'scope');
  const target = announcementTarget(req.user, body.scope, body.lab);
  if (!target) {
    throw {
      status: 403,
      code: 'FORBIDDEN',
      message:
        body.scope === 'lab'
          ? 'You can only publish notices for your own lab'
          : 'You cannot publish batch notices',
    };
  }
  const announcement = announcements.insert({
    author_id: req.user.id,
    title: body.title,
    body: body.body,
    scope: body.scope,
    batch_id: target.batch_id,
    lab: target.lab,
  });
  // Tell everyone in the audience (batch, or just the lab) about it.
  const audience = users.find(
    (u) => u.approval_status === 'approved' && canViewAnnouncement(announcement, u),
  );
  for (const member of audience) {
    notify(member.id, {
      actor_id: req.user.id,
      type: 'announcement',
      text: `New notice: ${announcement.title}`,
      link: '/notices',
    });
  }
  res.status(201).json({ announcement: present(announcement, req.user) });
});

router.post('/:id/read', (req, res) => {
  const announcement = announcements.findById(req.params.id);
  if (!announcement || !canViewAnnouncement(announcement, req.user)) {
    throw { status: 404, code: 'NOT_FOUND', message: 'Announcement not found' };
  }
  const existing = reads.findOne(
    (r) => r.announcement_id === announcement.id && r.user_id === req.user.id,
  );
  if (!existing) {
    reads.insert({ announcement_id: announcement.id, user_id: req.user.id });
  }
  const readCount = reads.find((r) => r.announcement_id === announcement.id).length;
  res.json({ read: true, read_count: readCount });
});

module.exports = router;
