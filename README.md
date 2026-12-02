# token-launch-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token (both their CoinGecko id and ticker are null). This program ranks all 342 — the house's 40-protocol watchlist included, as a floor and not a ceiling, and no row is ever deleted — by an expected value: the probability that the protocol launches a token of its own, times what that token would plausibly be worth if it did. It is the entry's own model output (version 2), not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

## The model (v2)

Version 1 multiplied TVL by a category prior and implicitly set P(launch) = 1.0 for everything. Its top 5 was Sentora Curator, Steakhouse Financial, Gauntlet (three B2B risk curators), Veda and USDD — protocols whose TVL is other people's money under management, or an issuer whose token already operates in everything but the snapshot's record. Version 2 separates the two questions a launch radar actually asks:

```
implied_value_usd = max(1, round(P_launch x FDV_if_launched))

FDV_if_launched = FDV_tvl x M_econ x M_mom x M_age x M_chain
FDV_tvl         = anchor[cat] x $100M x (effective_TVL / $100M) ^ beta[cat]
effective_TVL   = max(TVL x haircut[cat], $500K)
P_launch        = clamp(P_cat x f_entity x f_age_hazard, 0.01, 0.95)
```

- **The category kernel** — one row per DefiLlama category (41 in the field; anything unlisted, and a null category, uses the default row of haircut 0.80 / anchor 0.60 / beta 0.72 / P 0.35). The *haircut* prices only the protocol's own fee-bearing base: a risk curator's TVL is clients' money, so Risk Curators haircut to 0.25 with anchor 0.22 and a base launch rate of 0.15; a CEX row is a custodial balance (0.10 / 0.05 / 0.02). The bridge classes (Bridge, Cross Chain Bridge, Canonical Bridge) haircut to 0.35 since v2.2: bridge TVL is custodial pass-through of other chains' assets earning no protocol-owned carry, so it slots between Risk Curators (0.25) and Yield wrappers (0.55) — their anchors, betas and base launch rates are unchanged. At the other end, Derivatives (1.00 / 2.20 / 0.68 / 0.62) and Dexs (1.00 / 1.05 / 0.70 / 0.48) are priced as the independent, fee-owning launch candidates they are. Calibration checkpoints for the default kernel row — FDV-from-TVL at headline TVL of $5M / $25M / $100M / $500M / $2B is $5.9M / $18.8M / $51.1M / $162.8M / $441.7M, an FDV/TVL of 1.18 / 0.75 / 0.51 / 0.33 / 0.22: sub-linear everywhere, so scale is rewarded but never capitalised one-for-one. (For Derivatives the same checkpoints are $28.7M / $85.7M / $220.0M / $657.2M / $1,687.0M.)
- **M_econ** — a fee/revenue blend, and the model's honest limit. The code annualizes fees where a record carries them, prices them at a category multiple (18x derivatives, 15x lending, 12x spot DEX/bridge, 10x else), winsorizes the result into [0.35x, 6x] of FDV_tvl and geometric-blends it in (w = 0.65 derivatives/DEX, 0.45 lending, 0.30 yield/staking/CDP). **The sealed snapshot carries no fee, revenue or volume fields at all, so the blend never runs on this data** — what runs is its documented fallback: a 0.92 data-completeness discount for the flow categories (Derivatives, Interest Rate Derivatives, Dexs, Lending, OTC Marketplace, Prediction Market) whose value is mostly fee flow the snapshot cannot see, and 1.00 elsewhere. No fee number is invented anywhere.
- **M_mom** — winsorized momentum from the 7-day TVL change (the snapshot has no 30-day field): the raw move, in per-cent units, is clamped to [-40%, +150%] and passed through asinh, landing in [0.74, 1.42]. The snapshot's wildest week (+4,448.5%) is worth the same as +150%; the median protocol's -6.8% week costs it about 3%.
- **M_age** — an inverted U on FDV: a two-month ramp (0.55 to 1.00), a gentle hump to two years, then decay to 0.40 past five years — a protocol silent for five years is telling the market something. The decay past five years is continuous (the linear slope runs on to the 0.40 floor at about 63 months, no step at the 60-month mark). An unrecorded listing date (24 rows) is treated as 12 months and flagged as such.
- **M_chain** — per-chain weights (Base/Hyperliquid/Monad class 1.22; Ethereum/Solana class 1.05; the older L2s 0.92; Tron/Binance class 0.60; unmapped 0.95), averaged simply over the protocol's chains — the snapshot lists chain names with no TVL shares, so no weighted average is pretended — times a breadth bonus of 4% per extra chain, capped at three.
- **P_launch** — the category's base rate, times an *entity factor*, times an age hazard `exp(-max(0, months-30)/36)`. The entity factor is the model's only named judgement, and it is documented in the code as editorial: USDD x0.04 (its token already operates; the snapshot's record lags reality), Gauntlet / Steakhouse Financial / Sentora / Chaos Labs x0.18 (B2B service firms that sell to token issuers rather than issuing), and any protocol whose name is literally a wrapped/staked pass-through x0.30 by rule. Version 2.1 adds two more judgements of the same kind. A **bridged/wrapped-asset rule (x0.06)**: a Bridge or Canonical Bridge row whose product is a pass-through representation of an asset that already trades — detected deterministically from name/slug, either because the name begins with an exchange/custodian brand (Binance, Coinbase, Bybit, Kraken, Bitget, OKX, Bitfinex, Gemini — the same brand list the house's watchlist rule uses) or because the slug references a traded base asset as the product itself (`wbtc|fbtc|sbtc|btc|bitcoin|usdt|usdc|weth`). Independent interop/issuer protocols whose product is not a single wrapped asset are exempt — in this snapshot `unit` (Hyperunit, an independent issuer protocol) and `fassets` (a general multi-asset bridged-asset system). And **parent-token sub-products (x0.12, named)**: CCIP (a Chainlink product; LINK trades), Aster Bridge (the bridge arm of Aster; ASTER trades) and GMX Solana (a deployment of GMX; GMX trades) — an arm of a tokened parent does not launch a second token. Version 2.2 adds three more named judgements of the same kinds: **Bittensor dTAO (x0.12)** — a parent-token sub-product, since Bittensor's TAO already trades and dTAO is its subnet staking AMM child slug (DefiLlama leaves mcap blank on the child to avoid double-counting TAO); **Figure Markets Prime and Figure Markets Exchange (x0.18 each)** — institutional/corporate entities, since Figure is a regulated corporate lender whose markets sit on Provenance, whose HASH token already trades, the same B2B class as the advisory-firm overrides; and **RocketSwap Anubis V2 (x0.12)** — a version-marker iteration of a tokened parent brand, which the house's own watchlist rule treats as a sub-product.

