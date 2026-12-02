# token-launch-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token under the strict token rule below. This program ranks all 342 — the house's 40-protocol watchlist included, as a floor and not a ceiling, and no row is ever deleted — by an expected value: the probability that the protocol launches a token of its own, times what that token would plausibly be worth if it did. It is the entry's own model output (version 4), not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

Submission title: **Launch Radar v4: every value term fitted on 758 peers, kept only if it passes two held-out tests — token odds from the peer set, 40/40 watchlist verified**.

## The model (v4)

Version 4 deletes version 3's hand-tuned machinery entirely — the category kernel (anchor/beta/pCat/haircut tables), the named entity overrides, the wrapped-asset rules — and replaces it with two regressions fitted from the snapshot itself. No protocol name or slug influences any score.

```text
implied_value_usd = max(1, round(P_launch x V_hat))

V_hat     = TVL x exp(ridge(ln(mcap_usd / TVL)))   [median estimate]
P_launch  = 12-month conditional launch hazard from the logistic curve,
            or the calibrated peer-set propensity when the age term fails
```

- **The strict token rule (runs before any modelling)** — TOKENIZED if `gecko_id` is a real (non-placeholder) value, or `symbol` is a real value, or `mcap_usd > 0`. PRE_TOKEN only when all three are negative. A row with identifiers null but `mcap_usd > 0` is a snapshot anomaly: it counts as tokenized and is flagged in the audit panel. On this snapshot there are 0 such anomalies, and 0 of the 40 watchlist protocols record a token — all 40 sit in the ranked board. Tokenized watchlist protocols, if any existed, would go to a separate "Already Tokenized" section with P(launch) = 0, never ranked above a pre-token row.
- **Target 1 — valuation.** Ridge regression (L2) on `y = ln(mcap_usd / tvl_usd)` over the 128 tokenized peers with `mcap_usd > 0`. The output is a **peer-implied circulating market cap**, never an FDV: the snapshot carries `mcap_usd`, not FDV, and no FDV/MCap multiplier is invented. The point estimate uses the median `exp(ŷ)`; the Duan smearing factor (12.22 on this snapshot, driven by a residual RMSE above 2 log points) is reported as a diagnostic only, and every row carries an 80% prediction interval from out-of-fold residuals.
- **Target 2 — token odds.** L2 logistic regression on `has_token` over all 758 protocols. The fitted curve is a current-status survival curve: under an explicit stationarity assumption (newer cohorts follow the same age-tokenization curve as older ones — stated as an assumption, not ground truth), the 12-month conditional launch hazard for a protocol still tokenless at age t is `(F(t+365) − F(t)) / (1 − F(t))`. If the age term fails its held-out gates or has a non-positive slope, the model falls back to the calibrated peer-set propensity `P(has_token = 1 | X)` and reports that choice. On this snapshot the age term survives with a positive slope (+1.06 in raw log-age units), so the hazard is used.
- **Term gating — the dual held-out test.** Candidate terms, all computed strictly from the ten snapshot fields (slug and name are never features): `ln(TVL)`; signed-log 7-day change, winsorized; `ln(age)` + quadratic + missing-age flag; category prior (Empirical-Bayes shrunk); `ln(chain count)` + chain prior (Empirical-Bayes shrunk). The baseline is the intercept-only model. A term is kept **only** if adding it improves out-of-sample error on **both** held-out tests: Test 1, stratified 5-fold CV; Test 2, a structural holdout (temporal cohort splits by `listed_at` in both directions, plus grouped 5-fold by primary chain). All preprocessing (winsorization caps, medians, EB priors, standardization) is fitted strictly inside each training fold. Terms that fail either test get weight 0 and are shown as rejected in the audit panel.
- **What the gates kept on this snapshot.** Valuation kept only `ln(TVL)`: held-out RMSE 2.091 / 2.153 (test 1 / test 2) vs the intercept-only baseline 2.281 / 2.252. Momentum, age, category prior and chain prior were all rejected for valuation — the 128-peer training set does not support them out-of-sample, and the audit panel says so. Token odds kept momentum, age and the category prior: held-out log-loss 0.591 / 0.626 vs baseline 0.688 / 0.748, Brier 0.199 / 0.209 vs 0.248 / 0.276, out-of-fold calibration error (ECE) 0.055. `ln(TVL)` and the chain term were rejected for odds (chain improves test 1 log-loss but worsens test 2 — exactly the failure the second test exists to catch).
- **Composite and transparency.** Implied value = P(launch) × peer-implied market cap, labelled **Expected Implied Market Cap**, never FDV. Every protocol's detail view shows its inputs from the ten fields, term-by-term log/log-odds contributions, its three nearest tokenized peers (same category first, with real `mcap_usd` and mcap/TVL), and the full ablation table of kept vs rejected terms.
- **Farm plans.** Each plan is costed from the row's own fitted numbers: gas on the cheapest chain in the protocol's `chains` field (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25), a year of activity priced at 3 setup transactions + 2 a month, a yield proxy of P × (5–10% user allocation of V_hat) / TVL, and a break-even capital where expected yield covers a year of gas. Farms past $25,000 break-even are marked **Low Capital Efficiency / Skip for Small Size** (56 of 342 rows) instead of being sold as opportunities. Steps are category-driven (lending: supply/borrow + health factor; DEX: concentrated range + fee; and so on), with setup minutes, weekly maintenance minutes, and explicit exit triggers.

## What changed versus v3 — the four flaws, with the real numbers

| v3 flaw (why it ranked 18732/24260) | v4 fix |
|---|---|
| Token rule checked only `gecko_id`/`symbol`, missing `mcap_usd > 0` | Strict rule: any of the three marks a protocol tokenized; 0 anomalies on this snapshot, 0 tokenized rows in the pre-token rank |
| FDV from a hand-tuned category kernel (anchor/beta/pCat/haircut) that never read `mcap_usd` | Ridge on `ln(mcap/TVL)` over the 128 tokenized peers with `mcap_usd > 0`; every term dual-held-out gated; output labelled peer-implied circulating market cap, never FDV |
| Named overrides (`NAMED_NON_LAUNCHERS`, parent-token sub-products, institutional entities, wrapped-asset rules) | Deleted entirely — no name or slug influences any score |
| USDD left on the pre-token board at a token-operating discount | USDD records no token under the strict rule (all three fields negative), so it stays on the board — but at #15 with P(launch) 25.3% and EV $14.0M, priced by the fitted model, not by an editorial penalty |

## The board, as fitted

The top of the board is dominated by sheer scale — the largest pre-token TVLs (WBTC #1 at $41.8M expected value, P 26.2%, implied mcap $159.3M; Binance staked ETH #2 at $41.7M) — because the valuation model the gates actually kept is sub-linear in TVL (elasticity ≈ 0.53) with no surviving category term, and the odds model gives the oldest, largest protocols a 13–27% 12-month hazard. That is what the snapshot's own figures say when no hand is placed on the scale, and the farm plans say so too: 5 of the top 10 rows are flagged Low Capital Efficiency, with break-even capital in the hundreds of thousands — the board ranks by expected value, the plans tell a small farmer to skip them. The top watchlist protocol is USDD at #15 ($14.0M); 13 of the 40 watchlist protocols sit in the top 50. The median row carries $1.9M of expected value; the smallest, $35,938. All 342 implied values are distinct.

## Honest limits

- The snapshot has no launch outcomes, so nothing here is trained on observed launches. Token odds are a cross-sectional peer propensity (or a stationary-hazard transform of it), subject to survivorship bias, cohort effects, and reverse causality (having a token can itself inflate TVL).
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
