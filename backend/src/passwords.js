'use strict';

const bcrypt = require('bcryptjs');
const { db } = require('../db/mockDb');

const BCRYPT_RE = /^\$2[aby]\$/;

/**
 * Seed users carry a plain-text demo password in dummyData.json.
 * At boot we hash every non-bcrypt password in the users collection so
 * plain text never stays in memory (or in the persisted data file) and
 * login can always compare with bcrypt.
 */
function ensurePasswordsHashed() {
  const users = db.collection('users');
  for (const user of users.all()) {
    if (user.password && !BCRYPT_RE.test(user.password)) {
      users.update(user.id, { password: bcrypt.hashSync(user.password, 10) });
    }
  }
}

function verifyPassword(plain, stored) {
  if (!stored) return false;
  if (BCRYPT_RE.test(stored)) return bcrypt.compareSync(plain, stored);
  return stored === plain; // legacy seed value that has not been hashed yet
}

module.exports = { ensurePasswordsHashed, verifyPassword };
