// Dashboard tests: app.js is a browser IIFE, so it is loaded into a vm
// context with a stubbed window/document — just enough DOM for the script
// to boot against. That exercises the real boot guards: the pure formatters
// (via the window.RADAR_TEST_HOOKS the script exposes), the missing-data
// error state, the empty-board state, the hash routes (detail view and the
// watchlist filter) and the audit panel, with no browser involved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const APP_JS = readFileSync(new URL('../dashboard/app.js', import.meta.url), 'utf8');

function makeElement() {
  return {
    innerHTML: '',
    textContent: '',
    hidden: false,
    value: '',
    checked: false,
    addEventListener() {},
    classList: { add() {}, remove() {} },
    querySelectorAll() { return []; },
  };
}

function boot(radar, { loadFailed = false, hash = '' } = {}) {
  const elements = new Map();
  const documentStub = {
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
  };
  const windowStub = { addEventListener() {}, scrollTo() {} };
  if (radar !== undefined) windowStub.RADAR = radar;
  if (loadFailed) windowStub.RADAR_LOAD_FAILED = true;
  const context = vm.createContext({
    window: windowStub,
    document: documentStub,
    location: { hash },
    console,
  });
  vm.runInContext(APP_JS, context, { filename: 'dashboard/app.js' });
  return { window: windowStub, elements };
}

function counts(overrides = {}) {
  return { protocols: 758, pre_token: 238, watchlist: 40, live: 416, ...overrides };
}

function row(overrides = {}) {
  return {
    slug: 'example',
    name: 'Example',
    rank: 1,
    implied_value_usd: 123_456_789,
    category: 'Lending',
    tvl_usd: 120_000_000,
    change_7d: 3.2,
    chains: ['Ethereum'],
    listed_at: '2024-06-01',
    watchlist: true,
    p_launch: 0.5,
    implied_mcap_usd: 246_913_578,
    implied_mcap_lo_usd: 100_000_000,
    implied_mcap_hi_usd: 500_000_000,
    est_airdrop_pool_usd: 7_407_407,
    farmer_yield_bps: 617,
    break_even_capital_usd: 1500,
    net_usd_per_hr_10k: 1.5,
    net_usd_per_hr_25k: 4.42,
    annual_hours: 4.67,
    rankLo: 1,
    rankHi: 3,
    rankMedian: 2,
    low_capital_efficiency: false,
    valuationTerms: [{ group: 'ln_tvl', label: 'ln(TVL)', contribution: -0.5, kept: true }],
    oddsTerms: [{ group: 'age', label: 'ln(age)', contribution: 0.3, kept: true }],
    peers: [{ slug: 'peer', name: 'Peer', mcap_usd: 50_000_000, mcap_tvl: 0.4 }],
    why: ['because'],
    farm_steps: ['step one, long enough to count as a real step here'],
    ...overrides,
  };
}

