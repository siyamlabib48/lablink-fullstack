'use strict';

const express = require('express');
const { db } = require('../../db/mockDb');
const { requireFields, maxLen, oneOf } = require('../validate');
const { VISIBILITIES, authorEmbed, canViewContent, canModerateContent } = require('../access');
const { notify, actorName } = require('../notify');
const { presentFile } = require('./files');

const router = express.Router();
const posts = db.collection('posts');
const reactions = db.collection('post_reactions');
const comments = db.collection('post_comments');
const files = db.collection('files');

/** Validate an uploaded image the author wants to attach to a post. */
function loadOwnImage(fileId, userId) {
  const file = files.findById(fileId);
  if (!file || file.owner_id !== userId || !String(file.mime || '').startsWith('image/')) {
    throw {
      status: 400,
      code: 'VALIDATION',
      message: 'image_file_id must be one of your own uploaded images',
      details: { field: 'image_file_id' },
    };
  }
  return file;
}

const REACTION_TYPES = ['like', 'love', 'care'];

function reactionSummary(postId, viewerId) {
  const rows = reactions.find((r) => r.post_id === postId);
  const summary = { like: 0, love: 0, care: 0, total: rows.length, mine: null };
  for (const row of rows) {
    summary[row.type] += 1;
    if (row.user_id === viewerId) summary.mine = row.type;
  }
  return summary;
}

function presentPost(post, viewer) {
  const postComments = comments
    .find((c) => c.post_id === post.id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((c) => ({ ...c, author: authorEmbed(c.author_id) }));
  const imageFile = post.image_file_id ? files.findById(post.image_file_id) : null;
  return {
    ...post,
    author: authorEmbed(post.author_id),
    image: imageFile ? presentFile(imageFile) : null,
    reactions: reactionSummary(post.id, viewer.id),
    comments: postComments,
    comment_count: postComments.length,
  };
}

function loadVisiblePost(id, viewer) {
  const post = posts.findById(id);
  if (!post || post.deleted || !canViewContent(post, viewer)) {
    throw { status: 404, code: 'NOT_FOUND', message: 'Post not found' };
  }
  return post;
}

router.get('/', (req, res) => {
  const viewer = req.user;
  const feed = posts
    .find((p) => canViewContent(p, viewer))
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((p) => presentPost(p, viewer));
  res.json({ posts: feed });
});

router.post('/', (req, res) => {
  const body = req.body || {};
  requireFields(body, ['body']);
  maxLen(body.body, 1000, 'body');
  const visibility = body.visibility || 'academy';
  oneOf(visibility, VISIBILITIES, 'visibility');
  const image = body.image_file_id ? loadOwnImage(body.image_file_id, req.user.id) : null;
  const post = posts.insert({
    author_id: req.user.id,
    body: body.body,
    image_file_id: image ? image.id : null,
    visibility,
    batch_id: req.user.batch_id,
    lab: req.user.lab || '',
    deleted: false,
  });
  res.status(201).json({ post: presentPost(post, req.user) });
});

router.delete('/:id', (req, res) => {
  const post = posts.findById(req.params.id);
  if (!post || post.deleted) throw { status: 404, code: 'NOT_FOUND', message: 'Post not found' };
  if (!canModerateContent(post, req.user)) {
    throw { status: 403, code: 'FORBIDDEN', message: 'You cannot delete this post' };
  }
  posts.update(post.id, { deleted: true });
  res.json({ deleted: true });
});

router.post('/:id/react', (req, res) => {
  const post = loadVisiblePost(req.params.id, req.user);
  const body = req.body || {};
  requireFields(body, ['type']);
  oneOf(body.type, REACTION_TYPES, 'type');
  const existing = reactions.findOne((r) => r.post_id === post.id && r.user_id === req.user.id);
  if (existing && existing.type === body.type) {
    reactions.remove(existing.id); // same reaction again → toggle off
  } else if (existing) {
    reactions.update(existing.id, { type: body.type });
  } else {
    reactions.insert({ post_id: post.id, user_id: req.user.id, type: body.type });
    notify(post.author_id, {
      actor_id: req.user.id,
      type: 'reaction',
      text: `${actorName(req.user.id)} reacted to your post`,
      link: '/golpo',
    });
  }
  res.json({ reactions: reactionSummary(post.id, req.user.id) });
});

router.post('/:id/comments', (req, res) => {
  const post = loadVisiblePost(req.params.id, req.user);
  const body = req.body || {};
  requireFields(body, ['body']);
  maxLen(body.body, 1000, 'body');
  let parent = null;
  if (body.parent_id) {
    parent = comments.findById(body.parent_id);
    if (!parent || parent.post_id !== post.id || parent.parent_id) {
      throw {
        status: 400,
        code: 'VALIDATION',
        message: 'parent_id must be a top-level comment on this post',
        details: { field: 'parent_id' },
      };
    }
  }
  const comment = comments.insert({
    post_id: post.id,
    author_id: req.user.id,
    body: body.body,
    parent_id: parent ? parent.id : null,
  });
  if (parent) {
    notify(parent.author_id, {
      actor_id: req.user.id,
      type: 'reply',
      text: `${actorName(req.user.id)} replied to your comment`,
      link: '/golpo',
    });
    if (post.author_id !== parent.author_id) {
      notify(post.author_id, {
        actor_id: req.user.id,
        type: 'comment',
        text: `${actorName(req.user.id)} commented on your post`,
        link: '/golpo',
      });
    }
  } else {
    notify(post.author_id, {
      actor_id: req.user.id,
      type: 'comment',
      text: `${actorName(req.user.id)} commented on your post`,
      link: '/golpo',
    });
  }
  res.status(201).json({ comment: { ...comment, author: authorEmbed(req.user.id) } });
});

module.exports = router;
