require('./helpers'); // DB_PATH → throwaway per-process file, BEFORE the package loads
const assert = require('node:assert');
const { test } = require('node:test');

const { User, Group, seed } = require('../index');

test('seed creates groups; find falls back to groupname as display name', () => {
  seed();
  const foo = Group.find('foo');
  assert.equal(foo.name, 'Foo');
  const admins = Group.find('admins');
  assert.equal(admins.name, 'Directory administrators');
  assert.equal(Group.find('one').name, 'One');
});

test('a group can contain users AND nested groups (LDAP-style nesting)', () => {
  seed();
  const members = Group.members('all');
  const types = members.map((m) => m.type).sort();
  assert.deepEqual(types, ['group', 'user', 'user']);
  const nested = members.find((m) => m.type === 'group');
  assert.equal(nested.groupname, 'all-staff');
  assert.equal(nested.name, 'All staff');
});

test('addMember and removeMember maintain the member list', () => {
  seed();
  Group.addMember('admins', 'user', 'eve');
  assert.ok(Group.members('admins').some((m) => m.username === 'eve'));
  Group.removeMember('admins', 'user', 'eve');
  assert.ok(!Group.members('admins').some((m) => m.username === 'eve'));
});

test('search matches groupname, name, and description', () => {
  seed();
  assert.ok(Group.search('admin').some((g) => g.groupname === 'admins'));
  assert.ok(Group.search('staff').some((g) => g.groupname === 'all-staff'));
  assert.ok(Group.search('Directory administrators').some((g) => g.groupname === 'admins'));
});

test('all() lists groups sorted by groupname', () => {
  seed();
  const names = Group.all().map((g) => g.groupname);
  const sorted = [...names].sort();
  assert.deepEqual(names, sorted);
});

test('ted belongs to 40 generated groups via User.groupsOf', () => {
  seed();
  const groups = User.groupsOf('ted');
  assert.equal(groups.length, 40);
  assert.ok(groups.includes('group-1'));
  assert.ok(groups.includes('group-40'));
});
