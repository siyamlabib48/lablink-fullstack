'use strict';

/**
 * Feature-parity tests: the additions that bring the full-stack app in
 * line with the demo video — real file uploads, post images, comment
 * replies, chat attachments, work feedback, notifications and invites.
 * Runs against a FRESH temp dummy-DB file on an ephemeral port.
 */

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lablink-parity-'));
process.env.MOCK_DB_FILE = path.join(tmpDir, 'data.json');
process.env.JWT_SECRET = 'parity' + '-test-secret';

const app = require('../src/app');

const PASSWORD = 'LabstoreDemo@2026';
let server;
let base;
const tokens = {};
const ids = {};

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

async function login(email) {
  const r = await api('POST', '/api/auth/login', { body: { email, password: String(PASSWORD) } });
  assert.equal(r.status, 200, `login ${email}`);
  return r.data.token;
}

async function upload(token, name, content, type = 'image/png') {
  const form = new FormData();
  form.append('file', new Blob([content], { type }), name);
  const res = await fetch(base + '/api/files', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      base = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
  tokens.arif = await login('arif@labstore.demo');
  tokens.sumi = await login('sumi@labstore.demo');
  tokens.ded = await login('dedicated@labstore.demo');
  tokens.owner = await login('owner@labstore.demo');
  const me = await api('GET', '/api/auth/me', { token: tokens.arif });
  ids.arif = me.data.user.id;
  const meSumi = await api('GET', '/api/auth/me', { token: tokens.sumi });
  ids.sumi = meSumi.data.user.id;
});

after(() => server && server.close());

test('file upload stores the file and serves its content back', async () => {
  const up = await upload(tokens.arif, 'hello.png', 'PNGDATA');
  assert.equal(up.status, 201);
  assert.equal(up.data.file.is_image, true);
  assert.equal(up.data.file.size_bytes, 7);
  ids.imageFile = up.data.file.id;

  const res = await fetch(`${base}/api/files/${ids.imageFile}/content?token=${tokens.sumi}`);
  assert.equal(res.status, 200);
  assert.equal(await res.text(), 'PNGDATA');

  const anon = await fetch(`${base}/api/files/${ids.imageFile}/content`);
  assert.equal(anon.status, 401);
});

test('post can carry an uploaded image; comments reply and notify', async () => {
  const post = await api('POST', '/api/posts', {
    token: tokens.arif,
    body: { body: 'My new design', visibility: 'academy', image_file_id: ids.imageFile },
  });
  assert.equal(post.status, 201);
  assert.equal(post.data.post.image.id, ids.imageFile);
  ids.post = post.data.post.id;

  const comment = await api('POST', `/api/posts/${ids.post}/comments`, {
    token: tokens.sumi,
    body: { body: 'Nice work!' },
  });
  assert.equal(comment.status, 201);
  ids.comment = comment.data.comment.id;

  const reply = await api('POST', `/api/posts/${ids.post}/comments`, {
    token: tokens.arif,
    body: { body: 'Thank you!', parent_id: ids.comment },
  });
  assert.equal(reply.status, 201);
  assert.equal(reply.data.comment.parent_id, ids.comment);

  const badReply = await api('POST', `/api/posts/${ids.post}/comments`, {
    token: tokens.arif,
    body: { body: 'Nested too deep', parent_id: reply.data.comment.id },
  });
  assert.equal(badReply.status, 400);

  // Arif (post author) was notified about Sumi's comment; Sumi about the reply.
  const arifNotifs = await api('GET', '/api/notifications', { token: tokens.arif });
  assert.ok(arifNotifs.data.notifications.some((n) => n.type === 'comment'));
  assert.ok(arifNotifs.data.unread_count >= 1);
  const sumiNotifs = await api('GET', '/api/notifications', { token: tokens.sumi });
  assert.ok(sumiNotifs.data.notifications.some((n) => n.type === 'reply'));

  const readAll = await api('POST', '/api/notifications/read-all', { token: tokens.arif });
  assert.equal(readAll.data.unread_count, 0);
});

