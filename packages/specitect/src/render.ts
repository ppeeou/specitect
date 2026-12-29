import { formatDiagnostics } from './diagnostics.ts';
import type { Diagnostic } from './diagnostics.ts';
import { toRegistry } from './icons.ts';
import type { IconPack, IconRegistry } from './icons.ts';
import { computeLayout, crossedNames } from './layout.ts';
import type { Layout, PlacedIcon, Point, TextBlock } from './layout.ts';
import { isValidated, parse } from './parse.ts';
import { applyView } from './views.ts';
import type { Spec, SpecInput } from './schema.ts';
import { buildTheme, inlineVars } from './theme.ts';
import type { Theme } from './theme.ts';

export interface RenderOptions {
  /** A built theme, or CSS texts / built-in theme names layered on the base. */
  theme?: Theme | string | string[];
  /** Variable overrides, e.g. `{ '--sp-font-size': '16px' }`. Ignored when `theme` is a built theme. */
  vars?: Record<string, string>;
  icons?: IconRegistry | Iterable<IconPack>;
  /** Draw one of the spec's views instead of the whole spec. */
  view?: string;
  /**
   * Lay the inside of each group out across the flow of the diagram, alternating with each
   * level of nesting. A left-to-right diagram with groups becomes much narrower.
   */
  compact?: boolean;
  /**
   * Widest acceptable diagram, in px. If the diagram is wider, other arrangements are tried
   * in this order and the first that fits is used: compact, the other direction, the other
   * direction compact; then all of them again with the spacing tightened to 75% and to 55%;
   * then with the widest rows folded into two, which makes the diagram taller.
   * If none fits, the narrowest unfolded one is used and a warning says what makes it wide and
   * how far folding would get. A folded diagram comes with a `rows-folded` note on its cost.
   */
  maxWidth?: number;
  /** `false`: never fold wide rows to meet `maxWidth`. The diagram stays flatter and may stay too wide. Default true. */
  fold?: boolean;
  /** Stops the work when aborted, by rejecting with the signal's reason. For editors that draw again on every change. */
  signal?: AbortSignal;
  /** Multiplies the pixel size of the output. The viewBox, and so the drawing, is unchanged. */
  scale?: number;
  /** Omit the fixed pixel size so the SVG fills its container. */
  fluid?: boolean;
  /** Write variable values into the CSS, for renderers without custom property support. */
  inlineVars?: boolean;
}