### What changed versus v1 — the demotions, with the real numbers

| Protocol | v1 | v2.2 rank | P(launch) | FDV if launched | Expected value |
|---|---|---|---|---|---|
| USDD | top 5 | **157** | 1.6% | $230,098,790 | $3,681,581 |
| Sentora Curator | #1 | **167** | 2.7% | $122,834,193 | $3,316,523 |
| Steakhouse Financial | top 5 | **177** | 2.7% | $114,336,769 | $3,087,093 |
| Gauntlet | top 5 | **208** | 2.7% | $75,862,197 | $2,048,279 |

No Risk Curators row reaches the top 20. Veda, the fifth member of v1's top 5, is an Onchain Capital Allocator with no entity penalty: it lands at #8 on a 30.0% launch probability and a $186.7M FDV — demoted by its class haircut (0.50) and anchor, not by name.

### What v2.1 fixed — the bridged-asset podium

Version 2's kernel still had one blind spot of the same shape: its top 10 put custodial wrapped-asset bridge products on the podium — Coinbase Bridge #1 and WBTC #2 (both Bridge class, P 40.0%, FDV ~$1.99B, EV ~$794.5M), then USDT0, Binance Bitcoin and CCIP at #5. Those rows are pass-through representations of assets that already trade (BTC, USDT) or sub-products of tokened parents — exactly what the entity layer exists to catch, and what the house's own watchlist rule already excludes. The v2.1 entity rules above demote them without deleting a row:

| Protocol | v2 rank | v2.2 rank | P(launch) | FDV if launched | Expected value |
|---|---|---|---|---|---|
| Coinbase Bridge | #1 | **33** | 2.4% | $952,552,121 | $22,861,251 |
| WBTC | #2 | **34** | 2.4% | $952,548,242 | $22,861,158 |
| USDT0 | #3 | **54** | 2.4% | $616,429,465 | $14,794,307 |
| Binance Bitcoin | #4 | **63** | 2.4% | $549,540,280 | $13,188,967 |
| CCIP | #5 | **47** | 4.8% | $378,293,020 | $18,158,065 |

The same rule also catches Kraken Bitcoin, Function FBTC, Nexus BTC and Stacks sBTC (all x0.06); Aster Bridge falls to #107 and GMX Solana to #117 under the x0.12 parent-product override. No wrapped-asset-rule protocol remains in the top 10. In v2.1 the board was led by Unit — itself a Bridge row, but an independent issuer protocol, explicitly exempt from the rule — at P 40.0%, FDV $472.1M, EV $188.9M; the v2.2 bridge haircut below reprices it to FDV $226.4M, EV $90.6M at #2, and the board is now led by the independent trading venue Extended Perps (Derivatives, P 62.0%, FDV $218.5M, EV $135.5M). The full top 10 with P, FDV and EV is reproducible by running the program — the dashboard shows the same decomposition per row.