function audit(overrides = {}) {
  return {
    valuation: {
      nTrain: 128,
      intercept: -1.5,
      smearing: 1,
      duanSmearing: 12.22,
      pi80Lo: -2.71,
      pi80Hi: 2.18,
      oofMedianResidual: 0.018,
      pi80Coverage: 0.797,
      impliedR2: 0.16,
      categoryResiduals: [
        { category: 'Lending', n: 15, medianObservedMcapTvl: 0.132, medianPredictedMcapTvl: 0.37, oofBias: -0.59, pi80Coverage: 0.67 },
      ],
      huber: {
        k: 1.345,
        intercept: -1.496,
        coefficient: -0.867,
        rawIntercept: 6.376,
        rawSlope: -0.445,
        test1Rmse: 2.091,
        test2Rmse: 2.03,
        oofMedianResidual: 0.045,
        pi80Coverage: 0.797,
      },
      test1Rmse: 2.09,
      test2Rmse: 2.15,
      baselineTest1Rmse: 2.28,
      baselineTest2Rmse: 2.25,
      coefficients: [{ group: 'ln_tvl', coefficient: -0.925 }],
      terms: [
        { group: 'ln_tvl', label: 'ln(TVL)', kept: true, test1: 2.09, test2: 2.15, test1Baseline: 2.28, test2Baseline: 2.25, reason: 'kept: improves out-of-sample RMSE on both held-out tests' },
        { group: 'chg', label: '7-day TVL momentum (signed-log, winsorized)', kept: false, test1: 2.12, test2: 2.16, test1Baseline: 2.09, test2Baseline: 2.15, reason: 'rejected by held-out test: adding it did not improve RMSE on both tests' },
      ],
    },
    odds: {
      nTrain: 758,
      baseRate: 0.55,
      test1LogLoss: 0.59,
      test1Brier: 0.2,
      test2LogLoss: 0.63,
      test2Brier: 0.21,
      baselineTest1LogLoss: 0.69,
      baselineTest1Brier: 0.25,
      baselineTest2LogLoss: 0.75,
      baselineTest2Brier: 0.28,
      ece: 0.055,
      hazardUsed: true,
      ageSlope: 1.06,
      intercept: 0.224,
      ageBetas: { lnAge: 1.107, lnAgeSq: 0.709, missingAge: -0.133 },
      ebPriorM: 10,
      curePlateau: 0.79,
      curePlateauN: 163,
      curePlateauTokenized: 129,
      cureCalibration: {
        buckets: [
          { ageLoDays: 0, ageHiDays: 365, n: 160, observedRate: 0.325, meanUncured: 0.132, meanCure: 0.105 },
          { ageLoDays: 365, ageHiDays: 730, n: 183, observedRate: 0.383, meanUncured: 0.38, meanCure: 0.301 },
          { ageLoDays: 730, ageHiDays: 1095, n: 139, observedRate: 0.547, meanUncured: 0.534, meanCure: 0.423 },
          { ageLoDays: 1095, ageHiDays: null, n: 163, observedRate: 0.791, meanUncured: 0.689, meanCure: 0.545 },
        ],
        maeCure: 0.167,
        maeUncured: 0.077,
      },
      coefficients: [],
      terms: [
        { group: 'age', label: 'ln(age)', kept: true, test1: 0.59, test2: 0.63, test1Baseline: 0.64, test2Baseline: 0.7, reason: 'kept: improves out-of-sample log-loss and Brier score on both held-out tests' },
      ],
      aucTest1: 0.761,
      aucTest2: 0.743,
      aucHazardTest1: 0.607,
      aucHazardTest2: 0.581,
      aucN1: 758,
      aucN2: 645,
    },
    integrity: {
      snapshotProtocols: 758,
      snapshotWatchlist: 40,
      preToken: 238,
      tokenized: 416,
      watchlistPreToken: 40,
      watchlistTokenized: 0,
      mcapAnomalies: 0,
      tokenizedInRank: 0,
      nonFiniteOutputs: 0,
      deterministicFolds: true,
      snapshotSha256: 'abc123',
      structuralExcluded: 86,
      inheritedExcluded: 18,
      curePlateau: 0.79,
      ageFloorDate: '2021-10-20',
    },
    robustness: {
      refit642: {
        nTrain: 642,
        baseRate: 0.648,
        keptGroups: ['age', 'cat_eb', 'ln_tvl'],
        test1LogLoss: 0.499,
        test2LogLoss: 0.607,
        headlineTest1LogLoss: 0.59,
        headlineTest2LogLoss: 0.647,
        spearmanRho: 0.97,
        top15Overlap: 10,
        top50Overlap: 44,
        largestMoves: [{ name: 'Metric V1', fromRank: 188, toRank: 106 }],
      },
      perturbations: [
        { perturbation: 'Target 2 refit on 642 eligible rows', spearmanRho: 0.97, top15Overlap: 10, top50Overlap: 44, medianEvUsd: 1764539, farmCount: 198 },
      ],
      hazardMonotonicity: { minDeltaF: -0.763, nonPositiveCount: 3, rowsChecked: 226 },
      duanFlipCount: 26,
      duanSkipThreshold: 305544,
    },
    bootstrap: {
      replicates: 25,
      seed: 20261206,
      medianWidth: 56,
      meanWidth: 62.46,
      top15MaxWidth: 197,
      top15WithinTop50: 14,
    },
    ...overrides,
  };
}

test('compact formats magnitudes and keeps the sign on negatives', () => {
  const { compact } = boot(undefined).window.RADAR_TEST_HOOKS;
  assert.equal(compact(569_796_856), '$569.8M');
  assert.equal(compact(2_500_000_000), '$2.50B');
  assert.equal(compact(12_300), '$12K');
  assert.equal(compact(999), '$999');
  assert.equal(compact(0), '$0');
  assert.equal(compact(-2_500_000_000), '-$2.50B');
  assert.equal(compact(-1_500_000), '-$1.5M');
  assert.equal(compact(-999), '-$999');
});

test('compact returns an em dash for missing and non-finite input', () => {
  const { compact } = boot(undefined).window.RADAR_TEST_HOOKS;
  for (const bad of [null, undefined, NaN, Infinity, -Infinity, '1200000', {}]) {
    assert.equal(compact(bad), '—', `compact(${String(bad)})`);
  }
});

