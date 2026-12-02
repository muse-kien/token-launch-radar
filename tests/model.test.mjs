// Model v2 tests: the P(launch) x FDV decomposition on snapshot-shaped rows
// and on the edge cases a malformed or extreme record could produce, plus
// the demotions that motivated v2, run against the real sealed snapshot.
// Every score must stay finite — a NaN or Infinity would poison the sort,
// the clamp in buildBoard, and the gate check downstream.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ageDays, ageMult, buildRadar, categoryParams, econAdjustment, entityFactor, fdvFromTvl,
  isBridgedWrappedAsset, momentumMult, parseSnapshot, recordsNoToken, score,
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

function assertFiniteScore(p) {
  const s = score(p, AS_OF);
  assert.ok(Number.isFinite(s.ev) && s.ev > 0, `EV not finite/positive for ${JSON.stringify(p)}`);
  assert.ok(Number.isFinite(s.fdvIfLaunched) && s.fdvIfLaunched > 0, 'FDV must stay finite and positive');
  assert.ok(s.pLaunch >= 0.01 && s.pLaunch <= 0.95, `P(launch) ${s.pLaunch} outside its clamp`);
  for (const [key, value] of Object.entries(s.factors)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `factor ${key} not finite`);
  }
  return s;
}

test('a normal snapshot-shaped row scores a finite, positive EV inside the clamps', () => {
  assertFiniteScore(protocol());
});

test('kernel checkpoint: a $100M Derivatives protocol has FDV_tvl of exactly $220M', () => {
  // anchor 2.20 x $100M x (effective TVL $100M / $100M)^0.68 — the reference
  // size, so the power term is 1 and the anchor is the whole answer.
  const { effectiveTvl, fdvTvl } = fdvFromTvl('Derivatives', 100_000_000);
  assert.equal(effectiveTvl, 100_000_000);
  assert.ok(Math.abs(fdvTvl - 220_000_000) < 0.01, `FDV_tvl ${fdvTvl}`);
  const s = score(protocol({ category: 'Derivatives', tvl_usd: 100_000_000 }), AS_OF);
  assert.ok(Math.abs(s.factors.fdv_tvl - 220_000_000) < 0.01);
});

test('kernel checkpoints: the category table and its default row', () => {
  assert.deepEqual(categoryParams('Risk Curators'), { haircut: 0.25, anchor: 0.22, beta: 0.72, pCat: 0.15 });
  assert.deepEqual(categoryParams('CEX'), { haircut: 0.1, anchor: 0.05, beta: 0.7, pCat: 0.02 });
  assert.deepEqual(categoryParams(null), { haircut: 0.8, anchor: 0.6, beta: 0.72, pCat: 0.35 });
  assert.deepEqual(categoryParams('No Such Category'), categoryParams(null));
  // The effective-TVL floor: a tiny TVL is priced as $500K, never as zero.
  assert.equal(fdvFromTvl('Dexs', 10_000).effectiveTvl, 500_000);
});

test('P(launch) clamps hold at both ends', () => {
  // CEX base rate 0.02 with a 60+ month age hazard decays below the floor.
  const old = score(protocol({ category: 'CEX', listed_at: '2019-01-01' }), AS_OF);
  assert.equal(old.pLaunch, 0.01);
  // Nothing in the table can exceed the cap, and the clamp guarantees it.
  const young = score(protocol({ category: 'Derivatives', listed_at: '2026-10-01' }), AS_OF);
  assert.ok(young.pLaunch <= 0.95);
  assert.ok(Math.abs(young.pLaunch - 0.62) < 1e-9, 'a young Derivatives protocol keeps its class rate');
});

test('zero and negative TVL still score finite (the $500K effective-TVL floor)', () => {
  assertFiniteScore(protocol({ tvl_usd: 0 }));
  assertFiniteScore(protocol({ tvl_usd: -50_000_000 }));
});

test('missing and null optional fields fall back instead of poisoning the score', () => {
  assertFiniteScore(protocol({ change_7d: null, listed_at: null, category: null, mcap_usd: null }));
  const bare = protocol();
  delete bare.change_7d;
  const snap = parseSnapshot(snapshotOf([bare]));
  assert.equal(snap.protocols[0].change_7d, null);
  assertFiniteScore(snap.protocols[0]);
});

