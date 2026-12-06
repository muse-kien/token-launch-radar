// Model v4 tests: the strict token rule, the fitted ridge/logistic model
// with dual held-out term gating, and the board invariants — on
// snapshot-shaped rows, on the edge cases a malformed or extreme record
// could produce, and (where the resolved snapshot is the sealed one) on
// the real 758-protocol field. Every score must stay finite: a NaN or
// Infinity would poison the sort, the clamp in buildBoard, and the gate
// check downstream. (Terminology: the term-retention splits are the
// entry's two out-of-sample gates.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ageDays, boardIssue, buildFoldContext, buildRadar, designRow, farmNumbers, farmPlan,
  fitHuber, fitLogistic, fitRidge, fnv1a, gateOdds, gateValuation, groupColumns, homeChain,
  isMcapAnomaly, isPlaceholder, mulberry32, parseSnapshot, peerComparables, predictLogistic,
  predictRidge, recordsNoToken, recordsToken, rocAuc, scoreProtocol, solveLinear, termContributions,
  tokenEvidence, BOOTSTRAP_REPLICATES, BOOTSTRAP_SEED,
} from '../lib/model.ts';
import { resolveSnapshot, SKIP_NO_SNAPSHOT } from './snapshot.mjs';

const AS_OF = '2026-11-14';

function protocol(overrides = {}) {
  return {
    slug: 'example-protocol',
    name: 'Example Protocol',
    category: 'Lending',
    chains: ['Ethereum'],
    tvl_usd: 120_000_000,
    change_7d: 3.2,
    mcap_usd: null,
    listed_at: '2024-06-01',
    gecko_id: null,
    symbol: null,
    ...overrides,
  };
}

function snapshotOf(protocols, watchlist = []) {
  return JSON.stringify({ as_of: AS_OF, source: 'test', floor_usd: 5_000_000, protocols, watchlist });
}

// --- the strict token rule --------------------------------------------------

test('the strict token rule: any one of gecko_id, symbol or mcap > 0 marks a token', () => {
  assert.equal(recordsNoToken(protocol()), true);
  assert.equal(recordsToken(protocol()), false);
  assert.equal(recordsNoToken(protocol({ gecko_id: 'example' })), false);
  assert.equal(recordsNoToken(protocol({ symbol: 'EXM' })), false);
  assert.equal(recordsNoToken(protocol({ mcap_usd: 1 })), false);
  assert.equal(recordsNoToken(protocol({ mcap_usd: 0 })), true, 'mcap of exactly 0 is not a token');
});

test('placeholders never count as a token', () => {
  for (const placeholder of ['-', 'N/A', 'null', '']) {
    assert.equal(isPlaceholder(placeholder), true, placeholder);
    assert.equal(recordsNoToken(protocol({ gecko_id: placeholder, symbol: placeholder })), true);
  }
  assert.equal(isPlaceholder(null), true);
  assert.equal(isPlaceholder('EXM'), false);
});

test('the mcap > 0 anomaly: identifiers null but mcap positive counts as tokenized', () => {
  const anomaly = protocol({ slug: 'anomaly-one', name: 'Anomaly One', mcap_usd: 45_000_000 });
  assert.equal(isMcapAnomaly(anomaly), true);
  assert.equal(recordsToken(anomaly), true);
  assert.equal(recordsNoToken(anomaly), false);
  assert.match(tokenEvidence(anomaly), /mcap_usd/);
  // A tokenized row with a real identifier is not an anomaly.
  assert.equal(isMcapAnomaly(protocol({ gecko_id: 'x', mcap_usd: 1 })), false);
  assert.equal(isMcapAnomaly(protocol()), false);
});

test('tokenEvidence names the condition that caught the protocol', () => {
  assert.match(tokenEvidence(protocol({ gecko_id: 'abc' })), /gecko_id abc/);
  assert.match(tokenEvidence(protocol({ symbol: 'EXM' })), /symbol EXM/);
  assert.equal(tokenEvidence(protocol()), 'no token recorded');
});

// --- parsing and small math ---------------------------------------------------

test('parseSnapshot rejects a non-finite tvl_usd (a JSON 1e999 literal)', () => {
  const text = snapshotOf([protocol()]).replace('"tvl_usd":120000000', '"tvl_usd":1e999');
  assert.throws(() => parseSnapshot(text), /non-finite tvl_usd/);
});

test('parseSnapshot defaults malformed chains/category instead of throwing later', () => {
  const raw = protocol();
  delete raw.chains;
  raw.category = 42;
  const snap = parseSnapshot(snapshotOf([raw]));
  assert.deepEqual(snap.protocols[0].chains, []);
  assert.equal(snap.protocols[0].category, null);
});

test('parseSnapshot refuses structurally malformed snapshots', () => {
  assert.throws(() => parseSnapshot('{"as_of":"2026-11-14"}'), /expected as_of/);
  assert.throws(() => parseSnapshot(snapshotOf([{ name: 'No Slug', tvl_usd: 1 }])), /missing its slug/);
});

test('ageDays counts whole days to as_of, nulls and bad dates stay null', () => {
  assert.equal(ageDays(AS_OF, null), null);
  assert.equal(ageDays(AS_OF, 'not-a-date'), null);
  assert.equal(ageDays(AS_OF, '2027-01-01'), 0);
  assert.equal(ageDays(AS_OF, '2026-11-13'), 1);
  assert.equal(ageDays(AS_OF, '2024-06-01'), 896);
});