export interface RenderResult {
  svg: string;
  /** Natural size in px, before `scale`. */
  width: number;
  height: number;
  /** The direction that was drawn. Differs from the spec when `maxWidth` turned the diagram. */
  direction: Spec['direction'];
  /** Whether groups were laid out across the flow, by `compact` or to meet `maxWidth`. */
  compact: boolean;
  /** 1, or the factor by which `maxWidth` tightened the theme's spacing. */
  spacing: number;
  /** Whether rows were folded into two to meet `maxWidth`. */
  folded: boolean;
  layout: Layout;
  /** Theme problems, layout problems such as a label with no free spot, and spec warnings when a plain object was passed. */
  diagnostics: Diagnostic[];
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (v: number) => String(Math.round(v * 100) / 100);

/**
 * A themable icon as a nested <svg>, so that `currentColor` in it resolves to the theme's icon
 * color. Anything that could run, load or restyle is removed: the icon becomes part of the document.
 */
function inlineIcon(icon: PlacedIcon): string {
  const source = icon.icon.svg;
  const open = /<svg\b([^>]*)>/i.exec(source);
  const close = source.lastIndexOf('</svg>');
  if (!open || close < 0) return '';
  const attrs = open[1]!
    .replace(/\s(?:xmlns(?::\w+)?|width|height|x|y|class|id|style)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .trim();
  const inner = source
    .slice(open.index + open[0].length, close)
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|foreignObject)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|foreignObject)\b[^>]*\/>/gi, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*(?:"(?!#)[^"]*"|'(?!#)[^']*')/gi, '')
    .replace(/\sid\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  const viewBox = /\bviewBox\s*=/i.test(attrs) ? '' : ` viewBox="0 0 ${num(icon.icon.width)} ${num(icon.icon.height)}"`;
  return `<svg class="sp-icon" x="${num(icon.x)}" y="${num(icon.y)}" width="${num(icon.width)}" height="${num(icon.height)}"${viewBox}${attrs ? ` ${attrs}` : ''}>${inner}</svg>`;
}

/** A short, stable id for a text (FNV-1a). */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

function toBase64(text: string): string {
  if (typeof Buffer !== 'undefined') return Buffer.from(text, 'utf8').toString('base64');
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function text(cls: string, block: TextBlock): string {
  if (block.lines.length === 0) return '';
  const attrs = `class="${cls}" font-size="${num(block.fontSize)}" text-anchor="${block.anchor}"`;
  if (block.lines.length === 1) {
    return `<text ${attrs} x="${num(block.x)}" y="${num(block.y)}">${esc(block.lines[0]!)}</text>`;
  }
  const spans = block.lines.map((line, i) => `<tspan x="${num(block.x)}" y="${num(block.y + i * block.lineHeight)}">${esc(line)}</tspan>`);
  return `<text ${attrs}>${spans.join('')}</text>`;
}

const dataTags = (tags: string[]) => (tags.length ? ` data-tags="${esc(tags.join(' '))}"` : '');

/** An arrowhead with its tip at `tip`, pointing away from `from`, and where the line should stop inside it. */
function arrowhead(tip: Point, from: Point, arrowSize: number): { path: string; stop: Point } {
  const length = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  const ux = (tip.x - from.x) / length;
  const uy = (tip.y - from.y) / length;
  const size = Math.min(arrowSize, length);
  const half = size * 0.42;
  const base = { x: tip.x - ux * size, y: tip.y - uy * size };
  return {
    path: `M${num(tip.x)} ${num(tip.y)}L${num(base.x - uy * half)} ${num(base.y + ux * half)}L${num(base.x + uy * half)} ${num(base.y - ux * half)}Z`,
    // The line stops inside the arrowhead so its square end does not show past the tip.
    stop: { x: tip.x - ux * size * 0.6, y: tip.y - uy * size * 0.6 },
  };
}

/** A polyline with rounded corners, with an arrowhead at the end and, for `both`, at the start too. */
function edgeShapes(points: Point[], radius: number, arrowSize: number, both: boolean): { line: string; arrows: string[] } {
  if (points.length < 2) return { line: '', arrows: [] };
  const head = arrowhead(points[points.length - 1]!, points[points.length - 2]!, arrowSize);
  const tail = both ? arrowhead(points[0]!, points[1]!, arrowSize) : undefined;
  const pts = [tail ? tail.stop : points[0]!, ...points.slice(1, -1), head.stop];
  let line = `M${num(pts[0]!.x)} ${num(pts[0]!.y)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = pts[i - 1]!;
    const corner = pts[i]!;
    const next = pts[i + 1]!;
    const inLen = Math.hypot(corner.x - prev.x, corner.y - prev.y);
    const outLen = Math.hypot(next.x - corner.x, next.y - corner.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    if (r < 0.5) {
      line += `L${num(corner.x)} ${num(corner.y)}`;
      continue;
    }
    const a = { x: corner.x - ((corner.x - prev.x) / inLen) * r, y: corner.y - ((corner.y - prev.y) / inLen) * r };
    const b = { x: corner.x + ((next.x - corner.x) / outLen) * r, y: corner.y + ((next.y - corner.y) / outLen) * r };
    line += `L${num(a.x)} ${num(a.y)}Q${num(corner.x)} ${num(corner.y)} ${num(b.x)} ${num(b.y)}`;
  }
  const last = pts[pts.length - 1]!;
  line += `L${num(last.x)} ${num(last.y)}`;
  return { line, arrows: tail ? [head.path, tail.path] : [head.path] };
}

/** Draw a computed layout. Icons are embedded as images so their artwork is never altered. */
export function toSvg(spec: Spec, layout: Layout, theme: Theme, options: Pick<RenderOptions, 'scale' | 'fluid' | 'inlineVars'> = {}): string {
  const t = theme.tokens;
  const encoded = new Map<string, string>();
  const image = (icon: PlacedIcon) => {
    if (icon.icon.themable) return inlineIcon(icon);
    let data = encoded.get(icon.ref);
    if (!data) {
      data = toBase64(icon.icon.svg);
      encoded.set(icon.ref, data);
    }
    return `<image class="sp-icon" x="${num(icon.x)}" y="${num(icon.y)}" width="${num(icon.width)}" height="${num(icon.height)}" href="data:image/svg+xml;base64,${data}"/>`;
  };

  // Every rule is tied to this diagram's theme, so diagrams with different themes can be inlined
  // in one page without styling each other. Diagrams with the same theme share the same rules.
  const themeId = hash(theme.css);
  const css = (options.inlineVars ? inlineVars(theme.css, theme.vars) : theme.css)
    .replace(/\.specitect(?![\w-])/g, `.specitect[data-theme="${themeId}"]`)
    .replace(/\]\]>/g, ']] >');
  const scale = options.scale ?? 1;
  const size = options.fluid ? '' : ` width="${num(layout.width * scale)}" height="${num(layout.height * scale)}"`;

  const out: string[] = [];
  out.push(
    `<svg xmlns="http://www.w3.org/2000/svg" class="specitect" data-theme="${themeId}" data-direction="${spec.direction}" viewBox="0 0 ${layout.width} ${layout.height}"${size} role="img" aria-label="${esc(spec.title)}">`,
    `<title>${esc(spec.title)}</title>`,
  );
  if (spec.description) out.push(`<desc>${esc(spec.description)}</desc>`);
  out.push(`<style><![CDATA[\n${css}]]></style>`);
  out.push(`<rect class="sp-bg" width="${layout.width}" height="${layout.height}"/>`);
  out.push(text('sp-title', layout.title));

  out.push('<g class="sp-groups">');
  for (const g of layout.groups) {
    out.push(`<g class="sp-group" data-id="${g.group.id}" data-kind="${g.group.kind}" data-depth="${g.depth}"${dataTags(g.group.tags)}>`);
    if (g.group.description) out.push(`<title>${esc(g.group.description)}</title>`);
    out.push(`<rect class="sp-group-box" x="${num(g.x)}" y="${num(g.y)}" width="${num(g.width)}" height="${num(g.height)}" rx="${num(t.groupRadius)}"/>`, '</g>');
  }
  out.push('</g>');

  out.push('<g class="sp-edges">');
  for (const e of layout.edges) {
    const { line, arrows } = edgeShapes(e.points, t.edgeRadius, t.arrowSize, e.edge.bidirectional);
    if (!line) continue;
    out.push(
      `<g class="sp-edge" data-from="${e.edge.from}" data-to="${e.edge.to}" data-kind="${e.edge.kind}"${e.edge.bidirectional ? ' data-bidirectional="true"' : ''}${dataTags(e.edge.tags)}>`,
      `<path class="sp-edge-line" d="${line}"/>`,
      ...arrows.map((d) => `<path class="sp-edge-arrow" d="${d}"/>`),
      '</g>',
    );
  }
  out.push('</g>');

  // Group names go above the edges, on a backdrop, so that a line entering a group does not run through its name.
  out.push('<g class="sp-group-labels">');
  for (const g of layout.groups) {
    const h = g.header;
    out.push(
      `<g class="sp-group" data-id="${g.group.id}" data-kind="${g.group.kind}" data-depth="${g.depth}"${dataTags(g.group.tags)}>`,
      `<rect class="sp-group-label-bg" x="${num(h.x)}" y="${num(h.y)}" width="${num(h.width)}" height="${num(h.height)}" rx="3"/>`,
    );
    if (g.icon) out.push(image(g.icon));
    out.push(text('sp-group-label', g.label), '</g>');
  }
  out.push('</g>');

  out.push('<g class="sp-nodes">');
  for (const n of layout.nodes) {
    const scaleOf = n.node.size === 'sm' ? t.sizeSm : n.node.size === 'lg' ? t.sizeLg : 1;
    const icon = n.icon ? ` data-icon="${esc(n.icon.ref)}"` : '';
    const role = n.node.role ? ` data-role="${n.node.role}"` : '';
    const group = n.node.group ? ` data-group="${n.node.group}"` : '';
    const count = n.node.count === undefined ? '' : ` data-count="${n.node.count}"`;
    const marked = n.node.markers.length ? ` data-markers="${n.node.markers.join(' ')}"` : '';
    const rx = num(t.nodeRadius * scaleOf);
    const c = n.card;
    out.push(`<g class="sp-node" data-id="${n.node.id}" data-size="${n.node.size}"${icon}${role}${group}${count}${marked}${dataTags(n.node.tags)}>`);
    if (n.node.description) out.push(`<title>${esc(n.node.description)}</title>`);
    if (n.node.count !== undefined) {
      // Identical instances: cards behind the front one, farthest first.
      const step = (n.width - c.width) / 2;
      for (const k of [2, 1]) out.push(`<rect class="sp-node-stack" x="${num(c.x + k * step)}" y="${num(c.y - k * step)}" width="${num(c.width)}" height="${num(c.height)}" rx="${rx}"/>`);
    }
    out.push(`<rect class="sp-node-box" x="${num(c.x)}" y="${num(c.y)}" width="${num(c.width)}" height="${num(c.height)}" rx="${rx}"/>`);
    for (const m of n.markers) out.push(`<circle class="sp-marker" data-marker="${m.id}" data-index="${m.index}" cx="${num(m.cx)}" cy="${num(m.cy)}" r="${num(m.r)}"/>`);
    if (n.icon) out.push(image(n.icon));
    out.push(text('sp-label', n.label));
    if (n.sublabel) out.push(text('sp-sublabel', n.sublabel));
    if (n.badge) {
      const b = n.badge.box;
      out.push(`<rect class="sp-count-bg" x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}" rx="${num(b.height / 2)}"/>`, text('sp-count-text', n.badge.text));
    }
    out.push('</g>');
  }
  out.push('</g>');

  if (layout.legend.length > 0) {
    out.push('<g class="sp-legend">');
    for (const item of layout.legend) {
      out.push(`<circle class="sp-marker" data-marker="${item.id}" data-index="${item.index}" cx="${num(item.cx)}" cy="${num(item.cy)}" r="${num(item.r)}"/>`, text('sp-legend-label', item.label));
    }
    out.push('</g>');
  }

  // Edge labels go last so that no line or box covers them.
  out.push('<g class="sp-edge-labels">');
  for (const e of layout.edges) {
    if (!e.label) continue;
    const b = e.label.box;
    out.push(
      `<g class="sp-edge" data-from="${e.edge.from}" data-to="${e.edge.to}" data-kind="${e.edge.kind}"${dataTags(e.edge.tags)}>`,
      `<rect class="sp-edge-label-bg" x="${num(b.x)}" y="${num(b.y)}" width="${num(b.width)}" height="${num(b.height)}" rx="${e.label.text.lines.length ? 3 : num(b.height / 2)}"/>`,
    );
    const step = e.label.step;
    if (step) out.push(`<circle class="sp-step-badge" cx="${num(step.cx)}" cy="${num(step.cy)}" r="${num(step.r)}"/>`, text('sp-step', step.text));
    out.push(text('sp-edge-label', e.label.text), '</g>');
  }
  out.push('</g>', '</svg>');
  return out.filter((part) => part !== '').join('\n') + '\n';
}