test('M_age has no step at five years: the decay runs on to its 0.40 floor', () => {
  // At 60 months the linear decay reads 0.45; past that it keeps decaying
  // at the same slope until it reaches 0.40, flat after that — a protocol
  // listed a month past five years must not lose a 0.05 step overnight.
  assert.ok(Math.abs(ageMult(60) - 0.45) < 1e-12, `ageMult(60) ${ageMult(60)}`);
  assert.ok(Math.abs(ageMult(61) - (0.45 - 0.55 / 36)) < 1e-12, `ageMult(61) ${ageMult(61)}`);
  assert.ok(Math.abs(ageMult(63) - (0.45 - 3 * 0.55 / 36)) < 1e-12, `ageMult(63) ${ageMult(63)}`);
  assert.equal(ageMult(200), 0.4);
  assert.equal(ageMult(1200), 0.4);
  for (let m = 55; m < 70; m++) assert.ok(ageMult(m + 1) <= ageMult(m), `ageMult rises at ${m}`);
});

test('farmer yield spreads the pool over the row’s own effective TVL, no $5M floor', () => {
  // A small protocol (Yield, $1M TVL → $550K effective) used to have its
  // yield computed over a $5M denominator, understating it ~9x. The floor
  // on effective TVL itself ($500K) already bounds the denominator.
  const small = protocol({ slug: 'tiny-yield', name: 'Tiny Yield', category: 'Yield', tvl_usd: 1_000_000 });
  const radar = buildRadar(parseSnapshot(snapshotOf([small])));
  const row = radar.rows[0];
  const s = score(small, AS_OF);
  assert.equal(s.effectiveTvl, 550_000);
  const expected = Math.round((row.est_airdrop_pool_usd / s.effectiveTvl) * 10_000);
  assert.equal(row.farmer_yield_bps, expected, `yield ${row.farmer_yield_bps} vs ${expected}`);
  assert.ok(row.farmer_yield_bps > 100, 'a small pool over a small TVL reads as a real yield');
});

test('momentum is winsorized: the snapshot extremes stay inside [0.74, 1.42]', () => {
  assert.equal(momentumMult(null), 1);
  assert.ok(Math.abs(momentumMult(4448.5) - 1.42) < 1e-9, 'a +4448.5% week clamps to the cap');
  const crashed = momentumMult(-72.7);
  assert.ok(crashed > 0.74 && crashed < 0.9, `crashed momentum ${crashed}`);
  assert.ok(Math.abs(momentumMult(0) - 1) < 1e-12);
});

test('M_econ: the no-data fallback discounts flow categories and nothing else', () => {
  assert.equal(econAdjustment(protocol({ category: 'Dexs' }), 100e6), 0.92);
  assert.equal(econAdjustment(protocol({ category: 'Lending' }), 100e6), 0.92);
  assert.equal(econAdjustment(protocol({ category: 'CDP' }), 100e6), 1.0);
  assert.equal(econAdjustment(protocol({ category: null }), 100e6), 1.0);
});

test('M_econ: with fee data the blend runs, winsorized against FDV_tvl', () => {
  // $10M of fees in 30 days annualizes to ~$121.7M; at the 12x spot-DEX
  // multiple that is ~$1.46B, winsorized to 6 x FDV_tvl = $600M, then
  // blended at w = 0.65 for Dexs: M_econ = (600/100)^0.65.
  const rich = econAdjustment(protocol({ category: 'Dexs', fees_30d: 10_000_000 }), 100e6);
  assert.ok(Math.abs(rich - Math.pow(6, 0.65)) < 1e-9, `blend ${rich}`);
  // Trivial fee data (annualized <= $10K) falls back to w = 0 behaviour:
  // the documented discount, not a fabricated blend.
  assert.equal(econAdjustment(protocol({ category: 'Dexs', fees_30d: 100 }), 100e6), 0.92);
  assert.equal(econAdjustment(protocol({ category: 'Dexs', fees_30d: NaN }), 100e6), 0.92);
});

test('f_entity: the named non-launchers and the pass-through name rule', () => {
  assert.equal(entityFactor(protocol({ slug: 'usdd', name: 'USDD' })), 0.04);
  assert.equal(entityFactor(protocol({ slug: 'gauntlet', name: 'Gauntlet' })), 0.18);
  assert.equal(entityFactor(protocol({ slug: 'steakhouse-financial', name: 'Steakhouse Financial' })), 0.18);
  assert.equal(entityFactor(protocol({ slug: 'sentora-curator', name: 'Sentora Curator' })), 0.18);
  assert.equal(entityFactor(protocol({ slug: 'x', name: 'Wrapped Example Token' })), 0.3);
  assert.equal(entityFactor(protocol({ slug: 'x', name: 'Example Staking Pool' })), 0.3);
  assert.equal(entityFactor(protocol()), 1);
});

test('empty chains are safe: the chain term takes the neutral 0.95', () => {
  const s = assertFiniteScore(protocol({ chains: [] }));
  assert.equal(s.factors.m_chain, 0.95);
});

