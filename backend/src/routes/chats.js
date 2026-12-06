'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen } = require('../validate');
const { authorEmbed, parseRoomKey, canAccessRoom } = require('../access');
const { presentFile } = require('./files');

const router = express.Router();
const messages = db.collection('chat_messages');
const chatReads = db.collection('chat_reads');
const batches = db.collection('batches');
const files = db.collection('files');

function presentMessage(message) {
  const file = message.attachment_file_id ? files.findById(message.attachment_file_id) : null;
  return {
    ...message,
    author: authorEmbed(message.author_id),
    attachment: file ? presentFile(file) : null,
  };
}

function unreadCount(roomKey, viewer) {
  const marker = chatReads.findOne((r) => r.room_key === roomKey && r.user_id === viewer.id);
  const since = marker ? marker.last_read_at : '';
  return messages.find(
    (m) => m.room_key === roomKey && m.author_id !== viewer.id && m.created_at > since,
  ).length;
}

function markRead(roomKey, userId) {
  const existing = chatReads.findOne((r) => r.room_key === roomKey && r.user_id === userId);
  const ts = new Date().toISOString();
  if (existing) chatReads.update(existing.id, { last_read_at: ts });
  else chatReads.insert({ room_key: roomKey, user_id: userId, last_read_at: ts });
}

function loadRoom(roomKey, viewer) {
  const room = parseRoomKey(roomKey);
  if (!room || !canAccessRoom(viewer, room)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You do not have access to this chat room' };
  }
  return room;
}

router.get('/rooms', (req, res) => {
  const viewer = req.user;
  const rooms = [];
  if (viewer.batch_id) {
    const batch = batches.findById(viewer.batch_id);
    const batchKey = `batch:${viewer.batch_id}`;
    rooms.push({
      room_key: batchKey,
      kind: 'batch',
      label: batch ? batch.name : 'Batch chat',
      unread: unreadCount(batchKey, viewer),
    });
    if (viewer.lab) {
      const labKey = `lab:${viewer.batch_id}:${viewer.lab}`;
      rooms.push({
        room_key: labKey,
        kind: 'lab',
        label: `Lab ${viewer.lab}`,
        unread: unreadCount(labKey, viewer),
      });
    }
  }
  res.json({ rooms });
});

router.get('/messages', (req, res) => {
  const roomKey = req.query.room_key;
  if (!roomKey) {
    throw { status: 400, code: 'VALIDATION', message: 'room_key query parameter is required', details: { field: 'room_key' } };
  }
  loadRoom(roomKey, req.user);
  const list = messages
    .find((m) => m.room_key === roomKey)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(-100)
    .map(presentMessage);
  res.json({ messages: list });
});

router.post('/messages', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['room_key']);
  loadRoom(body.room_key, req.user);
  let attachment = null;
  if (body.attachment_file_id) {
    attachment = files.findById(body.attachment_file_id);
    if (!attachment || attachment.owner_id !== req.user.id) {
      throw {
        status: 400,
        code: 'VALIDATION',
        message: 'attachment_file_id must be one of your own uploaded files',
        details: { field: 'attachment_file_id' },
      };
    }
  }
  const text = body.body ? String(body.body) : '';
  if (!text && !attachment) {
    throw {
      status: 400,
      code: 'VALIDATION',
      message: 'Write a message or attach a file',
      details: { field: 'body' },
    };
  }
  if (text) maxLen(text, 2000, 'body');
  const message = messages.insert({
    room_key: body.room_key,
    author_id: req.user.id,
    body: text,
    attachment_file_id: attachment ? attachment.id : null,
  });
  markRead(body.room_key, req.user.id);
  res.status(201).json({ message: presentMessage(message) });
});

router.post('/read', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['room_key']);
  loadRoom(body.room_key, req.user);
  markRead(body.room_key, req.user.id);
  res.json({ read: true });
});

module.exports = router;
