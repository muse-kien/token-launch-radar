// Token Launch Radar — the model, version 2.
//
// The snapshot (DefiLlama, frozen 2026-11-14) records 758 protocols at or
// above $5M of TVL. 342 of them record no token: both their CoinGecko id and
// their ticker are null. This module ranks exactly those 342 — rows are
// never deleted, the board always holds all 342 — by an expected value:
//
//   implied_value_usd = max(1, round(P_launch x FDV_if_launched))
//
//   FDV_if_launched = FDV_tvl x M_econ x M_mom x M_age x M_chain
//   FDV_tvl = anchor[cat] x $100M x (effective_tvl / $100M) ^ beta[cat]
//   effective_tvl = max(tvl_usd x haircut[cat], $500K)
//   P_launch = clamp(P_cat x f_entity x f_age_hazard, 0.01, 0.95)
//
// Why the decomposition replaces the v1 single score: v1 multiplied TVL by
// a category prior and implicitly set P(launch) = 1.0 for everything, so
// the top of its board was three B2B risk curators (Sentora Curator,
// Steakhouse Financial, Gauntlet) plus Veda and USDD — protocols whose TVL
// is other people's money under management, or (USDD) a stablecoin issuer
// that already has its token in all but DefiLlama's record. Version 2
// separates the two questions a launch radar actually asks: IF this
// protocol launched, what would the token be worth (FDV_if_launched), and
// HOW LIKELY is a launch of its own at all (P_launch)? A curator's TVL is
// haircut to the fee-bearing slice before it is priced, its category
// carries a low base launch rate, and named non-launchers carry an
// explicit editorial entity penalty (see f_entity below).
//
// Every figure derives from the snapshot's own fields: slug, name,
// category, chains, tvl_usd, change_7d (in PER CENT units), listed_at.
// The snapshot carries NO fee, revenue or volume fields and no 30-day
// change, so M_econ's fee blend below is a real, guarded code path whose
// no-data fallback is what actually runs on this snapshot — see the
// comment on econAdjustment. No fee number is ever invented.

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
  // Not present in the sealed snapshot. Typed here so the fee blend in
  // econAdjustment can consume them if a future snapshot ever ships them.
  fees_30d?: number | null;
  revenue_30d?: number | null;
  volume_30d?: number | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