### What v2.2 fixed — the bridge haircut and three named entities

Two flaws of the same shape survived v2.1. First, the kernel still priced bridge TVL at a 1.00 ownership haircut, as if a bridge owned the assets passing through it: bridge TVL is custodial pass-through of other chains' assets earning no protocol-owned carry, so v2.2 cuts the haircut for Bridge, Cross Chain Bridge and Canonical Bridge to 0.35 — between Risk Curators (0.25) and Yield wrappers (0.55), with anchors, betas and base launch rates unchanged. The haircut alone halves the wrapped giants' priced value (WBTC and Coinbase Bridge fall from ~$47.7M of EV to ~$22.9M) and reprices every honest bridge row with it, Unit included. Second, three top-10 rows were entities the class rates could not see: a tokened parent's child slug, a regulated corporation's markets, and a version-marker re-release of a tokened brand. The named overrides above demote them without deleting a row:

| Protocol | v2.1 rank | v2.2 rank | P(launch) | FDV if launched | Expected value |
|---|---|---|---|---|---|
| RocketSwap Anubis V2 | #3 | **58** | 5.8% | $236,536,485 | $13,624,502 |
| Bittensor dTAO | #4 | **68** | 5.8% | $216,426,035 | $12,466,140 |
| Figure Markets Prime | #7 | **74** | 9.0% | $131,589,406 | $11,843,047 |
| Figure Markets Exchange | #17 | **93** | 8.1% | $109,693,595 | $8,885,181 |

### Methodology limits

The model prices only what the snapshot records: TVL, a 7-day change, a listing date, categories and chain names. It has no fee, revenue or volume data (see M_econ above), no per-chain TVL shares, and no knowledge of unannounced token plans; the entity penalties are editorial judgements, stated in the open, not measurements. "Records no token" is DefiLlama's record as of 14 November 2026 and can lag reality in both directions — USDD is the standing example.

## Farm plans and farmer diagnostics

Each row carries a 7-step practitioner playbook for its category archetype (perp, CLMM, lending, CDP, vault/staking, curator-depositor, RWA, bridge/chain, custodial account, pass-through, fallback): a parameter strip with the row's own P(launch), FDV, expected value, capital floor band, home chain and gas; core moves with hard numbers (health factor at or above 1.70, 50-60% LTV, the 85-90% utilisation kink, ±15% CLMM ranges, post-only maker orders inside 5-15 bps, a 1.5-2.5% monthly fee-burn cap); anti-sybil hygiene (a wallet aged 90+ days, non-round funding direct from an exchange, 30-60+ days of continuous activity, no cross-wallet transfer graph); the archetype's named negative-EV traps; and a cadence with an exit trigger (TVL tripling without fee growth compresses implied yield below ~8% — unwind 30/40/30 over 14-21 days, keeping a residual through TGE). The dashboard's detail view also shows farmer diagnostics per row: the estimated airdrop pool (a class share of expected value — 8% derivatives/DEX, 6% lending, 3% curator classes, 6% default), the implied farmer yield in basis points over effective TVL, and a sybil-resistance tier from a documented heuristic (DEX/bridge classes under $25M effective TVL are cheap to multi-wallet: High risk; lending/derivatives at $100M+: Low; else Med).

The dashboard is a static, fully offline page (warm paper, deep teal, amber watchlist marks): a sortable board (rank, TVL, 7-day change, P(launch), FDV if launched, expected value), filters by category, chain, watchlist-only and search, and a detail view per protocol with the full P x FDV = EV decomposition and factor breakdown. The 416 protocols whose token already trades are set aside in a separate control list, never ranked.

## Run it

```
npm start        # node main.ts --input tests/fixtures/demo-snapshot.json (demo board)
npm test         # the full suite, Node's built-in runner, no dependencies
```

`main.ts` resolves its input in order: the `--input` argument (a file, or a directory holding `snapshot.json`), then `/input/snapshot.json`, then a snapshot you placed yourself at `input/snapshot.json` in this repository — the checkout ships none, so a bare `node main.ts` with no snapshot anywhere exits 1 and a local run must pass `--input`. The sealed snapshot is supplied by the grader at `/input/snapshot.json` and is intentionally not vendored in this repository; to reproduce the sealed board locally, pass the kit's `input/snapshot.json` (or set `RADAR_SNAPSHOT` for the tests). `npm start` runs the vendored demo fixture instead (`tests/fixtures/demo-snapshot.json`, synthetic data — see Tests) and produces a demo board, not the sealed one. Standard library only, no network — but the sources are TypeScript, so the Node must strip types: Node 22.18 or later (engines in `package.json`), which runs `.ts` directly. The program writes `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/`, `screenshots/` and `dossier.json` (via `vendor/makefun-board.ts`) into the output directory (`MAKEFUN_OUTPUT_DIR`, default `/output`), after checking its own board against the gate's rules — in v2 including finite-value checks, the P(launch) range, and FDV covering expected value on every row.

