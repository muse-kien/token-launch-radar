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
  'Worth farming at small size',
  'honest centre',
  'recordsNoToken',
  '758/758 accounted for',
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
  assert.equal(inTop50, 26, '26 watchlist rows in the top 50');
  assert.ok(readme.includes('26 of the 40 watchlist protocols sit in the top 50'), 'README states the 26/40 top-50 count');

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

test('README title is under the 180-character limit and names the v8.2 claims', () => {
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const m = readme.match(/Submission title: \*\*(.+?)\*\*/);
  assert.ok(m, 'README carries the submission title');
  assert.ok(m[1].length <= 180, `submission title is ${m[1].length} characters, at most 180`);
  assert.ok(m[1].includes('Huber size-curve'), 'title names the Huber size-curve');
  assert.ok(m[1].includes('peer-odds AUC'), 'title names the peer-odds AUC');
  assert.ok(m[1].includes('bootstrap rank ranges'), 'title names the bootstrap rank ranges');
  assert.ok(m[1].includes('40/40 watchlist ranked (2 via disclosed exemption)'), 'title names the watchlist coverage');
  assert.ok(m[1].includes('regression covariates gated on two OOS tests'), 'title names the gating claim');
  assert.ok(!m[1].includes('758/758'), 'the v8.2 title drops the 758/758 accounting');
  assert.ok(readme.startsWith('# Mindful Lens — Token Launch Radar (DefiLlama snapshot, 14 Nov 2026)'), 'README H1 is the v7 H1');
});

test('README v8.2 figures: Huber comparison, peer-odds AUC and bootstrap rank ranges match the build', NEEDS_SEALED, () => {
  const { radar } = buildOnce();
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const rows = radar.rows;
  const h = radar.audit.valuation.huber;
  const o = radar.audit.odds;
  const boot = radar.audit.bootstrap;
  const minus = (n) => n.toFixed(3).replace('-', '−');

  // Huber comparison table: beta, raw equation, both gates.
  assert.ok(readme.includes(minus(h.coefficient)), `README states the Huber β ${minus(h.coefficient)}`);
  assert.ok(readme.includes(h.rawIntercept.toFixed(3)), `README states the Huber raw intercept ${h.rawIntercept.toFixed(3)}`);
  assert.ok(readme.includes(`${Math.abs(h.rawSlope).toFixed(3)}·ln(TVL)`), `README states the Huber raw slope ${h.rawSlope.toFixed(3)}`);
  assert.ok(readme.includes(h.test1Rmse.toFixed(3)), `README states the Huber Test 1 RMSE ${h.test1Rmse.toFixed(3)}`);
  assert.ok(readme.includes(h.test2Rmse.toFixed(3)), `README states the Huber Test 2 RMSE ${h.test2Rmse.toFixed(3)}`);
  assert.ok(readme.includes('USDD $60.5M'), 'README states the Huber-implied USDD value');
  assert.ok(readme.includes('Veda $75.2M'), 'README states the Huber-implied Veda value');

  // AUC table: propensity and hazard-score AUCs on both gates.
  assert.ok(readme.includes(o.aucTest1.toFixed(3)), `README states the Test 1 propensity AUC ${o.aucTest1.toFixed(3)}`);
  assert.ok(readme.includes(o.aucTest2.toFixed(3)), `README states the Test 2 propensity AUC ${o.aucTest2.toFixed(3)}`);
  assert.ok(readme.includes(o.aucHazardTest1.toFixed(3)), `README states the Test 1 hazard-score AUC ${o.aucHazardTest1.toFixed(3)}`);
  assert.ok(readme.includes(o.aucHazardTest2.toFixed(3)), `README states the Test 2 hazard-score AUC ${o.aucHazardTest2.toFixed(3)}`);

  // Bootstrap: every top-15 row's rank range is in the README board table,
  // and the summary numbers match the build.
  for (const r of rows.slice(0, 15)) {
    assert.ok(readme.includes(`#${r.rankLo}–#${r.rankHi}`), `README states ${r.slug} rank range #${r.rankLo}–#${r.rankHi}`);
  }
  assert.ok(readme.includes(`median span ${boot.medianWidth} ranks`), `README states the median bootstrap span ${boot.medianWidth}`);
  assert.ok(readme.includes(`${boot.top15WithinTop50} of the top 15 stay inside the top 50`), 'README states the top-15 bootstrap stability');

  // The Huber perturbation row is in the README perturbation table (the v8
  // robustness test iterates every perturbation and checks its figures).
  const hub = radar.audit.robustness.perturbations.find((p) => p.perturbation.includes('Huber'));
  assert.ok(hub, 'Huber perturbation present');
  assert.ok(readme.includes(hub.spearmanRho.toFixed(3)), `README states the Huber ρ ${hub.spearmanRho.toFixed(3)}`);
  assert.ok(readme.includes(`${hub.top15Overlap}/15`), 'README states the Huber top-15 overlap');
  assert.ok(readme.includes(`${hub.top50Overlap}/50`), 'README states the Huber top-50 overlap');
});