/** Every factor behind one row's FDV and launch probability. */
export interface Factors {
  fdv_tvl: number; // FDV from TVL alone, before any multiplier
  m_econ: number; // fee/revenue blend adjustment (fallback discount on this snapshot)
  m_mom: number; // winsorized momentum from change_7d
  m_age: number; // inverted-U seasoning term on FDV
  m_chain: number; // chain quality x breadth
  p_cat: number; // the category's base launch probability
  f_entity: number; // editorial non-launcher penalty (1 unless overridden)
  f_age_hazard: number; // launch hazard decay for long-unlaunched protocols
  age_months: number; // the age the model used (12 when unrecorded)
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
  // v2 decomposition, carried in data.js only (never in board.json):
  p_launch: number;
  fdv_if_launched_usd: number;
  effective_tvl_usd: number;
  est_airdrop_pool_usd: number;
  farmer_yield_bps: number;
  sybil_tier: 'High' | 'Med' | 'Low';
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
const DAYS_PER_MONTH = 30.4375;

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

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

// ---------------------------------------------------------------------------
// The category kernel: one row per DefiLlama category.
//
//   haircut — the share of TVL that is the protocol's own fee-bearing base.
//     A risk curator's TVL is clients' money under management, so only a
//     quarter of it is priced; a CEX row is a custodial balance, a tenth.
//     Bridge classes (Bridge, Cross Chain Bridge, Canonical Bridge) haircut
//     to 0.35 (v2.2): bridge TVL is custodial pass-through of other chains'
//     assets earning no protocol-owned carry, so it slots between Risk
//     Curators (0.25) and Yield wrappers (0.55). The bridge anchors, betas
//     and P_cat values stay unchanged — only the ownership haircut moves.
//   anchor — FDV per $100M of effective TVL at the reference size.
//   beta — how sub-linearly FDV grows with effective TVL (all < 1).
//   pCat — the class's base probability of launching a token of its own.
// Any category not listed — and a null category — uses the DEFAULT row.
// ---------------------------------------------------------------------------

export interface CategoryParams {
  haircut: number;
  anchor: number;
  beta: number;
  pCat: number;
}

const DEFAULT_PARAMS: CategoryParams = { haircut: 0.8, anchor: 0.6, beta: 0.72, pCat: 0.35 };

const CATEGORY_TABLE = new Map<string, CategoryParams>([
  ['Derivatives', { haircut: 1.0, anchor: 2.2, beta: 0.68, pCat: 0.62 }],
  ['Interest Rate Derivatives', { haircut: 1.0, anchor: 1.6, beta: 0.7, pCat: 0.55 }],
  ['Prediction Market', { haircut: 1.0, anchor: 1.3, beta: 0.7, pCat: 0.55 }],
  ['Dexs', { haircut: 1.0, anchor: 1.05, beta: 0.7, pCat: 0.48 }],
  ['OTC Marketplace', { haircut: 1.0, anchor: 0.9, beta: 0.7, pCat: 0.45 }],
  ['Bridge', { haircut: 0.35, anchor: 0.9, beta: 0.7, pCat: 0.4 }],
  ['Cross Chain Bridge', { haircut: 0.35, anchor: 0.9, beta: 0.7, pCat: 0.4 }],
  ['Lending', { haircut: 1.0, anchor: 0.75, beta: 0.75, pCat: 0.5 }],
  ['Uncollateralized Lending', { haircut: 1.0, anchor: 0.7, beta: 0.75, pCat: 0.45 }],
  ['Collateral Markets', { haircut: 1.0, anchor: 0.7, beta: 0.72, pCat: 0.45 }],
  ['Onchain Capital Allocator', { haircut: 0.5, anchor: 0.35, beta: 0.72, pCat: 0.3 }],
  ['Risk Curators', { haircut: 0.25, anchor: 0.22, beta: 0.72, pCat: 0.15 }],
  ['Yield', { haircut: 0.55, anchor: 0.42, beta: 0.72, pCat: 0.42 }],
  ['Yield Aggregator', { haircut: 0.55, anchor: 0.42, beta: 0.72, pCat: 0.42 }],
  ['Liquidity Manager', { haircut: 0.55, anchor: 0.42, beta: 0.72, pCat: 0.42 }],
  ['Options Vault', { haircut: 0.55, anchor: 0.45, beta: 0.72, pCat: 0.42 }],
  ['Liquid Staking', { haircut: 0.6, anchor: 0.45, beta: 0.74, pCat: 0.45 }],
  ['Restaking', { haircut: 0.6, anchor: 0.45, beta: 0.74, pCat: 0.45 }],
  ['Liquid Restaking', { haircut: 0.6, anchor: 0.42, beta: 0.74, pCat: 0.42 }],
  ['Staking Pool', { haircut: 0.6, anchor: 0.4, beta: 0.74, pCat: 0.4 }],
  ['CDP', { haircut: 0.8, anchor: 0.55, beta: 0.74, pCat: 0.4 }],
  ['CDP Manager', { haircut: 0.6, anchor: 0.4, beta: 0.72, pCat: 0.3 }],
  ['Dual-Token Stablecoin', { haircut: 0.6, anchor: 0.3, beta: 0.74, pCat: 0.15 }],
  ['Stablecoin Wrapper', { haircut: 0.5, anchor: 0.25, beta: 0.74, pCat: 0.08 }],
  ['Basis Trading', { haircut: 0.8, anchor: 0.6, beta: 0.72, pCat: 0.45 }],
  ['RWA', { haircut: 1.0, anchor: 0.5, beta: 0.72, pCat: 0.2 }],
  ['Chain', { haircut: 1.0, anchor: 0.8, beta: 0.72, pCat: 0.45 }],
  ['Payments', { haircut: 1.0, anchor: 0.7, beta: 0.72, pCat: 0.4 }],
  ['Crypto Card Issuer', { haircut: 1.0, anchor: 0.6, beta: 0.72, pCat: 0.35 }],
  ['Insurance', { haircut: 1.0, anchor: 0.6, beta: 0.72, pCat: 0.35 }],
  ['Privacy', { haircut: 1.0, anchor: 0.7, beta: 0.72, pCat: 0.4 }],
  ['Indexes', { haircut: 0.7, anchor: 0.45, beta: 0.72, pCat: 0.38 }],
  ['Farm', { haircut: 0.7, anchor: 0.4, beta: 0.72, pCat: 0.35 }],
  ['Leveraged Farming', { haircut: 0.7, anchor: 0.45, beta: 0.72, pCat: 0.38 }],
  ['Governance Incentives', { haircut: 0.8, anchor: 0.5, beta: 0.72, pCat: 0.4 }],
  ['CeDeFi', { haircut: 0.3, anchor: 0.15, beta: 0.72, pCat: 0.05 }],
  ['Decentralized BTC', { haircut: 0.5, anchor: 0.3, beta: 0.74, pCat: 0.15 }],
  ['Restaked BTC', { haircut: 0.5, anchor: 0.28, beta: 0.74, pCat: 0.12 }],
  ['Anchor BTC', { haircut: 0.5, anchor: 0.28, beta: 0.74, pCat: 0.12 }],
  ['Canonical Bridge', { haircut: 0.35, anchor: 0.5, beta: 0.7, pCat: 0.06 }],
  ['CEX', { haircut: 0.1, anchor: 0.05, beta: 0.7, pCat: 0.02 }],
]);

export function categoryParams(category: string | null): CategoryParams {
  if (category === null) return DEFAULT_PARAMS;
  return CATEGORY_TABLE.get(category) ?? DEFAULT_PARAMS;
}

/** FDV from TVL alone: the kernel's size term, before any multiplier. */
export function fdvFromTvl(category: string | null, tvlUsd: number): { effectiveTvl: number; fdvTvl: number } {
  const params = categoryParams(category);
  const effectiveTvl = Math.max(tvlUsd * params.haircut, 500_000);
  const fdvTvl = params.anchor * 100e6 * Math.pow(effectiveTvl / 100e6, params.beta);
  return { effectiveTvl, fdvTvl };
}

// ---------------------------------------------------------------------------
// M_econ — the fee/revenue blend, and its honest fallback.
//
// If a protocol record carried fees_30d / revenue_30d / volume_30d, this
// function would annualize the fee take, price it at a category multiple
// (18x for perp/derivatives, 15x lending, 12x spot dex/bridge, 10x else),
// winsorize the resulting FDV_rev into [0.35 x FDV_tvl, 6 x FDV_tvl] so a
// fee spike cannot detach the price from the balance sheet, and geometric-
// blend it with FDV_tvl: FDV = FDV_tvl^(1-w) x FDV_rev^w, with w = 0.65 for
// derivatives/DEX classes, 0.45 for lending, 0.30 for yield/staking/CDP
// classes (0.30 elsewhere). Non-finite or trivial (<= $10K annualized) fee
// data falls back to w = 0. The blend's ratio to FDV_tvl is M_econ.
//
// The sealed snapshot carries NONE of those fields — no row has fees,
// revenue or volume — so on this snapshot the blend never runs and the
// fallback below is what every row actually gets: a documented
// data-completeness discount of 0.92 for the flow categories whose value
// is mostly fee flow the snapshot cannot see (Derivatives, Interest Rate
// Derivatives, Dexs, Lending, OTC Marketplace, Prediction Market), and
// 1.00 for everything else. No fee number is invented anywhere.
// ---------------------------------------------------------------------------

const FLOW_CATEGORIES = new Set([
  'Derivatives', 'Interest Rate Derivatives', 'Dexs', 'Lending', 'OTC Marketplace', 'Prediction Market',
]);

function feeMultiple(category: string | null): number {
  switch (category) {
    case 'Derivatives':
    case 'Interest Rate Derivatives':
      return 18;
    case 'Lending':
    case 'Uncollateralized Lending':
    case 'Collateral Markets':
      return 15;
    case 'Dexs':
    case 'Bridge':
    case 'Cross Chain Bridge':
    case 'Canonical Bridge':
    case 'OTC Marketplace':
      return 12;
    default:
      return 10;
  }
}

function blendWeight(category: string | null): number {
  switch (category) {
    case 'Derivatives':
    case 'Interest Rate Derivatives':
    case 'Dexs':
      return 0.65;
    case 'Lending':
    case 'Uncollateralized Lending':
    case 'Collateral Markets':
      return 0.45;
    case 'Yield':
    case 'Yield Aggregator':
    case 'Liquidity Manager':
    case 'Options Vault':
    case 'Liquid Staking':
    case 'Restaking':
    case 'Liquid Restaking':
    case 'Staking Pool':
    case 'CDP':
    case 'CDP Manager':
    case 'Dual-Token Stablecoin':
    case 'Stablecoin Wrapper':
    case 'Basis Trading':
    case 'Indexes':
    case 'Farm':
    case 'Leveraged Farming':
      return 0.3;
    default:
      return 0.3;
  }
}

/** Annualized fee take from whichever flow fields a record carries, or null. */
function annualizedFees(p: Protocol): number | null {
  const annualize = (v: number | null | undefined): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? (v * 365) / 30 : null;
  const fees = annualize(p.fees_30d);
  if (fees !== null) return fees;
  const revenue = annualize(p.revenue_30d);
  if (revenue !== null) return revenue;
  // Last resort: a blended 15 bps take on volume. Still guarded below.
  const volume = annualize(p.volume_30d);
  if (volume !== null) return volume * 0.0015;
  return null;
}

export function econAdjustment(p: Protocol, fdvTvl: number): number {
  const annFees = annualizedFees(p);
  if (annFees !== null && Number.isFinite(annFees) && annFees > 10_000 && fdvTvl > 0) {
    const fdvRevRaw = annFees * feeMultiple(p.category);
    const fdvRev = clamp(fdvRevRaw, 0.35 * fdvTvl, 6 * fdvTvl); // winsorized
    const w = blendWeight(p.category);
    const blended = Math.pow(fdvTvl, 1 - w) * Math.pow(fdvRev, w);
    return blended / fdvTvl;
  }
  // The path that runs on this snapshot: no fee data exists to blend.
  return p.category !== null && FLOW_CATEGORIES.has(p.category) ? 0.92 : 1.0;
}

// ---------------------------------------------------------------------------
// M_mom — winsorized momentum. change_7d is in PER CENT units and the
// snapshot's range is wild (min -72.7, max +4448.5, median about -6.8), so
// the raw move is clamped to [-40%, +150%] and passed through asinh, which
// behaves linearly near zero and logarithmically in the tails. There is no
// 30-day change field in the snapshot, so 7 days is all this term sees.
// ---------------------------------------------------------------------------

export function momentumMult(change7d: number | null): number {
  if (change7d === null) return 1;
  const g = clamp(change7d / 100, -0.4, 1.5);
  return clamp(1 + 0.22 * Math.asinh(g / 0.45), 0.74, 1.42);
}

// ---------------------------------------------------------------------------
// M_age — an inverted U on FDV. A protocol needs seasoning before a launch
// prices well (the ramp over the first two months), holds a plateau with a
// gentle hump out to two years, then decays: a protocol that has run five
// years with no token is telling the market something. A missing listing
// date is treated as 12 months and flagged, never invented precisely.
// ---------------------------------------------------------------------------

export function ageMult(months: number): number {
  if (months < 2) return 0.55 + 0.225 * months;
  if (months <= 24) return 1 + 0.15 * Math.sin((Math.PI * (months - 2)) / 22);
  if (months <= 60) return 1 - (0.55 * (months - 24)) / 36;
  // Past five years the linear decay continues to its 0.40 floor instead of
  // jumping there: at 60 months the decay reads 0.45, and it reaches 0.40
  // at about 63 months, flat after that — no step at the boundary.
  return Math.max(0.4, 1 - (0.55 * (months - 24)) / 36);
}

/** The launch hazard: after 30 months unlaunched, each further month decays. */
export function ageHazard(months: number): number {
  return Math.exp(-Math.max(0, months - 30) / 36);
}

// ---------------------------------------------------------------------------
// M_chain — chain quality times a small breadth bonus. The snapshot lists
// chain NAMES only, with no TVL share per chain, so Q is the simple average
// of the per-chain weights over the protocol's chains — an honest average,
// not a TVL-weighted one the data cannot support.
// ---------------------------------------------------------------------------

const CHAIN_WEIGHT = new Map<string, number>([
  ['Base', 1.22], ['Hyperliquid L1', 1.22], ['Monad', 1.22], ['MegaETH', 1.22],
  ['Abstract', 1.22], ['Ink', 1.22], ['Unichain', 1.22], ['Berachain', 1.22], ['Sonic', 1.22],
  ['Ethereum', 1.05], ['Solana', 1.05], ['Arbitrum', 1.05], ['Sui', 1.05], ['Aptos', 1.05],
  ['Optimism', 0.92], ['Polygon', 0.92], ['Avalanche', 0.92], ['Linea', 0.92],
  ['Scroll', 0.92], ['Mantle', 0.92], ['Starknet', 0.92], ['zkSync Era', 0.92],
  ['Tron', 0.6], ['Binance', 0.6], ['Cronos', 0.6], ['EOS', 0.6], ['PulseChain', 0.6], ['Heco', 0.6],
]);

export function chainMult(chains: string[]): number {
  if (chains.length === 0) return 0.95;
  let sum = 0;
  for (const chain of chains) sum += CHAIN_WEIGHT.get(chain) ?? 0.95;
  const q = sum / chains.length; // simple average: no TVL shares exist
  return q * (1 + 0.04 * Math.min(3, Math.max(0, chains.length - 1)));
}

// ---------------------------------------------------------------------------
// f_entity — editorial non-launcher penalties. These are the ONLY named
// judgements in the model, and they exist because the classes alone cannot
// express them: USDD already operates a token in everything but the
// snapshot's record; Gauntlet, Steakhouse Financial, Sentora and Chaos Labs
// are B2B risk-curation firms whose business is selling services to token
// issuers, not issuing. A name that is literally a wrapped/staked
// pass-through of another asset is penalized by rule, not by name.
//
// v2.1 adds two more judgements of the same kind, because the Bridge class
// rate (0.40) cannot express them either:
//
//   * Bridged/wrapped-asset products (rule below, x0.06): a bridge whose
//     product is a pass-through representation of an asset that already
//     trades — wrapped BTC, bridged USDT — has no token of its own to
//     launch; the value it carries belongs to the underlying asset. The
//     house's own watchlist rule excludes such products for the same
//     reason. Detection is deterministic, from name/slug only.
//   * Parent-token sub-products (named, x0.12): CCIP is a Chainlink
//     product (LINK trades), Aster Bridge is the bridge arm of Aster
//     (ASTER trades), and GMX Solana is a deployment of GMX (GMX trades).
//     A sub-product of a tokened parent does not launch a second token.
//
// v2.2 adds three more named judgements of the same kinds:
//
//   * Bittensor dTAO (x0.12, parent-token sub-product): Bittensor's TAO
//     already trades; dTAO is its subnet staking AMM child slug —
//     DefiLlama leaves mcap blank on the child to avoid double-counting
//     TAO, which is why the child sits on this pre-token board at all.
//   * Figure Markets Prime and Figure Markets Exchange (x0.18 each,
//     institutional/corporate entities): Figure is a regulated corporate
//     lender; its markets sit on Provenance, whose HASH token already
//     trades — the same B2B class as the advisory-firm overrides above.
//   * RocketSwap Anubis V2 (x0.12, parent-token sub-product): a
//     version-marker iteration of a tokened parent brand — the house's
//     own watchlist rule treats names ending in a version marker as
//     sub-products, not as independent launch candidates.
// ---------------------------------------------------------------------------

const NAMED_NON_LAUNCHERS = ['gauntlet', 'steakhouse', 'sentora', 'chaos labs'];

// Parent-token sub-products: named overrides beside the USDD / advisory
// overrides above. Each is an arm or deployment of a parent whose token
// already trades, so its own launch odds are a fraction of its class rate.
const PARENT_TOKEN_SUBPRODUCTS = new Map<string, number>([
  ['ccip', 0.12], // Chainlink's interoperability product; LINK trades
  ['aster-bridge', 0.12], // the bridge arm of Aster; ASTER trades
  ['gmx-solana', 0.12], // a Solana deployment of GMX; GMX trades
  ['bittensor-dtao', 0.12], // Bittensor's subnet staking AMM child slug; TAO trades, and DefiLlama blanks the child's mcap to avoid double-counting it
  ['rocketswap-anubis-v2', 0.12], // a version-marker iteration of a tokened parent brand; versioned names are sub-products, not new launches
]);

// Institutional/corporate entities: named overrides beside the advisory
// firms above. Figure is a regulated corporate lender whose markets sit
// on Provenance (HASH trades), so its products carry the same x0.18 B2B
// penalty as Gauntlet, Steakhouse Financial, Sentora and Chaos Labs.
const INSTITUTIONAL_ENTITIES = new Map<string, number>([
  ['figure-markets-prime', 0.18], // Figure Markets' prime brokerage arm; a regulated corporate lender on Provenance (HASH trades)
  ['figure-markets-exchange', 0.18], // Figure Markets' exchange arm; same corporate parent, same B2B class
]);

// The bridged/wrapped-asset rule's brand arm: a Bridge / Canonical Bridge
// row whose name begins with an exchange/custodian brand is that brand's
// wrapped-asset product (the same brand list the house's watchlist rule
// uses), not an independent launch candidate.
const WRAPPED_ASSET_BRANDS = [
  'binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini',
];

// The rule's slug arm: the slug references a traded base asset as the
// product itself (wbtc, fbtc, sbtc, *-btc, *-bitcoin, usdt*, usdc*, weth).
const WRAPPED_ASSET_SLUG = /(wbtc|fbtc|sbtc|btc|bitcoin|usdt|usdc|weth)/i;

// Exemptions to the slug arm: independent interop/issuer protocols whose
// product is NOT a single wrapped asset, so a base-asset substring in the
// slug must not demote them. In this snapshot: 'unit' (Hyperunit, an
// independent issuer protocol) and 'fassets' (a general multi-asset
// bridged-asset system spanning many underlyings, not one wrapped asset).
const WRAPPED_ASSET_EXEMPT_SLUGS = new Set(['unit', 'fassets']);

/** True when p is a bridged/wrapped representation of an asset that already trades. */
export function isBridgedWrappedAsset(p: Protocol): boolean {
  if (p.category !== 'Bridge' && p.category !== 'Canonical Bridge') return false;
  const slug = p.slug.toLowerCase();
  if (WRAPPED_ASSET_EXEMPT_SLUGS.has(slug)) return false;
  const name = p.name.toLowerCase();
  if (WRAPPED_ASSET_BRANDS.some((brand) => name.startsWith(brand))) return true;
  return WRAPPED_ASSET_SLUG.test(slug);
}

export function entityFactor(p: Protocol): number {
  const slug = p.slug.toLowerCase();
  const name = p.name.toLowerCase();
  if (slug === 'usdd' || name === 'usdd') return 0.04;
  let factor = 1;
  for (const needle of NAMED_NON_LAUNCHERS) {
    if (slug.includes(needle) || name.includes(needle)) factor = Math.min(factor, 0.18);
  }
  const subproduct = PARENT_TOKEN_SUBPRODUCTS.get(slug);
  if (subproduct !== undefined) factor = Math.min(factor, subproduct);
  const institutional = INSTITUTIONAL_ENTITIES.get(slug);
  if (institutional !== undefined) factor = Math.min(factor, institutional);
  if (isBridgedWrappedAsset(p)) factor = Math.min(factor, 0.06);
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) factor = Math.min(factor, 0.3);
  return factor;
}