/** Spacing factors that `maxWidth` tries, in order. */
const SPACING_STEPS = [1, 0.75, 0.55];

/** The theme with the space between and around elements scaled. Text, icons and node padding keep their size. */
function tighten(theme: Theme, factor: number): Theme {
  if (factor === 1) return theme;
  const t = theme.tokens;
  const scale = (value: number) => Math.round(value * factor);
  return { ...theme, tokens: { ...t, gap: scale(t.gap), layerGap: scale(t.layerGap), groupPadding: scale(t.groupPadding), canvasPadding: scale(t.canvasPadding) } };
}

/**
 * What makes a layout as wide as it is, for the author to act on: the widest row of elements
 * that sit side by side, followed into a group when one group is the whole row, and any lines
 * that run outside the boxes.
 */
function widthReason(layout: Layout): string {
  type Item = { id: string; x: number; y: number; width: number; height: number; group: boolean };
  const itemsIn = (container: string | undefined): Item[] => [
    ...layout.groups.filter((g) => g.group.parent === container).map((g) => ({ id: g.group.id, x: g.x, y: g.y, width: g.width, height: g.height, group: true })),
    ...layout.nodes.filter((n) => n.node.group === container).map((n) => ({ id: n.node.id, x: n.x, y: n.y, width: n.width, height: n.height, group: false })),
  ];
  const widestRow = (items: Item[]): { row: Item[]; width: number } => {
    let best: { row: Item[]; width: number } = { row: [], width: 0 };
    for (const item of items) {
      const row = items.filter((other) => other.y < item.y + item.height && item.y < other.y + other.height);
      const width = Math.max(...row.map((r) => r.x + r.width)) - Math.min(...row.map((r) => r.x));
      if (width > best.width) best = { row: row.sort((a, b) => a.x - b.x), width };
    }
    return best;
  };
  const path: string[] = [];
  let found = widestRow(itemsIn(undefined));
  while (found.row.length === 1 && found.row[0]!.group) {
    path.push(found.row[0]!.id);
    const inner = widestRow(itemsIn(found.row[0]!.id));
    if (inner.row.length === 0) break;
    found = inner;
  }
  const names = found.row.slice(0, 8).map((item) => `"${item.id}"`).join(', ') + (found.row.length > 8 ? ', ...' : '');
  const where = path.length ? `Inside ${path.map((id) => `"${id}"`).join(' > ')}, ` : '';
  let reason = found.row.length > 1 ? `${where}${where ? 'the' : 'The'} widest row holds ${names} and is ${Math.round(found.width)} px wide.` : `${where}${where ? 'the' : 'The'} element ${names} alone is ${Math.round(found.width)} px wide.`;

  const boxes = [...layout.nodes, ...layout.groups];
  const left = Math.min(...boxes.map((b) => b.x));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const outside = layout.edges.filter((e) => e.points.some((p) => p.x < left - 4 || p.x > right + 4));
  if (outside.length > 0) {
    const extra = Math.round(Math.max(0, left - Math.min(...outside.flatMap((e) => e.points.map((p) => p.x)))) + Math.max(0, Math.max(...outside.flatMap((e) => e.points.map((p) => p.x))) - right));
    const edges = outside.slice(0, 4).map((e) => `${e.edge.from} -> ${e.edge.to}`).join(', ') + (outside.length > 4 ? ', ...' : '');
    reason += ` Another ${extra} px is taken by lines that run outside the boxes (${edges}).`;
  }
  return reason;
}