test('README v8 figures: Net $/hr, farm counts, reproducibility, calibration and robustness match the build', NEEDS_SEALED, () => {
  const { radar } = buildOnce();
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  const rows = radar.rows;
  const money2 = (n) => `$${(n / 1e6).toFixed(2)}M`;
  const biasFmt = (n) => (n < 0 ? `−${Math.abs(n).toFixed(2)}` : `+${n.toFixed(2)}`);

  // Every top-15 row's Net $/hr ($10k / $25k) is in the README board table.
  for (const r of rows.slice(0, 15)) {
    assert.ok(readme.includes(netFmt(r.net_usd_per_hr_10k)), `README states ${r.slug} net/hr at $10k ${netFmt(r.net_usd_per_hr_10k)}`);
    assert.ok(readme.includes(netFmt(r.net_usd_per_hr_25k)), `README states ${r.slug} net/hr at $25k ${netFmt(r.net_usd_per_hr_25k)}`);
  }

  // Farm economics: 8 of the 196 Farm rows lose money at $10,000.
  const farm = rows.filter((r) => !r.low_capital_efficiency);
  const loseAt10k = farm.filter((r) => r.net_usd_per_hr_10k < 0).length;
  assert.equal(loseAt10k, 8, '8 Farm rows lose money at $10,000');
  assert.ok(readme.includes('8 of the 196 rows that clear gas below $25k still lose money at $10,000'), 'README states the 8-of-196 count');
  assert.ok(readme.includes('Farm* (mechanical; disclosed limitation)'), 'README badges the two disclosed-limitation rows Farm*');
  assert.ok(readme.includes('Clears gas below $25k'), 'README uses the v8 farm verdict label');

  // Duan flip count from the robustness report.
  const rb = radar.audit.robustness;
  assert.equal(rb.duanFlipCount, 26, '26 of 30 Skip rows flip under Duan');
  assert.ok(readme.includes('26 of 30'), 'README states the Duan flip count');
  assert.ok(readme.includes('26 of the 30 Skip rows'), 'README states the Duan flip count in the robustness section');

  // Target 1 reproducibility: beta −0.925 and intercept −1.496 at 3 decimals, in both places.
  const minus = (n) => n.toFixed(3).replace('-', '−');
  const valBeta = radar.audit.valuation.coefficients[0].coefficient;
  const valIntercept = radar.audit.valuation.intercept;
  assert.ok(Math.abs(valBeta - -0.925) < 0.001 && Math.abs(valIntercept - -1.496) < 0.001);
  assert.ok((readme.split(minus(valBeta)).length - 1) >= 2, `README states the valuation beta ${minus(valBeta)} in at least two places`);
  assert.ok((readme.split(minus(valIntercept)).length - 1) >= 2, `README states the valuation intercept ${minus(valIntercept)} in at least two places`);

  // Target 2 reproducibility: intercept + 3 separate age betas + EB m.
  const o = radar.audit.odds;
  assert.ok(readme.includes(`+${o.intercept.toFixed(3)}`), 'README states the odds intercept +0.224');
  assert.ok(readme.includes(`+${o.ageBetas.lnAge.toFixed(3)}`), 'README states the ln(age) beta +1.107');
  assert.ok(readme.includes(`+${o.ageBetas.lnAgeSq.toFixed(3)}`), 'README states the ln(age)² beta +0.709');
  assert.ok(readme.includes(minus(o.ageBetas.missingAge)), 'README states the missing-age beta −0.133');
  assert.equal(o.ebPriorM, 10);
  assert.ok(readme.includes('m = 10'), 'README states the EB prior strength m = 10');

  // Target 2 calibration table: all 4 age buckets, observed / uncured / cured.
  const span = (b) => (b.ageHiDays === null ? `${b.ageLoDays / 365}y+` : `${b.ageLoDays / 365}–${b.ageHiDays / 365}y`);
  for (const b of o.cureCalibration.buckets) {
    const row = `| ${span(b)} | ${b.n} | ${pct1(b.observedRate)} | ${pct1(b.meanUncured)} | ${pct1(b.meanCure)} |`;
    assert.ok(readme.includes(row), `README carries the calibration row ${row}`);
  }
  assert.ok(readme.includes(`cured ${o.cureCalibration.maeCure.toFixed(3)} vs uncured ${o.cureCalibration.maeUncured.toFixed(3)}`), 'README states the cure MAE comparison');

  // Target 1 calibration: implied R², OOF median residual, PI coverage, per-category table.
  const v = radar.audit.valuation;
  assert.ok(readme.includes(`${(v.impliedR2 * 100).toFixed(1)}%`), `README states the implied R² ${(v.impliedR2 * 100).toFixed(1)}%`);
  assert.ok(readme.includes(`${(v.pi80Coverage * 100).toFixed(1)}%`), `README states the 80% PI OOF coverage ${(v.pi80Coverage * 100).toFixed(1)}%`);
  assert.ok(readme.includes(`+${v.oofMedianResidual.toFixed(2)}`), `README states the OOF median residual +${v.oofMedianResidual.toFixed(2)}`);
  for (const c of v.categoryResiduals) {
    const row = `| ${c.category} | ${c.n} | ${c.medianObservedMcapTvl.toFixed(3)} | ${c.medianPredictedMcapTvl.toFixed(3)} | ${biasFmt(c.oofBias)} | ${(c.pi80Coverage * 100).toFixed(0)}% |`;
    assert.ok(readme.includes(row), `README carries the category residual row ${row}`);
  }

  // Robustness: refit-642 headline numbers and every perturbation row.
  const refit = rb.refit642;
  assert.ok(readme.includes(refit.spearmanRho.toFixed(3)), `README states the refit Spearman ρ ${refit.spearmanRho.toFixed(3)}`);
  assert.ok(readme.includes(`${refit.top15Overlap}/15`), 'README states the refit top-15 overlap 10/15');
  assert.ok(readme.includes(`${refit.top50Overlap}/50`), 'README states the refit top-50 overlap 44/50');
  for (const mv of refit.largestMoves) {
    assert.ok(readme.includes(`${mv.name} #${mv.fromRank} → #${mv.toRank}`), `README states the largest move ${mv.name}`);
  }
  for (const p of rb.perturbations) {
    assert.ok(readme.includes(p.spearmanRho.toFixed(3)), `README states ρ ${p.spearmanRho.toFixed(3)} for ${p.perturbation}`);
    assert.ok(readme.includes(`${p.top15Overlap}/15`), `README states top-15 overlap for ${p.perturbation}`);
    assert.ok(readme.includes(`${p.top50Overlap}/50`), `README states top-50 overlap for ${p.perturbation}`);
    assert.ok(readme.includes(money2(p.medianEvUsd)), `README states median EV ${money2(p.medianEvUsd)} for ${p.perturbation}`);
  }
});

