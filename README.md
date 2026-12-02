# Mindful Lens — Token Launch Radar (DefiLlama snapshot, 14 Nov 2026)
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token under the strict token rule below. Of those 342, 226 are ranked here — the house's 40-protocol watchlist included, as a floor and not a ceiling — by a Peer-Median Implied EV: the probability that the protocol launches a token of its own, times the conditional median peer market cap that token would plausibly carry if it did. The other 116 recordsNoToken rows are set aside into two audited buckets, never ranked as fresh launches and never deleted: 18 children that inherit an existing token from a tokenized parent brand in the same snapshot, and 98 structural rows — 86 in custodial/peg categories (CEX, Bridge, Canonical Bridge, Restaked BTC, Anchor BTC, Decentralized BTC, Stablecoin Wrapper), 3 exchange products and 7 wrapped/staked derivative names under the brief's own product tests, and 2 rows whose brand belongs to a publicly listed parent (Figure Markets). Every set-aside row is shown in full on the dashboard and in `dashboard/set-aside.md` (written by the build into the output directory), ranked by the P(launch) it would have carried, with the rule and reason per row. It is the entry's own model output, not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

Submission title: **Mindful Lens: value & odds terms kept only if they pass two out-of-sample gates; integrity strip; costed farm verdicts on 226 rows; 758/758 accounted for; 40/40 watchlist ranked**.

## Integrity strip

The dashboard header carries a one-line integrity strip, computed from the same data the page renders (labelled "Accounting" on the page): 758 protocols in the snapshot = 416 already tokenized (the peer record — 128 with market caps fit the valuation) + 226 ranked on this board + 116 set aside (18 inherited-token, 98 structural), each set-aside row shown with its reason. The strip prints an explicit mismatch warning instead of a false sum if the parts ever stop adding up. It is an accounting check: a sum proves the accounting, not the classification. The checks it stands on:

- 758 = 416 + 226 + 116 — every protocol accounted for, nothing silently dropped.
- 0 tokenized rows ranked; 0 rows with identifiers null but `mcap_usd > 0` (mcap anomalies).
- 40/40 watchlist protocols on the board; 0 watchlist protocols already tokenized.
- Deterministic rebuilds (fixed-seed folds, no wall-clock, no unseeded randomness anywhere in scoring) — see "Run it" for the verification.

## The board, as fitted