test('mulberry32 is deterministic: the same seed replays the same stream', () => {
  const a = mulberry32(20261114);
  const b = mulberry32(20261114);
  const c = mulberry32(7);
  const seqA = [a(), a(), a(), a(), a()];
  const seqB = [b(), b(), b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  assert.notDeepEqual(seqA, [c(), c(), c(), c(), c()]);
  for (const v of seqA) assert.ok(v >= 0 && v < 1);
});

test('solveLinear solves a known 2x2 system', () => {
  const x = solveLinear([[2, 1], [1, 3]], [5, 10]);
  assert.ok(Math.abs(x[0] - 1) < 1e-9 && Math.abs(x[1] - 3) < 1e-9, `x = ${x}`);
});

test('fnv1a is deterministic and spreads distinct chains across folds', () => {
  assert.equal(fnv1a('Ethereum'), fnv1a('Ethereum'));
  const folds = new Set(['Ethereum', 'Solana', 'Arbitrum', 'Base', 'Polygon', 'Avalanche', 'Optimism', 'Sui'].map((c) => fnv1a(c) % 5));
  assert.ok(folds.size > 1, 'all chains must not land in one fold');
});

test('fitRidge recovers a near-perfect linear fit', () => {
  const X = [[1], [2], [3], [4], [5], [6], [7], [8]];
  const y = X.map(([v]) => 2 * v + 1);
  const fit = fitRidge(X, y, 0.01);
  for (let i = 0; i < X.length; i++) {
    assert.ok(Math.abs(predictRidge(fit, X[i]) - y[i]) < 0.05, `ridge miss at ${X[i]}`);
  }
});

test('fitLogistic separates two clean classes and stays inside (0, 1)', () => {
  const X = [[-3], [-2], [-1], [1], [2], [3]];
  const y = [0, 0, 0, 1, 1, 1];
  const fit = fitLogistic(X, y, 0.1);
  assert.ok(predictLogistic(fit, [[-3]]) < 0.2, 'low end must score low');
  assert.ok(predictLogistic(fit, [[3]]) > 0.8, 'high end must score high');
});

test('fitHuber matches ridge on clean data and resists a gross outlier', () => {
  const X = [[1], [2], [3], [4], [5], [6], [7], [8]];
  const yClean = X.map(([v]) => 2 * v + 1);
  const ridgeClean = fitRidge(X, yClean, 0.01);
  const huberClean = fitHuber(X, yClean, 0.01);
  assert.ok(Math.abs(predictRidge(huberClean, [8]) - 17) < 0.05, 'Huber recovers the clean line');
  assert.ok(Math.abs(predictRidge(huberClean, [8]) - predictRidge(ridgeClean, [8])) < 0.01, 'Huber and ridge agree with no outlier');
  // One gross outlier (+50 on the last point): the outlier is
  // down-weighted, never deleted, so Huber stays closer to the true line
  // than ridge at both ends.
  const yOut = [3, 5, 7, 9, 11, 13, 15, 67];
  const ridgeOut = fitRidge(X, yOut, 0.01);
  const huberOut = fitHuber(X, yOut, 0.01);
  assert.ok(
    Math.abs(predictRidge(huberOut, [8]) - 17) < Math.abs(predictRidge(ridgeOut, [8]) - 17),
    `Huber ${predictRidge(huberOut, [8])} must sit closer to 17 than ridge ${predictRidge(ridgeOut, [8])}`,
  );
  assert.ok(
    Math.abs(predictRidge(huberOut, [1]) - 3) < Math.abs(predictRidge(ridgeOut, [1]) - 3),
    `Huber ${predictRidge(huberOut, [1])} must sit closer to 3 than ridge ${predictRidge(ridgeOut, [1])}`,
  );
  // Deterministic: the same input replays the same fit.
  const again = fitHuber(X, yOut, 0.01);
  assert.deepEqual(huberOut.beta, again.beta);
  assert.equal(huberOut.intercept, again.intercept);
});

test('rocAuc: perfect separation is 1, ties are 0.5, a missing class is NaN', () => {
  assert.equal(rocAuc([0, 0, 1, 1], [0.1, 0.2, 0.8, 0.9]), 1);
  assert.equal(rocAuc([0, 0, 1, 1], [0.9, 0.8, 0.2, 0.1]), 0);
  assert.equal(rocAuc([0, 1], [0.5, 0.5]), 0.5);
  assert.equal(rocAuc([1, 0, 1, 0], [0.9, 0.8, 0.3, 0.2]), 0.75);
  assert.ok(Number.isNaN(rocAuc([0, 0, 0], [0.1, 0.2, 0.3])), 'no positive class');
  assert.ok(Number.isNaN(rocAuc([1, 1], [0.1, 0.2])), 'no negative class');
  // A tied block shares the average rank: two positives tied with two
  // negatives at the same score score 0.5, not 0 or 1.
  assert.equal(rocAuc([0, 1, 0, 1], [0.5, 0.5, 0.5, 0.5]), 0.5);
});

// --- fold context and feature hygiene -----------------------------------------

test('buildFoldContext imputes a missing age at the legacy floor (earliest recorded date), never from test rows', () => {
  const train = [
    protocol({ slug: 'a', listed_at: '2024-01-01', change_7d: 10 }),
    protocol({ slug: 'b', listed_at: '2024-06-01', change_7d: -5 }),
    protocol({ slug: 'c', listed_at: null, change_7d: null }),
  ];
  const ctx = buildFoldContext(train, AS_OF, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
  // ln(age) median of the two dated rows: ln(1048) and ln(896) -> ~6.88.
  assert.ok(ctx.ageMedian > 6.8 && ctx.ageMedian < 6.9, `ageMedian ${ctx.ageMedian}`);
  // The legacy floor is the earliest recorded date: 2024-01-01, 1048 days
  // before as_of — a null listed_at is imputed there, not at the median.
  assert.equal(ctx.ageFloorDays, 1048);
  assert.equal(ctx.ageFloorDate, '2024-01-01');
  const missing = protocol({ slug: 'd', listed_at: null, change_7d: null });
  const ageCols = groupColumns(missing, 'age', ctx);
  assert.equal(ageCols[0], Math.log(1048));
  assert.equal(ageCols[2], 1, 'missing-age flag must be set');
  const chgCols = groupColumns(missing, 'chg', ctx);
  assert.equal(chgCols[1], 1, 'missing-change flag must be set');
});

test('designRow lays groups out in FEATURE_GROUPS order regardless of set order', () => {
  const ctx = buildFoldContext([protocol()], AS_OF, () => 0, (p) => p.chains);
  const p = protocol();
  const forward = designRow(p, ['ln_tvl', 'chg'], ctx);
  const reversed = designRow(p, ['chg', 'ln_tvl'], ctx);
  assert.deepEqual(forward, reversed);
});

test('term contributions sum to the model prediction (intercept + terms = prediction)', () => {
  const train = Array.from({ length: 40 }, (_, i) =>
    protocol({
      slug: `t${i}`,
      tvl_usd: 5_000_000 * (i + 1),
      mcap_usd: i % 2 === 0 ? 10_000_000 * (i + 1) : null,
      gecko_id: i % 2 === 0 ? `t${i}` : null,
      symbol: i % 2 === 0 ? `T${i}` : null,
    }),
  );
  const valuation = gateValuation(train.filter((p) => p.mcap_usd !== null), AS_OF);
  const odds = gateOdds(train, AS_OF);
  const p = train[3];
  const vTerms = termContributions(p, valuation.groups, valuation.ctx, valuation.fit);
  const yHat = predictRidge(valuation.fit, designRow(p, valuation.groups, valuation.ctx));
  assert.ok(Math.abs(valuation.fit.intercept + vTerms.reduce((a, t) => a + t.contribution, 0) - yHat) < 1e-9);
  const oTerms = termContributions(p, odds.groups, odds.ctx, odds.fit);
  const z = odds.fit.intercept + oTerms.reduce((a, t) => a + t.contribution, 0);
  assert.ok(Math.abs(1 / (1 + Math.exp(-z)) - predictLogistic(odds.fit, designRow(p, odds.groups, odds.ctx))) < 1e-9);
});

// --- gating on a synthetic field with a known signal ---------------------------

test('gating keeps a real signal and drops pure noise (synthetic field)', () => {
  // Valuation: ln(mcap/TVL) is exactly linear in ln(TVL) plus tiny noise;
  // odds: has_token is exactly the Lending category. Every other term is noise.
  const rng = mulberry32(99);
  const field = [];
  for (let i = 0; i < 160; i++) {
    const tvl = 5_000_000 * Math.exp(rng() * 6);
    const isLending = i % 2 === 0;
    const hasToken = isLending;
    const mcap = hasToken ? tvl * Math.exp(1 - 0.5 * Math.log(tvl / 1e6) + (rng() - 0.5) * 0.05) : null;
    field.push(
      protocol({
        slug: `syn-${i}`,
        name: `Synthetic ${i}`,
        category: isLending ? 'Lending' : 'Dexs',
        chains: ['Ethereum'],
        tvl_usd: Math.round(tvl),
        change_7d: (rng() - 0.5) * 200,
        mcap_usd: mcap === null ? null : Math.round(mcap),
        listed_at: '2024-01-01',
        gecko_id: hasToken ? `syn-${i}` : null,
        symbol: hasToken ? `S${i}` : null,
      }),
    );
  }
  const valuation = gateValuation(field.filter((p) => p.mcap_usd !== null), AS_OF);
  assert.ok(valuation.groups.includes('ln_tvl'), 'ln(TVL) is the true valuation signal and must be kept');
  assert.ok(valuation.audit.test1Rmse < valuation.audit.baselineTest1Rmse, 'kept terms must beat the baseline');
  const odds = gateOdds(field, AS_OF);
  assert.ok(odds.groups.includes('cat_eb'), 'the category prior is the true odds signal and must be kept');
  assert.ok(odds.audit.test1LogLoss < odds.audit.baselineTest1LogLoss, 'kept odds terms must beat the baseline');
  // A term that fails either test is reported rejected, never silently kept.
  for (const term of [...valuation.audit.terms, ...odds.audit.terms]) {
    if (!term.kept) assert.match(term.reason, /rejected by the out-of-sample gates/);
    else assert.match(term.reason, /kept: improves/);
  }
});

// --- scoring, board shape and farm plans ---------------------------------------

test('scoreProtocol is deterministic and its P(launch) stays inside the clamps', () => {
  const field = [protocol({ slug: 'a' }), protocol({ slug: 'b', category: 'Dexs', tvl_usd: 50_000_000 })];
  const snap = parseSnapshot(snapshotOf(field));
  const radar = buildRadar(snap);
  assert.equal(radar.rows.length, 2);
  const first = radar.rows[0];
  assert.ok(first.p_launch >= 0.01 && first.p_launch <= 0.95);
  assert.ok(Number.isInteger(first.implied_value_usd) && first.implied_value_usd > 0);
  const again = buildRadar(snap);
  assert.deepEqual(JSON.parse(JSON.stringify(radar.rows)), JSON.parse(JSON.stringify(again.rows)));
});

test('a tokenized protocol is never ranked, even with mcap > 0 and null identifiers', () => {
  const field = [
    protocol({ slug: 'pre', name: 'Pre' }),
    protocol({ slug: 'anomaly', name: 'Anomaly', mcap_usd: 900_000_000 }),
    protocol({ slug: 'live', name: 'Live', gecko_id: 'live', symbol: 'LIVE', mcap_usd: 800_000_000 }),
  ];
  const radar = buildRadar(parseSnapshot(snapshotOf(field, ['pre'])));
  assert.equal(radar.rows.length, 1);
  assert.equal(radar.rows[0].slug, 'pre');
  assert.equal(radar.live.length, 1, 'the gecko/symbol row is the set-aside peer');
  // boardIssue refuses a 1-row board on size alone (it needs 100+ rows),
  // so check the size reason rather than a null here.
  assert.match(
    boardIssue(radar.rows, parseSnapshot(snapshotOf(field, ['pre']))) ?? '',
    /outside 100-4000/,
  );
});

test('farm plans are costed from the row, and low-efficiency rows say so', () => {
  const rich = protocol({ slug: 'giant', name: 'Giant', tvl_usd: 8_000_000_000, chains: ['Ethereum'] });
  const small = protocol({ slug: 'tiny', name: 'Tiny', tvl_usd: 6_000_000, chains: ['Base'] });
  const snap = parseSnapshot(snapshotOf([rich, small]));
  const radar = buildRadar(snap);
  for (const row of radar.rows) {
    assert.ok(row.farm_steps.length >= 3 && row.farm_steps.length <= 12, row.slug);
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      assert.ok(len >= 20 && len <= 600, `${row.slug} step of ${len} chars`);
    }
  }
  const giantRow = radar.rows.find((r) => r.slug === 'giant');
  assert.equal(giantRow.low_capital_efficiency, true, 'an $8B TVL farm on Ethereum L1 must be low-efficiency');
  assert.match(giantRow.farm_steps[0], /Low Capital Efficiency \/ Skip for Small Size/);
  const tinyRow = radar.rows.find((r) => r.slug === 'tiny');
  assert.equal(tinyRow.low_capital_efficiency, false, 'a $6M TVL farm on Base must clear the gas budget');
});

test('homeChain picks the cheapest chain in the protocol’s own list', () => {
  assert.equal(homeChain(protocol({ chains: ['Ethereum', 'Base'] })), 'Base');
  assert.equal(homeChain(protocol({ chains: ['Solana', 'Ethereum'] })), 'Solana');
  assert.equal(homeChain(protocol({ chains: [] })), 'Ethereum');
});

test('peerComparables returns same-category tokenized peers with real mcaps', () => {
  const pre = protocol({ slug: 'pre', category: 'Lending', tvl_usd: 100_000_000 });
  const peers = [
    protocol({ slug: 'peer-a', name: 'Peer A', category: 'Lending', tvl_usd: 90_000_000, gecko_id: 'a', symbol: 'A', mcap_usd: 50_000_000 }),
    protocol({ slug: 'peer-b', name: 'Peer B', category: 'Dexs', tvl_usd: 110_000_000, gecko_id: 'b', symbol: 'B', mcap_usd: 60_000_000 }),
    protocol({ slug: 'peer-c', name: 'Peer C', category: 'Lending', tvl_usd: 500_000_000, gecko_id: 'c', symbol: 'C', mcap_usd: 10_000_000 }),
  ];
  const out = peerComparables(pre, peers);
  assert.equal(out.length, 3);
  assert.equal(out[0].slug, 'peer-a', 'the same-category peer nearest in TVL comes first');
  assert.ok(out.every((p) => p.mcap_usd > 0 && p.mcap_tvl > 0));
});

test('farmNumbers break-even math: gas divided by the mid yield rate', () => {
  const snap = parseSnapshot(snapshotOf([protocol({ slug: 'x', chains: ['Base'] })]));
  const radar = buildRadar(snap);
  const row = radar.rows[0];
  const nums = farmNumbers(
    snap.protocols[0],
    {
      p: snap.protocols[0],
      pLaunch: row.p_launch,
      vHat: row.implied_mcap_usd,
      vLo: row.implied_mcap_lo_usd,
      vHi: row.implied_mcap_hi_usd,
      ev: row.implied_value_usd,
      valuationTerms: [],
      oddsTerms: [],
    },
  );
  assert.equal(nums.chain, 'Base');
  assert.equal(nums.annualGas, 27 * 0.25);
  assert.ok(nums.breakEven > 0);
  assert.equal(nums.lowEfficiency, nums.breakEven > 25_000);
});

// --- the resolved snapshot board ------------------------------------------------
// The sealed snapshot is not vendored in this repo (see snapshot.mjs), so it
// is loaded only when the resolver finds one; otherwise the vendored demo
// fixture stands in. Board-shape assertions below run against whichever
// snapshot resolved — the sealed one holds 342 recordsNoToken rows of
// which 226 are ranked (18 inherited-token children and 98 structural
// rows set aside) and a 40 watchlist — while the exact fitted-term
// assertions run only on the sealed snapshot (758 protocols), where
// the gates' outcome is pinned.

const SNAPSHOT_PATH = resolveSnapshot();
const REAL = SNAPSHOT_PATH === null ? null : parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
const BOARD = REAL === null ? null : buildRadar(REAL);
const NEEDS_SNAPSHOT = { skip: SNAPSHOT_PATH === null ? SKIP_NO_SNAPSHOT : false };
const IS_SEALED = REAL !== null && REAL.protocols.length === 758;
const NEEDS_SEALED = { skip: !IS_SEALED ? 'sealed snapshot (758 protocols) required — skipping fitted-term assertions' : false };

test('the board holds every ranked pre-token row and all 40 watchlist slugs', NEEDS_SNAPSHOT, () => {
  // 342 protocols record no token; 18 inherited-token children and 98
  // structural rows (86 category + 3 exchange-product + 7 derivative-name
  // + 2 listed-parent) are set aside into audited buckets, so the
  // ranked board holds 226 rows.
  assert.equal(BOARD.rows.length, 226);
  assert.equal(BOARD.inheritedToken.length, 18);
  assert.equal(BOARD.structuralNonLaunch.length, 98);
  assert.equal(BOARD.audit.integrity.inheritedExcluded, 18);
  assert.equal(BOARD.audit.integrity.structuralExcluded, 98);
  assert.equal(BOARD.rows.filter((r) => r.watchlist).length, 40);
  for (const slug of REAL.watchlist) {
    assert.ok(BOARD.rows.some((r) => r.slug === slug), `watchlist slug ${slug} on the board`);
  }
  assert.equal(boardIssue(BOARD.rows, REAL), null, 'the board must pass the gate self-check');
});

test('zero tokenized rows in the pre-token ranking, and no row is deleted', NEEDS_SNAPSHOT, () => {
  assert.equal(BOARD.audit.integrity.tokenizedInRank, 0);
  assert.equal(BOARD.audit.integrity.nonFiniteOutputs, 0);
  assert.equal(BOARD.audit.integrity.mcapAnomalies, 0);
  assert.equal(BOARD.audit.integrity.watchlistTokenized, 0);
  assert.equal(BOARD.audit.integrity.watchlistPreToken, 40);
  assert.equal(BOARD.rows.length, BOARD.counts.pre_token);
  assert.equal(BOARD.counts.protocols, REAL.protocols.length);
});

test('every real row satisfies the v4 invariants and the farm-plan gate', NEEDS_SNAPSHOT, () => {
  for (const row of BOARD.rows) {
    assert.ok(Number.isInteger(row.implied_value_usd) && row.implied_value_usd > 0, row.slug);
    assert.ok(row.p_launch >= 0.01 && row.p_launch <= 0.95, `${row.slug} P ${row.p_launch}`);
    assert.ok(row.implied_mcap_usd >= row.implied_value_usd, `${row.slug} implied mcap below EV`);
    assert.ok(row.implied_mcap_lo_usd > 0 && row.implied_mcap_hi_usd >= row.implied_mcap_lo_usd, row.slug);
    assert.ok(Number.isFinite(row.implied_mcap_usd) && Number.isFinite(row.est_airdrop_pool_usd), row.slug);
    assert.ok(row.farm_steps.length >= 3 && row.farm_steps.length <= 12, row.slug);
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      assert.ok(len >= 20 && len <= 600, `${row.slug} step of ${len} chars`);
    }
    assert.ok(row.peers.length >= 1 && row.peers.length <= 3, `${row.slug} peers`);
    assert.ok(row.why.length >= 5, `${row.slug} why lines`);
  }
  const values = new Set(BOARD.rows.map((r) => r.implied_value_usd));
  assert.equal(values.size, BOARD.rows.length, 'no two rows share an implied value');
});

