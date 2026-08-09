require('./helpers');
const assert = require('node:assert');
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');

const { ensureGroupMembersShape, ensureUsersPasswordHashNullable } = require('../lib/migrate');

test('migrates a legacy meet-id group_members table to the canonical shape', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE group_members (username TEXT NOT NULL, groupname TEXT NOT NULL, PRIMARY KEY (username, groupname))');
  db.prepare('INSERT INTO group_members (username, groupname) VALUES (?, ?)').run('eve', 'foo');
  db.prepare('INSERT INTO group_members (username, groupname) VALUES (?, ?)').run('anat', 'admins');

  ensureGroupMembersShape(db);

  const cols = db.prepare('PRAGMA table_info(group_members)').all().map((c) => c.name);
  assert.ok(cols.includes('member_type'));
  assert.ok(cols.includes('member_name'));

  const rows = db.prepare('SELECT groupname, member_type, member_name FROM group_members ORDER BY member_name').all();
  assert.deepEqual(rows, [
    { groupname: 'admins', member_type: 'user', member_name: 'anat' },
    { groupname: 'foo', member_type: 'user', member_name: 'eve' },
  ]);
});

test('is a no-op when the table is already canonical', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(
    'CREATE TABLE group_members (groupname TEXT NOT NULL, member_type TEXT NOT NULL, member_name TEXT NOT NULL, PRIMARY KEY (groupname, member_type, member_name))'
  );
  db.prepare('INSERT INTO group_members VALUES (?, ?, ?)').run('foo', 'group', 'all-staff');

  ensureGroupMembersShape(db);

  const rows = db.prepare('SELECT * FROM group_members').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].member_type, 'group');
});

test('rebuilds a meet-id users table to relax password_hash NOT NULL', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users (username TEXT PRIMARY KEY, password_hash TEXT NOT NULL, first_name TEXT, last_name TEXT, email TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now')))");
  db.prepare('INSERT INTO users (username, password_hash, first_name, last_name, email) VALUES (?, ?, ?, ?, ?)').run('eve', 'h', 'Eve', 'First', 'eve@meet.mit.edu');

  ensureUsersPasswordHashNullable(db);

  const ph = db.prepare('PRAGMA table_info(users)').all().find((c) => c.name === 'password_hash');
  assert.equal(ph.notnull, 0); // relaxed
  const eve = db.prepare('SELECT * FROM users WHERE username = ?').get('eve');
  assert.equal(eve.first_name, 'Eve');
  assert.equal(eve.email, 'eve@meet.mit.edu');
  assert.equal(eve.enabled, 0);        // map extra, defaulted
  assert.equal(eve.mail, null);        // map extra, defaulted
});


test('users rebuild is a no-op on a canonical nullable table', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE users (username TEXT PRIMARY KEY, password_hash TEXT, first_name TEXT, last_name TEXT, mail TEXT, mail_aliases TEXT, mail_forward TEXT, email TEXT, enabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now')))");
  db.prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)').run('eve', 'h');

  ensureUsersPasswordHashNullable(db);

  const rows = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  assert.equal(rows.n, 1);
});