The top 15 ranked rows include 9 watchlist rows. Most are genuine pre-token candidates — Veda (#2, $11.5M), RocketSwap Anubis V2 (#3, $10.7M) — but two watchlist rows the fitted model itself ranks at the top are model blind spots, not launch candidates: USDD (#1, $13.9M, a CDP stablecoin) and Bittensor dTAO (#5, $9.2M, a subnet mechanism of already-tokenized TAO). Neither trips any set-aside rule, and the watchlist gate only requires all 40 watchlist slugs to be present in `board.json` — it does not set their rank. The model's rules have no test for a live stablecoin in CDP or an L1-ecosystem sub-protocol, so those two stay ranked: a disclosed blind spot, badged "Disclosed limitation" on the board, not a gate mandate. Three non-watchlist rows a reader might expect near the top do not rank: Coinbase Wrapped Staked ETH and both Figure Markets rows sit in the set-aside table with their reasons.

| Rank | Protocol | Category | Watchlist | TVL | P(launch) uncured (cured) | Conditional median mcap (80% PI) | Peer-Median Implied EV | Break-even capital | Farm verdict |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | USDD | CDP | yes | $1,055.8M | 25.2% (17.4%) | $55.2M ($3.7M–$488.8M) | $13.9M | $6,820 | Farm |
| 2 | Veda | Onchain Capital Allocator | yes | $1,563.4M | 16.9% (12.5%) | $67.9M ($4.5M–$600.9M) | $11.5M | $12,277 | Farm |
| 3 | RocketSwap Anubis V2 | Dexs | — | $350.3M | 34.7% (23.8%) | $30.9M ($2.1M–$273.6M) | $10.7M | $2,940 | Farm |
| 4 | Liquid Collective | Liquid Staking | — | $545.6M | 26.8% (15.0%) | $39.0M ($2.6M–$345.4M) | $10.5M | $225,485 | Skip |
| 5 | Bittensor dTAO | Dexs | yes | $376.0M | 28.5% (18.8%) | $32.1M ($2.1M–$284.0M) | $9.2M | $3,694 | Farm |
| 6 | CIAN Yield Layer | Yield Aggregator | — | $280.3M | 28.4% (18.2%) | $27.5M ($1.8M–$243.3M) | $7.8M | $3,224 | Farm |
| 7 | BitFi Basis | Basis Trading | — | $214.9M | 31.8% (19.6%) | $23.9M ($1.6M–$211.6M) | $7.6M | $2,539 | Farm |
| 8 | Curvance | Lending | yes | $136.3M | 39.8% (23.5%) | $18.8M ($1.3M–$166.6M) | $7.5M | $1,636 | Farm |
| 9 | b14g | Restaking | yes | $173.9M | 34.2% (18.8%) | $21.4M ($1.4M–$189.3M) | $7.3M | $2,137 | Farm |
| 10 | OnRe | RWA | yes | $308.9M | 24.3% (17.3%) | $28.9M ($1.9M–$256.1M) | $7.0M | $316 | Farm |
| 11 | Defi Saver Asset Management | CDP Manager | — | $276.4M | 25.5% (9.1%) | $27.3M ($1.8M–$241.5M) | $7.0M | $3,572 | Farm |
| 12 | Symbiotic | Collateral Markets | yes | $253.9M | 26.6% (16.8%) | $26.1M ($1.7M–$231.0M) | $6.9M | $158,160 | Skip |
| 13 | Polymarket International | Prediction Market | — | $320.2M | 23.3% (11.2%) | $29.5M ($2.0M–$261.0M) | $6.9M | $4,192 | Farm |
| 14 | Tydro | Lending | yes | $111.3M | 40.6% (22.6%) | $16.9M ($1.1M–$149.7M) | $6.9M | $1,458 | Farm |
| 15 | OpenTrade | RWA | yes | $241.5M | 25.7% (17.3%) | $25.4M ($1.7M–$225.0M) | $6.5M | $3,327 | Farm |

No CEX, bridge or peg row sits in the top 15 besides USDD. The median row carries $1.6M of Peer-Median Implied EV; the smallest, $35,938. Liquid Collective at #4 is flagged Low Capital Efficiency — one of two top-15 rows so flagged (the other is Symbiotic #12). 27 of the 40 watchlist protocols sit in the top 50: that count is reported as a neutral coverage fact, not as evidence of model quality, because watchlist rows are exempt from both set-aside rules — though only two watchlist rows on the board (Saturn #43 and Mezo Earn #56) are ranked only because of that exemption. The wrapped/staked test catches rows named after the receipt token itself; a brand-named liquid-staking protocol ranks, because any governance token would be issued by the brand — nine rows named "<provider> Staked SOL" are set aside in total (seven by the wrapped/staked product-name test, plus Bybit Staked SOL by the exchange-name test and Binance Staked SOL by brand inheritance) while Liquid Collective (#4) ranks.

## Farm verdicts

Every ranked row carries a costed farm verdict, built from its own fitted numbers. Two classes, adding to 226:

| Verdict | Rule | Rows |
| --- | --- | --- |
| Worth farming at small size | Break-even capital ≤ $25,000 | 196 |
| Low Capital Efficiency / Skip for Small Size | Break-even capital > $25,000 | 30 |

The "Farm" class is a gas break-even test only, not a profitability claim: it counts gas against the median-case yield and ignores operator time, and gas is priced on the cheapest chain in the protocol's `chains` field, which assumes the farmable vaults actually live on that chain. The "Farm" verdict on the two Disclosed-limitation rows (USDD #1, Bittensor dTAO #5) is mechanical, not a recommendation — the class fires wherever break-even ≤ $25,000, including rows the model itself flags as blind spots.

6 of the 30 Low Capital Efficiency rows are watchlist rows. The break-even capital is where a year of median-case yield covers a year of gas: median-case yield = P(launch) × 7.5% × V_hat ÷ TVL, where 7.5% is the midpoint of the 5–10% user-allocation assumption range (the range is a design assumption, not read from the snapshot; the break-even uses its midpoint). A year of activity is priced at 27 transactions (3 setup + 2 a month) on the cheapest chain in the protocol's `chains` field, at design-spec gas tiers (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25 — assumptions, not snapshot data). Net value per operator hour at a reference capital C is (C × median-case yield − gas per year) ÷ annual hours, with annual hours = setup minutes ÷ 60 + 52 × weekly minutes ÷ 60. Steps are category-driven (see the archetype map in "Farm plans" below), with a scale step that branches on chain count and TVL maturity, setup minutes, weekly maintenance minutes, and explicit exit triggers.

Worked examples (all figures from the build):

| Protocol | Chain (gas/tx) | Gas/year | Setup + weekly | Hours/year | Yield (5–10% range, midpoint) | Break-even | Net $/hr at $10k | Net $/hr at $25k |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Veda #2 | Ink ($0.25) | $6.75 | 20 min + 5 min/wk | 4.67 | 3.7–7.3 bps (mid 5.5) | $12,277 | −$0.27 | +$1.50 |
| Curvance #8 | Monad ($0.25) | $6.75 | 25 min + 10 min/wk | 9.08 | 27.5–55.0 bps (mid 41.3) | $1,636 | +$3.80 | +$10.61 |
| Liquid Collective #4 | Ethereum ($12) | $324 | 20 min + 5 min/wk | 4.67 | 9.6–19.2 bps (mid 14.4) | $225,485 | −$66.35 | −$61.73 |

Read Veda honestly: at $10,000 the median case gives $5.50 a year against $6.75 of gas — it only pays above its $12,277 break-even, where net per hour is ~$0.00 by construction. Curvance clears gas at small size ($41.27 in the median case at $10,000). Liquid Collective is the Skip case: even at $25,000 the median case gives $35.92 against $324 of gas, so a small farm loses ~$62 per operator hour — only whale-scale capital past $225,485 breaks even.

## The model

Two regressions fitted from the snapshot itself, under two out-of-sample gates (see "Term gating"). No protocol name or slug enters either fitted model. Names are read only by the eligibility rules that move rows to the set-aside table (brand inheritance, the brief's exchange-name and wrapped/staked tests, a one-brand listed-parent list); every moved row is shown with its rule. The one external fact in the eligibility rules is the listed-parent list (Figure Markets → Figure Technologies, a listed company), disclosed as such.

```text
implied_value_usd = max(1, round(P_launch x V_hat))

V_hat     = TVL x exp(ridge(ln(mcap_usd / TVL)))   [conditional median estimate]
P_launch  = 12-month conditional launch hazard, UNCURED (plateau c = 1),
            or the logistic peer-set propensity when the age term fails;
            the cure/plateau hazard is shown only as a sensitivity column,
            because it fails the temporal-cohort calibration check (see Target 2)
```

- **The strict token rule (runs before any modelling)** — TOKENIZED if `gecko_id` is a real (non-placeholder) value, or `symbol` is a real value, or `mcap_usd > 0`. PRE_TOKEN only when all three are negative. A row with identifiers null but `mcap_usd > 0` is a snapshot anomaly: it counts as tokenized and is flagged in the audit panel. On this snapshot there are 0 such anomalies, and 0 of the 40 watchlist protocols record a token — all 40 sit in the ranked board. Tokenized watchlist protocols, if any existed, would go to a separate "Already Tokenized" section with P(launch) = 0, never ranked above a pre-token row.
- **Set-asides before scoring (snapshot-internal rules, one disclosed brand list).** Two groups of recordsNoToken rows are set aside into audited dashboard buckets instead of being ranked: (i) **inherited-token children** — a row whose distinctive leading brand token (document frequency ≤ 10 across the snapshot's slug/name tokens) is also the leading token of a tokenized row in the same snapshot inherits existing-token status (18 rows on this snapshot, e.g. the Binance-staked children under the tokenized Binance row; all 18 reason strings were hand-checked against the snapshot — every one is a genuine brand relationship, no coincidental shared first token); (ii) **structural rows** — non-watchlist rows tripping one of four tests (98 rows): the category column marking them custodial or peg/wrapper (CEX, Bridge, Canonical Bridge, Restaked BTC, Anchor BTC, Decentralized BTC, Stablecoin Wrapper — 86 rows); the brief's own exchange-name test — a name beginning with one of the eight exchange names RULES.txt names is that exchange's own product (3 rows: Coinbase Wrapped Staked ETH, Bybit Staked SOL, Bitget SOL); the brief's own product-name test — a name carrying the whole word "wrapped" or "staked" declares the product itself a wrapped/staked claim on an asset that already trades (7 rows, all "<provider> Staked SOL" liquid-staking claims); and a hand-coded listed-parent brand list — a brand whose parent company is publicly listed would issue any token as the listed parent's instrument (2 rows: Figure Markets Prime and Figure Markets Exchange, brand of Figure Technologies). The set-aside reason is the row's basis — pass-through deposits or custody, a derivative claim on a traded asset, or a listed parent's product, none of them a valid value basis for peer-TVL valuation — never a claim the row will never launch. Liquid Staking, Liquid Restaking and Cross Chain Bridge categories rank on the board, because those categories hold genuine pre-token launch candidates; a row in them is set aside only when its own name or brand trips a test, never by category alone. Bridge (custodial/canonical lock-and-mint wrappers on DefiLlama) is set aside as pass-through collateral, whereas Cross Chain Bridge (independent messaging/liquidity networks) stays eligible — the pre-token Bridge rows on this snapshot are custody/wrapped pass-through, verified row by row (e.g. WBTC $7.9B, coinbase-bridge $7.2B, binance-bitcoin $4.7B, usdt0 $3.6B). The structural tests are hand-coded rules: they never went through the K-fold and temporal-cohort gates, and the audit panel says so. Watchlist rows are exempt from both set-asides — the gate requires every watchlist protocol among the board's rows — so every pre-token watchlist protocol stays ranked, and the two watchlist rows a set-aside rule would have caught (Saturn #43, Stablecoin Wrapper; Mezo Earn #56, whose brand token Mezo is carried by the tokenized mezo-bridge row) carry a visible "kept for coverage" badge on the board instead of the exemption staying silent. Every set-aside row is scored with the same fitted models and shown with its P(launch), ranked by it, on the dashboard and in `dashboard/set-aside.md`.
- **Target 1 — valuation.** Ridge regression (L2, λ = 1.0, fixed, not tuned) on `y = ln(mcap_usd / tvl_usd)` over the 128 tokenized peers with `mcap_usd > 0`. The output is a **peer-implied circulating market cap**, never an FDV: the snapshot carries `mcap_usd`, not FDV, and no FDV/MCap multiplier is invented. The fitted equation, in raw units, is ln(mcap/TVL) = 6.899 − 0.474·ln(TVL) — that is, mcap ≈ e^6.899 · TVL^0.526 (standardized ln(TVL) coefficient −0.925; intercept −1.496, the mean ln(mcap/TVL) of the 128 peers). Recomputing from the rounded equation gives USDD $55.3M and Veda $68.0M, within 0.2% of the table's $55.2M and $67.9M; the table uses the full-precision fit. The point estimate uses the median `exp(ŷ)` — exp of a log-scale fit is the conditional median under log-normal residuals; the Duan smearing factor (12.22 on this snapshot, driven by a residual RMSE above 2 log points) is reported as a diagnostic only — homoscedastic Duan smearing is omitted from levels for outlier robustness and leaves all board EV ranks unchanged (though multiplying V_hat by 12.22 would lower gas break-even thresholds proportionally) — and every row carries an 80% prediction interval from out-of-fold residuals. Of the 416 tokenized rows, 128 carry `mcap_usd > 0` and `tvl_usd > 0`; the other 288 have null/zero `mcap_usd` in the snapshot and are excluded from valuation training — survivorship toward actively tracked CoinGecko caps (see "Honest limits").
- **Target 2 — token odds.** L2 logistic regression (λ = 1.0, fixed, not tuned) on `has_token` over all 758 protocols. The fitted curve is a current-status survival curve: under an explicit stationarity assumption (newer cohorts follow the same age-tokenization curve as older ones — stated as an assumption, not ground truth), the 12-month conditional launch hazard for a protocol still tokenless at age t is `(F(t+365) − F(t)) / (1 − F(t))`. P(launch) means the probability of launching within 365 days, given still tokenless, **uncured** (cure shown as sensitivity). The cure/plateau scaling — cumulative incidence flattened near an empirical plateau c = 0.791, the tokenization rate of the 163 protocols older than 3 years (129 tokenized) — is OFF in the headline. It was switched off because it fails the temporal-cohort calibration check: F(t) already estimates the observed share tokenized by age, never-launchers included, so scaling by c double-counts the never-launchers, and the cured curve sits below the observed tokenization rate in every age bucket (temporal-cohort calibration: mean absolute error 0.167 cured vs 0.077 uncured; 10.5% vs 32.5% observed at 0–1y, 54.5% vs 79.1% at 3y+). The cure is a post-fit scaling of an already-fitted curve, not a fitted term, so it is judged on this calibration comparison rather than the two-gate term rule in "Term gating". The cured hazard is kept only as a disclosed sensitivity column (`p_launch_cured`), with that calibration table in the audit panel as the reason. The cure is applied the same way at every age in the sensitivity — the 1095-day threshold feeds only the plateau estimate, so there is no step at 3 years — and the sensitivity values are Curvance 23.5% (headline 39.8%), USDD 17.4% (headline 25.2%), WBTC 10.7% (headline 24.1%, set aside). A null `listed_at` marks a legacy protocol listed before listing dates were recorded, so it is imputed to the snapshot's earliest recorded listing date (2021-10-20, 1,851 days before the snapshot, about 5.1 years), never to the median age. If the age term fails its out-of-sample gates or has a non-positive raw log-age slope (the linear term only — the quadratic is not part of this check), the model falls back to the logistic peer-set propensity `P(has_token = 1 | X)` and reports that choice; the propensity's out-of-fold calibration error is 0.054 (expected calibration error, 10 bins). On this snapshot the age term survives with a positive slope (+1.05 in raw log-age units), so the hazard is used.
- **Term gating — the dual out-of-sample gates.** Candidate terms, all computed strictly from the ten snapshot fields (slug and name are never features): `ln(TVL)`; signed-log 7-day change, winsorized; `ln(age)` + quadratic + missing-age flag; category prior (Empirical-Bayes shrunk); `ln(chain count)` + chain prior (Empirical-Bayes shrunk). The baseline is the intercept-only model. Terms are selected by sequential forward selection from that baseline: each candidate term is added to the current kept set and kept **only** if adding it improves out-of-sample error on **both** out-of-sample gates: Test 1, stratified 5-fold CV; Test 2, a temporal cohort holdout (splits by `listed_at` at the 65th percentile — 2025-07-16 on the full 758-row snapshot, 2024-10-29 on the 128 valuation peers; each fit recomputes its own cut from its training rows — fit the older 65%, test the newer 35%, and the reverse, pooled into one metric). Test 2 is deliberately not a grouped holdout by category or chain: a grouped holdout mechanically kills category and chain features, because categories left out of training have no training examples and revert to the global prior. All preprocessing (winsorization caps, medians, EB priors, standardization) is fitted strictly inside each training fold. Terms that fail either test get weight 0 and are shown as rejected in the audit panel. The Gates table below reports the final kept set as an ablation: for kept terms the "base" column is the final model without that term (leave-one-out); for rejected terms the reported metric is the final kept set with the term added (add-one-in) and "base" is the final kept set. Selection itself ran as sequential forward selection from the intercept-only baseline, so a rejected term's row shows the add-one-in result against the final set, not the step at which it was tried. The two-gate rule applies to fitted terms; the cure plateau in Target 2 is a post-fit scaling and is judged separately, on temporal-cohort calibration.
- **What the gates kept on this snapshot.** Valuation kept only `ln(TVL)`: out-of-sample RMSE 2.091 / 2.068 (test 1 / test 2) vs the intercept-only baseline 2.281 / 2.209. Momentum, age, category prior and chain prior were all rejected for valuation — the 128-peer training set does not support them out-of-sample, and the audit panel says so. Token odds kept momentum, age and the category prior: out-of-sample log-loss 0.590 / 0.647 vs baseline 0.688 / 0.816, Brier 0.199 / 0.214 vs 0.248 / 0.309, out-of-fold calibration error (ECE) 0.054. Momentum's Test 1 gain is marginal (log-loss 0.590 vs 0.591 without it); it passes both gates — marginally on Test 1, substantively on Test 2 (0.647 vs 0.713). `ln(TVL)` and the chain term were rejected for odds.
- **Composite and transparency.** Implied value = P(launch) × peer-implied market cap, labelled **Peer-Median Implied EV (P(launch) × conditional median peer mcap)**, never FDV and never unqualified "expected value". Every protocol's detail view shows its inputs from the ten fields, term-by-term log/log-odds contributions, its three nearest tokenized peers (same category first, with real `mcap_usd` and mcap/TVL), and the full ablation table of kept vs rejected terms.
- **Farm plans.** Each plan is costed from the row's own fitted numbers: gas on the cheapest chain in the protocol's `chains` field (Ethereum L1 ~$12/tx, Bitcoin ~$2, Solana ~$0.02, other L2s/alt-L1s ~$0.25), a year of activity priced at 3 setup transactions + 2 a month (27 transactions a year), a yield proxy of P × (5–10% user allocation of V_hat) / TVL with the break-even computed at the 7.5% midpoint, and a break-even capital where median-case yield covers a year of gas. Farms past $25,000 break-even are marked **Low Capital Efficiency / Skip for Small Size** (30 of 226 rows) instead of being sold as opportunities. Steps are mapped by category archetype — perps (Derivatives, Interest Rate Derivatives); concentrated liquidity (Dexs); lending (Lending, Uncollateralized Lending, Collateral Markets); CDP (CDP, CDP Manager, Dual-Token Stablecoin); vaults (Yield, Yield Aggregator, Liquidity Manager, Options Vault, Liquid Staking, Restaking, Liquid Restaking, Staking Pool, Basis Trading, Indexes, Farm, Leveraged Farming, Governance Incentives); curators (Risk Curators, Onchain Capital Allocator); RWA; bridges (Bridge, Cross Chain Bridge, Canonical Bridge, Chain); custodial venues (CEX, CeDeFi); pass-through (Stablecoin Wrapper, Decentralized BTC, Restaked BTC, Anchor BTC); anything else falls back to a generic playbook — with a scale step that branches on chain count and TVL maturity, setup minutes, weekly maintenance minutes, and explicit exit triggers.

## Gates table

Every candidate term, its fitted weight (standardized β; λ = 1.0 for both fits), both gate metrics, and the verdict. For kept terms the Test 1 / Test 2 columns are the full-model metrics and "base" is the model without that term; for rejected terms the columns are the model with the term added to the final kept set and "base" is the final kept set. A term is kept only if it improves both gates.

**Target 1 — valuation (ridge on ln(mcap/TVL), 128 peers; intercept −1.50).**

| Term | Fitted weight | Test 1 RMSE (5-fold CV) | Test 2 RMSE (temporal cohort) | Verdict |
| --- | --- | --- | --- | --- |
| ln(TVL) | −0.92 | 2.091 (base 2.281) | 2.068 (base 2.209) | Kept |
| 7-day TVL momentum | — | 2.121 (base 2.091) | 2.072 (base 2.068) | Rejected |
| ln(age) + quadratic + missing-age flag | — | 2.159 (base 2.091) | 7.314 (base 2.068) | Rejected |
| Category prior (EB shrunk) | — | 2.313 (base 2.091) | 2.153 (base 2.068) | Rejected |
| ln(chain count) + chain prior (EB shrunk) | — | 2.109 (base 2.091) | 2.086 (base 2.068) | Rejected |

**Target 2 — token odds (L2 logistic on has_token, 758 protocols).**

| Term | Fitted weight | Test 1 log-loss (5-fold CV) | Test 2 log-loss (temporal cohort) | Verdict |
| --- | --- | --- | --- | --- |
| ln(TVL) | — | 0.590 (base 0.590) | 0.674 (base 0.647) | Rejected |
| 7-day TVL momentum | −0.26 | 0.590 (base 0.591) | 0.647 (base 0.713) | Kept |
| ln(age) + quadratic + missing-age flag | +1.68 (sum of the group's three standardized betas, not a single slope; raw log-age slope +1.05) | 0.590 (base 0.642) | 0.647 (base 0.753) | Kept |
| Category prior (EB shrunk) | +0.89 | 0.590 (base 0.615) | 0.647 (base 0.687) | Kept |
| ln(chain count) + chain prior (EB shrunk) | — | 0.583 (base 0.590) | 0.776 (base 0.647) | Rejected |

The chain term for odds is the sharpest illustration of the both-gates rule: it improves Test 1 log-loss (0.583 vs 0.590) but fails Test 2 badly (0.776 vs 0.647), so it is rejected. The age term for valuation fails even harder on Test 2 (RMSE 7.314 vs 2.068).

## Snapshot accounting

| Bucket | Rows |
| --- | --- |
| Already tokenized | 416 (128 with `mcap_usd > 0` — the valuation peers; 288 with null/zero mcap) |
| Ranked on this board | 226 |
| Set aside — inherited-token children | 18 |
| Set aside — structural | 98 (86 custodial/peg categories: CEX 42, Bridge 24, Canonical Bridge 14, Anchor BTC 2, Decentralized BTC 2, Restaked BTC 1, Stablecoin Wrapper 1; 3 exchange-name; 7 wrapped/staked-name; 2 listed-parent) |
| **Total** | **758** |

## Honest limits

- The snapshot has no launch outcomes, so nothing here is trained on observed launches. Token odds are a cross-sectional peer propensity (or a stationary-hazard transform of it), subject to survivorship bias, cohort effects, and reverse causality: momentum is suspect because a tokenized protocol's TVL moves with its own token, and having a token can itself inflate TVL.
- The token-odds logistic trains `has_token` over all 758 rows, so the 116 set-aside rows — 18 inherited-token children and 98 structural rows — are coded `has_token = 0`, making up 116 of 342 (33.9%) of the negative observations. Coding tokenized-parent children and custody wrappers as tokenless protocols pulls down the fitted category and mature-cohort tokenization rates. This is the chosen scope of this full-snapshot fit: the logistic trains over all 758 rows, set-aside rows included, and refitting on the eligible peers only would be a different model.
- The valuation fit is noisy: residual RMSE above 2 log points means a typical peer's market cap is mispriced several-fold, and the 80% prediction interval on a row spans roughly two orders of magnitude. The median estimate is the honest centre of that uncertainty, not a precise price. Only 128 of the 416 tokenized peers carry a market cap, so the valuation peers are the survivors with actively tracked caps.
- The Duan smearing factor (12.22) is the lognormal tail of those residuals; using it as the point estimate would inflate every value twelve-fold from the tail, so it is reported, not used.
- The cure plateau (c = 0.791) is an empirical flattening estimated from the snapshot's own mature cohort, not a measured launch rate — and it is OFF in the headline, kept only as a sensitivity, because it fails the temporal-cohort calibration check: it scales an already-fitted curve rather than refitting it, so the cured curve sits below the observed tokenization rate in every age bucket (temporal-cohort calibration: MAE 0.167 cured vs 0.077 uncured).
- The structural and inheritance buckets are rule-based judgments, not ground truth (snapshot-derived tests plus one disclosed hand-coded brand list): a genuine pre-token governance protocol sitting in a structural category (or sharing a brand token with a tokenized sibling) is set aside by design. The two watchlist rows a set-aside rule would have caught (Saturn #43, Mezo Earn #56) stay ranked under a visible "kept for coverage" badge, and the count of watchlist rows in the top 50 is coverage, not validation.
- Farm yields assume a 5–10% user allocation of the implied market cap and design-spec gas tiers, and are a proxy for comparing farms, not a promise of any payout. Net-per-hour figures use the 7.5% midpoint of the allocation range. The "Farm" class is a gas break-even test only, not a profitability claim; gas is priced on the cheapest listed chain, which assumes the farmable vaults actually live there.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>
node --test tests/*.test.mjs
```

Requires Node ≥ 22.18.

`main.ts` reads the snapshot, fits both models, writes `board.json`, `data.js`, copies `dashboard/` and `screenshots/`, writes the set-aside list into `dashboard/set-aside.md` (every set-aside row, ranked by its fitted P(launch), with a cured-sensitivity column), and writes `dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. Two runs on the same snapshot produce byte-identical outputs (fixed-seed folds, no wall-clock, no unseeded randomness anywhere in scoring). Determinism is verified two ways: by rebuilding under two time zones (America/New_York, Asia/Tokyo) and confirming byte-identical outputs, and by code inspection — the model reads no wall clock (`Date.now()` and no-argument `new Date()` appear nowhere in the scoring path; the only date construction takes explicit milliseconds from the snapshot's frozen `as_of`).

## Layout

- `main.ts` — the entry program (Node 22, standard library only)
- `lib/model.ts` — the strict token rule, the ridge/logistic fits, dual out-of-sample gating, farm plans, board assembly
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js` (renders with no network)
- `screenshots/` — board, detail view, filtered view, captured from this build
- `tests/` — model, build, dashboard, determinism and README-figures suites; the demo fixture in `tests/fixtures/` stands in for the sealed snapshot when it is not resolvable
- `CHANGELOG.md` — version history (v3–v7)
- `vendor/makefun-board.ts` — the kit's dossier library, byte for byte
