// Token Launch Radar — the model, version 4 fits with the v6 set-aside
// rules (entry round, 2026-12-02). The fitted regressions are the v4
// fits, unchanged; v6 extends the structural set-aside tests and the
// presentation only.
//
// The snapshot (DefiLlama, frozen 2026-11-14) records 758 protocols at or
// above $5M of TVL. Under the strict token rule below, 342 of them record
// no token and 416 do. The board ranks the pre-token governance candidates
// among those 342 by a Peer-Median Implied EV that is fitted from the
// snapshot itself, never hand-tuned:
//
//   implied_value_usd = max(1, round(P_launch x V_hat))
//
//   V_hat   = peer-implied circulating market cap if the protocol launched
//             (ridge regression on ln(mcap_usd / tvl_usd) over tokenized
//             peers with mcap_usd > 0; the point estimate is the conditional
//             median exp(y_hat)). It is a market-cap estimate, NEVER an
//             FDV: the snapshot carries mcap_usd, not FDV, and no FDV/MCap
//             multiplier is invented anywhere. Homoscedastic Duan smearing
//             is omitted from levels for outlier robustness and leaves all
//             ranks unchanged; the smearing factor is reported as a
//             diagnostic only.
//   P_launch = 12-month conditional launch hazard from the L2 logistic
//             fit of has_token over all 758 protocols: the fitted curve
//             is a current-status survival curve, so the hazard is
//             (F(t+365) - F(t)) / (1 - F(t)) under an explicitly stated
//             stationarity assumption. The headline hazard is UNCURED
//             (plateau c = 1): an earlier cure/plateau scaling (c = 0.791,
//             the tokenization rate of protocols older than 3 years)
//             was switched off because it fails the entry's own rule —
//             every modelling component must pass the temporal holdout,
//             and the cure-adjusted curve doubles holdout error (MAE
//             0.167 cured vs 0.077 uncured, too low in every age bucket),
//             because F(t) already estimates the observed share tokenized
//             by age, never-launchers included, so scaling by c
//             double-counts the never-launchers. The cured hazard is kept
//             only as a disclosed sensitivity column (p_launch_cured),
//             with the calibration table in the audit panel as the reason
//             the cure is off. If the age term fails its out-of-sample gates,
//             the calibrated peer-set tokenization propensity is used
//             instead. Either way the choice is reported in the audit
//             panel.
//
// Before scoring, two snapshot-internal sets are set aside into audited
// buckets, never ranked as fresh TGE candidates and never deleted:
//   - inherited-token children: a recordsNoToken row whose distinctive
//     leading brand token (low snapshot document frequency) already
//     carries a token on another row of the same snapshot inherits
//     existing-token status; watchlist rows are exempt, so every
//     pre-token watchlist row stays on the board.
//   - structural rows: non-watchlist rows failing one of four tests —
//     (a) a custodial or peg/wrapper category (CEX, Bridge, Canonical
//     Bridge, restaked/anchored/wrapped BTC, stablecoin wrappers) —
//     off-chain Proof-of-Reserves trackers and currency wrappers whose
//     TVL is pass-through deposits or custody, not a value basis for
//     peer-TVL valuation; (b) the brief's own exchange-name test: a
//     name beginning with one of the eight exchange names RULES.txt
//     names is that exchange's own product; (c) the brief's own
//     product-name test: a name carrying the whole word "wrapped" or
//     "staked" declares the product itself a wrapped/staked claim on
//     an asset that already trades, so its TVL is pass-through of that
//     asset; (d) a hand-coded listed-parent brand list: a brand whose
//     parent company is publicly listed (Figure Technologies) would
//     issue any token as the listed parent's instrument, not as a
//     fresh protocol launch. The set-aside reason is that basis, never
//     a claim the row will not launch: Liquid Staking, Liquid
//     Restaking and Cross Chain Bridge rows rank on the board when no
//     test trips, because those categories hold genuine pre-token
//     launch candidates (some of the highest pre-token-to-token
//     conversion of the last cycle) — a category alone beyond the
//     custody/peg list never sets a row aside. Bridge stays set aside
//     only because this snapshot's pre-token Bridge rows are
//     custody/wrapped pass-through (WBTC $7.9B, coinbase-bridge $7.2B,
//     binance-bitcoin $4.7B, usdt0 $3.6B, ccip $1.8B) — verified row by
//     row, not assumed from the category name. Tests (a)–(c) run on
//     the snapshot's own category and name fields, mirroring the
//     watchlist product tests in the brief itself; test (d) is a
//     hand-coded brand list, disclosed as such. None of the four went
//     through the K-fold and temporal-cohort gates, and the audit
//     panel says so.
// Both buckets are shown in full on the dashboard and in the dossier,
// ranked by the same fitted P(launch) the board uses, with the rule
// and reason per row — nothing is silently dropped.
//
// Every term in both regressions is kept ONLY if it improves out-of-sample
// error on BOTH out-of-sample gates (stratified K-fold CV, and a temporal
// cohort holdout by listed_at in both directions). All preprocessing
// (winsorization caps, medians, Empirical-Bayes priors, standardization)
// is fitted strictly inside each training fold. A term that fails either
// test gets weight 0 and is shown as rejected in the audit panel. No
// protocol name or slug ever enters scoring: there are no named overrides,
// no category kernel, no hand-set anchors or betas, and no hardcoded
// protocol name list anywhere in the model — brand inheritance and the
// structural bucket are derived from the snapshot's own rows and its
// category column at run time.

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

/** One fitted term's contribution, in the units the detail view shows. */
export interface TermContribution {
  group: string;
  label: string;
  contribution: number; // log points (valuation) or log-odds points (odds)
  kept: boolean;
}

/** The audit record for one candidate term group, from the out-of-sample gates. */
export interface TermAudit {
  group: string;
  label: string;
  kept: boolean;
  /** Out-of-sample error with the term in the model, per out-of-sample test. */
  test1: number;
  test2: number;
  /** The same errors for the model without the term (the baseline it had to beat). */
  test1Baseline: number;
  test2Baseline: number;
  reason: string;
}

export interface ValuationAudit {
  nTrain: number;
  intercept: number; // mean ln(mcap/tvl) of the training peers
  smearing: number; // 1: the point estimate uses the median exp(y_hat), not Duan smearing
  duanSmearing: number; // Duan smearing factor from out-of-fold residuals (diagnostic only)
  pi80Lo: number; // 10th percentile of out-of-fold residuals (log points)
  pi80Hi: number; // 90th percentile of out-of-fold residuals (log points)
  test1Rmse: number;
  test2Rmse: number;
  baselineTest1Rmse: number;
  baselineTest2Rmse: number;
  coefficients: { group: string; coefficient: number }[];
  terms: TermAudit[];
  /** Median out-of-fold log-residual (the point estimate is the conditional median only if this is near 0). */
  oofMedianResidual: number;
  /** Share of out-of-fold predictions whose residual falls inside the 80% prediction interval (target 0.80). */
  pi80Coverage: number;
  /** Out-of-sample R² from Test 1: 1 − (test1Rmse² / baselineTest1Rmse²). */
  impliedR2: number;
  /** Per-category out-of-fold residual check, top 8 categories by peer count. */
  categoryResiduals: CategoryResidual[];
  /** The Huber robust refit of the same target on the same peers (v8.2): the same gated term set, fitted by Huber IRLS instead of ridge. A comparison, not the headline — the headline stays the ridge fit. Null only when the Huber fit could not run. */
  huber: HuberComparison | null;
}

/** The Huber robust comparison for Target 1 (v8.2): same peers, same gated terms, Huber IRLS (k = 1.345) instead of ridge. */
export interface HuberComparison {
  /** Huber tuning constant (the residual cutoff in robust standard deviations). */
  k: number;
  intercept: number; // mean ln(mcap/tvl), same y as the ridge fit
  /** Standardized ln(TVL) coefficient (the only gated valuation term on this snapshot). */
  coefficient: number;
  /** The same coefficient in raw units: ln(mcap/TVL) = rawIntercept + rawSlope · ln(TVL). */
  rawIntercept: number;
  rawSlope: number;
  /** Held-out RMSE on the same two gates as the ridge fit (same splits, same seed). */
  test1Rmse: number;
  test2Rmse: number;
  /** Median out-of-fold log-residual under the Huber fit. */
  oofMedianResidual: number;
  /** Empirical 80% PI coverage out-of-fold under the Huber fit. */
  pi80Coverage: number;
}

/** One category's out-of-fold valuation check (Target 1). */
export interface CategoryResidual {
  category: string;
  n: number;
  medianObservedMcapTvl: number;
  medianPredictedMcapTvl: number;
  /** Mean out-of-fold log-residual (y − ŷ) in the category: positive means the curve under-prices it. */
  oofBias: number;
  /** Share of the category's out-of-fold predictions inside the 80% prediction interval. */
  pi80Coverage: number;
}

export interface OddsAudit {
  nTrain: number;
  baseRate: number;
  test1LogLoss: number;
  test1Brier: number;
  test2LogLoss: number;
  test2Brier: number;
  baselineTest1LogLoss: number;
  baselineTest1Brier: number;
  baselineTest2LogLoss: number;
  baselineTest2Brier: number;
  ece: number; // expected calibration error on out-of-fold predictions
  hazardUsed: boolean; // true when the age term survived with a positive slope
  ageSlope: number | null;
  /** Fitted logistic intercept (standardized-feature scale). */
  intercept: number;
  /** The age group's three standardized betas separately (null when the age term is not kept). */
  ageBetas: { lnAge: number; lnAgeSq: number; missingAge: number } | null;
  /** Empirical-Bayes prior strength m used for the category/chain priors. */
  ebPriorM: number;
  curePlateau: number; // empirical mature-cohort plateau c (kept only as a sensitivity: the headline hazard uses c = 1)
  curePlateauN: number; // protocols older than 3 years the plateau was estimated from
  curePlateauTokenized: number; // of those, how many record a token
  /** Cure calibration on the temporal holdout, by age bucket (null when it cannot run). It is the evidence the cure is OFF in the headline: the cured curve's MAE is the larger one. */
  cureCalibration: CureCalibration | null;
  coefficients: { group: string; coefficient: number }[];
  terms: TermAudit[];
  /** Held-out ROC-AUC of the peer-odds propensity (the OOF logistic P(has_token)) against has_token, per gate (v8.2). The propensity is the model's own discrimination target: has_token is cross-sectional, not a 12-month launch outcome, so this measures how well the odds model separates tokenized from tokenless peers — not launch prediction. */
  aucTest1: number;
  aucTest2: number;
  /** Held-out ROC-AUC of the headline P(launch) score itself (the 12-month hazard when used, else the propensity) against has_token, per gate (v8.2). Reported for completeness: the hazard is a forward conditional probability, so older tokenized rows score low on it by construction — expect it below the propensity AUC, and do not read it as launch prediction either. */
  aucHazardTest1: number;
  aucHazardTest2: number;
  /** Out-of-fold rows the AUCs are computed over (Test 1: all rows; Test 2: dated rows only — the temporal splits drop undated rows). */
  aucN1: number;
  aucN2: number;
}

/** One age bucket of the cure calibration (temporal holdout, both directions). */
export interface CureCalibrationBucket {
  ageLoDays: number;
  ageHiDays: number | null; // null = open-ended (1095 days and older)
  n: number;
  observedRate: number; // share of the bucket's rows that record a token
  meanCure: number; // mean cure-adjusted cumulative incidence c * F(t)
  meanUncured: number; // mean fitted cumulative incidence F(t)
}

/** Calibration of the cure-adjusted curve against observed tokenization, by age bucket. */
export interface CureCalibration {
  buckets: CureCalibrationBucket[];
  maeCure: number; // n-weighted mean |meanCure - observedRate| across buckets
  maeUncured: number; // the same for the uncured curve
}

export interface ModelAudit {
  valuation: ValuationAudit;
  odds: OddsAudit;
  /** Rank-stability / sensitivity report (v8): the refit-on-642 sensitivity plus one perturbation per row. Null only when the report could not run. */
  robustness: RobustnessReport | null;
  /** Bootstrap rank ranges (v8.2): seeded resamples of both training sets, refit with the headline's gated term sets, rescored over the ranked field. Null only when the report could not run. */
  bootstrap: BootstrapReport | null;
  integrity: {
    snapshotProtocols: number;
    snapshotWatchlist: number;
    preToken: number;
    tokenized: number;
    watchlistPreToken: number;
    watchlistTokenized: number;
    mcapAnomalies: number; // gecko/symbol null but mcap_usd > 0
    tokenizedInRank: number; // must be 0
    nonFiniteOutputs: number; // must be 0
    deterministicFolds: boolean;
    snapshotSha256: string | null;
    structuralExcluded: number; // non-watchlist rows set aside by a structural test (category, exchange name, derivative name, listed-parent brand), not ranked
    inheritedExcluded: number; // non-watchlist brand children set aside, not ranked
    watchlistMissing: string[]; // watchlist slugs absent from the snapshot entirely (a coverage failure, never silently skipped)
    curePlateau: number; // mature-cohort plateau c (sensitivity only: the headline hazard uses c = 1, because the cure fails the temporal-cohort gate)
    ageFloorDate: string | null; // earliest recorded listed_at: the legacy-age floor
  };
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
  /** Bootstrap rank range (v8.2): the best (lowest) rank this row takes over the seeded bootstrap replicates. */
  rankLo: number;
  /** Bootstrap rank range (v8.2): the worst (highest) rank this row takes over the seeded bootstrap replicates. */
  rankHi: number;
  /** Bootstrap rank range (v8.2): the median rank this row takes over the seeded bootstrap replicates. */
  rankMedian: number;
  /** Non-null only for a watchlist row that a set-aside rule would have caught: the coverage exemption kept it ranked. */
  coverageBadge: string | null;
  // v4 decomposition, carried in data.js only (never in board.json):
  p_launch: number; // headline: UNCURED hazard (c = 1)
  p_launch_cured: number; // sensitivity only: the same hazard with the cure plateau applied; never the headline
  implied_mcap_usd: number; // peer-implied circulating market cap (V_hat)
  implied_mcap_lo_usd: number; // 80% prediction interval, low end
  implied_mcap_hi_usd: number; // 80% prediction interval, high end
  est_airdrop_pool_usd: number; // 7.5% of V_hat: the mid-point user allocation
  farmer_yield_bps: number; // P x pool / tvl, in basis points
  break_even_capital_usd: number; // capital at which expected yield covers a year of gas
  low_capital_efficiency: boolean; // true when small-account farming is negative-EV
  /** Net value per operator hour at $10,000 of capital (midpoint-case yield minus gas, divided by annual hours). */
  net_usd_per_hr_10k: number;
  /** Net value per operator hour at $25,000 of capital. */
  net_usd_per_hr_25k: number;
  /** Operator hours per year: setup minutes / 60 + 52 × weekly minutes / 60. */
  annual_hours: number;
  valuationTerms: TermContribution[];
  oddsTerms: TermContribution[];
  peers: { slug: string; name: string; mcap_usd: number; mcap_tvl: number }[];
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

export interface TokenizedWatchlistRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string; // which strict-rule condition caught it
}

/** A recordsNoToken row set aside as the child of a tokenized parent brand. */
export interface InheritedTokenRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  brandToken: string; // distinctive leading brand token, snapshot-derived
  parentSlugs: string[]; // tokenized rows in the same snapshot sharing the brand token
  reason: string;
  /** The fitted P(launch) the row would carry — scored, never ranked — so the bucket is auditable. */
  p_launch: number;
  /** The cured sensitivity of that P(launch) — same hazard, cure plateau applied; never the headline. */
  p_launch_cured: number;
}

/** Which structural test set a row aside: the category column, the brief's own exchange-name test, the brief's own wrapped/staked product-name test, or the hand-coded listed-parent brand list. */
export type StructuralRuleKind = 'category' | 'exchange-product' | 'derivative-name' | 'listed-parent';

/** A recordsNoToken row set aside as a structural non-launcher (custody/peg category, exchange product, derivative product name, or listed-parent brand). */
export interface StructuralRow {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  rule: StructuralRuleKind;
  reason: string;
  /** The fitted P(launch) the row would carry — scored, never ranked — so the bucket is auditable. */
  p_launch: number;
  /** The cured sensitivity of that P(launch) — same hazard, cure plateau applied; never the headline. */
  p_launch_cured: number;
}

export interface Radar {
  as_of: string;
  source: string;
  floor_usd: number;
  counts: { protocols: number; pre_token: number; watchlist: number; live: number };
  rows: RadarRow[];
  live: LiveRow[];
  tokenizedWatchlist: TokenizedWatchlistRow[];
  inheritedToken: InheritedTokenRow[];
  structuralNonLaunch: StructuralRow[];
  audit: ModelAudit;
}

/** One perturbation of the fitted board, compared against the headline board over all 226 ranked rows. */
export interface SensitivityRow {
  perturbation: string;
  spearmanRho: number; // Spearman rank correlation vs the headline board
  top15Overlap: number; // rows shared with the headline top 15
  top50Overlap: number; // rows shared with the headline top 50
  medianEvUsd: number;
  farmCount: number; // rows with break-even capital ≤ $25,000 under the perturbation
  note: string;
}

/** The Target 2 refit-on-642 sensitivity: the same odds model refit on the 642 eligible rows only. */
export interface Refit642Detail {
  nTrain: number; // 642 eligible rows (416 tokenized + 226 ranked)
  baseRate: number; // tokenization rate on the eligible rows
  keptGroups: string[];
  test1LogLoss: number;
  test2LogLoss: number;
  headlineTest1LogLoss: number;
  headlineTest2LogLoss: number;
  spearmanRho: number;
  top15Overlap: number;
  top50Overlap: number;
  largestMoves: { slug: string; name: string; fromRank: number; toRank: number; fromEv: number; toEv: number }[];
}

/** Rank-stability / sensitivity report (v8 Robustness section). */
export interface RobustnessReport {
  refit642: Refit642Detail;
  perturbations: SensitivityRow[];
  /** Skip rows whose break-even falls to ≤ $25,000 when V_hat is multiplied by the Duan factor. */
  duanFlipCount: number;
  /** The break-even threshold a Skip row must sit under to flip under Duan: $25,000 × Duan factor. */
  duanSkipThreshold: number;
  /** Hazard monotonicity over every scored row (ranked board + set-aside buckets): F(t+365) − F(t). */
  hazardMonotonicity: { minDeltaF: number; nonPositiveCount: number; rowsChecked: number };
}

/** Bootstrap rank-range summary (v8.2). Per-row [rankLo, rankHi] live on the rows themselves; this is the board-level summary. */
export interface BootstrapReport {
  /** Replicates actually scored (fewer than requested only if a replicate's resample could not be fitted). */
  replicates: number;
  /** Fixed seed of the bootstrap PRNG (Mulberry32): the same snapshot replays the same ranges. */
  seed: number;
  /** Median rank-range width (rankHi − rankLo) over all ranked rows. */
  medianWidth: number;
  /** Mean rank-range width over all ranked rows. */
  meanWidth: number;
  /** Widest rank range among the headline top 15. */
  top15MaxWidth: number;
  /** Headline top-15 rows whose whole bootstrap range stays inside the top 50. */
  top15WithinTop50: number;
}

const DAY_MS = 86_400_000;
const SNAPSHOT_SEED = 20261114;

/** Fixed seed for the v8.2 bootstrap rank ranges (Mulberry32): the same snapshot replays the same ranges. */
export const BOOTSTRAP_SEED = 20261206;
/** Bootstrap replicates for the v8.2 rank ranges. */
export const BOOTSTRAP_REPLICATES = 25;
/** Huber tuning constant for the v8.2 robust valuation comparison (the standard 1.345, for 95% efficiency at the normal). */
export const HUBER_K = 1.345;

/** Fixed-seed PRNG (Mulberry32): the only randomness in the model, and it is seeded. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic string hash (FNV-1a) for grouped fold assignment. */
export function fnv1a(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

const isFiniteNumber = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Parse and lightly validate the sealed snapshot; refuse anything malformed. */
export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (typeof raw?.as_of !== 'string' || !Array.isArray(raw?.protocols) || !Array.isArray(raw?.watchlist)) {
    throw new Error('snapshot: expected as_of, protocols[] and watchlist[]');
  }
  const seenSlugs = new Set<string>();
  for (const p of raw.protocols) {
    if (typeof p?.slug !== 'string' || typeof p?.name !== 'string' || typeof p?.tvl_usd !== 'number') {
      throw new Error('snapshot: a protocol is missing its slug, name or tvl_usd');
    }
    // Duplicate slugs would silently overwrite each other in the slug
    // lookup (bySlug.get), so refuse them here instead of ranking a
    // shadowed row.
    if (seenSlugs.has(p.slug)) throw new Error(`snapshot: duplicate slug ${p.slug}`);
    seenSlugs.add(p.slug);
    // A JSON literal like 1e999 parses to Infinity while still reading as a
    // 'number' above; an infinite TVL would poison every score it touches.
    if (!Number.isFinite(p.tvl_usd)) {
      throw new Error(`snapshot: protocol ${p.slug} has a non-finite tvl_usd`);
    }
    if (!Array.isArray(p.chains)) p.chains = [];
    if (p.category !== null && typeof p.category !== 'string') p.category = null;
    if (p.change_7d !== null && (typeof p.change_7d !== 'number' || !Number.isFinite(p.change_7d))) p.change_7d = null;
    if (p.mcap_usd !== null && (typeof p.mcap_usd !== 'number' || !Number.isFinite(p.mcap_usd))) p.mcap_usd = null;
  }
  return raw;
}

