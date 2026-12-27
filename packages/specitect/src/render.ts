import { formatDiagnostics } from './diagnostics.ts';
import type { Diagnostic } from './diagnostics.ts';
import { toRegistry } from './icons.ts';
import type { IconPack, IconRegistry } from './icons.ts';
import { computeLayout } from './layout.ts';
import type { Layout, PlacedIcon, Point, TextBlock } from './layout.ts';
import { isValidated, parse } from './parse.ts';
import type { Spec, SpecInput } from './schema.ts';
import { buildTheme, inlineVars } from './theme.ts';
import type { Theme } from './theme.ts';

export interface RenderOptions {
  /** A built theme, or CSS texts / built-in theme names layered on the base. */
  theme?: Theme | string | string[];
  /** Variable overrides, e.g. `{ '--sp-font-size': '16px' }`. Ignored when `theme` is a built theme. */
  vars?: Record<string, string>;
  icons?: IconRegistry | Iterable<IconPack>;
  /**
   * Lay the inside of each group out across the flow of the diagram, alternating with each
   * level of nesting. A left-to-right diagram with groups becomes much narrower.
   */
  compact?: boolean;
  /**
   * Widest acceptable diagram, in px. If the diagram is wider, other arrangements are tried
   * in this order and the first that fits is used: compact, the other direction, the other
   * direction compact. If none fits, the narrowest is used and a warning says so.
   */
  maxWidth?: number;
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
    const icon = n.node.icon ? ` data-icon="${esc(n.node.icon)}"` : '';
    const group = n.node.group ? ` data-group="${n.node.group}"` : '';
    const count = n.node.count === undefined ? '' : ` data-count="${n.node.count}"`;
    const rx = num(t.nodeRadius * scaleOf);
    const c = n.card;
    out.push(`<g class="sp-node" data-id="${n.node.id}" data-size="${n.node.size}"${icon}${group}${count}${dataTags(n.node.tags)}>`);
    if (n.node.description) out.push(`<title>${esc(n.node.description)}</title>`);
    if (n.node.count !== undefined) {
      // Identical instances: cards behind the front one, farthest first.
      const step = (n.width - c.width) / 2;
      for (const k of [2, 1]) out.push(`<rect class="sp-node-stack" x="${num(c.x + k * step)}" y="${num(c.y - k * step)}" width="${num(c.width)}" height="${num(c.height)}" rx="${rx}"/>`);
    }
    out.push(`<rect class="sp-node-box" x="${num(c.x)}" y="${num(c.y)}" width="${num(c.width)}" height="${num(c.height)}" rx="${rx}"/>`);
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
  let compact = options.compact === true;
  const arrange = (direction: Spec['direction'], crossed: boolean) => {
    const arranged: Spec = direction === spec.direction ? spec : { ...spec, direction };
    return computeLayout(arranged, theme, icons, { groups: crossed ? 'cross' : 'same' }).then((layout) => ({ spec: arranged, layout, compact: crossed }));
  };
  let chosen = await arrange(spec.direction, compact);
  const limit = options.maxWidth;
  if (limit !== undefined && chosen.layout.width > limit) {
    const other = spec.direction === 'right' ? 'down' : 'right';
    const hasGroups = spec.groups.length > 0;
    const alternatives: [Spec['direction'], boolean][] = [];
    if (!compact && hasGroups) alternatives.push([spec.direction, true]);
    alternatives.push([other, compact]);
    if (!compact && hasGroups) alternatives.push([other, true]);
    let narrowest = chosen;
    for (const [direction, crossed] of alternatives) {
      const candidate = await arrange(direction, crossed);
      if (candidate.layout.width < narrowest.layout.width) narrowest = candidate;
      if (candidate.layout.width <= limit) break;
    }
    chosen = narrowest;
    if (chosen.layout.width > limit) {
      diagnostics.push({
        severity: 'warning',
        code: 'too-wide',
        message: `The diagram is ${chosen.layout.width} px wide in its narrowest arrangement, more than the ${limit} px asked for.`,
        hint: 'Split it into several diagrams, remove a level of nested groups, or shorten labels.',
      });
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
  const layout = chosen.layout;
  spec = chosen.spec;
  compact = chosen.compact;
  diagnostics.push(...layout.diagnostics);
  return { svg: toSvg(spec, layout, theme, options), width: layout.width, height: layout.height, direction: spec.direction, compact, layout, diagnostics };
}
