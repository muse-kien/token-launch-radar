// README-figures tests (v7, 2026-12-03): every number the README states
// about the fitted board must come from a fresh build of the sealed
// snapshot, and the stale strings the v7 rewrite removed must stay gone.
// Skips unless the sealed 758-protocol snapshot resolves (the demo fixture
// has different figures, so fixture runs cannot pin them).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parseSnapshot } from '../lib/model.ts';
import { resolveSnapshot, SKIP_NO_SNAPSHOT } from './snapshot.mjs';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const SNAPSHOT_PATH = resolveSnapshot();
const REAL = SNAPSHOT_PATH === null ? null : parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
const IS_SEALED = REAL !== null && REAL.protocols.length === 758;
const NEEDS_SEALED = { skip: !IS_SEALED ? 'sealed snapshot (758 protocols) required — skipping README-figure assertions' : false };

const pct1 = (x) => `${(x * 100).toFixed(1)}%`;
const money = (n) => {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n)}`;
};
// README formats net $/hr with a U+2212 minus and an explicit + sign.
const netFmt = (n) => (n < 0 ? `−$${Math.abs(n).toFixed(2)}` : `+$${n.toFixed(2)}`);

function buildOnce() {
  const out = mkdtempSync(join(tmpdir(), 'token-radar-readme-fig-'));
  try {
    execFileSync(process.execPath, ['main.ts', '--input', SNAPSHOT_PATH], {
      cwd: repoDir,
      env: { ...process.env, MAKEFUN_OUTPUT_DIR: out },
      encoding: 'utf8',
      timeout: 55_000,
    });
    const dataJs = readFileSync(join(out, 'data.js'), 'utf8');
    const radar = JSON.parse(dataJs.replace(/^window\.RADAR=/, '').replace(/;?\s*$/, ''));
    const setAside = readFileSync(join(out, 'dashboard', 'set-aside.md'), 'utf8');
    return { radar, setAside };
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

const STALE_STRINGS = [
  '25.3%',
  '39.9%',
  '238 ranked',
  '104 set aside',
  'Figure Markets Prime (#7',
  'genuine pre-token DeFi: USDD #1',
  'No protocol name or slug influences any score',
  'zero external data',
  '6-year-old WBTC',
  'All 226 implied values are distinct',
  'removing Bridge would put WBTC back at #1',
  'driven by re-reading the brief and the public leaderboard',
  '18732/24260',
  'obvious non-launchers',
  '27/40 watchlist protocols below #50',
  'USDD tops the board only because it is a house-watchlist row',
];

test('README headline figures match a fresh build of the sealed snapshot', NEEDS_SEALED, () => {
  const { radar, setAside } = buildOnce();
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const rows = radar.rows;
  const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]));

  // Headline P(launch) values, uncured and cured, at 1-decimal precision.
  for (const slug of ['usdd', 'curvance']) {
    assert.ok(readme.includes(pct1(bySlug[slug].p_launch)), `README states ${slug} P(launch) ${pct1(bySlug[slug].p_launch)}`);
    assert.ok(readme.includes(pct1(bySlug[slug].p_launch_cured)), `README states ${slug} cured ${pct1(bySlug[slug].p_launch_cured)}`);
  }
  // WBTC is set aside, not on the board: its fitted P values come from the
  // build's set-aside file, and the README must carry the same figures.
  const wbtc = setAside.match(/\| \d+ \| wbtc \| [^|]+ \| [^|]+ \| ([\d.]+)% \| ([\d.]+)% \|/);
  assert.ok(wbtc, 'set-aside file carries a WBTC row with headline and cured P');
  assert.ok(readme.includes(`${wbtc[1]}%`), `README states WBTC headline ${wbtc[1]}%`);
  assert.ok(readme.includes(`${wbtc[2]}%`), `README states WBTC cured ${wbtc[2]}%`);
});

test('README top-15, accounting, watchlist and farm counts match the build', NEEDS_SEALED, () => {
  const { radar } = buildOnce();
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const rows = radar.rows;
  assert.equal(rows.length, 226, 'board holds 226 ranked rows');

  // Every top-15 slug is named in the README board table.
  for (const r of rows.slice(0, 15)) {
    assert.ok(readme.includes(r.slug) || readme.includes(r.name), `README names top-15 row ${r.slug}`);
    assert.ok(readme.includes(pct1(r.p_launch)), `README states ${r.slug} P(launch) ${pct1(r.p_launch)}`);
    assert.ok(readme.includes(money(r.implied_value_usd)), `README states ${r.slug} EV ${money(r.implied_value_usd)}`);
  }

  // Accounting: 758 = 416 + 226 + 116.
  assert.ok(readme.includes('758 = 416 + 226 + 116'), 'README states the 758 = 416 + 226 + 116 accounting');
  assert.ok(readme.includes('288'), 'README states the 288 tokenized rows without a market cap');

  // Watchlist coverage in the top 50, computed from the build.
  const watchlist = new Set(REAL.watchlist);
  const inTop50 = rows.slice(0, 50).filter((r) => watchlist.has(r.slug)).length;
  assert.equal(inTop50, 27, '27 watchlist rows in the top 50');
  assert.ok(readme.includes('27 of the 40 watchlist protocols sit in the top 50'), 'README states the 27/40 top-50 count');

  // Farm verdict split sums to 226.
  const skipped = rows.filter((r) => r.low_capital_efficiency).length;
  assert.equal(skipped, 30, '30 Low Capital Efficiency rows');
  assert.equal(rows.length - skipped, 196, '196 farmable rows');
  assert.ok(readme.includes('| 196 |'), 'README states the 196 farmable count');
  assert.ok(readme.includes('| 30 |'), 'README states the 30 skip count');

  // Median and smallest EV.
  const evs = rows.map((r) => r.implied_value_usd).sort((a, b) => a - b);
  assert.ok(readme.includes(money(evs[113])), `README states the median EV ${money(evs[113])}`);
  assert.ok(readme.includes(`$${evs[0].toLocaleString('en-US')}`), `README states the smallest EV $${evs[0]}`);
});

test('README worked farm examples recompute from the build', NEEDS_SEALED, () => {
  const { radar } = buildOnce();
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const rows = radar.rows;
  const bySlug = Object.fromEntries(rows.map((r) => [r.slug, r]));
  const gasPerTx = (chain) => (chain === 'Ethereum' ? 12 : chain === 'Bitcoin' ? 2 : chain === 'Solana' ? 0.02 : 0.25);

  for (const slug of ['veda', 'curvance', 'liquid-collective']) {
    const r = bySlug[slug];
    const m = r.farm_steps[0].match(/Setup takes about (\d+) minutes, then (\d+) minutes a week/);
    assert.ok(m, `${slug} farm plan states setup/weekly minutes`);
    const hours = Number(m[1]) / 60 + (52 * Number(m[2])) / 60;
    const chain = r.farm_steps[0].match(/Farm it on (\w+)/)[1];
    const gasYr = 27 * gasPerTx(chain);
    const yieldMid = (r.p_launch * 0.075 * r.implied_mcap_usd) / r.tvl_usd;
    const netAt = (cap) => (cap * yieldMid - gasYr) / hours;
    assert.ok(readme.includes(netFmt(netAt(10000))), `README states ${slug} net/hr at $10k ${netFmt(netAt(10000))}`);
    assert.ok(readme.includes(netFmt(netAt(25000))), `README states ${slug} net/hr at $25k ${netFmt(netAt(25000))}`);
    assert.ok(readme.includes(`$${r.break_even_capital_usd.toLocaleString('en-US')}`), `README states ${slug} break-even $${r.break_even_capital_usd}`);
  }
});

test('README title is under the 200-character entry-name limit', () => {
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const m = readme.match(/Submission title: \*\*(.+?)\*\*/);
  assert.ok(m, 'README carries the submission title');
  assert.ok(m[1].length < 200, `submission title is ${m[1].length} characters, under 200`);
  assert.ok(readme.startsWith('# Mindful Lens — Token Launch Radar (DefiLlama snapshot, 14 Nov 2026)'), 'README H1 is the v7 H1');
});

test('README contains none of the stale strings the v7 rewrite removed', () => {
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  for (const s of STALE_STRINGS) {
    assert.ok(!readme.includes(s), `README must not contain stale string: ${s}`);
  }
});
