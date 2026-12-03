// Fix-up tests for the v4 QA round (2026-12-02): legacy-age imputation,
// snapshot-internal brand inheritance, the structural custody/peg bucket,
// the cure/plateau hazard, the boardIssue watchlist contradiction, and
// the null/zero/empty-field guards. Every test here runs on synthetic
// snapshots (invented brands such as Zorblax, never the sealed snapshot's
// real names) except the sealed-snapshot checks, which are pinned to the
// 758-protocol snapshot and skip otherwise.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ageDays, boardIssue, buildFoldContext, buildRadar, conditionalHazard,
  curePlateauEstimate, earliestListedAgeDays, earliestListedDate,
  gateOdds, gateValuation, groupColumns, homeChain, inheritedTokenRows,
  isStructuralNonLauncher, parseSnapshot, predictLogistic, designRow,
  recordsNoToken, recordsToken, scoreProtocol, signedLogChange,
  structuralBucketRows, structuralRule, STRUCTURAL_CATEGORIES,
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

/** A field with enough tokenized peers to fit both models on. */
function fittableField(extra = []) {
  const field = [];
  for (let i = 0; i < 12; i++) {
    field.push(
      protocol({
        slug: `peer-${i}`,
        name: `Peer ${i}`,
        category: i % 2 === 0 ? 'Lending' : 'Dexs',
        tvl_usd: 20_000_000 * (i + 1),
        mcap_usd: 10_000_000 * (i + 1),
        gecko_id: `peer-${i}`,
        symbol: `P${i}`,
        listed_at: i % 2 === 0 ? '2022-01-01' : '2025-01-01',
      }),
    );
  }
  for (let i = 0; i < 18; i++) {
    field.push(
      protocol({
        slug: `pre-${i}`,
        name: `Pre ${i}`,
        category: ['Lending', 'Dexs', 'RWA', 'Yield'][i % 4],
        tvl_usd: 8_000_000 * (i + 1),
        listed_at: '2025-06-01',
      }),
    );
  }
  field.push(...extra);
  return field;
}

// --- A1: null listed_at is a legacy protocol, not a young startup ----------

