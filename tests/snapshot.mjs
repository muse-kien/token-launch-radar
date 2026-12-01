// Shared snapshot resolution for the test suite.
//
// The sealed snapshot is supplied by the grader at run time and is
// intentionally NOT vendored in this repository, so tests that need the
// real snapshot resolve it from, in order:
//   1. the RADAR_SNAPSHOT environment variable, when set;
//   2. a repo-local input/snapshot.json, when one is present;
//   3. the sibling kit copy at
//      ../token-radar-kit/token-radar-01-kit/input/snapshot.json,
//      when that checkout sits next to this repository.
// resolveSnapshot returns the first candidate that exists, or null.
// Tests that need the real snapshot skip (with SKIP_NO_SNAPSHOT as the
// reason) when it returns null; synthetic-fixture tests never call it.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKIP_NO_SNAPSHOT =
  'no sealed snapshot found (set RADAR_SNAPSHOT or place input/snapshot.json) — skipping real-snapshot test';

export function resolveSnapshot() {
  const repoDir = fileURLToPath(new URL('..', import.meta.url));
  const candidates = [];
  if (process.env.RADAR_SNAPSHOT) candidates.push(process.env.RADAR_SNAPSHOT);
  candidates.push(join(repoDir, 'input', 'snapshot.json'));
  candidates.push(
    join(repoDir, '..', 'token-radar-kit', 'token-radar-01-kit', 'input', 'snapshot.json'),
  );
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}
