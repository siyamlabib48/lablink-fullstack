'use strict';

/**
 * access.js — role & permission model for LabLink.
 *
 * Roles: owner · coordinator · dedicated_teacher · teacher (staff)
 *        cr · acr · member (students — CR/ACR are the lab leaders, but
 *        their only staff-like duty is posting notices for their own lab)
 *
 * All route handlers ask these helpers instead of re-deriving rules.
 */

const { db } = require('../db/mockDb');

const STAFF_ROLES = ['owner', 'coordinator', 'dedicated_teacher', 'teacher'];
const STUDENT_ROLES = ['member', 'cr', 'acr'];
const ALL_ROLES = [...STAFF_ROLES, ...STUDENT_ROLES];
const ASSIGNABLE_BY_LEADERS = ['member', 'cr', 'acr'];

const PRIVACY_FIELDS = ['email', 'headline', 'bio', 'institution', 'links', 'gender'];
const PRIVACY_AUDIENCES = ['academy', 'friends', 'only_me'];

const VISIBILITIES = ['academy', 'batch', 'lab', 'only_me'];

const isStaff = (user) => !!user && STAFF_ROLES.includes(user.staff_role);
const isOwner = (user) => !!user && user.staff_role === 'owner';
const isStudentRole = (user) => !!user && STUDENT_ROLES.includes(user.staff_role);

/* ── Friendships ─────────────────────────────────────────────────── */

function areFriends(aId, bId) {
  if (!aId || !bId || aId === bId) return false;
  return !!db.collection('friendships').findOne(
    (f) => (f.user_a === aId && f.user_b === bId) || (f.user_a === bId && f.user_b === aId),
  );
}

/* ── Profile shaping & privacy ───────────────────────────────────── */

function shapeUser(user, viewer) {
  if (!user) return null;
  const out = {
    id: user.id,
    full_name: user.full_name,
    staff_role: user.staff_role,
    batch_id: user.batch_id ?? null,
    lab: user.lab ?? '',
    approval_status: user.approval_status,
  };
  const self = !!viewer && viewer.id === user.id;
  const friend = viewer ? areFriends(viewer.id, user.id) : false;
  for (const field of PRIVACY_FIELDS) {
    const audience = (user.privacy && user.privacy[field]) || (field === 'email' ? 'friends' : 'academy');
    let show = false;
    if (self) show = true;
    else if (audience === 'academy') show = true;
    else if (audience === 'friends') show = friend || isStaff(viewer);
    else if (audience === 'only_me') show = isOwner(viewer);
    if (show) {
      out[field] = field === 'gender' ? (user.gender ?? null) : (user[field] ?? '');
    }
  }
  return out;
}

function authorEmbed(userId) {
  const user = db.collection('users').findById(userId);
  if (!user) return { id: userId, full_name: 'Unknown user', staff_role: 'member', lab: '' };
  return { id: user.id, full_name: user.full_name, staff_role: user.staff_role, lab: user.lab ?? '' };
}

/* ── Content visibility (posts & works) ──────────────────────────── */

function canViewContent(doc, viewer) {
  if (!doc || doc.deleted) return false;
  if (doc.author_id === viewer.id) return true;
  if (isOwner(viewer)) return true;
  // Staff see everything published inside their own batch (except only_me).
  if (isStaff(viewer) && doc.batch_id === viewer.batch_id && doc.visibility !== 'only_me') return true;
  switch (doc.visibility) {
    case 'academy':
      return true;
    case 'batch':
      return doc.batch_id === viewer.batch_id;
    case 'lab':
      return doc.batch_id === viewer.batch_id && doc.lab === viewer.lab;
    default:
      return false; // only_me
  }
}

function canModerateContent(doc, viewer) {
  if (!doc) return false;
  if (doc.author_id === viewer.id) return true;
  if (isOwner(viewer)) return true;
  return isStaff(viewer) && doc.batch_id === viewer.batch_id;
}

/* ── Batches ─────────────────────────────────────────────────────── */

function canDeleteBatch(actor, batch, memberCount) {
  if (isOwner(actor)) return { allowed: true };
  if (actor.staff_role === 'coordinator') {
    if (actor.batch_id !== batch.id) {
      return { allowed: false, code: 'FORBIDDEN', message: 'Coordinators can only manage their own batch' };
    }
    if (memberCount > 0) {
      return { allowed: false, code: 'BATCH_NOT_EMPTY', message: 'This batch still has members — only the owner can delete it' };
    }
    return { allowed: true };
  }
  return { allowed: false, code: 'FORBIDDEN', message: 'You cannot delete batches' };
}

/* ── Member administration ───────────────────────────────────────── */