/** Pairs of siblings of which the second goes in a later layer. See `LayoutOptions.later`. */
type Later = readonly (readonly [string, string])[];

interface Arranged {
  spec: Spec;
  layout: Layout;
  compact: boolean;
  spacing: number;
  later: Later;
}

/** Extra room for what a line or a node covers. See `LayoutOptions`. */
interface Room {
  labelRoom: Map<number, number>;
  groupWidth: Map<string, number>;
}

type Arrange = (direction: Spec['direction'], crossed: boolean, spacing?: number, room?: Room, later?: Later, shorten?: boolean) => Promise<Arranged>;

/** Spacing factors at which rows are folded. At the theme's own spacing a folded diagram gets very tall. */
const FOLD_SPACING = [0.75, 0.55];
/** How many rows are looked at in each round, widest first, and how many layouts are tried per spacing. */
const FOLD_ROWS = 3;
const FOLD_BUDGET = 120;
/** What a px of height counts against a px of width: enough to prefer a fold that does not send lines far around. */
const FOLD_HEIGHT_WEIGHT = 0.1;

/**
 * Ways to fold a row of siblings into two. Only containers that flow top-down have rows that
 * folding makes narrower. A row is what one horizontal line passes through, so no two elements
 * of it are joined by a path (the later one would be further down), and an ordering between
 * them cannot close a cycle.
 */