test('the fitted terms on the sealed snapshot are exactly the gated sets', NEEDS_SEALED, () => {
  assert.deepEqual([...BOARD.audit.valuation.terms.filter((t) => t.kept).map((t) => t.group)].sort(), ['ln_tvl']);
  assert.deepEqual([...BOARD.audit.odds.terms.filter((t) => t.kept).map((t) => t.group)].sort(), ['age', 'cat_eb', 'chg']);
  assert.equal(BOARD.audit.odds.hazardUsed, true, 'the age term survives with a positive slope, so the hazard is used');
  assert.ok((BOARD.audit.odds.ageSlope ?? 0) > 0);
  assert.ok(BOARD.audit.valuation.test1Rmse < BOARD.audit.valuation.baselineTest1Rmse);
  assert.ok(BOARD.audit.valuation.test2Rmse < BOARD.audit.valuation.baselineTest2Rmse);
  assert.ok(BOARD.audit.odds.test1LogLoss < BOARD.audit.odds.baselineTest1LogLoss);
  assert.ok(BOARD.audit.odds.test2LogLoss < BOARD.audit.odds.baselineTest2LogLoss);
  // The cure plateau comes from the mature cohort (129 of 163 protocols
  // older than 3 years record a token), and the legacy-age floor is the
  // snapshot's earliest recorded listing date.
  assert.ok(BOARD.audit.odds.curePlateau > 0.5 && BOARD.audit.odds.curePlateau < 0.95);
  assert.equal(BOARD.audit.odds.curePlateauN, 163);
  assert.equal(BOARD.audit.odds.curePlateauTokenized, 129);
  assert.equal(BOARD.audit.integrity.ageFloorDate, '2021-10-20');
});