// ---------------------------------------------------------------------------
// The score: FDV if launched, P(launch), and their product, the EV.
// ---------------------------------------------------------------------------

export interface Score {
  ev: number; // unrounded expected value: P_launch x FDV_if_launched
  fdvIfLaunched: number; // unrounded
  pLaunch: number;
  effectiveTvl: number;
  factors: Factors;
}

export function score(p: Protocol, asOf: string): Score {
  const params = categoryParams(p.category);
  const { effectiveTvl, fdvTvl } = fdvFromTvl(p.category, p.tvl_usd);
  const recordedDays = ageDays(asOf, p.listed_at);
  const ageRecorded = recordedDays !== null;
  const months = ageRecorded ? (recordedDays as number) / DAYS_PER_MONTH : 12;
  const mEcon = econAdjustment(p, fdvTvl);
  const mMom = momentumMult(p.change_7d);
  const mAge = ageMult(months);
  const mChain = chainMult(p.chains);
  const fdvIfLaunched = fdvTvl * mEcon * mMom * mAge * mChain;
  const fEntity = entityFactor(p);
  const fAgeHazard = ageHazard(months);
  const pLaunch = clamp(params.pCat * fEntity * fAgeHazard, 0.01, 0.95);
  return {
    ev: pLaunch * fdvIfLaunched,
    fdvIfLaunched,
    pLaunch,
    effectiveTvl,
    factors: {
      fdv_tvl: fdvTvl,
      m_econ: mEcon,
      m_mom: mMom,
      m_age: mAge,
      m_chain: mChain,
      p_cat: params.pCat,
      f_entity: fEntity,
      f_age_hazard: fAgeHazard,
      age_months: months,
      age_recorded: ageRecorded,
    },
  };
}

