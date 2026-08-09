/**
 * Users — the directory (replaces Directory::User from the original app).
 * This is the shared model: the same SQLite file can be operated on by
 * meet-id (authentication), meet-map (accounts & permissions), etc. Set
 * DB_PATH accordingly.
 */
const crypto = require('node:crypto');
const { db } = require('../config/db');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(stored, password) {
  const [scheme, salt, hash] = String(stored || '').split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64).toString('hex');
  const a = Buffer.from(candidate, 'hex');
  const b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function decorate(row) {
  return {
    ...row,
    name: [row.first_name, row.last_name].filter(Boolean).join(' ') || row.username,
    passworded: Boolean(row.password_hash),
    enabled: Boolean(row.enabled),
    aliases: String(row.mail_aliases || '').split(',').map((s) => s.trim()).filter(Boolean),
  };
}

function find(username) {
  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  return row ? decorate(row) : null;
}

function groupsOf(username) {
  return db
    .prepare('SELECT groupname FROM group_members WHERE member_type = ? AND member_name = ? ORDER BY rowid')
    .all('user', username)
    .map((r) => r.groupname);
}

function findWithGroups(username) {
  const user = find(username);
  if (!user) return null;
  return { ...user, groups: groupsOf(username) };
}

function all() {
  return db.prepare('SELECT * FROM users ORDER BY last_name, first_name').all().map(decorate);
}

function search(q) {
  const like = `%${q}%`;
  return db
    .prepare('SELECT * FROM users WHERE username LIKE ? OR first_name LIKE ? OR last_name LIKE ?')
    .all(like, like, like)
    .map(decorate);
}

/** Authenticate with a directory password (the local-login fallback). */
function authenticate(username, password) {
  const user = find(username);
  if (!user || !verifyPassword(user.password_hash, password)) return null;
  return findWithGroups(username);
}

/**
 * Create a new account: disabled, no password yet, with the given details.
 * Returns the user row.
 */
function create({ username, first_name = '', last_name = '', mail = '', email = '', mail_forward = '' }) {
  db.prepare(
    `INSERT INTO users (username, password_hash, first_name, last_name, mail, email, mail_forward, enabled)
     VALUES (?, NULL, ?, ?, ?, ?, ?, 0)`
  ).run(username, first_name, last_name, mail || null, email || null, mail_forward || null);
  return findWithGroups(username);
}

function setPassword(username, newPassword) {
  db.prepare('UPDATE users SET password_hash = ? WHERE username = ?').run(hashPassword(newPassword), username);
}

function setEnabled(username, enabled) {
  db.prepare('UPDATE users SET enabled = ? WHERE username = ?').run(enabled ? 1 : 0, username);
}

function setMailForward(username, mail) {
  db.prepare('UPDATE users SET mail_forward = ? WHERE username = ?').run(mail || null, username);
}

function setMail(username, mail) {
  db.prepare('UPDATE users SET mail = ? WHERE username = ?').run(mail || null, username);
}

function setEmail(username, email) {
  db.prepare('UPDATE users SET email = ? WHERE username = ?').run(email || null, username);
}

/** Replace a user's group memberships wholesale. */
function addGroup(username, groupname) {
  db.prepare('INSERT OR IGNORE INTO group_members (groupname, member_type, member_name) VALUES (?, ?, ?)')
    .run(groupname, 'user', username);
}

function setGroups(username, groupnames) {
  db.prepare('DELETE FROM group_members WHERE member_type = ? AND member_name = ?').run('user', username);
  for (const g of groupnames) {
    db.prepare('INSERT OR IGNORE INTO group_members (groupname, member_type, member_name) VALUES (?, ?, ?)')
      .run(g, 'user', username);
  }
}

module.exports = {
  find, findWithGroups, groupsOf, all, search, authenticate,
  create, addGroup, setPassword, setEnabled, setMailForward, setMail, setEmail, setGroups,
  hashPassword, verifyPassword,
};