test('the hazard discounts old protocols below their raw propensity', NEEDS_SEALED, () => {
  const odds = gateOdds(REAL.protocols, REAL.as_of);
  const valuation = gateValuation(
    REAL.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0),
    REAL.as_of,
  );
  for (const slug of ['wbtc', 'bitfinex', 'usdd']) {
    const p = REAL.protocols.find((q) => q.slug === slug);
    const propensity = predictLogistic(odds.fit, designRow(p, odds.groups, odds.ctx));
    const scored = scoreProtocol(p, valuation, odds, REAL.as_of);
    assert.ok(scored.pLaunch < propensity, `${slug}: hazard ${scored.pLaunch} must sit below propensity ${propensity}`);
    assert.ok(scored.pLaunch >= 0.01 && scored.pLaunch <= 0.95);
  }
});

test('the board’s top watchlist row is a genuine launch candidate, not a giant', NEEDS_SEALED, () => {
  const watchRows = BOARD.rows.filter((r) => r.watchlist);
  assert.ok(watchRows[0].rank <= 50, `top watchlist row at #${watchRows[0].rank}`);
  assert.ok(watchRows.slice(0, 5).every((r) => r.tvl_usd < 5_000_000_000), 'top watchlist rows are not the multi-billion giants');
});

// --- v8: farm economics, calibration diagnostics and robustness ---------