test('an unrecorded listing date is treated as 12 months, a future date as 0', () => {
  assert.equal(ageDays(AS_OF, null), null);
  assert.equal(ageDays(AS_OF, 'not-a-date'), null);
  assert.equal(ageDays(AS_OF, '2027-01-01'), 0);
  const { factors } = score(protocol({ listed_at: null }), AS_OF);
  assert.equal(factors.age_months, 12);
  assert.equal(factors.age_recorded, false);
  assert.equal(factors.f_age_hazard, 1);
});

test('recordsNoToken requires both token fields to be null', () => {
  assert.equal(recordsNoToken(protocol()), true);
  assert.equal(recordsNoToken(protocol({ gecko_id: 'example' })), false);
  assert.equal(recordsNoToken(protocol({ symbol: 'EXM' })), false);
});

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
  assertFiniteScore(snap.protocols[0]);
});

test('parseSnapshot refuses structurally malformed snapshots', () => {
  assert.throws(() => parseSnapshot('{"as_of":"2026-11-14"}'), /expected as_of/);
  assert.throws(() => parseSnapshot(snapshotOf([{ name: 'No Slug', tvl_usd: 1 }])), /missing its slug/);
});

test('buildRadar ranks a small synthetic field with ordered, clamped values', () => {
  const field = [
    protocol({ slug: 'big', name: 'Big', tvl_usd: 900_000_000 }),
    protocol({ slug: 'mid', name: 'Mid', tvl_usd: 90_000_000, category: 'Dexs' }),
    protocol({ slug: 'small', name: 'Small', tvl_usd: 9_000_000, category: 'CEX', chains: [] }),
    protocol({ slug: 'live-one', name: 'Live', gecko_id: 'live', symbol: 'LIVE', mcap_usd: 5e8 }),
  ];
  const radar = buildRadar(parseSnapshot(snapshotOf(field, ['mid'])));
  assert.equal(radar.rows.length, 3, 'the token-bearing protocol is set aside, not ranked');
  assert.deepEqual(radar.rows.map((r) => r.rank), [1, 2, 3]);
  for (let i = 1; i < radar.rows.length; i++) {
    assert.ok(radar.rows[i].implied_value_usd <= radar.rows[i - 1].implied_value_usd, 'values non-increasing');
  }
  assert.equal(radar.rows.find((r) => r.slug === 'mid').watchlist, true);
  assert.equal(radar.live.length, 1);
  assert.equal(radar.counts.protocols, 4);
});

// --- the snapshot board: the demotions v2 exists to make -----------------
// The sealed snapshot is not vendored in this repo (see snapshot.mjs), so
// it is loaded only when the resolver finds one; otherwise the vendored
// demo fixture stands in, and every board test below runs against
// whichever snapshot resolved — the fixture's TVLs are tuned so the same
// assertions hold on it. Tests skip with a clear message only when no
// snapshot at all is found.

const SNAPSHOT_PATH = resolveSnapshot();
const REAL = SNAPSHOT_PATH === null ? null : parseSnapshot(readFileSync(SNAPSHOT_PATH, 'utf8'));
const BOARD = REAL === null ? null : buildRadar(REAL);
const NEEDS_SNAPSHOT = { skip: SNAPSHOT_PATH === null ? SKIP_NO_SNAPSHOT : false };

test('the real board holds all 342 pre-token rows and all 40 watchlist slugs', NEEDS_SNAPSHOT, () => {
  assert.equal(BOARD.rows.length, 342);
  assert.equal(BOARD.rows.filter((r) => r.watchlist).length, 40);
  for (const slug of REAL.watchlist) {
    assert.ok(BOARD.rows.some((r) => r.slug === slug), `watchlist slug ${slug} on the board`);
  }
});

test('demotions: USDD is worth under $5M of EV and nowhere near the top', NEEDS_SNAPSHOT, () => {
  const usdd = BOARD.rows.find((r) => r.slug === 'usdd');
  assert.ok(usdd, 'USDD is on the board — rows are never deleted');
  assert.ok(usdd.implied_value_usd < 5_000_000, `USDD EV ${usdd.implied_value_usd}`);
  assert.ok(usdd.rank > 50, `USDD rank ${usdd.rank}`);
  assert.ok(Math.abs(usdd.p_launch - 0.016) < 1e-9, 'P = 0.40 class rate x 0.04 entity penalty');
});

