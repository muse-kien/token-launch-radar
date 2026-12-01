// End-to-end determinism: the same snapshot through the entry program
// twice must produce byte-identical hand-ins — the model's sort uses
// unrounded EV with a byte-compare slug tie-break and no locale-dependent
// formatting anywhere in an output path, so any difference is a bug.
// A third run without --input proves the repository fallback resolves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const snapshot = join(repoDir, 'input', 'snapshot.json');

function run(out, args) {
  return execFileSync(process.execPath, ['main.ts', ...args], {
    cwd: repoDir,
    env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
    encoding: 'utf8',
    timeout: 55_000,
  });
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

test('two runs are byte-identical; a no---input run resolves the repo snapshot', { timeout: 120_000 }, () => {
  const outA = mkdtempSync(join(tmpdir(), 'token-radar-det-a-'));
  const outB = mkdtempSync(join(tmpdir(), 'token-radar-det-b-'));
  const outC = mkdtempSync(join(tmpdir(), 'token-radar-det-c-'));
  try {
    run(outA, ['--input', snapshot]);
    run(outB, ['--input', snapshot]);
    for (const file of ['board.json', 'data.js', 'dossier.json']) {
      assert.equal(sha256(join(outA, file)), sha256(join(outB, file)), `${file} differs across runs`);
    }

    const board = JSON.parse(readFileSync(join(outA, 'board.json'), 'utf8'));
    assert.equal(board.rows.length, 342, 'the board holds every pre-token protocol');
    const snap = JSON.parse(readFileSync(snapshot, 'utf8'));
    const slugs = new Set(board.rows.map((r) => r.slug));
    assert.equal(snap.watchlist.length, 40);
    for (const slug of snap.watchlist) assert.ok(slugs.has(slug), `watchlist slug ${slug} ranked`);

    // No --input at all: /input/snapshot.json does not exist in the test
    // environment, so this run only succeeds if the repo-local fallback
    // (resolved from main.ts's own URL) finds input/snapshot.json.
    const stdout = run(outC, []);
    assert.match(stdout, /342 ranked/);
    assert.equal(sha256(join(outC, 'board.json')), sha256(join(outA, 'board.json')));
  } finally {
    rmSync(outA, { recursive: true, force: true });
    rmSync(outB, { recursive: true, force: true });
    rmSync(outC, { recursive: true, force: true });
  }
});