test('every ranked row carries finite net $/hr and annual hours', NEEDS_SNAPSHOT, () => {
  for (const row of BOARD.rows) {
    assert.ok(Number.isFinite(row.net_usd_per_hr_10k), `${row.slug} net $/hr at $10k`);
    assert.ok(Number.isFinite(row.net_usd_per_hr_25k), `${row.slug} net $/hr at $25k`);
    assert.ok(Number.isFinite(row.annual_hours) && row.annual_hours > 0, `${row.slug} annual hours`);
    // Net $/hr at $25k is always above net $/hr at $10k: same gas, more yield.
    assert.ok(row.net_usd_per_hr_25k > row.net_usd_per_hr_10k, `${row.slug} net $/hr ordering`);
  }
  // USDD #1: +$0.34/hr at $10k, +$1.96/hr at $25k (30 min setup + 10 min/wk).
  const usdd = BOARD.rows[0];
  assert.equal(usdd.slug, 'usdd');
  assert.ok(Math.abs(usdd.net_usd_per_hr_10k - 0.34) < 0.01, `USDD net/hr $10k ${usdd.net_usd_per_hr_10k}`);
  assert.ok(Math.abs(usdd.net_usd_per_hr_25k - 1.96) < 0.01, `USDD net/hr $25k ${usdd.net_usd_per_hr_25k}`);
  assert.ok(Math.abs(usdd.annual_hours - 9.17) < 0.01, `USDD annual hours ${usdd.annual_hours}`);
});