test('full formats with separators and never throws on bad input', () => {
  const { full } = boot(undefined).window.RADAR_TEST_HOOKS;
  assert.equal(full(569_796_856), '$569,796,856');
  assert.equal(full(-1_500), '-$1,500');
  assert.equal(full(null), '—');
  assert.equal(full(undefined), '—');
  assert.equal(full(NaN), '—');
  assert.equal(full(Infinity), '—');
});

test('pct renders signed percentages and n/a for anything unusable', () => {
  const { pct } = boot(undefined).window.RADAR_TEST_HOOKS;
  assert.match(pct(3.25), /\+3\.3%/);
  assert.match(pct(-2), /-2\.0%/);
  for (const bad of [null, undefined, NaN, Infinity, -Infinity]) {
    assert.match(pct(bad), /n\/a/, `pct(${String(bad)})`);
    assert.ok(!pct(bad).includes('NaN'), 'NaN must never reach the page');
  }
});

test('esc escapes every HTML-significant character', () => {
  const { esc } = boot(undefined).window.RADAR_TEST_HOOKS;
  assert.equal(esc('<a href="x">&\'</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
  assert.equal(esc('plain text'), 'plain text');
  assert.equal(esc(42), '42');
});

test('missing window.RADAR renders the friendly error state instead of throwing', () => {
  const { elements } = boot(undefined);
  assert.match(elements.get('stats').innerHTML, /Data unavailable/);
  assert.match(elements.get('stats').innerHTML, /node main\.ts/);
  assert.equal(elements.get('board-empty').hidden, false);
  assert.match(elements.get('board-empty').textContent, /could not be loaded/);
});

test('a failed data.js load (RADAR_LOAD_FAILED) lands on the same error state', () => {
  const { elements } = boot(undefined, { loadFailed: true });
  assert.match(elements.get('stats').innerHTML, /Data unavailable/);
});

test('a malformed RADAR (rows not an array) is treated as missing data', () => {
  const { elements } = boot({ rows: 'nope', counts: counts(), live: [] });
  assert.match(elements.get('stats').innerHTML, /Data unavailable/);
});

test('an absent live list does not crash the set-aside render', () => {
  const radar = { counts: counts(), rows: [row()], audit: audit() };
  const { elements } = boot(radar);
  assert.equal(elements.get('live-body').innerHTML, '');
  assert.match(elements.get('board-body').innerHTML, /Example/);
});

test('rows = [] renders a clean no-data state: no crash, no NaN, no undefined', () => {
  const { elements } = boot({ counts: counts({ pre_token: 0 }), rows: [], live: [], audit: audit() });
  assert.match(elements.get('stats').innerHTML, /No data available/);
  assert.equal(elements.get('board-body').innerHTML, '');
  assert.equal(elements.get('board-empty').hidden, false);
  assert.match(elements.get('board-empty').textContent, /No data available/);
  assert.equal(elements.get('row-count').textContent, '0 of 0 protocols');
  for (const el of elements.values()) {
    assert.ok(!String(el.innerHTML).includes('NaN'), 'no NaN in any rendered block');
    assert.ok(!String(el.innerHTML).includes('undefined'), 'no undefined in any rendered block');
  }
});

test('a normal board renders rows, stats, the set-aside list and the audit panel', () => {
  const radar = {
    counts: counts(),
    rows: [row(), row({ slug: 'second', name: 'Second <Protocol>', rank: 2, watchlist: false, low_capital_efficiency: true })],
    live: [{ slug: 'live', name: 'Live One', symbol: 'LIVE', category: 'Dexs', tvl_usd: 5e8, mcap_usd: 9e8 }],
    tokenizedWatchlist: [],
    audit: audit(),
  };
  const { elements } = boot(radar);
  const body = elements.get('board-body').innerHTML;
  assert.match(body, /Example/);
  assert.match(body, /Second &lt;Protocol&gt;/, 'protocol names are escaped in the board');
  assert.ok(!body.includes('<Protocol>'), 'no raw markup from data reaches the page');
  assert.match(body, /Skip for small size/, 'low-efficiency rows carry their flag');
  assert.match(body, /\+\$1\.50 \/ \+\$4\.42/, 'the board carries the Net $/hr ($10k / $25k) column');
  assert.match(body, /#1–#3/, 'the board carries the bootstrap rank-range column');
  assert.match(elements.get('stats').innerHTML, /top Peer-Median Implied EV: Example/);
  assert.match(elements.get('live-body').innerHTML, /Live One/);
  assert.match(elements.get('tokenized-note').textContent, /0 of the 40 watchlist protocols record a token/);
  const auditHtml = elements.get('audit').innerHTML;
  assert.match(auditHtml, /Kept/, 'the audit panel names kept terms');
  assert.match(auditHtml, /Rejected/, 'the audit panel names rejected terms');
  assert.match(auditHtml, /0 tokenized rows inside the pre-token rank/);
  assert.match(auditHtml, /Calibration &amp; residual diagnostics — Target 1/, 'the audit panel carries the Target 1 calibration block');
  assert.match(auditHtml, /Implied out-of-sample R² 16\.0%/, 'the audit panel states the implied R²');
  assert.match(auditHtml, /Out-of-fold median residual \+0\.02 log points/);
  assert.match(auditHtml, /Empirical 80% PI coverage out-of-fold 79\.7%/);
  assert.match(auditHtml, /Lending/, 'the per-category residual table renders');
  assert.match(auditHtml, /Huber comparison — Target 1/, 'the audit panel carries the Huber comparison');
  assert.match(auditHtml, /β -0\.867 vs ridge -0\.925/, 'the audit panel states the Huber and ridge betas');
  assert.match(auditHtml, /held-out RMSE 2\.091 \/ 2\.030 vs ridge 2\.090 \/ 2\.150/, 'the audit panel states the Huber held-out RMSEs');
  assert.match(auditHtml, /Peer-odds discrimination — held-out ROC-AUC/, 'the audit panel carries the AUC block');
  assert.match(auditHtml, /0\.761 on Test 1 \(n = 758\)/, 'the audit panel states the Test 1 propensity AUC');
  assert.match(auditHtml, /0\.743 on Test 2 \(n = 645/, 'the audit panel states the Test 2 propensity AUC');
  assert.match(auditHtml, /0\.607 \/ 0\.581/, 'the audit panel states the hazard-score AUCs');
  assert.match(auditHtml, /Age betas \(standardized\): ln\(age\) \+1\.107, ln\(age\)² \+0\.709, missing-age flag -0\.133/, 'the audit panel states the three age betas separately');
  assert.match(auditHtml, /Empirical-Bayes prior strength m = 10/);
  assert.match(auditHtml, /0–1y/, 'the Target 2 calibration table renders its age buckets');
  assert.match(auditHtml, /Mean absolute error: cured 0\.167 vs uncured 0\.077/);
  assert.match(auditHtml, /Robustness — how much does the board move/, 'the audit panel carries the robustness section');
  assert.match(auditHtml, /Spearman ρ vs the headline board 0\.970/);
  assert.match(auditHtml, /Metric V1 #188 → #106/, 'the largest refit moves render');
  assert.match(auditHtml, /Bootstrap rank ranges \(25 seeded resamples/, 'the audit panel carries the bootstrap summary');
  assert.match(auditHtml, /median span 56 ranks/, 'the audit panel states the median bootstrap span');
  assert.match(auditHtml, /14 of the top 15 stay inside the top 50/, 'the audit panel states the top-15 bootstrap stability');
  assert.match(auditHtml, /26 of the 30 Skip rows would flip to Farm/);
  assert.equal(elements.get('row-count').textContent, '2 of 2 protocols');
});

test('the detail hash route renders the protocol’s decomposition and farm plan', () => {
  const radar = {
    counts: counts(),
    rows: [row()],
    live: [],
    tokenizedWatchlist: [],
    audit: audit(),
  };
  const { elements } = boot(radar, { hash: '#/detail/example' });
  const detail = elements.get('detail').innerHTML;
  assert.match(detail, /Example/);
  assert.match(detail, /P\(launch\) 50\.0%/);
  assert.match(detail, /peer-implied market cap/);
  assert.match(detail, /Nearest tokenized peers/);
  assert.match(detail, /step one, long enough/);
  assert.match(detail, /ln\(TVL\)/);
  assert.match(detail, /Clears gas below \$25k/, 'the detail view states the farm verdict');
  assert.match(detail, /\+\$1\.50/, 'the detail view states net $/hr at $10k');
  assert.match(detail, /\+\$4\.42/, 'the detail view states net $/hr at $25k');
  assert.match(detail, /4\.67 h/, 'the detail view states annual operator hours');
  assert.match(detail, /#1–#3/, 'the detail view states the bootstrap rank range');
  assert.equal(elements.get('detail').hidden, false);
});

test('the set-aside buckets render inherited and structural rows', () => {
  const radar = {
    counts: counts(),
    rows: [row()],
    live: [],
    tokenizedWatchlist: [],
    inheritedToken: [
      { slug: 'child-one', name: 'Child One', category: 'Liquid Staking', tvl_usd: 100_000_000, brandToken: 'parent', parentSlugs: ['parent'], reason: 'shares the distinctive brand token "parent" with tokenized parent' },
    ],
    structuralNonLaunch: [
      { slug: 'custody-one', name: 'Custody One', category: 'CEX', tvl_usd: 200_000_000, reason: 'category CEX is a custodial/peg structural category' },
    ],
    audit: audit(),
  };
  const { elements } = boot(radar);
  assert.match(elements.get('excluded-note').textContent, /1 rows inherit an existing token/);
  assert.match(elements.get('excluded-body').innerHTML, /Child One/);
  assert.match(elements.get('excluded-body').innerHTML, /Custody One/);
  assert.match(elements.get('excluded-body').innerHTML, /Inherited token/);
  assert.match(elements.get('excluded-body').innerHTML, /Structural set-aside/);
  const auditHtml = elements.get('audit').innerHTML;
  assert.match(auditHtml, /86 non-watchlist rows set aside by a structural test/);
  assert.match(auditHtml, /18 non-watchlist rows inherit an existing token/);
  assert.match(auditHtml, /Cure plateau c = 0\.790/);
  assert.match(auditHtml, /2021-10-20/);
});

test('the watchlist filter hash route checks the watchlist box and filters', () => {
  const radar = {
    counts: counts(),
    rows: [row(), row({ slug: 'second', name: 'Second', rank: 2, watchlist: false })],
    live: [],
    tokenizedWatchlist: [],
    audit: audit(),
  };
  const { elements } = boot(radar, { hash: '#/filter/watchlist' });
  assert.equal(elements.get('watch-only').checked, true);
  assert.match(elements.get('board-body').innerHTML, /Example/);
  assert.ok(!elements.get('board-body').innerHTML.includes('Second'), 'non-watchlist rows are filtered out');
  assert.equal(elements.get('row-count').textContent, '1 of 2 protocols');
});

test('the integrity strip prints the full accounting when the parts sum to the snapshot total', () => {
  const radar = {
    counts: counts({ protocols: 10, pre_token: 3, live: 6 }),
    rows: [row(), row({ slug: 'second', name: 'Second', rank: 2 }), row({ slug: 'third', name: 'Third', rank: 3 })],
    live: [],
    tokenizedWatchlist: [],
    inheritedToken: [
      { slug: 'child-one', name: 'Child One', category: 'Liquid Staking', tvl_usd: 100_000_000, brandToken: 'parent', parentSlugs: ['parent'], reason: 'shares the distinctive brand token "parent" with tokenized parent' },
    ],
    structuralNonLaunch: [],
    audit: audit(),
  };
  const { elements } = boot(radar);
  const strip = elements.get('integrity').innerHTML;
  assert.match(strip, /10 protocols in the snapshot = 6 already tokenized/);
  assert.match(strip, /3 ranked on this board \+ 1 set aside \(1 inherited-token, 0 structural\)/);
  assert.match(strip, /10 of 10 accounted for; nothing is silently dropped/);
});

test('the integrity strip reports a mismatch instead of a false sum when the parts disagree', () => {
  const radar = {
    counts: counts({ protocols: 999, pre_token: 1, live: 416 }),
    rows: [row()],
    live: [],
    tokenizedWatchlist: [],
    audit: audit(),
  };
  const { elements } = boot(radar);
  assert.match(elements.get('integrity').innerHTML, /ACCOUNTING MISMATCH/);
});

test('disclosed-limitation rows carry a badge on the board and a note in the detail view', () => {
  const radar = {
    counts: counts(),
    rows: [row({ slug: 'usdd', name: 'USDD' }), row({ slug: 'plain', name: 'Plain', rank: 2, watchlist: false })],
    live: [],
    tokenizedWatchlist: [],
    audit: audit(),
  };
  const { elements } = boot(radar);
  const body = elements.get('board-body').innerHTML;
  assert.equal((body.match(/Disclosed limitation/g) || []).length, 1, 'exactly the disclosed row is badged');
  const usdd = boot(radar, { hash: '#/detail/usdd' });
  assert.match(usdd.elements.get('detail').innerHTML, /Known limitation, disclosed: its parent ecosystem TRON already has TRX/);
  assert.match(usdd.elements.get('detail').innerHTML, /Farm\* \(mechanical; disclosed limitation\)/, 'the disclosed-limitation row carries the mechanical Farm* verdict');
  const plain = boot(radar, { hash: '#/detail/plain' });
  assert.ok(!plain.elements.get('detail').innerHTML.includes('Known limitation, disclosed'), 'an undisclosed row carries no note');
});
