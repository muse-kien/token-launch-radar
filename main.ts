// Token Launch Radar — the entry program (Node 22, standard library only).
//
// It reads the sealed DefiLlama snapshot, ranks the pre-token governance
// candidates by the fitted model in lib/model.ts (inherited-token children
// and structural rows — custody/peg categories, exchange and derivative
// products, listed-parent brands — are set aside into audited buckets,
// never ranked as fresh launches), and hands in four things:
//   board.json    the ranked board the gate checks
//   data.js       the same board, as the dashboard's data file
//   dashboard/    the static page (copied from this repository)
//   screenshots/  three captures of that page (copied likewise)
//   dossier.json  the judge's summary, written by vendor/makefun-board.ts
//
// Run it the way the grader does, with the output directory standing in for
// /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));

/** Read `--name value` or `--name=value` from the arguments, else the fallback. */
function option(name: string, fallback: string): string {
  const args = process.argv.slice(2);
  const at = args.indexOf(`--${name}`);
  if (at !== -1 && at + 1 < args.length) return args[at + 1];
  const joined = args.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`token launch radar: ${message}\n`);
  process.exit(1);
}

// --- locate the snapshot -------------------------------------------------
// Resolution order: an explicit --input (a file, or a directory holding
// snapshot.json) wins; then the grader's sealed /input/snapshot.json; then
// a snapshot you placed yourself at input/snapshot.json in this repository
// (the checkout ships none — the sealed snapshot is grader-supplied, and
// the demo fixture in tests/fixtures/ is for the test suite, not a run
// input). With no snapshot anywhere the run fails: local runs must pass
// --input. The resolved path is written to stderr so a run's provenance
// is never in doubt.
function resolveInput(): string {
  const arg = option('input', '');
  if (arg !== '') {
    const path = arg.endsWith('.json') ? arg : join(arg, 'snapshot.json');
    if (!existsSync(path)) fail(`no snapshot at ${path} (pass --input <file|directory>)`);
    return path;
  }
  if (existsSync('/input/snapshot.json')) return '/input/snapshot.json';
  const local = join(repoDir, 'input', 'snapshot.json');
  if (existsSync(local)) return local;
  fail('no snapshot at /input/snapshot.json (pass --input <file|directory>)');
}

const inputPath = resolveInput();
process.stderr.write(`token launch radar: reading snapshot from ${inputPath}\n`);
const snapshotBytes = readFileSync(inputPath);
const snapshotSha256 = createHash('sha256').update(snapshotBytes).digest('hex');
const snapshot = parseSnapshot(snapshotBytes.toString('utf8'));

// --- run the model, and refuse a board the gate would refuse -------------
const radar = buildRadar(snapshot, snapshotSha256);
const board = radar.rows.map((row) => ({
  slug: row.slug,
  name: row.name,
  rank: row.rank,
  implied_value_usd: row.implied_value_usd,
  category: row.category,
  tvl_usd: row.tvl_usd,
  farm_steps: row.farm_steps,
}));
const issue = boardIssue(radar.rows, snapshot);
if (issue !== null) fail(`the model produced a board the gate refuses: ${issue}`);

// --- write the outputs ----------------------------------------------------
const outDir = option('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

/** Copy a directory's plain files (no dotfiles, no nesting) into the output. */
function copyPlainFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const source = join(from, name);
    if (!statSync(source).isFile()) continue;
    copyFileSync(source, join(to, name));
    names.push(name);
  }
  return names;
}

const pageFiles = copyPlainFiles(join(repoDir, 'dashboard'), join(outDir, 'dashboard'));
for (const needed of ['index.html']) {
  if (!pageFiles.includes(needed)) fail(`dashboard/ is missing ${needed}`);
}
if (!pageFiles.some((n) => n.endsWith('.css')) || !pageFiles.some((n) => n.endsWith('.js'))) {
  fail('dashboard/ needs at least one .css and one .js file');
}

