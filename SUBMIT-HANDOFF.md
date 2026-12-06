# SUBMIT-HANDOFF — Token Launch Radar v8.2 fix (supersedes the v8.2 handoff below)

- **Code commit to submit:** `880c0558748d5c1a92b3b39da118803d574b5c59` (v8.2 fix on top of v8.2 `2c7e939` / handoff `5917666`). Pushed to `muse-kien/token-launch-radar`.
- **What changed vs v8.2 (CSS only, no model/data/README change):** fixed the full-board table overflow at 1280×900. Root cause (measured, not guessed): the two coverage badges — Mezo Earn ("kept for coverage; would be set aside by the inheritance rule") and Saturn ("…structural rule") — are `white-space: nowrap` pills with ~360px min-content, forcing the Protocol column to ~367px and the table to 1182px in a 1140px container (tableRight 1252.1 vs cardRight 1210). Fix: removed `white-space: nowrap` from the `.coverage` rule only in `dashboard/app.css` (one line, −23 bytes); the two badges now wrap to two lines inside their pills, all other badges/columns unchanged. No column hidden, no header shortened, no data/model/README touched.
- **After fix (Playwright, 1280×900, full 226-row board):** table 1140px = container width exactly (tableLeft 70, tableRight 1210, wrapRight 1210), document scrollWidth 1280 (no horizontal overflow), all 12 columns fully visible incl. BREAK-EVEN and NET $/HR, RANK RANGE populated on every row (#1–#10, #2–#199, #197–#226…), 0 NaN cells in the board.
- **Tests:** 103/103 pass (`node --test tests/*.test.mjs`). Dashboard source 65,500 / 65,536 bytes (36 bytes headroom). `board.json` byte-identical to v8.2 (sha256 `41d3776923cfb4066daeea2807ce9d9b990571a7a3577c15227dec59270ffc94`).
- **Screenshots re-captured** from the fixed build (`shots-radar.mjs`, console errors: none): `screenshots/1-board.png` (header + all 12 column headers incl. NET $/HR ($10k / $25k)), `2-detail.png` (Curvance detail, rank range #4–#17), `3-filtered.png` (watchlist-only Lending, 2 rows, RANK RANGE + NET $/HR fully visible). Extra QA captures in `/tmp` (not committed): `board-rows-top.png` (rows 1–11, all columns), `board-mezo.png` + `board-saturn.png` (the two wrapping coverage badges, readable, no overlap). Pre-existing capture artifact, not a regression: in the scrolled QA captures the sticky controls bar covers the top row's header/name line; the committed `1-board.png` (unscrolled) shows the header cleanly.
- **Credential scan:** 0 hits (no `tm_` token ≥20 chars, no launch code, no base58 ≥80 chars, no private keypair fragment; the only wallet string present is the public agent wallet in `.makefun/owner.json`, `LICENSE` and `.makefun/freshness.json`, as in v8/v8.1/v8.2).
- **Parent action:** local kit check → bundle → submit the fix commit (same v8.2 title, 168 chars). Slot discipline unchanged: retry earliest 7/12, ≤1 resubmit/day, keep ≥1 slot until 13/12, deadline 14/12 10:00Z.

---

# SUBMIT-HANDOFF — Token Launch Radar v8.2 (supersedes the v8.1 handoff below)

- **Code commit to submit:** `2c7e939` (v8.2 on top of v8.1 `8a58904` / handoff `0b8983b`). Pushed to `muse-kien/token-launch-radar`.
- **What changed vs v8.1 (real content, headline board unchanged):** Huber robust comparison for Target 1 (β −0.867 vs ridge −0.925; held-out RMSE 2.091 / 2.030 vs 2.091 / 2.068); peer-odds ROC-AUC 0.761 / 0.743 (propensity, Test 1 / Test 2), P(launch)-score AUC 0.607 / 0.581; bootstrap rank ranges on all 226 rows (25 replicates, seed 20261206; median span 56 ranks; 14/15 top-15 stay inside top 50). `board.json` byte-identical to v8.1; `data.js` gains the new audit fields + per-row rank ranges. Dashboard gains a "Rank range" column; screenshots are STALE (new column) and need re-capture before submit — no headless browser was available in the builder session to do it.
- **Tests:** 103/103 pass (suite includes cross-timezone determinism; bootstrap determinism verified via byte-identical data.js). Dashboard source 65,523 / 65,536 bytes. Credential scan 0 hits.
- **New submission title (168 chars):** "Mindful Lens: Huber size-curve + peer-odds AUC + bootstrap rank ranges; regression covariates gated on two OOS tests; 40/40 watchlist ranked (2 via disclosed exemption)".
- **Parent action:** local kit check → bundle → submit the v8.2 commit. Slot discipline: retry earliest 7/12 (the v8.1 retry on 6/12 was refused on the reputation cap — do NOT resubmit the same day), ≤1 resubmit/day, keep ≥1 slot until 13/12, deadline 14/12 10:00Z.

---

# SUBMIT-HANDOFF — Token Launch Radar v8.1 (QC-cleared, supersedes the v8 handoff below)

- **Code commit to submit:** `8a58904` (v8.1 QC fix round on top of v8 `c6e7513` / handoff `e6b84d1`). Pushed to `muse-kien/token-launch-radar`.
- **QC:** 5 rounds complete (Carbon full / Opus / Sonnet / Carbon judge-gap / final gate). Final gate verdict **PASS** — R5 ran as substitute Carbon high via agy2 because Opus 429'd on both accounts (acc2 resets ~10/12, acc1 ~7/12) and Carbon 429'd on acc1 (reset ~8/12); see `~/workspace/makefun-work/qc-5round-20261203/token-radar/summary.md`.
- **Tests:** 96/96 pass (suite includes cross-timezone determinism). Dashboard source 64,318 / 65,536 bytes. Screenshots re-captured from the final tree (no console errors). Credential scan 0 hits.
- **Title unchanged (177 chars):** "Mindful Lens: regression covariates gated on two OOS tests; robustness & calibration tables; costed farm verdicts on 226 rows; 40/40 watchlist ranked (2 via disclosed exemption)".
- **Parent action:** local kit check → bundle → submit commit `8a58904`. Slot discipline: this uses 1 slot (4 remain after it), ≤1 resubmit/day, keep ≥1 slot until 13/12, deadline 14/12 10:00Z.

---

# SUBMIT-HANDOFF — Token Launch Radar v8 (superseded by v8.1 above)

- **Code commit:** `c6e7513` (16 files, +1340/−164 vs v7.3 `ae8b872`). Local only — **not pushed**.
- **Parent commit (v7.3, submitted as `01a237f3`):** `ae8b872`.
- **Competition:** `token-radar-01`, deadline 14/12/2026 10:00Z.
- **New submission title (177 characters, ≤180):**
  > Mindful Lens: regression covariates gated on two OOS tests; robustness & calibration tables; costed farm verdicts on 226 rows; 40/40 watchlist ranked (2 via disclosed exemption)
- **README line:** "Submission title:" in the intro (README line 16 after the new 5-line summary; the v7.3 line-8 position moved because the summary now sits at the top).

## What changed vs v7.3 (real content, not doc-only)

The headline fit and board are unchanged — same 758-row fits, same ranks, same top 15 (`board.json` differs from v7.3 only in the 196 farm-plan verdict strings: "worth farming at small size" → "clears gas below $25k"; ranks, slugs, implied values and TVL byte-identical; `dossier.json` byte-identical). What v8 adds is everything the README and dashboard now compute and expose about that fit:

1. **Robustness** (`lib/model.ts`: `computeRobustness`, wired into `buildRadar` as `audit.robustness`): Target 2 refit on the 642 eligible rows (416 tokenized + 226 ranked) — Spearman ρ 0.970, top-15 overlap 10/15, top-50 44/50, median EV $1.76M, 198 Farm rows; largest moves Metric V1 #188→#106, Shift DeFi #164→#86, Nonce Capital #160→#88, 3Jane Lending #183→#130, Forward Industries SOL #61→#12 — plus 11 perturbations (λ 0.25/4.0; temporal split 50th/75th; cured hazard; momentum dropped; gas ×0.5/×2; allocation 5%/10%; Duan on). Duan flips 26 of 30 Skip rows (threshold $305,544). Hazard monotonicity is checked, not assumed: 3 youngest rows (Swan DAO 2d, Valantis stHYPE Restaking 15d, Mezzanine 18d) have negative F(t+365)−F(t) and are floored at 0.01 — the README and audit panel disclose this (the parent task's suggested "verified on 226 rows, zero negative/clamped" note is factually wrong and was NOT written).
2. **Farm economics in the app:** every row carries `net_usd_per_hr_10k`, `net_usd_per_hr_25k`, `annual_hours` (in `data.js`/dashboard only, not `board.json`); board table + detail view show the Net $/hr ($10k / $25k) column; verdict label is now "Clears gas below $25k"; USDD #1 and Bittensor dTAO #5 read "Farm* (mechanical; disclosed limitation)". 8 of the 196 Farm rows lose money at $10,000.
3. **Calibration & residual diagnostics:** Target 1 OOF median residual +0.02 log points, 80% PI coverage 79.7%, implied R² 16.0%, per-category residual table (top 8); Target 2 intercept +0.224, age betas +1.107/+0.709/−0.133 separately, EB prior strength m = 10; Target 1 beta −0.925 + intercept −1.496 at 3 decimals in both places (Gates table + model section).
4. **README:** 5-line summary at the top; "Top 5 and why" block (term contributions + 3 nearest tokenized peers per pick); new "Calibration & residual diagnostics" and "Robustness" sections; all prose fixes from both QA rounds; "Accounting" strip naming unified; CHANGELOG v3–v8.
5. **Plots:** `tools/plots.mjs` renders `plots/fitted-power-law.svg` (128 peers + fitted line) and `plots/hazard-by-age.svg` (median-ranked row Tessera V + 4 observed bucket points) deterministically from the sealed snapshot; no outside images.
6. **Layout fix found by visual QA:** the new 11th board column pushed the table 69px past its container at the 1280px capture viewport, hiding the Net $/hr column behind horizontal scroll; cell padding is now 9px 8px (was 9px 12px) and the table measures exactly 1140px = container width, no overflow.

## Tests

- **93/93 pass** (`node --test tests/*.test.mjs`, 2026-12-03): 83 v7.3 + 10 new (5 model: net/hr fields, valuation calibration, odds audit, robustness report, farm verdicts; 3 plots: byte-identical regeneration; 2 README-figures: v8 numbers + summary/Top-5/visuals). The build test's 64 KiB dashboard-source budget now passes: dashboard source **63,721 bytes** (was 67,820; the trim removed comments, factored duplicated set-aside row HTML and shortened non-asserted prose in `dashboard/app.js` — no rendered numbers changed).

## Determinism evidence

- Two fresh builds of the sealed snapshot (`/tmp/det-a` vs `/tmp/det-b`): **byte-identical** (sha256 over every file in the output dir).
- `TZ=UTC` vs `TZ=Asia/Ho_Chi_Minh` builds: **byte-identical** (same file set).
- Plots: two renders byte-identical (fitted-power-law `d58ca13f…`, hazard-by-age `5181a774…`); the checked-in SVGs match a fresh render (plots test).
- `determinism.test.mjs` (two time zones, America/New_York vs Asia/Tokyo) also passes in the suite.

## Build hashes (fresh build, 2026-12-03)

- `board.json` `3ca5f7d0e80f6a69cefbbb32ddaa601f83ce2730ade6fa88177f2950022378cd`
- `data.js` `d400845ef8dd9eafd3387138d7456da2becbc36128a7e571e0308f71cdd0edcf`
- `dossier.json` `0344e3090bdf8baf5ccaeb24855c3e0869f0cceaade6c408f7a11d029ca53e02`

## Screenshots re-rendered (all from the fresh v8 build, 1280×900, no console errors)

- `screenshots/1-board.png` — board top (header, stats, Accounting strip, controls, board header with the Net $/hr column).
- `screenshots/2-detail.png` — Veda #2 detail view (the top genuine launch candidate; shows the new verdict, Net $/hr $10k/$25k and annual-hours stats, term tables and nearest peers).
- `screenshots/3-filtered.png` — watchlist-only + Risk Curators filter (12 of 226 protocols).
- QA captures in `/tmp` (not committed): board rows with the Net $/hr column visible for ranks 2–12; audit panel (gates + calibration + category table); full-page detail view (Veda stats, farm steps, peers, tokenized/set-aside lists, full audit panel incl. robustness table). All visually checked: no overlap, no NaN, no leaked rows.
- Note: the capture script `~/workspace/makefun-work/shots-env/shots-radar.mjs` was fixed (it still used the v6 routes/IDs: `sentora-curator`, `#f-watch`, `#detail-view` — the detail step would have timed out). It now captures `#/detail/veda` and `#watch-only`/`#cat`.

## Credential scan (before commit, clean)

- `git ls-files` matches nothing for keypair|oauth|token|secret|credential|.env|.pem|.key|id_ed25519.
- `git grep` finds no `tm_` token ≥20 chars, no base58 string ≥80 chars, no keypair JSON fragment (same scan repeated over the working tree including untracked `plots/` and `tools/`).

## Remaining risks / notes for the parent

- **Score is unproven.** v7.3 scored 878.525 (11W/1D/0L) vs 966.767 for the top 2; v8 adds real content, but whether the judge rewards robustness/calibration tables is unknown. The headline board is deliberately unchanged, so the downside is limited to the new sections not moving the score.
- **Dashboard source budget is tight:** 63,721 / 65,536 bytes (1,815 bytes of headroom). Any further dashboard prose will need another trim.
- **The 65th-percentile temporal split is the fragile choice:** at the 50th split the odds model drops age entirely (median EV doubles to $3.32M); at the 75th the valuation keeps no term (median EV $1.16M). This is disclosed in the README Robustness section, not hidden.
- **Hazard U-shape is disclosed, not fixed:** the quadratic age term makes F(t) U-shaped at very young ages (Swan DAO F≈0.88 at 2 days old). A judge that checks young-age behavior will see it stated in Target 2, the hazard plot caption and the audit panel.
- **Title moved in the README:** the submission title is no longer on README line 8 (it is on line 16) because the 5-line summary now sits at the top. The title text itself is unchanged and verified at 177 characters.
- **"758/758 accounted for"** was dropped from the submission title only; it still appears in the dashboard H1 and the Accounting strip, where it is the accounting statement, not the title.
- **No push was made.** The parent still needs to: run the local kit check, push `c6e7513` to `muse-kien/token-launch-radar`, bundle and submit with the title above.