// ---------------------------------------------------------------------------
// The strict token rule (runs before any modelling).
//
// TOKENIZED when ANY of these holds: gecko_id is a real (non-placeholder)
// value, symbol is a real (non-placeholder) value, or mcap_usd > 0.
// PRE_TOKEN only when all three are negative. A row with gecko/symbol null
// but mcap_usd > 0 is a snapshot anomaly: it counts as tokenized and is
// flagged as such in the audit panel. Placeholders the snapshot may carry
// ("-", "N/A", "null", "") never count as a token.
// ---------------------------------------------------------------------------

export function isPlaceholder(value: string | null): boolean {
  return value === null || value === '' || value === '-' || value === 'N/A' || value === 'null';
}

/** True when the snapshot records a token for this protocol, by the strict rule. */
export function recordsToken(p: Protocol): boolean {
  return !isPlaceholder(p.gecko_id) || !isPlaceholder(p.symbol) || (p.mcap_usd !== null && p.mcap_usd > 0);
}

/** True when the protocol records no token: all three strict-rule conditions negative. */
export function recordsNoToken(p: Protocol): boolean {
  return !recordsToken(p);
}

/** True for the anomaly the strict rule exists to catch: mcap > 0 with no token identifiers. */
export function isMcapAnomaly(p: Protocol): boolean {
  return isPlaceholder(p.gecko_id) && isPlaceholder(p.symbol) && p.mcap_usd !== null && p.mcap_usd > 0;
}

/** Which strict-rule condition(s) mark the protocol tokenized, for the audit panel. */
export function tokenEvidence(p: Protocol): string {
  const parts: string[] = [];
  if (!isPlaceholder(p.gecko_id)) parts.push(`gecko_id ${p.gecko_id}`);
  if (!isPlaceholder(p.symbol)) parts.push(`symbol ${p.symbol}`);
  if (p.mcap_usd !== null && p.mcap_usd > 0) parts.push(`mcap_usd $${Math.round(p.mcap_usd).toLocaleString('en-US')}`);
  if (parts.length === 0) return 'no token recorded';
  return parts.join(', ');
}

/** Whole days from listed_at to as_of (UTC), or null when no date is recorded.
 * A malformed date string also yields null (Date.parse is NaN, never a
 * throw); a future date yields 0, never a negative age. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null || typeof listedAt !== 'string') return null;
  const start = Date.parse(`${listedAt}T00:00:00Z`);
  const end = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  return Math.max(0, Math.round((end - start) / DAY_MS));
}

/**
 * The legacy-age floor: the greatest age in whole days among rows with a
 * recorded listed_at — i.e. the age implied by the snapshot's earliest
 * recorded listing date. In DefiLlama, listed_at = null marks a legacy
 * protocol listed before listing dates were recorded, so a null date is
 * imputed to this floor (never to the median age, which would treat a
 * 6-year-old wrapper like a young startup). Null when no row carries a date.
 */
export function earliestListedAgeDays(protocols: Protocol[], asOf: string): number | null {
  let floor: number | null = null;
  for (const p of protocols) {
    const d = ageDays(asOf, p.listed_at);
    if (d !== null && (floor === null || d > floor)) floor = d;
  }
  return floor;
}

/** The earliest recorded listed_at date in the rows, or null when none is recorded. */
export function earliestListedDate(protocols: Protocol[]): string | null {
  let earliest: string | null = null;
  for (const p of protocols) {
    if (typeof p.listed_at !== 'string') continue;
    if (Number.isFinite(Date.parse(`${p.listed_at}T00:00:00Z`)) && (earliest === null || p.listed_at < earliest)) {
      earliest = p.listed_at;
    }
  }
  return earliest;
}

// ---------------------------------------------------------------------------
// Snapshot-internal set-asides: brand inheritance and the structural tests.
// Both are derived from the snapshot's own rows at run time — no hardcoded
// protocol name list, no external data. A protocol name/slug never enters
// scoring; these rules only decide which recordsNoToken rows are ranked
// as fresh TGE candidates at all.
// ---------------------------------------------------------------------------

/** Lowercase alphanumeric tokens of a slug or name. */
export function splitTokens(text: string | null | undefined): string[] {
  if (typeof text !== 'string') return [];
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

/**
 * The distinctive leading brand token of a protocol: the first token of
 * its slug, falling back to the first token of its name. For "binance-
 * staked-eth" that is "binance"; for a single-token slug it is the slug
 * itself (the brand root, never a child wrapper).
 */
export function leadingBrandToken(p: Protocol): string | null {
  const slugTokens = splitTokens(p.slug);
  if (slugTokens.length > 0) return slugTokens[0];
  const nameTokens = splitTokens(p.name);
  return nameTokens.length > 0 ? nameTokens[0] : null;
}

/**
 * Document frequency of every token across the snapshot: in how many
 * protocols' slug/name token sets the token appears. Generic descriptors
 * (wrapped, liquid, staked, bridge, ...) appear in many protocols and
 * are filtered out by the low-frequency bar below; a brand token such as
 * a project's own name appears in only its own family of rows.
 */
export function tokenDocumentFrequency(protocols: Protocol[]): Map<string, number> {
  const df = new Map<string, number>();
  for (const p of protocols) {
    const tokens = new Set([...splitTokens(p.slug), ...splitTokens(p.name)]);
    for (const token of tokens) df.set(token, (df.get(token) ?? 0) + 1);
  }
  return df;
}

/** A brand token counts as distinctive when at most 10 protocols carry it. */
export const DISTINCTIVE_BRAND_DF_MAX = 10;

/**
 * Sibling/parent brand token inheritance, inside the snapshot: a
 * recordsNoToken row whose leading brand token is distinctive (document
 * frequency <= 10) and is also the leading token of one or more
 * tokenized rows in the same snapshot inherits existing-token status —
 * it is a child wrapper of a brand whose token already trades, not a
 * fresh TGE candidate. Watchlist rows are exempt: every pre-token
 * watchlist row stays on the board. A single-token row is the brand
 * root itself, never a child, and is never inherited.
 */
export function inheritedTokenRows(snapshot: Snapshot): InheritedTokenRow[] {
  const watch = new Set(snapshot.watchlist);
  const df = tokenDocumentFrequency(snapshot.protocols);
  const parentsByBrand = new Map<string, Protocol[]>();
  for (const p of snapshot.protocols) {
    if (!recordsToken(p)) continue;
    const brand = leadingBrandToken(p);
    if (brand === null) continue;
    const slot = parentsByBrand.get(brand) ?? [];
    slot.push(p);
    parentsByBrand.set(brand, slot);
  }
  const out: InheritedTokenRow[] = [];
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) continue;
    if (watch.has(p.slug)) continue;
    const brand = leadingBrandToken(p);
    if (brand === null) continue;
    if (splitTokens(p.slug).length < 2 && splitTokens(p.name).length < 2) continue;
    if ((df.get(brand) ?? 0) > DISTINCTIVE_BRAND_DF_MAX) continue;
    const parents = (parentsByBrand.get(brand) ?? []).filter((q) => q.slug !== p.slug);
    if (parents.length === 0) continue;
    const parentSlugs = [...new Set(parents.map((q) => q.slug))].sort();
    out.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      brandToken: brand,
      parentSlugs,
      reason: `shares the distinctive brand token "${brand}" with tokenized ${parentSlugs.join(', ')} in the same snapshot, so it inherits existing-token status`,
      // Unscored here: buildRadar fills p_launch and p_launch_cured from the fitted models.
      // NaN means no score was attached (the dashboard renders it as '—').
      p_launch: Number.NaN,
      p_launch_cured: Number.NaN,
    });
  }
  out.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return out;
}

/**
 * Structural custody/peg categories, from the snapshot's category column
 * only. CEX rows are off-chain Proof-of-Reserves trackers; Bridge and
 * Canonical Bridge rows are wrapped/custody pass-through whose TVL is
 * not a governance protocol's own TVL; restaked/anchored/wrapped-BTC
 * plus stablecoin wrappers are currency/custody wrappers. The honest
 * reason for setting them aside is that TVL basis — peer-TVL valuation
 * does not apply to pass-through deposits or custody — never a claim
 * they will not launch. Liquid Staking, Liquid Restaking and Cross
 * Chain Bridge are deliberately NOT here: those categories hold genuine
 * pre-token launch candidates, some of the highest pre-token-to-token
 * conversion of the last cycle (ether.fi, Renzo, Puffer, Swell, Lombard,
 * Stargate, Across), and the odds model itself keeps the category prior,
 * so it would already give them high P(launch). Bridge stays only
 * because this snapshot's pre-token Bridge rows are custody/wrapped
 * pass-through (WBTC $7.9B, coinbase-bridge $7.2B, binance-bitcoin
 * $4.7B, usdt0 $3.6B, ccip $1.8B) — verified row by row, not assumed
 * from the category name. This list is a hand-coded category rule: it
 * never went through the K-fold and temporal-cohort gates, and the
 * audit panel says so.
 */
export const STRUCTURAL_CATEGORIES: ReadonlySet<string> = new Set([
  'CEX',
  'Bridge',
  'Canonical Bridge',
  'Restaked BTC',
  'Anchor BTC',
  'Decentralized BTC',
  'Stablecoin Wrapper',
]);

/** True when the row's category marks it a structural custody/peg non-launcher. */
export function isStructuralNonLauncher(p: Protocol): boolean {
  return p.category !== null && STRUCTURAL_CATEGORIES.has(p.category);
}

/**
 * The exchange names the brief itself names (RULES.txt, the watchlist
 * rule): a protocol whose name begins with one of these is treated by
 * the house's own rule as that exchange's product, not as an
 * independent launch candidate. The structural bucket applies the
 * brief's own test, unchanged, to non-watchlist rows.
 */
export const EXCHANGE_NAME_PREFIXES: ReadonlySet<string> = new Set([
  'binance',
  'coinbase',
  'bybit',
  'kraken',
  'bitget',
  'okx',
  'bitfinex',
  'gemini',
]);

/**
 * Brands whose parent company is publicly listed, hand-coded and
 * disclosed (the same disclosure standard as the category list
 * above): a token issued under such a brand would be the listed
 * parent's instrument, not a fresh protocol launch. "figure" is
 * Figure Technologies (publicly listed); its snapshot rows are
 * Figure Markets Prime and Figure Markets Exchange.
 */
export const LISTED_PARENT_BRANDS: ReadonlyMap<string, string> = new Map([
  ['figure', 'Figure Technologies'],
]);

/**
 * The structural test a row trips, or null when it trips none. The
 * tests run in a fixed order — category, exchange name, derivative
 * product name, listed-parent brand — and the first that trips names
 * the row's rule and writes its reason. Tests (a)–(c) read only the
 * snapshot's own category and name fields and mirror the product
 * tests the brief's watchlist rule applies; test (d) is the
 * hand-coded brand list above. None of the four is a gated model
 * term, and the audit panel says so.
 */
export function structuralRule(p: Protocol): { kind: StructuralRuleKind; reason: string } | null {
  if (isStructuralNonLauncher(p)) {
    return {
      kind: 'category',
      reason: `category ${p.category} is a custodial/peg structural category: its TVL is pass-through deposits or custody, not a valid value basis for peer-TVL valuation — so the row is set aside, not a claim it will never launch`,
    };
  }
  const words = splitTokens(p.name);
  if (words.length > 0 && EXCHANGE_NAME_PREFIXES.has(words[0])) {
    return {
      kind: 'exchange-product',
      reason: `its name begins with the exchange name "${words[0]}": the brief's own watchlist rule treats an exchange-prefixed row as the exchange's own product rather than an independent launch candidate, and its TVL is that product's balances — pass-through, not a fresh launch's value basis`,
    };
  }
  if (words.includes('wrapped') || words.includes('staked')) {
    return {
      kind: 'derivative-name',
      reason: `its name declares the product itself a wrapped or staked claim ("${p.name}"): the row is a derivative of an asset that already trades, so its TVL is pass-through of that asset, not a fresh launch's value basis — the same product test the brief's watchlist rule applies`,
    };
  }
  const brand = leadingBrandToken(p);
  const parent = brand === null ? undefined : LISTED_PARENT_BRANDS.get(brand);
  if (parent !== undefined) {
    return {
      kind: 'listed-parent',
      reason: `its brand is ${parent}, a publicly listed company: a token under this brand would be the listed parent's instrument, not a fresh protocol launch — set aside under the hand-coded listed-parent brand rule, disclosed here and in the audit panel`,
    };
  }
  return null;
}

/**
 * Non-watchlist recordsNoToken rows that trip a structural test, set
 * aside into the audited structural bucket instead of being ranked.
 * Watchlist rows are exempt and stay on the board (the gate requires
 * every watchlist protocol among the board's rows). Rows already
 * inherited (passed in as a slug set) are not double-counted here.
 */
export function structuralBucketRows(snapshot: Snapshot, inheritedSlugs: Set<string> = new Set()): StructuralRow[] {
  const watch = new Set(snapshot.watchlist);
  const out: StructuralRow[] = [];
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) continue;
    if (watch.has(p.slug)) continue;
    if (inheritedSlugs.has(p.slug)) continue;
    const rule = structuralRule(p);
    if (rule === null) continue;
    out.push({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      rule: rule.kind,
      reason: rule.reason,
      // Unscored here: buildRadar fills p_launch and p_launch_cured from the fitted models.
      // NaN means no score was attached (the dashboard renders it as '—').
      p_launch: Number.NaN,
      p_launch_cured: Number.NaN,
    });
  }
  out.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  return out;
}

// ---------------------------------------------------------------------------
// Cure/plateau hazard — OFF in the headline, kept only as a sensitivity.
// A plain logistic CDF forces cumulative token incidence toward 100%
// at infinite age, which overstates the 1-year forward hazard for
// multi-year holdouts. The cure form flattens cumulative incidence near
// an empirical plateau c < 1 estimated from the snapshot's own mature
// cohort (protocols older than 3 years):
//   F_cure(t) = c * F(t)
//   P(launch in 365d | tokenless at t) = (F_cure(t+365) - F_cure(t)) / (1 - F_cure(t))
// As t grows, F_cure(t) -> c and the numerator -> 0, so old holdouts
// collapse toward the 0.01 floor while young protocols are barely moved.
// The 1095-day threshold feeds ONLY the plateau estimate: the cure is
// applied the same way at every age, so there is no step at 3 years.
// BUT the cure is NOT the headline: F(t) comes from the logistic fit on
// has_token, so it already estimates the observed share tokenized by age
// t, never-launchers included. Multiplying by c therefore scales an
// already-fitted curve rather than refitting it — it double-counts the
// never-launchers. The cure calibration on the temporal holdout proves
// it: the cured curve sits below the observed tokenization rate in every
// age bucket and doubles holdout error (MAE 0.167 cured vs 0.077
// uncured). The entry's own rule is that every modelling component must
// pass the temporal holdout to stay, so the cure is switched off in the
// headline (c = 1) and kept only as a disclosed sensitivity column
// (p_launch_cured), with the calibration table in the audit panel as the
// reason. The plateau estimate itself pools ages 3–5 years, so it is
// roughly a lower bound on the true asymptote, and rows whose listing
// date was imputed to the legacy-age floor land in the old cohort, which
// can shift c. DefiLlama delisting dead tokenless projects biases it the
// other way.
// ---------------------------------------------------------------------------

/** Protocols older than 3 years define the mature cohort for the plateau. */
export const MATURE_COHORT_DAYS = 1095;

/** Estimate the cure plateau from the snapshot's mature cohort. */
export function curePlateauEstimate(
  rows: Protocol[],
  asOf: string,
): { plateau: number; nOld: number; tokenizedOld: number } {
  const old = rows.filter((p) => {
    const d = ageDays(asOf, p.listed_at);
    return d !== null && d > MATURE_COHORT_DAYS;
  });
  if (old.length < 10) return { plateau: 1, nOld: old.length, tokenizedOld: 0 };
  const tokenizedOld = old.filter(recordsToken).length;
  const rate = tokenizedOld / old.length;
  return { plateau: clamp(rate, 0.5, 0.95), nOld: old.length, tokenizedOld };
}

/**
 * The 12-month conditional hazard under the cure/plateau curve. The
 * denominator is floored away from zero and the result is checked for
 * finiteness: when the logistic curve saturates (fT = fT365 = 1.0) the
 * ratio is 0/0, and this returns 0 instead of NaN (the caller clamps
 * to the 0.01 floor).
 */
export function conditionalHazard(fT: number, fT365: number, plateau = 1): number {
  const c = Number.isFinite(plateau) ? clamp(plateau, 0.01, 1) : 1;
  const fC = c * (Number.isFinite(fT) ? fT : 0);
  const fC365 = c * (Number.isFinite(fT365) ? fT365 : 0);
  const denom = Math.max(1 - fC, 1e-6);
  const hazard = (fC365 - fC) / denom;
  return Number.isFinite(hazard) ? hazard : 0;
}

// ---------------------------------------------------------------------------
// Small deterministic linear algebra: ridge regression and L2 logistic
// regression (IRLS / Newton), both on standardized features with an
// unpenalized intercept. No dependencies, no randomness.
// ---------------------------------------------------------------------------

/** Solve A x = b by Gaussian elimination with partial pivoting. A is n x n. */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > Math.abs(M[pivot][col])) pivot = r;
    if (Math.abs(M[pivot][col]) < 1e-12) {
      // Singular direction: pin it to zero rather than exploding.
      M[pivot][col] = 1e-12;
    }
    if (pivot !== col) {
      const tmp = M[col];
      M[col] = M[pivot];
      M[pivot] = tmp;
    }
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / M[col][col];
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) M[r][c] -= factor * M[col][c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) sum -= M[i][j] * x[j];
    x[i] = sum / M[i][i];
  }
  return x;
}

export interface RidgeFit {
  intercept: number;
  beta: number[]; // one per standardized feature column
  mean: number[]; // per-column training means (for standardization)
  std: number[]; // per-column training stds (for standardization)
  yMean: number;
}

/** Ridge regression: y ~ intercept + X beta, L2 penalty lambda on beta only. */
export function fitRidge(X: number[][], y: number[], lambda = 1.0): RidgeFit {
  const n = y.length;
  const d = X.length === 0 ? 0 : X[0].length;
  const mean = new Array<number>(d).fill(0);
  const std = new Array<number>(d).fill(1);
  for (let j = 0; j < d; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    mean[j] = s / Math.max(1, n);
    let v = 0;
    for (let i = 0; i < n; i++) v += (X[i][j] - mean[j]) ** 2;
    std[j] = Math.sqrt(v / Math.max(1, n)) || 1;
  }
  const yMean = y.reduce((a, b) => a + b, 0) / Math.max(1, n);
  if (d === 0 || n === 0) return { intercept: yMean, beta: [], mean, std, yMean };
  // Normal equations on standardized X and centered y.
  const A: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
  const b = new Array<number>(d).fill(0);
  for (let i = 0; i < n; i++) {
    const xs = X[i].map((v, j) => (v - mean[j]) / std[j]);
    const yc = y[i] - yMean;
    for (let a = 0; a < d; a++) {
      b[a] += xs[a] * yc;
      for (let c = 0; c < d; c++) A[a][c] += xs[a] * xs[c];
    }
  }
  for (let j = 0; j < d; j++) A[j][j] += lambda;
  const beta = solveLinear(A, b);
  return { intercept: yMean, beta, mean, std, yMean };
}

export function predictRidge(fit: RidgeFit, x: number[]): number {
  let out = fit.intercept;
  for (let j = 0; j < fit.beta.length; j++) out += fit.beta[j] * ((x[j] - fit.mean[j]) / fit.std[j]);
  return out;
}

/**
 * Huber robust regression (v8.2): the same ridge problem as fitRidge, fitted
 * by iteratively reweighted least squares with Huber weights
 * w = min(1, k·s/|r|), s = 1.4826 × MAD of the residuals (floored away from
 * zero). A peer whose log-residual is an outlier is down-weighted, never
 * deleted, so the curve follows the typical peer rather than the right
 * tail — the valuation target's residuals are heavy-tailed (RMSE above 2
 * log points, Duan 12.22×), which is exactly the case Huber is built for.
 * Same return shape as fitRidge (intercept, beta, mean, std, yMean), so
 * predictRidge scores it and valuationCv can run it on the same splits.
 * Deterministic: fixed starting point (the ridge fit), fixed iteration
 * count, no randomness.
 */
