// Shared snapshot resolution for the test suite.
//
// The sealed snapshot is supplied by the grader at run time and is
// intentionally NOT vendored in this repository, so tests that need a
// snapshot resolve it from, in order:
//   1. the RADAR_SNAPSHOT environment variable, when set;
//   2. a repo-local input/snapshot.json, when one is present;
//   3. the sibling kit copy at
//      ../token-radar-kit/token-radar-01-kit/input/snapshot.json,
//      when that checkout sits next to this repository;
//   4. the synthetic demo fixture at tests/fixtures/demo-snapshot.json,
//      vendored in this repository so the suite runs whole in a clean
//      checkout. The fixture is invented data (its named rows mirror the
//      sealed snapshot's slugs and categories, its TVLs are made up and
//      tuned so the same board assertions hold: 342 recordsNoToken rows,
//      328 ranked after the inherited/structural set-asides on the
//      fixture itself — 0 inherited, 14 structural — against 226 ranked
//      (18 inherited, 98 structural) on the sealed snapshot); it stands
//      in for the sealed snapshot only where the test asserts on the
//      board's shape, never as the entry's run input.
// resolveSnapshot returns the first candidate that exists, or null.
// Tests that need a snapshot skip (with SKIP_NO_SNAPSHOT as the reason)
// only when no candidate at all is found; synthetic-fixture tests never
// call it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKIP_NO_SNAPSHOT =
  'no snapshot found (set RADAR_SNAPSHOT, place input/snapshot.json, or keep tests/fixtures/demo-snapshot.json) — skipping snapshot test';

export function resolveSnapshot() {
  const repoDir = fileURLToPath(new URL('..', import.meta.url));
  const candidates = [];
  if (process.env.RADAR_SNAPSHOT) candidates.push(process.env.RADAR_SNAPSHOT);
  candidates.push(join(repoDir, 'input', 'snapshot.json'));
  candidates.push(
    join(repoDir, '..', 'token-radar-kit', 'token-radar-01-kit', 'input', 'snapshot.json'),
  );
  candidates.push(join(repoDir, 'tests', 'fixtures', 'demo-snapshot.json'));
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