function canPlaceUser(actor, batchId, lab) {
  if (isOwner(actor)) return true;
  if (actor.staff_role === 'coordinator') return actor.batch_id === batchId;
  if (actor.staff_role === 'dedicated_teacher') return actor.batch_id === batchId && actor.lab === lab;
  return false;
}

function canAssignRole(actor, target, role) {
  if (isOwner(actor)) return true;
  if (!ASSIGNABLE_BY_LEADERS.includes(role)) return false;
  if (actor.staff_role === 'coordinator') return target.batch_id === actor.batch_id;
  if (actor.staff_role === 'dedicated_teacher') {
    return target.batch_id === actor.batch_id && target.lab === actor.lab;
  }
  return false;
}

/* ── Announcements ───────────────────────────────────────────────── */

function canViewAnnouncement(announcement, viewer) {
  if (announcement.author_id === viewer.id) return true;
  if (isOwner(viewer)) return true;
  if (isStaff(viewer) && announcement.batch_id === viewer.batch_id) return true;
  if (announcement.scope === 'batch') return announcement.batch_id === viewer.batch_id;
  return announcement.batch_id === viewer.batch_id && announcement.lab === viewer.lab;
}

/**
 * Resolve where an announcement may be published.
 * Returns { batch_id, lab } or null when the actor may not publish it.
 */
function announcementTarget(actor, scope, lab) {
  if (!actor.batch_id) return null;
  const batch = db.collection('batches').findById(actor.batch_id);
  if (!batch) return null;
  const role = actor.staff_role;
  if (role === 'member') return null;
  if (scope === 'batch') {
    if (['owner', 'coordinator', 'dedicated_teacher', 'teacher'].includes(role)) {
      return { batch_id: actor.batch_id, lab: '' };
    }
    return null; // cr/acr are lab-scoped only
  }
  // scope === 'lab'
  if (role === 'owner' || role === 'coordinator') {
    if (!lab || !batch.labs.includes(lab)) return null;
    return { batch_id: actor.batch_id, lab };
  }
  // dedicated_teacher / teacher / cr / acr → their own lab only
  if (!actor.lab) return null;
  if (lab && lab !== actor.lab) return null;
  return { batch_id: actor.batch_id, lab: actor.lab };
}

/* ── Chat rooms ──────────────────────────────────────────────────── */

function parseRoomKey(roomKey) {
  const parts = String(roomKey || '').split(':');
  if (parts[0] === 'batch' && parts[1]) return { kind: 'batch', batch_id: parts[1], lab: '' };
  if (parts[0] === 'lab' && parts[1] && parts[2]) return { kind: 'lab', batch_id: parts[1], lab: parts[2] };
  return null;
}

function canAccessRoom(viewer, room) {
  if (!room) return false;
  if (isOwner(viewer)) return true;
  if (room.kind === 'batch') return viewer.batch_id === room.batch_id;
  return viewer.batch_id === room.batch_id && (viewer.lab === room.lab || isStaff(viewer));
}

/* ── Friend approvals ────────────────────────────────────────────── */

function friendApproversFor(request) {
  const requester = db.collection('users').findById(request.from_id);
  if (!requester) return [];
  return db.collection('users').find(
    (u) =>
      u.staff_role === 'owner' ||
      (u.staff_role === 'coordinator' && u.batch_id === requester.batch_id) ||
      (u.staff_role === 'dedicated_teacher' &&
        u.batch_id === requester.batch_id &&
        u.lab === requester.lab),
  );
}

function isFriendApprover(user, request) {
  return friendApproversFor(request).some((u) => u.id === user.id);
}

/* ── Progress ────────────────────────────────────────────────────── */

function canManageProgress(actor, student) {
  if (isOwner(actor)) return true;
  if (actor.staff_role === 'coordinator') return student.batch_id === actor.batch_id;
  if (actor.staff_role === 'dedicated_teacher') {
    return student.batch_id === actor.batch_id && student.lab === actor.lab;
  }
  return false;
}

module.exports = {
  STAFF_ROLES,
  STUDENT_ROLES,
  ALL_ROLES,
  PRIVACY_FIELDS,
  PRIVACY_AUDIENCES,
  VISIBILITIES,
  isStaff,
  isOwner,
  isStudentRole,
  areFriends,
  shapeUser,
  authorEmbed,
  canViewContent,
  canModerateContent,
  canDeleteBatch,
  canPlaceUser,
  canAssignRole,
  canViewAnnouncement,
  announcementTarget,
  parseRoomKey,
  canAccessRoom,
  friendApproversFor,
  isFriendApprover,
  canManageProgress,
};
