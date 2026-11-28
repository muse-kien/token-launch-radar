// Token Launch Radar — the model.
//
// The snapshot (DefiLlama, frozen 2026-11-14) records 758 protocols at or
// above $5M of TVL. 342 of them record no token: both their CoinGecko id and
// their ticker are null. This module ranks exactly those 342 by an implied
// value — what a token would plausibly be worth if the protocol issued one
// at the record it has today — and writes a concrete farm plan for each.
//
// The implied value is derived from the snapshot's own fields only:
//
//   implied = 3.4 * TVL^0.85                       (size curve)
//           * category prior                        (launch plausibility)
//           * (1 + 0.35 * tanh(change_7d / 12))     (momentum)
//           * (0.85 + 0.35 * ln(1+age) / ln(1+2190)) (time with no token)
//           * (1 + 0.05 * log2(chains))             (chain breadth)
//
// Why these shapes:
// - TVL^0.85, not TVL: a launch does not capitalise at full TVL, and the
//   sub-linear curve stops a $13B custodial balance from crushing a $300M
//   protocol that is a far likelier launch. The 3.4 scale puts the strongest
//   independent protocols in the hundreds of millions, where comparable
//   launches (curator and DEX tokens) actually priced.
// - The category prior is the model's judgement about the class, never
//   about a named protocol: independent DeFi protocols whose token would
//   carry fees and governance score at or above 1; custodial exchange
//   balances and wrapped or staked pass-throughs of a token that already
//   trades score far below 1, because there is no launch of their own to
//   price — the same distinction the house's watchlist rule draws.
// - Momentum saturates through tanh, so a one-week spike cannot dominate:
//   +12% over seven days is worth about +27%, +50% about +34%.
// - Age rewards seasoning: a protocol tracked for years with no token has
//   had every chance to launch and has not, which is exactly the backlog a
//   launch radar exists to watch. An unrecorded listing date is treated as
//   300 days and the dashboard says so.
// - Breadth is a small bonus: each doubling of the chain count adds 5%.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Factors {
  base: number; // the size curve's output, before any multiplier
  category_mult: number;
  momentum_mult: number;
  age_mult: number;
  breadth_mult: number;
  age_days: number; // the age the model used (300 when unrecorded)
  age_recorded: boolean;
}

export interface BoardRow {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  category: string | null;
  tvl_usd: number;
  farm_steps: string[];
}

export interface RadarRow extends BoardRow {
  change_7d: number | null;
  chains: string[];
  listed_at: string | null;
  watchlist: boolean;
  factors: Factors;
  why: string[];
}

export interface LiveRow {
  slug: string;
  name: string;
  symbol: string;
  category: string | null;
  tvl_usd: number;
  mcap_usd: number;
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  counts: { protocols: number; pre_token: number; watchlist: number; live: number };
  rows: RadarRow[];
  live: LiveRow[];
}

const DAY = 86_400_000;

/** Parse and lightly validate the sealed snapshot; refuse anything malformed. */
export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (typeof raw?.as_of !== 'string' || !Array.isArray(raw?.protocols) || !Array.isArray(raw?.watchlist)) {
    throw new Error('snapshot: expected as_of, protocols[] and watchlist[]');
  }
  for (const p of raw.protocols) {
    if (typeof p?.slug !== 'string' || typeof p?.name !== 'string' || typeof p?.tvl_usd !== 'number') {
      throw new Error('snapshot: a protocol is missing its slug, name or tvl_usd');
    }
    // A JSON literal like 1e999 parses to Infinity while still reading as a
    // 'number' above; an infinite TVL would poison every score it touches.
    if (!Number.isFinite(p.tvl_usd)) {
      throw new Error(`snapshot: protocol ${p.slug} has a non-finite tvl_usd`);
    }
    // The sealed snapshot always carries these fields in shape; the defaults
    // below only keep a malformed record from throwing deep inside the model
    // (chains is dereferenced by score/homeChain, the rest feed null checks).
    if (!Array.isArray(p.chains)) p.chains = [];
    if (p.category !== null && typeof p.category !== 'string') p.category = null;
    if (p.change_7d !== null && (typeof p.change_7d !== 'number' || !Number.isFinite(p.change_7d))) p.change_7d = null;
    if (p.mcap_usd !== null && (typeof p.mcap_usd !== 'number' || !Number.isFinite(p.mcap_usd))) p.mcap_usd = null;
  }
  return raw;
}