export function fitHuber(X: number[][], y: number[], lambda = 1.0, k = HUBER_K): RidgeFit {
  const n = y.length;
  const d = X.length === 0 ? 0 : X[0].length;
  if (n === 0 || d === 0) return fitRidge(X, y, lambda);
  // Start from the ridge fit, then reweight. Standardization (mean/std)
  // is the same as fitRidge's, so the two fits are directly comparable.
  const mean = new Array<number>(d).fill(0);
  const std = new Array<number>(d).fill(1);
  for (let j = 0; j < d; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    mean[j] = s / n;
    let v = 0;
    for (let i = 0; i < n; i++) v += (X[i][j] - mean[j]) ** 2;
    std[j] = Math.sqrt(v / n) || 1;
  }
  const yMean = y.reduce((a, b) => a + b, 0) / n;
  const Xs = X.map((row) => row.map((v, j) => (v - mean[j]) / std[j]));
  const yc = y.map((v) => v - yMean);
  let beta = fitRidge(X, y, lambda).beta;
  const solveWeighted = (weights: number[]): number[] => {
    const A: number[][] = Array.from({ length: d }, () => new Array<number>(d).fill(0));
    const b = new Array<number>(d).fill(0);
    for (let i = 0; i < n; i++) {
      const w = weights[i];
      if (w === 0) continue;
      for (let a = 0; a < d; a++) {
        b[a] += w * Xs[i][a] * yc[i];
        for (let c = 0; c < d; c++) A[a][c] += w * Xs[i][a] * Xs[i][c];
      }
    }
    for (let j = 0; j < d; j++) A[j][j] += lambda;
    return solveLinear(A, b);
  };
  for (let iter = 0; iter < 50; iter++) {
    const residuals = Xs.map((xs, i) => yc[i] - xs.reduce((s, v, j) => s + beta[j] * v, 0));
    const med = quantile([...residuals].sort((a, b) => a - b), 0.5);
    const absDev = residuals.map((r) => Math.abs(r - med)).sort((a, b) => a - b);
    const mad = quantile(absDev, 0.5);
    // The robust scale: 1.4826 × MAD, floored so a degenerate (all-equal)
    // residual set cannot divide by zero — with s floored, every weight
    // is 1 and the step is the plain ridge step.
    const s = Math.max(1.4826 * mad, 1e-6);
    const cutoff = k * s;
    const weights = residuals.map((r) => {
      const a = Math.abs(r - med);
      return a <= cutoff ? 1 : cutoff / a;
    });
    const next = solveWeighted(weights);
    let maxChange = 0;
    for (let j = 0; j < d; j++) maxChange = Math.max(maxChange, Math.abs(next[j] - beta[j]));
    beta = next;
    if (maxChange < 1e-10) break;
  }
  return { intercept: yMean, beta, mean, std, yMean };
}

/**
 * ROC-AUC by the Mann-Whitney rank statistic, with average ranks for
 * ties (a tied pair scores 0.5). Returns NaN when either class is absent.
 * Deterministic: the sort is by predicted score with a byte-compare
 * tie-break on the index, so equal scores always share the same rank.
 */
export function rocAuc(actual: number[], predicted: number[]): number {
  const n = actual.length;
  const nPos = actual.reduce((s, v) => s + (v === 1 ? 1 : 0), 0);
  const nNeg = n - nPos;
  if (nPos === 0 || nNeg === 0 || n === 0) return Number.NaN;
  const order = actual.map((_, i) => i).sort((a, b) => predicted[a] - predicted[b] || a - b);
  const ranks = new Array<number>(n).fill(0);
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && predicted[order[j + 1]] === predicted[order[i]]) j++;
    // Average rank of the tied block, 1-based.
    const avgRank = (i + 1 + j + 1) / 2;
    for (let t = i; t <= j; t++) ranks[order[t]] = avgRank;
    i = j + 1;
  }
  let sumPosRanks = 0;
  for (let idx = 0; idx < n; idx++) if (actual[idx] === 1) sumPosRanks += ranks[idx];
  return (sumPosRanks - (nPos * (nPos + 1)) / 2) / (nPos * nNeg);
}

export interface LogisticFit {
  intercept: number;
  beta: number[];
  mean: number[];
  std: number[];
}

const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/**
 * L2 logistic regression by IRLS (Newton), at most 25 steps, deterministic.
 * The intercept is unpenalized; beta carries penalty lambda.
 */
export function fitLogistic(X: number[][], y: number[], lambda = 1.0): LogisticFit {
  const n = y.length;
  const d = X.length === 0 ? 0 : X[0].length;
  const mean = new Array<number>(d).fill(0);
  const std = new Array<number>(d).fill(1);
  for (let j = 0; j < d; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    mean[j] = s / Math.max(1, n);
    let v = 0;
    for (let i = 0; i < n; i++) v += (X[i][j] - mean[j]) ** 2;
    std[j] = Math.sqrt(v / Math.max(1, n)) || 1;
  }
  const baseRate = n === 0 ? 0.5 : clamp(y.reduce((a, b) => a + b, 0) / n, 0.01, 0.99);
  let intercept = Math.log(baseRate / (1 - baseRate));
  let beta = new Array<number>(d).fill(0);
  if (d === 0 || n === 0) return { intercept, beta, mean, std };
  const Xs = X.map((row) => row.map((v, j) => (v - mean[j]) / std[j]));
  for (let step = 0; step < 25; step++) {
    // Gradient and Hessian of the penalized log-likelihood.
    const grad0 = [0];
    const grad = new Array<number>(d).fill(0);
    const H: number[][] = Array.from({ length: d + 1 }, () => new Array<number>(d + 1).fill(0));
    let maxChange = 0;
    for (let i = 0; i < n; i++) {
      let z = intercept;
      for (let j = 0; j < d; j++) z += beta[j] * Xs[i][j];
      const p = clamp(sigmoid(z), 1e-9, 1 - 1e-9);
      const r = y[i] - p;
      const w = p * (1 - p);
      grad0[0] += r;
      for (let j = 0; j < d; j++) grad[j] += r * Xs[i][j];
      H[0][0] += w;
      for (let j = 0; j < d; j++) {
        H[0][j + 1] += w * Xs[i][j];
        H[j + 1][0] += w * Xs[i][j];
        for (let k = 0; k < d; k++) H[j + 1][k + 1] += w * Xs[i][j] * Xs[i][k];
      }
    }
    for (let j = 0; j < d; j++) {
      grad[j] -= lambda * beta[j];
      H[j + 1][j + 1] += lambda;
    }
    const stepVec = solveLinear(H, [grad0[0], ...grad]);
    intercept += stepVec[0];
    for (let j = 0; j < d; j++) {
      beta[j] += stepVec[j + 1];
      maxChange = Math.max(maxChange, Math.abs(stepVec[j + 1]));
    }
    if (maxChange < 1e-8) break;
  }
  return { intercept, beta, mean, std };
}

export function predictLogistic(fit: LogisticFit, x: number[]): number {
  let z = fit.intercept;
  for (let j = 0; j < fit.beta.length; j++) z += fit.beta[j] * ((x[j] - fit.mean[j]) / fit.std[j]);
  return sigmoid(z);
}

// ---------------------------------------------------------------------------
// Features. Every candidate term is a GROUP of one or more columns, all
// computed strictly from the snapshot's ten fields — slug and name are
// never features. Preprocessing (winsor caps, medians, Empirical-Bayes
// priors) is fitted inside each training fold by buildFoldContext; the
// same context then featurizes the fold's test rows.
// ---------------------------------------------------------------------------

export type FeatureGroup = 'ln_tvl' | 'chg' | 'age' | 'cat_eb' | 'chain';

export const FEATURE_GROUPS: FeatureGroup[] = ['ln_tvl', 'chg', 'age', 'cat_eb', 'chain'];

export const GROUP_LABELS: Record<FeatureGroup, string> = {
  ln_tvl: 'ln(TVL)',
  chg: '7-day TVL momentum (signed-log, winsorized)',
  age: 'ln(age) + quadratic + missing-age flag',
  cat_eb: 'category prior (Empirical-Bayes shrunk)',
  chain: 'ln(chain count) + chain prior (Empirical-Bayes shrunk)',
};

/** Fold-local preprocessing state: everything a fold's training rows imply. */
export interface FoldContext {
  asOf: string;
  chgLo: number;
  chgHi: number;
  chgMedian: number;
  ageMedian: number; // median ln(age_days) over training rows with a date
  ageCenter: number; // mean ln(age_days), for the quadratic term
  ageFloorDays: number; // days from the earliest recorded listed_at to as_of (legacy-age floor)
  ageFloorDate: string | null; // the earliest recorded listed_at in the training rows
  catPrior: Map<string, number>;
  catGlobal: number;
  chainPrior: Map<string, number>;
  chainGlobal: number;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = q * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

const medianOf = (values: number[]): number => quantile([...values].sort((a, b) => a - b), 0.5);

/**
 * Signed-log 7-day change: sign(c) * ln(1 + |c|), c in per-cent units.
 * Missing (null/undefined/non-finite) input stays missing; a drop at or
 * past -100% is bounded at -99.9% before the transform so no -Infinity
 * can ever be produced, and absurd upside is bounded at +1,000,000%.
 */
export function signedLogChange(change7d: number | null | undefined): number | null {
  if (change7d === null || change7d === undefined || !Number.isFinite(change7d)) return null;
  const bounded = clamp(change7d, -99.9, 1_000_000);
  return Math.sign(bounded) * Math.log1p(Math.abs(bounded) / 100);
}

/** Empirical-Bayes prior strength m for the category/chain priors (see ebMeans). */
export const EB_PRIOR_M = 10;

/**
 * Empirical-Bayes shrunk group means for a target: (n_c * mean_c + m * global)
 * / (n_c + m), m = 10. Groups absent from training fall back to the global mean.
 */
export function ebMeans(
  keys: (string | null)[],
  targets: number[],
  m = EB_PRIOR_M,
): { prior: Map<string, number>; global: number } {
  const global = targets.length === 0 ? 0 : targets.reduce((a, b) => a + b, 0) / targets.length;
  const sums = new Map<string, { sum: number; n: number }>();
  keys.forEach((key, i) => {
    if (key === null) return;
    const slot = sums.get(key) ?? { sum: 0, n: 0 };
    slot.sum += targets[i];
    slot.n += 1;
    sums.set(key, slot);
  });
  const prior = new Map<string, number>();
  for (const [key, slot] of sums) {
    prior.set(key, (slot.sum + m * global) / (slot.n + m));
  }
  return { prior, global };
}

/**
 * Build a fold's preprocessing context from its training rows only.
 * targetOf maps each row to the fitted target (valuation y, or has_token).
 * chainKeysOf maps each row to the list of keys its chain prior averages over.
 */
export function buildFoldContext(
  train: Protocol[],
  asOf: string,
  targetOf: (p: Protocol) => number,
  chainKeysOf: (p: Protocol) => string[],
): FoldContext {
  const targets = train.map(targetOf);
  const chgValues = train
    .map((p) => signedLogChange(p.change_7d))
    .filter((v): v is number => v !== null)
    .sort((a, b) => a - b);
  const chgLo = chgValues.length === 0 ? 0 : quantile(chgValues, 0.01);
  const chgHi = chgValues.length === 0 ? 0 : quantile(chgValues, 0.99);
  const chgMedian = chgValues.length === 0 ? 0 : medianOf(chgValues);
  const lnAges = train
    .map((p) => ageDays(asOf, p.listed_at))
    .filter((d): d is number => d !== null)
    .map((d) => Math.log(Math.max(1, d)));
  const ageMedian = lnAges.length === 0 ? Math.log(365) : medianOf(lnAges);
  const ageCenter = lnAges.length === 0 ? Math.log(365) : lnAges.reduce((a, b) => a + b, 0) / lnAges.length;
  // Legacy-age floor for this fold: a null listed_at marks a protocol
  // listed before listing dates were recorded, so it is imputed to the
  // fold's earliest recorded listing date (the greatest age in the
  // fold), never to the median age.
  const floorDays = earliestListedAgeDays(train, asOf);
  const ageFloorDays = floorDays === null ? 365 : Math.max(1, floorDays);
  const ageFloorDate = earliestListedDate(train);
  const cat = ebMeans(train.map((p) => p.category), targets);
  // Chain prior: one EB mean per chain, from rows that carry it; a row's
  // chain feature is the average of its chains' priors (global if none).
  const chainKeys: string[] = [];
  const chainTargets: number[] = [];
  train.forEach((p, i) => {
    for (const key of chainKeysOf(p)) {
      chainKeys.push(key);
      chainTargets.push(targets[i]);
    }
  });
  const chain = ebMeans(chainKeys, chainTargets);
  return {
    asOf,
    chgLo,
    chgHi,
    chgMedian,
    ageMedian,
    ageCenter,
    ageFloorDays,
    ageFloorDate,
    catPrior: cat.prior,
    catGlobal: cat.global,
    chainPrior: chain.prior,
    chainGlobal: chain.global,
  };
}

/** The raw (unstandardized) columns of one feature group for one protocol. */
export function groupColumns(p: Protocol, group: FeatureGroup, ctx: FoldContext): number[] {
  switch (group) {
    case 'ln_tvl': {
      // A zero or non-finite TVL must never reach log unguarded: log(0)
      // is -Infinity, and 0 * -Infinity is NaN even when the term's
      // fitted weight is zero.
      const tvl = Number.isFinite(p.tvl_usd) && p.tvl_usd > 0 ? p.tvl_usd : 1;
      return [Math.log(tvl)];
    }
    case 'chg': {
      const raw = signedLogChange(p.change_7d);
      if (raw === null) return [ctx.chgMedian, 1];
      return [clamp(raw, ctx.chgLo, ctx.chgHi), 0];
    }
    case 'age': {
      const days = ageDays(ctx.asOf, p.listed_at);
      if (days === null) {
        // Legacy protocol (no listing date recorded): impute to the
        // fold's earliest recorded listing date, with the missing-age
        // flag set so the model can see the imputation.
        const lnFloor = Math.log(Math.max(1, ctx.ageFloorDays));
        return [lnFloor, (lnFloor - ctx.ageCenter) ** 2, 1];
      }
      const lnAge = Math.log(Math.max(1, days));
      return [lnAge, (lnAge - ctx.ageCenter) ** 2, 0];
    }
    case 'cat_eb':
      // A null or unseen category maps to the global base-rate prior,
      // never to an empty string or an undefined lookup.
      return [p.category === null ? ctx.catGlobal : (ctx.catPrior.get(p.category) ?? ctx.catGlobal)];
    case 'chain': {
      const keys = p.chains.length === 0 ? [] : p.chains;
      const prior =
        keys.length === 0
          ? ctx.chainGlobal
          : keys.reduce((s, k) => s + (ctx.chainPrior.get(k) ?? ctx.chainGlobal), 0) / keys.length;
      return [Math.log(Math.max(1, p.chains.length)), prior];
    }
  }
}

/** Columns for a set of groups, in FEATURE_GROUPS order. */
export function designRow(p: Protocol, groups: FeatureGroup[], ctx: FoldContext): number[] {
  const out: number[] = [];
  for (const group of FEATURE_GROUPS) {
    if (groups.includes(group)) out.push(...groupColumns(p, group, ctx));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Held-out tests. Test 1: stratified 5-fold CV. Test 2: temporal cohort
// splits by listed_at in both directions (fit the older cohort, test the
// newer, and the reverse). Test 2 is deliberately NOT a grouped holdout
// by category or chain: a grouped holdout mechanically kills category and
// chain features, because out-of-sample categories have no training examples
// and revert to the global prior, so no category term could ever pass it.
// Every split is deterministic (fixed seed / slug hash).
// ---------------------------------------------------------------------------

export interface Split {
  train: number[]; // indices into the row array
  test: number[];
}

/** Temporal cohort splits: fit older `cut` / test newer, and the reverse. */
export function temporalSplits<T>(rows: T[], dateOf: (row: T) => number | null, cut = 0.65): Split[] {
  const dated = rows
    .map((_, i) => i)
    .filter((i) => dateOf(rows[i]) !== null)
    .sort((a, b) => (dateOf(rows[a]) as number) - (dateOf(rows[b]) as number));
  if (dated.length < 10) return [];
  const cutIdx = Math.floor(dated.length * cut);
  const older = dated.slice(0, cutIdx);
  const newer = dated.slice(cutIdx);
  return [
    { train: older, test: newer },
    { train: newer, test: older },
  ];
}

/** Grouped 5-fold split by a key (primary chain, or '(none)').
 * Retained for diagnostics only: it is NOT a gating test, because a
 * grouped holdout mechanically kills the grouped feature (out-of-sample
 * groups revert to the global prior). */
export function groupedFolds<T>(rows: T[], groupOf: (row: T) => string, folds = 5): Split[] {
  const groups = [...new Set(rows.map(groupOf))];
  const buckets: number[][] = Array.from({ length: folds }, () => []);
  for (const group of groups) buckets[fnv1a(group) % folds].push(...rows.map((_, i) => i).filter((i) => groupOf(rows[i]) === group));
  return buckets
    .filter((test) => test.length > 0)
    .map((test) => {
      const testSet = new Set(test);
      return { train: rows.map((_, i) => i).filter((i) => !testSet.has(i)), test };
    });
}

const rmse = (actual: number[], predicted: number[]): number => {
  if (actual.length === 0) return Number.NaN;
  const s = actual.reduce((acc, y, i) => acc + (y - predicted[i]) ** 2, 0);
  return Math.sqrt(s / actual.length);
};

const logLoss = (actual: number[], predicted: number[]): number => {
  if (actual.length === 0) return Number.NaN;
  let s = 0;
  for (let i = 0; i < actual.length; i++) {
    const p = clamp(predicted[i], 1e-9, 1 - 1e-9);
    s += actual[i] === 1 ? -Math.log(p) : -Math.log(1 - p);
  }
  return s / actual.length;
};

const brier = (actual: number[], predicted: number[]): number => {
  if (actual.length === 0) return Number.NaN;
  return actual.reduce((acc, y, i) => acc + (predicted[i] - y) ** 2, 0) / actual.length;
};

/**
 * Stratified 5-fold buckets for the valuation target: rows sorted by y,
 * cut into blocks of ~n/5, seeded shuffle inside each block, dealt
 * round-robin so every fold sees every y-range. The same construction
 * valuationCv, gateValuation's out-of-fold loop and the Huber comparison
 * all use, so the ridge and Huber fits are scored on identical splits.
 */
export function valuationFoldBuckets(rows: Protocol[], y: number[]): number[][] {
  const keyed = rows.map((_, i) => i).sort((a, b) => y[a] - y[b]);
  const buckets: number[][] = Array.from({ length: 5 }, () => []);
  const rng = mulberry32(SNAPSHOT_SEED);
  const block = Math.max(1, Math.ceil(keyed.length / 5));
  for (let start = 0; start < keyed.length; start += block) {
    const chunk = keyed.slice(start, start + block);
    for (let i = chunk.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [chunk[i], chunk[j]] = [chunk[j], chunk[i]];
    }
    chunk.forEach((idx, k) => buckets[(Math.floor(start / block) + k) % 5].push(idx));
  }
  return buckets;
}

/**
 * Stratified 5-fold buckets for the odds target: the two has_token strata
 * shuffled separately (seeded) and dealt round-robin. The same
 * construction oddsCv, gateOdds' out-of-fold loop and the AUC computation
 * all use, so every held-out number for Target 2 comes from identical folds.
 */
export function oddsFoldBuckets(rows: Protocol[], y: number[]): number[][] {
  const rng = mulberry32(SNAPSHOT_SEED);
  const strata: number[][] = [[], []];
  rows.forEach((_, i) => strata[y[i]].push(i));
  const buckets: number[][] = Array.from({ length: 5 }, () => []);
  for (const stratum of strata) {
    const shuffled = [...stratum];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    shuffled.forEach((idx, k) => buckets[k % 5].push(idx));
  }
  return buckets;
}

/**
 * Score a candidate feature set for the valuation target on both out-of-sample
 * tests. Returns NaN for a test that cannot run (too few rows), so the
 * caller can treat it as "no evidence" rather than a pass.
 */
export interface GateOptions {
  /** Temporal-cohort split quantile (default 0.65): the older share that forms the first training cohort. */
  temporalCut?: number;
}

export function valuationCv(
  rows: Protocol[],
  asOf: string,
  groups: FeatureGroup[],
  opts: GateOptions = {},
  fitFn: (X: number[][], y: number[], lambda?: number) => RidgeFit = fitRidge,
): { test1: number; test2: number } {
  const y = rows.map((p) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd)));
  const targetOf = (p: Protocol) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd));
  const chainKeysOf = (p: Protocol) => p.chains;
  const dateOf = (p: Protocol) => {
    const d = ageDays(asOf, p.listed_at);
    return d === null ? null : Date.parse(asOf) - d * DAY_MS;
  };
  const fitPredict = (trainIdx: number[], testIdx: number[]): { actual: number[]; predicted: number[] } => {
    const train = trainIdx.map((i) => rows[i]);
    const ctx = buildFoldContext(train, asOf, targetOf, chainKeysOf);
    const fit = fitFn(trainIdx.map((i) => designRow(rows[i], groups, ctx)), trainIdx.map((i) => y[i]));
    return {
      actual: testIdx.map((i) => y[i]),
      predicted: testIdx.map((i) => predictRidge(fit, designRow(rows[i], groups, ctx))),
    };
  };
  // Test 1: stratified 5-fold on y (quantile blocks, seeded shuffle inside
  // each block, dealt round-robin so every fold sees every y-range).
  const buckets = valuationFoldBuckets(rows, y);
  const splits1: Split[] = buckets.map((test, f) => ({
    train: buckets.flatMap((b, i) => (i === f ? [] : b)),
    test,
  }));
  const t1 = splits1
    .map((s) => fitPredict(s.train, s.test))
    .filter((r) => r.actual.length > 0);
  const test1 = t1.length === 0 ? Number.NaN : rmse(t1.flatMap((r) => r.actual), t1.flatMap((r) => r.predicted));
  // Test 2: temporal cohort splits in both directions only (see the
  // section header: no grouped holdout — it would mechanically kill
  // category and chain features).
  const t2parts: { actual: number[]; predicted: number[] }[] = [];
  for (const split of temporalSplits(rows, dateOf, opts.temporalCut ?? 0.65)) t2parts.push(fitPredict(split.train, split.test));
  const t2 = t2parts.filter((r) => r.actual.length > 0);
  const test2 = t2.length === 0 ? Number.NaN : rmse(t2.flatMap((r) => r.actual), t2.flatMap((r) => r.predicted));
  return { test1, test2 };
}

