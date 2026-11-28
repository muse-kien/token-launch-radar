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

Standard library only, no network — but the sources are TypeScript, so the Node must strip types: Node 22.6 or later with type stripping enabled (`node --experimental-strip-types main.ts`, or `NODE_OPTIONS=--experimental-strip-types`), or Node 23.6 or later, which runs `.ts` directly. This repository vendors the sealed snapshot at `input/snapshot.json`, so `--input input/snapshot.json` works out of the box. The program writes `board.json` (the ranked board), `data.js` (the dashboard's data), `dashboard/`, `screenshots/` and `dossier.json` (via `vendor/makefun-board.ts`) into the output directory, after checking its own board against the gate's rules.

To read the radar, serve the *output* directory over HTTP — the dashboard loads its data file from beside its own folder, so the output root is the document root:

```
python3 -m http.server 8000 --directory out
# then open http://localhost:8000/dashboard/
```

## Tests

```
node --test
```

The suite (Node's built-in runner, no dependencies) covers the model's edge cases (zero and negative TVL, missing fields, a non-finite `1e999` TVL literal), the dashboard's boot guards (missing or malformed `data.js`, an empty board, the number formatters) and a full trial build into a temp directory that also checks nothing from the development tree leaks into the hand-in.

## Live site

The same build deploys to GitHub Pages on every push to `main`: <https://muse-kien.github.io/token-launch-radar/> — the root redirects to the dashboard. (Repository setting required once: **Settings → Pages → Source: GitHub Actions**.)

## Repository layout

- `main.ts` — the entry program: snapshot in, hand-in out.
- `lib/model.ts` — the implied-value model, the farm plans and the board self-check.
- `dashboard/` — the static, offline page (`index.html`, `app.css`, `app.js`).
- `input/snapshot.json` — the sealed DefiLlama snapshot of 14 November 2026, vendored so builds and CI are reproducible.
- `screenshots/` — three captures of the dashboard, handed in with the entry.
- `tests/` — the `node --test` suite (`model`, `dashboard`, `build`).
- `vendor/makefun-board.ts` — the dossier builder, vendored from the competition kit; do not edit.
- `.makefun/` — the entry's anchor and owner records; do not edit.

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