/** A protocol records no token when both token fields are null. */
export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/** Whole days from listed_at to as_of (UTC), or null when no date is recorded. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.round((end - start) / DAY));
}

// The category prior: one multiplier per DefiLlama category, argued in the
// header. Classes that are pass-throughs of a token that already trades, or
// custodial balances of an off-chain company, sit far below 1 on purpose.
const CATEGORY_PRIOR = new Map<string, number>([
  ['Risk Curators', 1.2],
  ['Dexs', 1.15],
  ['Onchain Capital Allocator', 1.1],
  ['Lending', 1.1],
  ['Derivatives', 1.1],
  ['Prediction Market', 1.1],
  ['RWA', 1.05],
  ['CDP', 1.0],
  ['CDP Manager', 1.0],
  ['Chain', 1.0],
  ['Payments', 1.0],
  ['Insurance', 1.0],
  ['Privacy', 1.0],
  ['Uncollateralized Lending', 1.0],
  ['Interest Rate Derivatives', 1.0],
  ['Yield', 0.95],
  ['Yield Aggregator', 0.95],
  ['Liquidity Manager', 0.95],
  ['Options Vault', 0.95],
  ['Indexes', 0.95],
  ['OTC Marketplace', 0.95],
  ['Basis Trading', 0.9],
  ['Crypto Card Issuer', 0.9],
  ['Governance Incentives', 0.9],
  ['Farm', 0.85],
  ['Leveraged Farming', 0.85],
  ['Dual-Token Stablecoin', 0.8],
  ['CeDeFi', 0.35],
  ['Staking Pool', 0.25],
  ['Stablecoin Wrapper', 0.25],
  ['Restaking', 0.25],
  ['Decentralized BTC', 0.2],
  ['Cross Chain Bridge', 0.12],
  ['Liquid Staking', 0.07],
  ['Bridge', 0.06],
  ['Liquid Restaking', 0.06],
  ['Restaked BTC', 0.05],
  ['Anchor BTC', 0.05],
  ['Canonical Bridge', 0.045],
  ['CEX', 0.03],
]);

export function categoryPrior(category: string | null): number {
  if (category === null) return 0.8;
  return CATEGORY_PRIOR.get(category) ?? 0.8;
}

/** Score one pre-token protocol: the implied value and every factor behind it. */
export function score(p: Protocol, asOf: string): { implied: number; factors: Factors } {
  const base = 3.4 * Math.pow(Math.max(p.tvl_usd, 1), 0.85);
  const category_mult = categoryPrior(p.category);
  const momentum_mult = p.change_7d === null ? 1 : 1 + 0.35 * Math.tanh(p.change_7d / 12);
  const recorded = ageDays(asOf, p.listed_at);
  const age_days = recorded ?? 300;
  const age_mult = 0.85 + 0.35 * Math.min(1, Math.log(1 + age_days) / Math.log(1 + 2190));
  const breadth_mult = 1 + 0.05 * Math.log2(Math.max(1, p.chains.length));
  const implied = base * category_mult * momentum_mult * age_mult * breadth_mult;
  return {
    implied,
    factors: { base, category_mult, momentum_mult, age_mult, breadth_mult, age_days, age_recorded: recorded !== null },
  };
}