/**
 * Out-of-fold predictions for the valuation target on the Test 1 folds,
 * under any fit function (ridge or Huber): one prediction per row, from
 * the fold that held it out. The caller derives residuals, the median
 * residual and the 80% PI coverage from these — the same folds the
 * headline's out-of-fold diagnostics use.
 */
export function valuationOof(
  rows: Protocol[],
  asOf: string,
  groups: FeatureGroup[],
  fitFn: (X: number[][], y: number[], lambda?: number) => RidgeFit = fitRidge,
): { actual: number[]; predicted: number[] } {
  const y = rows.map((p) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd)));
  const targetOf = (p: Protocol) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd));
  const chainKeysOf = (p: Protocol) => p.chains;
  const buckets = valuationFoldBuckets(rows, y);
  const predicted = new Array<number>(rows.length).fill(Number.NaN);
  buckets.forEach((test, f) => {
    const trainIdx = buckets.flatMap((b, i) => (i === f ? [] : b));
    if (test.length === 0 || trainIdx.length === 0) return;
    const trainCtx = buildFoldContext(trainIdx.map((i) => rows[i]), asOf, targetOf, chainKeysOf);
    const foldFit = fitFn(trainIdx.map((i) => designRow(rows[i], groups, trainCtx)), trainIdx.map((i) => y[i]));
    for (const i of test) predicted[i] = predictRidge(foldFit, designRow(rows[i], groups, trainCtx));
  });
  return { actual: y, predicted };
}

/** Same dual-test scoring for the odds target (log-loss + Brier, averaged). */
export function oddsCv(
  rows: Protocol[],
  asOf: string,
  groups: FeatureGroup[],
  opts: GateOptions = {},
): { test1LogLoss: number; test1Brier: number; test2LogLoss: number; test2Brier: number } {
  const y = rows.map((p) => (recordsToken(p) ? 1 : 0));
  const targetOf = (p: Protocol) => (recordsToken(p) ? 1 : 0);
  const chainKeysOf = (p: Protocol) => p.chains;
  const dateOf = (p: Protocol) => {
    const d = ageDays(asOf, p.listed_at);
    return d === null ? null : Date.parse(asOf) - d * DAY_MS;
  };
  const fitPredict = (trainIdx: number[], testIdx: number[]): { actual: number[]; predicted: number[] } => {
    const train = trainIdx.map((i) => rows[i]);
    const ctx = buildFoldContext(train, asOf, targetOf, chainKeysOf);
    const fit = fitLogistic(trainIdx.map((i) => designRow(rows[i], groups, ctx)), trainIdx.map((i) => y[i]));
    return {
      actual: testIdx.map((i) => y[i]),
      predicted: testIdx.map((i) => predictLogistic(fit, designRow(rows[i], groups, ctx))),
    };
  };
  // Test 1: stratified 5-fold on has_token (two strata, seeded shuffle).
  const buckets = oddsFoldBuckets(rows, y);
  const splits1: Split[] = buckets.map((test, f) => ({
    train: buckets.flatMap((b, i) => (i === f ? [] : b)),
    test,
  }));
  const t1 = splits1.map((s) => fitPredict(s.train, s.test)).filter((r) => r.actual.length > 0);
  // Test 2: temporal cohort splits in both directions only (see the
  // section header: no grouped holdout — it would mechanically kill
  // category and chain features).
  const test2parts: { actual: number[]; predicted: number[] }[] = [];
  for (const split of temporalSplits(rows, dateOf, opts.temporalCut ?? 0.65)) test2parts.push(fitPredict(split.train, split.test));
  const t2 = test2parts.filter((r) => r.actual.length > 0);
  const flat = (parts: { actual: number[]; predicted: number[] }[]) => ({
    actual: parts.flatMap((r) => r.actual),
    predicted: parts.flatMap((r) => r.predicted),
  });
  const f1 = flat(t1);
  const f2 = flat(t2);
  return {
    test1LogLoss: f1.actual.length === 0 ? Number.NaN : logLoss(f1.actual, f1.predicted),
    test1Brier: f1.actual.length === 0 ? Number.NaN : brier(f1.actual, f1.predicted),
    test2LogLoss: f2.actual.length === 0 ? Number.NaN : logLoss(f2.actual, f2.predicted),
    test2Brier: f2.actual.length === 0 ? Number.NaN : brier(f2.actual, f2.predicted),
  };
}

/**
 * Cure calibration on the temporal holdout: fit the logistic odds model
 * on each temporal cohort (older 65% / newer 35%, and the reverse),
 * predict cumulative incidence F(t) for the out-of-sample rows at their own
 * ages, and compare the cure-adjusted curve c*F(t) against the observed
 * tokenization rate by age bucket. The plateau c is a snapshot-level
 * constant (the deployed model's estimate from the full snapshot, not a
 * fitted term — the same status it has in gateOdds), so the holdout
 * tests the logistic curve with the deployed cure applied; estimating c
 * from each training cohort instead would silently switch the cure off
 * (c = 1) for the reverse split, whose young training cohort holds no
 * mature rows. Rows with no listing date are excluded (the temporal
 * splits drop undated rows). This table is the evidence the cure is OFF
 * in the headline: the cured curve sits BELOW the observed rate in
 * every age bucket, because F(t) already estimates the observed share
 * tokenized by age — scaling by c < 1 double-shrinks it — so the cure
 * fails the entry's own holdout gate (MAE 0.167 cured vs 0.077 uncured)
 * and is kept only as a sensitivity column.
 * Returns null when no temporal split can run.
 */
export function cureCalibration(
  rows: Protocol[],
  asOf: string,
  groups: FeatureGroup[],
  opts: GateOptions = {},
): CureCalibration | null {
  const dateOf = (p: Protocol) => {
    const d = ageDays(asOf, p.listed_at);
    return d === null ? null : Date.parse(asOf) - d * DAY_MS;
  };
  const splits = temporalSplits(rows, dateOf, opts.temporalCut ?? 0.65);
  if (splits.length === 0) return null;
  const targetOf = (p: Protocol) => (recordsToken(p) ? 1 : 0);
  const chainKeysOf = (p: Protocol) => p.chains;
  // The deployed plateau: a snapshot-level constant, not a fitted term.
  const c = curePlateauEstimate(rows, asOf).plateau;
  const acc = [
    { ageLoDays: 0, ageHiDays: 365 as number | null, n: 0, observed: 0, cure: 0, uncured: 0 },
    { ageLoDays: 365, ageHiDays: 730 as number | null, n: 0, observed: 0, cure: 0, uncured: 0 },
    { ageLoDays: 730, ageHiDays: 1095 as number | null, n: 0, observed: 0, cure: 0, uncured: 0 },
    { ageLoDays: 1095, ageHiDays: null as number | null, n: 0, observed: 0, cure: 0, uncured: 0 },
  ];
  for (const split of splits) {
    const train = split.train.map((i) => rows[i]);
    const ctx = buildFoldContext(train, asOf, targetOf, chainKeysOf);
    const fit = fitLogistic(
      split.train.map((i) => designRow(rows[i], groups, ctx)),
      split.train.map((i) => targetOf(rows[i])),
    );
    for (const i of split.test) {
      const p = rows[i];
      const days = ageDays(asOf, p.listed_at);
      if (days === null) continue;
      const age = Math.max(1, days);
      const f = predictLogistic(fit, designRow(p, groups, ctx));
      const bucket = acc.find((b) => age >= b.ageLoDays && (b.ageHiDays === null || age < b.ageHiDays));
      if (bucket === undefined) continue;
      bucket.n += 1;
      bucket.observed += targetOf(p);
      bucket.cure += c * f;
      bucket.uncured += f;
    }
  }
  const totalN = acc.reduce((s, b) => s + b.n, 0);
  if (totalN === 0) return null;
  const buckets: CureCalibrationBucket[] = acc.map((b) => ({
    ageLoDays: b.ageLoDays,
    ageHiDays: b.ageHiDays,
    n: b.n,
    observedRate: b.n === 0 ? 0 : b.observed / b.n,
    meanCure: b.n === 0 ? 0 : b.cure / b.n,
    meanUncured: b.n === 0 ? 0 : b.uncured / b.n,
  }));
  const mae = (key: 'meanCure' | 'meanUncured'): number =>
    buckets.reduce((s, b) => s + b.n * Math.abs(b[key] - b.observedRate), 0) / totalN;
  return { buckets, maeCure: mae('meanCure'), maeUncured: mae('meanUncured') };
}

// ---------------------------------------------------------------------------
// Gating: forward selection where a term is kept ONLY when it improves
// out-of-sample error on BOTH out-of-sample tests. The baseline is the
// intercept-only model. Every candidate is tried against the current set;
// the best improver (on both tests) joins, and the loop stops when no
// candidate improves both. Rejected terms are reported, never hidden.
// ---------------------------------------------------------------------------

export interface ValuationModel {
  groups: FeatureGroup[];
  ctx: FoldContext;
  fit: RidgeFit;
  smearing: number;
  pi80Lo: number;
  pi80Hi: number;
  audit: ValuationAudit;
}

export function gateValuation(rows: Protocol[], asOf: string, opts: GateOptions = {}): ValuationModel {
  const n = rows.length;
  const y = rows.map((p) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd)));
  const yMean = n === 0 ? 0 : y.reduce((a, b) => a + b, 0) / n;
  const emptyAudit = (reason: string): ValuationAudit => ({
    nTrain: n,
    intercept: yMean,
    smearing: 1,
    duanSmearing: 1,
    pi80Lo: 0,
    pi80Hi: 0,
    test1Rmse: Number.NaN,
    test2Rmse: Number.NaN,
    baselineTest1Rmse: Number.NaN,
    baselineTest2Rmse: Number.NaN,
    coefficients: [],
    terms: FEATURE_GROUPS.map((g) => ({
      group: g,
      label: GROUP_LABELS[g],
      kept: false,
      test1: Number.NaN,
      test2: Number.NaN,
      test1Baseline: Number.NaN,
      test2Baseline: Number.NaN,
      reason,
    })),
    oofMedianResidual: Number.NaN,
    pi80Coverage: Number.NaN,
    impliedR2: Number.NaN,
    categoryResiduals: [],
    huber: null,
  });
  if (n < 10) {
    // Too little training data for a fitted model: intercept-only, every
    // term rejected on sample size, honestly reported as such.
    const ctx = buildFoldContext(rows, asOf, (p) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd)), (p) => p.chains);
    const fit = fitRidge(rows.map(() => [] as number[]), y);
    return {
      groups: [],
      ctx,
      fit,
      smearing: 1,
      pi80Lo: 0,
      pi80Hi: 0,
      audit: emptyAudit('rejected: fewer than 10 tokenized peers with mcap_usd > 0 to fit on'),
    };
  }
  const baseline = valuationCv(rows, asOf, [], opts);
  // Memoize CV evaluations by group set: the audit loop re-asks for the
  // same sets the forward selection already scored.
  const cvCache = new Map<string, { test1: number; test2: number }>();
  const cv = (groups: FeatureGroup[]) => {
    const key = [...groups].sort().join(',');
    const hit = cvCache.get(key);
    if (hit !== undefined) return hit;
    const scores = valuationCv(rows, asOf, groups, opts);
    cvCache.set(key, scores);
    return scores;
  };
  let current: FeatureGroup[] = [];
  let currentScores = baseline;
  const termAudits: TermAudit[] = [];
  // Forward selection, one term at a time.
  for (;;) {
    let best: { group: FeatureGroup; scores: { test1: number; test2: number } } | null = null;
    for (const candidate of FEATURE_GROUPS) {
      if (current.includes(candidate)) continue;
      const trial = [...current, candidate];
      const scores = cv(trial);
      const improvesBoth =
        Number.isFinite(scores.test1) &&
        Number.isFinite(scores.test2) &&
        scores.test1 < currentScores.test1 &&
        scores.test2 < currentScores.test2;
      if (!improvesBoth) continue;
      const gain = (currentScores.test1 - scores.test1) + (currentScores.test2 - scores.test2);
      if (best === null || gain > (currentScores.test1 - best.scores.test1) + (currentScores.test2 - best.scores.test2)) {
        best = { group: candidate, scores };
      }
    }
    if (best === null) break;
    current = [...current, best.group];
    currentScores = best.scores;
  }
  // Audit every group: kept ones with their scores, rejected ones with the
  // reason they failed (tried against the final kept set, both tests).
  for (const group of FEATURE_GROUPS) {
    if (current.includes(group)) {
      const withGroup = cv(current);
      const withoutGroup = cv(current.filter((g) => g !== group));
      termAudits.push({
        group,
        label: GROUP_LABELS[group],
        kept: true,
        test1: withGroup.test1,
        test2: withGroup.test2,
        test1Baseline: withoutGroup.test1,
        test2Baseline: withoutGroup.test2,
        reason: 'kept: improves RMSE on both out-of-sample gates',
      });
    } else {
      const trial = cv([...current, group]);
      termAudits.push({
        group,
        label: GROUP_LABELS[group],
        kept: false,
        test1: trial.test1,
        test2: trial.test2,
        test1Baseline: currentScores.test1,
        test2Baseline: currentScores.test2,
        reason: 'rejected by the out-of-sample gates: adding it did not improve RMSE on both gates',
      });
    }
  }
  // Final fit on all training rows, with out-of-fold residuals for the
  // smearing factor and the 80% prediction interval.
  const ctx = buildFoldContext(rows, asOf, (p) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd)), (p) => p.chains);
  const fit = fitRidge(rows.map((p) => designRow(p, current, ctx)), y);
  const oof = valuationOof(rows, asOf, current);
  const oofResiduals: number[] = [];
  const oofPred: number[] = new Array<number>(n).fill(Number.NaN);
  oof.actual.forEach((actual, i) => {
    if (!Number.isFinite(oof.predicted[i])) return;
    oofPred[i] = oof.predicted[i];
    oofResiduals.push(actual - oof.predicted[i]);
  });
  const smearing = oofResiduals.length === 0 ? 1 : oofResiduals.reduce((s, r) => s + Math.exp(r), 0) / oofResiduals.length;
  const sortedRes = [...oofResiduals].sort((a, b) => a - b);
  const pi80Lo = sortedRes.length === 0 ? 0 : quantile(sortedRes, 0.1);
  const pi80Hi = sortedRes.length === 0 ? 0 : quantile(sortedRes, 0.9);
  // Out-of-fold diagnostics for the Calibration section: the median
  // residual (is exp(y_hat) really the conditional median?), the
  // empirical 80% PI coverage, the out-of-sample R², and the
  // per-category residual table (top 8 categories by peer count).
  const oofMedianResidual = sortedRes.length === 0 ? Number.NaN : quantile(sortedRes, 0.5);
  const pi80Coverage =
    oofResiduals.length === 0
      ? Number.NaN
      : oofResiduals.filter((r) => r >= pi80Lo && r <= pi80Hi).length / oofResiduals.length;
  const impliedR2 =
    Number.isFinite(currentScores.test1) && Number.isFinite(baseline.test1) && baseline.test1 > 0
      ? 1 - (currentScores.test1 * currentScores.test1) / (baseline.test1 * baseline.test1)
      : Number.NaN;
  const categoryResiduals: CategoryResidual[] = (() => {
    const byCat = new Map<string, number[]>();
    rows.forEach((p, i) => {
      if (!Number.isFinite(oofPred[i])) return;
      const key = p.category ?? 'Unclassified';
      const slot = byCat.get(key) ?? [];
      slot.push(i);
      byCat.set(key, slot);
    });
    return [...byCat.entries()]
      .map(([category, idxs]) => {
        const observed = idxs.map((i) => Math.exp(y[i])).sort((a, b) => a - b);
        const predicted = idxs.map((i) => Math.exp(oofPred[i])).sort((a, b) => a - b);
        const residuals = idxs.map((i) => y[i] - oofPred[i]);
        return {
          category,
          n: idxs.length,
          medianObservedMcapTvl: quantile(observed, 0.5),
          medianPredictedMcapTvl: quantile(predicted, 0.5),
          oofBias: residuals.reduce((a, b) => a + b, 0) / residuals.length,
          pi80Coverage: residuals.filter((r) => r >= pi80Lo && r <= pi80Hi).length / residuals.length,
        };
      })
      .sort((a, b) => b.n - a.n || (a.category < b.category ? -1 : 1))
      .slice(0, 8);
  })();
  // --- v8.2: the Huber robust comparison. The same peers, the same gated
  // term set, the same two gates (identical splits — valuationCv rebuilds
  // them from the same seed), fitted by Huber IRLS instead of ridge. The
  // headline stays the ridge fit: this is the comparison the README and
  // the audit panel report, so a reader can see whether down-weighting
  // the heavy right tail would have changed anything.
  const huberFit = fitHuber(
    rows.map((p) => designRow(p, current, ctx)),
    y,
  );
  const huberCv = valuationCv(rows, asOf, current, opts, fitHuber);
  const huberOof = valuationOof(rows, asOf, current, fitHuber);
  const huberResiduals: number[] = [];
  huberOof.actual.forEach((actual, i) => {
    if (Number.isFinite(huberOof.predicted[i])) huberResiduals.push(actual - huberOof.predicted[i]);
  });
  const huberSortedRes = [...huberResiduals].sort((a, b) => a - b);
  const huberPi80Lo = huberSortedRes.length === 0 ? 0 : quantile(huberSortedRes, 0.1);
  const huberPi80Hi = huberSortedRes.length === 0 ? 0 : quantile(huberSortedRes, 0.9);
  const huberLnTvlBeta = (() => {
    if (!current.includes('ln_tvl')) return Number.NaN;
    let offset = 0;
    for (const g of FEATURE_GROUPS) {
      if (g === 'ln_tvl') break;
      if (current.includes(g)) offset += groupColumns(rows[0], g, ctx).length;
    }
    const cols = groupColumns(rows[0], 'ln_tvl', ctx).length;
    return huberFit.beta.slice(offset, offset + cols).reduce((a, b) => a + b, 0);
  })();
  // The raw equation only exists when ln(TVL) is the sole kept term:
  // y = intercept + beta·(lnTVL − mean)/std, so the raw slope is
  // beta/std and the raw intercept absorbs the centering.
  const huberSingleTerm = current.length === 1 && current[0] === 'ln_tvl';
  const huberRawSlope = huberSingleTerm ? huberLnTvlBeta / (huberFit.std[0] || 1) : Number.NaN;
  const huberRawIntercept = huberSingleTerm
    ? huberFit.intercept - (huberLnTvlBeta * huberFit.mean[0]) / (huberFit.std[0] || 1)
    : Number.NaN;
  const huber: HuberComparison = {
    k: HUBER_K,
    intercept: huberFit.intercept,
    coefficient: huberLnTvlBeta,
    rawIntercept: huberRawIntercept,
    rawSlope: huberRawSlope,
    test1Rmse: huberCv.test1,
    test2Rmse: huberCv.test2,
    oofMedianResidual: huberSortedRes.length === 0 ? Number.NaN : quantile(huberSortedRes, 0.5),
    pi80Coverage:
      huberResiduals.length === 0
        ? Number.NaN
        : huberResiduals.filter((r) => r >= huberPi80Lo && r <= huberPi80Hi).length / huberResiduals.length,
  };
  // NOTE on the point estimate: the design spec allows the median
  // exp(y_hat) or Duan smearing. With out-of-fold residual RMSE above 2
  // log points the Duan factor is ~12x — the right tail of the residual
  // distribution, not the typical peer — so the point estimate uses the
  // median and the Duan factor is reported as a diagnostic only.
  const coefficients = FEATURE_GROUPS.filter((g) => current.includes(g)).map((group) => {
    // Sum the standardized betas of the group's columns as one readable
    // coefficient per group. Offsets walk FEATURE_GROUPS order, matching
    // the fitted beta layout.
    let offset = 0;
    for (const g of FEATURE_GROUPS) {
      if (g === group) break;
      if (current.includes(g)) offset += groupColumns(rows[0], g, ctx).length;
    }
    const cols = groupColumns(rows[0], group, ctx).length;
    const coef = fit.beta.slice(offset, offset + cols).reduce((a, b) => a + b, 0);
    return { group, coefficient: coef };
  });
  return {
    groups: current,
    ctx,
    fit,
    smearing: 1,
    pi80Lo,
    pi80Hi,
    audit: {
      nTrain: n,
      intercept: fit.intercept,
      smearing: 1,
      duanSmearing: smearing,
      pi80Lo,
      pi80Hi,
      test1Rmse: currentScores.test1,
      test2Rmse: currentScores.test2,
      baselineTest1Rmse: baseline.test1,
      baselineTest2Rmse: baseline.test2,
      coefficients,
      terms: termAudits,
      oofMedianResidual,
      pi80Coverage,
      impliedR2,
      categoryResiduals,
      huber,
    },
  };
}

