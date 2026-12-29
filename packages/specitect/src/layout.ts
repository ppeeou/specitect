import * as elkModule from 'elkjs/lib/elk.bundled.js';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { Diagnostic } from './diagnostics.ts';
import type { Icon, IconRegistry } from './icons.ts';
import { textWidth, wrapText } from './measure.ts';
import { shortenRoutes } from './route.ts';
import { MARKER_COLORS, ROLE_PACK } from './schema.ts';
import type { Spec, SpecEdge, SpecGroup, SpecNode } from './schema.ts';
import type { Theme } from './theme.ts';

export interface Point {
  x: number;
  y: number;
}

export interface Box extends Point {
  width: number;
  height: number;
}

export interface TextBlock {
  lines: string[];
  x: number;
  /** Baseline of the first line. */
  y: number;
  fontSize: number;
  /** Distance between baselines, px. */
  lineHeight: number;
  anchor: 'start' | 'middle';
}

export interface PlacedIcon extends Box {
  ref: string;
  icon: Icon;
}

/** The box is the whole footprint. For a node with `count` it includes the cards drawn behind. */
export interface NodeLayout extends Box {
  node: SpecNode;
  /** The front card: where the border, icon and text are drawn. */
  card: Box;
  icon?: PlacedIcon;
  label: TextBlock;
  sublabel?: TextBlock;
  /** For a numeric `count`: the "x3" badge on the corner of the front card. */
  badge?: { box: Box; text: TextBlock };
  /** Dots on the top border of the card, one per marker the node carries. */
  markers: MarkerDot[];
}

/** `index` is 1 to MARKER_COLORS and picks the color; it follows the order of the spec's markers. */
export interface MarkerDot {
  id: string;
  index: number;
  cx: number;
  cy: number;
  r: number;
}

export interface GroupLayout extends Box {
  group: SpecGroup;
  /** 0 for top-level groups. */
  depth: number;
  /** The area of the icon and label, which is given a backdrop so that lines passing behind stay out of the text. */
  header: Box;
  icon?: PlacedIcon;
  label: TextBlock;
}

export interface EdgeLayout {
  edge: SpecEdge;
  index: number;
  points: Point[];
  /** `text.lines` is empty for an edge that has a step number but no label. */
  label?: { box: Box; text: TextBlock; step?: { cx: number; cy: number; r: number; text: TextBlock } };
}

export interface LegendItem extends MarkerDot {
  label: TextBlock;
}

export interface Layout {
  /** What each marker color stands for, in a row below the diagram. Empty without markers. */
  legend: LegendItem[];
  /** Problems that only show once everything is placed, such as a label with no free spot. */
  diagnostics: Diagnostic[];
  width: number;
  height: number;
  title: TextBlock;
  groups: GroupLayout[];
  nodes: NodeLayout[];
  edges: EdgeLayout[];
}

type ElkCtor = new () => { layout(graph: ElkNode): Promise<ElkNode> };
// elkjs is CommonJS; depending on the loader the constructor is the default export or nested one deeper.
const elkExport = (elkModule as unknown as { default: unknown }).default;
const ELK = (typeof elkExport === 'function' ? elkExport : (elkExport as { default: unknown }).default) as ElkCtor;

/** Baseline offset that centers a line of text vertically within its line box. */
const baseline = (lineHeight: number, fontSize: number) => lineHeight / 2 + fontSize * 0.35;

const round = (v: number) => Math.round(v * 100) / 100;

interface Measured {
  width: number;
  height: number;
  icon?: PlacedIcon;
  label: TextBlock;
  card?: Box;
  sublabel?: TextBlock;
  badge?: { box: Box; text: TextBlock };
}

/** How far each card behind a node with `count` is offset, and how many are drawn. */
const STACK_STEP = 5;
const STACK_CARDS = 2;

/** The theme's variant of an icon when the pack has one (`aws:user-dark` in a dark theme), else the icon itself. */
function resolveIcon(ref: string, variant: string, icons: IconRegistry): Icon | undefined {
  return (variant ? icons.resolve(`${ref}-${variant}`) : undefined) ?? icons.resolve(ref);
}

function fitIcon(ref: string, icon: Icon, size: number): PlacedIcon {
  const k = size / Math.max(icon.width, icon.height);
  return { ref, icon, x: 0, y: 0, width: icon.width * k, height: icon.height * k };
}