function foldsOf({ spec, layout, compact }: Arranged): Later[] {
  const connected = new Set(spec.edges.flatMap((e) => [e.from, e.to]));
  const rows: { items: { id: string; x: number; width: number }[]; width: number }[] = [];
  for (const container of [undefined, ...layout.groups.map((g) => g.group.id)]) {
    const flowsDown = (spec.direction === 'down') !== (compact && container !== undefined);
    if (!flowsDown) continue;
    const items = [
      ...layout.groups.filter((g) => g.group.parent === container).map((g) => ({ id: g.group.id, x: g.x, y: g.y, width: g.width, height: g.height })),
      // Unconnected top-level nodes are placed below the diagram, not by ELK.
      ...layout.nodes.filter((n) => n.node.group === container && (container !== undefined || connected.has(n.node.id))).map((n) => ({ id: n.node.id, x: n.x, y: n.y, width: n.width, height: n.height })),
    ];
    const seen = new Set<string>();
    for (const item of items) {
      const line = item.y + item.height / 2;
      const row = items.filter((other) => other.y <= line && line <= other.y + other.height).sort((a, b) => a.x - b.x);
      const key = row.map((r) => r.id).join(' ');
      if (row.length < 2 || seen.has(key)) continue;
      seen.add(key);
      const last = row[row.length - 1]!;
      rows.push({ items: row, width: last.x + last.width - row[0]!.x });
    }
  }
  return rows
    .sort((a, b) => b.width - a.width)
    .slice(0, FOLD_ROWS)
    .flatMap(({ items }) => {
      const half = Math.ceil(items.length / 2);
      const moves = [
        // Every other element: the lines to the second row pass between those of the first.
        items.filter((_, i) => i % 2 === 1),
        items.filter((_, i) => i % 2 === 0),
        items.slice(half),
        items.slice(0, half),
        ...(items.length > 2 ? items.map((item) => [item]) : []),
      ];
      return moves.map((move): Later => {
        const stay = items.filter((item) => !move.includes(item));
        const center = (item: { x: number; width: number }) => item.x + item.width / 2;
        return move.map((item) => [stay.reduce((a, b) => (Math.abs(center(b) - center(item)) < Math.abs(center(a) - center(item)) ? b : a)).id, item.id] as const);
      });
    });
}