test('the valuation audit carries calibration diagnostics', NEEDS_SEALED, () => {
  const v = BOARD.audit.valuation;
  assert.ok(Math.abs(v.intercept - -1.496) < 0.001, `valuation intercept ${v.intercept}`);
  assert.ok(Math.abs(v.coefficients[0].coefficient - -0.925) < 0.001, `ln(TVL) beta ${v.coefficients[0].coefficient}`);
  assert.ok(Math.abs(v.oofMedianResidual - 0.018) < 0.005, `OOF median residual ${v.oofMedianResidual}`);
  assert.ok(Math.abs(v.pi80Coverage - 0.797) < 0.01, `80% PI OOF coverage ${v.pi80Coverage}`);
  assert.ok(Math.abs(v.impliedR2 - 0.160) < 0.005, `implied R² ${v.impliedR2}`);
  assert.equal(v.categoryResiduals.length, 8, 'top 8 categories by peer count');
  assert.deepEqual(
    v.categoryResiduals.map((c) => c.category).sort(),
    ['Basis Trading', 'CEX', 'Canonical Bridge', 'Dexs', 'Lending', 'Liquid Staking', 'RWA', 'Yield'].sort(),
  );
  const lending = v.categoryResiduals.find((c) => c.category === 'Lending');
  assert.equal(lending.n, 15);
  assert.ok(Math.abs(lending.oofBias - -0.59) < 0.01, `Lending OOF bias ${lending.oofBias}`);
  assert.ok(Math.abs(lending.pi80Coverage - 0.667) < 0.01, `Lending PI coverage ${lending.pi80Coverage}`);
});

test('the odds audit exposes intercept, age betas and EB prior strength', NEEDS_SEALED, () => {
  const o = BOARD.audit.odds;
  assert.ok(Math.abs(o.intercept - 0.224) < 0.001, `odds intercept ${o.intercept}`);
  assert.ok(Math.abs(o.ageBetas.lnAge - 1.107) < 0.001, `ln(age) beta ${o.ageBetas.lnAge}`);
  assert.ok(Math.abs(o.ageBetas.lnAgeSq - 0.709) < 0.001, `ln(age)² beta ${o.ageBetas.lnAgeSq}`);
  assert.ok(Math.abs(o.ageBetas.missingAge - -0.133) < 0.001, `missing-age beta ${o.ageBetas.missingAge}`);
  assert.equal(o.ebPriorM, 10, 'EB prior strength m = 10');
  // The three age betas sum to the old combined +1.68.
  assert.ok(Math.abs(o.ageBetas.lnAge + o.ageBetas.lnAgeSq + o.ageBetas.missingAge - 1.683) < 0.001);
});