// ---------------------------------------------------------------------------
// Farmer diagnostics (data.js only — never board.json). The airdrop share
// is the slice of a launch's FDV a class typically routes to users:
// fee-flow classes (Derivatives, Dexs) 8%, Lending 6%, the curator classes
// 3% (their depositors are institutions, not a retail airdrop set), 6%
// default. The yield is that pool spread over effective TVL, in basis
// points. The sybil tier is a documented heuristic, not a measurement:
// DEX/bridge classes under $25M of effective TVL are cheap to multi-wallet
// ('High' risk), lending/derivatives at $100M+ are capital-heavy enough
// that sybil farming is expensive ('Low'), everything else is 'Med'.
// ---------------------------------------------------------------------------

export function airdropShare(category: string | null): number {
  switch (category) {
    case 'Derivatives':
    case 'Dexs':
      return 0.08;
    case 'Lending':
      return 0.06;
    case 'Risk Curators':
    case 'Onchain Capital Allocator':
      return 0.03;
    default:
      return 0.06;
  }
}

const SYBIL_CHEAP_CLASSES = new Set(['Dexs', 'Bridge', 'Cross Chain Bridge', 'Canonical Bridge']);
const SYBIL_HEAVY_CLASSES = new Set(['Lending', 'Derivatives']);