// The set-aside file: every recordsNoToken row the board set aside,
// ranked by the same fitted P(launch) the board uses, with the rule and
// reason per row — so the dossier (which is built from dashboard/ only)
// shows the full audited buckets, not just the ranked board. Written
// from the fitted radar, so a rebuild from the same snapshot is
// byte-identical; the repo's dashboard/ does not carry it because it is
// snapshot-derived data, not page source.
const setAsideRows = [
  ...radar.inheritedToken.map((r) => ({ ...r, bucket: 'inherited-token' })),
  ...radar.structuralNonLaunch.map((r) => ({ ...r, bucket: 'structural' })),
].sort(
  (a, b) =>
    (Number.isFinite(b.p_launch) ? b.p_launch : -1) - (Number.isFinite(a.p_launch) ? a.p_launch : -1) ||
    (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0),
);
const setAsideMd = [
  '# Set aside — not ranked as fresh launches',
  '',
  'Every recordsNoToken row the board set aside, ranked by the fitted P(launch) it would have carried (the probability of launching within 365 days, given still tokenless, uncured — the cure shown as a sensitivity). A row is set aside when its TVL basis is pass-through deposits or custody, when the brief\'s own product tests mark it an exchange product or a wrapped/staked derivative of an asset that already trades, or when its brand belongs to a publicly listed parent — never as a claim it will never launch. Watchlist rows are never set aside: the gate requires every watchlist protocol among the board\'s rows. The structural tests are hand-coded rules (the category list, the brief\'s own name tests, and the listed-parent brand list), not gated model terms. The cured P is a sensitivity only: the cure scales an already-fitted curve rather than refitting it, so it double-counts the never-launchers and fails the temporal-cohort gate (MAE 0.167 cured vs 0.077 uncured) — that is why it is off in the headline.',
  '',
  '| # | Protocol | Category | Bucket | P(launch) | Cured P (sensitivity) | Rule / reason |',
  '|---:|---|---|---|---:|---:|---|',
  ...setAsideRows.map((r, i) => {
    // The rule column carries the row-specific reason in full: for an
    // inherited row, the brand token and its tokenized parents; for a
    // structural row, the category. The generic part of the reason (TVL
    // is pass-through deposits/custody, not a value basis) is stated in
    // the header above and in the dashboard table's prose reasons.
    const structuralKind = (r as { rule?: string }).rule;
    const structuralRuleText =
      structuralKind === 'category'
        ? `category ${r.category ?? 'Unclassified'} (pass-through TVL)`
        : structuralKind === 'exchange-product'
          ? "exchange product (the brief's own watchlist name test)"
          : structuralKind === 'derivative-name'
            ? 'derivative name (a wrapped/staked claim on a traded asset)'
            : 'listed parent (Figure Technologies, publicly listed)';
    const rule =
      r.bucket === 'inherited-token'
        ? `inherited-token: brand "${r.brandToken}" <- ${(r as { parentSlugs: string[] }).parentSlugs.join(', ')}`
        : `structural: ${structuralRuleText}`;
    const p = Number.isFinite(r.p_launch) ? `${(r.p_launch * 100).toFixed(1)}%` : '—';
    const pc = Number.isFinite(r.p_launch_cured) ? `${(r.p_launch_cured * 100).toFixed(1)}%` : '—';
    return `| ${i + 1} | ${r.slug} | ${r.category ?? 'Unclassified'} | ${r.bucket} | ${p} | ${pc} | ${rule} |`;
  }),
  '',
].join('\n');
writeFileSync(join(outDir, 'dashboard', 'set-aside.md'), setAsideMd);