const usd = (n: number): string =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`;

/** Plain-language reasons for a row's place, each generated from its own figures. */
export function whyRanked(p: Protocol, f: Factors, rank: number, fieldSize: number): string[] {
  const why: string[] = [];
  why.push(
    `TVL of ${usd(p.tvl_usd)} feeds the size curve (TVL^0.85), which values scale but compresses it: the base is ${usd(f.base)} before any judgement is applied.`,
  );
  const cat = p.category ?? 'an unclassified category';
  if (f.category_mult >= 1) {
    why.push(
      `${cat} carries a category prior of x${f.category_mult.toFixed(2)}: independent protocols of this class launch tokens that carry real fees and governance, so the model prices the class at or above par.`,
    );
  } else if (f.category_mult >= 0.5) {
    why.push(
      `${cat} carries a category prior of x${f.category_mult.toFixed(2)}: the class launches tokens, but part of its TVL is pass-through value, so the model discounts it below par.`,
    );
  } else {
    why.push(
      `${cat} carries a category prior of only x${f.category_mult.toFixed(2)}: this is a custodial balance or a wrapped/staked pass-through of value that already has a token or an owner, so there is little launch of its own to price, however large the TVL.`,
    );
  }
  if (p.change_7d === null) {
    why.push('DefiLlama reports no 7-day TVL change, so momentum is neutral (x1.00) rather than guessed.');
  } else {
    const dir = p.change_7d >= 0 ? 'grew' : 'shrank';
    why.push(
      `TVL ${dir} ${Math.abs(p.change_7d).toFixed(1)}% in the seven days to the snapshot; the saturating momentum term turns that into x${f.momentum_mult.toFixed(2)}.`,
    );
  }
  if (f.age_recorded) {
    why.push(
      `DefiLlama has tracked it since ${p.listed_at} — ${f.age_days} days with no token recorded — and the seasoning term pays x${f.age_mult.toFixed(2)} for that backlog.`,
    );
  } else {
    why.push(
      `No listing date is recorded, so the model treats it as 300 days old (seasoning x${f.age_mult.toFixed(2)}) instead of inventing a history.`,
    );
  }
  if (p.chains.length > 1) {
    why.push(`It runs on ${p.chains.length} chains (${p.chains.slice(0, 4).join(', ')}${p.chains.length > 4 ? ', ...' : ''}), worth a breadth factor of x${f.breadth_mult.toFixed(2)}.`);
  }
  why.push(`That combination places it #${rank} of ${fieldSize} pre-token protocols on this board.`);
  return why;
}

// ---------------------------------------------------------------------------
// Farm plans. Each plan is assembled from its category's playbook and the
// protocol's own figures: the chain a farmer would actually work on (the
// cheapest of the chains it runs on), the gas that chain charges, a working
// capital tier scaled to the protocol's size, its 7-day momentum and its
// age. No two rows share a plan unless their figures genuinely coincide.
// ---------------------------------------------------------------------------

interface FarmCtx {
  name: string;
  category: string;
  chain: string;
  gas: string;
  capital: string;
  tvl: string;
  chains: number;
}

// Cheapest-first order a farmer would pick a home chain from.
const CHAIN_PREFERENCE = [
  'Base', 'Arbitrum', 'Optimism', 'Solana', 'Polygon', 'Avalanche', 'Binance',
  'Monad', 'Hyperliquid L1', 'Tron', 'Sonic', 'Ethereum', 'Bitcoin',
];

const CHAIN_GAS = new Map<string, string>([
  ['Ethereum', 'budget $4-$12 of gas per transaction at ordinary mainnet rates'],
  ['Bitcoin', 'budget $1-$3 per transaction in fees'],
  ['Solana', 'budget about $0.02 per transaction in fees'],
  ['Tron', 'budget about $0.30 per transaction in fees'],
]);

function gasFor(chain: string): string {
  const known = CHAIN_GAS.get(chain);
  if (known !== undefined) return known;
  return 'budget $0.05-$0.40 of gas per transaction at ordinary layer-2 rates';
}

function homeChain(p: Protocol): string {
  for (const wanted of CHAIN_PREFERENCE) if (p.chains.includes(wanted)) return wanted;
  return p.chains[0] ?? 'Ethereum';
}

function capitalTier(tvl: number): string {
  if (tvl >= 5e8) return '$1,000-$5,000';
  if (tvl >= 5e7) return '$500-$2,000';
  return '$100-$500';
}

const fill = (template: string, c: FarmCtx): string =>
  template
    .replaceAll('{name}', c.name)
    .replaceAll('{chain}', c.chain)
    .replaceAll('{gas}', c.gas)
    .replaceAll('{capital}', c.capital)
    .replaceAll('{tvl}', c.tvl)
    .replaceAll('{category}', c.category);

// The shared opening move: a fresh, funded wallet and a read of the docs.
const OPEN =
  'Open a fresh wallet for {name} and fund it on {chain}: {capital} of working capital plus gas money ({gas}). One wallet per protocol keeps any future snapshot claim clean and attributable.';