export function sybilTier(category: string | null, effectiveTvl: number): 'High' | 'Med' | 'Low' {
  if (category !== null && SYBIL_CHEAP_CLASSES.has(category) && effectiveTvl < 25e6) return 'High';
  if (category !== null && SYBIL_HEAVY_CLASSES.has(category) && effectiveTvl >= 100e6) return 'Low';
  return 'Med';
}

const usd = (n: number): string =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1e3)}K`;

const pct1 = (x: number): string => `${(x * 100).toFixed(1)}%`;

/** Plain-language reasons for a row's place, from the v2 decomposition. */
export function whyRanked(
  p: Protocol,
  s: Score,
  row: { implied_value_usd: number; est_airdrop_pool_usd: number; farmer_yield_bps: number; sybil_tier: string },
  rank: number,
  fieldSize: number,
): string[] {
  const f = s.factors;
  const params = categoryParams(p.category);
  const cat = p.category ?? 'an unclassified category';
  const why: string[] = [];
  why.push(
    `If ${p.name} launches, the model prices the token at ${usd(s.fdvIfLaunched)} fully diluted: the ${cat} kernel ` +
      `(anchor x${params.anchor.toFixed(2)}, beta ${params.beta.toFixed(2)}) turns effective TVL of ${usd(s.effectiveTvl)} ` +
      `(headline ${usd(p.tvl_usd)} after a x${params.haircut.toFixed(2)} haircut) into an FDV-from-TVL of ${usd(f.fdv_tvl)}, ` +
      `then economics x${f.m_econ.toFixed(2)}, momentum x${f.m_mom.toFixed(2)}, age x${f.m_age.toFixed(2)} and chain x${f.m_chain.toFixed(2)} adjust it.`,
  );
  const entityNote =
    f.f_entity < 1
      ? ` An editorial entity penalty of x${f.f_entity.toFixed(2)} applies: this is a named non-launcher — a B2B service firm, an issuer whose token already operates, a wrapped/staked pass-through, a bridged/wrapped representation of an asset that already trades, or a sub-product of a tokened parent — so its class rate overstates its own launch odds.`
      : '';
  why.push(
    `A launch is not certain: ${cat} carries a base launch rate of ${pct1(f.p_cat)}, the age hazard contributes x${f.f_age_hazard.toFixed(2)}, ` +
      `giving P(launch) = ${pct1(s.pLaunch)}.${entityNote} Expected value is the product: ${pct1(s.pLaunch)} of ${usd(s.fdvIfLaunched)} is ${usd(row.implied_value_usd)}.`,
  );
  if (p.change_7d === null) {
    why.push('DefiLlama reports no 7-day TVL change, so momentum is neutral (x1.00) rather than guessed.');
  } else {
    const dir = p.change_7d >= 0 ? 'grew' : 'shrank';
    why.push(
      `TVL ${dir} ${Math.abs(p.change_7d).toFixed(1)}% in the seven days to the snapshot; the winsorized asinh momentum term turns that into x${f.m_mom.toFixed(2)} — a one-week spike is damped, never extrapolated.`,
    );
  }
  if (f.age_recorded) {
    why.push(
      `DefiLlama has tracked it since ${p.listed_at} — ${f.age_months.toFixed(1)} months with no token recorded. The inverted-U age term pays x${f.m_age.toFixed(2)} at that age, and the launch hazard is x${f.f_age_hazard.toFixed(2)}: seasoned, but not yet so old that silence reads as a decision.`,
    );
  } else {
    why.push(
      `No listing date is recorded, so the model treats it as 12.0 months old (age x${f.m_age.toFixed(2)}, hazard x${f.f_age_hazard.toFixed(2)}) instead of inventing a history.`,
    );
  }
  if (p.chains.length > 0) {
    why.push(
      `It runs on ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'} (${p.chains.slice(0, 4).join(', ')}${p.chains.length > 4 ? ', ...' : ''}); the simple average of the chain weights (the snapshot gives no per-chain TVL shares) with the breadth bonus gives x${f.m_chain.toFixed(2)}.`,
    );
  } else {
    why.push('No chains are recorded, so the chain term takes the neutral unmapped weight (x0.95).');
  }
  why.push(
    `For farmers: an airdrop pool near ${usd(row.est_airdrop_pool_usd)} spread over ${usd(s.effectiveTvl)} of effective TVL is roughly ${row.farmer_yield_bps} bps of implied yield, with sybil resistance rated ${row.sybil_tier}. That expected value places it #${rank} of ${fieldSize} pre-token protocols on this board.`,
  );
  return why;
}

// ---------------------------------------------------------------------------
// Farm plans v2 — practitioner playbooks, not templates with the name
// swapped in. Every plan has the same skeleton, because a farmer's week
// has the same skeleton: (1) a parameter strip stating this row's own
// P(launch), FDV if launched, expected value, capital floor, home chain
// and gas, and the archetype's primary scoring axis; (2-4) the archetype's
// core moves with hard numbers; (5) anti-sybil hygiene; (6) the
// archetype's negative-EV traps, named concretely; (7) cadence and an
// exit trigger. Every step embeds the row's own figures, so two rows share
// a plan only where their figures genuinely coincide.
//
// Capital floor bands, driven by the row's farmer yield and TVL: a high
// implied yield (>= 120 bps) means a small ticket captures the pool, so
// the floor band is $500-$2,500; a mid yield (35-119 bps) needs
// $1,500-$5,000 to matter; a low yield (< 35 bps) only pays at
// $5,000-$25,000 — except on protocols under $15M of TVL, which cannot
// absorb that ticket productively and stay in the mid band.
// ---------------------------------------------------------------------------

interface FarmCtx {
  name: string;
  category: string;
  chain: string;
  gas: string;
  capital: string;
  tvl: string;
  etvl: string;
  p: string;
  fdv: string;
  ev: string;
  axis: string;
}