export interface OddsModel {
  groups: FeatureGroup[];
  ctx: FoldContext;
  fit: LogisticFit;
  hazardUsed: boolean;
  ageSlope: number | null;
  curePlateau: number;
  curePlateauN: number;
  curePlateauTokenized: number;
  audit: OddsAudit;
}

/**
 * The headline P(launch) score for one protocol under a given fitted odds
 * model (v8.2): the 12-month conditional hazard when the age term is used
 * with a positive slope, else the logistic propensity — exactly the
 * scoring path scoreProtocol applies, factored out so the held-out AUC
 * computation in gateOdds can score held-out rows with their fold's fit.
 * logisticFAtAge is defined below; as a function declaration it hoists.
 */
export function launchScoreFromFit(
  p: Protocol,
  groups: FeatureGroup[],
  ctx: FoldContext,
  fit: LogisticFit,
  asOf: string,
  hazardUsed: boolean,
): number {
  const propensity = predictLogistic(fit, designRow(p, groups, ctx));
  if (!hazardUsed) return propensity;
  const days = ageDays(asOf, p.listed_at);
  const age = days === null ? Math.max(1, ctx.ageFloorDays) : Math.max(1, days);
  const foldModel = { groups, ctx, fit } as OddsModel;
  const fT = logisticFAtAge(p, foldModel, asOf, age);
  const fT365 = logisticFAtAge(p, foldModel, asOf, age + 365);
  const hazard = conditionalHazard(fT, fT365, 1);
  if (!Number.isFinite(hazard)) return 0.01;
  return clamp(hazard, 0.01, 0.95);
}

