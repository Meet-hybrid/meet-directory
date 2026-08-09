/**
 * Migrations for meet-directory.
 *
 * Both migrations run automatically when config/db.js opens an existing
 * database and detect a legacy shape. They are transactional (a failure rolls
 * back — nothing is half-applied) and idempotent (no-ops on canonical DBs).
 */

function withTransaction(db, fn) {
  db.exec('BEGIN');
  try {
    fn();
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // already rolled back / connection gone — preserve the original error
    }
    throw err;
  }
}

/**
 * Canonical group_members is (groupname, member_type, member_name) so members
 * can be users OR groups (LDAP groupOfNames-style nesting). A legacy
 * meet-id-style table — (username, groupname), no member_type — is upgraded by
 * mapping every row to a direct user membership:
 *
 *   (username, groupname)  →  (groupname, 'user', username)
 */
function ensureGroupMembersShape(db) {
  const cols = db.prepare('PRAGMA table_info(group_members)').all().map((c) => c.name);
  if (cols.includes('member_type') && cols.includes('member_name')) return; // already canonical

  withTransaction(db, () => {
    db.exec(`
      ALTER TABLE group_members RENAME TO group_members_legacy;
      CREATE TABLE group_members (
        groupname   TEXT NOT NULL,
        member_type TEXT NOT NULL,
        member_name TEXT NOT NULL,
        PRIMARY KEY (groupname, member_type, member_name)
      );
      INSERT INTO group_members (groupname, member_type, member_name)
        SELECT groupname, 'user', username FROM group_members_legacy;
      DROP TABLE group_members_legacy;
    `);
  });
  console.log('[meet-directory] migrated group_members table (legacy meet-id shape) → canonical shape');
}

/**
 * The canonical schema declares `users.password_hash TEXT` (nullable) so
 * meet-map's "request a new account" flow can create a disabled account that
 * is awaiting a temporary password. A meet-id-created users table has
 * `password_hash TEXT NOT NULL`, which SQLite cannot relax with ALTER COLUMN —
 * so when that legacy NOT NULL is detected, the users table is rebuilt with
 * the canonical shape. Data is preserved; legacy columns that the canonical
 * shape has but the legacy table lacks get safe defaults (NULL / '' / 0).
 */
function ensureUsersPasswordHashNullable(db) {
  const info = db.prepare('PRAGMA table_info(users)').all();
  const passwordHash = info.find((c) => c.name === 'password_hash');
  if (!passwordHash || passwordHash.notnull !== 1) return; // already canonical (or absent)

  const legacyCols = info.map((c) => c.name);
  const canonical = [
    'username', 'password_hash', 'first_name', 'last_name', 'mail',
    'mail_aliases', 'mail_forward', 'email', 'enabled', 'created_at',
  ];
  // Graceful defaults for canonical columns the legacy table lacks:
  const fallback = {
    first_name: "''", last_name: "''", mail: 'NULL', mail_aliases: 'NULL',
    mail_forward: 'NULL', email: 'NULL', enabled: '0', created_at: "datetime('now')",
  };
  const select = canonical
    .map((c) => (legacyCols.includes(c) ? c : fallback[c] ?? 'NULL'))
    .join(', ');

  withTransaction(db, () => {
    db.exec(`
      ALTER TABLE users RENAME TO users_legacy;
      CREATE TABLE users (
        username      TEXT PRIMARY KEY,
        password_hash TEXT,
        first_name    TEXT,
        last_name     TEXT,
        mail          TEXT,
        mail_aliases  TEXT,
        mail_forward  TEXT,
        email         TEXT,
        enabled       INTEGER NOT NULL DEFAULT 0,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users (${canonical.join(', ')})
        SELECT ${select} FROM users_legacy;
      DROP TABLE users_legacy;
    `);
  });
  console.log('[meet-directory] rebuilt users table: relaxed password_hash NOT NULL (legacy meet-id shape) → canonical');
}

module.exports = { ensureGroupMembersShape, ensureUsersPasswordHashNullable };