function measureNode(node: SpecNode, theme: Theme, icons: IconRegistry): Measured {
  const t = theme.tokens;
  const scale = node.size === 'sm' ? t.sizeSm : node.size === 'lg' ? t.sizeLg : 1;
  const fontSize = t.fontSize * scale;
  const lineHeight = fontSize * t.lineHeight;
  const subSize = t.sublabelFontSize * scale;
  const subLine = subSize * t.lineHeight;
  const pad = t.nodePadding * scale;
  const gap = pad * 0.6;
  // A node that names its role but no product icon is drawn with the icon of the role.
  const iconRef = node.icon ?? (node.role ? `${ROLE_PACK}:${node.role}` : undefined);
  const resolved = iconRef ? resolveIcon(iconRef, t.iconVariant, icons) : undefined;
  const icon = resolved ? fitIcon(iconRef!, resolved, t.iconSize * scale) : undefined;
  const row = t.nodeLayout === 'row';
  const iconSpace = row && icon ? icon.width + gap : 0;
  const maxText = Math.max(t.nodeMaxWidth * scale - 2 * pad - iconSpace, fontSize * 4);
  const lines = wrapText(node.label, maxText, fontSize, t.textWidthFactor);
  const subLines = node.sublabel ? wrapText(node.sublabel, maxText, subSize, t.textWidthFactor) : [];
  const textW = Math.max(
    ...lines.map((line) => textWidth(line, fontSize, t.textWidthFactor)),
    ...subLines.map((line) => textWidth(line, subSize, t.textWidthFactor)),
  );
  const subGap = subLines.length ? 2 * scale : 0;
  const textH = lines.length * lineHeight + subGap + subLines.length * subLine;
  const minWidth = t.nodeMinWidth * scale;

  // The front card, with everything positioned relative to its top left corner.
  const width = Math.ceil(row ? Math.max(minWidth, pad + iconSpace + textW + pad) : Math.max(minWidth, Math.max(textW, icon?.width ?? 0) + 2 * pad));
  let textTop: number;
  let height: number;
  if (row) {
    height = Math.ceil(Math.max(icon?.height ?? 0, textH) + 2 * pad);
    textTop = (height - textH) / 2;
    if (icon) {
      icon.x = pad;
      icon.y = (height - icon.height) / 2;
    }
  } else {
    textTop = pad;
    if (icon) {
      icon.x = (width - icon.width) / 2;
      icon.y = pad;
      textTop += icon.height + gap;
    }
    height = Math.ceil(textTop + textH + pad);
  }
  const anchor: TextBlock['anchor'] = row && icon ? 'start' : 'middle';
  const textX = anchor === 'start' ? pad + iconSpace : width / 2;
  const label: TextBlock = { lines, x: textX, y: textTop + baseline(lineHeight, fontSize), fontSize, lineHeight, anchor };
  const out: Measured = { width, height, label };
  if (icon) out.icon = icon;
  if (subLines.length) {
    out.sublabel = { lines: subLines, x: textX, y: textTop + lines.length * lineHeight + subGap + baseline(subLine, subSize), fontSize: subSize, lineHeight: subLine, anchor };
  }

  if (node.count === undefined) return out;
  // Cards behind go up and to the right, so the front card moves down and the footprint grows.
  const offset = STACK_STEP * STACK_CARDS;
  const move = <T extends Point>(item: T): T => ({ ...item, y: item.y + offset });
  if (typeof node.count !== 'number') {
    // "many": the stack says several, and there is no number to show.
    const stacked: Measured = { width: width + offset, height: height + offset, card: { x: 0, y: offset, width, height }, label: move(label) };
    if (out.icon) stacked.icon = move(out.icon);
    if (out.sublabel) stacked.sublabel = move(out.sublabel);
    return stacked;
  }
  const badgeText = `\u00d7${node.count}`;
  const badgeSize = t.edgeFontSize * scale;
  const badgeWidth = Math.ceil(textWidth(badgeText, badgeSize, t.textWidthFactor) + 8);
  const badgeHeight = Math.ceil(badgeSize * t.lineHeight);
  const badgeBox: Box = { x: width + offset - badgeWidth, y: 0, width: badgeWidth, height: badgeHeight };
  const stacked: Measured = {
    width: width + offset,
    height: height + offset,
    card: { x: 0, y: offset, width, height },
    label: move(label),
    badge: {
      box: badgeBox,
      text: { lines: [badgeText], x: badgeBox.x + badgeWidth / 2, y: baseline(badgeHeight, badgeSize), fontSize: badgeSize, lineHeight: badgeHeight, anchor: 'middle' },
    },
  };
  if (out.icon) stacked.icon = move(out.icon);
  if (out.sublabel) stacked.sublabel = move(out.sublabel);
  return stacked;
}

interface MeasuredGroup extends Measured {
  /** Space reserved above the children for the header. */
  top: number;
  header: Box;
}

function measureGroup(group: SpecGroup, theme: Theme, icons: IconRegistry): MeasuredGroup {
  const t = theme.tokens;
  const fontSize = t.groupFontSize;
  const lineHeight = fontSize * t.lineHeight;
  const pad = t.groupPadding;
  const resolved = group.icon ? resolveIcon(group.icon, t.iconVariant, icons) : undefined;
  const icon = resolved ? fitIcon(group.icon!, resolved, t.groupIconSize) : undefined;
  const header = Math.max(lineHeight, icon?.height ?? 0);
  const labelX = pad + (icon ? icon.width + 6 : 0);
  if (icon) {
    icon.x = pad;
    icon.y = pad / 2 + (header - icon.height) / 2;
  }
  const label: TextBlock = {
    lines: [group.label],
    x: labelX,
    y: pad / 2 + (header - lineHeight) / 2 + baseline(lineHeight, fontSize),
    fontSize,
    lineHeight,
    anchor: 'start',
  };
  const labelWidth = textWidth(group.label, fontSize, t.textWidthFactor);
  const width = Math.ceil(labelX + labelWidth + pad);
  const top = Math.ceil(header + pad);
  const headerBox: Box = { x: pad - 4, y: pad / 2 - 2, width: labelX - pad + labelWidth + 8, height: header + 4 };
  const base = { width, height: top + pad, label, top, header: headerBox };
  return icon ? { ...base, icon } : base;
}

