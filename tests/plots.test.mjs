// Plot tests (v8): tools/plots.mjs regenerates the two README SVGs from the
// sealed snapshot, byte-identical across runs and identical to the checked-in
// plots/ files, with the fitted numbers the README states. Skips unless the
// sealed 758-protocol snapshot resolves (the demo fixture has different
// figures, so fixture runs cannot pin them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseSnapshot } from '../lib/model.ts';
import { resolveSnapshot, SKIP_NO_SNAPSHOT } from './snapshot.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const SNAPSHOT_PATH = resolveSnapshot();
const REAL = SNAPSHOT_PATH === null ? null : parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
const IS_SEALED = REAL !== null && REAL.protocols.length === 758;
const NEEDS_SEALED = { skip: !IS_SEALED ? 'sealed snapshot (758 protocols) required — skipping plot assertions' : false };

function renderPlots(out) {
  execFileSync(process.execPath, ['tools/plots.mjs', '--input', SNAPSHOT_PATH, '--out', out], {
    cwd: repoDir,
    encoding: 'utf8',
    timeout: 55_000,
  });
  return {
    powerLaw: readFileSync(join(out, 'fitted-power-law.svg'), 'utf8'),
    hazard: readFileSync(join(out, 'hazard-by-age.svg'), 'utf8'),
  };
}

test('plots regenerate byte-identically and match the checked-in files', NEEDS_SEALED, () => {
  const outA = mkdtempSync(join(tmpdir(), 'token-radar-plots-a-'));
  const outB = mkdtempSync(join(tmpdir(), 'token-radar-plots-b-'));
  try {
    const a = renderPlots(outA);
    const b = renderPlots(outB);
    assert.equal(a.powerLaw, b.powerLaw, 'fitted-power-law.svg is deterministic across runs');
    assert.equal(a.hazard, b.hazard, 'hazard-by-age.svg is deterministic across runs');
    assert.equal(a.powerLaw, readFileSync(join(repoDir, 'plots', 'fitted-power-law.svg'), 'utf8'), 'checked-in fitted-power-law.svg matches a fresh render');
    assert.equal(a.hazard, readFileSync(join(repoDir, 'plots', 'hazard-by-age.svg'), 'utf8'), 'checked-in hazard-by-age.svg matches a fresh render');
  } finally {
    rmSync(outA, { recursive: true, force: true });
    rmSync(outB, { recursive: true, force: true });
  }
});

test('plots carry the fitted numbers the README states', NEEDS_SEALED, () => {
  const powerLaw = readFileSync(join(repoDir, 'plots', 'fitted-power-law.svg'), 'utf8');
  const hazard = readFileSync(join(repoDir, 'plots', 'hazard-by-age.svg'), 'utf8');
  // Power law: 128 peers, the fitted line at −1.496 / −0.925, implied R² 16.0%.
  assert.match(powerLaw, /128 tokenized peers/);
  assert.match(powerLaw, /ln\(mcap\/TVL\) = −1\.496 − 0\.925·z\(ln TVL\)/);
  assert.match(powerLaw, /implied R² 16\.0%/);
  assert.equal((powerLaw.match(/<circle/g) ?? []).length, 128, 'one point per valuation peer');
  // Hazard: the median-ranked row's curve plus the four observed bucket points.
  assert.match(hazard, /Tessera V/);
  for (const bucket of ['32.5%', '38.3%', '54.7%', '79.1%']) {
    assert.ok(hazard.includes(bucket), `hazard plot carries the observed bucket rate ${bucket}`);
  }
  assert.equal((hazard.match(/<circle/g) ?? []).length, 4, 'one point per observed age bucket');
  // No timestamps or randomness in either plot.
  assert.ok(!powerLaw.includes('2026') && !hazard.includes('2026'), 'plots carry no dates');
});

test('the plots directory is part of the repo, not generated at submit time', () => {
  assert.ok(existsSync(join(repoDir, 'plots', 'fitted-power-law.svg')), 'plots/fitted-power-law.svg is checked in');
  assert.ok(existsSync(join(repoDir, 'plots', 'hazard-by-age.svg')), 'plots/hazard-by-age.svg is checked in');
  assert.ok(existsSync(join(repoDir, 'tools', 'plots.mjs')), 'tools/plots.mjs is checked in');
});