test('reaction notifies the post author', async () => {
  const before = await api('GET', '/api/notifications', { token: tokens.arif });
  const count = before.data.notifications.filter((n) => n.type === 'reaction').length;
  const react = await api('POST', `/api/posts/${ids.post}/react`, {
    token: tokens.sumi,
    body: { type: 'love' },
  });
  assert.equal(react.status, 200);
  const afterN = await api('GET', '/api/notifications', { token: tokens.arif });
  assert.equal(afterN.data.notifications.filter((n) => n.type === 'reaction').length, count + 1);
});

test('chat message can carry an attachment', async () => {
  const up = await upload(tokens.arif, 'homework.txt', 'HOMEWORK', 'text/plain');
  assert.equal(up.status, 201);
  const rooms = await api('GET', '/api/chats/rooms', { token: tokens.arif });
  const labRoom = rooms.data.rooms.find((r) => r.kind === 'lab');
  const msg = await api('POST', '/api/chats/messages', {
    token: tokens.arif,
    body: { room_key: labRoom.room_key, body: '', attachment_file_id: up.data.file.id },
  });
  assert.equal(msg.status, 201);
  assert.equal(msg.data.message.attachment.name, 'homework.txt');

  const list = await api('GET', `/api/chats/messages?room_key=${encodeURIComponent(labRoom.room_key)}`, {
    token: tokens.sumi,
  });
  const found = list.data.messages.find((m) => m.id === msg.data.message.id);
  assert.ok(found && found.attachment && found.attachment.id === up.data.file.id);
});

test('work with a real file counts toward quota; teacher feedback notifies', async () => {
  const up = await upload(tokens.arif, 'design.ai', 'DESIGNFILE', 'application/octet-stream');
  assert.equal(up.status, 201);
  const work = await api('POST', '/api/works', {
    token: tokens.arif,
    body: { type: 'illustrator', title: 'Logo v1', file_id: up.data.file.id, visibility: 'academy' },
  });
  assert.equal(work.status, 201);
  assert.equal(work.data.work.size_bytes, 10);
  assert.equal(work.data.work.file.name, 'design.ai');
  ids.work = work.data.work.id;

  const quota = await api('GET', '/api/works/quota', { token: tokens.arif });
  assert.ok(quota.data.quota.used_bytes >= 10 + 400000); // seed work + this file

  const studentFeedback = await api('POST', `/api/works/${ids.work}/feedback`, {
    token: tokens.sumi,
    body: { body: 'Students cannot review' },
  });
  assert.equal(studentFeedback.status, 403);

  const feedback = await api('POST', `/api/works/${ids.work}/feedback`, {
    token: tokens.ded,
    body: { body: 'Good progress — improve the spacing.' },
  });
  assert.equal(feedback.status, 201);

  const detail = await api('GET', `/api/works/${ids.work}`, { token: tokens.arif });
  assert.equal(detail.data.work.feedback.length, 1);
  assert.equal(detail.data.work.feedback[0].body, 'Good progress — improve the spacing.');

  const notifs = await api('GET', '/api/notifications', { token: tokens.arif });
  assert.ok(notifs.data.notifications.some((n) => n.type === 'feedback'));
});

test('announcement notifies its audience', async () => {
  const ann = await api('POST', '/api/announcements', {
    token: tokens.ded,
    body: { title: 'Class test', body: 'Tomorrow 10am', scope: 'lab', lab: 'A' },
  });
  assert.equal(ann.status, 201);
  const notifs = await api('GET', '/api/notifications', { token: tokens.arif });
  assert.ok(
    notifs.data.notifications.some((n) => n.type === 'announcement' && n.text.includes('Class test')),
  );
});

test('staff can invite by email; registering marks the invite', async () => {
  const denied = await api('POST', '/api/users/invites', {
    token: tokens.arif,
    body: { email: 'newstudent@example.com' },
  });
  assert.equal(denied.status, 403);

  const invite = await api('POST', '/api/users/invites', {
    token: tokens.owner,
    body: { email: 'newstudent@example.com' },
  });
  assert.equal(invite.status, 201);
  assert.equal(invite.data.invite.status, 'pending');

  const reg = await api('POST', '/api/auth/register', {
    body: { full_name: 'New Student', email: 'newstudent@example.com', password: 'NewStudent' + '@2026', gender: 'male' },
  });
  assert.equal(reg.status, 201);

  const list = await api('GET', '/api/users/invites', { token: tokens.owner });
  const found = list.data.invites.find((i) => i.email === 'newstudent@example.com');
  assert.equal(found.status, 'registered');
});
