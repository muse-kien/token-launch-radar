# Mindful Lens — Token Launch Radar (DefiLlama snapshot, 14 Nov 2026)
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

## Summary

- 226 pre-token protocols ranked by P(launch within 12 months) × peer-implied market cap. #1 USDD ($13.9M) is a disclosed blind spot — a live CDP stablecoin, not a launch candidate; #2 Veda ($11.5M) is the top genuine candidate.
- Both regressions are fitted on the snapshot alone; every regression covariate is kept only if it passes two out-of-sample gates (stratified 5-fold CV and a temporal cohort holdout).
- New in v8.2: a Huber robust comparison for the size/value curve (β −0.867 vs ridge −0.925; held-out RMSE 2.091 / 2.030 vs ridge 2.091 / 2.068 — ties Test 1, improves Test 2; the headline stays ridge, see "Huber size-curve"), peer-odds ROC-AUC 0.761 / 0.743 on the two held-out gates, and bootstrap rank ranges on every row (median span 56 ranks; 14 of the top 15 stay inside the top 50 in every replicate). The v8 additions stay: Target 2 refit on the 642 eligible rows (Spearman ρ 0.970 vs the headline board, top-15 overlap 10/15), full calibration tables for both targets, per-row net $/hr farm economics in the app, and a perturbation table covering λ, the temporal split, the cure, momentum, gas, allocation and Duan.
- Valuation is noisy: implied out-of-sample R² is 16.0% and the 80% prediction interval spans roughly two orders of magnitude. Duan smearing (12.22×) stays a diagnostic, never applied — it would put every point estimate above its own 80% interval.
- All 758 protocols are accounted for (416 tokenized · 226 ranked · 116 set aside with reasons); 40/40 watchlist protocols are ranked, 2 via a disclosed exemption.

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token under the strict token rule below. Of those 342, 226 are ranked here — the house's 40-protocol watchlist included, as a floor and not a ceiling — by a Peer-Median Implied EV: the probability that the protocol launches a token of its own within 12 months, times the log-scale point value (peer-implied circulating market cap) that token would plausibly carry if it did. EV here = P(launch) × log-scale point value; it is not a mathematical expectation — the mean-based analogue is 12.22× higher (see Duan under Target 1). The other 116 no-token rows are set aside into two audited buckets, never ranked as fresh launches and never deleted: 18 children that inherit an existing token from a tokenized parent brand in the same snapshot, and 98 structural rows — 86 in custodial/peg categories (CEX, Bridge, Canonical Bridge, Restaked BTC, Anchor BTC, Decentralized BTC, Stablecoin Wrapper), 3 exchange products and 7 wrapped/staked derivative names under the brief's own product tests, and 2 rows whose brand belongs to a publicly listed parent (Figure Markets). Every set-aside row is shown in full on the dashboard and in `dashboard/set-aside.md` (written by the build into the output directory), ranked by the P(launch) it would have carried, with the rule and reason per row. It is the entry's own model output, not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

Submission title: **Mindful Lens: Huber size-curve + peer-odds AUC + bootstrap rank ranges; regression covariates gated on two OOS tests; 40/40 watchlist ranked (2 via disclosed exemption)**.

## Accounting strip

The dashboard header carries a one-line accounting strip, computed from the same data the page renders (labelled "Accounting" on the page): 758 protocols in the snapshot = 416 already tokenized (the peer record — 128 with market caps fit the valuation) + 226 ranked on this board + 116 set aside (18 inherited-token, 98 structural), each set-aside row shown with its reason. The strip prints an explicit mismatch warning instead of a false sum if the parts ever stop adding up. It is an accounting check: a sum proves the accounting, not the classification. The checks it stands on:

