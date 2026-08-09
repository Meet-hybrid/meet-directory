/**
 * SQLite setup for meet-directory — the shared directory behind the MEET Node.js
 * rebuilds (the Node port of the original `meet/directory` LDAP ORM).
 *
 * Canonical schema is the UNION of the tables meet-id and meet-map each created
 * themselves:
 *
 *   meet-id   users(username, password_hash, first_name, last_name, email),
 *             groups(groupname), group_members(username, groupname)
 *   meet-map  users(... + mail, mail_aliases, mail_forward, enabled),
 *             groups(... + name, long_description),
 *             group_members(groupname, member_type, member_name)  ← supports
 *             LDAP groupOfNames-style nesting (a member can be a group)
 *
 * The richer shapes win: `member_type`/`member_name` so groups can nest, and
 * `name`/`long_description` so groups have display metadata.
 *
 * Opening an EXISTING database created by either app upgrades it in place:
 *  - missing columns are ADDed idempotently (additive, never destructive);
 *  - a legacy meet-id-style `group_members` table (no member_type) is migrated
 *    to the canonical shape automatically (see lib/migrate.js).
 */
const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
const fs = require('node:fs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DB_PATH || path.join(dataDir, 'directory.db');
const db = new DatabaseSync(dbPath);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    username      TEXT PRIMARY KEY,
    password_hash TEXT,           -- NULL until a temp password is issued
    first_name    TEXT,
    last_name     TEXT,
    mail          TEXT,           -- meet-map
    mail_aliases  TEXT,           -- meet-map, comma-separated
    mail_forward  TEXT,           -- meet-map
    email         TEXT,           -- meet-id
    enabled       INTEGER NOT NULL DEFAULT 0,
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS groups (
    groupname        TEXT PRIMARY KEY,
    name             TEXT,        -- display name (meet-map)
    long_description TEXT         -- meet-map
  );

  CREATE TABLE IF NOT EXISTS group_members (
    groupname   TEXT NOT NULL,
    member_type TEXT NOT NULL,    -- 'user' | 'group'
    member_name TEXT NOT NULL,
    PRIMARY KEY (groupname, member_type, member_name)
  );
`);

// --- Additive column upgrades (idempotent; ignore "duplicate column") -------
// Map's extra user columns, for meet-id-created users tables:
const USER_EXTRA_COLUMNS = [
  ['mail', 'TEXT'],
  ['mail_aliases', 'TEXT'],
  ['mail_forward', 'TEXT'],
  ['enabled', 'INTEGER NOT NULL DEFAULT 0'],
];
// meet-id's extra user column, for meet-map-created users tables:
const USER_ID_COLUMNS = [['email', 'TEXT']];
// meet-map's extra group columns, for meet-id-created groups tables:
const GROUP_EXTRA_COLUMNS = [
  ['name', 'TEXT'],
  ['long_description', 'TEXT'],
];

for (const [name, type] of [...USER_EXTRA_COLUMNS, ...USER_ID_COLUMNS]) {
  try {
    db.exec(`ALTER TABLE users ADD COLUMN ${name} ${type}`);
  } catch {
    // column already exists — fine
  }
}
for (const [name, type] of GROUP_EXTRA_COLUMNS) {
  try {
    db.exec(`ALTER TABLE groups ADD COLUMN ${name} ${type}`);
  } catch {
    // column already exists — fine
  }
}

// --- Legacy-shape migrations (meet-id DBs) -----------------------------------
const migrate = require('../lib/migrate');
migrate.ensureUsersPasswordHashNullable(db);   // users: password_hash NOT NULL -> nullable
migrate.ensureGroupMembersShape(db);           // group_members: (username, groupname) -> canonical

module.exports = { db, dataDir, dbPath };
