'use strict';

/**
 * notify.js — in-app notifications.
 *
 * One helper used by every route that needs to tell a user something
 * happened: a reaction or comment on their post, a reply to their
 * comment, a new notice for their batch/lab, teacher feedback on their
 * work, or friend-request events. Notifications are stored in the
 * `notifications` collection and read through /api/notifications.
 */

const { db } = require('../db/mockDb');

const notifications = db.collection('notifications');
const users = db.collection('users');

function actorName(actorId) {
  const actor = users.findById(actorId);
  return actor ? actor.full_name : 'Someone';
}

/**
 * Create a notification for `userId`. Never notifies a user about their
 * own action, and silently skips unknown recipients.
 */
function notify(userId, { actor_id: actorId, type, text, link }) {
  if (!userId || (actorId && userId === actorId)) return null;
  if (!users.findById(userId)) return null;
  return notifications.insert({
    user_id: userId,
    actor_id: actorId || null,
    type,
    text,
    link: link || '/',
    read: false,
  });
}

module.exports = { notify, actorName };
