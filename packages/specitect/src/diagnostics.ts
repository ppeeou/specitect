/** `info` is not a problem: it says what a choice cost, and `--strict` ignores it. */
export type Severity = 'error' | 'warning' | 'info';

/**
 * One problem found in a spec or theme.
 * `code` is stable and safe to branch on. `hint` says how to fix it.
 */
export interface Diagnostic {
  severity: Severity;
  code: string;
  message: string;
  /** Location in the spec, e.g. `edges[2].to`. */
  path?: string;
  /** 1-based. */
  line?: number;
  /** 1-based. */
  column?: number;
  hint?: string;
}

export function hasErrors(diagnostics: Diagnostic[]): boolean {
  return diagnostics.some((d) => d.severity === 'error');
}

const SEVERITIES: Severity[] = ['error', 'warning', 'info'];

export function sortDiagnostics(diagnostics: Diagnostic[]): Diagnostic[] {
  return [...diagnostics].sort(
    (a, b) =>
      (a.line ?? Infinity) - (b.line ?? Infinity) ||
      (a.column ?? Infinity) - (b.column ?? Infinity) ||
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
  );
}

export function summarize(diagnostics: Diagnostic[]): string {
  const count = (severity: Severity) => diagnostics.filter((d) => d.severity === severity).length;
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const notes = count('info');
  return `${plural(count('error'), 'error')}, ${plural(count('warning'), 'warning')}${notes ? `, ${plural(notes, 'note')}` : ''}`;
}

/** Human-readable report. Every entry has a location, a cause and, when known, a fix. */
export function formatDiagnostics(diagnostics: Diagnostic[], file = '<input>'): string {
  return diagnostics
    .map((d) => {
      const where = d.line === undefined ? file : `${file}:${d.line}:${d.column ?? 1}`;
      const head = `${where} ${d.severity} ${d.code}${d.path ? ` ${d.path}` : ''}`;
      const lines = [head, `  ${d.message}`];
      if (d.hint) lines.push(`  hint: ${d.hint}`);
      return lines.join('\n');
    })
    .join('\n');
}

function levenshtein(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row.push(Math.min(row[j - 1]! + 1, prev[j]! + 1, prev[j - 1]! + cost));
    }
    prev = row;
  }
  return prev[b.length]!;
}

/** The candidate most similar to `input`, if any is close enough to be a likely typo. */
export function closest(input: string, candidates: Iterable<string>): string | undefined {
  const needle = input.toLowerCase();
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  let best: string | undefined;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    if (squash(candidate) === squash(input) && squash(input) !== '') return candidate;
    const distance = levenshtein(needle, candidate.toLowerCase());
    if (distance < bestDistance) {
      best = candidate;
      bestDistance = distance;
    }
  }
  const limit = Math.max(2, Math.floor(needle.length / 3));
  if (bestDistance <= limit) return best;
  // An abbreviation: "net" for "network". Only when it points to exactly one candidate.
  const expansions = needle.length >= 2 ? [...candidates].filter((c) => c.toLowerCase().startsWith(needle)) : [];
  return expansions.length === 1 ? expansions[0] : undefined;
}
