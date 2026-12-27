import * as elkModule from 'elkjs/lib/elk.bundled.js';
import type { ElkExtendedEdge, ElkNode } from 'elkjs/lib/elk-api.js';
import type { Icon, IconRegistry } from './icons.ts';
import { textWidth, wrapText } from './measure.ts';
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

export interface NodeLayout extends Box {
  node: SpecNode;
  icon?: PlacedIcon;
  label: TextBlock;
}

export interface GroupLayout extends Box {
  group: SpecGroup;
  /** 0 for top-level groups. */
  depth: number;
  icon?: PlacedIcon;
  label: TextBlock;
}

export interface EdgeLayout {
  edge: SpecEdge;
  index: number;
  points: Point[];
  label?: { box: Box; text: TextBlock };
}

export interface Layout {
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
  const pad = t.nodePadding * scale;
  const gap = pad * 0.6;
  const resolved = node.icon ? icons.resolve(node.icon) : undefined;
  const icon = resolved ? fitIcon(node.icon!, resolved, t.iconSize * scale) : undefined;
  const iconSpace = t.nodeLayout === 'row' && icon ? icon.width + gap : 0;
  const maxText = Math.max(t.nodeMaxWidth * scale - 2 * pad - iconSpace, fontSize * 4);
  const lines = wrapText(node.label, maxText, fontSize, t.textWidthFactor);
  const textW = Math.max(...lines.map((line) => textWidth(line, fontSize, t.textWidthFactor)));
  const textH = lines.length * lineHeight;
  const minWidth = t.nodeMinWidth * scale;

  if (t.nodeLayout === 'row') {
    const width = Math.ceil(Math.max(minWidth, pad + iconSpace + textW + pad));
    const height = Math.ceil(Math.max(icon?.height ?? 0, textH) + 2 * pad);
    const top = (height - textH) / 2 + baseline(lineHeight, fontSize);
    if (!icon) return { width, height, label: { lines, x: width / 2, y: top, fontSize, lineHeight, anchor: 'middle' } };
    icon.x = pad;
    icon.y = (height - icon.height) / 2;
    return { width, height, icon, label: { lines, x: pad + iconSpace, y: top, fontSize, lineHeight, anchor: 'start' } };
  }

  const width = Math.ceil(Math.max(minWidth, Math.max(textW, icon?.width ?? 0) + 2 * pad));
  let y = pad;
  if (icon) {
    icon.x = (width - icon.width) / 2;
    icon.y = y;
    y += icon.height + gap;
  }
  const height = Math.ceil(y + textH + pad);
  const label: TextBlock = { lines, x: width / 2, y: y + baseline(lineHeight, fontSize), fontSize, lineHeight, anchor: 'middle' };
  return icon ? { width, height, icon, label } : { width, height, label };
}

interface MeasuredGroup extends Measured {
  /** Space reserved above the children for the header. */
  top: number;
}