export interface FarmDiag {
  pLaunch: number;
  fdvIfLaunched: number;
  ev: number;
  effectiveTvl: number;
  yieldBps: number;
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

export function capitalBand(yieldBps: number, tvlUsd: number): string {
  if (yieldBps >= 120) return '$500-$2,500';
  if (yieldBps >= 35) return '$1,500-$5,000';
  if (tvlUsd < 15e6) return '$1,500-$5,000'; // too small to absorb the low-yield ticket
  return '$5,000-$25,000';
}

const fill = (template: string, c: FarmCtx): string =>
  template
    .replaceAll('{name}', c.name)
    .replaceAll('{chain}', c.chain)
    .replaceAll('{gas}', c.gas)
    .replaceAll('{capital}', c.capital)
    .replaceAll('{tvl}', c.tvl)
    .replaceAll('{etvl}', c.etvl)
    .replaceAll('{p}', c.p)
    .replaceAll('{fdv}', c.fdv)
    .replaceAll('{ev}', c.ev)
    .replaceAll('{axis}', c.axis);

type Archetype =
  | 'perp' | 'clmm' | 'lending' | 'cdp' | 'vault' | 'curator'
  | 'rwa' | 'bridge' | 'cex' | 'passthrough' | 'fallback';

export function archetypeFor(category: string | null): Archetype {
  switch (category) {
    case 'Derivatives':
    case 'Interest Rate Derivatives':
      return 'perp';
    case 'Dexs':
      return 'clmm';
    case 'Lending':
    case 'Uncollateralized Lending':
    case 'Collateral Markets':
      return 'lending';
    case 'CDP':
    case 'CDP Manager':
    case 'Dual-Token Stablecoin':
      return 'cdp';
    case 'Yield':
    case 'Yield Aggregator':
    case 'Liquidity Manager':
    case 'Options Vault':
    case 'Liquid Staking':
    case 'Restaking':
    case 'Liquid Restaking':
    case 'Staking Pool':
    case 'Basis Trading':
    case 'Indexes':
    case 'Farm':
    case 'Leveraged Farming':
    case 'Governance Incentives':
      return 'vault';
    case 'Risk Curators':
    case 'Onchain Capital Allocator':
      return 'curator';
    case 'RWA':
      return 'rwa';
    case 'Bridge':
    case 'Cross Chain Bridge':
    case 'Canonical Bridge':
    case 'Chain':
      return 'bridge';
    case 'CEX':
    case 'CeDeFi':
      return 'cex';
    case 'Stablecoin Wrapper':
    case 'Decentralized BTC':
    case 'Restaked BTC':
    case 'Anchor BTC':
      return 'passthrough';
    default:
      return 'fallback';
  }
}

interface Playbook {
  axis: string;
  core: string[];
  traps: string;
  cadence: string;
}

const STRIP =
  'Start from the numbers, not the narrative: {name} scores P(launch) {p}, an FDV if launched near {fdv}, and an expected value of {ev}. ' +
  'Work it on {chain} ({gas}) with a capital floor in the {capital} band; the axis that counts is {axis}, so size and schedule for that. ' +
  'Headline TVL is {tvl}; the pool is priced on {etvl} of effective TVL after the model haircut.';

const ANTI_SYBIL =
  'Keep the wallet clean: use one wallet aged at least 90 days, funded with a non-round amount directly from an exchange or your primary wallet — never from another farm wallet — ' +
  'and keep {name} activity continuous for 30-60+ days on {chain}. A visible cross-wallet transfer graph is the cheapest sybil filter to fail, and it fails silently.';

const EXIT_TAIL =
  ' Unwind in staggered 30/40/30 tranches over 14-21 days rather than all at once, and keep a small residual position through any TGE: holders of record at launch are often a second snapshot\'s favourite set.';

const PLAYBOOKS: Record<Archetype, Playbook> = {
  perp: {
    axis: 'cumulative trading volume and open-interest days',
    core: [
      'Open with post-only maker orders inside 5-15 bps of mid on {name}\'s deepest market: maker flow is what a perp venue can tell apart from wash volume, and a hard fee-burn cap of 1.5-2.5% of margin per month keeps the farm cheaper than the airdrop it is buying.',
      'Run two or three small directional trades a week (leverage at or under 3x, sized inside the {capital} band) and close each within the week: volume plus open-interest days is the scoring axis, and short holding periods keep liquidation risk off the table.',
      'Leave a resting margin balance on {name} between trades and add one new market a month: venues snapshot idle margin and market breadth separately from volume, so a wallet active across three pairs reads broader than the same volume on one.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: chasing a volume leaderboard with leverage above 5x, where one liquidation erases a season of score, and farming a pair whose spread exceeds 20 bps, where every round trip donates more to market makers than the expected airdrop returns.',
    cadence:
      'Cadence and exit: two or three genuine trading sessions a week, every week — venues score consistency across months, not one big week. Exit trigger: if {name}\'s TVL triples without fee growth to match, the implied yield compresses below ~8% a year and the farm stops paying for its risk.',
  },
  clmm: {
    axis: 'fee-generating volume and in-range liquidity-days',
    core: [
      'Provide liquidity on {name} in a ±15% concentrated range around its deepest pair on {chain}: a range that wide earns fees through ordinary volatility, and {gas} makes the weekly re-centre cheap enough to actually do.',
      'Re-centre whenever price leaves the middle third of the range, and never let fees and re-positioning cost more than 2% of position value a month: out-of-range liquidity earns nothing, and churned re-centring is the classic way CLMM farming quietly goes negative-EV.',
      'Swap $50-$250 through {name} two or three times a week, in varying sizes and across pairs, on top of the LP position: wallets that both trade and provide liquidity score on two axes, and varied size reads as order flow rather than a script.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: ranges tighter than ±5%, which spend the position\'s life out of range while burning gas on re-centres, and incentive pairs paid in the venue\'s own IOUs — if the reward is not the future token, the farm is just expensive liquidity provision.',
    cadence:
      'Cadence and exit: check the range weekly, re-centre when needed, and swap two or three times a week. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year and the position becomes cheap liquidity for someone else\'s exit.',
  },
  lending: {
    axis: 'supply-days and completed borrow-and-repay cycles',
    core: [
      'Supply the core of the {capital} band to {name} on {chain} in one major asset and leave it supplied: supply-days are the primary axis, and {gas} makes entry a one-off cost rather than a recurring drag on the position.',
      'Borrow against the supply at 50-60% loan-to-value — never past a health factor of 1.70 — hold the borrow at least a week, then repay in full: a completed borrow cycle marks the wallet as two-sided, and the utilisation kink at 85-90% is where rates punish late borrowers.',
      'Roll a quarter of the supply every 4-6 weeks — withdraw and re-supply the same day — so the wallet shows fresh interactions across the whole season while the original position\'s supply-days keep accruing underneath.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: borrowing while utilisation sits past the 85-90% kink, where rates spike exactly when everyone exits, and looping leverage (supply, borrow, re-supply) — it multiplies liquidation risk for score a snapshot cannot tell apart from honest size.',
    cadence:
      'Cadence and exit: one genuine interaction a week — a roll, a repay, a top-up — every week. Exit trigger: if utilisation sits above the 85-90% kink for weeks at a time, borrow costs outrun the expected reward and the position should shrink back to the supply-only core.',
  },
  cdp: {
    axis: 'vault age and debt-days on surviving vaults',
    core: [
      'Open a vault on {name} with collateral at the low end of the {capital} band and draw debt at 50-60% of the maximum loan-to-value, keeping the health factor at or above 1.70 at all times: CDP snapshots count surviving vaults, and a liquidated vault\'s age dies with it.',
      'Hold the minted stablecoin in the same wallet, or park it in {name}\'s own stability pool if it runs one: minters and stability providers are the two positions a CDP launch recognises, and holding both sides doubles the surface a snapshot can credit.',
      'Set a price alert well above the liquidation level and top up collateral the same day it trips: one cheap top-up transaction ({gas}) protects months of accumulated vault age, which is the asset this farm is actually building.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: drawing maximum debt against a volatile collateral asset, where the first 25% drawdown liquidates the vault and its age together, and chasing stability-pool yield in a stablecoin that is already wobbling toward a depeg.',
    cadence:
      'Cadence and exit: check collateral weekly and interact at least monthly. Exit trigger: if the minted stablecoin trades under $0.98 for a full week, the position\'s risk has changed rather than just its price — repay the debt and close the vault in tranches.',
  },
  vault: {
    axis: 'share-days held in the vault or staking position',
    core: [
      'Deposit in the {capital} band into {name}\'s main vault or staking position on {chain} and leave the shares untouched: share-days held are the scoring axis here, and every withdrawal resets the clock a snapshot would read ({gas} to enter).',
      'Claim and re-compound rewards every 2-4 weeks rather than letting them idle: each claim is a cheap on-chain interaction that keeps the wallet visibly active without disturbing the underlying position\'s age or share balance.',
      'Add a second, smaller tranche after 30-45 days instead of enlarging the first deposit: two deposit vintages read as conviction over time, and staggering caps the damage if the strategy\'s headline yield turns out to be the trap.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: chasing the highest-APY vault whose yield is paid in an illiquid reward token, and depositing into a strategy whose TVL is mostly one whale — when the whale leaves, the yield and the snapshot weight leave with it.',
    cadence:
      'Cadence and exit: one claim or compound every 2-4 weeks, deliberately little else. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year; rotate to a fresher farm rather than compounding into a diluted pool.',
  },
  curator: {
    axis: 'depositor-days of record across curated vaults',
    core: [
      'Be honest about the odds first: at P(launch) {p}, {name} is a low-probability farm — deposit only the low end of the {capital} band into one flagship vault on {chain} and treat anything that comes back as a bonus, never as a plan.',
      'Split the deposit across two vaults with different strategies if {name} offers them: depositor-days accrue per vault, and two strategies double the surface any depositor snapshot would count, for the price of one extra deposit transaction.',
      'Then simply hold: curator vaults reward depositors of record, and churning in and out adds gas cost and withdrawal-queue risk without adding score — check the position monthly, not weekly, and let duration do the work.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: sizing this like a likely launch — at {p} it is not one — and chasing whichever curated vault advertises the highest yield this week, which concentrates exactly the strategy risk the curator exists to diversify away.',
    cadence:
      'Cadence and exit: a monthly position check, deliberately boring. Exit trigger: if {name} launches a token for a different product first, this deposit\'s claim on it is probably nil — reassess at that point rather than averaging down into a story that has already resolved.',
  },
  rwa: {
    axis: 'verified subscription duration in months',
    core: [
      'Complete {name}\'s onboarding and KYC first — about 30 minutes, one-off — then subscribe the low end of the {capital} band to its flagship product on {chain}: verified, subscribed accounts are the scarce set in RWA, and no position exists until the paperwork clears.',
      'Hold the subscription through at least two full yield or reporting cycles: RWA programs reward duration measured in months, and redeeming inside the first cycle usually forfeits the accrual the whole farm was buying in the first place.',
      'Calendar the product\'s duration and lock-up before adding a second subscription: a second product line adds breadth cheaply once KYC is done, but only if its maturity does not strand capital past a plausible launch window.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: subscribing capital you may need before the product matures — secondary exits in RWA are thin or absent — and skimming the legal documents, because in RWA the paperwork, not the chain, decides who can actually be paid.',
    cadence:
      'Cadence and exit: check each statement against the reporting cycle, monthly at most. Exit trigger: if two full reporting cycles pass with no holder communication, duration is no longer being recorded anywhere that matters — stop adding and let the position mature out.',
  },
  bridge: {
    axis: 'distinct active days and completed crossings',
    core: [
      'Bridge a working balance through {name} itself, in two or three tranches over the first month rather than one lump: distinct crossing days plus a balance that stays resident are the axis here, and {gas} per crossing keeps the cadence affordable.',
      'Use the route in both directions across the season and keep funds resting on the far side between crossings: round-trip, repeated use is what separates a bridge or chain\'s real residents from one-off arbitrage flow in any activity review.',
      'Add one new destination chain or route a month if {name} supports it: breadth across routes is cheap once the wallet is set up, and multi-route users are the set bridge loyalty programs have historically rewarded first.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: bridging size you cannot leave on the far side for months, since a forced fast exit pays the spread twice, and routing through unofficial front-ends — bridge phishing drains wallets outright, and a drained wallet farms nothing.',
    cadence:
      'Cadence and exit: one crossing or one genuine on-chain action every 2-3 weeks. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year and the balances resting on the far side should come home in tranches.',
  },
  cex: {
    axis: 'account age and verified, steady activity',
    core: [
      'Complete full KYC on {name} and make one modest spot trade of $100-$300: for a custodial venue the verified, active account itself is the only position there is to farm, and it costs about 0.1% in trading fees rather than gas.',
      'Keep only the low end of the {capital} band on the venue and trade small amounts monthly: account age plus steady activity is the axis, and a custodial balance is counterparty risk — never let the farm outgrow what you can afford to lose to the venue itself.',
      'Turn on every loyalty, points or rewards surface {name} offers and use it at least monthly: if a token ever attaches to this venue, it attaches to those programs first, and enrolment dates are part of the record a launch would read.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: leaving a growing balance on the venue to look loyal — custodial risk is not score — and wash-trading to inflate volume, which venues detect cheaply and which disqualifies the very account it was meant to help.',
    cadence:
      'Cadence and exit: one small trade a month, every month, and nothing heroic. Exit trigger: if the venue restricts withdrawals, changes its terms adversely, or lets its proof-of-reserves lapse, leave first and farm later — custodial exits do not wait for a better week.',
  },
  passthrough: {
    axis: 'unbroken holding duration in a single wallet',
    core: [
      'Size this one honestly: {name} wraps or restakes an asset that already has its own token, so a launch of its own is a tail case — hold only the low end of the {capital} band through it on {chain} and expect nothing back.',
      'Keep the position in one wallet, unbroken, for the whole season: for a pass-through product a long holding history is the only signal worth having, and every move in or out costs fees that eat the tail-case upside.',
      'Check whether holding through {name} still accrues the underlying asset\'s own points or loyalty program; if it does not, hold the underlying directly instead and skip the wrapper entirely — the wrapper\'s only job is not to cost you the underlying\'s rewards.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: paying wrap and swap fees repeatedly to look active, when activity is worthless here and only holding counts, and assuming the wrapper inherits the underlying token\'s airdrop — most snapshots credit the direct holder, not the wrapper.',
    cadence:
      'Cadence and exit: no cadence at all beyond a monthly balance check — activity buys nothing here. Exit trigger: if the underlying asset launches a program that excludes wrapped holders, unwrap once, hold the asset directly, and close this farm.',
  },
  fallback: {
    axis: 'distinct active weeks of genuine product use',
    core: [
      'Use {name}\'s main product on {chain} the way an ordinary user would — one genuine position or trade at the low end of the {capital} band, held rather than flipped: {axis} is what a snapshot would read, and {gas} keeps each interaction cheap.',
      'Return every 2-3 weeks for one further genuine interaction — a second deposit, a rebalance, a claim — so the wallet\'s history spans the season in distinct active weeks instead of a single busy day that reads as exactly what it is.',
      'Read {name}\'s docs and fee schedule before scaling anything: in an unclassified category the fee trap is invisible until it has been paid, so cap total fees at 2% of position value per month and stop if the product cannot beat that.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: manufacturing history on a burst schedule, where one busy day reads as one busy day, and letting small fees compound unnoticed — audit the wallet monthly and stop any farm whose fee burn exceeds 2% of position value.',
    cadence:
      'Cadence and exit: one genuine interaction every 2-3 weeks, on a rhythm you can sustain for a season. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year and the same hours earn more on a fresher protocol.',
  },
};

// The lending playbook's borrow step has an isolated-market variant, used
// when the protocol's own name says its markets are isolated.
const LENDING_BORROW_ISOLATED =
  'Borrow against the supply at 50-60% loan-to-value — never past a health factor of 1.70 — hold the borrow at least a week, then repay in full: {name}\'s isolated markets are snapshotted separately from pooled ones, and the utilisation kink at 85-90% inside a small isolated market is where rates spike hardest.';

/** The full farm plan for one protocol: 7 steps, each 20-600 characters. */
export function farmPlan(p: Protocol, d: FarmDiag): string[] {
  const arch = archetypeFor(p.category);
  const book = PLAYBOOKS[arch];
  const chain = homeChain(p);
  const ctx: FarmCtx = {
    name: p.name,
    category: p.category ?? 'this category',
    chain,
    gas: gasFor(chain),
    capital: capitalBand(d.yieldBps, p.tvl_usd),
    tvl: usd(p.tvl_usd),
    etvl: usd(d.effectiveTvl),
    p: pct1(d.pLaunch),
    fdv: usd(d.fdvIfLaunched),
    ev: usd(d.ev),
    axis: book.axis,
  };
  const core = book.core.map((t) => fill(t, ctx));
  if (arch === 'lending' && /isolat/i.test(p.name)) core[1] = fill(LENDING_BORROW_ISOLATED, ctx);
  return [
    fill(STRIP, ctx),
    ...core,
    fill(ANTI_SYBIL, ctx),
    fill(book.traps, ctx),
    fill(book.cadence + EXIT_TAIL, ctx),
  ];
}

// ---------------------------------------------------------------------------
// The board. Rows are sorted by UNROUNDED expected value descending, with
// ties broken by TVL descending and then slug ascending by byte compare
// (plain < on strings — no localeCompare, no Intl, anywhere in an output
// path, so the order is identical on every machine). The implied values
// are then rounded and clamped non-increasing, exactly as the gate
// requires: rounding must never let a lower rank outrank a higher one.
// ---------------------------------------------------------------------------

export function buildBoard(snapshot: Snapshot): RadarRow[] {
  const field = snapshot.protocols.filter(recordsNoToken);
  const watch = new Set(snapshot.watchlist);
  const scored = field.map((p) => ({ p, s: score(p, snapshot.as_of) }));
  scored.sort(
    (a, b) =>
      b.s.ev - a.s.ev ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  const rows: RadarRow[] = [];
  let previous = Number.POSITIVE_INFINITY;
  scored.forEach(({ p, s }, i) => {
    const rank = i + 1;
    let value = Math.max(1, Math.round(s.ev));
    if (value > previous) value = previous; // rounding must never break the order
    previous = value;
    const share = airdropShare(p.category);
    const pool = Math.round(value * share);
    const yieldBps = Math.round((pool / s.effectiveTvl) * 10_000); // the pool spread over the row's own effective TVL — no floor: a $500K floor on effective TVL already bounds the denominator, and a $5M floor would understate small protocols' yield
    const tier = sybilTier(p.category, s.effectiveTvl);
    const partial = {
      implied_value_usd: value,
      est_airdrop_pool_usd: pool,
      farmer_yield_bps: yieldBps,
      sybil_tier: tier,
    };
    rows.push({
      slug: p.slug,
      name: p.name,
      rank,
      implied_value_usd: value,
      category: p.category,
      tvl_usd: p.tvl_usd,
      farm_steps: farmPlan(p, {
        pLaunch: s.pLaunch,
        fdvIfLaunched: s.fdvIfLaunched,
        ev: value,
        effectiveTvl: s.effectiveTvl,
        yieldBps,
      }),
      change_7d: p.change_7d,
      chains: p.chains,
      listed_at: p.listed_at,
      watchlist: watch.has(p.slug),
      p_launch: s.pLaunch,
      fdv_if_launched_usd: Math.round(s.fdvIfLaunched),
      effective_tvl_usd: Math.round(s.effectiveTvl),
      est_airdrop_pool_usd: pool,
      farmer_yield_bps: yieldBps,
      sybil_tier: tier,
      factors: s.factors,
      why: whyRanked(p, s, partial, rank, field.length),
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
    // v2 decomposition sanity: nothing non-finite may reach the hand-in,
    // the launch probability must sit inside its clamped range, and the
    // FDV if launched must cover the expected value it produced.
    if (
      !Number.isFinite(row.implied_value_usd) ||
      !Number.isFinite(row.p_launch) ||
      !Number.isFinite(row.fdv_if_launched_usd) ||
      !Number.isFinite(row.effective_tvl_usd) ||
      !Number.isFinite(row.est_airdrop_pool_usd) ||
      !Number.isFinite(row.farmer_yield_bps)
    ) {
      return `non-finite v2 field at ${row.slug}`;
    }
    if (row.p_launch < 0.01 || row.p_launch > 0.95) return `p_launch outside [0.01, 0.95] at ${row.slug}`;
    if (row.fdv_if_launched_usd < row.implied_value_usd) return `fdv below implied value at ${row.slug}`;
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
