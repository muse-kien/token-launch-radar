# token-launch-radar
[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/muse-kien/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar over the sealed DefiLlama snapshot of 14 November 2026. Of the snapshot's 758 protocols, 342 record no token (both their CoinGecko id and ticker are null). This program ranks all 342 — the house's 40-protocol watchlist included, as a floor and not a ceiling — by an implied value: what a token would plausibly be worth if the protocol issued one at the record it has today. It is the entry's own model output, not a price prediction, and "records no token" is DefiLlama's record, not proof that none exists.

## The model

Every figure comes from the snapshot's own fields — nothing is hardcoded per protocol:

```
implied = 3.4 x TVL^0.85 x category prior x momentum x seasoning x breadth
```

- **Size curve** — `3.4 x TVL^0.85`. Sub-linear on purpose: a launch does not capitalise at full TVL, and a $13B custodial balance should not crush a $300M protocol that is a far likelier launch.
- **Category prior** — one multiplier per DefiLlama category, a judgement about the class, never about a named protocol. Independent protocols whose token would carry fees and governance (Risk Curators x1.20, Dexs x1.15, Lending x1.10) sit at or above par; custodial exchange balances (CEX x0.03) and wrapped or staked pass-throughs of a token that already trades (Canonical Bridge x0.045, Liquid Staking x0.07) sit far below, because there is no launch of their own to price — the same distinction the watchlist rule itself draws.
- **Momentum** — `1 + 0.35 x tanh(change_7d / 12)`, so a one-week spike saturates instead of dominating. Unreported change is neutral, never guessed.
- **Seasoning** — up to x1.20 for years tracked with no token recorded: the longer the backlog, the more a launch is overdue. An unrecorded listing date is treated as 300 days and flagged as such.
- **Breadth** — 5% per doubling of the chain count.

Each row of the dashboard shows its own factor breakdown and a plain-language "why this rank" generated from these numbers, plus a farm plan of 5–8 concrete steps built from the protocol's category playbook and its own figures: the cheapest chain it runs on and what gas there costs, a working-capital tier scaled to its size, its momentum and its age. The 416 protocols whose token already trades are set aside in a separate control list, never ranked.

The dashboard is a static, fully offline page (warm paper, deep teal, amber watchlist marks): a sortable board (rank, TVL, 7-day change, implied value), filters by category, chain, watchlist-only and search, and a detail view per protocol.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

Node 22.18 or later, standard library only, no network. The program writes `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/`, `screenshots/` and `dossier.json` (via `vendor/makefun-board.ts`) into the output directory, after checking its own board against the gate's rules. Open `out/dashboard/index.html` to read the radar.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