const overlaps = (a: Box, b: Box, margin = 0) =>
  a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;

/** True when the straight (horizontal or vertical) segment from p to q passes through the box. */
function segmentCrosses(p: Point, q: Point, box: Box, margin = 1): boolean {
  const line: Box = { x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x), height: Math.abs(p.y - q.y) };
  return overlaps(line, box, margin);
}

/**
 * Places for a label on its own edge: centered on each straight segment that is long enough,
 * sliding along it in small steps. Nearest to where ELK reserved room comes first.
 */
function labelSpots(box: Box, points: Point[]): Box[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const spots: { box: Box; distance: number }[] = [];
  const STEP = 6;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (Math.abs(a.y - b.y) < 0.01) {
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x) - box.width;
      for (let x = lo; x <= hi; x += STEP) spots.push({ box: { ...box, x, y: a.y - box.height / 2 }, distance: Math.hypot(x + box.width / 2 - cx, a.y - cy) });
      if (hi >= lo) spots.push({ box: { ...box, x: (lo + hi) / 2, y: a.y - box.height / 2 }, distance: Math.hypot((lo + hi) / 2 + box.width / 2 - cx, a.y - cy) });
    } else if (Math.abs(a.x - b.x) < 0.01) {
      const lo = Math.min(a.y, b.y);
      const hi = Math.max(a.y, b.y) - box.height;
      for (let y = lo; y <= hi; y += STEP) spots.push({ box: { ...box, x: a.x - box.width / 2, y }, distance: Math.hypot(a.x - cx, y + box.height / 2 - cy) });
      if (hi >= lo) spots.push({ box: { ...box, x: a.x - box.width / 2, y: (lo + hi) / 2 }, distance: Math.hypot(a.x - cx, (lo + hi) / 2 + box.height / 2 - cy) });
    }
  }
  return spots.sort((s, t) => s.distance - t.distance).map((s) => s.box);
}

/**
 * Move a label onto the line it belongs to. ELK reserves room for the label beside the
 * edge; centering it on the nearest straight segment reads better and uses the same room.
 */
function snapToLine(box: Box, points: Point[]): Box {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  let best = box;
  let bestDistance = Math.max(box.width, box.height) + 8;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    if (Math.abs(a.y - b.y) < 0.01) {
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      const distance = Math.abs(cy - a.y);
      if (hi - lo >= box.width && cx >= lo && cx <= hi && distance < bestDistance) {
        const x = Math.min(Math.max(box.x, lo), hi - box.width);
        best = { ...box, x, y: a.y - box.height / 2 };
        bestDistance = distance;
      }
    } else if (Math.abs(a.x - b.x) < 0.01) {
      const lo = Math.min(a.y, b.y);
      const hi = Math.max(a.y, b.y);
      const distance = Math.abs(cx - a.x);
      if (hi - lo >= box.height && cy >= lo && cy <= hi && distance < bestDistance) {
        const y = Math.min(Math.max(box.y, lo), hi - box.height);
        best = { ...box, x: a.x - box.width / 2, y };
        bestDistance = distance;
      }
    }
  }
  return best;
}

const shift = <T extends Point>(item: T, dx: number, dy: number): T => ({ ...item, x: round(item.x + dx), y: round(item.y + dy) });

/** Space between a line and the name of a group beside it. */
const NAME_GAP = 8;

/** What lies on the strip along the top of a group that holds its name, and whether the name fits at an x. */
function nameStrip(group: GroupLayout, edges: EdgeLayout[]): { taken: Box[]; free: (x: number) => boolean } {
  const { header } = group;
  const strip: Box = { x: group.x, y: header.y, width: group.width, height: header.height };
  const taken: Box[] = [];
  for (const { points, label } of edges) {
    if (label && overlaps(label.box, strip)) taken.push(label.box);
    for (let i = 0; i < points.length - 1; i++) {
      const [p, q] = [points[i]!, points[i + 1]!];
      if (segmentCrosses(p, q, strip)) taken.push({ x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x), height: Math.abs(p.y - q.y) });
    }
  }
  return { taken, free: (x) => !taken.some((box) => overlaps({ ...header, x }, box, 2)) };
}

/**
 * The groups whose name is crossed by a line because no part of the strip is long enough, each
 * with the width that would leave room for the name to the right of the last line.
 */
export function crossedNames(layout: Layout): Map<string, number> {
  const out = new Map<string, number>();
  for (const group of layout.groups) {
    const { header } = group;
    const { taken, free } = nameStrip(group, layout.edges);
    if (free(header.x)) continue;
    const last = Math.max(...taken.map((box) => box.x + box.width));
    // The name has not moved, so its distance from the left border is the inset of the group.
    out.set(group.group.id, Math.ceil(last - group.x + NAME_GAP + header.width + (header.x - group.x)));
  }
  return out;
}

