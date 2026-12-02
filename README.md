# token-launch-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token under the strict token rule below. Of those 342, 201 are ranked here — the house's 40-protocol watchlist included, as a floor and not a ceiling — by a Peer-Median Implied EV: the probability that the protocol launches a token of its own, times the conditional median peer market cap that token would plausibly carry if it did. The other 141 recordsNoToken rows are set aside into two audited buckets, never ranked as fresh launches and never deleted: 18 children that inherit an existing token from a tokenized parent brand in the same snapshot, and 123 rows in custodial/peg structural categories (CEX, bridges, liquid-staking families and other wrappers). It is the entry's own model output (version 4, fix-up round 2 December), not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

Submission title: **Launch Radar v4: every value term fitted on 758 peers, kept only if it passes two held-out tests — token odds from the peer set under a cure-capped hazard, 40/40 watchlist verified**.

## The model (v4)

Version 4 deletes version 3's hand-tuned machinery entirely — the category kernel (anchor/beta/pCat/haircut tables), the named entity overrides, the wrapped-asset rules — and replaces it with two regressions fitted from the snapshot itself. No protocol name or slug influences any score.

```text
implied_value_usd = max(1, round(P_launch x V_hat))

V_hat     = TVL x exp(ridge(ln(mcap_usd / TVL)))   [conditional median estimate]
P_launch  = 12-month conditional launch hazard under the cure/plateau curve,
            or the calibrated peer-set propensity when the age term fails
```

