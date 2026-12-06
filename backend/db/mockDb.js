'use strict';

/**
 * mockDb.js — the pluggable dummy database for LabLink.
 *
 * This module is the ONLY data-access layer the rest of the backend uses.
 * It loads seed data from dummyData.json into memory (deep-cloned) and
 * persists every mutation to a JSON data file (db/data.json by default,
 * or the path in the MOCK_DB_FILE env var). When the data file already
 * exists it is loaded instead of the seed, so state survives restarts.
 *
 * ── Swapping in a real database later ────────────────────────────────
 * To move to MongoDB / PostgreSQL before hosting, reimplement THIS
 * module (e.g. with Mongoose or pg) keeping the exact same interface:
 *
 *   db.collection(name) → {
 *     all(), find(predFn), findOne(predFn), findById(id),
 *     insert(doc), update(id, patch), remove(id)
 *   }
 *
 * No route or service code changes are needed — business logic only
 * ever talks to this interface and never touches fs/JSON directly.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SEED_PATH = path.join(__dirname, 'dummyData.json');
const DATA_PATH = process.env.MOCK_DB_FILE || path.join(__dirname, 'data.json');

const COLLECTIONS = [
  'users',
  'batches',
  'posts',
  'post_reactions',
  'post_comments',
  'works',
  'announcements',
  'announcement_reads',
  'chat_messages',
  'chat_reads',
  'friend_requests',
  'friendships',
  'milestones',
  'reports',
  'files',
  'notifications',
  'work_feedback',
  'invites',
];

function clone(value) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

function load() {
  if (fs.existsSync(DATA_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(DATA_PATH, 'utf8'));
    } catch (err) {
      // Corrupt data file — fall back to the seed rather than crashing.
      // eslint-disable-next-line no-console
      console.error(`mockDb: could not parse ${DATA_PATH}, reseeding (${err.message})`);
    }
  }
  return clone(JSON.parse(fs.readFileSync(SEED_PATH, 'utf8')));
}

const data = load();
for (const name of COLLECTIONS) {
  if (!Array.isArray(data[name])) data[name] = [];
}

function persist() {
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2));
}

function now() {
  return new Date().toISOString();
}

function collection(name) {
  if (!Array.isArray(data[name])) data[name] = [];
  const rows = data[name];
  return {
    all() {
      return clone(rows);
    },
    find(predFn) {
      return clone(rows.filter(predFn));
    },
    findOne(predFn) {
      const row = rows.find(predFn);
      return row ? clone(row) : null;
    },
    findById(id) {
      const row = rows.find((r) => r.id === id);
      return row ? clone(row) : null;
    },
    insert(doc) {
      const ts = now();
      const record = {
        ...clone(doc),
        id: doc.id || crypto.randomUUID(),
        created_at: doc.created_at || ts,
        updated_at: doc.updated_at || ts,
      };
      rows.push(record);
      persist();
      return clone(record);
    },
    update(id, patch) {
      const row = rows.find((r) => r.id === id);
      if (!row) return null;
      Object.assign(row, clone(patch), { updated_at: now() });
      persist();
      return clone(row);
    },
    remove(id) {
      const idx = rows.findIndex((r) => r.id === id);
      if (idx === -1) return false;
      rows.splice(idx, 1);
      persist();
      return true;
    },
  };
}

const db = { collection };

module.exports = { db };