export function gateOdds(rows: Protocol[], asOf: string, opts: GateOptions = {}): OddsModel {
  const n = rows.length;
  const y = rows.map((p) => (recordsToken(p) ? 1 : 0));
  const baseRate = n === 0 ? 0.5 : y.reduce((a, b) => a + b, 0) / n;
  // The cure plateau is a snapshot-level estimate from the mature
  // cohort, not a fitted term: it does not go through term gating.
  const plateau = curePlateauEstimate(rows, asOf);
  const emptyAudit = (reason: string): OddsAudit => ({
    nTrain: n,
    baseRate,
    test1LogLoss: Number.NaN,
    test1Brier: Number.NaN,
    test2LogLoss: Number.NaN,
    test2Brier: Number.NaN,
    baselineTest1LogLoss: Number.NaN,
    baselineTest1Brier: Number.NaN,
    baselineTest2LogLoss: Number.NaN,
    baselineTest2Brier: Number.NaN,
    ece: Number.NaN,
    hazardUsed: false,
    ageSlope: null,
    intercept: Math.log(clamp(baseRate, 0.01, 0.99) / (1 - clamp(baseRate, 0.01, 0.99))),
    ageBetas: null,
    ebPriorM: EB_PRIOR_M,
    curePlateau: plateau.plateau,
    curePlateauN: plateau.nOld,
    curePlateauTokenized: plateau.tokenizedOld,
    cureCalibration: null,
    coefficients: [],
    terms: FEATURE_GROUPS.map((g) => ({
      group: g,
      label: GROUP_LABELS[g],
      kept: false,
      test1: Number.NaN,
      test2: Number.NaN,
      test1Baseline: Number.NaN,
      test2Baseline: Number.NaN,
      reason,
    })),
    aucTest1: Number.NaN,
    aucTest2: Number.NaN,
    aucHazardTest1: Number.NaN,
    aucHazardTest2: Number.NaN,
    aucN1: 0,
    aucN2: 0,
  });
  const singleClass = y.every((v) => v === y[0]);
  if (n < 20 || singleClass) {
    const ctx = buildFoldContext(rows, asOf, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
    const fit = fitLogistic(rows.map(() => [] as number[]), y);
    return {
      groups: [],
      ctx,
      fit,
      hazardUsed: false,
      ageSlope: null,
      curePlateau: plateau.plateau,
      curePlateauN: plateau.nOld,
      curePlateauTokenized: plateau.tokenizedOld,
      audit: emptyAudit('rejected: fewer than 20 protocols or a single class to fit on'),
    };
  }
  const baseline = oddsCv(rows, asOf, [], opts);
  const cvCache = new Map<string, { test1LogLoss: number; test1Brier: number; test2LogLoss: number; test2Brier: number }>();
  const cv = (groups: FeatureGroup[]) => {
    const key = [...groups].sort().join(',');
    const hit = cvCache.get(key);
    if (hit !== undefined) return hit;
    const scores = oddsCv(rows, asOf, groups, opts);
    cvCache.set(key, scores);
    return scores;
  };
  let current: FeatureGroup[] = [];
  let currentScores = baseline;
  const improves = (scores: { test1LogLoss: number; test1Brier: number; test2LogLoss: number; test2Brier: number }) =>
    Number.isFinite(scores.test1LogLoss) &&
    Number.isFinite(scores.test1Brier) &&
    Number.isFinite(scores.test2LogLoss) &&
    Number.isFinite(scores.test2Brier) &&
    scores.test1LogLoss < currentScores.test1LogLoss &&
    scores.test1Brier < currentScores.test1Brier &&
    scores.test2LogLoss < currentScores.test2LogLoss &&
    scores.test2Brier < currentScores.test2Brier;
  for (;;) {
    let best: { group: FeatureGroup; scores: typeof baseline } | null = null;
    for (const candidate of FEATURE_GROUPS) {
      if (current.includes(candidate)) continue;
      const scores = cv([...current, candidate]);
      if (!improves(scores)) continue;
      const gain =
        (currentScores.test1LogLoss - scores.test1LogLoss) +
        (currentScores.test1Brier - scores.test1Brier) +
        (currentScores.test2LogLoss - scores.test2LogLoss) +
        (currentScores.test2Brier - scores.test2Brier);
      if (
        best === null ||
        gain >
          (currentScores.test1LogLoss - best.scores.test1LogLoss) +
            (currentScores.test1Brier - best.scores.test1Brier) +
            (currentScores.test2LogLoss - best.scores.test2LogLoss) +
            (currentScores.test2Brier - best.scores.test2Brier)
      ) {
        best = { group: candidate, scores };
      }
    }
    if (best === null) break;
    current = [...current, best.group];
    currentScores = best.scores;
  }
  const termAudits: TermAudit[] = [];
  for (const group of FEATURE_GROUPS) {
    if (current.includes(group)) {
      const withGroup = cv(current);
      const withoutGroup = cv(current.filter((g) => g !== group));
      termAudits.push({
        group,
        label: GROUP_LABELS[group],
        kept: true,
        test1: withGroup.test1LogLoss,
        test2: withGroup.test2LogLoss,
        test1Baseline: withoutGroup.test1LogLoss,
        test2Baseline: withoutGroup.test2LogLoss,
        reason: 'kept: improves log-loss and Brier score on both out-of-sample gates',
      });
    } else {
      const trial = cv([...current, group]);
      termAudits.push({
        group,
        label: GROUP_LABELS[group],
        kept: false,
        test1: trial.test1LogLoss,
        test2: trial.test2LogLoss,
        test1Baseline: currentScores.test1LogLoss,
        test2Baseline: currentScores.test2LogLoss,
        reason: 'rejected by the out-of-sample gates: adding it did not improve log-loss and Brier on both gates',
      });
    }
  }
  const ctx = buildFoldContext(rows, asOf, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
  const fit = fitLogistic(rows.map((p) => designRow(p, current, ctx)), y);
  // Cure calibration on the temporal holdout, with the gated term set.
  const calibration = cureCalibration(rows, asOf, current, opts);
  // The age slope, for the hazard decision: the standardized beta on the
  // ln(age) column (the first column of the age group), rescaled to raw
  // log-age units so its sign is what matters, not its scale. Decided
  // here, before the out-of-fold loops, because the held-out P(launch)
  // scores below need the same decision the deployed model uses.
  let ageSlope: number | null = null;
  let ageBetas: { lnAge: number; lnAgeSq: number; missingAge: number } | null = null;
  if (current.includes('age')) {
    // Offset of the ln(age) column: first column of the age group in
    // FEATURE_GROUPS order, matching the fitted beta layout.
    let offset = 0;
    for (const g of FEATURE_GROUPS) {
      if (g === 'age') break;
      if (current.includes(g)) offset += groupColumns(rows[0], g, ctx).length;
    }
    const ageStd = fit.std[offset] || 1;
    ageSlope = fit.beta[offset] / ageStd;
    // The three standardized betas of the age group separately (v8):
    // ln(age), ln(age)² (recentered), and the missing-age flag — not a
    // summed group coefficient, so P(launch) can be hand-checked.
    ageBetas = { lnAge: fit.beta[offset], lnAgeSq: fit.beta[offset + 1], missingAge: fit.beta[offset + 2] };
  }
  const hazardUsed = ageSlope !== null && ageSlope > 0;
  // Out-of-fold predictions for the calibration check (ECE, 10 bins) and
  // the v8.2 held-out ROC-AUCs: for every held-out row, the fold's
  // propensity P(has_token) and the fold's headline P(launch) score (the
  // 12-month hazard when used, else the propensity) — the same scoring
  // path scoreProtocol applies, with the fold's fit in place of the
  // full fit. Test 1 is the stratified 5-fold; Test 2 is the temporal
  // cohort holdout in both directions (dated rows only — the temporal
  // splits drop undated rows).
  const buckets = oddsFoldBuckets(rows, y);
  const oofP = new Array<number>(n).fill(Number.NaN);
  const oofHazard = new Array<number>(n).fill(Number.NaN);
  buckets.forEach((test, f) => {
    const trainIdx = buckets.flatMap((b, i) => (i === f ? [] : b));
    if (test.length === 0 || trainIdx.length === 0) return;
    const trainCtx = buildFoldContext(trainIdx.map((i) => rows[i]), asOf, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
    const foldFit = fitLogistic(trainIdx.map((i) => designRow(rows[i], current, trainCtx)), trainIdx.map((i) => y[i]));
    for (const i of test) {
      oofP[i] = predictLogistic(foldFit, designRow(rows[i], current, trainCtx));
      oofHazard[i] = launchScoreFromFit(rows[i], current, trainCtx, foldFit, asOf, hazardUsed);
    }
  });
  const dateOf = (p: Protocol) => {
    const d = ageDays(asOf, p.listed_at);
    return d === null ? null : Date.parse(asOf) - d * DAY_MS;
  };
  const oofP2: number[] = [];
  const oofHazard2: number[] = [];
  const oofY2: number[] = [];
  for (const split of temporalSplits(rows, dateOf, opts.temporalCut ?? 0.65)) {
    if (split.train.length === 0 || split.test.length === 0) continue;
    const trainCtx = buildFoldContext(split.train.map((i) => rows[i]), asOf, (p) => (recordsToken(p) ? 1 : 0), (p) => p.chains);
    const foldFit = fitLogistic(split.train.map((i) => designRow(rows[i], current, trainCtx)), split.train.map((i) => y[i]));
    for (const i of split.test) {
      oofP2.push(predictLogistic(foldFit, designRow(rows[i], current, trainCtx)));
      oofHazard2.push(launchScoreFromFit(rows[i], current, trainCtx, foldFit, asOf, hazardUsed));
      oofY2.push(y[i]);
    }
  }
  const oofY1: number[] = [];
  const oofP1: number[] = [];
  const oofHazard1: number[] = [];
  oofP.forEach((p, i) => {
    if (!Number.isFinite(p)) return;
    oofY1.push(y[i]);
    oofP1.push(p);
    oofHazard1.push(oofHazard[i]);
  });
  const aucTest1 = rocAuc(oofY1, oofP1);
  const aucTest2 = rocAuc(oofY2, oofP2);
  const aucHazardTest1 = rocAuc(oofY1, oofHazard1);
  const aucHazardTest2 = rocAuc(oofY2, oofHazard2);
  let ece = 0;
  let eceN = 0;
  for (let bin = 0; bin < 10; bin++) {
    const lo = bin / 10;
    const hi = (bin + 1) / 10;
    const members = oofP.map((p, i) => ({ p, y: y[i] })).filter((m) => Number.isFinite(m.p) && m.p >= lo && (bin === 9 ? m.p <= hi : m.p < hi));
    if (members.length === 0) continue;
    const meanP = members.reduce((s, m) => s + m.p, 0) / members.length;
    const meanY = members.reduce((s, m) => s + m.y, 0) / members.length;
    ece += (members.length / n) * Math.abs(meanP - meanY);
    eceN += members.length;
  }
  if (eceN === 0) ece = Number.NaN;
  const coefficients = FEATURE_GROUPS.filter((g) => current.includes(g)).map((group) => {
    let offset = 0;
    for (const g of FEATURE_GROUPS) {
      if (g === group) break;
      if (current.includes(g)) offset += groupColumns(rows[0], g, ctx).length;
    }
    const cols = groupColumns(rows[0], group, ctx).length;
    const coef = fit.beta.slice(offset, offset + cols).reduce((a, b) => a + b, 0);
    return { group, coefficient: coef };
  });
  return {
    groups: current,
    ctx,
    fit,
    hazardUsed,
    ageSlope,
    curePlateau: plateau.plateau,
    curePlateauN: plateau.nOld,
    curePlateauTokenized: plateau.tokenizedOld,
    audit: {
      nTrain: n,
      baseRate,
      test1LogLoss: currentScores.test1LogLoss,
      test1Brier: currentScores.test1Brier,
      test2LogLoss: currentScores.test2LogLoss,
      test2Brier: currentScores.test2Brier,
      baselineTest1LogLoss: baseline.test1LogLoss,
      baselineTest1Brier: baseline.test1Brier,
      baselineTest2LogLoss: baseline.test2LogLoss,
      baselineTest2Brier: baseline.test2Brier,
      ece,
      hazardUsed,
      ageSlope,
      intercept: fit.intercept,
      ageBetas,
      ebPriorM: EB_PRIOR_M,
      curePlateau: plateau.plateau,
      curePlateauN: plateau.nOld,
      curePlateauTokenized: plateau.tokenizedOld,
      cureCalibration: calibration,
      coefficients,
      terms: termAudits,
      aucTest1,
      aucTest2,
      aucHazardTest1,
      aucHazardTest2,
      aucN1: oofY1.length,
      aucN2: oofY2.length,
    },
  };
}

// ---------------------------------------------------------------------------
// Per-protocol scoring from the two fitted models.
// ---------------------------------------------------------------------------

export interface ScoredProtocol {
  p: Protocol;
  pLaunch: number; // headline: UNCURED 12-month conditional hazard (c = 1)
  pLaunchCured: number; // sensitivity only: the same hazard with the cure plateau applied (c < 1); never the headline
  vHat: number; // peer-implied circulating market cap, USD
  vLo: number;
  vHi: number;
  ev: number;
  valuationTerms: TermContribution[];
  oddsTerms: TermContribution[];
  /** True when the 0.01 floor replaced a lower raw fitted value (the
   * quadratic age term makes the raw 12-month hazard non-positive for
   * the youngest rows), so the why-text can say so instead of crediting
   * the hazard (QC round 2, finding F12). */
  hazardFloored: boolean;
}

/** Term-by-term contributions, in log points (valuation) or log-odds (odds).
 * Groups are walked in FEATURE_GROUPS order, matching the layout of the
 * fitted beta vector (designRow lays columns out in that order). */
export function termContributions(
  p: Protocol,
  groups: FeatureGroup[],
  ctx: FoldContext,
  fit: { intercept: number; beta: number[]; mean: number[]; std: number[] },
): TermContribution[] {
  const out: TermContribution[] = [];
  let offset = 0;
  for (const group of FEATURE_GROUPS) {
    if (!groups.includes(group)) continue;
    const cols = groupColumns(p, group, ctx);
    let contribution = 0;
    cols.forEach((v, k) => {
      contribution += fit.beta[offset + k] * ((v - fit.mean[offset + k]) / fit.std[offset + k]);
    });
    out.push({ group, label: GROUP_LABELS[group], contribution, kept: true });
    offset += cols.length;
  }
  return out;
}

/**
 * Score one pre-token protocol. V_hat comes from the valuation ridge
 * (conditional median peer mcap); P(launch) is the UNCURED 12-month
 * conditional hazard when the age term survived with a positive slope,
 * else the calibrated peer-set propensity. The cure plateau is applied
 * only to the sensitivity column pLaunchCured: the cure fails the
 * entry's own temporal-cohort gate (it doubles holdout MAE, 0.167 vs
 * 0.077, and sits below the observed rate in every age bucket), so it
 * is OFF in the headline — every modelling component must pass the
 * holdout to stay. The denominator is floored away from zero and the
 * result is checked for finiteness: when the logistic curve saturates
 * (fT = fT365 = 1.0) the ratio is 0/0, and conditionalHazard returns 0
 * instead of NaN (the caller clamps to the 0.01 floor).
 */
/**
 * F(t | X): the fitted logistic curve for one protocol evaluated at a
 * given age in days, every other feature held at the protocol's values.
 * The quadratic recenters on the same fold context because the stand-in
 * protocol's listed date implies exactly the requested age. Exported so
 * the hazard-monotonicity check can reuse the exact scoring path.
 */
export function logisticFAtAge(p: Protocol, odds: OddsModel, asOf: string, ageDaysValue: number): number {
  // A malformed or non-positive age must never reach the Date
  // constructor (new Date(NaN) throws a RangeError on toISOString).
  const safeAge = Number.isFinite(ageDaysValue) && ageDaysValue > 0 ? ageDaysValue : 1;
  const asOfMs = Date.parse(`${asOf}T00:00:00Z`);
  const listedMs = asOfMs - safeAge * DAY_MS;
  const standin: Protocol = { ...p, listed_at: new Date(listedMs).toISOString().slice(0, 10) };
  const row = designRow(standin, odds.groups, odds.ctx);
  if (p.listed_at === null && odds.groups.includes('age')) {
    // The stand-in carries a real date, so designRow cleared the
    // missing-age flag; a protocol with no recorded listing date keeps
    // the flag, exactly as its training rows were encoded (QC round 2,
    // finding F3: without this, the hazard for undated rows silently
    // dropped the fitted missing-age coefficient).
    let offset = 0;
    for (const g of FEATURE_GROUPS) {
      if (g === 'age') break;
      if (odds.groups.includes(g)) offset += groupColumns(standin, g, odds.ctx).length;
    }
    row[offset + 2] = 1;
  }
  return predictLogistic(odds.fit, row);
}

export function scoreProtocol(
  p: Protocol,
  valuation: ValuationModel,
  odds: OddsModel,
  asOf: string,
): ScoredProtocol {
  const yHat = predictRidge(valuation.fit, designRow(p, valuation.groups, valuation.ctx));
  // Median estimator: V_hat = tvl * exp(y_hat). The Duan smearing factor
  // is reported in the audit as a diagnostic only (see gateValuation).
  // A zero/non-finite TVL can never produce a zero or NaN valuation.
  const tvl = Number.isFinite(p.tvl_usd) && p.tvl_usd > 0 ? p.tvl_usd : 1;
  const vHat = Math.max(1, tvl * Math.exp(yHat));
  const vLo = Math.max(1, tvl * Math.exp(yHat + valuation.pi80Lo));
  const vHi = Math.max(1, tvl * Math.exp(yHat + valuation.pi80Hi));
  let pLaunch: number;
  let pLaunchCured: number;
  if (odds.hazardUsed) {
    const days = ageDays(asOf, p.listed_at);
    // A null listing date is a legacy protocol: use the fold's earliest
    // recorded listing date (the legacy-age floor), never the median age.
    const ageForHazard = days === null ? Math.max(1, odds.ctx.ageFloorDays) : Math.max(1, days);
    // F(t | X) and F(t+365 | X): the same logistic curve, evaluated at two
    // ages with every other feature held at this protocol's values.
    const fT = logisticFAtAge(p, odds, asOf, ageForHazard);
    const fT365 = logisticFAtAge(p, odds, asOf, ageForHazard + 365);
    // Headline: the UNCURED hazard (plateau c = 1). The cured hazard is
    // a sensitivity only — the cure scales an already-fitted curve
    // rather than refitting it, so it double-counts the never-launchers
    // and fails the temporal-cohort gate (see cureCalibration).
    pLaunch = conditionalHazard(fT, fT365, 1);
    pLaunchCured = conditionalHazard(fT, fT365, odds.curePlateau);
  } else {
    pLaunch = predictLogistic(odds.fit, designRow(p, odds.groups, odds.ctx));
    // No hazard path, so no cure applies: the sensitivity equals the headline.
    pLaunchCured = pLaunch;
  }
  // clamp() preserves NaN, so check finiteness explicitly first: a
  // non-finite hazard falls to the 0.01 floor, never to a NaN row.
  if (!Number.isFinite(pLaunch)) pLaunch = 0.01;
  const hazardFloored = pLaunch < 0.01;
  pLaunch = clamp(pLaunch, 0.01, 0.95);
  if (!Number.isFinite(pLaunchCured)) pLaunchCured = 0.01;
  pLaunchCured = clamp(pLaunchCured, 0.01, 0.95);
  const valuationTerms = termContributions(p, valuation.groups, valuation.ctx, valuation.fit);
  const oddsTerms = termContributions(p, odds.groups, odds.ctx, odds.fit);
  return { p, pLaunch, pLaunchCured, vHat, vLo, vHi, ev: pLaunch * vHat, valuationTerms, oddsTerms, hazardFloored };
}

// ---------------------------------------------------------------------------
// Farm plans v4 — costed playbooks, not slogans. Every plan is built from
// the row's own fitted numbers: the cheapest chain in its `chains` field
// sets the gas budget, the fitted P(launch) and implied market cap set the
// yield proxy and the break-even capital, and the category sets the moves.
// A protocol whose break-even capital is past $25,000 is marked
// "Low Capital Efficiency / Skip for Small Size" instead of being sold as
// a farm. No APR, points rate or allocation is invented: the yield proxy
// is shown as the transparent 5%-10% user-allocation range the design
// spec fixes, and every cost is a gas or time budget, not a promise.
// ---------------------------------------------------------------------------

const usd = (n: number): string =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;

const pct1 = (x: number): string => `${(x * 100).toFixed(1)}%`;

/** Gas tier of one chain, in USD per ordinary transaction (design-spec tiers). */
export function gasPerTx(chain: string): number {
  if (chain === 'Ethereum') return 12; // L1: ~$5-$25 per tx
  if (chain === 'Bitcoin') return 2;
  if (chain === 'Solana') return 0.02;
  return 0.25; // L2s and alt-L1s: ~$0.05-$0.50 per tx
}

export function gasLabel(chain: string): string {
  if (chain === 'Ethereum') return 'about $12 per transaction at ordinary mainnet rates';
  if (chain === 'Bitcoin') return 'about $2 per transaction in fees';
  if (chain === 'Solana') return 'about $0.02 per transaction in fees';
  return 'about $0.25 per transaction at ordinary layer-2 rates';
}

/** The cheapest chain the protocol runs on (ties: first listed wins). */
export function homeChain(p: Protocol): string {
  if (p.chains.length === 0) return 'Ethereum';
  let best = p.chains[0];
  for (const chain of p.chains) if (gasPerTx(chain) < gasPerTx(best)) best = chain;
  return best;
}

export interface FarmNumbers {
  pLaunch: number;
  vHat: number;
  vLo: number;
  vHi: number;
  ev: number;
  chain: string;
  gasTx: number;
  annualGas: number;
  yieldLoBps: number; // P x (5% of V_hat) / tvl
  yieldHiBps: number; // P x (10% of V_hat) / tvl
  breakEven: number; // capital at which a year of expected yield covers a year of gas
  lowEfficiency: boolean;
  capitalBand: string;
  setupMin: number; // one-off setup minutes, from the row's category archetype playbook
  maintMin: number; // weekly maintenance minutes, from the same playbook
  annualHours: number; // setupMin / 60 + 52 x maintMin / 60
  netPerHr10k: number; // (10,000 x mid yield - annual gas) / annual hours
  netPerHr25k: number; // (25,000 x mid yield - annual gas) / annual hours
}

/** Sensitivity knobs for the farm economics (defaults reproduce the headline numbers). */
export interface FarmOptions {
  /** Multiply every gas tier by this (robustness: gas tiers x0.5 / x2). */
  gasMultiplier?: number;
  /** User-allocation share whose yield the break-even uses (headline: the 7.5% midpoint of the 5-10% range). */
  allocationMid?: number;
}

export function farmNumbers(p: Protocol, s: ScoredProtocol, opts: FarmOptions = {}): FarmNumbers {
  const chain = homeChain(p);
  const gasTx = gasPerTx(chain) * (opts.gasMultiplier ?? 1);
  const annualGas = 27 * gasTx; // 3 setup tx + 2 tx a month for a year
  const poolLo = 0.05 * s.vHat;
  const poolHi = 0.1 * s.vHat;
  const yieldLoBps = (s.pLaunch * poolLo) / Math.max(1, p.tvl_usd) * 10_000;
  const yieldHiBps = (s.pLaunch * poolHi) / Math.max(1, p.tvl_usd) * 10_000;
  const allocationMid = opts.allocationMid ?? 0.075;
  const yieldMid = (s.pLaunch * allocationMid * s.vHat) / Math.max(1, p.tvl_usd); // expected $ per $1 of capital per year
  const breakEven = yieldMid > 0 ? annualGas / yieldMid : Number.POSITIVE_INFINITY;
  const lowEfficiency = !Number.isFinite(breakEven) || breakEven > 25_000;
  const capitalBand =
    breakEven <= 1_000 ? '$500-$1,000' : breakEven <= 5_000 ? '$1,000-$5,000' : breakEven <= 25_000 ? '$5,000-$25,000' : 'over $25,000 (whale-scale only)';
  // Operator time comes from the same category playbook farmPlan uses,
  // so the dashboard, the README worked examples and these numbers agree.
  const book = PLAYBOOKS[archetypeFor(p.category)];
  const setupMin = book.setupMin;
  const maintMin = book.maintMin;
  const annualHours = setupMin / 60 + (52 * maintMin) / 60;
  const netPerHr = (capital: number): number => (capital * yieldMid - annualGas) / annualHours;
  return {
    pLaunch: s.pLaunch,
    vHat: s.vHat,
    vLo: s.vLo,
    vHi: s.vHi,
    ev: s.ev,
    chain,
    gasTx,
    annualGas,
    yieldLoBps,
    yieldHiBps,
    breakEven,
    lowEfficiency,
    capitalBand,
    setupMin,
    maintMin,
    annualHours,
    netPerHr10k: netPerHr(10_000),
    netPerHr25k: netPerHr(25_000),
  };
}

interface FarmCtx {
  name: string;
  chain: string;
  gas: string;
  gasTx: string;
  annualGas: string;
  capital: string;
  tvl: string;
  p: string;
  vhat: string;
  vlo: string;
  vhi: string;
  ev: string;
  yieldRange: string;
  breakEven: string;
  axis: string;
  setupMin: string;
  maintMin: string;
  verdict: string;
  scaleChain: string;
  scaleTvl: string;
}

const fill = (template: string, c: FarmCtx): string =>
  template
    .replaceAll('{name}', c.name)
    .replaceAll('{chain}', c.chain)
    .replaceAll('{gas}', c.gas)
    .replaceAll('{gasTx}', c.gasTx)
    .replaceAll('{annualGas}', c.annualGas)
    .replaceAll('{capital}', c.capital)
    .replaceAll('{tvl}', c.tvl)
    .replaceAll('{p}', c.p)
    .replaceAll('{vhat}', c.vhat)
    .replaceAll('{vlo}', c.vlo)
    .replaceAll('{vhi}', c.vhi)
    .replaceAll('{ev}', c.ev)
    .replaceAll('{yieldRange}', c.yieldRange)
    .replaceAll('{breakEven}', c.breakEven)
    .replaceAll('{axis}', c.axis)
    .replaceAll('{setupMin}', c.setupMin)
    .replaceAll('{maintMin}', c.maintMin)
    .replaceAll('{verdict}', c.verdict)
    .replaceAll('{scaleChain}', c.scaleChain)
    .replaceAll('{scaleTvl}', c.scaleTvl);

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
  setupMin: number;
  maintMin: number; // minutes per week
  core: string[];
  traps: string;
  cadence: string;
}

const STRIP =
  'Start from the numbers: {name} scores P(launch) {p}, peer-implied market cap near {vhat} (80% interval {vlo}-{vhi}), Peer-Median Implied EV {ev}. ' +
  'Farm it on {chain} ({gas}); a year of activity (27 tx: 3 setup + 2/month) costs about {annualGas} in gas. Break-even is about {breakEven}: size at or above it, inside the {capital} band. ' +
  'Setup takes about {setupMin} minutes, then {maintMin} minutes a week. Verdict: {verdict}.';

/** Scale step: branches on chain count and TVL maturity, not boilerplate. */
const SCALE_STEP =
  'Scale check — {name} {scaleChain}. TVL maturity: {scaleTvl}. Both facts change the sizing, not the moves: the steps above stay the same, the capital band ({capital}) is what moves.';

const ANTI_SYBIL =
  'Keep one wallet, aged at least 90 days, funded with a non-round amount straight from an exchange or your main wallet — never from another farm wallet — ' +
  'and keep {name} activity spread over 30-60+ days on {chain}. A visible transfer graph between farm wallets is the cheapest sybil filter to fail, and it fails silently.';

const EXIT_TAIL =
  ' Unwind in staggered 30/40/30 tranches over 14-21 days rather than all at once, and keep a small residual position through any launch: holders of record at launch are often a second snapshot\'s favourite set.';

const PLAYBOOKS: Record<Archetype, Playbook> = {
  perp: {
    axis: 'cumulative trading volume and open-interest days',
    setupMin: 30,
    maintMin: 20,
    core: [
      'Open with post-only maker orders within 5-15 bps of mid on {name}\'s deepest market: maker flow is what a perp venue can tell apart from wash volume, and cap fee burn at 1.5-2.5% of margin a month so the farm stays cheaper than the airdrop it is buying.',
      'Run two or three small directional trades a week (leverage at or under 3x, sized inside the {capital} band) and close each within the week: volume plus open-interest days is the scoring axis, and short holds keep liquidation risk off the table.',
      'Leave a resting margin balance on {name} between trades and add one new market a month: venues snapshot idle margin and market breadth separately from volume, so a wallet active across three pairs reads broader than the same volume on one.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: chasing a volume leaderboard with leverage above 5x, where one liquidation erases a season of score, and farming a pair whose spread exceeds 20 bps, where every round trip donates more to market makers than the expected airdrop returns.',
    cadence:
      'Cadence and exit: two or three genuine trading sessions a week, every week — venues score consistency across months, not one big week. Exit trigger: if {name}\'s TVL triples without fee growth to match, the implied yield compresses below ~8% a year and the farm stops paying for its risk.',
  },
  clmm: {
    axis: 'fee-generating volume and in-range liquidity-days',
    setupMin: 25,
    maintMin: 15,
    core: [
      'Provide liquidity on {name} in a ±15% concentrated range around its deepest pair on {chain}: a range that wide earns fees through ordinary volatility, and {gas} makes the weekly re-centre cheap enough to actually do.',
      'Re-centre whenever price leaves the middle third of the range, and never let fees and re-positioning cost more than 2% of position value a month: out-of-range liquidity earns nothing, and churned re-centring is the classic way concentrated-liquidity farming quietly goes negative.',
      'Swap $50-$250 through {name} two or three times a week, in varying sizes and across pairs, on top of the LP position: wallets that both trade and provide liquidity score on two axes, and varied size reads as order flow rather than a script.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: ranges tighter than ±5%, which spend the position\'s life out of range while burning gas on re-centres, and incentive pairs paid in the venue\'s own IOUs — if the reward is not the future token, the farm is just expensive liquidity provision.',
    cadence:
      'Cadence and exit: check the range weekly, re-centre when needed, and swap two or three times a week. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year and the position becomes cheap liquidity for someone else\'s exit.',
  },
  lending: {
    axis: 'supply-days and completed borrow-and-repay cycles',
    setupMin: 25,
    maintMin: 10,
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
    setupMin: 30,
    maintMin: 10,
    core: [
      'Open a vault on {name} with collateral at just above break-even (about {breakEven}) and draw debt at 50-60% of the maximum loan-to-value, keeping the health factor at or above 1.70 at all times: CDP snapshots count surviving vaults, and a liquidated vault\'s age dies with it.',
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
    setupMin: 20,
    maintMin: 5,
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
    setupMin: 20,
    maintMin: 5,
    core: [
      'Be honest about the odds first: at P(launch) {p}, {name} is a low-probability farm — deposit only just above break-even (about {breakEven}) into one flagship vault on {chain} and treat anything that comes back as a bonus, never as a plan.',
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
    setupMin: 45,
    maintMin: 5,
    core: [
      'Complete {name}\'s onboarding and KYC first — about 30 minutes, one-off — then subscribe just above break-even (about {breakEven}) to its flagship product on {chain}: verified, subscribed accounts are the scarce set in RWA, and no position exists until the paperwork clears.',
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
    setupMin: 20,
    maintMin: 10,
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
    setupMin: 30,
    maintMin: 5,
    core: [
      'Complete full KYC on {name} and make one modest spot trade of $100-$300: for a custodial venue the verified, active account itself is the only position there is to farm, and it costs about 0.1% in trading fees rather than gas.',
      'Keep only just above break-even (about {breakEven}) on the venue and trade small amounts monthly: account age plus steady activity is the axis, and a custodial balance is counterparty risk — never let the farm outgrow what you can afford to lose to the venue itself.',
      'Turn on every loyalty, points or rewards surface {name} offers and use it at least monthly: if a token ever attaches to this venue, it attaches to those programs first, and enrolment dates are part of the record a launch would read.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: leaving a growing balance on the venue to look loyal — custodial risk is not score — and wash-trading to inflate volume, which venues detect cheaply and which disqualifies the very account it was meant to help.',
    cadence:
      'Cadence and exit: one small trade a month, every month, and nothing heroic. Exit trigger: if the venue restricts withdrawals, changes its terms adversely, or lets its proof-of-reserves lapse, leave first and farm later — custodial exits do not wait for a better week.',
  },
  passthrough: {
    axis: 'unbroken holding duration in a single wallet',
    setupMin: 15,
    maintMin: 5,
    core: [
      'Size this one honestly: {name} wraps or restakes an asset that already has its own token, so a launch of its own is a tail case — hold only just above break-even (about {breakEven}) through it on {chain} and expect nothing back.',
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
    setupMin: 20,
    maintMin: 10,
    core: [
      'Use {name}\'s main product on {chain} the way an ordinary user would — one genuine position or trade at just above break-even (about {breakEven}), held rather than flipped: {axis} is what a snapshot would read, and {gas} keeps each interaction cheap.',
      'Return every 2-3 weeks for one further genuine interaction — a second deposit, a rebalance, a claim — so the wallet\'s history spans the season in distinct active weeks instead of a single busy day that reads as exactly what it is.',
      'Read {name}\'s docs and fee schedule before scaling anything: in an unclassified category the fee trap is invisible until it has been paid, so cap total fees at 2% of position value per month and stop if the product cannot beat that.',
    ],
    traps:
      'Avoid the two negative-EV traps on {name}: manufacturing history on a burst schedule, where one busy day reads as one busy day, and letting small fees compound unnoticed — audit the wallet monthly and stop any farm whose fee burn exceeds 2% of position value.',
    cadence:
      'Cadence and exit: one genuine interaction every 2-3 weeks, on a rhythm you can sustain for a season. Exit trigger: if {name}\'s TVL triples without fee growth to match, implied yield compresses below ~8% a year and the same hours earn more on a fresher protocol.',
  },
};

/** The full farm plan for one protocol: 7 steps, each 20-600 characters. */
export function farmPlan(p: Protocol, s: ScoredProtocol): string[] {
  const nums = farmNumbers(p, s);
  const arch = archetypeFor(p.category);
  const book = PLAYBOOKS[arch];
  const verdict = nums.lowEfficiency
    ? `Low Capital Efficiency / Skip for Small Size — break-even about ${usd(nums.breakEven)}; a small farm expects less than its gas costs`
    : `clears gas below $25k — break-even capital is about ${usd(nums.breakEven)}`;
  // Scale branches: chain count and TVL maturity change the sizing, so
  // the scale step says something different for a 1-chain early pool
  // than for a 40-chain mega-TVL one.
  const scaleChain =
    p.chains.length === 0
      ? `runs on no recorded chain, so treat it as a single-chain farm on ${nums.chain} until its docs name a cheaper route`
      : p.chains.length === 1
        ? `is a single-chain farm on ${nums.chain}, so every interaction pays ${gasLabel(nums.chain)} and there is no cheaper route to rotate to`
        : p.chains.length <= 4
          ? `runs on ${p.chains.length} chains — farm on the cheapest, ${nums.chain} (${gasLabel(nums.chain)}), and keep the position there rather than splitting it across chains`
          : `runs on ${p.chains.length} chains — farm on the cheapest, ${nums.chain} (${gasLabel(nums.chain)}), and add a second chain only if that chain's own program rewards it`;
  const scaleTvl =
    p.tvl_usd >= 1_000_000_000
      ? `at ${usd(p.tvl_usd)} of TVL this is a mature, heavily diluted pool: size for the ${Math.round(nums.yieldLoBps)}-${Math.round(nums.yieldHiBps)} bps-a-year yield range, not for the headline TVL`
      : p.tvl_usd >= 100_000_000
        ? `at ${usd(p.tvl_usd)} of TVL this is a scaling pool: early enough that the yield range still clears gas, late enough to check fee growth monthly`
        : `at ${usd(p.tvl_usd)} of TVL this is an early, small pool: the yield range is attractive, but one whale exit can halve the TVL, so keep the position small — near break-even (about ${usd(nums.breakEven)}), and never below it`;
  const ctx: FarmCtx = {
    name: p.name,
    chain: nums.chain,
    gas: gasLabel(nums.chain),
    gasTx: usd(nums.gasTx),
    annualGas: usd(nums.annualGas),
    capital: nums.capitalBand,
    tvl: usd(p.tvl_usd),
    p: pct1(nums.pLaunch),
    vhat: usd(nums.vHat),
    vlo: usd(nums.vLo),
    vhi: usd(nums.vHi),
    ev: usd(nums.ev),
    yieldRange: `${Math.round(nums.yieldLoBps)}-${Math.round(nums.yieldHiBps)} bps a year`,
    breakEven: usd(nums.breakEven),
    axis: book.axis,
    setupMin: String(book.setupMin),
    maintMin: String(book.maintMin),
    verdict,
    scaleChain,
    scaleTvl,
  };
  return [
    fill(STRIP, ctx),
    ...book.core.map((t) => fill(t, ctx)),
    fill(SCALE_STEP, ctx),
    fill(ANTI_SYBIL, ctx),
    fill(book.traps, ctx),
    fill(book.cadence + EXIT_TAIL, ctx),
  ];
}

// ---------------------------------------------------------------------------
// The board. Rows are sorted by UNROUNDED Peer-Median Implied EV
// descending, with ties broken by TVL descending and then slug ascending
// by byte compare (plain < on strings — no localeCompare, no Intl,
// anywhere in an output path, so the order is identical on every
// machine). The implied values are then rounded and clamped
// non-increasing, exactly as the gate requires: rounding must never let
// a lower rank outrank a higher one.
// ---------------------------------------------------------------------------

/** Plain-language reasons for a row's place, from the v4 decomposition. */
export function whyRanked(
  p: Protocol,
  s: ScoredProtocol,
  rank: number,
  preTokenCount: number,
  totalCount: number,
  valuationTrainN: number,
  hazardUsed: boolean,
  nums: FarmNumbers,
  asOf: string,
  ageFloorDate: string | null,
): string[] {
  const why: string[] = [];
  const valTerms = s.valuationTerms.map((t) => `${t.label} ${t.contribution >= 0 ? '+' : ''}${t.contribution.toFixed(2)}`).join(', ');
  const oddsTerms = s.oddsTerms.map((t) => `${t.label} ${t.contribution >= 0 ? '+' : ''}${t.contribution.toFixed(2)}`).join(', ');
  why.push(
    `If ${p.name} launches, the model prices the token at ${usd(s.vHat)} of peer-implied circulating market cap (80% interval ${usd(s.vLo)}-${usd(s.vHi)}): ` +
      `a ridge regression on ln(mcap/TVL) over ${valuationTrainN} tokenized peers with mcap > 0, fitted on this snapshot alone. ` +
      `Term contributions in log points: ${valTerms === '' ? 'intercept only' : valTerms}. This is a market-cap estimate, not an FDV — the snapshot carries no FDV.`,
  );
  const oddsMethod = hazardUsed
    ? 'the 12-month conditional launch hazard — the probability of launching within 365 days, given still tokenless, uncured (the cure shown as a sensitivity) — from the fitted logistic curve and the stated stationarity assumption (cross-sectional cohorts are assumed to follow the same age-tokenization curve). Note the cure/plateau scaling is OFF in the headline: it scales an already-fitted curve rather than refitting it, so it double-counts the never-launchers and fails the temporal-cohort gate (MAE 0.167 cured vs 0.077 uncured); the cured hazard is shown only as a sensitivity, and the temporal-cohort cure calibration in the audit panel is the reason'
    : 'the calibrated peer-set tokenization propensity itself, because the age term did not survive the out-of-sample gates with a positive slope';
  why.push(
    `A launch is not certain: P(launch) = ${pct1(s.pLaunch)} comes from an L2 logistic fit of has_token over all ${totalCount} protocols, using ${oddsMethod}. ` +
      `The cured sensitivity is ${pct1(s.pLaunchCured)}. ` +
      (s.hazardFloored
        ? `Note: at this protocol's age the raw fitted value falls below the model's 1.0% floor${hazardUsed ? ' — the quadratic age term makes the 12-month difference F(t+365) − F(t) non-positive for the youngest protocols —' : ''} so P(launch) is shown at the floor, not at the raw fit. `
        : '') +
      `Term contributions to the log-odds of F(t) — the fitted tokenized share at this protocol's current age, from which the 12-month hazard is taken; they explain F(t), not P(launch) directly — in log-odds points: ${oddsTerms === '' ? 'intercept only' : oddsTerms}. Peer-Median Implied EV is the product: ${pct1(s.pLaunch)} of ${usd(s.vHat)} is ${usd(s.ev)}. ` +
      `Homoscedastic Duan smearing is omitted from levels for outlier robustness and leaves all ranks unchanged.`,
  );
  if (p.change_7d === null) {
    why.push('DefiLlama reports no 7-day TVL change, so momentum is imputed at the training median rather than guessed.');
  } else {
    const dir = p.change_7d >= 0 ? 'grew' : 'shrank';
    why.push(
      `TVL ${dir} ${Math.abs(p.change_7d).toFixed(1)}% in the seven days to the snapshot; the signed-log momentum term winsorizes that move inside the training fold's 1st-99th percentiles, so a one-week spike is damped, never extrapolated.`,
    );
  }
  const days = ageDays(asOf, p.listed_at);
  if (days !== null) {
    why.push(
      `DefiLlama has tracked it since ${p.listed_at} — ${days} days with no token recorded. The fitted age term (when it survived the out-of-sample gates) prices that seasoning from the peer set; a missing date would have been imputed to the snapshot's earliest recorded listing date and flagged.`,
    );
  } else {
    why.push(
      `No listing date is recorded, so the model imputes age to the snapshot's earliest recorded listing date${ageFloorDate === null ? '' : ` (${ageFloorDate})`} — the pre-backfill floor for legacy protocols listed before listing dates were recorded — and flags the row as age-missing instead of inventing a history.`,
    );
  }
  if (p.chains.length > 0) {
    why.push(
      `It runs on ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'} (${p.chains.slice(0, 4).join(', ')}${p.chains.length > 4 ? ', ...' : ''}); ${s.valuationTerms.some((t) => t.group === 'chain') || s.oddsTerms.some((t) => t.group === 'chain') ? 'the fitted chain term uses ln(chain count) plus an Empirical-Bayes chain prior averaged over those chains.' : 'no chain term survived the out-of-sample gates for either target on this snapshot, so its chains carry no weight in its scores — the count is context, not an input.'}`,
    );
  } else {
    why.push('No chains are recorded, so the chain term takes the global prior and ln(1) = 0 for chain count.');
  }
  why.push(
    `For farmers: a 5-10% user allocation of the implied market cap is ${usd(0.05 * s.vHat)}-${usd(0.1 * s.vHat)}, spread over ${usd(p.tvl_usd)} of TVL at P(launch) ${pct1(s.pLaunch)} — ` +
      `roughly ${Math.round(nums.yieldLoBps)}-${Math.round(nums.yieldHiBps)} bps a year of implied yield, with break-even capital near ${usd(nums.breakEven)}. ` +
      `${nums.lowEfficiency ? 'That is Low Capital Efficiency: skip it at small size.' : 'That clears the gas budget at small size.'} That Peer-Median Implied EV places it #${rank} of ${preTokenCount} pre-token protocols on this board.`,
  );
  return why;
}

/** Nearest tokenized peers with mcap > 0: same category first, then any category. */
export function peerComparables(p: Protocol, tokenized: Protocol[]): RadarRow['peers'] {
  const withMcap = tokenized.filter((q) => q.mcap_usd !== null && q.mcap_usd > 0);
  const distance = (q: Protocol) => Math.abs(Math.log(Math.max(1, p.tvl_usd)) - Math.log(Math.max(1, q.tvl_usd)));
  const sameCat = withMcap.filter((q) => q.category !== null && q.category === p.category).sort((a, b) => distance(a) - distance(b));
  const others = withMcap.filter((q) => q.category !== p.category).sort((a, b) => distance(a) - distance(b));
  return [...sameCat, ...others].slice(0, 3).map((q) => ({
    slug: q.slug,
    name: q.name,
    mcap_usd: q.mcap_usd as number,
    mcap_tvl: (q.mcap_usd as number) / Math.max(1, q.tvl_usd),
  }));
}

export function buildBoard(snapshot: Snapshot, valuation: ValuationModel, odds: OddsModel): RadarRow[] {
  // The ranked field is the recordsNoToken set minus the two audited
  // set-asides: inherited-token children and structural rows (custody/
  // peg category, exchange product, derivative product name, or
  // listed-parent brand). Both set-asides exempt watchlist rows, so
  // every pre-token watchlist protocol stays ranked here.
  const inherited = inheritedTokenRows(snapshot);
  const inheritedSlugs = new Set(inherited.map((r) => r.slug));
  const structural = structuralBucketRows(snapshot, inheritedSlugs);
  const structuralSlugs = new Set(structural.map((r) => r.slug));
  // Watchlist transparency: which ranked watchlist rows would a set-aside
  // rule have caught, had the coverage exemption not applied? Recompute
  // both rules with the exemption switched off (an empty watchlist) and
  // badge the rows that trip either rule — the badge names the rule, so
  // the exemption is visible instead of silent.
  const noWatch = { ...snapshot, watchlist: [] };
  const wouldInherit = new Set(inheritedTokenRows(noWatch).map((r) => r.slug));
  const wouldStructural = new Set(structuralBucketRows(noWatch, new Set()).map((r) => r.slug));
  const field = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && !inheritedSlugs.has(p.slug) && !structuralSlugs.has(p.slug),
  );
  const tokenized = snapshot.protocols.filter(recordsToken);
  const watch = new Set(snapshot.watchlist);
  const scored = field.map((p) => ({ p, s: scoreProtocol(p, valuation, odds, snapshot.as_of) }));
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
    const nums = farmNumbers(p, s);
    const pool = Math.round(0.075 * s.vHat);
    const yieldBps = Math.round((s.pLaunch * pool) / Math.max(1, p.tvl_usd) * 10_000);
    // The rounded implied mcap never falls below the rounded implied
    // value: a near-zero TVL row whose raw EV rounds to 0 is floored at
    // 1, and its mcap is floored with it.
    const impliedMcap = Math.max(Math.round(s.vHat), value);
    const badgeParts: string[] = [];
    if (watch.has(p.slug)) {
      if (wouldInherit.has(p.slug)) badgeParts.push('inheritance');
      if (wouldStructural.has(p.slug)) badgeParts.push('structural');
    }
    const coverageBadge =
      badgeParts.length === 0 ? null : `kept for coverage; would be set aside by the ${badgeParts.join(' + ')} rule`;
    rows.push({
      slug: p.slug,
      name: p.name,
      rank,
      implied_value_usd: value,
      category: p.category ?? 'Unclassified',
      tvl_usd: p.tvl_usd,
      farm_steps: farmPlan(p, s),
      change_7d: p.change_7d,
      chains: p.chains,
      listed_at: p.listed_at,
      watchlist: watch.has(p.slug),
      // Bootstrap rank ranges are filled by buildRadar (which owns the
      // headline ranks the bootstrap compares against); a bare buildBoard
      // reports the degenerate range — the row's own rank.
      rankLo: rank,
      rankHi: rank,
      rankMedian: rank,
      coverageBadge,
      p_launch: s.pLaunch,
      p_launch_cured: s.pLaunchCured,
      implied_mcap_usd: impliedMcap,
      implied_mcap_lo_usd: Math.round(s.vLo),
      implied_mcap_hi_usd: Math.round(s.vHi),
      est_airdrop_pool_usd: pool,
      farmer_yield_bps: yieldBps,
      break_even_capital_usd: Number.isFinite(nums.breakEven) ? Math.round(nums.breakEven) : -1,
      low_capital_efficiency: nums.lowEfficiency,
      net_usd_per_hr_10k: nums.netPerHr10k,
      net_usd_per_hr_25k: nums.netPerHr25k,
      annual_hours: nums.annualHours,
      valuationTerms: s.valuationTerms,
      oddsTerms: s.oddsTerms,
      peers: peerComparables(p, tokenized),
      why: whyRanked(p, s, rank, field.length, snapshot.protocols.length, valuation.audit.nTrain, odds.hazardUsed, nums, snapshot.as_of, odds.ctx.ageFloorDate),
    });
  });
  return rows;
}

// ---------------------------------------------------------------------------
// Robustness (v8): how much does the board move when the fitted choices
// move? Every perturbation below rescores the same 226 ranked rows and is
// compared against the headline board by Spearman rank correlation and
// top-15 / top-50 overlap. The headline fit never changes: these are
// sensitivities, not alternative headlines. The refit-on-642 sensitivity
// is the one the v7.3 QA rounds asked for — Target 2 refit on the 642
// eligible rows (416 tokenized + 226 ranked) instead of all 758, so the
// 116 set-aside rows stop pulling the fitted tokenization rates down.
// The 18 inherited-token children are excluded from that refit (the
// inheritance rule treats them as already tokenized, so the refit drops
// them rather than train on a label the entry itself disputes); the 98
// structural rows are dropped outright.
// ---------------------------------------------------------------------------

/** Spearman rank correlation between two rank maps over the same slugs. */
export function spearmanRho(a: Map<string, number>, b: Map<string, number>): number {
  const slugs = [...a.keys()];
  const n = slugs.length;
  if (n < 2) return Number.NaN;
  let sumSq = 0;
  for (const slug of slugs) {
    const d = (a.get(slug) as number) - (b.get(slug) as number);
    sumSq += d * d;
  }
  return 1 - (6 * sumSq) / (n * (n * n - 1));
}

interface ScoredBoard {
  rankBySlug: Map<string, number>;
  evBySlug: Map<string, number>;
  farmBySlug: Map<string, boolean>;
  medianEv: number;
  farmCount: number;
}

/** Rescore the ranked field with a pair of fitted models and rank it the way buildBoard does. */
function scoreFieldBoard(
  field: Protocol[],
  valuation: ValuationModel,
  odds: OddsModel,
  asOf: string,
  opts: { useCured?: boolean; duanMultiplier?: number; farmOpts?: FarmOptions } = {},
): ScoredBoard {
  const scored = field.map((p) => {
    const s = scoreProtocol(p, valuation, odds, asOf);
    const ev = opts.useCured ? s.pLaunchCured * s.vHat : s.pLaunch * s.vHat * (opts.duanMultiplier ?? 1);
    const scaled: ScoredProtocol = {
      ...s,
      // The cured perturbation must score farm economics at the cured
      // probability too: farmNumbers reads pLaunch, so without this the
      // cured row's Farm count was forced to the headline's (QC round 2,
      // finding F4).
      pLaunch: opts.useCured ? s.pLaunchCured : s.pLaunch,
      vHat: s.vHat * (opts.duanMultiplier ?? 1),
      vLo: s.vLo * (opts.duanMultiplier ?? 1),
      vHi: s.vHi * (opts.duanMultiplier ?? 1),
      ev,
    };
    const nums = farmNumbers(p, scaled, opts.farmOpts);
    return { p, ev, farm: !nums.lowEfficiency };
  });
  scored.sort(
    (a, b) =>
      b.ev - a.ev ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  const rankBySlug = new Map<string, number>();
  const evBySlug = new Map<string, number>();
  const farmBySlug = new Map<string, boolean>();
  scored.forEach((row, i) => {
    rankBySlug.set(row.p.slug, i + 1);
    evBySlug.set(row.p.slug, row.ev);
    farmBySlug.set(row.p.slug, row.farm);
  });
  const evs = scored.map((r) => r.ev).sort((a, b) => a - b);
  return {
    rankBySlug,
    evBySlug,
    farmBySlug,
    medianEv: evs.length === 0 ? 0 : quantile(evs, 0.5),
    farmCount: scored.filter((r) => r.farm).length,
  };
}

function sensitivityRow(
  perturbation: string,
  headline: ScoredBoard,
  perturbed: ScoredBoard,
  note: string,
): SensitivityRow {
  const top15 = (board: ScoredBoard): Set<string> =>
    new Set([...board.rankBySlug.entries()].filter(([, r]) => r <= 15).map(([s]) => s));
  const top50 = (board: ScoredBoard): Set<string> =>
    new Set([...board.rankBySlug.entries()].filter(([, r]) => r <= 50).map(([s]) => s));
  const overlap = (a: Set<string>, b: Set<string>): number => [...a].filter((s) => b.has(s)).length;
  return {
    perturbation,
    spearmanRho: spearmanRho(headline.rankBySlug, perturbed.rankBySlug),
    top15Overlap: overlap(top15(headline), top15(perturbed)),
    top50Overlap: overlap(top50(headline), top50(perturbed)),
    medianEvUsd: perturbed.medianEv,
    farmCount: perturbed.farmCount,
    note,
  };
}

/**
 * The hazard decision for a refit odds model (v8.2): the fitted ln(age)
 * slope, rescaled to raw log-age units, and the three separate age betas.
 * A refit must re-derive the decision from its own fit: the headline's
 * hazardUsed follows the sign of the raw ln(age) slope, and a refit that
 * flipped that sign would otherwise keep scoring on the hazard path with
 * a falling curve (QC round 2, finding F15). The bootstrap replicates and
 * the λ perturbations both use this; sampleRow is any row of the refit's
 * training set (only its group columns' layout is read).
 */
export function hazardDecisionFromFit(
  fit: LogisticFit,
  groups: FeatureGroup[],
  ctx: FoldContext,
  sampleRow: Protocol,
): { hazardUsed: boolean; ageSlope: number | null; ageBetas: { lnAge: number; lnAgeSq: number; missingAge: number } | null } {
  if (!groups.includes('age')) return { hazardUsed: false, ageSlope: null, ageBetas: null };
  let offset = 0;
  for (const g of FEATURE_GROUPS) {
    if (g === 'age') break;
    if (groups.includes(g)) offset += groupColumns(sampleRow, g, ctx).length;
  }
  const ageSlope = fit.beta[offset] / (fit.std[offset] || 1);
  return {
    hazardUsed: ageSlope > 0,
    ageSlope,
    ageBetas: { lnAge: fit.beta[offset], lnAgeSq: fit.beta[offset + 1], missingAge: fit.beta[offset + 2] },
  };
}

/** Refit both models with a different L2 penalty, keeping the headline's gated term sets. */
function refitWithLambda(
  snapshot: Snapshot,
  valuation: ValuationModel,
  odds: OddsModel,
  lambda: number,
): { valuation: ValuationModel; odds: OddsModel } {
  const asOf = snapshot.as_of;
  const valTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
  const valTarget = (p: Protocol) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd));
  const valCtx = buildFoldContext(valTrain, asOf, valTarget, (p) => p.chains);
  const valFit = fitRidge(
    valTrain.map((p) => designRow(p, valuation.groups, valCtx)),
    valTrain.map(valTarget),
    lambda,
  );
  const oddsTarget = (p: Protocol) => (recordsToken(p) ? 1 : 0);
  const oddsCtx = buildFoldContext(snapshot.protocols, asOf, oddsTarget, (p) => p.chains);
  const oddsFit = fitLogistic(
    snapshot.protocols.map((p) => designRow(p, odds.groups, oddsCtx)),
    snapshot.protocols.map(oddsTarget),
    lambda,
  );
  const decision = hazardDecisionFromFit(oddsFit, odds.groups, oddsCtx, snapshot.protocols[0]);
  return {
    valuation: { ...valuation, ctx: valCtx, fit: valFit },
    odds: { ...odds, ctx: oddsCtx, fit: oddsFit, hazardUsed: decision.hazardUsed, ageSlope: decision.ageSlope, ageBetas: decision.ageBetas },
  };
}

export function computeRobustness(
  snapshot: Snapshot,
  radar: Radar,
  valuation: ValuationModel,
  odds: OddsModel,
): RobustnessReport {
  const asOf = snapshot.as_of;
  // The ranked field: the same recordsNoToken set minus the two audited
  // set-asides buildBoard ranks.
  const inheritedSlugs = new Set(inheritedTokenRows(snapshot).map((r) => r.slug));
  const structuralSlugs = new Set(structuralBucketRows(snapshot, inheritedSlugs).map((r) => r.slug));
  const field = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && !inheritedSlugs.has(p.slug) && !structuralSlugs.has(p.slug),
  );
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const headline: ScoredBoard = {
    rankBySlug: new Map(radar.rows.map((r) => [r.slug, r.rank])),
    evBySlug: new Map(radar.rows.map((r) => [r.slug, r.implied_value_usd])),
    farmBySlug: new Map(radar.rows.map((r) => [r.slug, !r.low_capital_efficiency])),
    medianEv: (() => {
      const evs = radar.rows.map((r) => r.implied_value_usd).sort((a, b) => a - b);
      return quantile(evs, 0.5);
    })(),
    farmCount: radar.rows.filter((r) => !r.low_capital_efficiency).length,
  };

  // --- (1) Target 2 refit on the 642 eligible rows ---
  const eligible = snapshot.protocols.filter((p) => recordsToken(p) || field.some((q) => q.slug === p.slug));
  const refitOdds = gateOdds(eligible, asOf);
  const refitBoard = scoreFieldBoard(field, valuation, refitOdds, asOf);
  const moves = [...refitBoard.rankBySlug.entries()]
    .map(([slug, toRank]) => {
      const fromRank = headline.rankBySlug.get(slug) as number;
      const p = bySlug.get(slug) as Protocol;
      return {
        slug,
        name: p.name,
        fromRank,
        toRank,
        fromEv: headline.evBySlug.get(slug) as number,
        toEv: refitBoard.evBySlug.get(slug) as number,
        delta: Math.abs(toRank - fromRank),
      };
    })
    .sort((a, b) => b.delta - a.delta || a.fromRank - b.fromRank)
    .slice(0, 5)
    .map(({ slug, name, fromRank, toRank, fromEv, toEv }) => ({ slug, name, fromRank, toRank, fromEv, toEv }));
  const refit642: Refit642Detail = {
    nTrain: eligible.length,
    baseRate: refitOdds.audit.baseRate,
    keptGroups: [...refitOdds.groups],
    test1LogLoss: refitOdds.audit.test1LogLoss,
    test2LogLoss: refitOdds.audit.test2LogLoss,
    headlineTest1LogLoss: odds.audit.test1LogLoss,
    headlineTest2LogLoss: odds.audit.test2LogLoss,
    spearmanRho: spearmanRho(headline.rankBySlug, refitBoard.rankBySlug),
    top15Overlap: [...headline.rankBySlug.entries()].filter(([, r]) => r <= 15).filter(([s]) => (refitBoard.rankBySlug.get(s) as number) <= 15).length,
    top50Overlap: [...headline.rankBySlug.entries()].filter(([, r]) => r <= 50).filter(([s]) => (refitBoard.rankBySlug.get(s) as number) <= 50).length,
    largestMoves: moves,
  };

  // --- (2) one perturbation per row ---
  const perturbations: SensitivityRow[] = [];
  perturbations.push(
    sensitivityRow(
      'Target 2 refit on 642 eligible rows (416 tokenized + 226 ranked)',
      headline,
      refitBoard,
      `Eligible-only Target 2 keeps [${refitOdds.groups.join(', ')}]; base rate ${(refitOdds.audit.baseRate * 100).toFixed(1)}% vs ${(odds.audit.baseRate * 100).toFixed(1)}% headline. The 18 inherited-token children are excluded (they carry has_token = 1 under the inheritance rule); the 98 structural rows are dropped.`,
    ),
  );
  for (const lambda of [0.25, 4.0]) {
    const refit = refitWithLambda(snapshot, valuation, odds, lambda);
    perturbations.push(
      sensitivityRow(
        `Ridge/logistic λ = ${lambda} (headline λ = 1.0)`,
        headline,
        scoreFieldBoard(field, refit.valuation, refit.odds, asOf),
        'Same gated term sets, only the L2 penalty changes.',
      ),
    );
  }
  // v8.2: Huber robust regression (k = 1.345) for the Target 1 valuation —
  // the same gated term set and the same peers, fitted by Huber IRLS
  // instead of ridge, so the right-tail peers are down-weighted rather
  // than deleted. P(launch) is unchanged; only V_hat moves.
  {
    const valTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
    const valTarget = (p: Protocol) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd));
    const huberFit = fitHuber(
      valTrain.map((p) => designRow(p, valuation.groups, valuation.ctx)),
      valTrain.map(valTarget),
    );
    perturbations.push(
      sensitivityRow(
        'Huber robust regression (k = 1.345) for Target 1 valuation',
        headline,
        scoreFieldBoard(field, { ...valuation, fit: huberFit }, odds, asOf),
        `Same gated term set and peers as the headline ridge fit; only the valuation fit changes. Held-out RMSE ${valuation.audit.huber === null ? 'n/a' : `${valuation.audit.huber.test1Rmse.toFixed(3)} / ${valuation.audit.huber.test2Rmse.toFixed(3)}`} vs ridge ${valuation.audit.test1Rmse.toFixed(3)} / ${valuation.audit.test2Rmse.toFixed(3)} (Test 1 / Test 2).`,
      ),
    );
  }
  for (const cut of [0.5, 0.75]) {
    const valTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
    const valCut = gateValuation(valTrain, asOf, { temporalCut: cut });
    const oddsCut = gateOdds(snapshot.protocols, asOf, { temporalCut: cut });
    perturbations.push(
      sensitivityRow(
        `Temporal gate split at the ${Math.round(cut * 100)}th percentile (headline 65th)`,
        headline,
        scoreFieldBoard(field, valCut, oddsCut, asOf),
        `Re-gated at the ${Math.round(cut * 100)}th percentile: valuation keeps [${valCut.groups.join(', ')}], odds keeps [${oddsCut.groups.join(', ')}].`,
      ),
    );
  }
  perturbations.push(
    sensitivityRow(
      'Cured hazard (c = 0.791) instead of uncured',
      headline,
      scoreFieldBoard(field, valuation, odds, asOf, { useCured: true }),
      'Same fits; only the headline hazard switches from uncured to the cure/plateau sensitivity.',
    ),
  );
  // Momentum dropped: refit the odds model without the 7-day momentum group.
  if (odds.groups.includes('chg')) {
    const groups = odds.groups.filter((g) => g !== 'chg');
    const oddsTarget = (p: Protocol) => (recordsToken(p) ? 1 : 0);
    const ctx = buildFoldContext(snapshot.protocols, asOf, oddsTarget, (p) => p.chains);
    const fit = fitLogistic(
      snapshot.protocols.map((p) => designRow(p, groups, ctx)),
      snapshot.protocols.map(oddsTarget),
    );
    perturbations.push(
      sensitivityRow(
        '7-day TVL momentum dropped from Target 2',
        headline,
        scoreFieldBoard(field, valuation, { ...odds, groups, ctx, fit }, asOf),
        'Momentum passes Test 1 by 0.001, so its contribution is re-checked without it.',
      ),
    );
  }
  for (const mult of [0.5, 2]) {
    perturbations.push(
      sensitivityRow(
        `Gas tiers ×${mult}`,
        headline,
        scoreFieldBoard(field, valuation, odds, asOf, { farmOpts: { gasMultiplier: mult } }),
        'Scores unchanged; only break-even capital and the Farm/Skip split move.',
      ),
    );
  }
  for (const alloc of [0.05, 0.1]) {
    perturbations.push(
      sensitivityRow(
        `User allocation ${Math.round(alloc * 100)}% (headline 7.5% midpoint)`,
        headline,
        scoreFieldBoard(field, valuation, odds, asOf, { farmOpts: { allocationMid: alloc } }),
        'Scores unchanged; only break-even capital and the Farm/Skip split move.',
      ),
    );
  }
  const duan = radar.audit.valuation.duanSmearing;
  perturbations.push(
    sensitivityRow(
      `Duan smearing on (V_hat × ${duan.toFixed(2)})`,
      headline,
      scoreFieldBoard(field, valuation, odds, asOf, { duanMultiplier: duan }),
      `Ranks cannot move (a uniform scale), but break-evens divide by ${duan.toFixed(2)} — see the Duan flip count below. Point estimates would sit above every row's 80% PI upper bound, so Duan stays a diagnostic.`,
    ),
  );

  // --- Duan verdict flips + hazard monotonicity ---
  const duanSkipThreshold = 25_000 * duan;
  let duanFlipCount = 0;
  for (const row of radar.rows) {
    if (row.low_capital_efficiency && row.break_even_capital_usd > 0 && row.break_even_capital_usd <= duanSkipThreshold) {
      duanFlipCount += 1;
    }
  }
  let minDeltaF = Number.POSITIVE_INFINITY;
  let nonPositiveCount = 0;
  let rowsChecked = 0;
  if (odds.hazardUsed) {
    // Every scored row — the ranked board AND the set-aside buckets,
    // whose p_launch is displayed too (QC round 2, finding F12: the
    // ranked-only check missed 4 floored set-aside rows).
    for (const p of snapshot.protocols.filter((q) => recordsNoToken(q))) {
      const days = ageDays(asOf, p.listed_at);
      const age = days === null ? Math.max(1, odds.ctx.ageFloorDays) : Math.max(1, days);
      const fT = logisticFAtAge(p, odds, asOf, age);
      const fT365 = logisticFAtAge(p, odds, asOf, age + 365);
      const delta = fT365 - fT;
      if (delta < minDeltaF) minDeltaF = delta;
      if (!(delta > 0)) nonPositiveCount += 1;
      rowsChecked += 1;
    }
  }
  return {
    refit642,
    perturbations,
    duanFlipCount,
    duanSkipThreshold,
    hazardMonotonicity: {
      minDeltaF: rowsChecked === 0 ? Number.NaN : minDeltaF,
      nonPositiveCount,
      rowsChecked,
    },
  };
}

/** One row's bootstrap rank range (v8.2): best / worst / median rank over the seeded replicates. */
export interface BootstrapRankRange {
  lo: number;
  hi: number;
  median: number;
}

/**
 * Bootstrap rank ranges (v8.2): resample BOTH training sets with
 * replacement — the 128 valuation peers and all 758 odds rows — refit both
 * models with the headline's gated term sets (no re-gating per replicate:
 * the term sets are the headline's, held fixed, so the ranges measure
 * sampling variation of the fits, not term-selection churn), rescore the
 * ranked field, and record each row's rank across replicates. One fixed
 * seed (BOOTSTRAP_SEED) drives every resample, so the same snapshot
 * replays the same ranges; no wall clock, no unseeded randomness. A
 * replicate whose resample loses a class (or is too small to fit) is
 * skipped rather than scored — essentially impossible at n = 758, base
 * rate 0.55, but the guard keeps the function total on small fixtures.
 * The headline board never changes: these are ranges around it.
 */
export function computeBootstrapRanges(
  snapshot: Snapshot,
  valuation: ValuationModel,
  odds: OddsModel,
  field: Protocol[],
  headlineRankBySlug: Map<string, number>,
  replicates: number = BOOTSTRAP_REPLICATES,
): { ranges: Map<string, BootstrapRankRange>; report: BootstrapReport } {
  const asOf = snapshot.as_of;
  const valTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
  const valTarget = (p: Protocol) => Math.log((p.mcap_usd as number) / Math.max(1, p.tvl_usd));
  const oddsTarget = (p: Protocol) => (recordsToken(p) ? 1 : 0);
  const rng = mulberry32(BOOTSTRAP_SEED);
  const sampleWithReplacement = <T,>(arr: T[]): T[] => {
    const out: T[] = [];
    for (let i = 0; i < arr.length; i++) out.push(arr[Math.floor(rng() * arr.length)]);
    return out;
  };
  const ranksBySlug = new Map<string, number[]>();
  for (const p of field) ranksBySlug.set(p.slug, []);
  let scored = 0;
  for (let b = 0; b < replicates; b++) {
    const valSample = sampleWithReplacement(valTrain);
    const oddsSample = sampleWithReplacement(snapshot.protocols);
    if (valSample.length < 10 || oddsSample.length === 0) continue;
    if (oddsSample.every((p) => recordsToken(p)) || oddsSample.every((p) => !recordsToken(p))) continue;
    const valCtx = buildFoldContext(valSample, asOf, valTarget, (p) => p.chains);
    const valFit = fitRidge(
      valSample.map((p) => designRow(p, valuation.groups, valCtx)),
      valSample.map(valTarget),
    );
    const oddsCtx = buildFoldContext(oddsSample, asOf, oddsTarget, (p) => p.chains);
    const oddsFit = fitLogistic(
      oddsSample.map((p) => designRow(p, odds.groups, oddsCtx)),
      oddsSample.map(oddsTarget),
    );
    const decision = hazardDecisionFromFit(oddsFit, odds.groups, oddsCtx, oddsSample[0]);
    const board = scoreFieldBoard(
      field,
      { ...valuation, ctx: valCtx, fit: valFit },
      { ...odds, ctx: oddsCtx, fit: oddsFit, hazardUsed: decision.hazardUsed, ageSlope: decision.ageSlope, ageBetas: decision.ageBetas },
      asOf,
    );
    scored += 1;
    for (const [slug, rank] of board.rankBySlug) ranksBySlug.get(slug)?.push(rank);
  }
  const ranges = new Map<string, BootstrapRankRange>();
  const widths: number[] = [];
  let top15MaxWidth = 0;
  let top15WithinTop50 = 0;
  for (const p of field) {
    const headlineRank = headlineRankBySlug.get(p.slug) ?? 0;
    const recorded = (ranksBySlug.get(p.slug) ?? []).sort((a, b) => a - b);
    const range: BootstrapRankRange =
      recorded.length === 0
        ? { lo: headlineRank, hi: headlineRank, median: headlineRank }
        : {
            lo: recorded[0],
            hi: recorded[recorded.length - 1],
            median: quantile(recorded, 0.5),
          };
    ranges.set(p.slug, range);
    widths.push(range.hi - range.lo);
    if (headlineRank >= 1 && headlineRank <= 15) {
      if (range.hi - range.lo > top15MaxWidth) top15MaxWidth = range.hi - range.lo;
      if (range.hi <= 50) top15WithinTop50 += 1;
    }
  }
  const sortedWidths = [...widths].sort((a, b) => a - b);
  const report: BootstrapReport = {
    replicates: scored,
    seed: BOOTSTRAP_SEED,
    medianWidth: sortedWidths.length === 0 ? 0 : quantile(sortedWidths, 0.5),
    meanWidth: widths.length === 0 ? 0 : widths.reduce((a, b) => a + b, 0) / widths.length,
    top15MaxWidth,
    top15WithinTop50,
  };
  return { ranges, report };
}

/** Protocols whose token already trades, set aside: the board's control group. */
export function liveSetAside(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.symbol !== null)
    .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number))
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

