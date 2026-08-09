/**
 * meet-directory — the shared directory for the MEET Node.js rebuilds.
 *
 * The Node port of the original `meet/directory` library (LDAP ORM, Ruby).
 * One SQLite file, one canonical schema, many consumers:
 *
 *   const { User, Group, seed, db } = require('meet-directory');
 *
 * Point DB_PATH at an existing meet-id or meet-map database and the schema is
 * upgraded in place (additive columns, group_members shape migration).
 */
const { db, dataDir, dbPath } = require('./config/db');
const User = require('./lib/user');
const Group = require('./lib/group');
const { seed } = require('./db/seed');

module.exports = { db, dataDir, dbPath, User, Group, seed };