// The shared closing moves: a weekly cadence and a paper trail.
const CADENCE =
  'Repeat the core action on a weekly cadence for at least 8-12 weeks rather than in one burst: sustained activity across many weeks is what points programs and snapshots usually reward, and it caps your gas spend at a predictable weekly rate.';
const RECORDS =
  'Keep a dated log of every deposit, trade and claim with transaction hashes, and re-check the position monthly: if {name} announces a points program, a snapshot or a token, the log is your proof of early, consistent use.';

// Category playbooks: the core actions between the opening and the cadence.
const PLAYBOOKS = new Map<string, string[]>([
  ['Dexs', [
    'Make your first swaps on {name} through its {chain} deployment: 3-5 swaps of $50-$200 each across different pairs, so your wallet shows real trading flow rather than one test trade ({gas} per swap).',
    'Add a small liquidity position ($200-$500) in a major pair on {name} and leave it in place: liquidity providers who stay through volatility are the wallets DEX snapshots tend to favour over hit-and-run depositors.',
    'Route one ordinary trade a week through {name} instead of a larger aggregator, even when the price is a cent worse: consistent weekly volume at a modest size is cheaper than a single large wash of volume.',
  ]],
  ['Lending', [
    'Supply {capital} of a major asset (ETH or a large stablecoin) to {name} on {chain} and leave it supplied: lenders are the position every lending protocol counts, and {gas} makes the entry a one-off cost.',
    'Borrow a small amount against the supply (keep health factor above 2) and repay it within a few days: a completed borrow-and-repay cycle marks the wallet as a two-sided user, not a passive parker of funds.',
    'Roll the supply position once a month - withdraw a part and re-supply - so the wallet keeps showing fresh interactions across the whole farming window instead of one old deposit.',
  ]],
  ['Risk Curators', [
    'Deposit {capital} into one of the main vaults {name} curates on {chain}: curator vaults distribute any future reward to depositors of record, and the deposit itself costs one transaction ({gas}).',
    'Split the deposit across two vaults with different strategies rather than concentrating in the highest-yield one: it doubles the strategy exposure any snapshot of depositors would count.',
    'Withdraw and re-deposit a slice (about a quarter) every 4-6 weeks so the wallet shows continuing, deliberate use of the curator across the season, not a single forgotten deposit.',
  ]],
  ['Onchain Capital Allocator', [
    'Allocate {capital} through {name} on {chain} into its flagship strategy and hold the position: allocator protocols count capital that stays allocated, and entry costs a single deposit transaction ({gas}).',
    'Rebalance once a quarter between two of its strategies when it offers more than one: a wallet that has used the allocation machinery itself reads as a real user in any activity review.',
  ]],
  ['RWA', [
    'Complete the onboarding and any KYC {name} requires, then subscribe {capital} to its flagship real-world-asset product on {chain}: verified, subscribed accounts are the scarce set in RWA, and onboarding is a one-off time cost of about 30 minutes.',
    'Hold the subscription through at least two full yield or reporting cycles instead of redeeming early: RWA snapshots reward duration, and early redemption usually forfeits the accrual that matters.',
    'Add a second, smaller subscription in a different product line if one opens: breadth across an RWA issuer\'s products is cheap once the KYC is done.',
  ]],
  ['Yield', [
    'Deposit {capital} into the main yield vault of {name} on {chain} and keep it there: the vault share balance is the position any points or snapshot system will read ({gas} to enter).',
    'Claim and re-compound the yield every 2-4 weeks rather than letting it sit idle: each claim is an on-chain interaction that keeps the wallet visibly active at trivial cost.',
  ]],
  ['Yield Aggregator', [
    'Deposit {capital} into an actively managed vault on {name} ({chain} deployment) and leave the shares untouched for the season: aggregator snapshots read share balances over time, not deposit counts.',
    'Move a small second deposit into a vault on a second chain if {name} runs on several: the same wallet active on two deployments is visibly broader use for the price of one extra deposit.',
  ]],
  ['Derivatives', [
    'Open and close 2-3 small perpetual positions on {name} ($50-$150 margin each) in the first week: a completed trade history, win or lose, is the activity a derivatives venue counts ({gas} per trade on {chain}).',
    'Trade a modest size once a week - one position opened and closed - building cumulative volume steadily: venues rank farmers by sustained volume, and a weekly rhythm reaches a respectable total without a single risky day.',
    'Post margin and leave a small balance resting on the venue between trades: idle margin balances are often counted separately from volume in exchange snapshots.',
  ]],
  ['CDP', [
    'Mint a small amount of the stablecoin against ETH collateral on {name}: open a vault with {capital} of collateral, draw no more than a third of its maximum debt, and keep the position healthy ({gas} on {chain}).',
    'Hold the minted stablecoin in the same wallet, or deposit it in the protocol\'s own stability pool if it runs one: both sides of the CDP - minter and holder - are positions a launch tends to recognise.',
    'Top up collateral whenever the price of the collateral asset falls 20% or more: an open, surviving vault at snapshot time is worth more than a liquidated one, and the top-up is one cheap transaction.',
  ]],
]);