- 758 = 416 + 226 + 116 — every protocol accounted for, nothing silently dropped.
- 0 snapshot-metadata-tokenized rows ranked (under the 3-field gecko_id / symbol / mcap_usd check); 0 rows with identifiers null but `mcap_usd > 0` (mcap anomalies). Four ranked watchlist rows carry disclosed caveats: USDD and Bittensor dTAO belong to ecosystems with live tokens (blind spots — see "The board, as fitted"); Saturn (#43) and Mezo Earn (#56) are ranked only under the watchlist set-aside exemption (see "The model").
- 40/40 watchlist protocols on the board; 0 watchlist protocols already tokenized.
- Deterministic rebuilds (fixed-seed folds, no wall-clock, no unseeded randomness anywhere in scoring) — see "Run it" for the verification.

## The board, as fitted

The top 15 ranked rows include 9 watchlist rows. Most are genuine pre-token candidates — Veda (#2, $11.5M), Curvance (#8, $7.5M), Tydro (#13, $6.9M) — but two watchlist rows the fitted model itself ranks at the top are model blind spots, not launch candidates: USDD (#1, $13.9M, a CDP stablecoin) and Bittensor dTAO (#5, $9.2M, a subnet mechanism of already-tokenized TAO). Neither trips any set-aside rule, and the watchlist gate only requires all 40 watchlist slugs to be present in `board.json` — it does not set their rank. The model's rules have no test for a live stablecoin in CDP or an L1-ecosystem sub-protocol, so those two stay ranked: a disclosed blind spot, badged "Disclosed limitation" on the board, not a gate mandate. Three non-watchlist rows a reader might expect near the top do not rank: Coinbase Wrapped Staked ETH and both Figure Markets rows sit in the set-aside table with their reasons.

| Rank | Protocol | Category | Watchlist | TVL | P(launch) uncured (cured) | Peer-implied mcap (80% PI) | Peer-Median Implied EV | Rank range (bootstrap) | Break-even capital | Net $/hr ($10k / $25k) | Farm verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | USDD | CDP | yes | $1,055.8M | 25.2% (17.4%) | $55.2M ($3.7M–$488.8M) | $13.9M | #1–#20 | $6,820 | +$0.34 / +$1.96 | Farm* (mechanical; disclosed limitation) |
| 2 | Veda | Onchain Capital Allocator | yes | $1,563.4M | 16.9% (12.5%) | $67.9M ($4.5M–$600.9M) | $11.5M | #1–#10 | $12,277 | −$0.27 / +$1.50 | Farm |
| 3 | RocketSwap Anubis V2 | Dexs | — | $350.3M | 34.7% (23.8%) | $30.9M ($2.1M–$273.6M) | $10.7M | #1–#13 | $2,940 | +$1.21 / +$3.77 | Farm |
| 4 | Liquid Collective | Liquid Staking | — | $545.6M | 26.8% (15.0%) | $39.0M ($2.6M–$345.4M) | $10.5M | #1–#9 | $225,485 | −$66.35 / −$61.73 | Skip |
| 5 | Bittensor dTAO | Dexs | yes | $376.0M | 28.5% (18.8%) | $32.1M ($2.1M–$284.0M) | $9.2M | #2–#199 | $3,694 | +$0.86 / +$2.90 | Farm* (mechanical; disclosed limitation) |
| 6 | CIAN Yield Layer | Yield Aggregator | — | $280.3M | 28.4% (18.2%) | $27.5M ($1.8M–$243.3M) | $7.8M | #3–#29 | $3,224 | +$3.04 / +$9.77 | Farm |
| 7 | BitFi Basis | Basis Trading | — | $214.9M | 31.8% (19.6%) | $23.9M ($1.6M–$211.6M) | $7.6M | #4–#23 | $2,539 | +$4.25 / +$12.79 | Farm |
| 8 | Curvance | Lending | yes | $136.3M | 39.8% (23.5%) | $18.8M ($1.3M–$166.6M) | $7.5M | #4–#17 | $1,636 | +$3.80 / +$10.61 | Farm |
| 9 | b14g | Restaking | yes | $173.9M | 34.2% (18.8%) | $21.4M ($1.4M–$189.3M) | $7.3M | #5–#22 | $2,137 | +$5.32 / +$15.48 | Farm |
| 10 | OnRe | RWA | yes | $308.9M | 24.3% (17.3%) | $28.9M ($1.9M–$256.1M) | $7.0M | #4–#25 | $316 | +$3.26 / +$8.30 | Farm |
| 11 | Symbiotic | Collateral Markets | yes | $253.9M | 26.6% (16.8%) | $26.1M ($1.7M–$231.0M) | $6.9M | #6–#23 | $158,160 | −$33.41 / −$30.03 | Skip |
| 12 | Polymarket International | Prediction Market | — | $320.2M | 23.3% (11.2%) | $29.5M ($2.0M–$261.0M) | $6.9M | #6–#25 | $4,192 | +$1.04 / +$3.72 | Farm |
| 13 | Tydro | Lending | yes | $111.3M | 40.6% (22.6%) | $16.9M ($1.1M–$149.7M) | $6.9M | #7–#22 | $1,458 | +$4.35 / +$12.00 | Farm |
| 14 | Defi Saver Asset Management | CDP Manager | — | $276.4M | 24.3% (10.5%) | $27.3M ($1.8M–$241.5M) | $6.6M | #8–#20 | $3,748 | +$1.23 / +$4.17 | Farm |
| 15 | OpenTrade | RWA | yes | $241.5M | 25.7% (17.3%) | $25.4M ($1.7M–$225.0M) | $6.5M | #5–#24 | $3,327 | +$2.66 / +$8.65 | Farm |

The "Rank range" column is the v8.2 bootstrap range (see "Bootstrap rank ranges"): the best and worst rank the row takes over 25 seeded resamples of both training sets. Exact ranks are fragile — the median row spans 56 ranks — but the top set is fairly stable: 14 of the top 15 stay inside the top 50 in every replicate. The exception is Bittensor dTAO (#5, range #2–#199): its rank rides on the Dexs category prior, which the resamples move the most.

No row from a set-aside category sits in the top 15; USDD (#1, CDP stablecoin) is the one peg-like row, ranked as a disclosed limitation. The median EV is $1.62M ($1,619,916) of Peer-Median Implied EV; the smallest, $35,938. Liquid Collective at #4 is flagged Low Capital Efficiency — one of two top-15 rows so flagged (the other is Symbiotic #11). 26 of the 40 watchlist protocols sit in the top 50: that count is reported as a neutral coverage fact, not as evidence of model quality, because watchlist rows are exempt from both set-aside rules — though only two watchlist rows on the board (Saturn #43 and Mezo Earn #56) are ranked only because of that exemption. The wrapped/staked test catches rows named after the receipt token itself; a brand-named liquid-staking protocol ranks, because any governance token would be issued by the brand — nine rows named "<provider> Staked SOL" are set aside in total (seven by the wrapped/staked product-name test, plus Bybit Staked SOL by the exchange-name test and Binance Staked SOL by brand inheritance) while Liquid Collective (#4) ranks.

### Top 5 and why

Term contributions are in log points (valuation) and log-odds points (odds), relative to the valuation intercept −1.496 and the odds intercept +0.224. Peers are the three nearest tokenized peers (same category first) with real `mcap_usd` and mcap/TVL.

- **#1 USDD ($13.9M)** — the board's top row is a disclosed blind spot, not a launch candidate. Valuation ln(TVL) −1.45: at $1,055.8M TVL the curve still implies $55.2M of peer mcap. Odds: momentum −0.08, age −0.33, category prior −0.19 — every odds term drags it down, yet the large TVL-implied value keeps it #1. Nearest peers: Reservoir Protocol ($0.7M, 0.008), Frankencoin ($8.4M, 0.169), Inverse Finance FiRM ($6.7M, 0.246).
- **#2 Veda ($11.5M)** — the top genuine candidate. Valuation ln(TVL) −1.64 on the largest TVL on the board ($1,563.4M) implies $67.9M. Odds: momentum +0.04, age −0.29, category prior −1.07 — the Onchain Capital Allocator prior is the weakest of the top 5, which is why its P(launch) is only 16.9% despite the largest implied mcap. Nearest peers: Grove Finance ($6.5M, 0.006), Concrete ($21.0M, 0.019), Falcon Finance ($318.1M, 0.204).
- **#3 RocketSwap Anubis V2 ($10.7M)** — the highest P(launch) of the top 5 at 34.7%. Valuation ln(TVL) −0.93. Odds: momentum −0.22, age −1.35, category prior +1.05 — the Dexs prior is the strongest tailwind on the board and offsets much of the age drag; the P(launch) lead over dTAO (#5, 28.5%) comes from the forward hazard: at 137 days RocketSwap sits past the age curve's ≈95-day minimum, while dTAO at 56 days sits near it. Nearest peers: THORChain DEX ($179.6M, 3.182), Quickswap Dex ($2.1M, 0.050), Aquarius Stellar ($10.9M, 0.293).
- **#4 Liquid Collective ($10.5M)** — high EV, un-farmable at small size: break-even $225,485, net −$66.35/hr at $10k. Valuation ln(TVL) −1.14. Odds: momentum +0.09, age +0.56 (the only positive age contribution in the top 5), category prior −0.18. Nearest peers: mETH Protocol ($1.8M, 0.004), Rocket Pool ($30.1M, 0.032), Stader ($7.4M, 0.048).
- **#5 Bittensor dTAO ($9.2M)** — the second disclosed blind spot (a subnet mechanism of already-tokenized TAO). Valuation ln(TVL) −0.96. Odds: momentum 0.00, age −1.31, category prior +1.05 — the same Dexs tailwind as RocketSwap. Nearest peers: THORChain DEX ($179.6M, 3.182), Quickswap Dex ($2.1M, 0.050), Aquarius Stellar ($10.9M, 0.293).

## Farm verdicts

Every ranked row carries a costed farm verdict, built from its own fitted numbers. Two classes, adding to 226:

| Verdict | Rule | Rows |
| --- | --- | --- |
| Clears gas below $25k | Break-even capital ≤ $25,000 | 196 |
| Low Capital Efficiency / Skip for Small Size | Break-even capital > $25,000 | 30 |

The "Clears gas below $25k" class is a gas break-even test only, not a profitability claim: it counts gas against the midpoint-case yield and ignores operator time, and gas is priced on the cheapest chain in the protocol's `chains` field, which assumes the farmable vaults actually live on that chain. 8 of the 196 rows that clear gas below $25k still lose money at $10,000 of capital (their net $/hr at $10k is negative — Veda #2 at −$0.27/hr is one); 38 of all 226 rows lose money at $10,000. The "Farm*" verdict on the two Disclosed-limitation rows (USDD #1, Bittensor dTAO #5) is mechanical, not a recommendation — the class fires wherever break-even ≤ $25,000, including rows the model itself flags as blind spots.

6 of the 30 Low Capital Efficiency rows are watchlist rows. The break-even capital is where a year of midpoint-case yield covers a year of gas: midpoint-case yield = P(launch) × 7.5% × V_hat ÷ TVL, where 7.5% is the midpoint of the 5–10% user-allocation assumption range (the range is a design assumption, not read from the snapshot; the break-even uses its midpoint). A year of activity is priced at 27 transactions (3 setup + 2 a month) on the cheapest chain in the protocol's `chains` field, at design-spec gas tiers (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25 — assumptions, not snapshot data). Net value per operator hour at a reference capital C is (C × midpoint-case yield − gas per year) ÷ annual hours, with annual hours = setup minutes ÷ 60 + 52 × weekly minutes ÷ 60. Steps are category-driven (see the archetype map in "Farm plans" below), with a scale step that branches on chain count and TVL maturity, setup minutes, weekly maintenance minutes, and explicit exit triggers. Every row's net $/hr at $10,000 and $25,000 and its annual hours are in the dashboard board table and detail view, not just in the three worked examples below.

Worked examples (all figures from the build; Break-even and Net $/hr are computed from unrounded yield and exact setup/60 + 52*weekly/60 hours before rounding — recomputing from rounded mid-bps and hours differs by up to $0.06/hr and $485):

| Protocol | Chain (gas/tx) | Gas/year | Setup + weekly | Hours/year | Yield (5–10% range, midpoint) | Break-even | Net $/hr at $10k | Net $/hr at $25k |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Veda #2 | Ink ($0.25) | $6.75 | 20 min + 5 min/wk | 4.67 | 3.7–7.3 bps (mid 5.5) | $12,277 | −$0.27 | +$1.50 |
| Curvance #8 | Monad ($0.25) | $6.75 | 25 min + 10 min/wk | 9.08 | 27.5–55.0 bps (mid 41.3) | $1,636 | +$3.80 | +$10.61 |
| Liquid Collective #4 | Ethereum ($12) | $324 | 20 min + 5 min/wk | 4.67 | 9.6–19.2 bps (mid 14.4) | $225,485 | −$66.35 | −$61.73 |

Read Veda honestly: at $10,000 the midpoint case gives $5.50 a year against $6.75 of gas — it only pays above its $12,277 break-even, where net per hour is ~$0.00 by construction. Curvance clears gas at small size ($41.27 in the midpoint case at $10,000). Liquid Collective is the Skip case: even at $25,000 the midpoint case gives $35.92 against $324 of gas, so a small farm loses ~$62 per operator hour — only whale-scale capital past $225,485 breaks even.

## The model

Two regressions fitted from the snapshot itself, under two out-of-sample gates (see "Term gating"). No protocol name or slug enters either fitted model. Names are read only by the eligibility rules that move rows to the set-aside table (brand inheritance, the brief's exchange-name and wrapped/staked tests, a one-brand listed-parent list); every moved row is shown with its rule. The one external fact in the eligibility rules is the listed-parent list (Figure Markets → Figure Technologies, a listed company), disclosed as such. The set-aside tests run in a fixed precedence order — inheritance first, then category, then exchange-name, then wrapped/staked-name, then listed-parent — and the first test that trips names the row's rule, so a row that trips two tests (Coinbase Wrapped Staked ETH trips exchange-name and wrapped/staked; Binance Staked SOL trips inheritance and wrapped/staked) is counted once, under the earliest test.

```text
implied_value_usd = max(1, round(P_launch x V_hat))

V_hat     = TVL x exp(ridge(ln(mcap_usd / tvl_usd)))   [log-scale point estimate]
P_launch  = 12-month conditional launch hazard, UNCURED (plateau c = 1),
            or the logistic peer-set propensity when the age term fails;
            the cure/plateau hazard is shown only as a sensitivity column,
            because it fails the temporal-cohort calibration check (see Target 2)
```

- **The strict token rule (runs before any modelling)** — TOKENIZED if `gecko_id` is a real (non-placeholder) value, or `symbol` is a real value, or `mcap_usd > 0`. PRE_TOKEN only when all three are negative. A row with identifiers null but `mcap_usd > 0` is a snapshot anomaly: it counts as tokenized and is flagged in the audit panel. On this snapshot there are 0 such anomalies, and 0 of the 40 watchlist protocols record a token — all 40 sit in the ranked board. Tokenized watchlist protocols, if any existed, would go to a separate "Already Tokenized" section with P(launch) = 0, never ranked above a pre-token row.
- **Set-asides before scoring (snapshot-internal rules, one disclosed brand list).** Two groups of no-token rows are set aside into audited dashboard buckets instead of being ranked: (i) **inherited-token children** — a non-watchlist row whose distinctive leading brand token (document frequency ≤ 10 across the snapshot's slug/name tokens) is also the leading token of a tokenized row in the same snapshot inherits existing-token status (18 rows set aside on this snapshot; 1 watchlist match, Mezo Earn #56, stays ranked under a coverage badge — e.g. the Binance-staked children under the tokenized Binance row; all 18 reason strings were hand-checked against the snapshot — every one is a genuine brand relationship, no coincidental shared first token); (ii) **structural rows** — non-watchlist rows tripping one of four tests (98 rows): the category column marking them custodial or peg/wrapper (CEX, Bridge, Canonical Bridge, Restaked BTC, Anchor BTC, Decentralized BTC, Stablecoin Wrapper — 86 rows); the brief's own exchange-name test — a name beginning with one of the eight exchange names the brief names (binance, coinbase, bybit, kraken, bitget, okx, bitfinex, gemini) is that exchange's own product (3 rows: Coinbase Wrapped Staked ETH, Bybit Staked SOL, Bitget SOL); the brief's own product-name test — a name carrying the whole word "wrapped" or "staked" declares the product itself a wrapped/staked claim on an asset that already trades (7 rows, all "<provider> Staked SOL" liquid-staking claims); and a hand-coded listed-parent brand list — a brand whose parent company is publicly listed would issue any token as the listed parent's instrument (2 rows: Figure Markets Prime and Figure Markets Exchange, brand of Figure Technologies). The set-aside reason is the row's basis — pass-through deposits or custody, a derivative claim on a traded asset, or a listed parent's product, none of them a valid value basis for peer-TVL valuation — never a claim the row will never launch. Liquid Staking, Liquid Restaking and Cross Chain Bridge categories rank on the board, because those categories hold genuine pre-token launch candidates; a row in them is set aside only when its own name or brand trips a test, never by category alone. Bridge (custodial/canonical lock-and-mint wrappers on DefiLlama) is set aside as pass-through collateral, whereas Cross Chain Bridge (independent messaging/liquidity networks) stays eligible — the pre-token Bridge rows on this snapshot are custody/wrapped pass-through, checked row by row against the snapshot's own fields (e.g. WBTC $7.9B, coinbase-bridge $7.2B, binance-bitcoin $4.7B, usdt0 $3.6B). The structural tests are hand-coded rules: they never went through the K-fold and temporal-cohort gates, and the audit panel says so. Watchlist rows are exempt from both set-asides — the gate requires every watchlist protocol among the board's rows — so every pre-token watchlist protocol stays ranked, and the two watchlist rows a set-aside rule would have caught (Saturn #43, Stablecoin Wrapper; Mezo Earn #56, whose brand token Mezo is carried by the tokenized mezo-bridge row) carry a visible "kept for coverage" badge on the board instead of the exemption staying silent. Every set-aside row is scored with the same fitted models and shown with its P(launch), ranked by it, on the dashboard and in `dashboard/set-aside.md`.
- **Target 1 — valuation.** Ridge regression (L2, λ = 1.0, fixed, not tuned) on `y = ln(mcap_usd / tvl_usd)` over the 128 tokenized peers with `mcap_usd > 0` and `tvl_usd > 0`. The output is a **peer-implied circulating market cap**, never an FDV: the snapshot carries `mcap_usd`, not FDV, and no FDV/MCap multiplier is invented. The fitted equation, in raw units, is ln(mcap/TVL) = 6.899 − 0.474·ln(TVL) — that is, mcap ≈ e^6.899 · TVL^0.526 (standardized ln(TVL) coefficient −0.925; intercept −1.496, the mean ln(mcap/TVL) of the 128 peers). Recomputing from the rounded equation gives USDD $55.3M and Veda $68.0M, within 0.2% of the table's $55.2M and $67.9M; the table uses the full-precision fit. The point estimate is the log-scale point estimate `exp(ŷ)`: it is the conditional median only if the log residuals are symmetric, and the out-of-fold median residual is +0.02 log points (see "Calibration & residual diagnostics"), so the median reading is approximately right but not demonstrated. The implied out-of-sample R² is 16.0% (1 − 2.091²/2.281²), and the 80% prediction interval covers 79.7% of out-of-fold predictions (the band is the 10th–90th percentile of those same out-of-fold residuals, so the coverage is a consistency check on the band, not independent validation) — the point is not precise: residual RMSE above 2 log points means a typical peer's market cap is mispriced by a typical factor of ~8× (e^2.09). The Duan smearing factor (12.22 on this snapshot) is the non-parametric mean of exp(residuals); it is above the ~8.9 a lognormal with this RMSE implies (exp(2.09²/2) ≈ 8.9) and above the ×8.86 upper bound of every row's 80% PI — i.e. it is driven by a handful of right-tail peers, not by the typical peer. It is reported as a diagnostic only: multiplying V_hat by 12.22 would leave all board EV ranks unchanged but would put every point estimate above its own 80% prediction interval, and would reclassify every Skip row with break-even ≤ $305,544 (26 of 30, including both top-15 Skips, Liquid Collective and Symbiotic) as Farm. Every row carries an 80% prediction interval from out-of-fold residuals. Of the 416 tokenized rows, 128 carry `mcap_usd > 0` and `tvl_usd > 0`; the other 288 without positive mcap_usd and TVL are excluded from valuation training — survivorship toward actively tracked CoinGecko caps (see "Honest limits").
- **Target 2 — token odds.** L2 logistic regression (λ = 1.0, fixed, not tuned) on `has_token` over all 758 protocols. The fitted curve is a current-status survival curve: under an explicit stationarity assumption (newer cohorts follow the same age-tokenization curve as older ones — stated as an assumption, not ground truth), the 12-month conditional launch hazard for a protocol still tokenless at age t is `(F(t+365) − F(t)) / (1 − F(t))`. P(launch) means the probability of launching within 365 days, given still tokenless, **uncured** (cure shown as sensitivity). The cure/plateau scaling — cumulative incidence flattened near an empirical plateau c = 0.791, the tokenization rate of the 163 protocols older than 3 years (129 tokenized) — is OFF in the headline. It was switched off because it fails the temporal-cohort calibration check: F(t) already estimates the observed share tokenized by age, never-launchers included, so scaling by c double-counts the never-launchers, and the cured curve sits below the observed tokenization rate in every age bucket (temporal-cohort calibration: mean absolute error 0.167 cured vs 0.077 uncured; observed / uncured / cured by bucket: 0–1y 32.5% / 13.2% / 10.5%, 1–2y 38.3% / 38.0% / 30.1%, 2–3y 54.7% / 53.4% / 42.3%, 3y+ 79.1% / 68.9% / 54.5%). The cure is a post-fit scaling of an already-fitted curve, not a fitted term, so it is judged on this calibration comparison rather than the two-gate term rule in "Term gating". The cured hazard is kept only as a disclosed sensitivity column (`p_launch_cured`), with that calibration table in the audit panel as the reason. The cure is applied the same way at every age in the sensitivity — the 1095-day threshold feeds only the plateau estimate, so there is no step at 3 years — and the sensitivity values are Curvance 23.5% (headline 39.8%), USDD 17.4% (headline 25.2%), WBTC 11.5% (headline 22.5%, set aside). A null `listed_at` is treated as a legacy protocol — one listed before listing dates were recorded — and imputed to the snapshot's earliest recorded listing date (2021-10-20, 1,851 days before the snapshot, about 5.1 years), never to the median age; the row keeps the fitted missing-age flag in the hazard (the flag is part of the fitted age term and is not dropped when the imputed date is fed through the curve). If the age term fails its out-of-sample gates or has a non-positive raw log-age slope (the linear term only — the quadratic is not part of this check), the model falls back to the logistic peer-set propensity `P(has_token = 1 | X)` and reports that choice; the propensity's out-of-fold calibration error is 0.054 (expected calibration error, 10 bins, on cross-sectional has_token — not on 12-month launch outcomes, which the snapshot has none of to calibrate against). On this snapshot the age term survives with a positive slope (+1.05 in raw log-age units), so the hazard is used. Hazard monotonicity is checked, not assumed, over every scored row — the 226 ranked rows plus the 116 set-aside rows, whose P(launch) is also displayed: the quadratic age term makes F(t) U-shaped in age, with its minimum at ≈95 days (standardized ln-age beta +1.107, quadratic +0.709, recentered at mean ln age 6.27), so F(t+365) − F(t) turns negative for protocols younger than ≈23 days — on the ranked board the 3 youngest rows, Swan DAO (2 days), Valantis stHYPE Restaking (15 days) and Mezzanine (18 days) — and their hazard is floored at 0.01; they sit at ranks #224–226. On the other 339 scored rows F(t+365) > F(t) holds. The same quadratic makes the fitted F(t) curve U-shaped at very young ages (see the hazard plot in "Visuals"): a 2-day-old protocol can carry a fitted F near 0.88 that collapses within a year — an artifact of the quadratic, disclosed here rather than smoothed away.
- **Term gating — the dual out-of-sample gates.** Candidate terms, all computed strictly from the ten snapshot fields (slug and name are never features): `ln(TVL)`; signed-log 7-day change, winsorized; `ln(age)` + quadratic + missing-age flag; category prior (Empirical-Bayes shrunk); `ln(chain count)` + chain prior (Empirical-Bayes shrunk). The baseline is the intercept-only model. Terms are selected by sequential forward selection from that baseline: each candidate term is added to the current kept set and kept **only** if adding it improves out-of-sample error on **both** out-of-sample gates: Test 1, stratified 5-fold CV; Test 2, a temporal cohort holdout (splits by `listed_at` at the 65th percentile — 2025-07-16 across the 645 protocols with a recorded listed_at (the 113 undated rows sit out the split), 2024-10-29 on the dated 95 of the 128 valuation peers; each target computes its own 65th-percentile cut on its fitting sample — fit the older 65%, test the newer 35%, and the reverse, pooled into one metric). Test 2 is deliberately not a grouped holdout by category or chain: a grouped holdout mechanically kills category and chain features, because categories left out of training have no training examples and revert to the global prior. All preprocessing (winsorization caps, medians, EB priors, standardization) is fitted strictly inside each training fold. Terms that fail either test get weight 0 and are shown as rejected in the audit panel. The Gates table below reports the final kept set as an ablation: for kept terms the "base" column is the final model without that term (leave-one-out); for rejected terms the reported metric is the final kept set with the term added (add-one-in) and "base" is the final kept set. Selection itself ran as sequential forward selection from the intercept-only baseline, so a rejected term's row shows the add-one-in result against the final set, not the step at which it was tried. The two-gate rule applies to fitted terms; the cure plateau in Target 2 is a post-fit scaling and is judged separately, on temporal-cohort calibration. The set-aside rules and the farm threshold never went through the gates either — the title's gating claim covers regression covariates only.
- **What the gates kept on this snapshot.** Valuation kept only `ln(TVL)`: out-of-sample RMSE 2.091 / 2.068 (test 1 / test 2) vs the intercept-only baseline 2.281 / 2.209. Momentum, age, category prior and chain prior were all rejected for valuation — the 128-peer training set does not support them out-of-sample, and the audit panel says so. Token odds kept momentum, age and the category prior: out-of-sample log-loss 0.590 / 0.647 vs baseline 0.688 / 0.816, Brier 0.199 / 0.214 vs 0.248 / 0.309, out-of-fold calibration error (ECE) 0.054 on cross-sectional has_token (not 12-month launch outcomes). Momentum's Test 1 gain is marginal (log-loss 0.590 vs 0.591 without it); it passes both gates — marginally on Test 1, substantively on Test 2 (0.647 vs 0.713). That pattern — a near-zero Test 1 gain against a large Test 2 gain — points to momentum proxying for cohort composition rather than launch propensity, and its fitted weight is negative (−0.26), which mechanically rewards shrinking TVL; it is kept because it passes both gates as specified, and the sensitivity table in "Robustness" shows the board with momentum dropped (Spearman ρ 0.982, top-15 overlap 14/15). `ln(TVL)` and the chain term were rejected for odds.
- **Composite and transparency.** Implied value = P(launch) × peer-implied market cap, labelled **Peer-Median Implied EV (P(launch) × log-scale point value)**, never FDV and never unqualified "expected value". Every protocol's detail view shows its inputs from the ten fields, term-by-term log/log-odds contributions, its three nearest tokenized peers (same category first, with real `mcap_usd` and mcap/TVL), and the full ablation table of kept vs rejected terms.
- **Farm plans.** Each plan is costed from the row's own fitted numbers: gas on the cheapest chain in the protocol's `chains` field (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25), a year of activity priced at 3 setup transactions + 2 a month (27 transactions a year), a yield proxy of P × (5–10% user allocation of V_hat) / TVL with the break-even computed at the 7.5% midpoint, and a break-even capital where midpoint-case yield covers a year of gas. Farms past $25,000 break-even are marked **Low Capital Efficiency / Skip for Small Size** (30 of 226 rows) instead of being sold as opportunities. Steps are mapped by category archetype — perps (Derivatives, Interest Rate Derivatives); concentrated liquidity (Dexs); lending (Lending, Uncollateralized Lending, Collateral Markets); CDP (CDP, CDP Manager, Dual-Token Stablecoin); vaults (Yield, Yield Aggregator, Liquidity Manager, Options Vault, Liquid Staking, Restaking, Liquid Restaking, Staking Pool, Basis Trading, Indexes, Farm, Leveraged Farming, Governance Incentives); curators (Risk Curators, Onchain Capital Allocator); RWA; bridges (Bridge, Cross Chain Bridge, Canonical Bridge, Chain); custodial venues (CEX, CeDeFi); pass-through (Stablecoin Wrapper, Decentralized BTC, Restaked BTC, Anchor BTC); anything else falls back to a generic playbook — with a scale step that branches on chain count and TVL maturity, setup minutes, weekly maintenance minutes, and explicit exit triggers.

## Gates table

Every candidate term, its fitted weight (standardized β; λ = 1.0 for both fits), both gate metrics, and the verdict. For kept terms the Test 1 / Test 2 columns are the full-model metrics and "base" is the model without that term; for rejected terms the columns are the model with the term added to the final kept set and "base" is the final kept set. A term is kept only if it improves both gates.

**Target 1 — valuation (ridge on ln(mcap/TVL), 128 peers; intercept −1.496).**

| Term | Fitted weight | Test 1 RMSE (5-fold CV) | Test 2 RMSE (temporal cohort) | Verdict |
| --- | --- | --- | --- | --- |
| ln(TVL) | −0.925 | 2.091 (base 2.281) | 2.068 (base 2.209) | Kept |
| 7-day TVL momentum | — | 2.121 (base 2.091) | 2.072 (base 2.068) | Rejected |
| ln(age) + quadratic + missing-age flag | — | 2.159 (base 2.091) | 7.314 (base 2.068) | Rejected |
| Category prior (EB shrunk) | — | 2.313 (base 2.091) | 2.153 (base 2.068) | Rejected |
| ln(chain count) + chain prior (EB shrunk) | — | 2.109 (base 2.091) | 2.086 (base 2.068) | Rejected |

**Target 2 — token odds (L2 logistic on has_token, 758 protocols; intercept +0.224).**

| Term | Fitted weight | Test 1 log-loss (5-fold CV) | Test 2 log-loss (temporal cohort) | Verdict |
| --- | --- | --- | --- | --- |
| ln(TVL) | — | 0.590 (base 0.590) | 0.674 (base 0.647) | Rejected |
| 7-day TVL momentum | −0.26 | 0.590 (base 0.591) | 0.647 (base 0.713) | Kept |
| ln(age) + quadratic + missing-age flag | +1.107 / +0.709 / −0.133 (standardized betas for ln(age), (ln(age) − 6.27)², missing-age flag separately; raw log-age slope +1.05) | 0.590 (base 0.642) | 0.647 (base 0.753) | Kept |
| Category prior (EB shrunk) | +0.89 | 0.590 (base 0.615) | 0.647 (base 0.687) | Kept |
| ln(chain count) + chain prior (EB shrunk) | — | 0.583 (base 0.590) | 0.776 (base 0.647) | Rejected |

Empirical-Bayes prior strength m = 10 for the category and chain priors (a category with n peers gets weight n/(n+10) on its own rate, 10/(n+10) on the global rate). The chain term for odds is the sharpest illustration of the both-gates rule: it improves Test 1 log-loss (0.583 vs 0.590) but fails Test 2 badly (0.776 vs 0.647), so it is rejected. The age term for valuation fails even harder on Test 2 (RMSE 7.314 vs 2.068).

## Calibration & residual diagnostics

### Target 2 — calibration by age bucket (temporal holdout)

The cure calibration on the temporal holdout (both directions pooled; the deployed plateau c = 0.791 is a snapshot-level constant). The buckets cover the 645 protocols with a recorded listed_at; the 113 undated rows sit out the temporal holdout. Each bucket shows the observed tokenization rate against the fitted curve's mean prediction, uncured and cured.

| Age bucket | n | Observed tokenized | Uncured F(t) | Cured c·F(t) |
| --- | --- | --- | --- | --- |
| 0–1y | 160 | 32.5% | 13.2% | 10.5% |
| 1–2y | 183 | 38.3% | 38.0% | 30.1% |
| 2–3y | 139 | 54.7% | 53.4% | 42.3% |
| 3y+ | 163 | 79.1% | 68.9% | 54.5% |

Mean absolute error: cured 0.167 vs uncured 0.077. The cured curve sits below the observed rate in every bucket — the cure double-counts the never-launchers — so the cure is OFF in the headline. Note the uncured curve also misses the youngest bucket by 19 points (13.2% vs 32.5% observed): the logistic curve under-fits young protocols, the same quadratic artifact behind the floored hazards of the 3 youngest rows. The ECE of 0.054 measures the has_token propensity, not the 12-month hazard: the hazard has no launch outcomes to calibrate against.

### Target 1 — per-category residual check (top 8 categories by peer count)

Out-of-fold predictions for the 128 valuation peers: median observed vs median predicted mcap/TVL, the mean out-of-fold log-residual (bias; positive means the curve under-prices the category), and the empirical 80% PI coverage in the category.

| Category | n | Median observed mcap/TVL | Median predicted mcap/TVL | OOF log-residual bias | 80% PI coverage |
| --- | --- | --- | --- | --- | --- |
| Lending | 15 | 0.132 | 0.370 | −0.59 | 67% |
| Dexs | 11 | 0.342 | 0.336 | +0.12 | 82% |
| CEX | 9 | 0.075 | 0.069 | +0.78 | 78% |
| Liquid Staking | 9 | 0.041 | 0.277 | −0.97 | 89% |
| RWA | 9 | 0.275 | 0.227 | +0.19 | 100% |
| Yield | 9 | 0.191 | 0.468 | −0.71 | 89% |
| Canonical Bridge | 8 | 0.746 | 0.187 | +0.76 | 50% |
| Basis Trading | 7 | 0.654 | 0.261 | +1.09 | 86% |

The single-feature curve cannot see category: it over-prices Lending, Liquid Staking and Yield peers (negative bias — their observed mcap/TVL sits well below the curve) and under-prices CEX, Canonical Bridge and Basis Trading peers (positive bias up to +1.09 log points). The category prior was tried for valuation and rejected by both gates (Test 1 RMSE 2.313 vs 2.091), so the bias stays as a disclosed limitation rather than a fitted term. Overall: implied out-of-sample R² 16.0%, out-of-fold median residual +0.02 log points, empirical 80% PI coverage 79.7% (102 of 128 out-of-fold predictions inside their interval).

## Huber size-curve (Target 1 comparison)

The valuation residuals are heavy-tailed (RMSE above 2 log points, Duan 12.22×), which is exactly the case Huber robust regression is built for: iteratively reweighted least squares with Huber weights w = min(1, k·s/|r|), s = 1.4826 × MAD of the residuals, k = 1.345 — a peer whose log-residual is an outlier is down-weighted, never deleted, so the curve follows the typical peer rather than the right tail. Same 128 peers, same gated term (ln(TVL)), same two gates on identical splits (same seed), fitted by Huber IRLS instead of ridge:

| Fit | Standardized ln(TVL) β | Raw equation ln(mcap/TVL) = | Test 1 RMSE | Test 2 RMSE | OOF median residual | 80% PI coverage |
| --- | --- | --- | --- | --- | --- | --- |
| Ridge (headline) | −0.925 | 6.899 − 0.474·ln(TVL) | 2.091 | 2.068 | +0.02 | 79.7% |
| Huber (k = 1.345) | −0.867 | 6.376 − 0.445·ln(TVL) | 2.091 | 2.030 | +0.04 | 79.7% |

The flatter Huber slope lifts the big-TVL rows' implied caps: recomputing from the rounded Huber equation gives USDD $60.5M (ridge $55.2M) and Veda $75.2M (ridge $67.9M). The board Huber implies is nearly the headline board (Spearman ρ 0.999, top-15 overlap 14/15, top-50 49/50, median EV $1.56M vs $1.62M, Farm rows 196 — see the Huber perturbation in "Robustness"). The headline stays ridge: Huber ties Test 1 (2.091 vs 2.091) and improves Test 2 (2.030 vs 2.068), but it was not a gated candidate — the gates select terms, not estimators — so switching the estimator on Test 2 alone would be cherry-picking. Huber is reported as a comparison, and its board as a perturbation, not adopted.

## Peer-odds discrimination (ROC-AUC)

Held-out ROC-AUC of the token-odds model, computed from the same out-of-fold predictions the log-loss and Brier scores come from — no new fits, no in-sample numbers:

| Score | Test 1 (stratified 5-fold, n = 758) | Test 2 (temporal cohorts, n = 645 dated rows) |
| --- | --- | --- |
| Propensity P(has_token) | 0.761 | 0.743 |
| Headline P(launch) (12-month hazard) | 0.607 | 0.581 |

The propensity AUC is the model's own discrimination: how well the held-out odds separate tokenized from tokenless peers. The hazard-score AUC is lower by construction — the hazard is a forward conditional probability given still tokenless at age t, so older tokenized rows score low on it (they have already launched; their remaining 12-month hazard is small) — and it is reported for completeness, not as a second discrimination claim. Neither AUC is launch prediction: the snapshot has no launch outcomes, so has_token is cross-sectional — a protocol that already has a token counts as a positive — and the AUCs measure separation on that cross-sectional label, not the ability to predict a future launch.

## Bootstrap rank ranges

Every row carries a bootstrap rank range [best, worst] (and a median rank) in the board table and its detail view: 25 replicates, one fixed seed (20261206), resampling both training sets with replacement — the 128 valuation peers and all 758 odds rows — refitting both models with the headline's gated term sets (held fixed, so the ranges measure sampling variation of the fits, not term-selection churn) and rescoring the ranked field. Summary: median range width 56 ranks, mean 62.5, widest 197 (Bittensor dTAO, #2–#199); 14 of the top 15 stay inside the top 50 in every replicate. Read the ranges as the honest error bars on exact ranks: adjacent rows' EVs differ by less than sampling noise moves them, so #8 vs #12 is noise while the top set is fairly stable. The ranges are deterministic — the same snapshot replays the same ranges — and the headline board never changes under them.

## Robustness

The headline fit never changes in this section: every row below rescores the same 226 ranked rows under one changed choice and compares against the headline board. Spearman ρ is over all 226 ranks; overlaps count shared rows in the headline top 15 / top 50.

### Target 2 refit on the 642 eligible rows

Refitting the odds model on the eligible rows only (416 tokenized + 226 ranked) instead of all 758: the 116 set-aside rows stop pulling the fitted tokenization rates down. The 18 inherited-token children are excluded from the refit (under the inheritance rule they carry has_token = 1, so the refit drops them rather than recode them against the snapshot's own field); the 98 structural rows are dropped outright.

- Base rate 64.8% (416/642) vs 54.9% headline. Kept groups: age, category prior, ln(TVL) — momentum drops out (its Test 1 margin was 0.001) and ln(TVL), previously masked by giant has_token = 0 CEXs and bridges, enters.
- Held-out log-loss 0.499 / 0.607 vs headline 0.590 / 0.647 — but the training subsets differ (642 eligible rows vs all 758), so the log-losses are not directly comparable; the cleaner comparison is the board itself.
- Spearman ρ 0.970 vs the headline board; top-15 overlap 10/15; top-50 overlap 44/50. Median EV $1.76M vs $1.62M headline (+9%); Farm rows 198 vs 196.
- Largest rank moves: Metric V1 #188 → #106, Shift DeFi #163 → #86, Nonce Capital #160 → #88, 3Jane Lending #183 → #130, Forward Industries SOL #61 → #12. The top 3 are stable; ranks #10–#15 reorder, as expected when P(launch) rises unevenly by 1–8 points.

### Perturbation table

| Perturbation | Spearman ρ | Top-15 overlap | Top-50 overlap | Median EV | Farm rows |
| --- | --- | --- | --- | --- | --- |
| Target 2 refit on 642 eligible rows | 0.970 | 10/15 | 44/50 | $1.76M | 198 |
| Huber robust regression (k = 1.345) for Target 1 valuation | 0.999 | 14/15 | 49/50 | $1.56M | 196 |
| Ridge/logistic λ = 0.25 (headline λ = 1.0) | 1.000 | 15/15 | 50/50 | $1.65M | 196 |
| Ridge/logistic λ = 4.0 (headline λ = 1.0) | 0.998 | 14/15 | 48/50 | $1.52M | 196 |
| Temporal gate split at the 50th percentile (headline 65th) | 0.911 | 13/15 | 41/50 | $3.32M | 206 |
| Temporal gate split at the 75th percentile (headline 65th) | 0.926 | 11/15 | 42/50 | $1.16M | 196 |
| Cured hazard (c = 0.791) instead of uncured | 0.958 | 12/15 | 43/50 | $1.03M | 195 |
| 7-day TVL momentum dropped from Target 2 | 0.982 | 14/15 | 45/50 | $1.75M | 196 |
| Gas tiers ×0.5 | 1.000 | 15/15 | 50/50 | $1.62M | 205 |
| Gas tiers ×2 | 1.000 | 15/15 | 50/50 | $1.62M | 191 |
| User allocation 5% (headline 7.5% midpoint) | 1.000 | 15/15 | 50/50 | $1.62M | 193 |
| User allocation 10% (headline 7.5% midpoint) | 1.000 | 15/15 | 50/50 | $1.62M | 197 |
| Duan smearing on (V_hat × 12.22) | 1.000 | 15/15 | 50/50 | $19.80M | 222 |

What the table says: the board is nearly insensitive to the L2 penalty (ρ ≥ 0.998, top-15 overlap ≥ 14/15 — λ moves a few mid-board ranks and the break-evens) and exactly insensitive to gas tiers and the allocation midpoint (ρ = 1.000 — those move break-evens and Farm counts only, never ranks). Huber barely moves the board either (ρ 0.999, top-15 overlap 14/15) — the robust fit lifts the big rows' implied caps by a few percent and almost nothing else. It is sensitive to the temporal split and to the cure, and those are the two places the headline is most fragile. At the 50th-percentile split the odds model drops the age term entirely (keeps momentum, chain, category prior), so the hazard falls back to the raw propensity and the median EV doubles to $3.32M. At the 75th-percentile split the valuation keeps no term at all (intercept only) and the median EV falls to $1.16M. The 65th-percentile headline sits between those two failure modes, which is why the split choice is stated, not hidden. Duan cannot move ranks (a uniform scale) but flips 26 of the 30 Skip rows to Farm — the verdict flip is an artefact of dividing break-evens by 12.22, not new information, which is why Duan stays a diagnostic. All numbers in this section are recomputed by the build (`audit.robustness` in `data.js`) and mirrored in the dashboard audit panel.

## Snapshot accounting

| Bucket | Rows |
| --- | --- |
| Already tokenized | 416 (128 with `mcap_usd > 0` and `tvl_usd > 0` — the valuation peers; 288 without) |
| Ranked on this board | 226 |
| Set aside — inherited-token children | 18 |
| Set aside — structural | 98 (86 custodial/peg categories: CEX 42, Bridge 24, Canonical Bridge 14, Anchor BTC 2, Decentralized BTC 2, Restaked BTC 1, Stablecoin Wrapper 1; 3 exchange-name; 7 wrapped/staked-name; 2 listed-parent) |
| **Total** | **758** |

## Honest limits

- The snapshot has no launch outcomes, so nothing here is trained on observed launches. Token odds are a cross-sectional peer propensity (or a stationary-hazard transform of it), subject to survivorship bias, cohort effects, and reverse causality: momentum is suspect because a tokenized protocol's TVL moves with its own token, and having a token can itself inflate TVL.
- The token-odds logistic trains `has_token` over all 758 rows, so the 116 set-aside rows — 18 inherited-token children and 98 structural rows — are coded `has_token = 0`, making up 116 of 342 (33.9%) of the negative observations. Coding tokenized-parent children and custody wrappers as tokenless protocols pulls down the fitted category and mature-cohort tokenization rates. This is the chosen scope of this full-snapshot fit: the logistic trains over all 758 rows, set-aside rows included, and refitting on the eligible peers only is reported as a sensitivity in "Robustness" (Spearman ρ 0.970, top-15 overlap 10/15), not adopted as the headline.
- The valuation fit is noisy: residual RMSE above 2 log points means a typical peer's market cap is mispriced by a typical factor of ~8× (e^2.09), and the 80% prediction interval on a row spans roughly two orders of magnitude. The point estimate is the log-scale point estimate, not a precise price — and it is the conditional median only if the log residuals are symmetric (out-of-fold median residual +0.02 log points, so approximately). Only 128 of the 416 tokenized peers carry a market cap, so the valuation peers are the survivors with actively tracked caps. The 128 peers are also category-mixed in a way the ranked board is not: 9 are CEX, 8 Canonical Bridge and 6 Bridge rows — categories set aside as launch candidates, whose TVL is still a legitimate value basis for the fit. The single-feature curve is also category-blind: it over-prices Lending, Liquid Staking and Yield peers and under-prices CEX, Canonical Bridge and Basis Trading peers by up to ~1 log point (see "Calibration & residual diagnostics").
- The Duan smearing factor (12.22) is the non-parametric mean of exp(residuals) — above the ~8.9 a lognormal with this RMSE implies and above the ×8.86 upper bound of every row's 80% PI — so using it as the point estimate would put every value above its own 80% interval and flip 26 of 30 Skip rows to Farm. It is reported, not used.
- The cure plateau (c = 0.791) is an empirical flattening estimated from the snapshot's own mature cohort, not a measured launch rate — and it is OFF in the headline, kept only as a sensitivity, because it fails the temporal-cohort calibration check: it scales an already-fitted curve rather than refitting it, so the cured curve sits below the observed tokenization rate in every age bucket (temporal-cohort calibration: MAE 0.167 cured vs 0.077 uncured).
- The quadratic age term makes the fitted F(t) curve U-shaped at very young ages: a 2-day-old protocol can carry a fitted tokenization share near 0.88 that collapses within a year, and the 3 youngest ranked rows have negative hazards floored at 0.01 (see Target 2). The hazard is a stationary transform of a cross-sectional fit, not a measured launch rate.
- The structural and inheritance buckets are rule-based judgments, not ground truth (snapshot-derived tests plus one disclosed hand-coded brand list): a genuine pre-token governance protocol sitting in a structural category (or sharing a brand token with a tokenized sibling) is set aside by design. The two watchlist rows a set-aside rule would have caught (Saturn #43, Mezo Earn #56) stay ranked under a visible "kept for coverage" badge, and the count of watchlist rows in the top 50 is coverage, not validation.
- Farm yields assume a 5–10% user allocation of the implied market cap and design-spec gas tiers, and are a proxy for comparing farms, not a promise of any payout. Net-per-hour figures use the 7.5% midpoint of the allocation range. The "Clears gas below $25k" class is a gas break-even test only, not a profitability claim; gas is priced on the cheapest listed chain, which assumes the farmable vaults actually live there.

## Visuals

The board as the dashboard renders it, and the two fitted curves — all rendered from this build's own numbers. The plots are deterministic SVG, regenerated by `node tools/plots.mjs` from the sealed snapshot (`plots/`); the board screenshot is captured from the built dashboard (`screenshots/1-board.png`).

![Board — the ranked 226, top of the page](screenshots/1-board.png)

![Target 1 — fitted power law, 128 valuation peers](plots/fitted-power-law.svg)

![Target 2 — cumulative tokenization by age F(t)](plots/hazard-by-age.svg)

The power-law plot shows the 128 valuation peers (observed mcap/TVL against TVL, log-log) with the fitted ridge line: ln(mcap/TVL) = −1.496 − 0.925·z(ln TVL). The scatter around the line is the point — residual RMSE 2.09 log points, implied R² 16.0%. The hazard plot shows the fitted cumulative tokenization curve F(t) for the median-ranked row (Tessera V, all other features held at its values) against the observed tokenization rate per age bucket over the 645 protocols with a recorded listed_at (32.5% at 0–1y, 38.3% at 1–2y, 54.7% at 2–3y, 79.1% at 3y+). The curve's dip at young ages is the quadratic age term's U-shape, disclosed in Target 2 — not smoothed away.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
node --test tests/*.test.mjs
```

Requires Node ≥ 22.18.

`main.ts` reads the snapshot, fits both models, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, writes the set-aside list into `dashboard/set-aside.md` (every set-aside row, ranked by its fitted P(launch), with a cured-sensitivity column), and writes `dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. Two runs on the same snapshot produce byte-identical outputs (fixed-seed folds, no wall-clock, no unseeded randomness anywhere in scoring — the bootstrap rank ranges use the fixed seed 20261206). Determinism is verified two ways: by rebuilding under two time zones (America/New_York, Asia/Tokyo) and confirming byte-identical outputs, and by code inspection — the model reads no wall clock (`Date.now()` and no-argument `new Date()` appear nowhere in the scoring path; the only date construction takes explicit milliseconds from the snapshot's frozen `as_of`).

## Layout

- `main.ts` — the entry program (Node 22, standard library only)
- `lib/model.ts` — the strict token rule, the ridge/logistic fits, dual out-of-sample gating, farm plans, board assembly, robustness sensitivities, the Huber robust comparison, held-out ROC-AUCs and bootstrap rank ranges
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js` (renders with no network)
- `screenshots/` — board, detail view, filtered view, captured from this build
- `plots/` — fitted power-law and hazard-by-age curves, deterministic SVG rendered by `tools/plots.mjs` from the sealed snapshot
- `tools/plots.mjs` — the plot renderer (Node 22, standard library only; `node tools/plots.mjs --input <snapshot.json>`)
- `tests/` — model, build, dashboard, determinism and README-figures suites; the demo fixture in `tests/fixtures/` stands in for the sealed snapshot when it is not resolvable
- `CHANGELOG.md` — version history (v3–v8)
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