test('the robustness report pins the refit-on-642 sensitivity', NEEDS_SEALED, () => {
  const rb = BOARD.audit.robustness;
  const refit = rb.refit642;
  assert.equal(refit.nTrain, 642);
  assert.ok(Math.abs(refit.baseRate - 0.648) < 0.001, `refit base rate ${refit.baseRate}`);
  assert.deepEqual([...refit.keptGroups].sort(), ['age', 'cat_eb', 'ln_tvl']);
  assert.ok(Math.abs(refit.spearmanRho - 0.970) < 0.001, `refit Spearman ρ ${refit.spearmanRho}`);
  assert.equal(refit.top15Overlap, 10);
  assert.equal(refit.top50Overlap, 44);
  assert.equal(refit.largestMoves[0].name, 'Metric V1');
  assert.equal(refit.largestMoves[0].fromRank, 188);
  assert.equal(refit.largestMoves[0].toRank, 106);
  assert.equal(rb.perturbations.length, 13, 'refit + 12 perturbations');
  assert.equal(rb.duanFlipCount, 26, '26 of 30 Skip rows flip under Duan');
  assert.ok(Math.abs(rb.duanSkipThreshold - 305544) < 1, `Duan skip threshold ${rb.duanSkipThreshold}`);
  assert.equal(rb.hazardMonotonicity.rowsChecked, 342, 'monotonicity is checked over every scored row (226 ranked + 116 set aside)');
  assert.equal(rb.hazardMonotonicity.nonPositiveCount, 3, 'the 3 youngest rows have non-positive hazards');
  assert.ok(Math.abs(rb.hazardMonotonicity.minDeltaF - -0.763) < 0.01, `min ΔF ${rb.hazardMonotonicity.minDeltaF}`);
  // Every perturbation keeps the board recognisable: worst Spearman ρ ≥ 0.9.
  for (const p of rb.perturbations) {
    assert.ok(p.spearmanRho >= 0.9, `${p.perturbation}: ρ ${p.spearmanRho}`);
    assert.ok(p.top15Overlap >= 10, `${p.perturbation}: top-15 overlap ${p.top15Overlap}`);
  }
});

test('farm verdicts: 8 of the 196 Farm rows lose money at $10,000', NEEDS_SEALED, () => {
  const farm = BOARD.rows.filter((r) => !r.low_capital_efficiency);
  assert.equal(farm.length, 196);
  assert.equal(farm.filter((r) => r.net_usd_per_hr_10k < 0).length, 8, 'Farm rows net-negative at $10k');
  assert.ok(farm.every((r) => r.net_usd_per_hr_25k > 0), 'every Farm row is net-positive at $25k');
  const skipped = BOARD.rows.filter((r) => r.low_capital_efficiency);
  assert.equal(skipped.length, 30);
  assert.ok(skipped.every((r) => r.net_usd_per_hr_25k < 0), 'every Skip row still loses money at $25k');
});

test('v8.1 QC: the missing-age flag reaches the hazard — 6 undated rows carry corrected P(launch)', NEEDS_SEALED, () => {
  // Regression for the QC round-2 High: logisticFAtAge's stand-in row used to
  // carry a real listed_at, so the fitted missing-age flag read 0 on the
  // hazard path and these rows' P(launch) was overstated (e.g. DeFi Saver
  // 25.5% instead of 24.3%).
  const expected = {
    'defi-saver-asset-management': 0.2431,
    'lightning-network': 0.2443,
    'noble': 0.2105,
    'plasma-one': 0.2261,
    'set-protocol': 0.2601,
    'abstract': 0.2220,
  };
  for (const [slug, p] of Object.entries(expected)) {
    const proto = REAL.protocols.find((x) => x.slug === slug);
    assert.ok(proto, `${slug} in the snapshot`);
    assert.equal(proto.listed_at, null, `${slug} has no recorded listing date`);
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row, `${slug} ranked`);
    assert.ok(Math.abs(row.p_launch - p) < 0.001, `${slug} P(launch) ${row.p_launch} ≈ ${p}`);
  }
});

test('v8.1 QC: the cured-hazard perturbation actually varies P(launch)', NEEDS_SEALED, () => {
  // Regression for the QC round-2 Medium: scoreFieldBoard's scaled rows used
  // to carry the uncured pLaunch into farmNumbers, pinning the cured
  // perturbation's Farm count at the headline 196 whatever the cure did.
  const cured = BOARD.audit.robustness.perturbations.find((p) => p.perturbation.includes('Cured hazard'));
  assert.ok(cured, 'cured perturbation present');
  assert.equal(cured.farmCount, 195, 'cured Farm count moves off the headline 196');
  assert.ok(Math.abs(cured.spearmanRho - 0.958) < 0.001, `cured ρ ${cured.spearmanRho}`);
});

// --- v8.2: Huber comparison, peer-odds AUC, bootstrap rank ranges ---------