- **The strict token rule (runs before any modelling)** — TOKENIZED if `gecko_id` is a real (non-placeholder) value, or `symbol` is a real value, or `mcap_usd > 0`. PRE_TOKEN only when all three are negative. A row with identifiers null but `mcap_usd > 0` is a snapshot anomaly: it counts as tokenized and is flagged in the audit panel. On this snapshot there are 0 such anomalies, and 0 of the 40 watchlist protocols record a token — all 40 sit in the ranked board. Tokenized watchlist protocols, if any existed, would go to a separate "Already Tokenized" section with P(launch) = 0, never ranked above a pre-token row.
- **Set-asides before scoring (snapshot-internal, no name lists).** Two groups of recordsNoToken rows are set aside into audited dashboard buckets instead of being ranked: (i) **inherited-token children** — a row whose distinctive leading brand token (document frequency ≤ 10 across the snapshot's slug/name tokens) is also the leading token of a tokenized row in the same snapshot inherits existing-token status (18 rows on this snapshot, e.g. the Binance-staked children under the tokenized Binance row); (ii) **structural custody/peg rows** — non-watchlist rows whose category column marks them custodial or peg/wrapper (CEX, Bridge, Canonical Bridge, Cross Chain Bridge, Liquid Staking, Liquid Restaking, Restaked BTC, Anchor BTC, Decentralized BTC, Stablecoin Wrapper — 123 rows). Watchlist rows are exempt from both set-asides, so every pre-token watchlist protocol stays ranked.
- **Target 1 — valuation.** Ridge regression (L2) on `y = ln(mcap_usd / tvl_usd)` over the 128 tokenized peers with `mcap_usd > 0`. The output is a **peer-implied circulating market cap**, never an FDV: the snapshot carries `mcap_usd`, not FDV, and no FDV/MCap multiplier is invented. The point estimate uses the median `exp(ŷ)`; the Duan smearing factor (12.22 on this snapshot, driven by a residual RMSE above 2 log points) is reported as a diagnostic only — homoscedastic Duan smearing is omitted from levels for outlier robustness and leaves all ranks unchanged — and every row carries an 80% prediction interval from out-of-fold residuals.
- **Target 2 — token odds.** L2 logistic regression on `has_token` over all 758 protocols. The fitted curve is a current-status survival curve: under an explicit stationarity assumption (newer cohorts follow the same age-tokenization curve as older ones — stated as an assumption, not ground truth), the 12-month conditional launch hazard for a protocol still tokenless at age t is `(F(t+365) − F(t)) / (1 − F(t))`, with cumulative incidence flattened near an empirical **cure plateau c = 0.791** — the tokenization rate of the 163 protocols older than 3 years (129 tokenized) — so multi-year holdouts collapse toward the 0.01 floor instead of being forced toward certain launch. A null `listed_at` marks a legacy protocol listed before listing dates were recorded, so it is imputed to the snapshot's earliest recorded listing date (2021-10-20, 1,851 days before the snapshot), never to the median age. If the age term fails its held-out gates or has a non-positive slope, the model falls back to the calibrated peer-set propensity `P(has_token = 1 | X)` and reports that choice. On this snapshot the age term survives with a positive slope (+1.05 in raw log-age units), so the hazard is used.
- **Term gating — the dual held-out test.** Candidate terms, all computed strictly from the ten snapshot fields (slug and name are never features): `ln(TVL)`; signed-log 7-day change, winsorized; `ln(age)` + quadratic + missing-age flag; category prior (Empirical-Bayes shrunk); `ln(chain count)` + chain prior (Empirical-Bayes shrunk). The baseline is the intercept-only model. A term is kept **only** if adding it improves out-of-sample error on **both** held-out tests: Test 1, stratified 5-fold CV; Test 2, a temporal cohort holdout (splits by `listed_at` in both directions). Test 2 is deliberately not a grouped holdout by category or chain: a grouped holdout mechanically kills category and chain features, because held-out categories have no training examples and revert to the global prior. All preprocessing (winsorization caps, medians, EB priors, standardization) is fitted strictly inside each training fold. Terms that fail either test get weight 0 and are shown as rejected in the audit panel.
- **What the gates kept on this snapshot.** Valuation kept only `ln(TVL)`: held-out RMSE 2.091 / 2.068 (test 1 / test 2) vs the intercept-only baseline 2.281 / 2.209. Momentum, age, category prior and chain prior were all rejected for valuation — the 128-peer training set does not support them out-of-sample, and the audit panel says so. Token odds kept momentum, age and the category prior: held-out log-loss 0.590 / 0.647 vs baseline 0.688 / 0.816, Brier 0.199 / 0.214 vs 0.248 / 0.309, out-of-fold calibration error (ECE) 0.054. `ln(TVL)` and the chain term were rejected for odds.
- **Composite and transparency.** Implied value = P(launch) × peer-implied market cap, labelled **Peer-Median Implied EV (P(launch) × conditional median peer mcap)**, never FDV and never unqualified "expected value". Every protocol's detail view shows its inputs from the ten fields, term-by-term log/log-odds contributions, its three nearest tokenized peers (same category first, with real `mcap_usd` and mcap/TVL), and the full ablation table of kept vs rejected terms.
- **Farm plans.** Each plan is costed from the row's own fitted numbers: gas on the cheapest chain in the protocol's `chains` field (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25), a year of activity priced at 3 setup transactions + 2 a month, a yield proxy of P × (5–10% user allocation of V_hat) / TVL, and a break-even capital where expected yield covers a year of gas. Farms past $25,000 break-even are marked **Low Capital Efficiency / Skip for Small Size** (28 of 201 rows) instead of being sold as opportunities. Steps are category-driven (lending: supply/borrow + health factor; DEX: concentrated range + fee; and so on), with a scale step that branches on chain count and TVL maturity, setup minutes, weekly maintenance minutes, and explicit exit triggers.

## What changed versus v3 — the four flaws, with the real numbers

| v3 flaw (why it ranked 18732/24260) | v4 fix |
|---|---|
| Token rule checked only `gecko_id`/`symbol`, missing `mcap_usd > 0` | Strict rule: any of the three marks a protocol tokenized; 0 anomalies on this snapshot, 0 tokenized rows in the pre-token rank |
| FDV from a hand-tuned category kernel (anchor/beta/pCat/haircut) that never read `mcap_usd` | Ridge on `ln(mcap/TVL)` over the 128 tokenized peers with `mcap_usd > 0`; every term dual-held-out gated; output labelled peer-implied circulating market cap, never FDV |
| Named overrides (`NAMED_NON_LAUNCHERS`, parent-token sub-products, institutional entities, wrapped-asset rules) | Deleted entirely — no name or slug influences any score |
| USDD left on the pre-token board at a token-operating discount | USDD records no token under the strict rule (all three fields negative) and is on the house watchlist, so it stays on the board — but at #1 only because the contamination above it was removed, with P(launch) cut to 17.4% (from 25.3%) by the cure/plateau hazard and EV $9.6M (from $14.0M), priced by the fitted model, not by an editorial penalty |

## Fix-up round (2 December, pre-submit QA) — what changed after v4

The v4 pre-submit QA returned FIX FIRST: the board top was WBTC #1, Binance Staked ETH #2, CEXs across the top 10, USDD #15, and 27/40 watchlist protocols below #50. Four snapshot-internal fixes, zero external data, zero hardcoded protocol names:

1. **Legacy-age floor.** A null `listed_at` is now imputed to the snapshot's earliest recorded listing date (2021-10-20) instead of the median age (~1–2 years), which had treated 6-year-old WBTC like a young startup and inflated its hazard ~3–4×.
2. **Brand inheritance.** RecordsNoToken rows sharing a distinctive leading brand token (document frequency ≤ 10) with a tokenized row of the same snapshot inherit existing-token status — 18 rows, watchlist-exempt.
3. **Structural bucket.** Non-watchlist rows in custodial/peg categories (CEX, bridges, liquid-staking families, restaked/anchored/wrapped BTC, stablecoin wrappers) move to an audited bucket instead of being ranked — 123 rows.
4. **Cure/plateau hazard.** Cumulative token incidence now flattens near the mature-cohort plateau c = 0.791 instead of forcing toward 100% at infinite age; WBTC's hazard falls from 26.2% to 10.7% (its raw propensity is 72.3%), USDD's from 25.3% to 17.4%.

Also fixed in the same round: the `boardIssue` watchlist check now applies only to watchlist slugs present in the input snapshot and passing the pre-token filter (a tokenized watchlist row no longer crashes the run); hazard saturation (fT = 1.0) returns 0 instead of NaN; malformed/future `listed_at` never reaches the Date constructor; zero TVL, empty chains and null categories are guarded (implied value floored at 1, implied mcap never below implied value, null category renders as "Unclassified"); the ranking metric is renamed everywhere to **Peer-Median Implied EV** with the Duan omission stated; Test 2 is now temporal-cohort only (grouped holdout removed — it mechanically killed category features); farm plans gain a scale step branching on chain count and TVL maturity.

## The board, as fitted

The top of the board is now genuine pre-token DeFi: USDD #1 ($9.6M Peer-Median Implied EV, P 17.4%, implied mcap $55.2M — the single peg exception, a house-watchlist row that must stay ranked), Veda #2 ($8.5M), RocketSwap Anubis V2 #3 ($7.4M), Bittensor dTAO #4 ($6.0M), Steakhouse Financial #5 ($5.0M), then onre, Cian Yield Layer, Figure Markets Prime, BitFi Basis, Curvance, OpenTrade, Symbiotic, Sentora Curator, Plume Vaults and B14G. No wrapper, CEX or peg row sits in the top 15 besides USDD. 29 of the 40 watchlist protocols sit in the top 50 (was 13). The median row carries $1.0M of Peer-Median Implied EV; the smallest, $35,938. All 201 implied values are distinct. No top-10 row is flagged Low Capital Efficiency.

## Honest limits

- The snapshot has no launch outcomes, so nothing here is trained on observed launches. Token odds are a cross-sectional peer propensity (or a stationary-hazard transform of it), subject to survivorship bias, cohort effects, and reverse causality (having a token can itself inflate TVL).
- The cure plateau (c = 0.791) is an empirical flattening estimated from the snapshot's own mature cohort, not a measured launch rate: it assumes the tokenization rate of protocols older than 3 years is the ceiling cumulative incidence. If the true ceiling is higher, old holdouts are under-scored; if lower, over-scored.
- The structural and inheritance buckets are snapshot-derived judgments, not ground truth: a genuine pre-token governance protocol sitting in a structural category (or sharing a brand token with a tokenized sibling) is set aside by design, and USDD tops the board only because it is a house-watchlist row that must stay ranked.
- The valuation fit is noisy: residual RMSE above 2 log points means a typical peer's market cap is mispriced several-fold, and the 80% prediction interval on a row spans roughly two orders of magnitude. The median estimate is the honest centre of that uncertainty, not a precise price.
- The Duan smearing factor (12.22) is the lognormal tail of those residuals; using it as the point estimate would inflate every value twelve-fold from the tail, so it is reported, not used.
- Farm yields assume a 5–10% user allocation of the implied market cap and are a proxy for comparing farms, not a promise of any payout.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
node --test tests/*.test.mjs
```

`main.ts` reads the snapshot, fits both models, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, and writes `dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. Two runs on the same snapshot produce byte-identical outputs (fixed-seed folds, no wall-clock, no unseeded randomness anywhere in scoring).

## Layout

- `main.ts` — the entry program (Node 22, standard library only)
- `lib/model.ts` — the strict token rule, the ridge/logistic fits, dual held-out gating, farm plans, board assembly
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js` (renders with no network)
- `screenshots/` — board, detail view, filtered view, captured from this build
- `tests/` — model, build, dashboard and determinism suites; the demo fixture in `tests/fixtures/` stands in for the sealed snapshot when it is not resolvable
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
