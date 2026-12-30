/** Pure board data definitions and column/sort helpers, independent of rendering. */

/** Project attributes that can be shown as columns in the board's project table.
 *  The four "repo meta" columns (issues/prs/localVersion/latestVersion) come from the GitHub
 *  fetch for a workspace with a repo mapping configured (`src/core/github.ts`): open counts and
 *  the latest release from the API, `localVersion` from the mapping itself. When the host
 *  exposes the same fields on the workspace record, that value is the fallback, and with
 *  neither source the cell renders a `—` placeholder. */
export interface ProjectColumn {
  key: string;
  labelKey: string;
  type: string;
  hintKey: string;
}

export const PROJECT_COLUMNS: ProjectColumn[] = [
  { key: 'total', labelKey: 'settings.pc.total', type: '#', hintKey: 'col.hint.total' },
  { key: 'issues', labelKey: 'settings.pc.issues', type: '#', hintKey: 'col.hint.issues' },
  { key: 'prs', labelKey: 'settings.pc.prs', type: '#', hintKey: 'col.hint.prs' },
  { key: 'localVersion', labelKey: 'settings.pc.localVersion', type: '#', hintKey: 'col.hint.localVersion' },
  { key: 'latestVersion', labelKey: 'settings.pc.latestVersion', type: '#', hintKey: 'col.hint.latestVersion' },
  { key: 'lastUpdated', labelKey: 'settings.pc.lastUpdated', type: '◷', hintKey: 'col.hint.lastUpdated' }
];

/** Compare dotted version strings numerically, so `1.10` sorts after `1.9` (a plain
 *  `localeCompare` would put `1.10` before `1.9`). Unknown/`—` sorts last. */
export function compareVersions(a: string | null | undefined, b: string | null | undefined): number {
  const aParts = parseVersion(a);
  const bParts = parseVersion(b);
  if (aParts === null && bParts === null) return 0;
  if (aParts === null) return 1;
  if (bParts === null) return -1;
  const len = Math.max(aParts.length, bParts.length);
  for (let i = 0; i < len; i += 1) {
    const x = aParts[i] || 0;
    const y = bParts[i] || 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

export function parseVersion(value: string | null | undefined): number[] | null {
  if (!value) return null;
  const match = /^[vV]?(\d+(?:\.\d+)*)/.exec(value.trim());
  if (!match) return null;
  return match[1].split('.').map((part) => Number(part) || 0);
}

/** Numeric sort key for a dotted version string, so `1.10` sorts after `1.9` (a plain
 *  string comparison would not). Segments are padded to a fixed count so different-length
 *  versions compare numerically (missing segments count as 0, matching compareVersions).
 *  Unknown/`—` maps to -1 and sinks to the bottom. Pre-release suffixes are ignored. */
export function versionSortKey(value: string | undefined): number {
  const parts = parseVersion(value);
  if (!parts) return -1;
  let key = 0;
  for (let i = 0; i < 6; i += 1) key = key * 1000 + (parts[i] || 0);
  return key;
}

export const SORT_DIR_DEFAULT: Record<string, 'asc' | 'desc'> = {
  title: 'asc',
  project: 'asc',
  status: 'desc',
  kind: 'asc',
  running: 'desc',
  current: 'desc',
  preset: 'asc',
  updatedAt: 'desc',
  name: 'asc',
  appearance: 'asc',
  total: 'desc',
  issues: 'desc',
  prs: 'desc',
  localVersion: 'desc',
  latestVersion: 'desc',
  lastUpdated: 'desc'
};