/**
 * Fold the widest rows, one after the other, until the diagram fits. ELK has no working way to
 * limit the width of a layer when groups are nested, but it keeps an order given as an edge.
 * Of the folds of a round that fit, the flattest diagram is taken; if none fits,
 * the narrowest, with a little weight on the height.
 */
async function foldToFit(start: Arranged, limit: number, arrangements: [Spec['direction'], boolean][], arrange: Arrange): Promise<Arranged> {
  const cost = (layout: Layout) => layout.width + FOLD_HEIGHT_WEIGHT * layout.height;
  const better = (a: Layout, b: Layout): boolean => {
    const [aFits, bFits] = [a.width <= limit, b.width <= limit];
    if (aFits !== bFits) return aFits;
    return aFits ? a.height < b.height : cost(a) < cost(b);
  };
  let narrowest = start;
  for (const spacing of FOLD_SPACING) {
    let best: Arranged | undefined;
    // The narrowest arrangement first: it needs the fewest folds, and the budget is shared.
    const starts = await Promise.all(arrangements.map(([direction, crossed]) => arrange(direction, crossed, spacing)));
    let budget = FOLD_BUDGET;
    for (let current of starts.sort((a, b) => a.layout.width - b.layout.width)) {
      while (current.layout.width > limit && budget > 0) {
        let next = current;
        for (const fold of foldsOf(current)) {
          if (budget-- <= 0) break;
          const candidate = await arrange(current.spec.direction, current.compact, spacing, undefined, [...current.later, ...fold]);
          if (candidate.layout.width < current.layout.width && (next === current || better(candidate.layout, next.layout))) next = candidate;
        }
        if (next === current) break;
        current = next;
      }
      if (current.layout.width < narrowest.layout.width) narrowest = current;
      if (current.layout.width <= limit && (!best || current.layout.height < best.layout.height)) best = current;
    }
    if (best) return best;
  }
  return narrowest;
}

