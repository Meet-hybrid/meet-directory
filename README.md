# meet-directory

The **shared directory** for the MEET Node.js rebuilds — a Node port of the
original [`meet/directory`](https://github.com/meet/directory) library
(LDAP ORM, Ruby). One canonical schema, one SQLite file, many consumers:

| App | Role | Uses the directory for |
|---|---|---|
| [meet-id](https://github.com/Meet-hybrid/meet-id) | Identity provider | authentication (users + password hashes) |
| [meet-map](https://github.com/Meet-hybrid/meet-map) | Accounts & permissions | directory admin, groups, memberships |
| meet-apply | Applications | (future) referential integrity for applicants |

**Zero runtime dependencies** — built on Node's built-in `node:sqlite` and
`node:crypto`. No native compilation, no build step (same choice as the three
apps).

---

## Usage

```bash
npm install              # (no deps — this is for the test runner)
npm run seed             # populate with the shared sample directory
DB_PATH=./data/dir.db node your-app.js
```

```js
const { User, Group, seed } = require('meet-directory');

seed();                                  // additive: never deletes anything

const eve = User.authenticate('eve', 'secret');   // scrypt password check
User.setPassword('eve', 'new-secret');
User.setGroups('eve', ['foo', 'admins']);

const admins = Group.members('admins');           // nested user + group members
Group.addMember('all', 'group', 'all-staff');
```

The database file is selected via `DB_PATH` (default `data/directory.db`).

## 📁 Canonical schema

```sql
users(username, password_hash, first_name, last_name,
      mail, mail_aliases, mail_forward, email, enabled, created_at)

groups(groupname, name, long_description)

group_members(groupname, member_type, member_name)   -- 'user' | 'group'
```

This is the **union** of the schemas meet-id and meet-map each created
independently — the richer shapes win:

- `group_members.member_type` supports LDAP `groupOfNames`-style **nesting**
  (a member can be another group), which meet-map's CSV export and the
  original UI rely on.
- `groups.name` / `long_description` give groups display metadata.
- `users.email` (meet-id) and `users.mail` / `mail_aliases` /
  `mail_forward` / `enabled` (meet-map) all coexist.

## 🔄 Opening an existing meet-id / meet-map database

Point `DB_PATH` at a database created by either app and it is upgraded **in
place, idempotently**:

- missing columns are `ADD`ed (never destructive);
- a legacy meet-id `users` table with `password_hash NOT NULL` is rebuilt to
  the canonical nullable shape (SQLite can't `ALTER COLUMN` a constraint) —
  required for meet-map's new-account flow, which inserts a disabled user with
  no password yet;
- a legacy meet-id-style `group_members` table (`username, groupname`, no
  `member_type`) is migrated to the canonical shape — every legacy row is a
  direct user membership, so `(username, groupname)` → `(groupname, 'user',
  username)`.

Both migrations are **transactional** (a failure rolls back — nothing is
half-applied) and **idempotent** (no-ops on canonical databases).

## 🧠 Design

- **Same scrypt scheme as the apps** — `scrypt$<salt>$<hash>`, so existing
  meet-id password hashes authenticate out of the box.
- **Additive seed** — the same sample identities the original Rails test
  suites used (`eve`/`bob`/`ted`/`guy`/`abeer`/`anat`/`aleksandra`), plus the
  `admins` group that grants admin powers (`anat` / `magic`).
- **`enabled` + `passworded` decorators** — accounts awaiting a temporary
  password have a NULL `password_hash`.

## 🧪 Tests

```bash
npm test        # node:test — each file gets its own throwaway DB
```

## 📜 License

MIT — matching the original `meet/directory` repo. The MEET program (Middle
East Education through Technology) retains all rights to their original code
and trademarks. Not affiliated with or endorsed by MEET.

Original repo: https://github.com/meet/directory · This repo: https://github.com/Meet-hybrid/meet-directory