test('null listed_at imputes to the earliest recorded listing date (legacy floor)', () => {
  const train = [
    protocol({ slug: 'old', listed_at: '2021-10-20' }),
    protocol({ slug: 'mid', listed_at: '2024-06-01' }),
    protocol({ slug: 'nulls', listed_at: null }),
  ];
  assert.equal(earliestListedAgeDays(train, AS_OF), 1851);
  assert.equal(earliestListedDate(train), '2021-10-20');
  const ctx = buildFoldContext(train, AS_OF, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
  assert.equal(ctx.ageFloorDays, 1851);
  assert.equal(ctx.ageFloorDate, '2021-10-20');
  // A null-date row is scored as 1851 days old — the floor — with the
  // missing-age flag set, never at the ~2-year median age.
  const cols = groupColumns(protocol({ listed_at: null }), 'age', ctx);
  assert.equal(cols[0], Math.log(1851));
  assert.equal(cols[2], 1);
  // A dated row is untouched by the floor.
  const dated = groupColumns(protocol({ listed_at: '2024-06-01' }), 'age', ctx);
  assert.equal(dated[0], Math.log(896));
  assert.equal(dated[2], 0);
});

test('earliestListedAgeDays is null when no row carries a date', () => {
  assert.equal(earliestListedAgeDays([protocol({ listed_at: null })], AS_OF), null);
  assert.equal(earliestListedDate([protocol({ listed_at: null })]), null);
  const ctx = buildFoldContext([protocol({ listed_at: null })], AS_OF, () => 0, (p) => p.chains);
  assert.equal(ctx.ageFloorDays, 365, 'with no dates at all the floor falls back to one year');
});

// --- A2: snapshot-internal brand inheritance (invented brand, no real names) -

test('a child wrapper of a tokenized parent brand inherits existing-token status', () => {
  const parent = protocol({
    slug: 'zorblax-finance',
    name: 'Zorblax Finance',
    category: 'Dexs',
    gecko_id: 'zorblax',
    symbol: 'ZRX',
    mcap_usd: 50_000_000,
    listed_at: '2023-01-01',
  });
  const child = protocol({ slug: 'zorblax-staking', name: 'Zorblax Staking', category: 'Dexs' });
  const vault = protocol({ slug: 'zorblax-vaults', name: 'Zorblax Vaults', category: 'Yield' });
  const unrelated = protocol({ slug: 'other-protocol', name: 'Other Protocol', category: 'Dexs' });
  const snap = parseSnapshot(snapshotOf([parent, child, vault, unrelated]));
  const inherited = inheritedTokenRows(snap);
  assert.equal(inherited.length, 2);
  assert.deepEqual(inherited.map((r) => r.slug), ['zorblax-staking', 'zorblax-vaults']);
  assert.equal(inherited[0].brandToken, 'zorblax');
  assert.deepEqual(inherited[0].parentSlugs, ['zorblax-finance']);
  // The children leave the board; the unrelated protocol stays.
  const radar = buildRadar(parseSnapshot(snapshotOf(fittableField([parent, child, vault, unrelated]))));
  assert.ok(!radar.rows.some((r) => r.slug === 'zorblax-staking'));
  assert.ok(!radar.rows.some((r) => r.slug === 'zorblax-vaults'));
  assert.ok(radar.rows.some((r) => r.slug === 'other-protocol'));
  assert.equal(radar.inheritedToken.length, 2);
});

test('inheritance needs a tokenized parent: an untokenized brand does not inherit', () => {
  const parent = protocol({ slug: 'zorblax-finance', name: 'Zorblax Finance', category: 'Dexs' });
  const child = protocol({ slug: 'zorblax-staking', name: 'Zorblax Staking', category: 'Dexs' });
  const snap = parseSnapshot(snapshotOf([parent, child]));
  assert.equal(inheritedTokenRows(snap).length, 0);
});

test('inheritance exempts watchlist rows: a watchlist child stays on the board', () => {
  const parent = protocol({
    slug: 'zorblax-finance',
    name: 'Zorblax Finance',
    category: 'Dexs',
    gecko_id: 'zorblax',
    symbol: 'ZRX',
    mcap_usd: 50_000_000,
  });
  const child = protocol({ slug: 'zorblax-staking', name: 'Zorblax Staking', category: 'Dexs' });
  const snap = parseSnapshot(snapshotOf(fittableField([parent, child]), ['zorblax-staking']));
  assert.equal(inheritedTokenRows(snap).length, 0, 'a watchlist row is never inherited away');
  const radar = buildRadar(snap);
  assert.ok(radar.rows.some((r) => r.slug === 'zorblax-staking'));
});

// --- A3: structural bucket (category column; v6 adds the brief's own
// name tests and the listed-parent brand list) ------------------------------

test('CEX and bridge rows are set aside as structural non-launchers; liquid-staking rows now rank', () => {
  const cex = protocol({ slug: 'central-exchange', name: 'Central Exchange', category: 'CEX' });
  const bridge = protocol({ slug: 'some-bridge', name: 'Some Bridge', category: 'Bridge' });
  const lst = protocol({ slug: 'some-lst', name: 'Some LST', category: 'Liquid Staking' });
  const lrt = protocol({ slug: 'some-lrt', name: 'Some LRT', category: 'Liquid Restaking' });
  const ccb = protocol({ slug: 'some-ccb', name: 'Some CCB', category: 'Cross Chain Bridge' });
  const lending = protocol({ slug: 'real-lending', name: 'Real Lending', category: 'Lending' });
  const snap = parseSnapshot(snapshotOf(fittableField([cex, bridge, lst, lrt, ccb, lending])));
  assert.equal(isStructuralNonLauncher(cex), true);
  assert.equal(isStructuralNonLauncher(bridge), true);
  // QA2 narrowing: Liquid Staking, Liquid Restaking and Cross Chain
  // Bridge hold genuine pre-token launch candidates, so they rank.
  assert.equal(isStructuralNonLauncher(lst), false);
  assert.equal(isStructuralNonLauncher(lrt), false);
  assert.equal(isStructuralNonLauncher(ccb), false);
  assert.equal(isStructuralNonLauncher(lending), false);
  assert.equal(isStructuralNonLauncher(protocol({ category: null })), false);
  const bucket = structuralBucketRows(snap);
  assert.deepEqual(bucket.map((r) => r.slug), ['central-exchange', 'some-bridge']);
  const radar = buildRadar(snap);
  assert.ok(!radar.rows.some((r) => r.slug === 'central-exchange'));
  assert.ok(!radar.rows.some((r) => r.slug === 'some-bridge'));
  assert.ok(radar.rows.some((r) => r.slug === 'some-lst'), 'a liquid-staking row ranks now');
  assert.ok(radar.rows.some((r) => r.slug === 'some-lrt'), 'a liquid-restaking row ranks now');
  assert.ok(radar.rows.some((r) => r.slug === 'some-ccb'), 'a cross-chain-bridge row ranks now');
  assert.ok(radar.rows.some((r) => r.slug === 'real-lending'));
  assert.equal(radar.structuralNonLaunch.length, 2);
});

test('the structural bucket exempts watchlist rows', () => {
  const cex = protocol({ slug: 'central-exchange', name: 'Central Exchange', category: 'CEX' });
  const snap = parseSnapshot(snapshotOf(fittableField([cex]), ['central-exchange']));
  assert.equal(structuralBucketRows(snap).length, 0);
  assert.ok(buildRadar(snap).rows.some((r) => r.slug === 'central-exchange'));
});

// --- A3b: v6 structural tests (2026-12-02) — the brief's own product
// tests plus the listed-parent brand list. Synthetic rows use invented
// brands, except where the rule's own domain is a real name (an
// exchange prefix, the listed brand): there the row is invented and
// only the rule's trigger word is real.

test('v6: a name declaring a wrapped/staked claim is a derivative product, whatever its category', () => {
  const staked = protocol({ slug: 'zorblax-staked-sol', name: 'Zorblax Staked SOL', category: 'Liquid Staking' });
  const wrapped = protocol({ slug: 'zorblax-wrapped-eth', name: 'Zorblax Wrapped ETH', category: 'Lending' });
  const stakingService = protocol({ slug: 'zorblax-staking', name: 'Zorblax Staking', category: 'Liquid Staking' });
  const plainLst = protocol({ slug: 'zorblax-lst', name: 'Zorblax LST', category: 'Liquid Staking' });
  assert.equal(structuralRule(staked)?.kind, 'derivative-name');
  assert.equal(structuralRule(wrapped)?.kind, 'derivative-name');
  // The activity word "staking" names a service, not a claim on a
  // traded asset: it does not trip the test. Neither does an LST
  // brand that declares nothing.
  assert.equal(structuralRule(stakingService), null);
  assert.equal(structuralRule(plainLst), null);
  const snap = parseSnapshot(snapshotOf(fittableField([staked, wrapped, stakingService, plainLst])));
  const bucket = structuralBucketRows(snap);
  assert.deepEqual(bucket.map((r) => r.slug), ['zorblax-staked-sol', 'zorblax-wrapped-eth']);
  assert.ok(bucket.every((r) => r.rule === 'derivative-name'));
  const radar = buildRadar(snap);
  assert.ok(!radar.rows.some((r) => r.slug === 'zorblax-staked-sol'));
  assert.ok(radar.rows.some((r) => r.slug === 'zorblax-staking'), 'a staking service still ranks');
  assert.ok(radar.rows.some((r) => r.slug === 'zorblax-lst'), 'a plainly named LST still ranks');
});

test('v6: a name beginning with an exchange name is that exchange\'s product', () => {
  const exch = protocol({ slug: 'kraken-vault', name: 'Kraken Vault', category: 'Yield' });
  const notExch = protocol({ slug: 'krakenish-vault', name: 'Krakenish Vault', category: 'Yield' });
  assert.equal(structuralRule(exch)?.kind, 'exchange-product');
  // Whole-word match: a brand that merely starts with the same
  // letters is not the exchange.
  assert.equal(structuralRule(notExch), null);
  const snap = parseSnapshot(snapshotOf(fittableField([exch, notExch])));
  assert.deepEqual(structuralBucketRows(snap).map((r) => r.slug), ['kraken-vault']);
});

test('v6: a listed-parent brand is set aside, and the watchlist exemption still wins', () => {
  const prime = protocol({ slug: 'figure-test-prime', name: 'Figure Test Prime', category: 'Lending' });
  assert.equal(structuralRule(prime)?.kind, 'listed-parent');
  assert.match(structuralRule(prime)?.reason ?? '', /Figure Technologies/);
  const snap = parseSnapshot(snapshotOf(fittableField([prime])));
  assert.deepEqual(structuralBucketRows(snap).map((r) => r.slug), ['figure-test-prime']);
  // The same row on the watchlist stays ranked and is badged instead:
  // the gate requires every watchlist protocol among the board's rows.
  const watched = parseSnapshot(snapshotOf(fittableField([prime]), ['figure-test-prime']));
  assert.equal(structuralBucketRows(watched).length, 0);
  const radar = buildRadar(watched);
  const row = radar.rows.find((r) => r.slug === 'figure-test-prime');
  assert.ok(row, 'a watchlist listed-parent row stays ranked');
  assert.match(row.coverageBadge ?? '', /structural/);
});

test('v6: a watchlist derivative name stays ranked under a coverage badge', () => {
  const staked = protocol({ slug: 'zorblax-staked-sol', name: 'Zorblax Staked SOL', category: 'Liquid Staking' });
  const snap = parseSnapshot(snapshotOf(fittableField([staked]), ['zorblax-staked-sol']));
  assert.equal(structuralBucketRows(snap).length, 0, 'watchlist rows are never set aside');
  const radar = buildRadar(snap);
  const row = radar.rows.find((r) => r.slug === 'zorblax-staked-sol');
  assert.ok(row, 'the watchlist derivative row stays ranked');
  assert.match(row.coverageBadge ?? '', /structural/);
});

test('every structural category is a category-column value, never a name list', () => {
  for (const category of STRUCTURAL_CATEGORIES) {
    assert.equal(typeof category, 'string');
    assert.ok(!/\s/.test(category) || category.includes(' '), 'categories are column values');
  }
  assert.ok(STRUCTURAL_CATEGORIES.has('CEX'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Bridge'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Canonical Bridge'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Stablecoin Wrapper'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Restaked BTC'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Anchor BTC'));
  assert.ok(STRUCTURAL_CATEGORIES.has('Decentralized BTC'));
  // QA2 narrowing: these hold genuine pre-token launch candidates.
  assert.ok(!STRUCTURAL_CATEGORIES.has('Liquid Staking'));
  assert.ok(!STRUCTURAL_CATEGORIES.has('Liquid Restaking'));
  assert.ok(!STRUCTURAL_CATEGORIES.has('Cross Chain Bridge'));
});

// --- A4 + B2: cure/plateau hazard and its saturation guard ------------------

test('conditionalHazard collapses toward the floor under the cure plateau', () => {
  const cured = conditionalHazard(0.9, 0.92, 0.79);
  const uncured = conditionalHazard(0.9, 0.92, 1);
  assert.ok(cured < uncured, `cured ${cured} must sit below uncured ${uncured}`);
  assert.ok(cured > 0 && cured < 0.1, `cured hazard ${cured}`);
  assert.ok(Math.abs(uncured - 0.2) < 1e-9, `uncured hazard ${uncured}`);
});

test('hazard saturation (fT = fT365 = 1.0) returns 0, never NaN', () => {
  for (const plateau of [1, 0.79, 0.5]) {
    const h = conditionalHazard(1, 1, plateau);
    assert.equal(h, 0);
    assert.ok(Number.isFinite(h));
  }
  assert.ok(Number.isFinite(conditionalHazard(1, 0.999, 0.79)));
  assert.ok(Number.isFinite(conditionalHazard(0, 0, 0.79)));
});

test('curePlateauEstimate reads the mature cohort from the snapshot itself', () => {
  const rows = [];
  for (let i = 0; i < 20; i++) {
    rows.push(
      protocol({
        slug: `old-${i}`,
        listed_at: '2022-01-01',
        gecko_id: i < 16 ? `old-${i}` : null,
        symbol: i < 16 ? `O${i}` : null,
        mcap_usd: i < 16 ? 1_000_000 : null,
      }),
    );
  }
  for (let i = 0; i < 5; i++) rows.push(protocol({ slug: `young-${i}`, listed_at: '2026-01-01' }));
  const estimate = curePlateauEstimate(rows, AS_OF);
  assert.equal(estimate.nOld, 20);
  assert.equal(estimate.tokenizedOld, 16);
  assert.ok(Math.abs(estimate.plateau - 0.8) < 1e-9);
  const tooFew = curePlateauEstimate(rows.slice(0, 5), AS_OF);
  assert.equal(tooFew.plateau, 1, 'fewer than 10 mature rows means no cure is applied');
});

// --- B: guards on malformed, zero and empty fields --------------------------

test('signedLogChange is finite for every input, including a -100% drop', () => {
  assert.equal(signedLogChange(null), null);
  assert.equal(signedLogChange(undefined), null);
  assert.equal(signedLogChange(Number.NaN), null);
  assert.equal(signedLogChange(Number.POSITIVE_INFINITY), null);
  const minus100 = signedLogChange(-100);
  assert.ok(Number.isFinite(minus100), '-100% must not emit -Infinity');
  assert.ok(minus100 < 0 && minus100 > -1);
  assert.ok(Number.isFinite(signedLogChange(-1000000)));
  assert.ok(Number.isFinite(signedLogChange(4448.4747)));
});

test('malformed and future listed_at never crash scoring', () => {
  const bad = protocol({ slug: 'bad-date', listed_at: 'not-a-date' });
  const future = protocol({ slug: 'future-date', listed_at: '2027-06-01' });
  assert.equal(ageDays(AS_OF, 'not-a-date'), null);
  assert.equal(ageDays(AS_OF, '2027-06-01'), 0);
  const snap = parseSnapshot(snapshotOf(fittableField([bad, future])));
  const radar = buildRadar(snap);
  for (const slug of ['bad-date', 'future-date']) {
    const row = radar.rows.find((r) => r.slug === slug);
    assert.ok(row, `${slug} must still be ranked`);
    assert.ok(Number.isFinite(row.p_launch) && row.p_launch >= 0.01 && row.p_launch <= 0.95);
    assert.ok(Number.isFinite(row.implied_value_usd) && row.implied_value_usd >= 1);
  }
});

test('zero TVL, empty chains and a null category never produce NaN or a zero value', () => {
  const zero = protocol({ slug: 'zero-tvl', name: 'Zero TVL', tvl_usd: 0, chains: [], category: null });
  const snap = parseSnapshot(snapshotOf(fittableField([zero])));
  const radar = buildRadar(snap);
  const row = radar.rows.find((r) => r.slug === 'zero-tvl');
  assert.ok(row, 'a zero-TVL row must still be ranked');
  assert.ok(Number.isInteger(row.implied_value_usd) && row.implied_value_usd >= 1, 'implied value is floored at 1');
  assert.ok(row.implied_mcap_usd >= row.implied_value_usd, 'implied mcap never falls below implied value');
  assert.ok(Number.isFinite(row.p_launch));
  assert.equal(row.category, 'Unclassified', 'a null category maps to a non-empty string on the board');
  assert.equal(homeChain(zero), 'Ethereum', 'empty chains fall back to Ethereum');
  for (const step of row.farm_steps) {
    assert.ok(!step.includes('undefined'), 'no "undefined" text in farm steps');
    assert.ok(!step.includes('NaN'), 'no "NaN" text in farm steps');
    const len = step.trim().length;
    assert.ok(len >= 20 && len <= 600, `farm step of ${len} chars`);
  }
});

test('farm plans branch on chain count and TVL maturity', () => {
  const single = protocol({ slug: 'single', name: 'Single', chains: ['Ethereum'], tvl_usd: 6_000_000 });
  const multi = protocol({ slug: 'multi', name: 'Multi', chains: ['Ethereum', 'Base', 'Arbitrum', 'Solana', 'Polygon', 'Avalanche'], tvl_usd: 2_000_000_000 });
  const snap = parseSnapshot(snapshotOf(fittableField([single, multi])));
  const radar = buildRadar(snap);
  const singleRow = radar.rows.find((r) => r.slug === 'single');
  const multiRow = radar.rows.find((r) => r.slug === 'multi');
  const singleScale = singleRow.farm_steps.find((s) => s.startsWith('Scale check'));
  const multiScale = multiRow.farm_steps.find((s) => s.startsWith('Scale check'));
  assert.ok(singleScale, 'single-chain row carries a scale step');
  assert.ok(multiScale, 'multi-chain row carries a scale step');
  assert.match(singleScale, /single-chain farm on Ethereum/);
  assert.match(singleScale, /early, small pool/);
  assert.match(multiScale, /runs on 6 chains/);
  assert.match(multiScale, /mature, heavily diluted pool/);
  assert.notEqual(singleScale, multiScale, 'the scale steps must differ by chain count and TVL');
});

// --- B1: the boardIssue watchlist contradiction -----------------------------

test('a tokenized watchlist protocol does not crash the run (synthetic 120-row field)', () => {
  const field = [];
  const categories = ['Lending', 'Dexs', 'RWA', 'Yield', 'Derivatives'];
  for (let i = 0; i < 120; i++) {
    field.push(
      protocol({
        slug: `farm-${i}`,
        name: `Farm ${i}`,
        category: categories[i % categories.length],
        chains: i % 2 === 0 ? ['Ethereum'] : ['Base'],
        tvl_usd: 6_000_000 + i * 3_000_000,
        change_7d: (i % 41) - 20,
        listed_at: i % 3 === 0 ? '2023-01-01' : i % 3 === 1 ? '2024-06-01' : '2025-09-01',
      }),
    );
  }
  for (let i = 0; i < 15; i++) {
    field.push(
      protocol({
        slug: `peer-${i}`,
        name: `Peer ${i}`,
        category: 'Lending',
        tvl_usd: 50_000_000 * (i + 1),
        mcap_usd: 20_000_000 * (i + 1),
        gecko_id: `peer-${i}`,
        symbol: `P${i}`,
        listed_at: '2023-01-01',
      }),
    );
  }
  const launched = protocol({
    slug: 'watch-launched',
    name: 'Watch Launched',
    category: 'Lending',
    gecko_id: 'watch-launched',
    symbol: 'WL',
    mcap_usd: 100_000_000,
    listed_at: '2024-01-01',
  });
  field.push(launched);
  const watchlist = ['watch-launched', 'farm-0', 'farm-1', 'farm-2'];
  const snap = parseSnapshot(snapshotOf(field, watchlist));
  const radar = buildRadar(snap);
  assert.equal(radar.rows.length, 120, 'all 120 pre-token rows rank; the launched watchlist row does not');
  assert.equal(radar.tokenizedWatchlist.length, 1);
  assert.equal(radar.tokenizedWatchlist[0].slug, 'watch-launched');
  assert.equal(boardIssue(radar.rows, snap), null, 'no watchlist contradiction: the tokenized watchlist row is not required on the board');
  assert.ok(radar.rows.every((r) => Number.isFinite(r.p_launch) && r.implied_value_usd >= 1));
});

// --- determinism across the full radar ---------------------------------------

const SNAPSHOT_PATH = resolveSnapshot();
const NEEDS_SNAPSHOT = { skip: SNAPSHOT_PATH === null ? SKIP_NO_SNAPSHOT : false };

test('two full builds of the same snapshot are byte-identical, buckets included', NEEDS_SNAPSHOT, () => {
  const snap = parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
  const first = buildRadar(snap);
  const second = buildRadar(snap);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.equal(JSON.stringify(first.inheritedToken), JSON.stringify(second.inheritedToken));
  assert.equal(JSON.stringify(first.structuralNonLaunch), JSON.stringify(second.structuralNonLaunch));
});

// --- sealed-snapshot checks: the cure collapse and the cleaned top 15 -------

const REAL = SNAPSHOT_PATH === null ? null : parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
const IS_SEALED = REAL !== null && REAL.protocols.length === 758;
const NEEDS_SEALED = { skip: !IS_SEALED ? 'sealed snapshot (758 protocols) required — skipping fitted-term assertions' : false };

test('the cured sensitivity collapses old mega-TVL holdouts; the headline is uncured', NEEDS_SEALED, () => {
  const valuation = gateValuation(
    REAL.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0),
    REAL.as_of,
  );
  const odds = gateOdds(REAL.protocols, REAL.as_of);
  assert.ok(odds.curePlateau < 1, 'the plateau must be below 1 for the sensitivity to bite');
  const wbtc = REAL.protocols.find((q) => q.slug === 'wbtc');
  const wbtcScored = scoreProtocol(wbtc, valuation, odds, REAL.as_of);
  const wbtcPropensity = predictLogistic(odds.fit, designRow(wbtc, odds.groups, odds.ctx));
  assert.ok(wbtcScored.pLaunchCured < 0.15, `WBTC cured sensitivity ${wbtcScored.pLaunchCured} must collapse from propensity ${wbtcPropensity}`);
  assert.ok(wbtcScored.pLaunchCured < wbtcPropensity);
  // The headline is the UNCURED hazard: WBTC's headline stays near its
  // propensity — it is the structural bucket, not the cure, that keeps
  // WBTC off the board.
  assert.ok(Math.abs(wbtcScored.pLaunch - 0.225) < 0.01, `WBTC headline hazard ${wbtcScored.pLaunch} should be ~22.5% uncured`);
  const usdd = REAL.protocols.find((q) => q.slug === 'usdd');
  const usddScored = scoreProtocol(usdd, valuation, odds, REAL.as_of);
  assert.ok(Math.abs(usddScored.pLaunch - 0.253) < 0.01, `USDD headline hazard ${usddScored.pLaunch} should be ~25.3% uncured`);
  assert.ok(usddScored.pLaunchCured < 0.2, `USDD cured sensitivity ${usddScored.pLaunchCured} must fall below its headline 25.3%`);
  const curvance = REAL.protocols.find((q) => q.slug === 'curvance');
  const curvanceScored = scoreProtocol(curvance, valuation, odds, REAL.as_of);
  assert.ok(curvanceScored.pLaunch >= 0.15, `young Curvance must keep a live hazard, got ${curvanceScored.pLaunch}`);
});

test('the cleaned top 15 holds no CEX, bridge or peg row, and the v6 tests clear the top of the board', NEEDS_SEALED, () => {
  const radar = buildRadar(REAL);
  const top15 = radar.rows.slice(0, 15);
  for (const row of top15) {
    assert.ok(!STRUCTURAL_CATEGORIES.has(row.category ?? ''), `#${row.rank} ${row.slug} is a structural ${row.category} row`);
    assert.ok(!radar.inheritedToken.some((r) => r.slug === row.slug), `#${row.rank} ${row.slug} is an inherited child`);
    assert.equal(structuralRule(REAL.protocols.find((q) => q.slug === row.slug)), null, `#${row.rank} ${row.slug} trips no structural test`);
  }
  assert.equal(radar.rows[0].slug, 'usdd', 'USDD is the top row: the single peg exception, a house-watchlist row that must stay ranked');
  assert.ok(Math.abs(radar.rows[0].p_launch - 0.253) < 0.01, 'USDD tops at the uncured hazard — the board is clean because the contamination above it was removed, not because a cure collapsed it');
  // The narrowed structural list lets genuine liquid-staking candidates rank.
  assert.ok(top15.some((r) => r.slug === 'liquid-collective'), 'liquid-collective ranks in the top 15');
  // v6: the non-watchlist offenders the QA cross-check flagged are set
  // aside by the extended structural tests, each under its own rule.
  const aside = new Map(radar.structuralNonLaunch.map((r) => [r.slug, r.rule]));
  assert.ok(!radar.rows.some((r) => r.slug === 'coinbase-wrapped-staked-eth'), 'cbETH no longer ranks');
  assert.equal(aside.get('coinbase-wrapped-staked-eth'), 'exchange-product');
  assert.equal(aside.get('figure-markets-prime'), 'listed-parent');
  assert.equal(aside.get('figure-markets-exchange'), 'listed-parent', 'the second Figure row moves with the first — same listed parent');
  assert.equal(aside.get('bybit-staked-sol'), 'exchange-product');
  assert.equal(aside.get('bitget-sol'), 'exchange-product');
  assert.equal(aside.get('dfdv-staked-sol'), 'derivative-name');
  // The two watchlist offenders cannot move (gate coverage): they stay
  // ranked and carry no structural rule outcome of their own.
  assert.ok(radar.rows.some((r) => r.slug === 'usdd'), 'USDD stays ranked — watchlist coverage is a gate rule');
  assert.ok(radar.rows.some((r) => r.slug === 'bittensor-dtao'), 'dTAO stays ranked — watchlist coverage is a gate rule');
  // The top-50 watchlist count is coverage, not validation: it is only
  // reported, never asserted as a quality bar.
  assert.equal(radar.rows.filter((r) => r.watchlist).length, 40, 'all 40 watchlist rows stay on the board');
});

test('watchlist rows a set-aside rule would have caught carry a coverage badge', NEEDS_SEALED, () => {
  const radar = buildRadar(REAL);
  const badged = radar.rows.filter((r) => r.coverageBadge !== null);
  assert.deepEqual(
    badged.map((r) => r.slug).sort(),
    ['mezo-earn', 'saturn'],
    'exactly the two watchlist rows a set-aside rule would catch are badged',
  );
  assert.match(radar.rows.find((r) => r.slug === 'mezo-earn').coverageBadge, /inheritance/);
  assert.match(radar.rows.find((r) => r.slug === 'saturn').coverageBadge, /structural/);
  assert.equal(radar.rows.find((r) => r.slug === 'usdd').coverageBadge, null, 'USDD trips no set-aside rule');
});

// --- QA2 round 2 (2026-12-02): cure reconciliation, set-aside visibility,
// watchlist transparency, duplicate slugs -----------------------------------

test('duplicate slugs in the snapshot are refused at parse time', () => {
  assert.throws(
    () => parseSnapshot(snapshotOf([protocol({ slug: 'dup' }), protocol({ slug: 'dup' })])),
    /duplicate slug dup/,
  );
});

test('the cure sensitivity is applied the same way at every age: no step at 1095 days', NEEDS_SEALED, () => {
  const valuation = gateValuation(
    REAL.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0),
    REAL.as_of,
  );
  const odds = gateOdds(REAL.protocols, REAL.as_of);
  assert.ok(odds.hazardUsed, 'the hazard path must be in use for this test to mean anything');
  // Score the same young protocol at 1094 vs 1096 days old: the smooth
  // cure curve moves a little; a step at the 3-year threshold would cliff.
  // The no-cliff property belongs to the cured SENSITIVITY curve (the
  // headline is uncured, so it has no plateau at all).
  const base = REAL.protocols.find((q) => q.slug === 'curvance');
  const asOfMs = Date.parse(`${REAL.as_of}T00:00:00Z`);
  const hazardAt = (age) => {
    const standin = { ...base, listed_at: new Date(asOfMs - age * 86_400_000).toISOString().slice(0, 10) };
    return scoreProtocol(standin, valuation, odds, REAL.as_of).pLaunchCured;
  };
  const h1094 = hazardAt(1094);
  const h1096 = hazardAt(1096);
  assert.ok(Math.abs(h1096 - h1094) < 0.01, `cured sensitivity cliffs at 3 years: ${h1094} -> ${h1096}`);
  // And the young row's headline is the uncured hazard, with the cured
  // value below it by roughly the plateau factor (Curvance: 39.9% headline
  // -> 23.5% cured sensitivity).
  const curvance = REAL.protocols.find((q) => q.slug === 'curvance');
  const days = ageDays(REAL.as_of, curvance.listed_at);
  const rowAt = (age) => {
    const standin = { ...curvance, listed_at: new Date(asOfMs - age * 86_400_000).toISOString().slice(0, 10) };
    return designRow(standin, odds.groups, odds.ctx);
  };
  const fT = predictLogistic(odds.fit, rowAt(Math.max(1, days)));
  const fT365 = predictLogistic(odds.fit, rowAt(Math.max(1, days) + 365));
  const uncured = conditionalHazard(fT, fT365, 1);
  const scored = scoreProtocol(curvance, valuation, odds, REAL.as_of);
  assert.ok(scored.pLaunchCured < scored.pLaunch, `cured ${scored.pLaunchCured} must sit below headline ${scored.pLaunch}`);
  assert.ok(Math.abs(scored.pLaunchCured - 0.235) < 0.01, `Curvance cured sensitivity ${scored.pLaunchCured} should be ~23.5%`);
  assert.ok(Math.abs(scored.pLaunch - 0.399) < 0.01, `Curvance headline hazard ${scored.pLaunch} should be ~39.9% uncured`);
  assert.ok(Math.abs(uncured - 0.399) < 0.01, `Curvance uncured hazard ${uncured} should be ~39.9%`);
});

test('every set-aside row carries a finite fitted P(launch) and cured sensitivity', NEEDS_SEALED, () => {
  const radar = buildRadar(REAL);
  assert.equal(radar.inheritedToken.length, 18);
  assert.equal(radar.structuralNonLaunch.length, 98);
  for (const row of [...radar.inheritedToken, ...radar.structuralNonLaunch]) {
    assert.ok(Number.isFinite(row.p_launch), `${row.slug} has no fitted P(launch)`);
    assert.ok(row.p_launch >= 0.01 && row.p_launch <= 0.95, `${row.slug} P ${row.p_launch}`);
    assert.ok(Number.isFinite(row.p_launch_cured), `${row.slug} has no fitted cured P(launch)`);
    assert.ok(row.p_launch_cured >= 0.01 && row.p_launch_cured <= 0.95, `${row.slug} cured P ${row.p_launch_cured}`);
    assert.ok(row.p_launch_cured <= row.p_launch + 1e-12, `${row.slug} cured P must sit at or below the headline`);
  }
  // The counts still reconcile with the old board size.
  assert.equal(radar.rows.length + radar.inheritedToken.length + radar.structuralNonLaunch.length, 342);
});

test('a watchlist slug missing from the snapshot is reported, never silently skipped', () => {
  const snap = parseSnapshot(snapshotOf(fittableField(), ['ghost-slug', 'pre-0']));
  const radar = buildRadar(snap);
  assert.deepEqual(radar.audit.integrity.watchlistMissing, ['ghost-slug']);
  assert.ok(!radar.rows.some((r) => r.slug === 'ghost-slug'), 'the missing slug is not invented onto the board');
  assert.ok(radar.rows.some((r) => r.slug === 'pre-0'), 'the present watchlist slug still ranks');
});

test('every board row carries a finite cured sensitivity at or below its headline P(launch)', NEEDS_SEALED, () => {
  const radar = buildRadar(REAL);
  for (const row of radar.rows) {
    assert.ok(Number.isFinite(row.p_launch_cured), `${row.slug} has no cured sensitivity`);
    assert.ok(row.p_launch_cured >= 0.01 && row.p_launch_cured <= 0.95, `${row.slug} cured P ${row.p_launch_cured}`);
    assert.ok(row.p_launch_cured <= row.p_launch + 1e-12, `${row.slug} cured P must sit at or below the headline`);
  }
  // The headline is the uncured hazard: Curvance's headline is ~39.9%,
  // not the 23.5% the cured column shows.
  const curvance = radar.rows.find((r) => r.slug === 'curvance');
  assert.ok(Math.abs(curvance.p_launch - 0.399) < 0.01, `Curvance headline ${curvance.p_launch}`);
  assert.ok(Math.abs(curvance.p_launch_cured - 0.235) < 0.01, `Curvance cured ${curvance.p_launch_cured}`);
});

test('cure calibration on the temporal holdout is finite and the cured curve sits below the uncured curve', NEEDS_SEALED, () => {
  const odds = gateOdds(REAL.protocols, REAL.as_of);
  const cal = odds.audit.cureCalibration;
  assert.ok(cal !== null, 'cure calibration must run on the sealed snapshot');
  assert.equal(cal.buckets.length, 4);
  for (const bucket of cal.buckets) {
    assert.ok(bucket.n > 0, 'every age bucket must hold rows');
    assert.ok(Number.isFinite(bucket.observedRate) && Number.isFinite(bucket.meanCure) && Number.isFinite(bucket.meanUncured));
    assert.ok(bucket.meanCure <= bucket.meanUncured + 1e-12, 'the cured curve must sit at or below the uncured curve');
  }
  assert.ok(Number.isFinite(cal.maeCure) && Number.isFinite(cal.maeUncured));
  // The cured MAE being larger is WHY the cure is off in the headline:
  // every modelling component must pass the temporal holdout to stay.
  assert.ok(cal.maeCure > cal.maeUncured, 'the cure fails the holdout gate, so its MAE is the larger one');
});