/** Compute positions for every element. Sizes come from the theme, never from the spec. */
export interface LayoutOptions {
  /**
   * `same`: groups follow the direction of the diagram. `cross`: the top level follows it and the
   * inside of every group runs across it, so a left-to-right diagram with groups gets narrower
   * and taller.
   */
  groups?: 'same' | 'cross';
  /** Extra room in px to reserve for the labels of these edges (by index), on top of what a label normally gets. */
  labelRoom?: ReadonlyMap<number, number>;
  /** Smallest width in px of these groups (by id), when more than their content needs. */
  groupWidth?: ReadonlyMap<string, number>;
  /**
   * Pairs of siblings (nodes or groups in the same container) of which the second is placed in a
   * later layer than the first. This is how a row that is too wide is folded into two.
   */
  later?: readonly (readonly [string, string])[];
  /** With `groups: 'cross'`: look for shorter ways for the edges that cross a group border. Sizes and positions stay the same. */
  shorten?: boolean;
}

export async function computeLayout(spec: Spec, theme: Theme, icons: IconRegistry, options: LayoutOptions = {}): Promise<Layout> {
  const t = theme.tokens;
  const groupById = new Map(spec.groups.map((g) => [g.id, g]));
  const nodeById = new Map(spec.nodes.map((n) => [n.id, n]));
  const measuredNodes = new Map(spec.nodes.map((n) => [n.id, measureNode(n, theme, icons)]));
  const measuredGroups = new Map(spec.groups.map((g) => [g.id, measureGroup(g, theme, icons)]));

  // Children in the order the spec lists them, so the file order drives the visual order.
  const ROOT = '';
  const children = new Map<string, string[]>([[ROOT, []]]);
  const placed = new Set<string>();
  const add = (parent: string, id: string) => {
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)!.push(id);
  };
  const placeGroup = (id: string) => {
    if (placed.has(id)) return;
    placed.add(id);
    const parent = groupById.get(id)!.parent;
    if (parent) placeGroup(parent);
    add(parent ?? ROOT, id);
  };
  for (const node of spec.nodes) {
    if (node.group) placeGroup(node.group);
    add(node.group ?? ROOT, node.id);
  }
  for (const group of spec.groups) placeGroup(group.id);

  // A top-level node that nothing connects to (often a planned item) is not given to ELK, which
  // would draw it first, beside the entry point, where it reads as one. Such nodes are put in a
  // row below the diagram instead.
  const loose: string[] = [];
  {
    const connected = new Set(spec.edges.flatMap((edge) => [edge.from, edge.to]));
    const top = children.get(ROOT)!;
    const unconnected = top.filter((id) => nodeById.has(id) && !connected.has(id));
    if (unconnected.length > 0 && unconnected.length < top.length) {
      loose.push(...unconnected);
      children.set(ROOT, top.filter((id) => !unconnected.includes(id)));
    }
  }

  // ELK does not inherit spacing, so every group repeats it.
  const spacing = {
    'elk.spacing.nodeNode': String(t.gap),
    'elk.spacing.componentComponent': String(t.gap),
    'elk.layered.spacing.nodeNodeBetweenLayers': String(t.layerGap),
    'elk.spacing.edgeNode': String(Math.max(12, t.gap / 2)),
    'elk.layered.spacing.edgeNodeBetweenLayers': String(Math.max(12, t.gap / 2)),
    // Parallel lines are kept far enough apart that a label on one does not cover the next.
    'elk.spacing.edgeEdge': String(Math.max(14, Math.ceil(t.edgeFontSize * t.lineHeight) + 6)),
    'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
    'elk.spacing.edgeLabel': '4',
  };

  // The first node of the spec is where the reader starts. When the only edges into it come
  // back around a cycle (a push to the app that made the request, a webhook), ELK may still
  // put it late, so it is pinned to the first layer. A first node that is simply a target
  // of the flow is left alone.
  const pinnedFirst = ((): string | undefined => {
    const first = spec.nodes[0]!;
    if (first.group) return undefined;
    const incoming = spec.edges.filter((e) => e.to === first.id && e.from !== first.id);
    if (incoming.length === 0 || !spec.edges.some((e) => e.from === first.id && e.to !== first.id)) return undefined;
    const reachable = new Set([first.id]);
    for (let grew = true; grew; ) {
      grew = false;
      for (const e of spec.edges) {
        if (reachable.has(e.from) && !reachable.has(e.to)) {
          reachable.add(e.to);
          grew = true;
        }
      }
    }
    return incoming.every((e) => reachable.has(e.from)) ? first.id : undefined;
  })();

  const cross = options.groups === 'cross';
  const mainDown = spec.direction === 'down';
  /**
   * Whether the inside of a container (a group id, or ROOT) flows top-down. With `cross`, the
   * top level keeps the direction of the diagram and every group runs across it. Alternating
   * the direction with each level of nesting was tried: it saved little width and tangled the edges.
   */
  const flowsDown = (container: string): boolean => (container === ROOT || !cross ? mainDown : !mainDown);
  const containerOf = (id: string): string => nodeById.get(id)?.group ?? groupById.get(id)?.parent ?? ROOT;

  const edgeFont = t.edgeFontSize;
  const edgeLine = edgeFont * t.lineHeight;
  // ELK puts a label in a layer of its own with a full layer gap on both sides, so a short label
  // costs two gaps plus its size. The label is drawn on the line, so it may use part of those
  // gaps: ELK is told a smaller size, leaving LABEL_CHANNEL on each side for lines that turn there.
  const LABEL_CHANNEL = 14;
  const spare = Math.max(0, t.layerGap - LABEL_CHANNEL);
  // A step number is a round badge in front of the label, or on its own when there is no label.
  const badge = Math.ceil(edgeLine + 2);
  const edgeLabels = spec.edges.map((edge) => {
    if (!edge.label && edge.step === undefined) return undefined;
    const lines = edge.label ? wrapText(edge.label, t.edgeLabelMaxWidth, edgeFont, t.textWidthFactor) : [];
    const textW = lines.length ? Math.ceil(Math.max(...lines.map((line) => textWidth(line, edgeFont, t.textWidthFactor))) + 10) : 0;
    const stepW = edge.step === undefined ? 0 : badge + (lines.length ? 2 : 0);
    return { lines, stepW, width: textW + stepW, height: Math.max(Math.ceil(lines.length * edgeLine + 2), stepW ? badge : 0) };
  });
  const elkLabel = (i: number, down: boolean) => {
    const label = edgeLabels[i];
    if (!label) return [];
    const room = options.labelRoom?.get(i) ?? 0;
    return [
      {
        id: `e${i}-label`,
        text: spec.edges[i]!.label ?? String(spec.edges[i]!.step),
        width: (down ? label.width : Math.max(1, label.width - 2 * spare)) + room,
        height: (down ? Math.max(1, label.height - 2 * spare) : label.height) + room,
      },
    ];
  };

  // Edges per container. With groups in the same direction ELK routes an edge through group
  // borders by itself, so every edge is one piece at the root. With crossing directions each
  // group is laid out on its own, and an edge that passes a group border is cut there: one
  // piece inside, one outside, joined at a port on the border.
  const pieces = new Map<string, ElkExtendedEdge[]>();
  const ports = new Map<string, { id: string; side: string }[]>();
  const pieceCount: number[] = [];
  const labelPiece: number[] = [];
  const addPiece = (container: string, edge: ElkExtendedEdge) => {
    if (!pieces.has(container)) pieces.set(container, []);
    pieces.get(container)!.push(edge);
  };
  const chain = (id: string): string[] => {
    const out: string[] = [];
    for (let c = containerOf(id); ; c = containerOf(c)) {
      out.push(c);
      if (c === ROOT) return out;
    }
  };

  // Cycles are broken here, not by ELK. ELK lays an edge it has turned back around the outside
  // of the diagram, because it still leaves on the output side and arrives on the input side.
  // An edge that closes a cycle is instead given to ELK the other way round, so it is laid out
  // like any forward edge, and its points are reversed afterwards so the arrow is drawn as written.
  // Cycles are looked for among the children of each container, with each end of an edge lifted
  // to the child that holds it: "service in the VPC -> queue outside -> worker in the VPC" is a
  // cycle between the VPC and the queue even though no node repeats. Children are visited in
  // spec order, so the edge that returns to something listed earlier is the one turned.
  const flipped = spec.edges.map(() => false);
  {
    const lifted = spec.edges.map((edge) => {
      const up = chain(edge.from);
      const down = chain(edge.to);
      const shared = up.find((c) => down.includes(c))!;
      const lift = (id: string, own: string[]) => (own[0] === shared ? id : own[own.indexOf(shared) - 1]!);
      return { container: shared, from: lift(edge.from, up), to: lift(edge.to, down) };
    });
    for (const [container, kids] of children) {
      const out = new Map<string, { to: string; index: number }[]>();
      lifted.forEach((edge, index) => {
        if (edge.container !== container || edge.from === edge.to) return;
        if (!out.has(edge.from)) out.set(edge.from, []);
        out.get(edge.from)!.push({ to: edge.to, index });
      });
      const state = new Map<string, 'open' | 'done'>();
      const visit = (id: string) => {
        state.set(id, 'open');
        for (const { to, index } of out.get(id) ?? []) {
          const seen = state.get(to);
          if (seen === 'open') flipped[index] = true;
          else if (seen === undefined) visit(to);
        }
        state.set(id, 'done');
      };
      for (const id of kids) if (!state.has(id)) visit(id);
    }
  }
  const ends = spec.edges.map((edge, i) => (flipped[i] ? { from: edge.to, to: edge.from } : { from: edge.from, to: edge.to }));

  spec.edges.forEach((_, i) => {
    const edge = ends[i]!;
    if (!cross) {
      addPiece(ROOT, { id: `e${i}#0`, sources: [edge.from], targets: [edge.to], labels: elkLabel(i, mainDown) });
      pieceCount[i] = 1;
      labelPiece[i] = 0;
      return;
    }
    const up = chain(edge.from);
    const down = chain(edge.to);
    const shared = up.find((c) => down.includes(c))!;
    const exits = up.slice(0, up.indexOf(shared));
    const enters = down.slice(0, down.indexOf(shared)).reverse();
    const port = (group: string, entering: boolean): string => {
      const id = `e${i}${entering ? '<' : '>'}${group}`;
      // The side that faces the flow outside the group, so the outer piece runs straight.
      const outerDown = flowsDown(containerOf(group));
      const side = entering ? (outerDown ? 'NORTH' : 'WEST') : outerDown ? 'SOUTH' : 'EAST';
      if (!ports.has(group)) ports.set(group, []);
      ports.get(group)!.push({ id, side });
      return id;
    };
    let from = edge.from;
    let n = 0;
    for (const group of exits) {
      const to = port(group, false);
      addPiece(group, { id: `e${i}#${n++}`, sources: [from], targets: [to] });
      from = to;
    }
    const firstEnter = enters[0];
    const meet = firstEnter === undefined ? edge.to : port(firstEnter, true);
    labelPiece[i] = n;
    addPiece(shared, { id: `e${i}#${n++}`, sources: [from], targets: [meet], labels: elkLabel(i, flowsDown(shared)) });
    from = meet;
    enters.forEach((group, k) => {
      const next = enters[k + 1];
      const to = next === undefined ? edge.to : port(next, true);
      addPiece(group, { id: `e${i}#${n++}`, sources: [from], targets: [to] });
      from = to;
    });
    pieceCount[i] = n;
  });

  // An ordering that is not in the spec is an edge that only ELK sees. It is never drawn.
  (options.later ?? []).forEach(([first, second], i) => {
    addPiece(cross ? containerOf(first) : ROOT, { id: `later${i}`, sources: [first], targets: [second] });
  });

  const flow = (container: string) => ({
    'elk.algorithm': 'layered',
    'elk.direction': flowsDown(container) ? 'DOWN' : 'RIGHT',
    'elk.edgeRouting': 'ORTHOGONAL',
    ...spacing,
    'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
    // Only edges in a cycle are turned back, and the spec order decides which: nodes listed first stay in front.
    // (MODEL_ORDER alone turns back every edge that points to an earlier node, cycle or not.)
    'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
  });

  const toElk = (id: string): ElkNode => {
    const node = measuredNodes.get(id);
    if (node) {
      const base = { id, width: node.width, height: node.height };
      return id === pinnedFirst ? { ...base, layoutOptions: { 'elk.layered.layering.layerConstraint': 'FIRST' } } : base;
    }
    const group = measuredGroups.get(id)!;
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return { id, width: group.width, height: group.height };
    const minWidth = Math.max(group.width, options.groupWidth?.get(id) ?? 0);
    const frame = {
      'elk.padding': `[top=${group.top},left=${t.groupPadding},bottom=${t.groupPadding},right=${t.groupPadding}]`,
      'elk.nodeSize.constraints': 'MINIMUM_SIZE',
      // With INCLUDE_CHILDREN and a top-down flow ELK reads the two sizes the other way round.
      'elk.nodeSize.minimum': !cross && mainDown ? `(${group.height},${minWidth})` : `(${minWidth},${group.height})`,
    };
    if (!cross) return { id, layoutOptions: { ...spacing, ...frame }, children: kids.map(toElk) };
    return {
      id,
      layoutOptions: { ...flow(id), ...frame, 'elk.portConstraints': 'FIXED_SIDE' },
      ports: (ports.get(id) ?? []).map((p) => ({ id: p.id, width: 0, height: 0, layoutOptions: { 'elk.port.side': p.side } })),
      children: kids.map(toElk),
      edges: pieces.get(id) ?? [],
    };
  };

  const pad = t.canvasPadding;
  const graph: ElkNode = {
    id: 'specitect-root',
    layoutOptions: {
      ...flow(ROOT),
      ...(cross ? {} : { 'elk.hierarchyHandling': 'INCLUDE_CHILDREN' }),
      'elk.padding': `[top=${pad},left=${pad},bottom=${pad},right=${pad}]`,
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
    },
    children: children.get(ROOT)!.map(toElk),
    edges: pieces.get(ROOT) ?? [],
  };

  const result = await new ELK().layout(graph);

  // The title sits above the diagram, so everything ELK placed moves down by its height.
  const titleFont = t.titleFontSize;
  const titleLine = titleFont * t.lineHeight;
  const dy = Math.ceil(titleLine + pad / 2);
  const title: TextBlock = { lines: [spec.title], x: pad, y: round(pad + baseline(titleLine, titleFont)), fontSize: titleFont, lineHeight: titleLine, anchor: 'start' };

  const boxes = new Map<string, Box>();
  const collect = (node: ElkNode) => {
    for (const child of node.children ?? []) {
      boxes.set(child.id, { x: child.x ?? 0, y: (child.y ?? 0) + dy, width: child.width ?? 0, height: child.height ?? 0 });
      collect(child);
    }
  };
  collect(result);

  // The row of unconnected nodes, wrapped to the width of the diagram.
  let looseRight = 0;
  let looseBottom = 0;
  if (loose.length > 0) {
    const limit = Math.max((result.width ?? 0) - pad, pad + Math.max(...loose.map((id) => measuredNodes.get(id)!.width)));
    let x = pad;
    let y = (result.height ?? 0) - pad + t.gap + dy;
    let rowHeight = 0;
    for (const id of loose) {
      const m = measuredNodes.get(id)!;
      if (x > pad && x + m.width > limit) {
        x = pad;
        y += rowHeight + t.gap;
        rowHeight = 0;
      }
      boxes.set(id, { x, y, width: m.width, height: m.height });
      x += m.width + t.gap;
      rowHeight = Math.max(rowHeight, m.height);
      looseRight = Math.max(looseRight, x - t.gap + pad);
      looseBottom = y + rowHeight + pad;
    }
  }

  const place = (box: Box, m: Measured) => {
    const out: Pick<Measured, 'icon' | 'label' | 'sublabel' | 'badge'> & { card: Box } = {
      label: shift(m.label, box.x, box.y),
      card: shift(m.card ?? { x: 0, y: 0, width: box.width, height: box.height }, box.x, box.y),
    };
    if (m.icon) out.icon = shift(m.icon, box.x, box.y);
    if (m.sublabel) out.sublabel = shift(m.sublabel, box.x, box.y);
    if (m.badge) out.badge = { box: shift(m.badge.box, box.x, box.y), text: shift(m.badge.text, box.x, box.y) };
    return out;
  };

  const depthOf = (group: SpecGroup): number => (group.parent ? depthOf(groupById.get(group.parent)!) + 1 : 0);
  const groups: GroupLayout[] = spec.groups
    .map((group) => {
      const box = boxes.get(group.id)!;
      const measured = measuredGroups.get(group.id)!;
      return { group, depth: depthOf(group), ...shift(box, 0, 0), ...place(box, measured), header: shift(measured.header, box.x, box.y) };
    })
    .sort((a, b) => a.depth - b.depth);

  const markerIndex = new Map(spec.markers.map((marker, i) => [marker.id, (i % MARKER_COLORS) + 1]));
  const dot = 5;
  const nodes: NodeLayout[] = spec.nodes.map((node) => {
    const box = boxes.get(node.id)!;
    const placed = place(box, measuredNodes.get(node.id)!);
    // Dots sit on the top border, so they cover nothing inside the node.
    const markers = node.markers.map((id, i) => ({ id, index: markerIndex.get(id) ?? 1, cx: round(placed.card.x + 12 + i * (2 * dot + 3)), cy: round(placed.card.y), r: dot }));
    return { node: nodeById.get(node.id)!, ...shift(box, 0, 0), ...placed, markers };
  });

  // The legend: one dot and label per marker, in a row under everything else, wrapped to the width.
  const legend: LegendItem[] = [];
  let legendRight = 0;
  let legendBottom = 0;
  if (spec.markers.length > 0) {
    const fontSize = t.edgeFontSize;
    const lineHeight = fontSize * t.lineHeight;
    const limit = Math.max((result.width ?? 0) - pad, 240);
    let x = pad;
    let y = (looseBottom > 0 ? looseBottom - pad : (result.height ?? 0) - pad + dy) + t.gap;
    for (const marker of spec.markers) {
      const width = 2 * dot + 6 + textWidth(marker.label, fontSize, t.textWidthFactor);
      if (x > pad && x + width > limit) {
        x = pad;
        y += lineHeight + 8;
      }
      legend.push({
        id: marker.id,
        index: markerIndex.get(marker.id)!,
        cx: round(x + dot),
        cy: round(y + lineHeight / 2),
        r: dot,
        label: { lines: [marker.label], x: round(x + 2 * dot + 6), y: round(y + baseline(lineHeight, fontSize)), fontSize, lineHeight, anchor: 'start' },
      });
      legendRight = Math.max(legendRight, x + width + pad);
      x += width + 18;
      legendBottom = y + lineHeight + pad;
    }
  }

  const routed = new Map<string, ElkExtendedEdge>();
  const collectEdges = (node: ElkNode) => {
    for (const edge of node.edges ?? []) routed.set(edge.id, edge);
    for (const child of node.children ?? []) collectEdges(child);
  };
  collectEdges(result);

  const edges: EdgeLayout[] = spec.edges.map((edge, index) => {
    // The pieces of an edge, in order from its start, joined into one line.
    const points: Point[] = [];
    for (let piece = 0; piece < pieceCount[index]!; piece++) {
      for (const section of routed.get(`e${index}#${piece}`)?.sections ?? []) {
        for (const p of [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) {
          const point = { x: round(p.x), y: round(p.y + dy) };
          const last = points[points.length - 1];
          if (!last || last.x !== point.x || last.y !== point.y) points.push(point);
        }
      }
    }
    if (flipped[index]) points.reverse();
    const out: EdgeLayout = { edge, index, points };
    return out;
  });

  // Labels go on their own line, at the free spot nearest to the room ELK reserved: clear of
  // nodes, of labels placed before, and of the lines of other edges, which the label would hide.
  const diagnostics: Diagnostic[] = [];
  const placedLabels: Box[] = [];
  /** Where a label is wanted: the room ELK reserved, or on the new route of its edge. */
  const wanted = edges.map(({ index, points }): Box | undefined => {
    const label = edgeLabels[index];
    const elkLabel = routed.get(`e${index}#${labelPiece[index]}`)?.labels?.[0];
    if (!label || !elkLabel) return undefined;
    const reserved: Box = {
      x: (elkLabel.x ?? 0) + ((elkLabel.width ?? 0) - label.width) / 2,
      y: (elkLabel.y ?? 0) + dy + ((elkLabel.height ?? 0) - label.height) / 2,
      width: label.width,
      height: label.height,
    };
    return cross && options.shorten ? snapToLine(reserved, points) : reserved;
  });
  if (cross && options.shorten) {
    const within = (id: string, group: string): boolean => {
      for (let c = containerOf(id); c !== ROOT; c = containerOf(c)) if (c === group) return true;
      return false;
    };
    const routes = edges.map((e) => {
      const free = pieceCount[e.index]! > 1 && nodeById.has(e.edge.from) && nodeById.has(e.edge.to);
      const label = wanted[e.index];
      return { points: e.points, free, from: e.edge.from, to: e.edge.to, ...(label ? { label } : {}) };
    });
    shortenRoutes({
      nodes: new Map(nodes.map((n) => [n.node.id, { x: n.x, y: n.y, width: n.width, height: n.height }])),
      groups: groups.map((g) => ({ box: { x: g.x, y: g.y, width: g.width, height: g.height }, name: g.header, members: new Set(nodes.filter((n) => within(n.node.id, g.group.id)).map((n) => n.node.id)) })),
      edges: routes,
      area: { x: pad / 2, y: dy + pad / 2, width: (result.width ?? 0) - pad, height: (result.height ?? 0) - pad },
      labelSpots,
    });
    routes.forEach((route, i) => {
      edges[i]!.points = route.points.map((p) => shift(p, 0, 0));
      if (route.label) wanted[i] = route.label;
    });
  }
  const conflicts = (box: Box, own: number): number => {
    let count = 0;
    for (const node of nodes) if (overlaps(box, node)) count++;
    for (const other of placedLabels) if (overlaps(box, other, 2)) count++;
    for (const other of edges) {
      if (other.index === own) continue;
      for (let i = 0; i < other.points.length - 1; i++) {
        if (segmentCrosses(other.points[i]!, other.points[i + 1]!, box)) {
          count++;
          break;
        }
      }
    }
    return count;
  };
  for (const out of edges) {
    const label = edgeLabels[out.index];
    const reserved = wanted[out.index];
    if (!label || !reserved) continue;
    let best = snapToLine(reserved, out.points);
    let fewest = conflicts(best, out.index);
    if (fewest > 0) {
      // Last resort: beside the line, where ELK reserved the room.
      for (const spot of [...labelSpots(reserved, out.points), reserved]) {
        const count = conflicts(spot, out.index);
        if (count < fewest) {
          best = spot;
          fewest = count;
          if (count === 0) break;
        }
      }
    }
    if (fewest > 0) {
      diagnostics.push({
        severity: 'warning',
        code: 'label-overlap',
        message: `The label "${out.edge.label ?? `step ${out.edge.step}`}" on the edge ${out.edge.from} -> ${out.edge.to} has no free spot and covers a node, a line or another label.`,
        path: `edges[${out.index}].label`,
        hint: 'More room was tried. Use the other direction, allow a wider diagram, or remove the label if the line explains itself.',
      });
    }
    const box = shift(best, 0, 0);
    placedLabels.push(box);
    const blockHeight = label.lines.length * edgeLine;
    out.label = {
      box,
      text: {
        lines: label.lines,
        x: round(box.x + label.stepW + (box.width - label.stepW) / 2),
        y: round(box.y + (box.height - blockHeight) / 2 + baseline(edgeLine, edgeFont)),
        fontSize: edgeFont,
        lineHeight: edgeLine,
        anchor: 'middle',
      },
    };
    if (out.edge.step !== undefined) {
      const r = badge / 2;
      const cx = round(box.x + r);
      const cy = round(box.y + box.height / 2);
      out.label.step = {
        cx,
        cy,
        r,
        text: { lines: [String(out.edge.step)], x: cx, y: round(cy - edgeLine / 2 + baseline(edgeLine, edgeFont * 0.9)), fontSize: edgeFont * 0.9, lineHeight: edgeLine, anchor: 'middle' },
      };
    }
  }

  // The strip a group keeps free for its name runs along its whole top. When a line crosses the
  // name on the left, the name moves right to the first free part of the strip, if there is one.
  for (const group of groups) {
    const { header } = group;
    const { taken, free } = nameStrip(group, edges);
    if (free(header.x)) continue;
    const inset = header.x - group.x;
    const x = taken
      .map((box) => box.x + box.width + NAME_GAP)
      .filter((start) => start > header.x && start + header.width <= group.x + group.width - inset && free(start))
      .sort((a, b) => a - b)[0];
    if (x === undefined) continue;
    const dx = x - header.x;
    group.header = shift(header, dx, 0);
    group.label = shift(group.label, dx, 0);
    if (group.icon) group.icon = shift(group.icon, dx, 0);
  }

  const titleWidth = textWidth(spec.title, titleFont, t.textWidthFactor) * 1.06 + 2 * pad;
  return {
    legend,
    diagnostics,
    width: Math.ceil(Math.max(result.width ?? 0, titleWidth, looseRight, legendRight)),
    height: Math.ceil(Math.max((result.height ?? 0) + dy, looseBottom, legendBottom)),
    title,
    groups,
    nodes,
    edges,
  };
}
