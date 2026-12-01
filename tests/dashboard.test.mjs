// Dashboard tests: app.js is a browser IIFE, so it is loaded into a vm
// context with a stubbed window/document — just enough DOM for the script
// to boot against. That exercises the real boot guards: the pure formatters
// (via the window.RADAR_TEST_HOOKS the script exposes), the missing-data
// error state, and the empty-board state, with no browser involved.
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

function boot(radar, { loadFailed = false } = {}) {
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
    location: { hash: '' },
    console,
  });
  vm.runInContext(APP_JS, context, { filename: 'dashboard/app.js' });
  return { window: windowStub, elements };
}

function counts(overrides = {}) {
  return { protocols: 758, pre_token: 342, watchlist: 40, live: 416, ...overrides };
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
    fdv_if_launched_usd: 246_913_578,
    effective_tvl_usd: 120_000_000,
    est_airdrop_pool_usd: 7_407_407,
    farmer_yield_bps: 617,
    sybil_tier: 'Low',
    factors: {
      fdv_tvl: 60_000_000, m_econ: 0.92, m_mom: 1.05, m_age: 1.1, m_chain: 1.05,
      p_cat: 0.5, f_entity: 1, f_age_hazard: 1, age_months: 17.5, age_recorded: true,
    },
    why: ['because'],
    farm_steps: ['step one, long enough'],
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
  const radar = { counts: counts(), rows: [row()] };
  const { elements } = boot(radar);
  assert.equal(elements.get('live-body').innerHTML, '');
  assert.match(elements.get('board-body').innerHTML, /Example/);
});

test('rows = [] renders a clean no-data state: no crash, no NaN, no undefined', () => {
  const { elements } = boot({ counts: counts({ pre_token: 0 }), rows: [], live: [] });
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

test('a normal board renders rows, stats and the set-aside list', () => {
  const radar = {
    counts: counts(),
    rows: [row(), row({ slug: 'second', name: 'Second <Protocol>', rank: 2, watchlist: false })],
    live: [{ slug: 'live', name: 'Live One', symbol: 'LIVE', category: 'Dexs', tvl_usd: 5e8, mcap_usd: 9e8 }],
  };
  const { elements } = boot(radar);
  const body = elements.get('board-body').innerHTML;
  assert.match(body, /Example/);
  assert.match(body, /Second &lt;Protocol&gt;/, 'protocol names are escaped in the board');
  assert.ok(!body.includes('<Protocol>'), 'no raw markup from data reaches the page');
  assert.match(elements.get('stats').innerHTML, /top expected value: Example/);
  assert.match(elements.get('live-body').innerHTML, /Live One/);
  assert.equal(elements.get('row-count').textContent, '2 of 2 protocols');
});