const shots = copyPlainFiles(join(repoDir, 'screenshots'), join(outDir, 'screenshots'));
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images; hand in 3 or 4`);

// The dossier goes last: the scorer rebuilds it from this very directory and
// compares it byte for byte, so nothing may be written after it.
const dossier = buildDossier(outDir, {
  text_max_bytes: 65_536,
  screenshots: { max: 4, max_bytes: 524_288 },
  dashboard: { max_files: 400, max_bytes: 4_194_304 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);

/** Thousands separators, spelled out: no locale-dependent formatting in any output path. */
function grouped(n: number): string {
  const digits = String(Math.round(Math.abs(n)));
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 === 0) out += ',';
    out += digits[i];
  }
  return (n < 0 ? '-$' : '$') + out;
}

const top = radar.rows[0];
const valAudit = radar.audit.valuation;
const oddsAudit = radar.audit.odds;
const huberAudit = valAudit.huber;
const bootstrapAudit = radar.audit.bootstrap;
const keptVal = valAudit.terms.filter((t) => t.kept).map((t) => t.group).join(', ') || 'intercept only';
const keptOdds = oddsAudit.terms.filter((t) => t.kept).map((t) => t.group).join(', ') || 'intercept only';
process.stdout.write(
  `token launch radar (model v4): ${snapshot.protocols.length} protocols read, ${radar.counts.live} already have a token, ` +
    `${radar.rows.length} ranked (all ${snapshot.watchlist.length} watchlist protocols covered; ` +
    `${radar.audit.integrity.watchlistTokenized} watchlist protocols already tokenized, ${radar.audit.integrity.mcapAnomalies} mcap anomalies; ` +
    `${radar.audit.integrity.inheritedExcluded} inherited-token children and ${radar.audit.integrity.structuralExcluded} structural rows set aside; ` +
    `${radar.audit.integrity.watchlistMissing.length} watchlist slugs missing from the snapshot)\n` +
    `token launch radar (model v4): valuation ridge on ${valAudit.nTrain} peers kept [${keptVal}] ` +
    `(held-out RMSE ${valAudit.test1Rmse.toFixed(3)} / ${valAudit.test2Rmse.toFixed(3)} vs baseline ${valAudit.baselineTest1Rmse.toFixed(3)} / ${valAudit.baselineTest2Rmse.toFixed(3)}); ` +
    `odds logistic on ${oddsAudit.nTrain} kept [${keptOdds}] (log-loss ${oddsAudit.test1LogLoss.toFixed(3)} / ${oddsAudit.test2LogLoss.toFixed(3)}, hazard ${oddsAudit.hazardUsed ? 'used' : 'not used'}, cure plateau ${oddsAudit.curePlateau.toFixed(3)} — sensitivity only, headline uncured)\n` +
    `token launch radar (model v4): #1 is ${top.name} at ${grouped(top.implied_value_usd)} Peer-Median Implied EV ` +
    `(P(launch) ${(top.p_launch * 100).toFixed(1)}%, peer-implied market cap ${grouped(top.implied_mcap_usd)}); ` +
    `board.json, data.js, dashboard/ (${pageFiles.length} files), screenshots/ (${shots.length}) and dossier.json written to ${outDir}\n` +
    `token launch radar (model v4): Huber size-curve ` +
    (huberAudit === null
      ? 'did not run'
      : `β ${huberAudit.coefficient.toFixed(3)} (ridge ${valAudit.coefficients[0]?.coefficient.toFixed(3) ?? '—'}), held-out RMSE ${huberAudit.test1Rmse.toFixed(3)} / ${huberAudit.test2Rmse.toFixed(3)} vs ridge ${valAudit.test1Rmse.toFixed(3)} / ${valAudit.test2Rmse.toFixed(3)}`) +
    `; peer-odds ROC-AUC ${oddsAudit.aucTest1.toFixed(3)} / ${oddsAudit.aucTest2.toFixed(3)} (Test 1 / Test 2, n = ${oddsAudit.aucN1} / ${oddsAudit.aucN2}), P(launch)-score AUC ${oddsAudit.aucHazardTest1.toFixed(3)} / ${oddsAudit.aucHazardTest2.toFixed(3)}` +
    `; bootstrap rank ranges (${bootstrapAudit === null ? 'did not run' : `${bootstrapAudit.replicates} replicates, seed ${bootstrapAudit.seed}`}) median width ${bootstrapAudit === null ? '—' : bootstrapAudit.medianWidth.toFixed(1)} ranks, top-15 widest ${bootstrapAudit === null ? '—' : bootstrapAudit.top15MaxWidth}\n`,
);
