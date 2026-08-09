require('./helpers'); // DB_PATH → throwaway per-process file, BEFORE the package loads
const assert = require('node:assert');
const { test } = require('node:test');

const { User, Group, seed } = require('../index');

test('seed populates the shared sample directory', () => {
  const counts = seed();
  assert.equal(counts.users, 7);
  assert.equal(counts.groups, 9);
  assert.ok(User.find('eve'));
  assert.ok(User.find('anat'));
});

test('authenticate with the correct password returns the user with groups', () => {
  seed();
  const eve = User.authenticate('eve', 'secret');
  assert.ok(eve);
  assert.equal(eve.username, 'eve');
  // eve is in 'foo' (via addGroup) and a direct member of 'all' (via Group.addMember)
  assert.deepEqual(eve.groups, ['foo', 'all']);
});

test('authenticate rejects a wrong password', () => {
  seed();
  assert.equal(User.authenticate('eve', 'nope'), null);
});

test('authenticate rejects an unknown user', () => {
  seed();
  assert.equal(User.authenticate('ghost', 'secret'), null);
});

test('findWithGroups resolves nested memberships', () => {
  seed();
  const anat = User.findWithGroups('anat');
  assert.ok(anat);
  assert.ok(anat.groups.includes('admins'));
  assert.ok(anat.groups.includes('exec'));
});

test('create makes a disabled account with no password', () => {
  seed();
  const u = User.create({ username: 'newbie', first_name: 'New', last_name: 'Bee', mail: 'newbie@meet.mit.edu' });
  assert.equal(u.username, 'newbie');
  assert.equal(u.enabled, false);
  assert.equal(u.passworded, false);
  assert.equal(User.authenticate('newbie', 'anything'), null);
});

test('setPassword enables authentication; setEnabled toggles the flag', () => {
  seed();
  User.setPassword('newbie', 'hunter2');
  assert.ok(User.authenticate('newbie', 'hunter2'));
  User.setEnabled('newbie', true);
  assert.equal(User.find('newbie').enabled, true);
  User.setEnabled('newbie', false);
  assert.equal(User.find('newbie').enabled, false);
});

test('mail / mail_forward / email setters persist', () => {
  seed();
  User.setMail('eve', 'eve@example.com');
  User.setMailForward('eve', 'forward@example.com');
  User.setEmail('eve', 'eve@example.org');
  const eve = User.find('eve');
  assert.equal(eve.mail, 'eve@example.com');
  assert.equal(eve.mail_forward, 'forward@example.com');
  assert.equal(eve.email, 'eve@example.org');
});

test('setGroups replaces a user’s memberships wholesale', () => {
  seed();
  User.setGroups('bob', ['admins', 'mit']);
  const bob = User.findWithGroups('bob');
  assert.deepEqual([...bob.groups].sort(), ['admins', 'mit']);
});

test('search matches username, first name, and last name', () => {
  seed();
  assert.ok(User.search('eve').some((u) => u.username === 'eve'));
  assert.ok(User.search('aleks').some((u) => u.username === 'aleksandra'));
  assert.ok(User.search('yug').some((u) => u.username === 'guy'));
});

test('hash/verify round-trip and reject tampering', () => {
  const hash = User.hashPassword('hunter2');
  assert.notEqual(hash, 'hunter2');
  assert.ok(User.verifyPassword(hash, 'hunter2'));
  assert.equal(User.verifyPassword(hash, 'hunter3'), false);
  assert.equal(User.verifyPassword('not-a-hash', 'hunter2'), false);
});

test('group memberships survive the id shape (member names are users)', () => {
  seed();
  const foo = Group.members('foo');
  assert.equal(foo.length, 1);
  assert.equal(foo[0].type, 'user');
  assert.equal(foo[0].username, 'eve');
  assert.equal(foo[0].name, 'eve');
});
