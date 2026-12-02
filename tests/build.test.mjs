// Build test: run the entry program the way the grader does — into a fresh
// temp output directory, fed the snapshot resolved by snapshot.mjs (the
// sealed snapshot when one is resolvable, else the vendored demo fixture)
// — and check the hand-in is complete and self-contained: the dashboard and
// its data file are written, and nothing from the development tree (tests/,
// .github/, input/) leaks into the output. Skips only when no snapshot at
// all is available.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveSnapshot, SKIP_NO_SNAPSHOT } from './snapshot.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const snapshot = resolveSnapshot();

test(
  'node main.ts builds a complete, clean hand-in into a temp dir',
  { timeout: 60_000, skip: snapshot === null ? SKIP_NO_SNAPSHOT : false },
  () => {
    const out = mkdtempSync(join(tmpdir(), 'token-radar-build-'));
    try {
      const stdout = execFileSync(process.execPath, ['main.ts', '--input', snapshot], {
        cwd: repoDir,
        env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
        encoding: 'utf8',
        timeout: 55_000,
      });
      assert.match(stdout, /238 ranked/);
      assert.match(stdout, /model v4/);

      // The hand-in itself.
      assert.ok(existsSync(join(out, 'board.json')), 'board.json written');
      assert.ok(existsSync(join(out, 'data.js')), 'data.js written beside the dashboard folder');
      assert.ok(existsSync(join(out, 'dashboard', 'index.html')), 'dashboard/index.html copied');
      assert.ok(existsSync(join(out, 'dashboard', 'app.js')), 'dashboard/app.js copied');
      assert.ok(existsSync(join(out, 'dashboard', 'app.css')), 'dashboard/app.css copied');
      assert.ok(existsSync(join(out, 'dashboard', 'set-aside.md')), 'dashboard/set-aside.md written (every set-aside row, ranked by P(launch))');
      assert.ok(existsSync(join(out, 'dossier.json')), 'dossier.json written');

      // The board honours the gate's shape.
      const board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
      assert.equal(board.rows.length, 238);
      assert.equal(board.rows[0].rank, 1);
      assert.ok(board.rows.every((r) => Number.isInteger(r.implied_value_usd) && r.implied_value_usd > 0));
      assert.ok(board.rows.every((r) => r.farm_steps.length >= 3 && r.farm_steps.length <= 12));

      // data.js actually carries the radar the page boots from, v4 fields included.
      const data = readFileSync(join(out, 'data.js'), 'utf8');
      assert.ok(data.startsWith('window.RADAR='), 'data.js assigns window.RADAR');
      assert.match(data, /"pre_token":238/);
      assert.match(data, /"implied_mcap_usd"/, 'v4 rows carry the peer-implied market cap');
      assert.match(data, /"tokenizedWatchlist"/, 'v4 carries the tokenized-watchlist section');
      assert.match(data, /"inheritedToken"/, 'v4 fix-up carries the inherited-token bucket');
      assert.match(data, /"structuralNonLaunch"/, 'v4 fix-up carries the structural bucket');
      assert.match(data, /"valuation"/, 'v4 carries the model audit');

      // The set-aside file holds every set-aside row, ranked by P(launch).
      const setAside = readFileSync(join(out, 'dashboard', 'set-aside.md'), 'utf8');
      assert.equal((setAside.match(/^\| \d+ \|/gm) ?? []).length, 104, '18 inherited + 86 structural rows in set-aside.md');
      assert.match(setAside, /wbtc/);

      // The dashboard source stays inside the dossier's 64 KiB text budget.
      const sourceBytes =
        readFileSync(join(out, 'dashboard', 'index.html')).length +
        readFileSync(join(out, 'dashboard', 'app.js')).length +
        readFileSync(join(out, 'dashboard', 'app.css')).length +
        readFileSync(join(out, 'dashboard', 'set-aside.md')).length;
      assert.ok(sourceBytes <= 65_536, `dashboard source ${sourceBytes} bytes exceeds the 64 KiB dossier budget`);

      // No network addresses in the dashboard's attributes, CSS or JS imports.
      for (const file of ['index.html', 'app.js', 'app.css']) {
        const text = readFileSync(join(out, 'dashboard', file), 'utf8');
        assert.ok(!text.includes('http://') && !text.includes('https://'), `${file} names a network address`);
      }

      // Nothing from the development tree is copied into the output.
      const topLevel = readdirSync(out).sort();
      assert.deepEqual(topLevel, ['board.json', 'dashboard', 'data.js', 'dossier.json', 'screenshots']);
      for (const leaked of ['tests', '.github', 'input', 'lib', 'vendor']) {
        assert.ok(!existsSync(join(out, leaked)), `${leaked}/ must not appear in the output`);
      }
      assert.deepEqual(readdirSync(join(out, 'dashboard')).sort(), ['app.css', 'app.js', 'index.html', 'set-aside.md']);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  },
);