/** Watchlist protocols the strict rule marks tokenized (none on this snapshot, but the check runs). */
export function tokenizedWatchlist(snapshot: Snapshot): TokenizedWatchlistRow[] {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  return snapshot.watchlist
    .map((slug) => bySlug.get(slug))
    .filter((p): p is Protocol => p !== undefined && recordsToken(p))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      tvl_usd: p.tvl_usd,
      reason: tokenEvidence(p),
    }));
}

export function buildRadar(snapshot: Snapshot, snapshotSha256: string | null = null): Radar {
  const valuationTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
  const valuation = gateValuation(valuationTrain, snapshot.as_of);
  const odds = gateOdds(snapshot.protocols, snapshot.as_of);
  const rows = buildBoard(snapshot, valuation, odds);
  // v8.2 bootstrap rank ranges: resample both training sets, refit with
  // the headline's gated term sets, rescore the ranked field. The field
  // is the same recordsNoToken set minus the two audited set-asides that
  // buildBoard ranks.
  const inheritedForBootstrap = inheritedTokenRows(snapshot);
  const inheritedSlugsForBootstrap = new Set(inheritedForBootstrap.map((r) => r.slug));
  const structuralForBootstrap = structuralBucketRows(snapshot, inheritedSlugsForBootstrap);
  const structuralSlugsForBootstrap = new Set(structuralForBootstrap.map((r) => r.slug));
  const bootstrapField = snapshot.protocols.filter(
    (p) => recordsNoToken(p) && !inheritedSlugsForBootstrap.has(p.slug) && !structuralSlugsForBootstrap.has(p.slug),
  );
  const bootstrap = computeBootstrapRanges(
    snapshot,
    valuation,
    odds,
    bootstrapField,
    new Map(rows.map((r) => [r.slug, r.rank])),
  );
  for (const row of rows) {
    const range = bootstrap.ranges.get(row.slug);
    if (range !== undefined) {
      row.rankLo = range.lo;
      row.rankHi = range.hi;
      row.rankMedian = range.median;
    }
  }
  const live = liveSetAside(snapshot);
  const tokWatch = tokenizedWatchlist(snapshot);
  // The same audited set-asides buildBoard applied, exposed for the
  // dashboard's buckets (computed from the same functions, so the
  // counts always agree with the board). Each set-aside row is scored
  // with the same fitted models — never ranked — so the dashboard and
  // the dossier can show every set-aside row with the P(launch) it
  // would have carried, ranked by it, instead of silently dropping it.
  const inherited = inheritedTokenRows(snapshot);
  const inheritedSlugs = new Set(inherited.map((r) => r.slug));
  const structural = structuralBucketRows(snapshot, inheritedSlugs);
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  for (const row of [...inherited, ...structural]) {
    const p = bySlug.get(row.slug);
    if (p !== undefined) {
      const scored = scoreProtocol(p, valuation, odds, snapshot.as_of);
      row.p_launch = scored.pLaunch;
      row.p_launch_cured = scored.pLaunchCured;
    }
  }
  // Watchlist slugs absent from the snapshot entirely: a coverage
  // failure the run must report, never silently skip.
  const watchlistMissing = snapshot.watchlist.filter((slug) => !bySlug.has(slug));
  const anomalies = snapshot.protocols.filter(isMcapAnomaly).length;
  const watchPre = snapshot.watchlist.filter((slug) => {
    const p = snapshot.protocols.find((q) => q.slug === slug);
    return p !== undefined && recordsNoToken(p);
  }).length;
  let nonFinite = 0;
  for (const row of rows) {
    for (const v of [row.implied_value_usd, row.p_launch, row.p_launch_cured, row.implied_mcap_usd, row.implied_mcap_lo_usd, row.implied_mcap_hi_usd, row.est_airdrop_pool_usd, row.farmer_yield_bps, row.net_usd_per_hr_10k, row.net_usd_per_hr_25k, row.annual_hours, row.rankLo, row.rankHi, row.rankMedian]) {
      if (!Number.isFinite(v)) nonFinite++;
    }
  }
  const radar: Radar = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    counts: {
      protocols: snapshot.protocols.length,
      pre_token: rows.length,
      watchlist: snapshot.watchlist.length,
      live: snapshot.protocols.filter(recordsToken).length,
    },
    rows,
    live,
    tokenizedWatchlist: tokWatch,
    inheritedToken: inherited,
    structuralNonLaunch: structural,
    audit: {
      valuation: valuation.audit,
      odds: odds.audit,
      robustness: null,
      bootstrap: bootstrap.report,
      integrity: {
        snapshotProtocols: snapshot.protocols.length,
        snapshotWatchlist: snapshot.watchlist.length,
        preToken: rows.length,
        tokenized: snapshot.protocols.filter(recordsToken).length,
        watchlistPreToken: watchPre,
        watchlistTokenized: tokWatch.length,
        mcapAnomalies: anomalies,
        tokenizedInRank: rows.filter((r) => {
          const p = snapshot.protocols.find((q) => q.slug === r.slug);
          return p !== undefined && recordsToken(p);
        }).length,
        nonFiniteOutputs: nonFinite,
        deterministicFolds: true,
        snapshotSha256,
        structuralExcluded: structural.length,
        inheritedExcluded: inherited.length,
        watchlistMissing,
        curePlateau: odds.curePlateau,
        ageFloorDate: odds.ctx.ageFloorDate,
      },
    },
  };
  // Robustness runs last: it rescores the ranked field under each
  // perturbation and compares against this headline board.
  radar.audit.robustness = computeRobustness(snapshot, radar, valuation, odds);
  return radar;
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
    const protocol = bySlug.get(row.slug);
    if (protocol === undefined) return `row names a slug the snapshot does not hold: ${row.slug}`;
    if (recordsToken(protocol)) return `tokenized protocol ranked in the pre-token board: ${row.slug}`;
    if (seen.has(row.slug)) return `slug appears twice: ${row.slug}`;
    seen.add(row.slug);
    if (row.rank !== seen.size) return `ranks are not 1..N in order at ${row.slug}`;
    if (!Number.isInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > 1e14) {
      return `implied value out of range at ${row.slug}`;
    }
    if (row.implied_value_usd > previous) return `implied value rises at rank ${row.rank}`;
    if (row.implied_value_usd !== rows[0].implied_value_usd) allEqual = false;
    previous = row.implied_value_usd;
    if (
      !Number.isFinite(row.implied_value_usd) ||
      !Number.isFinite(row.p_launch) ||
      !Number.isFinite(row.p_launch_cured) ||
      !Number.isFinite(row.implied_mcap_usd) ||
      !Number.isFinite(row.implied_mcap_lo_usd) ||
      !Number.isFinite(row.implied_mcap_hi_usd) ||
      !Number.isFinite(row.est_airdrop_pool_usd) ||
      !Number.isFinite(row.farmer_yield_bps) ||
      !Number.isFinite(row.net_usd_per_hr_10k) ||
      !Number.isFinite(row.net_usd_per_hr_25k) ||
      !Number.isFinite(row.annual_hours)
    ) {
      return `non-finite v4 field at ${row.slug}`;
    }
    if (row.p_launch < 0.01 || row.p_launch > 0.95) return `p_launch outside [0.01, 0.95] at ${row.slug}`;
    if (row.p_launch_cured < 0.01 || row.p_launch_cured > 0.95) return `p_launch_cured outside [0.01, 0.95] at ${row.slug}`;
    if (row.implied_mcap_usd < row.implied_value_usd) return `implied mcap below implied value at ${row.slug}`;
    if (!Number.isInteger(row.rankLo) || !Number.isInteger(row.rankHi) || !Number.isInteger(row.rankMedian)) {
      return `bootstrap rank range is not integer ranks at ${row.slug}`;
    }
    if (row.rankLo < 1 || row.rankHi > rows.length || row.rankLo > row.rank || row.rank > row.rankHi) {
      return `bootstrap rank range does not bracket the headline rank at ${row.slug}`;
    }
    if (row.rankMedian < row.rankLo || row.rankMedian > row.rankHi) return `bootstrap median rank outside its range at ${row.slug}`;
    if (row.farm_steps.length < 3 || row.farm_steps.length > 12) return `farm plan length out of range at ${row.slug}`;
    for (const step of row.farm_steps) {
      const len = step.trim().length;
      if (len < 20 || len > 600) return `farm step of ${len} chars at ${row.slug}`;
    }
  }
  if (allEqual) return 'every implied value is the same';
  // The watchlist check applies only to watchlist slugs that are present
  // in the input snapshot AND satisfy the pre-token filter. A watchlist
  // protocol that has launched a token (or a fixture snapshot missing a
  // watchlist slug) lives in the separate tokenized section, not on the
  // board — requiring it here would be a contradiction, since this same
  // function forbids tokenized rows in the board.
  for (const slug of snapshot.watchlist) {
    const protocol = bySlug.get(slug);
    if (protocol === undefined) continue;
    if (!recordsNoToken(protocol)) continue;
    if (!seen.has(slug)) return `watchlist slug missing from the board: ${slug}`;
  }
  return null;
}
