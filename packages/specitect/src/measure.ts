// Text width estimation. Layout runs without a DOM, so widths come from per-character
// averages of common sans-serif fonts. Themes with unusually wide or narrow fonts can
// correct the estimate with --sp-text-width-factor.

const NARROW = new Set("iljI.,:;'|!");
const SEMI_NARROW = new Set('ftr()[]{}-"*/\\');
const WIDE = new Set('mwMW@%');
const SAFETY = 1.05;

function isFullWidth(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x11ff) || // Hangul Jamo
    (code >= 0x2e80 && code <= 0xa4cf) || // CJK, Kana, Bopomofo
    (code >= 0xac00 && code <= 0xd7a3) || // Hangul syllables
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe4f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    code >= 0x1f000 // emoji and supplementary ideographs
  );
}

/** Estimated advance width of one character, in em. */
export function charWidth(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code < 0x20) return 0;
  if (code === 0x20) return 0.28;
  if (code < 0x7f) {
    if (NARROW.has(ch)) return 0.28;
    if (SEMI_NARROW.has(ch)) return 0.36;
    if (WIDE.has(ch)) return 0.88;
    if (code >= 0x41 && code <= 0x5a) return 0.68;
    if (code >= 0x30 && code <= 0x39) return 0.58;
    if (code >= 0x61 && code <= 0x7a) return 0.55;
    return 0.6;
  }
  return isFullWidth(code) ? 1 : 0.62;
}

export function textWidth(text: string, fontSize: number, factor = 1): number {
  let em = 0;
  for (const ch of text) em += charWidth(ch);
  return em * fontSize * factor * SAFETY;
}

const splitsParentheses = (line: string) => line.split('(').length !== line.split(')').length;

/**
 * Split words into `count` consecutive lines that all fit, so that the widest line is as narrow
 * as possible. A break inside parentheses counts as wider than it is, so it is chosen last.
 */
function balance(words: string[], count: number, width: (s: string) => number, maxWidth: number): string[] {
  const cost = (line: string) => {
    const w = width(line);
    return w > maxWidth ? Infinity : splitsParentheses(line) ? w * 1.5 : w;
  };
  const memo = new Map<string, { widest: number; lines: string[] }>();
  const solve = (start: number, left: number): { widest: number; lines: string[] } => {
    const key = `${start}:${left}`;
    const known = memo.get(key);
    if (known) return known;
    let best = { widest: Infinity, lines: [] as string[] };
    if (left === 1) {
      const line = words.slice(start).join(' ');
      best = { widest: cost(line), lines: [line] };
    } else {
      for (let end = start + 1; end <= words.length - (left - 1); end++) {
        const line = words.slice(start, end).join(' ');
        const rest = solve(end, left - 1);
        const widest = Math.max(cost(line), rest.widest);
        if (widest < best.widest) best = { widest, lines: [line, ...rest.lines] };
      }
    }
    memo.set(key, best);
    return best;
  };
  return solve(0, count).lines;
}


/**
 * Word wrap. The number of lines is the fewest that fit; within that, lines are evened out,
 * so "Payment provider (external API)" breaks before the parenthesis rather than inside it.
 * Words longer than the line are broken by character, which also wraps CJK text.
 */
export function wrapText(text: string, maxWidth: number, fontSize: number, factor = 1): string[] {
  const width = (s: string) => textWidth(s, fontSize, factor);
  const fits = (s: string) => width(s) <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    const first = lines.length;
    let brokeWord = false;
    let line = '';
    for (const word of words) {
      const joined = line ? `${line} ${word}` : word;
      if (fits(joined)) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      if (fits(word)) {
        line = word;
        continue;
      }
      brokeWord = true;
      for (const ch of word) {
        if (line && !fits(line + ch)) {
          lines.push(line);
          line = ch;
        } else {
          line += ch;
        }
      }
    }
    lines.push(line);
    const count = lines.length - first;
    if (!brokeWord && count > 1) {
      const balanced = balance(words, count, width, maxWidth);
      if (balanced.length === count) lines.splice(first, count, ...balanced);
    }
  }
  return lines;
}