/** How often a layout is repeated with more room where something is covered, and how much a label gets each time. */
const ROOM_ATTEMPTS = 4;
const LABEL_ROOM_STEP = 16;

/** Indexes of the edges whose label found no free spot. */
const coveringLabels = (layout: Layout): number[] => layout.diagnostics.filter((d) => d.code === 'label-overlap').map((d) => Number(d.path!.slice('edges['.length, -'].label'.length)));

function resolveTheme(options: RenderOptions): Theme {
  const theme = options.theme;
  if (theme && typeof theme === 'object' && !Array.isArray(theme)) return theme;
  const layers = theme === undefined ? [] : Array.isArray(theme) ? theme : [theme];
  return buildTheme(options.vars ? { layers, vars: options.vars } : { layers });
}

/**
 * Lay out and draw a spec. The same spec, theme and icons always give the same SVG.
 * Pass the spec that `parse` returned, or a plain object, which is validated first.
 * An invalid object throws with the same report that `parse` gives.
 */
export async function render(input: Spec | SpecInput, options: RenderOptions = {}): Promise<RenderResult> {
  const theme = resolveTheme(options);
  const icons = toRegistry(options.icons);
  const diagnostics = [...theme.diagnostics];
  let spec: Spec;
  if (isValidated(input)) {
    spec = input;
  } else {
    const result = parse(input, { icons });
    if (!result.spec) throw new Error(`render() was given an invalid spec:\n${formatDiagnostics(result.diagnostics, 'spec')}`);
    spec = result.spec;
    diagnostics.push(...result.diagnostics);
  }
  if (options.view !== undefined) {
    const viewed = applyView(spec, options.view);
    if (!viewed.spec) throw new Error(formatDiagnostics(viewed.diagnostics, 'spec'));
    spec = viewed.spec;
  }
  let compact = options.compact === true;
  const arrange: Arrange = async (direction, crossed, spacing = 1, room, later = [], shorten = false) => {
    options.signal?.throwIfAborted();
    const arranged: Spec = direction === spec.direction ? spec : { ...spec, direction };
    return computeLayout(arranged, tighten(theme, spacing), icons, { groups: crossed ? 'cross' : 'same', later, shorten, ...room }).then((layout) => ({ spec: arranged, layout, compact: crossed, spacing, later }));
  };
  let chosen = await arrange(spec.direction, compact);
  const limit = options.maxWidth;
  /** The size the diagram would have without folded rows, when they were folded. */
  let unfolded: string | undefined;
  if (limit !== undefined && chosen.layout.width > limit) {
    const other = spec.direction === 'right' ? 'down' : 'right';
    const hasGroups = spec.groups.length > 0;
    const arrangements: [Spec['direction'], boolean][] = [[spec.direction, compact]];
    if (!compact && hasGroups) arrangements.push([spec.direction, true]);
    arrangements.push([other, compact]);
    if (!compact && hasGroups) arrangements.push([other, true]);
    // Every arrangement at the theme's spacing first, then again with the spacing tightened:
    // rearranging keeps the look of the theme, tightening does not.
    let narrowest = chosen;
    search: for (const spacing of SPACING_STEPS) {
      for (const [direction, crossed] of arrangements) {
        if (spacing === 1 && direction === spec.direction && crossed === compact) continue;
        const candidate = await arrange(direction, crossed, spacing);
        if (candidate.layout.width < narrowest.layout.width) narrowest = candidate;
        if (candidate.layout.width <= limit) break search;
      }
    }
    chosen = narrowest;
    if (chosen.layout.width > limit) {
      const size = ({ layout }: Arranged) => `${layout.width} x ${layout.height} px`;
      const folded = options.fold === false ? narrowest : await foldToFit(narrowest, limit, arrangements, arrange);
      if (folded.layout.width <= limit) {
        chosen = folded;
        unfolded = size(narrowest);
      } else {
        // Folding makes a diagram taller. That is only worth it when it then fits.
        const reachable = folded.layout.width < narrowest.layout.width ? ` Folding wide rows does not reach ${limit} px either, so it was not done: --max-width ${folded.layout.width} would give about ${size(folded)}.` : '';
        diagnostics.push({
          severity: 'warning',
          code: 'too-wide',
          message: `The diagram is ${chosen.layout.width} px wide in its narrowest arrangement, more than the ${limit} px asked for.`,
          hint: `${widthReason(chosen.layout)} Put fewer elements side by side, or split the diagram.${reachable}`,
        });
      }
    }
  }
  if (options.compact === true && limit === undefined && spec.groups.length > 0) {
    // Compact helps when groups hold chains. With few groups and many edges between them it is wider.
    const normal = await arrange(spec.direction, false);
    if (normal.layout.width < chosen.layout.width) {
      diagnostics.push({
        severity: 'warning',
        code: 'compact-wider',
        message: `The compact layout is ${chosen.layout.width} px wide, wider than the normal layout (${normal.layout.width} px).`,
        hint: 'Render without --compact, or use --max-width to have the narrowest arrangement chosen.',
      });
    }
  }
  // A label without a free spot gets more room, a group whose name is crossed by a line gets wider,
  // and the diagram is laid out again. Shortening the label does not help its author: ELK then
  // narrows the gap by the same amount.
  const room: Room = { labelRoom: new Map(), groupWidth: new Map() };
  const flaws = (layout: Layout) => ({ labels: layout.diagnostics.length, names: crossedNames(layout) });
  // Shorter lines do not change the size, so they are looked for once the arrangement is settled.
  if (chosen.compact && spec.groups.length > 0) chosen = await arrange(chosen.spec.direction, true, chosen.spacing, room, chosen.later, true);
  let current = chosen;
  let found = flaws(current.layout);
  let fewest = found;
  for (let attempt = 0; attempt < ROOM_ATTEMPTS && (found.labels > 0 || found.names.size > 0); attempt++) {
    for (const index of coveringLabels(current.layout)) room.labelRoom.set(index, (room.labelRoom.get(index) ?? 0) + LABEL_ROOM_STEP);
    for (const [id, width] of found.names) room.groupWidth.set(id, Math.max(width, room.groupWidth.get(id) ?? 0));
    current = await arrange(chosen.spec.direction, chosen.compact, chosen.spacing, room, chosen.later, true);
    found = flaws(current.layout);
    const fits = limit === undefined || current.layout.width <= Math.max(limit, chosen.layout.width);
    if (fits && (found.labels < fewest.labels || (found.labels === fewest.labels && found.names.size < fewest.names.size))) {
      chosen = current;
      fewest = found;
    }
  }

  const layout = chosen.layout;
  spec = chosen.spec;
  compact = chosen.compact;
  if (unfolded !== undefined) {
    diagnostics.push({
      severity: 'info',
      code: 'rows-folded',
      message: `Wide rows were folded into two to fit ${limit} px. The diagram is ${layout.width} x ${layout.height} px; without folding it is about ${unfolded}.`,
      hint: 'If it is too tall or lines run far around, give --max-width a larger value, turn folding off with --no-fold, or split the diagram.',
    });
  }
  diagnostics.push(...layout.diagnostics);
  return { svg: toSvg(spec, layout, tighten(theme, chosen.spacing), options), width: layout.width, height: layout.height, direction: spec.direction, compact, spacing: chosen.spacing, folded: chosen.later.length > 0, layout, diagnostics };
}
