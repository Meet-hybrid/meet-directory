/**
 * Groups — replaces Directory::Group from the original app. A group's members
 * can be users or other groups (LDAP groupOfNames-style nesting), which the
 * original UI surfaced with a Type column and in CSV export.
 */
const { db } = require('../config/db');
const User = require('./user');

function find(groupname) {
  const row = db.prepare('SELECT * FROM groups WHERE groupname = ?').get(groupname);
  if (!row) return null;
  return { ...row, name: row.name || row.groupname };
}

function all() {
  return db.prepare('SELECT * FROM groups ORDER BY groupname').all().map((r) => ({ ...r, name: r.name || r.groupname }));
}

function search(q) {
  const like = `%${q}%`;
  return db
    .prepare('SELECT * FROM groups WHERE groupname LIKE ? OR name LIKE ? OR long_description LIKE ?')
    .all(like, like, like)
    .map((r) => ({ ...r, name: r.name || r.groupname }));
}

/**
 * Member list: [{ type: 'user', username, name, mail } | { type: 'group',
 * groupname, name }], in insertion order.
 */
function members(groupname) {
  const rows = db
    .prepare('SELECT member_type, member_name FROM group_members WHERE groupname = ? ORDER BY rowid')
    .all(groupname);
  return rows.map((row) => {
    if (row.member_type === 'user') {
      const user = User.find(row.member_name);
      return user ? { type: 'user', username: user.username, name: user.name, mail: user.mail || '' } : null;
    }
    const group = find(row.member_name);
    return group ? { type: 'group', groupname: group.groupname, name: group.name, mail: '' } : null;
  }).filter(Boolean);
}

function addMember(groupname, type, name) {
  db.prepare('INSERT OR IGNORE INTO group_members (groupname, member_type, member_name) VALUES (?, ?, ?)')
    .run(groupname, type, name);
}

function removeMember(groupname, type, name) {
  db.prepare('DELETE FROM group_members WHERE groupname = ? AND member_type = ? AND member_name = ?')
    .run(groupname, type, name);
}

module.exports = { find, all, search, members, addMember, removeMember };