The sealed snapshot is supplied by the grader at `/input/snapshot.json` and is intentionally not vendored in this repository. For local runs, pass `--input <snapshot.json>` (or `--input <directory holding snapshot.json>`) to `main.ts`; for the tests, set `RADAR_SNAPSHOT=<snapshot.json>` — the real-snapshot tests resolve the snapshot from that variable, a repo-local `input/snapshot.json` when present, or the sibling kit copy, and fall back to the vendored demo fixture when none is found, while the synthetic-fixture tests always run.

To read the radar, serve the *output* directory over HTTP — the dashboard loads its data file from beside its own folder, so the output root is the document root:

```
python3 -m http.server 8000 --directory out
# then open http://localhost:8000/dashboard/
```

## Tests

```
npm test
```

The suite covers the v2 kernel (the $100M Derivatives checkpoint: FDV-from-TVL of exactly $220M; the P(launch) clamps at both ends; the winsorized momentum caps; the M_econ blend and its no-data fallback; the entity penalties; M_age's continuous decay past five years with no step at the 60-month mark; the farmer yield spread over the row's own effective TVL with no $5M floor), the demotions on the snapshot board (USDD under $5M of EV and outside the top 50; no Risk Curators row in the top 5; Sentora, Gauntlet and Steakhouse all outside the top 20; and the v2.1 bridged-asset demotions — WBTC, Coinbase Bridge, Binance Bitcoin and USDT0 at f_entity 0.06, outside the top 10 and under $60M of EV, CCIP and Aster Bridge outside the top 20, no wrapped-asset-rule protocol in the top 10 — plus the v2.2 round: the bridge haircut checkpoint at 0.35 with anchors/betas/P_cat unchanged, the three new named overrides, Bittensor dTAO outside the top 20, Figure Markets Prime outside the top 10, WBTC and Coinbase Bridge under $30M of EV, Unit still in the top 10, and no bridge class at #1), the per-row invariants across all 342 rows, the dashboard's boot guards and formatters, a full trial build, and end-to-end determinism: two runs on the snapshot produce byte-identical `board.json`, `data.js` and `dossier.json`, and a third run with no `--input` succeeds on the repository fallback — the test copies the resolved snapshot into the temp copy's `input/` first, because the checkout itself ships no snapshot there. The board tests run against the sealed snapshot whenever one is resolvable (`RADAR_SNAPSHOT`, a repo-local `input/snapshot.json`, or the sibling kit copy) and otherwise against the vendored demo fixture in `tests/fixtures/demo-snapshot.json` — synthetic data whose named rows mirror the sealed snapshot's slugs and categories and whose TVLs are tuned so the same assertions hold — so the suite runs whole (41 tests, no skips) in a clean checkout, and the sealed board itself is reproducible only where the grader's snapshot is present.

## Live site

The same build deploys to GitHub Pages on every push to `main`: <https://muse-kien.github.io/token-launch-radar/> — the root redirects to the dashboard. The Pages build runs on the vendored demo fixture (the sealed snapshot is not in this repository), so the live site shows the demo board, not the sealed one. (Repository setting required once: **Settings → Pages → Source: GitHub Actions**.)

## Repository layout

- `main.ts` — the entry program: snapshot in, hand-in out.
- `lib/model.ts` — the v2 model (kernel, multipliers, launch probability), the farm playbooks and the board self-check.
- `dashboard/` — the static, offline page (`index.html`, `app.css`, `app.js`).
- `input/snapshot.json` — NOT shipped: the sealed DefiLlama snapshot of 14 November 2026 is grader-supplied; place it here yourself for a local sealed run, or pass it with `--input`.
- `screenshots/` — three captures of the dashboard, handed in with the entry.
- `tests/` — the `node --test` suite (`model`, `dashboard`, `build`, `determinism`), plus `tests/fixtures/demo-snapshot.json`, the synthetic demo snapshot the suite falls back to in a clean checkout.
- `vendor/makefun-board.ts` — the dossier builder, vendored from the competition kit; do not edit.
- `.makefun/` — the entry's anchor and owner records; do not edit.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
