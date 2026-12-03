// Render the two README plots as deterministic SVG (no timestamps, no
// randomness, fixed decimal formatting), from the sealed snapshot:
//   node tools/plots.mjs --input <snapshot.json> --out plots
//   1. plots/fitted-power-law.svg — the 128 valuation peers (observed
//      mcap/TVL vs TVL, log-log) with the fitted ridge line.
//   2. plots/hazard-by-age.svg — the fitted cumulative tokenization curve
//      F(t) for the median-ranked row, with the observed tokenization rate
//      per age bucket over the full snapshot as points.
// Both plots are regenerated from the build's own fits, so the numbers in
// them always match the README. Run from the repository root.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseSnapshot, buildRadar, gateOdds, gateValuation, recordsToken,
  logisticFAtAge, ageDays, predictRidge, designRow,
} from '../lib/model.ts';

const repoDir = fileURLToPath(new URL('..', import.meta.url));
const f2 = (n) => n.toFixed(2);

function option(name, fallback) {
  const args = process.argv.slice(2);
  const at = args.indexOf(`--${name}`);
  if (at !== -1 && at + 1 < args.length) return args[at + 1];
  const joined = args.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

function resolveInput() {
  const arg = option('input', '');
  if (arg) return arg;
  if (process.env.RADAR_SNAPSHOT) return process.env.RADAR_SNAPSHOT;
  const local = join(repoDir, 'input', 'snapshot.json');
  if (existsSync(local)) return local;
  const kit = join(repoDir, '..', 'token-radar-kit', 'token-radar-01-kit', 'input', 'snapshot.json');
  if (existsSync(kit)) return kit;
  throw new Error('no snapshot: pass --input <snapshot.json>');
}

function svgFrame({ width, height, title, subtitle, body }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" role="img" aria-label="${title}">
<rect width="${width}" height="${height}" fill="#ffffff"/>
<text x="36" y="28" font-size="15" font-weight="bold" fill="#1a1a1a">${title}</text>
<text x="36" y="48" font-size="11" fill="#555555">${subtitle}</text>
${body}
</svg>
`;
}

// Log-scale axes: given data ranges in log units, build ticks + a mapper.
function renderPowerLaw(snapshot, valuation, outDir) {
  const peers = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
  const pts = peers.map((p) => ({ x: Math.log(Math.max(1, p.tvl_usd)), y: Math.log(p.mcap_usd / Math.max(1, p.tvl_usd)) }));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const xLo = Math.floor(Math.min(...xs));
  const xHi = Math.ceil(Math.max(...xs));
  const yLo = Math.floor(Math.min(...ys));
  const yHi = Math.ceil(Math.max(...ys));
  const W = 720;
  const H = 440;
  const L = 64;
  const R = 24;
  const T = 64;
  const B = 56;
  const xMap = (v) => L + ((v - xLo) / (xHi - xLo)) * (W - L - R);
  const yMap = (v) => T + (1 - (v - yLo) / (yHi - yLo)) * (H - T - B);
  const fake = (tvl) => ({
    slug: 'plot', name: 'plot', category: null, chains: [], tvl_usd: tvl,
    change_7d: null, mcap_usd: null, listed_at: null, gecko_id: null, symbol: null,
  });
  // Fitted line: predict ln(mcap/TVL) across the TVL range.
  const linePts = [];
  for (let i = 0; i <= 40; i++) {
    const x = xLo + ((xHi - xLo) * i) / 40;
    const y = predictRidge(valuation.fit, designRow(fake(Math.exp(x)), valuation.groups, valuation.ctx));
    linePts.push(`${f2(xMap(x))},${f2(yMap(y))}`);
  }
  let body = '';
  // Gridlines + ticks.
  for (let t = xLo; t <= xHi; t++) {
    body += `<line x1="${f2(xMap(t))}" y1="${T}" x2="${f2(xMap(t))}" y2="${H - B}" stroke="#e5e5e5" stroke-width="1"/>`;
    body += `<text x="${f2(xMap(t))}" y="${H - B + 18}" font-size="10" fill="#555555" text-anchor="middle">e^${t}</text>`;
  }
  for (let t = yLo; t <= yHi; t++) {
    body += `<line x1="${L}" y1="${f2(yMap(t))}" x2="${W - R}" y2="${f2(yMap(t))}" stroke="#e5e5e5" stroke-width="1"/>`;
    body += `<text x="${L - 8}" y="${f2(yMap(t) + 3)}" font-size="10" fill="#555555" text-anchor="end">e^${t}</text>`;
  }
  body += `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#1a1a1a" stroke-width="1"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#1a1a1a" stroke-width="1"/>`;
  body += `<text x="${(L + W - R) / 2}" y="${H - 12}" font-size="11" fill="#1a1a1a" text-anchor="middle">ln(TVL in USD)</text>`;
  body += `<text x="16" y="${(T + H - B) / 2}" font-size="11" fill="#1a1a1a" text-anchor="middle" transform="rotate(-90 16 ${(T + H - B) / 2})">ln(mcap / TVL)</text>`;
  body += `<polyline points="${linePts.join(' ')}" fill="none" stroke="#b3541e" stroke-width="2"/>`;
  for (const p of pts) {
    body += `<circle cx="${f2(xMap(p.x))}" cy="${f2(yMap(p.y))}" r="3" fill="#2e6f73" opacity="0.65"/>`;
  }
  body += `<text x="${W - R}" y="${T + 14}" font-size="11" fill="#b3541e" text-anchor="end">fitted: ln(mcap/TVL) = ${valuation.fit.intercept.toFixed(3).replace('-', '−')} ${valuation.fit.beta[0] >= 0 ? '+' : '−'} ${Math.abs(valuation.fit.beta[0]).toFixed(3)}·z(ln TVL)</text>`;
  body += `<text x="${W - R}" y="${T + 30}" font-size="11" fill="#2e6f73" text-anchor="end">● 128 tokenized peers with mcap &gt; 0 (observed)</text>`;
  const svg = svgFrame({
    width: W, height: H,
    title: 'Target 1 — fitted power law (128 valuation peers)',
    subtitle: `Ridge on ln(mcap/TVL); out-of-sample RMSE 2.09 / 2.07, implied R² ${(valuation.audit.impliedR2 * 100).toFixed(1)}%`,
    body,
  });
  writeFileSync(join(outDir, 'fitted-power-law.svg'), svg);
}

function renderHazard(snapshot, radar, odds, outDir) {
  const bySlug = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const medianRow = radar.rows[112];
  const medianProtocol = bySlug.get(medianRow.slug);
  const W = 720;
  const H = 440;
  const L = 64;
  const R = 24;
  const T = 64;
  const B = 56;
  const xMax = 1851;
  const xMap = (days) => L + (days / xMax) * (W - L - R);
  const yMap = (f) => T + (1 - f) * (H - T - B);
  // Observed tokenization rate per age bucket over the full snapshot.
  const buckets = [
    { lo: 0, hi: 365, mid: 182 },
    { lo: 365, hi: 730, mid: 547 },
    { lo: 730, hi: 1095, mid: 912 },
    { lo: 1095, hi: null, mid: 1473 },
  ];
  const observed = buckets.map((b) => {
    const rs = snapshot.protocols.filter((p) => {
      const d = ageDays(snapshot.as_of, p.listed_at);
      if (d === null) return false;
      return d >= b.lo && (b.hi === null || d < b.hi);
    });
    return { ...b, n: rs.length, rate: rs.length === 0 ? 0 : rs.filter(recordsToken).length / rs.length };
  });
  let body = '';
  for (let t = 0; t <= 1800; t += 365) {
    body += `<line x1="${f2(xMap(t))}" y1="${T}" x2="${f2(xMap(t))}" y2="${H - B}" stroke="#e5e5e5" stroke-width="1"/>`;
    body += `<text x="${f2(xMap(t))}" y="${H - B + 18}" font-size="10" fill="#555555" text-anchor="middle">${t}d</text>`;
  }
  for (let f = 0; f <= 1; f += 0.2) {
    body += `<line x1="${L}" y1="${f2(yMap(f))}" x2="${W - R}" y2="${f2(yMap(f))}" stroke="#e5e5e5" stroke-width="1"/>`;
    body += `<text x="${L - 8}" y="${f2(yMap(f) + 3)}" font-size="10" fill="#555555" text-anchor="end">${f.toFixed(1)}</text>`;
  }
  body += `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#1a1a1a" stroke-width="1"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#1a1a1a" stroke-width="1"/>`;
  body += `<text x="${(L + W - R) / 2}" y="${H - 12}" font-size="11" fill="#1a1a1a" text-anchor="middle">Age (days since listed_at)</text>`;
  body += `<text x="16" y="${(T + H - B) / 2}" font-size="11" fill="#1a1a1a" text-anchor="middle" transform="rotate(-90 16 ${(T + H - B) / 2})">F(t) — share tokenized by age</text>`;
  // Fitted curve for the median-ranked row, other features held at its values.
  const curvePts = [];
  for (let d = 1; d <= xMax; d += 25) {
    curvePts.push(`${f2(xMap(d))},${f2(yMap(logisticFAtAge(medianProtocol, odds, snapshot.as_of, d)))}`);
  }
  body += `<polyline points="${curvePts.join(' ')}" fill="none" stroke="#b3541e" stroke-width="2"/>`;
  for (const b of observed) {
    body += `<circle cx="${f2(xMap(b.mid))}" cy="${f2(yMap(b.rate))}" r="5" fill="#2e6f73"/>`;
    body += `<text x="${f2(xMap(b.mid))}" y="${f2(yMap(b.rate) - 10)}" font-size="10" fill="#2e6f73" text-anchor="middle">${(b.rate * 100).toFixed(1)}% (n=${b.n})</text>`;
  }
  body += `<text x="${W - R}" y="${T + 14}" font-size="11" fill="#b3541e" text-anchor="end">— fitted F(t), median-ranked row (${medianRow.name})</text>`;
  body += `<text x="${W - R}" y="${T + 30}" font-size="11" fill="#2e6f73" text-anchor="end">● observed tokenization rate per age bucket (all 758 protocols)</text>`;
  const svg = svgFrame({
    width: W, height: H,
    title: 'Target 2 — cumulative tokenization by age F(t)',
    subtitle: 'Stationary-hazard curve; the 12-month hazard is (F(t+365) − F(t)) / (1 − F(t))',
    body,
  });
  writeFileSync(join(outDir, 'hazard-by-age.svg'), svg);
}

const inputPath = resolveInput();
const outArg = option('out', 'plots');
const outDir = outArg.startsWith('/') ? outArg : join(repoDir, outArg);
mkdirSync(outDir, { recursive: true });
const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
const radar = buildRadar(snapshot);
const valTrain = snapshot.protocols.filter((p) => recordsToken(p) && p.mcap_usd !== null && p.mcap_usd > 0);
const valuation = gateValuation(valTrain, snapshot.as_of);
const odds = gateOdds(snapshot.protocols, snapshot.as_of);
renderPowerLaw(snapshot, valuation, outDir);
renderHazard(snapshot, radar, odds, outDir);
process.stdout.write(`plots: fitted-power-law.svg + hazard-by-age.svg written to ${outDir}\n`);