// Playbooks for the pass-through classes: the honest farm is small and cheap,
// because the model itself says these are unlikely launches of their own.
const PASS_THROUGH = [
  'Hold a modest amount ({capital} at most) of the asset through {name} on {chain} rather than a rival wrapper: if any loyalty or points scheme ever attaches to the wrapper, holders of record are the set it would read ({gas}).',
  'Keep the position in one wallet and avoid churning it in and out: for a pass-through product, a long unbroken holding history is the only signal worth having, and every move costs fees.',
];

const FALLBACK_CORE = [
  'Use the main product of {name} on {chain} with {capital} of working capital, the way an ordinary user would: one genuine position or trade, held rather than flipped ({gas} per transaction).',
  'Return for one further genuine interaction every 2-3 weeks - a second deposit, a rebalance, a claim - so the wallet\'s history spans the season instead of a single day.',
];

function coreSteps(p: Protocol, c: FarmCtx): string[] {
  const cat = p.category ?? '';
  const book = PLAYBOOKS.get(cat);
  if (book !== undefined && book.length > 0) return book.map((t) => fill(t, c));
  if (['Bridge', 'Canonical Bridge', 'Cross Chain Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaking', 'Restaked BTC', 'Anchor BTC', 'Stablecoin Wrapper', 'Staking Pool'].includes(cat)) {
    return PASS_THROUGH.map((t) => fill(t, c));
  }
  if (cat === 'CEX') {
    return [
      fill('Complete full KYC on {name} and make one spot trade of $100-$300: for a custodial exchange the account itself, verified and active, is the only position there is to farm, and it costs trading fees of about 0.1% rather than gas.', c),
      fill('Keep a modest balance ({capital} at most) on the exchange and trade small amounts monthly: exchanges that ever list their own token reward account age and activity history, not one large deposit.', c),
    ];
  }
  if (cat === 'Chain') {
    return [
      fill('Bridge {capital} to the chain and make it your active wallet there for a few weeks: native-chain launches reward wallets with genuine on-chain history - transactions, not just a balance ({gas}).', c),
      fill('Use 3-5 different applications on the chain (a DEX, a lending market, an NFT mint) so the wallet\'s history reads as a resident user of the chain rather than a passer-through.', c),
    ];
  }
  return FALLBACK_CORE.map((t) => fill(t, c));
}

/** A momentum step that only appears when the snapshot reports a 7-day move. */
function momentumStep(p: Protocol, c: FarmCtx): string | null {
  if (p.change_7d === null) return null;
  if (p.change_7d >= 5) {
    return fill(
      `Move promptly: {name}'s TVL grew ${p.change_7d.toFixed(1)}% in the seven days before the snapshot, and fast-growing protocols are the ones whose points programs and snapshots tend to arrive first - being early in the queue is worth more here than size.`,
      c,
    );
  }
  if (p.change_7d <= -10) {
    return fill(
      `Size down and be patient: {name}'s TVL fell ${Math.abs(p.change_7d).toFixed(1)}% in the seven days before the snapshot, so keep to the low end of the capital range and let the weekly cadence, not new money, build the position.`,
      c,
    );
  }
  return null;
}

