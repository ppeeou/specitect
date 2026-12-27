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

/** Greedy word wrap. Words longer than the line are broken by character, which also wraps CJK text. */
export function wrapText(text: string, maxWidth: number, fontSize: number, factor = 1): string[] {
  const fits = (s: string) => textWidth(s, fontSize, factor) <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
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
  }
  return lines;
}
