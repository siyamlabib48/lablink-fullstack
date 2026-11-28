'use strict';

/**
 * End-to-end smoke tests for the LabLink backend.
 * Runs against a FRESH temp dummy-DB file (seeded from dummyData.json)
 * on an ephemeral port — the dev data file is never touched.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lablink-test-'));
process.env.MOCK_DB_FILE = path.join(tmpDir, 'data.json');
process.env.JWT_SECRET = 'test-secret';

const app = require('../src/app');

const PASSWORD = 'LabstoreDemo@2026';
let server;
let base;
const tokens = {};

async function api(method, route, { token, body } = {}) {
  const res = await fetch(base + route, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email, password = PASSWORD) {
  const r = await api('POST', '/api/auth/login', { body: { email, password } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.data)}`);
  return r.data.token;
}

before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.on('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  tokens.owner = await login('owner@labstore.demo');
  tokens.coordinator = await login('coordinator@labstore.demo');
  tokens.dedicated = await login('dedicated@labstore.demo');
  tokens.arif = await login('arif@labstore.demo');
  tokens.sumi = await login('sumi@labstore.demo');
  tokens.rahim = await login('rahim@labstore.demo');
});

after(() => {
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('auth: login succeeds, wrong password → 401 INVALID_CREDENTIALS', async () => {
  const bad = await api('POST', '/api/auth/login', {
    body: { email: 'arif@labstore.demo', password: 'wrong-password' },
  });
  assert.equal(bad.status, 401);
  assert.equal(bad.data.error.code, 'INVALID_CREDENTIALS');

  const me = await api('GET', '/api/auth/me', { token: tokens.arif });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.email, 'arif@labstore.demo');
  assert.equal(me.data.user.password, undefined, 'password must never be returned');
});

test('auth: register → pending user blocked from the app but /auth/me works', async () => {
  const reg = await api('POST', '/api/auth/register', {
    body: { full_name: 'Test Newbie', email: 'newbie@test.dev', password: 'password123', gender: 'male' },
  });
  assert.equal(reg.status, 201);
  assert.equal(reg.data.user.approval_status, 'pending');

  const dup = await api('POST', '/api/auth/register', {
    body: { full_name: 'Copy Cat', email: 'newbie@test.dev', password: 'password123' },
  });
  assert.equal(dup.status, 409);
  assert.equal(dup.data.error.code, 'EMAIL_TAKEN');

  const short = await api('POST', '/api/auth/register', {
    body: { full_name: 'Short Pw', email: 'short@test.dev', password: 'abc' },
  });
  assert.equal(short.status, 400);
  assert.equal(short.data.error.code, 'VALIDATION');

  const token = await login('newbie@test.dev', 'password123');
  const blocked = await api('GET', '/api/posts', { token });
  assert.equal(blocked.status, 403);
  const me = await api('GET', '/api/auth/me', { token });
  assert.equal(me.status, 200);
  assert.equal(me.data.user.approval_status, 'pending');
});

test('posts: create + feed visibility rules', async () => {
  const created = await api('POST', '/api/posts', {
    token: tokens.arif,
    body: { body: 'Lab-only update from Arif', visibility: 'lab' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.post.author.full_name, 'Arif Hossain');

  const sumiFeed = await api('GET', '/api/posts', { token: tokens.sumi });
  assert.ok(sumiFeed.data.posts.some((p) => p.id === created.data.post.id), 'same lab sees lab post');
  assert.ok(sumiFeed.data.posts.some((p) => p.id === 'p-2'), 'academy post visible to all');

  const rahimFeed = await api('GET', '/api/posts', { token: tokens.rahim });
  assert.ok(!rahimFeed.data.posts.some((p) => p.id === created.data.post.id), 'other lab cannot see lab post');
  assert.ok(rahimFeed.data.posts.some((p) => p.id === 'p-1'), 'same batch sees batch post');

  const tooLong = await api('POST', '/api/posts', {
    token: tokens.arif,
    body: { body: 'x'.repeat(1001) },
  });
  assert.equal(tooLong.status, 400);
});

test('posts: reaction toggle + comments', async () => {
  const feed = await api('GET', '/api/posts', { token: tokens.sumi });
  const target = feed.data.posts.find((p) => p.id === 'p-2'); // Sumi's own academy post
  assert.ok(target);

  const react = await api('POST', '/api/posts/p-2/react', {
    token: tokens.arif,
    body: { type: 'love' },
  });
  assert.equal(react.status, 200);
  assert.equal(react.data.reactions.mine, 'love');
  assert.equal(react.data.reactions.love, 1);

  const changed = await api('POST', '/api/posts/p-2/react', {
    token: tokens.arif,
    body: { type: 'like' },
  });
  assert.equal(changed.data.reactions.mine, 'like');
  assert.equal(changed.data.reactions.love, 0);
  assert.equal(changed.data.reactions.total, 1);

  const off = await api('POST', '/api/posts/p-2/react', {
    token: tokens.arif,
    body: { type: 'like' },
  });
  assert.equal(off.data.reactions.mine, null);
  assert.equal(off.data.reactions.total, 0);

  const comment = await api('POST', '/api/posts/p-2/comments', {
    token: tokens.arif,
    body: { body: 'Welcome post, nicely written!' },
  });
  assert.equal(comment.status, 201);
  assert.equal(comment.data.comment.author.full_name, 'Arif Hossain');

  const after = await api('GET', '/api/posts', { token: tokens.sumi });
  const updated = after.data.posts.find((p) => p.id === 'p-2');
  assert.equal(updated.comment_count, 1);
});

test('works: 500 MB quota is enforced', async () => {
  const big = await api('POST', '/api/works', {
    token: tokens.sumi,
    body: { type: 'social_post', title: 'Big design file', size_bytes: 400_000_000, visibility: 'batch' },
  });
  assert.equal(big.status, 201, JSON.stringify(big.data));

  const over = await api('POST', '/api/works', {
    token: tokens.sumi,
    body: { type: 'other', title: 'One file too many', size_bytes: 200_000_000 },
  });
  assert.equal(over.status, 400);
  assert.equal(over.data.error.code, 'QUOTA_EXCEEDED');
  assert.equal(over.data.error.details.quota_bytes, 500 * 1024 * 1024);
  assert.equal(over.data.error.details.used_bytes, 400_000_000);

  const quota = await api('GET', '/api/works/quota', { token: tokens.sumi });
  assert.equal(quota.data.quota.used_bytes, 400_000_000);
  assert.equal(quota.data.quota.remaining_bytes, 500 * 1024 * 1024 - 400_000_000);

  const mine = await api('GET', '/api/works?view=mine', { token: tokens.sumi });
  assert.equal(mine.data.works.length, 1);
});

test('announcements: publish permissions (CR is lab-only, members cannot publish)', async () => {
  const labNotice = await api('POST', '/api/announcements', {
    token: tokens.rahim,
    body: { title: 'Lab B reminder', body: 'Bring your laptops tomorrow.', scope: 'lab' },
  });
  assert.equal(labNotice.status, 201);
  assert.equal(labNotice.data.announcement.lab, 'B');

  const batchByCr = await api('POST', '/api/announcements', {
    token: tokens.rahim,
    body: { title: 'Nope', body: 'CR cannot post batch notices.', scope: 'batch' },
  });
  assert.equal(batchByCr.status, 403);

  const byMember = await api('POST', '/api/announcements', {
    token: tokens.arif,
    body: { title: 'Nope', body: 'Members cannot publish.', scope: 'batch' },
  });
  assert.equal(byMember.status, 403);

  const list = await api('GET', '/api/announcements', { token: tokens.arif });
  const coord = list.data.announcements.find((a) => a.id === 'a-1');
  assert.ok(coord, 'batch notice visible in own batch');
  assert.equal(coord.read, false);
  const read = await api('POST', '/api/announcements/a-1/read', { token: tokens.arif });
  assert.equal(read.data.read, true);
  assert.ok(read.data.read_count >= 1);
});

test('chats: rooms, unread counts and posting', async () => {
  const rooms = await api('GET', '/api/chats/rooms', { token: tokens.sumi });
  const labRoom = rooms.data.rooms.find((r) => r.kind === 'lab');
  assert.ok(labRoom);
  assert.equal(labRoom.room_key, 'lab:b-f8:A');
  assert.equal(labRoom.unread, 1, "Arif's seed message is unread for Sumi");

  const posted = await api('POST', '/api/chats/messages', {
    token: tokens.sumi,
    body: { room_key: 'lab:b-f8:A', body: 'Thanks! Sharing the notes now.' },
  });
  assert.equal(posted.status, 201);

  const roomsAfter = await api('GET', '/api/chats/rooms', { token: tokens.sumi });
  assert.equal(roomsAfter.data.rooms.find((r) => r.kind === 'lab').unread, 0);

  const history = await api('GET', '/api/chats/messages?room_key=lab:b-f8:A', { token: tokens.arif });
  assert.ok(history.data.messages.some((m) => m.body === 'Thanks! Sharing the notes now.'));

  const foreign = await api('GET', '/api/chats/messages?room_key=lab:b-f8:B', { token: tokens.arif });
  assert.equal(foreign.status, 403);
});

test('friends: different-gender student request needs staff approval first', async () => {
  const sent = await api('POST', '/api/friends/request', {
    token: tokens.arif,
    body: { to_user_id: 'u-sumi', note: 'Assalamu Alaikum, I am Arif from Lab A.' },
  });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  assert.equal(sent.data.request.needs_approval, true);
  assert.equal(sent.data.request.status, 'pending_approval');
  const requestId = sent.data.request.id;

  const dup = await api('POST', '/api/friends/request', {
    token: tokens.arif,
    body: { to_user_id: 'u-sumi' },
  });
  assert.equal(dup.status, 409);

  // Recipient cannot accept while staff approval is still pending.
  const earlyAccept = await api('POST', `/api/friends/${requestId}/accept`, { token: tokens.sumi });
  assert.ok(earlyAccept.status >= 400 && earlyAccept.status < 500);

  // The dedicated teacher of the requester's lab sees it in the queue…
  const dedView = await api('GET', '/api/friends', { token: tokens.dedicated });
  assert.ok(dedView.data.approval_queue.some((r) => r.id === requestId));

  // …but a random student cannot approve it.
  const strangerApprove = await api('POST', `/api/friends/${requestId}/approve`, { token: tokens.rahim });
  assert.equal(strangerApprove.status, 403);

  const approved = await api('POST', `/api/friends/${requestId}/approve`, { token: tokens.dedicated });
  assert.equal(approved.status, 200);
  assert.equal(approved.data.request.status, 'pending_acceptance');

  const accepted = await api('POST', `/api/friends/${requestId}/accept`, { token: tokens.sumi });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.request.status, 'accepted');

  const arifFriends = await api('GET', '/api/friends', { token: tokens.arif });
  assert.ok(arifFriends.data.friends.some((f) => f.id === 'u-sumi'));

  const profile = await api('GET', '/api/users/u-sumi', { token: tokens.arif });
  assert.equal(profile.data.user.friendship_status, 'friends');
});

test('progress: dedicated teacher adds + completes a milestone, percent updates', async () => {
  const added = await api('POST', '/api/progress/u-arif/milestones', {
    token: tokens.dedicated,
    body: { title: 'Demo video milestone' },
  });
  assert.equal(added.status, 201, JSON.stringify(added.data));
  assert.equal(added.data.milestone.status, 'not_started');

  // A teacher from another lab cannot manage Arif's progress.
  const teacherToken = await login('teacher@labstore.demo');
  const forbidden = await api('POST', '/api/progress/u-arif/milestones', {
    token: teacherToken,
    body: { title: 'Should not work' },
  });
  assert.equal(forbidden.status, 403);

  const done = await api('PATCH', `/api/progress/milestones/${added.data.milestone.id}`, {
    token: tokens.dedicated,
    body: { status: 'completed' },
  });
  assert.equal(done.status, 200);
  assert.equal(done.data.milestone.status, 'completed');

  const progress = await api('GET', '/api/progress', { token: tokens.dedicated });
  const arif = progress.data.progress.find((e) => e.student.id === 'u-arif');
  assert.ok(arif);
  assert.equal(arif.milestones.length, 3); // 2 seeded + 1 added
  assert.equal(arif.percent, 67); // 2 of 3 completed

  const own = await api('GET', '/api/progress', { token: tokens.arif });
  assert.equal(own.data.progress.length, 1);
  assert.equal(own.data.progress[0].student.id, 'u-arif');
});

test('leaderboard: batch scope works, global is owner-only', async () => {
  const batch = await api('GET', '/api/leaderboard?scope=batch', { token: tokens.arif });
  assert.equal(batch.status, 200);
  const arifRow = batch.data.leaderboard.find((r) => r.user.id === 'u-arif');
  assert.ok(arifRow);
  assert.ok(arifRow.works_count >= 1);

  const globalAsStudent = await api('GET', '/api/leaderboard?scope=global', { token: tokens.arif });
  assert.equal(globalAsStudent.status, 403);

  const globalAsOwner = await api('GET', '/api/leaderboard?scope=global', { token: tokens.owner });
  assert.equal(globalAsOwner.status, 200);
  assert.ok(globalAsOwner.data.leaderboard.length >= 7);
});

test('batches: owner creates; coordinator cannot delete a non-empty batch', async () => {
  const created = await api('POST', '/api/batches', {
    token: tokens.owner,
    body: { name: 'Demo Batch', course: 'Demo Course', labs: ['A', 'B'] },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.batch.member_count, 0);

  const byMember = await api('POST', '/api/batches', {
    token: tokens.arif,
    body: { name: 'Nope', course: 'Nope' },
  });
  assert.equal(byMember.status, 403);

  const nonEmpty = await api('DELETE', '/api/batches/b-f8', { token: tokens.coordinator });
  assert.equal(nonEmpty.status, 403);
  assert.equal(nonEmpty.data.error.code, 'BATCH_NOT_EMPTY');

  const memberDelete = await api('DELETE', `/api/batches/${created.data.batch.id}`, { token: tokens.arif });
  assert.equal(memberDelete.status, 403);

  const ownerDelete = await api('DELETE', `/api/batches/${created.data.batch.id}`, { token: tokens.owner });
  assert.equal(ownerDelete.status, 200);
});

test('users: placement approves a pending student; role assignment is scoped', async () => {
  const placed = await api('POST', '/api/users/u-pending/place', {
    token: tokens.owner,
    body: { batch_id: 'b-f8', lab: 'C' },
  });
  assert.equal(placed.status, 200);
  assert.equal(placed.data.user.approval_status, 'approved');
  assert.equal(placed.data.user.lab, 'C');

  const pendingToken = await login('pending@labstore.demo');
  const feed = await api('GET', '/api/posts', { token: pendingToken });
  assert.equal(feed.status, 200, 'placed student can now use the app');

  // Dedicated teacher (Lab A) can appoint a CR in his own lab…
  const toCr = await api('PATCH', '/api/users/u-arif/role', {
    token: tokens.dedicated,
    body: { staff_role: 'cr' },
  });
  assert.equal(toCr.status, 200);
  assert.equal(toCr.data.user.staff_role, 'cr');

  // …but cannot hand out staff roles.
  const toTeacher = await api('PATCH', '/api/users/u-arif/role', {
    token: tokens.dedicated,
    body: { staff_role: 'teacher' },
  });
  assert.equal(toTeacher.status, 403);

  const back = await api('PATCH', '/api/users/u-arif/role', {
    token: tokens.owner,
    body: { staff_role: 'member' },
  });
  assert.equal(back.status, 200);
});

test('privacy: only_me email is hidden from friends but visible to the owner', async () => {
  const patch = await api('PATCH', '/api/users/me', {
    token: tokens.sumi,
    body: { privacy: { email: 'only_me' } },
  });
  assert.equal(patch.status, 200);
  assert.equal(patch.data.user.email, 'sumi@labstore.demo', 'self always sees own email');

  const asFriend = await api('GET', '/api/users/u-sumi', { token: tokens.arif });
  assert.equal(asFriend.status, 200);
  assert.equal(asFriend.data.user.email, undefined);
  assert.equal(asFriend.data.user.headline, 'Design student', 'academy fields stay visible');

  const asOwner = await api('GET', '/api/users/u-sumi', { token: tokens.owner });
  assert.equal(asOwner.data.user.email, 'sumi@labstore.demo');

  const badAudience = await api('PATCH', '/api/users/me', {
    token: tokens.sumi,
    body: { privacy: { email: 'everybody' } },
  });
  assert.equal(badAudience.status, 400);
});

test('reports: students report, staff review, coordinator resolves', async () => {
  const created = await api('POST', '/api/reports', {
    token: tokens.sumi,
    body: { target_type: 'post', target_id: 'p-1', reason: 'Spam in the feed' },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.report.status, 'open');

  const asStudent = await api('GET', '/api/reports', { token: tokens.arif });
  assert.equal(asStudent.status, 403);

  const asStaff = await api('GET', '/api/reports', { token: tokens.dedicated });
  assert.equal(asStaff.status, 200);
  const mine = asStaff.data.reports.find((r) => r.id === created.data.report.id);
  assert.ok(mine);
  assert.equal(mine.target.type, 'post');
  assert.equal(mine.reporter.full_name, 'Sumi Akter');

  const resolved = await api('PATCH', `/api/reports/${created.data.report.id}`, {
    token: tokens.coordinator,
    body: { status: 'resolved' },
  });
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.report.status, 'resolved');
});
