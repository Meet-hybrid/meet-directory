/**
 * Shared test helpers. Each test file runs in its own process with its own
 * throwaway database.
 *
 * The DB_PATH env var MUST be set (and any stale file removed) BEFORE anything
 * requires the package — config/db.js opens the database at module load time.
 * Setting it too late made every parallel test process open (and race on) the
 * real data/directory.db instead of a throwaway per-process database.
 */
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

process.env.DB_PATH ||= path.join(os.tmpdir(), `meet-directory-test-${process.pid}.db`);
fs.rmSync(process.env.DB_PATH, { force: true });