test('demotions: no Risk Curators row in the top 5, the named three outside the top 20', NEEDS_SNAPSHOT, () => {
  assert.ok(BOARD.rows.slice(0, 5).every((r) => r.category !== 'Risk Curators'));
  for (const slug of ['sentora-curator', 'gauntlet', 'steakhouse-financial']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row && row.rank > 20, `${slug} rank ${row && row.rank}`);
    assert.ok(Math.abs(row.p_launch - 0.027) < 1e-9, 'P = 0.15 class rate x 0.18 entity penalty');
  }
});

test('f_entity v2.1: the bridged/wrapped-asset rule and its exemptions', () => {
  const bridge = (slug, name) => protocol({ slug, name, category: 'Bridge' });
  // Brand arm: the name begins with an exchange/custodian brand.
  assert.equal(entityFactor(bridge('coinbase-bridge', 'Coinbase Bridge')), 0.06);
  assert.equal(entityFactor(bridge('kraken-bitcoin', 'Kraken Bitcoin')), 0.06);
  // Slug arm: the slug references a traded base asset as the product itself.
  assert.equal(entityFactor(bridge('wbtc', 'WBTC')), 0.06);
  assert.equal(entityFactor(bridge('usdt0', 'USDT0')), 0.06);
  assert.equal(entityFactor(bridge('function-fbtc', 'Function FBTC')), 0.06);
  // The rule is scoped to Bridge / Canonical Bridge rows only.
  assert.equal(isBridgedWrappedAsset(protocol({ slug: 'wbtc', name: 'WBTC', category: 'Lending' })), false);
  assert.equal(isBridgedWrappedAsset(bridge('some-bridge', 'Some Bridge')), false);
  // Exemptions: independent interop/issuer protocols are not single wrapped assets.
  assert.equal(entityFactor(bridge('unit', 'Unit')), 1);
  assert.equal(entityFactor(bridge('fassets', 'FAssets')), 1);
  // Parent-token sub-products carry their named x0.12 override.
  assert.equal(entityFactor(bridge('ccip', 'CCIP')), 0.12);
  assert.equal(entityFactor(bridge('aster-bridge', 'Aster Bridge')), 0.12);
  assert.equal(entityFactor(protocol({ slug: 'gmx-solana', name: 'GMX Solana', category: 'Derivatives' })), 0.12);
});

test('demotions v2.1: the wrapped-asset bridges leave the podium', NEEDS_SNAPSHOT, () => {
  for (const slug of ['wbtc', 'coinbase-bridge', 'binance-bitcoin', 'usdt0']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row, `${slug} is on the board — rows are never deleted`);
    assert.equal(row.factors.f_entity, 0.06, `${slug} f_entity`);
    assert.ok(row.rank > 10, `${slug} rank ${row.rank} must be outside the top 10`);
    assert.ok(row.implied_value_usd < 60_000_000, `${slug} EV ${row.implied_value_usd}`);
  }
  // The rule catches every named wrapped product on this snapshot.
  for (const slug of ['kraken-bitcoin', 'function-fbtc', 'nexus-btc', 'stacks-sbtc']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row && row.factors.f_entity === 0.06, `${slug} f_entity ${row && row.factors.f_entity}`);
  }
});

test('demotions v2.1: parent-token sub-products fall out of contention', NEEDS_SNAPSHOT, () => {
  for (const slug of ['ccip', 'aster-bridge']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row, `${slug} is on the board`);
    assert.equal(row.factors.f_entity, 0.12, `${slug} f_entity`);
    assert.ok(row.rank > 20, `${slug} rank ${row.rank} must be outside the top 20`);
  }
  const gmx = BOARD.rows.find((r) => r.slug === 'gmx-solana');
  assert.ok(gmx && gmx.factors.f_entity === 0.12, 'gmx-solana carries the x0.12 override');
});

test('demotions v2.1: no wrapped-asset-rule protocol appears in the top 10', NEEDS_SNAPSHOT, () => {
  const bySlug = new Map(REAL.protocols.map((p) => [p.slug, p]));
  for (const row of BOARD.rows.slice(0, 10)) {
    assert.equal(isBridgedWrappedAsset(bySlug.get(row.slug)), false, `${row.slug} at #${row.rank}`);
  }
  // The exemptions are real protocols, not dead code: both keep f_entity 1.
  for (const slug of ['unit', 'fassets']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row && row.factors.f_entity === 1, `${slug} stays unpenalized`);
  }
});