/** The full farm plan for one protocol: 5-8 steps, each 20-600 characters. */
export function farmPlan(p: Protocol): string[] {
  const chain = homeChain(p);
  const ctx: FarmCtx = {
    name: p.name,
    category: p.category ?? 'this category',
    chain,
    gas: gasFor(chain),
    capital: capitalTier(p.tvl_usd),
    tvl: usd(p.tvl_usd),
    chains: p.chains.length,
  };
  const steps: string[] = [fill(OPEN, ctx), ...coreSteps(p, ctx)];
  const momentum = momentumStep(p, ctx);
  if (momentum !== null) steps.push(momentum);
  if (p.chains.length >= 4) {
    steps.push(
      fill(
        'Repeat the core action on a second chain where {name} also runs: it operates on {chains} chains, and a wallet visible on two deployments is broader use than the same volume twice on one chain.',
        { ...ctx, chains: p.chains.length },
      ).replace('{chains}', String(p.chains.length)),
    );
  }
  steps.push(fill(CADENCE, ctx), fill(RECORDS, ctx));
  return steps;
}

/** Rank every protocol that records no token; clamp values to be non-increasing. */
export function buildBoard(snapshot: Snapshot): RadarRow[] {
  const field = snapshot.protocols.filter(recordsNoToken);
  const watch = new Set(snapshot.watchlist);
  const scored = field.map((p) => ({ p, ...score(p, snapshot.as_of) }));
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const rows: RadarRow[] = [];
  let previous = Number.POSITIVE_INFINITY;
  scored.forEach((s, i) => {
    const rank = i + 1;
    let value = Math.max(1, Math.round(s.implied));
    if (value > previous) value = previous; // rounding must never break the order
    previous = value;
    rows.push({
      slug: s.p.slug,
      name: s.p.name,
      rank,
      implied_value_usd: value,
      category: s.p.category,
      tvl_usd: s.p.tvl_usd,
      farm_steps: farmPlan(s.p),
      change_7d: s.p.change_7d,
      chains: s.p.chains,
      listed_at: s.p.listed_at,
      watchlist: watch.has(s.p.slug),
      factors: s.factors,
      why: whyRanked(s.p, s.factors, rank, field.length),
    });
  });
  return rows;
}

/** Protocols whose token already trades, set aside: the board's control group. */
export function liveSetAside(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !recordsNoToken(p) && p.mcap_usd !== null && p.symbol !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, 24)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      symbol: p.symbol as string,
      category: p.category,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd as number,
    }));
}

export function buildRadar(snapshot: Snapshot): Radar {
  const rows = buildBoard(snapshot);
  const live = liveSetAside(snapshot);
  return {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    counts: {
      protocols: snapshot.protocols.length,
      pre_token: rows.length,
      watchlist: snapshot.watchlist.length,
      live: snapshot.protocols.filter((p) => !recordsNoToken(p)).length,
    },
    rows,
    live,
  };
}

/** The dashboard's data file, written beside the page in /output. */
export function dataScript(radar: Radar): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/** Self-check against the gate's board rules; returns the first problem or null. */
export function boardIssue(rows: RadarRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board holds ${rows.length} rows, outside 100-4000`;
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const seen = new Set<string>();
  let previous = Number.POSITIVE_INFINITY;
  let allEqual = true;
  for (const row of rows) {
    if (!bySlug.has(row.slug)) return `row names a slug the snapshot does not hold: ${row.slug}`;
    if (seen.has(row.slug)) return `slug appears twice: ${row.slug}`;
    seen.add(row.slug);
    if (row.rank !== seen.size) return `ranks are not 1..N in order at ${row.slug}`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 1e14) {
      return `implied value out of range at ${row.slug}`;
    }
    if (row.implied_value_usd > previous) return `implied value rises at rank ${row.rank}`;
    if (row.implied_value_usd !== rows[0].implied_value_usd) allEqual = false;
    previous = row.implied_value_usd;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `farm plan length out of range at ${row.slug}`;
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `farm step of ${len} chars at ${row.slug}`;
    }
  }
  if (allEqual) return 'every implied value is the same';
  for (const slug of snapshot.watchlist) if (!seen.has(slug)) return `watchlist slug missing from the board: ${slug}`;
  return null;
}
