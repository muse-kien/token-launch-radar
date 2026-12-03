// End-to-end determinism: the same snapshot through the entry program
// twice must produce byte-identical hand-ins — the model's sort uses
// unrounded EV with a byte-compare slug tie-break, the folds use a fixed
// seed, and no locale-dependent formatting appears anywhere in an output
// path, so any difference is a bug. A third run without --input proves
// the repository fallback resolves: it runs from a temp copy of the repo
// with the resolved snapshot copied into that copy's input/, because the
// sealed snapshot is not vendored in this repo itself. All of this skips
// only when no snapshot at all is available (the demo fixture normally
// stands in).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveSnapshot, SKIP_NO_SNAPSHOT } from './snapshot.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const snapshot = resolveSnapshot();

function run(out, args, cwd = repoDir) {
  return execFileSync(process.execPath, ['main.ts', ...args], {
    cwd,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
    encoding: 'utf8',
    timeout: 55_000,
  });
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// Copy just what main.ts needs into a fresh temp dir, with the resolved
// snapshot placed at input/snapshot.json inside the copy, so a no---input
// run there exercises main.ts's repo-local fallback without the real
// repo ever carrying a committed snapshot.
function tempRepoCopy() {
  const dir = mkdtempSync(join(tmpdir(), 'token-radar-repo-copy-'));
  for (const file of ['main.ts', 'package.json']) {
    copyFileSync(join(repoDir, file), join(dir, file));
  }
  for (const folder of ['lib', 'vendor', 'dashboard', 'screenshots']) {
    cpSync(join(repoDir, folder), join(dir, folder), { recursive: true });
  }
  mkdirSync(join(dir, 'input'), { recursive: true });
  copyFileSync(snapshot, join(dir, 'input', 'snapshot.json'));
  return dir;
}

test(
  'two runs are byte-identical; a no---input run resolves the repo snapshot',
  { timeout: 120_000, skip: snapshot === null ? SKIP_NO_SNAPSHOT : false },
  () => {
    const outA = mkdtempSync(join(tmpdir(), 'token-radar-det-a-'));
    const outB = mkdtempSync(join(tmpdir(), 'token-radar-det-b-'));
    const outC = mkdtempSync(join(tmpdir(), 'token-radar-det-c-'));
    const repoCopy = tempRepoCopy();
    try {
      run(outA, ['--input', snapshot]);
      run(outB, ['--input', snapshot]);
      for (const file of ['board.json', 'data.js', 'dossier.json']) {
        assert.equal(sha256(join(outA, file)), sha256(join(outB, file)), `${file} differs across runs`);
      }

      const board = JSON.parse(readFileSync(join(outA, 'board.json'), 'utf8'));
      assert.equal(board.rows.length, 226, 'the board holds the ranked pre-token protocols');
      const snap = JSON.parse(readFileSync(snapshot, 'utf8'));
      const slugs = new Set(board.rows.map((r) => r.slug));
      assert.equal(snap.watchlist.length, 40);
      for (const slug of snap.watchlist) assert.ok(slugs.has(slug), `watchlist slug ${slug} ranked`);

      // No --input at all, run from the temp repo copy: /input/snapshot.json
      // does not exist in the test environment, so this run only succeeds
      // if the repo-local fallback (resolved from main.ts's own URL) finds
      // the copy's input/snapshot.json.
      const stdout = run(outC, [], repoCopy);
      assert.match(stdout, /226 ranked/);
      assert.equal(sha256(join(outC, 'board.json')), sha256(join(outA, 'board.json')));
    } finally {
      rmSync(outA, { recursive: true, force: true });
      rmSync(outB, { recursive: true, force: true });
      rmSync(outC, { recursive: true, force: true });
      rmSync(repoCopy, { recursive: true, force: true });
    }
  },
);

test(
  'outputs are byte-identical under different time zones',
  { timeout: 120_000, skip: snapshot === null ? SKIP_NO_SNAPSHOT : false },
  () => {
    const outNY = mkdtempSync(join(tmpdir(), 'token-radar-tz-ny-'));
    const outTK = mkdtempSync(join(tmpdir(), 'token-radar-tz-tk-'));
    try {
      execFileSync(process.execPath, ['main.ts', '--input', snapshot], {
        cwd: repoDir,
        env: { ...process.env, MAKEFUN_OUTPUT_DIR: outNY, TZ: 'America/New_York' },
        encoding: 'utf8',
        timeout: 55_000,
      });
      execFileSync(process.execPath, ['main.ts', '--input', snapshot], {
        cwd: repoDir,
        env: { ...process.env, MAKEFUN_OUTPUT_DIR: outTK, TZ: 'Asia/Tokyo' },
        encoding: 'utf8',
        timeout: 55_000,
      });
      for (const file of ['board.json', 'data.js', 'dossier.json']) {
        assert.equal(sha256(join(outNY, file)), sha256(join(outTK, file)), `${file} differs across time zones`);
      }
    } finally {
      rmSync(outNY, { recursive: true, force: true });
      rmSync(outTK, { recursive: true, force: true });
    }
  },
);