function measureGroup(group: SpecGroup, theme: Theme, icons: IconRegistry): MeasuredGroup {
  const t = theme.tokens;
  const fontSize = t.groupFontSize;
  const lineHeight = fontSize * t.lineHeight;
  const pad = t.groupPadding;
  const resolved = group.icon ? icons.resolve(group.icon) : undefined;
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
  const width = Math.ceil(labelX + textWidth(group.label, fontSize, t.textWidthFactor) + pad);
  const top = Math.ceil(header + pad);
  const base = { width, height: top + pad, label, top };
  return icon ? { ...base, icon } : base;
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

/** Compute positions for every element. Sizes come from the theme, never from the spec. */
export async function computeLayout(spec: Spec, theme: Theme, icons: IconRegistry): Promise<Layout> {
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

  // ELK does not inherit spacing, so every group repeats it.
  const spacing = {
    'elk.spacing.nodeNode': String(t.gap),
    'elk.spacing.componentComponent': String(t.gap),
    'elk.layered.spacing.nodeNodeBetweenLayers': String(t.layerGap),
    'elk.spacing.edgeNode': String(Math.max(12, t.gap / 2)),
    'elk.layered.spacing.edgeNodeBetweenLayers': String(Math.max(12, t.gap / 2)),
    'elk.spacing.edgeEdge': '14',
    'elk.layered.spacing.edgeEdgeBetweenLayers': '14',
    'elk.spacing.edgeLabel': '4',
  };

  const toElk = (id: string): ElkNode => {
    const node = measuredNodes.get(id);
    if (node) return { id, width: node.width, height: node.height };
    const group = measuredGroups.get(id)!;
    const kids = children.get(id) ?? [];
    if (kids.length === 0) return { id, width: group.width, height: group.height };
    return {
      id,
      layoutOptions: {
        ...spacing,
        'elk.padding': `[top=${group.top},left=${t.groupPadding},bottom=${t.groupPadding},right=${t.groupPadding}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${group.width},${group.height})`,
      },
      children: kids.map(toElk),
    };
  };

  const edgeFont = t.edgeFontSize;
  const edgeLine = edgeFont * t.lineHeight;
  const elkEdges: ElkExtendedEdge[] = spec.edges.map((edge, i) => ({
    id: `e${i}`,
    sources: [edge.from],
    targets: [edge.to],
    labels: edge.label
      ? [{ id: `e${i}-label`, text: edge.label, width: Math.ceil(textWidth(edge.label, edgeFont, t.textWidthFactor) + 10), height: Math.ceil(edgeLine + 2) }]
      : [],
  }));

  const pad = t.canvasPadding;
  const graph: ElkNode = {
    id: 'specitect-root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': spec.direction === 'down' ? 'DOWN' : 'RIGHT',
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      'elk.padding': `[top=${pad},left=${pad},bottom=${pad},right=${pad}]`,
      ...spacing,
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      // Only edges in a cycle are turned back, and the spec order decides which: nodes listed first stay in front.
      // (MODEL_ORDER alone turns back every edge that points to an earlier node, cycle or not.)
      'elk.layered.cycleBreaking.strategy': 'GREEDY_MODEL_ORDER',
      'elk.json.shapeCoords': 'ROOT',
      'elk.json.edgeCoords': 'ROOT',
    },
    children: children.get(ROOT)!.map(toElk),
    edges: elkEdges,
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

  const place = (box: Box, m: Measured) => {
    const out: { icon?: PlacedIcon; label: TextBlock } = { label: shift(m.label, box.x, box.y) };
    if (m.icon) out.icon = shift(m.icon, box.x, box.y);
    return out;
  };

  const depthOf = (group: SpecGroup): number => (group.parent ? depthOf(groupById.get(group.parent)!) + 1 : 0);
  const groups: GroupLayout[] = spec.groups
    .map((group) => {
      const box = boxes.get(group.id)!;
      return { group, depth: depthOf(group), ...shift(box, 0, 0), ...place(box, measuredGroups.get(group.id)!) };
    })
    .sort((a, b) => a.depth - b.depth);

  const nodes: NodeLayout[] = spec.nodes.map((node) => {
    const box = boxes.get(node.id)!;
    return { node: nodeById.get(node.id)!, ...shift(box, 0, 0), ...place(box, measuredNodes.get(node.id)!) };
  });

  const routed = new Map<string, ElkExtendedEdge>();
  const collectEdges = (node: ElkNode) => {
    for (const edge of node.edges ?? []) routed.set(edge.id, edge);
    for (const child of node.children ?? []) collectEdges(child);
  };
  collectEdges(result);

  const edges: EdgeLayout[] = spec.edges.map((edge, index) => {
    const elkEdge = routed.get(`e${index}`);
    const points: Point[] = [];
    for (const section of elkEdge?.sections ?? []) {
      for (const p of [section.startPoint, ...(section.bendPoints ?? []), section.endPoint]) {
        const point = { x: round(p.x), y: round(p.y + dy) };
        const last = points[points.length - 1];
        if (!last || last.x !== point.x || last.y !== point.y) points.push(point);
      }
    }
    const out: EdgeLayout = { edge, index, points };
    const label = elkEdge?.labels?.[0];
    if (edge.label && label) {
      const placed: Box = { x: label.x ?? 0, y: (label.y ?? 0) + dy, width: label.width ?? 0, height: label.height ?? 0 };
      const box = shift(snapToLine(placed, points), 0, 0);
      out.label = {
        box,
        text: {
          lines: [edge.label],
          x: round(box.x + box.width / 2),
          y: round(box.y + (box.height - edgeLine) / 2 + baseline(edgeLine, edgeFont)),
          fontSize: edgeFont,
          lineHeight: edgeLine,
          anchor: 'middle',
        },
      };
    }
    return out;
  });

  const titleWidth = textWidth(spec.title, titleFont, t.textWidthFactor) * 1.06 + 2 * pad;
  return {
    width: Math.ceil(Math.max(result.width ?? 0, titleWidth)),
    height: Math.ceil((result.height ?? 0) + dy),
    title,
    groups,
    nodes,
    edges,
  };
}
