// Model tests: the implied-value computation on snapshot-shaped rows and on
// the edge cases a malformed or extreme record could produce. Every score
// must stay finite — a NaN or Infinity implied value would poison the sort,
// the clamp in buildBoard, and the gate check downstream.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { ageDays, buildRadar, categoryPrior, parseSnapshot, recordsNoToken, score } from '../lib/model.ts';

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
  const { implied, factors } = score(p, AS_OF);
  assert.ok(Number.isFinite(implied), `implied not finite for ${JSON.stringify(p)}`);
  assert.ok(implied > 0, 'implied must stay positive');
  for (const [key, value] of Object.entries(factors)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `factor ${key} not finite`);
  }
  return implied;
}

test('a normal snapshot-shaped row scores a finite, positive implied value', () => {
  const implied = assertFiniteScore(protocol());
  // 3.4 * (1.2e8)^0.85 * 1.10 * momentum * seasoning * 1 — order of $1e8.
  assert.ok(implied > 1e7 && implied < 1e9, `implied ${implied} outside the expected band`);
});

test('zero TVL still scores finite (the size curve clamps its base at 1)', () => {
  const implied = assertFiniteScore(protocol({ tvl_usd: 0 }));
  assert.ok(implied >= 1, 'zero-TVL floor keeps the value at the scale constant or above');
});

test('negative TVL cannot produce NaN from the fractional power', () => {
  assertFiniteScore(protocol({ tvl_usd: -50_000_000 }));
});

test('missing and null optional fields fall back instead of poisoning the score', () => {
  assertFiniteScore(protocol({ change_7d: null, listed_at: null, category: null, mcap_usd: null }));
  const bare = protocol();
  delete bare.change_7d;
  // An absent change_7d is not === null, so momentum reads it as a number;
  // the parse-time normalisation (tested below) is what protects the model.
  const snap = parseSnapshot(snapshotOf([bare]));
  assert.equal(snap.protocols[0].change_7d, null);
  assertFiniteScore(snap.protocols[0]);
});

test('a strongly negative 7-day change saturates through tanh, never below the floor', () => {
  const crashed = assertFiniteScore(protocol({ change_7d: -95 }));
  const { factors } = score(protocol({ change_7d: -95 }), AS_OF);
  assert.ok(factors.momentum_mult > 0.6 && factors.momentum_mult < 0.66, `momentum ${factors.momentum_mult}`);
  assert.ok(crashed > 0);
});

test('empty chains are safe: breadth is neutral and the farm plan still builds', () => {
  assertFiniteScore(protocol({ chains: [] }));
  const { factors } = score(protocol({ chains: [] }), AS_OF);
  assert.equal(factors.breadth_mult, 1);
});

test('an unrecorded listing date is treated as 300 days, a future date as 0', () => {
  assert.equal(ageDays(AS_OF, null), null);
  assert.equal(ageDays(AS_OF, 'not-a-date'), null);
  assert.equal(ageDays(AS_OF, '2027-01-01'), 0);
  const { factors } = score(protocol({ listed_at: null }), AS_OF);
  assert.equal(factors.age_days, 300);
  assert.equal(factors.age_recorded, false);
});

test('category priors: unknown and null categories take the default, named ones their prior', () => {
  assert.equal(categoryPrior(null), 0.8);
  assert.equal(categoryPrior('No Such Category'), 0.8);
  assert.equal(categoryPrior('CEX'), 0.03);
  assert.equal(categoryPrior('Dexs'), 1.15);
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