test('kernel v2.2: bridge classes haircut to 0.35, anchors/betas/P_cat unchanged', () => {
  // Bridge TVL is custodial pass-through of other chains' assets earning
  // no protocol-owned carry, so the ownership haircut drops from 1.00 to
  // 0.35 — between Risk Curators (0.25) and Yield wrappers (0.55). Only
  // the haircut moves; the rest of each bridge row is untouched.
  assert.deepEqual(categoryParams('Bridge'), { haircut: 0.35, anchor: 0.9, beta: 0.7, pCat: 0.4 });
  assert.deepEqual(categoryParams('Cross Chain Bridge'), { haircut: 0.35, anchor: 0.9, beta: 0.7, pCat: 0.4 });
  assert.deepEqual(categoryParams('Canonical Bridge'), { haircut: 0.35, anchor: 0.5, beta: 0.7, pCat: 0.06 });
});

test('f_entity v2.2: the three new named overrides', () => {
  // Parent-token sub-product: TAO already trades; dTAO is its child slug.
  assert.equal(entityFactor(protocol({ slug: 'bittensor-dtao', name: 'Bittensor dTAO', category: 'Dexs' })), 0.12);
  // Institutional/corporate entities: Figure is a regulated corporate
  // lender on Provenance (HASH trades) — the advisory firms' x0.18 class.
  assert.equal(entityFactor(protocol({ slug: 'figure-markets-prime', name: 'Figure Markets Prime', category: 'Lending' })), 0.18);
  assert.equal(entityFactor(protocol({ slug: 'figure-markets-exchange', name: 'Figure Markets Exchange', category: 'OTC Marketplace' })), 0.18);
  // Version-marker iteration of a tokened parent brand.
  assert.equal(entityFactor(protocol({ slug: 'rocketswap-anubis-v2', name: 'RocketSwap Anubis V2', category: 'Dexs' })), 0.12);
});

test('demotions v2.2: the named entities and the bridge haircut reshape the top', NEEDS_SNAPSHOT, () => {
  const dtao = BOARD.rows.find((r) => r.slug === 'bittensor-dtao');
  assert.ok(dtao, 'bittensor-dtao is on the board — rows are never deleted');
  assert.equal(dtao.factors.f_entity, 0.12, 'bittensor-dtao f_entity');
  assert.ok(dtao.rank > 20, `bittensor-dtao rank ${dtao.rank} must be outside the top 20`);

  const prime = BOARD.rows.find((r) => r.slug === 'figure-markets-prime');
  assert.ok(prime, 'figure-markets-prime is on the board');
  assert.equal(prime.factors.f_entity, 0.18, 'figure-markets-prime f_entity');
  assert.ok(prime.rank > 10, `figure-markets-prime rank ${prime.rank} must be outside the top 10`);

  const rocket = BOARD.rows.find((r) => r.slug === 'rocketswap-anubis-v2');
  assert.ok(rocket && rocket.factors.f_entity === 0.12, 'rocketswap-anubis-v2 carries the x0.12 override');

  // The 0.35 bridge haircut halves the wrapped giants' priced TVL: both
  // now sit under $30M of EV (they were ~$47.7M at a 1.00 haircut).
  for (const slug of ['wbtc', 'coinbase-bridge']) {
    const row = BOARD.rows.find((r) => r.slug === slug);
    assert.ok(row.implied_value_usd < 30_000_000, `${slug} EV ${row.implied_value_usd}`);
  }

  // Unit is exempt from the wrapped-asset rule, and even after the bridge
  // haircut it stays a genuine top-10 launch candidate.
  const unit = BOARD.rows.find((r) => r.slug === 'unit');
  assert.ok(unit && unit.rank <= 10, `unit rank ${unit && unit.rank} must stay in the top 10`);

  // No bridge class leads the board any more.
  const top = BOARD.rows[0];
  assert.ok(
    !['Bridge', 'Canonical Bridge', 'Cross Chain Bridge'].includes(top.category),
    `#1 ${top.slug} is a ${top.category} row`,
  );
});

test('every real row satisfies the v2 invariants and the farm-plan gate', NEEDS_SNAPSHOT, () => {
  for (const row of BOARD.rows) {
    assert.ok(Number.isInteger(row.implied_value_usd) && row.implied_value_usd > 0, row.slug);
    assert.ok(row.p_launch >= 0.01 && row.p_launch <= 0.95, `${row.slug} P ${row.p_launch}`);
    assert.ok(row.fdv_if_launched_usd >= row.implied_value_usd, `${row.slug} FDV below EV`);
    assert.ok(Number.isFinite(row.fdv_if_launched_usd) && Number.isFinite(row.effective_tvl_usd), row.slug);
    assert.ok(row.farm_steps.length >= 3 && row.farm_steps.length <= 12, row.slug);
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      assert.ok(len >= 20 && len <= 600, `${row.slug} step of ${len} chars`);
    }
  }
});