test('v8.2: the Huber comparison pins the robust size-curve fit', NEEDS_SEALED, () => {
  const h = BOARD.audit.valuation.huber;
  assert.ok(h, 'Huber comparison present');
  assert.equal(h.k, 1.345, 'Huber tuning constant k = 1.345');
  assert.ok(Math.abs(h.coefficient - -0.867) < 0.001, `Huber β ${h.coefficient}`);
  assert.ok(Math.abs(h.rawSlope - -0.445) < 0.001, `Huber raw slope ${h.rawSlope}`);
  assert.ok(Math.abs(h.rawIntercept - 6.376) < 0.001, `Huber raw intercept ${h.rawIntercept}`);
  // Huber ties Test 1 and improves Test 2; the intercept is the same yMean.
  assert.ok(Math.abs(h.test1Rmse - 2.091) < 0.001, `Huber Test 1 RMSE ${h.test1Rmse}`);
  assert.ok(Math.abs(h.test2Rmse - 2.030) < 0.001, `Huber Test 2 RMSE ${h.test2Rmse}`);
  assert.ok(Math.abs(h.test1Rmse - BOARD.audit.valuation.test1Rmse) < 0.001, 'Huber ties ridge on Test 1');
  assert.ok(h.test2Rmse < BOARD.audit.valuation.test2Rmse, 'Huber improves Test 2');
  assert.ok(Math.abs(h.intercept - BOARD.audit.valuation.intercept) < 1e-9, 'same intercept (same y)');
  assert.ok(Math.abs(h.oofMedianResidual - 0.04) < 0.005, `Huber OOF median residual ${h.oofMedianResidual}`);
  assert.ok(Math.abs(h.pi80Coverage - 0.797) < 0.01, `Huber 80% PI coverage ${h.pi80Coverage}`);
  // The Huber board is nearly the headline board.
  const hub = BOARD.audit.robustness.perturbations.find((p) => p.perturbation.includes('Huber robust regression'));
  assert.ok(hub, 'Huber perturbation present');
  assert.ok(Math.abs(hub.spearmanRho - 0.999) < 0.001, `Huber ρ ${hub.spearmanRho}`);
  assert.equal(hub.top15Overlap, 14);
  assert.equal(hub.top50Overlap, 49);
  assert.ok(Math.abs(hub.medianEvUsd - 1555006) < 1, `Huber median EV ${hub.medianEvUsd}`);
  assert.equal(hub.farmCount, 196);
});

test('v8.2: held-out ROC-AUCs for the peer odds', NEEDS_SEALED, () => {
  const o = BOARD.audit.odds;
  // The propensity discriminates tokenized from tokenless peers held out;
  // the hazard score is lower by construction (a forward conditional
  // probability: older tokenized rows score low on it).
  assert.ok(Math.abs(o.aucTest1 - 0.761) < 0.001, `propensity AUC Test 1 ${o.aucTest1}`);
  assert.ok(Math.abs(o.aucTest2 - 0.743) < 0.001, `propensity AUC Test 2 ${o.aucTest2}`);
  assert.ok(Math.abs(o.aucHazardTest1 - 0.607) < 0.001, `hazard-score AUC Test 1 ${o.aucHazardTest1}`);
  assert.ok(Math.abs(o.aucHazardTest2 - 0.581) < 0.001, `hazard-score AUC Test 2 ${o.aucHazardTest2}`);
  assert.ok(o.aucHazardTest1 < o.aucTest1, 'the hazard score discriminates has_token worse than the propensity, by construction');
  assert.ok(o.aucHazardTest2 < o.aucTest2);
  assert.equal(o.aucN1, 758, 'Test 1 AUC covers all rows');
  assert.equal(o.aucN2, 645, 'Test 2 AUC covers the dated rows only');
  for (const a of [o.aucTest1, o.aucTest2, o.aucHazardTest1, o.aucHazardTest2]) {
    assert.ok(a > 0.5 && a < 1, `AUC ${a} inside (0.5, 1)`);
  }
});

test('v8.2: bootstrap rank ranges bracket every headline rank', NEEDS_SNAPSHOT, () => {
  const boot = BOARD.audit.bootstrap;
  assert.ok(boot, 'bootstrap report present');
  assert.equal(boot.replicates, BOOTSTRAP_REPLICATES, '25 replicates scored');
  assert.equal(boot.seed, BOOTSTRAP_SEED, 'fixed bootstrap seed');
  for (const row of BOARD.rows) {
    assert.ok(Number.isInteger(row.rankLo) && Number.isInteger(row.rankHi) && Number.isInteger(row.rankMedian), `${row.slug} integer ranks`);
    assert.ok(row.rankLo >= 1 && row.rankHi <= BOARD.rows.length, `${row.slug} range inside 1..N`);
    assert.ok(row.rankLo <= row.rank && row.rank <= row.rankHi, `${row.slug} range brackets the headline rank`);
    assert.ok(row.rankMedian >= row.rankLo && row.rankMedian <= row.rankHi, `${row.slug} median inside its range`);
  }
  // The same snapshot rebuilt replays the same ranges.
  const again = buildRadar(REAL);
  assert.deepEqual(
    BOARD.rows.map((r) => [r.rankLo, r.rankHi, r.rankMedian]),
    again.rows.map((r) => [r.rankLo, r.rankHi, r.rankMedian]),
    'bootstrap ranges are deterministic across builds',
  );
  assert.deepEqual(BOARD.audit.bootstrap, again.audit.bootstrap, 'bootstrap summary is deterministic');
});

test('v8.2: the bootstrap summary and top-5 ranges on the sealed snapshot', NEEDS_SEALED, () => {
  const boot = BOARD.audit.bootstrap;
  assert.equal(boot.medianWidth, 56, 'median range width 56 ranks');
  assert.ok(Math.abs(boot.meanWidth - 62.46) < 0.01, `mean range width ${boot.meanWidth}`);
  assert.equal(boot.top15MaxWidth, 197, 'widest top-15 range spans 197 ranks');
  assert.equal(boot.top15WithinTop50, 14, '14 of the top 15 stay inside the top 50 in every replicate');
  const expected = {
    usdd: [1, 20, 1],
    veda: [1, 10, 2],
    'rocketswap-anubis-v2': [1, 13, 4],
    'liquid-collective': [1, 9, 3],
    'bittensor-dtao': [2, 199, 8],
  };
  for (const [slug, [lo, hi, median]] of Object.entries(expected)) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row, `${slug} ranked`);
    assert.deepEqual([row.rankLo, row.rankHi, row.rankMedian], [lo, hi, median], `${slug} range #${lo}–#${hi} (median #${median})`);
  }
});