test('README carries the v8 summary, Top 5 and why, and the visuals', () => {
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  for (const phrase of [
    'disclosed blind spot',
    'two out-of-sample gates',
    'New in v8',
    'Valuation is noisy',
    'All 758 protocols are accounted for',
  ]) {
    assert.ok(readme.includes(phrase), `README summary carries: ${phrase}`);
  }
  assert.ok(readme.includes('### Top 5 and why'), 'README carries the Top 5 and why block');
  for (const peer of ['Reservoir Protocol', 'Grove Finance', 'THORChain DEX', 'mETH Protocol', 'Falcon Finance']) {
    assert.ok(readme.includes(peer), `README Top 5 names peer ${peer}`);
  }
  assert.ok(readme.includes('plots/fitted-power-law.svg'), 'README embeds the fitted power-law plot');
  assert.ok(readme.includes('plots/hazard-by-age.svg'), 'README embeds the hazard-by-age plot');
  assert.ok(readme.includes('screenshots/1-board.png'), 'README embeds the board screenshot');
});

test('README contains none of the stale strings the v7 rewrite removed', () => {
  const readme = readFileSync(join(repoDir, 'README.md'), 'utf8');
  for (const s of STALE_STRINGS) {
    assert.ok(!readme.includes(s), `README must not contain stale string: ${s}`);
  }
});
