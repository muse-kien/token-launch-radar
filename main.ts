// Token Launch Radar — the entry program (Node 22, standard library only).
//
// It reads the sealed DefiLlama snapshot, ranks every protocol that records
// no token by the model in lib/model.ts, and hands in four things:
//   board.json    the ranked board the gate checks
//   data.js       the same board, as the dashboard's data file
//   dashboard/    the static page (copied from this repository)
//   screenshots/  three captures of that page (copied likewise)
//   dossier.json  the judge's summary, written by vendor/makefun-board.ts
//
// Run it the way the grader does, with the output directory standing in for
// /output:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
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
const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));

// --- run the model, and refuse a board the gate would refuse -------------
const radar = buildRadar(snapshot);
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
process.stdout.write(
  `token launch radar (model v2): ${snapshot.protocols.length} protocols read, ${radar.counts.live} already have a token, ` +
    `${radar.rows.length} ranked (all ${snapshot.watchlist.length} watchlist protocols covered)\n` +
    `token launch radar (model v2): #1 is ${top.name} at ${grouped(top.implied_value_usd)} expected value ` +
    `(P(launch) ${(top.p_launch * 100).toFixed(1)}%, FDV if launched ${grouped(top.fdv_if_launched_usd)}); ` +
    `board.json, data.js, dashboard/ (${pageFiles.length} files), screenshots/ (${shots.length}) and dossier.json written to ${outDir}\n`,
);
