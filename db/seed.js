/**
 * Seed script — populates the directory with the same sample identities the
 * original apps' test suites used, plus the extras the rebuilds rely on
 * (mail, enabled flags, the `admins` group that grants admin powers).
 *
 * Additive on purpose: running it against an existing shared database adds
 * what is missing and never deletes anything. `npm run reset` wipes the local
 * DB file first.
 */
function seed() {
  const { db } = require('../config/db');
  const User = require('../lib/user');
  const Group = require('../lib/group');
  const { hashPassword } = User;

  const domain = process.env.MAIL_DOMAIN || 'meet.mit.edu';

  function ensureUser({ username, password, first_name = '', last_name = '', enabled = 1 }) {
    if (!User.find(username)) {
      db.prepare(
        `INSERT INTO users (username, password_hash, first_name, last_name, mail, email, enabled)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(username, password ? hashPassword(password) : null, first_name, last_name,
        `${username}@${domain}`, `${username}@${domain}`, enabled ? 1 : 0);
    }
  }

  function ensureGroup(groupname, name = null, long_description = null) {
    db.prepare('INSERT OR IGNORE INTO groups (groupname, name, long_description) VALUES (?, ?, ?)')
      .run(groupname, name || groupname, long_description);
  }

  // Users — the same sample identities the original Rails test suites used
  ensureUser({ username: 'eve', password: 'secret' });
  ensureUser({ username: 'bob', password: 'secret' });
  ensureUser({ username: 'ted', password: 'secret' });
  ensureUser({ username: 'guy', password: 'secret', first_name: 'Guy', last_name: 'Yug' });
  ensureUser({ username: 'abeer', password: 'magic' });
  ensureUser({ username: 'anat', password: 'magic' });
  ensureUser({ username: 'aleksandra', password: 'magic', first_name: 'Aleksandra', last_name: 'Cohen' });

  // Groups
  ensureGroup('foo', 'Foo');
  ensureGroup('one', 'One');
  ensureGroup('two', 'Two');
  ensureGroup('admins', 'Directory administrators', 'Members can administer accounts and permissions.');
  ensureGroup('all-staff', 'All staff', 'Every member of MEET staff.');
  ensureGroup('exec', 'Executive team');
  ensureGroup('founders', 'Founders');
  ensureGroup('mit', 'MIT');
  ensureGroup('all', 'Everyone', 'Everyone — contains the all-staff group plus a couple of direct members.');

  // Memberships
  User.addGroup('eve', 'foo');
  User.addGroup('bob', 'one');
  User.addGroup('bob', 'two');
  for (let n = 1; n <= 40; n += 1) User.addGroup('ted', `group-${n}`);
  User.addGroup('anat', 'all-staff');
  User.addGroup('anat', 'exec');
  User.addGroup('anat', 'founders');
  User.addGroup('anat', 'admins'); // ← admin powers
  User.addGroup('aleksandra', 'all-staff');
  User.addGroup('aleksandra', 'mit');

  // Nested group + direct members on 'all' (mixed types, for CSV export)
  Group.addMember('all', 'group', 'all-staff');
  Group.addMember('all', 'user', 'eve');
  Group.addMember('all', 'user', 'anat');

  return {
    users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    groups: db.prepare('SELECT COUNT(*) AS n FROM groups').get().n,
  };
}

if (require.main === module) {
  if (process.argv.includes('--force')) {
    const fs = require('node:fs');
    const path = require('node:path');
    const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'directory.db');
    if (fs.existsSync(dbPath)) fs.unlinkSync(dbPath);
    console.log('Removed existing database.');
  }
  const { users, groups } = seed();
  console.log(`Seeded ${users} users and ${groups} groups.`);
  console.log('');
  console.log('Demo logins: eve/secret  bob/secret  ted/secret  guy/secret  abeer/magic  anat/magic  aleksandra/magic');
  console.log('Admin (member of the admins group): anat / magic');
}

module.exports = { seed };
