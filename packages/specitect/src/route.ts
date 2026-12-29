import type { Box, Point } from './layout.ts';

/**
 * Finds shorter ways for edges after everything is placed.
 *
 * In a compact layout every group is laid out on its own, so an edge that leaves a group first
 * follows the flow inside it, then turns to the border, even when the target lies straight to the
 * side. ELK cannot route such an edge as a whole. Here each of these edges is routed again between
 * its two nodes, from any side to any side, around what is already there. An edge keeps the route
 * ELK gave it unless the new one is clearly better, and nothing but edges moves.
 */
export interface RouteEdge {
  points: Point[];
  /** Only edges marked `free` get a new route. Both ends must be nodes. */
  free: boolean;
  from: string;
  to: string;
  /** Where the label is now. It moves with the edge, and other edges stay clear of it. */
  label?: Box;
}

export interface RouteInput {
  nodes: ReadonlyMap<string, Box>;
  /** `name` is the strip the name of the group is in. `members` are the ids of all nodes inside. */
  groups: { box: Box; name: Box; members: ReadonlySet<string> }[];
  edges: RouteEdge[];
  /** No line leaves this area. */
  area: Box;
  /** The places a label can take on a line, best first. */
  labelSpots: (label: Box, points: Point[]) => Box[];
}

const NODE_MARGIN = 10;
const GROUP_MARGIN = 10;
/** Distance between parallel lines. */
const LINE_MARGIN = 12;
/** The straight piece at both ends of an edge. Longer than an arrowhead. */
const STUB = 18;
const MIN_STUB = 11;
/** Distance of a line's end from the corner of a node. */
const CORNER = 14;

// What counts against a route, in px of length.
const BEND = 30;
const CROSSING = 60;
const BORDER = 40;
/** Along the name of a group. A line that only passes down through the strip costs little, because the name moves aside. */
const NAME = 90;
const NAME_ACROSS = 10;
/** A new route must be better than the old one by this much. */
const GAIN = 40;

const SIDE = { right: 0, down: 1, left: 2, up: 3 } as const;
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

const touches = (a: Box, b: Box, margin: number) =>
  a.x < b.x + b.width + margin && b.x < a.x + a.width + margin && a.y < b.y + b.height + margin && b.y < a.y + a.height + margin;
const span = (p: Point, q: Point): Box => ({ x: Math.min(p.x, q.x), y: Math.min(p.y, q.y), width: Math.abs(p.x - q.x), height: Math.abs(p.y - q.y) });
const distance = (p: Point, q: Point) => Math.abs(p.x - q.x) + Math.abs(p.y - q.y);

/** Drop points that lie on a straight line between their neighbors. */
function simplify(points: Point[]): Point[] {
  const out: Point[] = [];
  for (const p of points) {
    const a = out[out.length - 2];
    const b = out[out.length - 1];
    if (b && b.x === p.x && b.y === p.y) continue;
    if (a && b && ((a.x === b.x && b.x === p.x) || (a.y === b.y && b.y === p.y))) out[out.length - 1] = p;
    else out.push(p);
  }
  return out;
}

export function shortenRoutes(input: RouteInput): void {
  const { nodes, groups, edges, area } = input;

  /** What a straight piece costs besides its length, or Infinity when it may not be there. `own` is the edge it belongs to. */
  const pieceCost = (p: Point, q: Point, own: number): number => {
    const edge = edges[own]!;
    const line = span(p, q);
    const flat = p.y === q.y;
    if (line.x < area.x || line.y < area.y || line.x + line.width > area.x + area.width || line.y + line.height > area.y + area.height) return Infinity;
    for (const [id, box] of nodes) if (id !== edge.from && id !== edge.to && touches(line, box, NODE_MARGIN)) return Infinity;
    let cost = 0;
    for (const { box, name, members } of groups) {
      if (!members.has(edge.from) && !members.has(edge.to)) {
        if (touches(line, box, GROUP_MARGIN)) return Infinity;
        continue;
      }
      // Along a border a line cannot be told from it. Across it is fine, but not more often than needed.
      const [lo, hi, at, from, to] = flat
        ? [box.y, box.y + box.height, p.y, box.x, box.x + box.width]
        : [box.x, box.x + box.width, p.x, box.y, box.y + box.height];
      const [a, b] = flat ? [line.x, line.x + line.width] : [line.y, line.y + line.height];
      if ((Math.abs(at - lo) < GROUP_MARGIN || Math.abs(at - hi) < GROUP_MARGIN) && a < to && b > from) return Infinity;
      if (at > lo && at < hi) for (const border of [from, to]) if (a < border && b >= border) cost += BORDER;
      if (touches(line, name, 2)) cost += flat ? NAME : NAME_ACROSS;
    }
    for (let i = 0; i < edges.length; i++) {
      if (i === own) continue;
      const other = edges[i]!;
      if (other.label && touches(line, other.label, 3)) return Infinity;
      for (let k = 1; k < other.points.length; k++) {
        const a = other.points[k - 1]!;
        const b = other.points[k]!;
        const otherFlat = a.y === b.y;
        const box = span(a, b);
        if (otherFlat === flat) {
          const apart = flat ? Math.abs(a.y - p.y) : Math.abs(a.x - p.x);
          const together = flat ? line.x < box.x + box.width + 4 && box.x < line.x + line.width + 4 : line.y < box.y + box.height + 4 && box.y < line.y + line.height + 4;
          if (apart < LINE_MARGIN && together) return Infinity;
        } else if (flat ? line.x < a.x && line.x + line.width >= a.x && box.y <= p.y && box.y + box.height >= p.y : line.y < a.y && line.y + line.height >= a.y && box.x <= p.x && box.x + box.width >= p.x) {
          cost += CROSSING;
        }
      }
    }
    return cost;
  };

  const routeCost = (points: Point[], own: number): number => {
    let cost = (points.length - 2) * BEND;
    for (let i = 1; i < points.length; i++) {
      const extra = pieceCost(points[i - 1]!, points[i]!, own);
      // ELK's own routes may be closer to things than new ones are allowed to be.
      cost += distance(points[i - 1]!, points[i]!) + (extra === Infinity ? CROSSING : extra);
    }
    return cost;
  };

  /** Where a line can leave a node: on each side in the middle, at the quarters, and level with the other node. */
  const exits = (box: Box, other: Box): { port: Point; end: Point; side: number; cost: number }[] => {
    const along = (start: number, size: number, target: number, targetSize: number): number[] => {
      const lo = start + CORNER;
      const hi = start + size - CORNER;
      if (hi <= lo) return [start + size / 2];
      const spots = [start + size / 2, start + size / 4, start + (3 * size) / 4, target + targetSize / 2, (Math.max(start, target) + Math.min(start + size, target + targetSize)) / 2];
      return [...new Set(spots.filter((v) => v >= lo && v <= hi).map((v) => Math.round(v * 100) / 100))];
    };
    const out: { port: Point; end: Point; side: number; cost: number }[] = [];
    for (const y of along(box.y, box.height, other.y, other.height)) {
      const cost = Math.abs(y - box.y - box.height / 2) * 0.2;
      out.push({ port: { x: box.x + box.width, y }, end: { x: box.x + box.width + STUB, y }, side: SIDE.right, cost });
      out.push({ port: { x: box.x, y }, end: { x: box.x - STUB, y }, side: SIDE.left, cost });
    }
    for (const x of along(box.x, box.width, other.x, other.width)) {
      const cost = Math.abs(x - box.x - box.width / 2) * 0.2;
      out.push({ port: { x, y: box.y + box.height }, end: { x, y: box.y + box.height + STUB }, side: SIDE.down, cost });
      out.push({ port: { x, y: box.y }, end: { x, y: box.y - STUB }, side: SIDE.up, cost });
    }
    return out;
  };

  /** The cheapest route below `limit`, or undefined. A* over the lines on which a route can turn. */
  const search = (own: number, limit: number): Point[] | undefined => {
    const edge = edges[own]!;
    const a = nodes.get(edge.from)!;
    const b = nodes.get(edge.to)!;
    const usable = (list: ReturnType<typeof exits>) => list.map((e) => ({ ...e, cost: e.cost + pieceCost(e.port, e.end, own) })).filter((e) => e.cost < Infinity);
    const starts = usable(exits(a, b));
    const goals = usable(exits(b, a));
    if (starts.length === 0 || goals.length === 0) return undefined;

    // Nothing outside this area can be on a route that is cheap enough.
    const near = (p: Point) => distance(p, clamp(p, a)) + distance(p, clamp(p, b)) < limit;
    const xs = new Set<number>();
    const ys = new Set<number>();
    const add = (x: number | undefined, y: number | undefined) => {
      if (x !== undefined) xs.add(Math.round(x * 100) / 100);
      if (y !== undefined) ys.add(Math.round(y * 100) / 100);
    };
    for (const e of [...starts, ...goals]) add(e.end.x, e.end.y);
    for (const box of nodes.values()) for (const m of [-NODE_MARGIN - 2, box.width + NODE_MARGIN + 2]) add(box.x + m, undefined);
    for (const box of nodes.values()) for (const m of [-NODE_MARGIN - 2, box.height + NODE_MARGIN + 2]) add(undefined, box.y + m);
    for (const { box } of groups) {
      for (const m of [-GROUP_MARGIN - 2, GROUP_MARGIN + 2, box.width - GROUP_MARGIN - 2, box.width + GROUP_MARGIN + 2]) add(box.x + m, undefined);
      for (const m of [-GROUP_MARGIN - 2, GROUP_MARGIN + 2, box.height - GROUP_MARGIN - 2, box.height + GROUP_MARGIN + 2]) add(undefined, box.y + m);
    }
    edges.forEach((other, i) => {
      if (i === own) return;
      for (let k = 1; k < other.points.length; k++) {
        const [p, q] = [other.points[k - 1]!, other.points[k]!];
        for (const m of [-LINE_MARGIN - 2, LINE_MARGIN + 2]) p.y === q.y ? add(undefined, p.y + m) : add(p.x + m, undefined);
      }
    });
    const X = [...xs].filter((x) => x >= area.x && x <= area.x + area.width).sort((p, q) => p - q);
    const Y = [...ys].filter((y) => y >= area.y && y <= area.y + area.height).sort((p, q) => p - q);
    const column = new Map(X.map((x, i) => [x, i]));
    const row = new Map(Y.map((y, i) => [y, i]));
    const at = (p: Point): number | undefined => {
      const i = column.get(Math.round(p.x * 100) / 100);
      const j = row.get(Math.round(p.y * 100) / 100);
      return i === undefined || j === undefined ? undefined : j * X.length + i;
    };
    const pointOf = (cell: number): Point => ({ x: X[cell % X.length]!, y: Y[Math.floor(cell / X.length)]! });

    const goalAt = new Map<number, (typeof goals)[number]>();
    for (const goal of goals) {
      const cell = at(goal.end);
      if (cell !== undefined) goalAt.set(cell * 4 + goal.side, goal);
    }
    const estimate = (p: Point) => distance(p, clamp(p, b));
    const best = new Map<number, number>();
    const cameFrom = new Map<number, number>();
    const startOf = new Map<number, (typeof starts)[number]>();
    const steps = new Map<number, number>();
    const heap = new Heap();
    for (const start of starts) {
      const cell = at(start.end);
      if (cell === undefined) continue;
      const state = cell * 4 + start.side;
      const cost = start.cost + STUB;
      if (cost >= (best.get(state) ?? Infinity)) continue;
      best.set(state, cost);
      startOf.set(state, start);
      heap.push(state, cost + estimate(start.end));
    }
    const ends = [a, b];
    let found: { state: number; goal: (typeof goals)[number]; cost: number } | undefined;
    for (let top = heap.pop(); top; top = heap.pop()) {
      if (top.key >= Math.min(limit, found?.cost ?? Infinity)) break;
      const { state } = top;
      const cost = best.get(state)!;
      const cell = state >> 2;
      const direction = state & 3;
      const here = pointOf(cell);
      if (top.key > cost + estimate(here) + 0.001) continue;
      // Arriving means turning into the last piece, which runs against the side it ends on.
      for (let side = 0; side < 4; side++) {
        const goal = goalAt.get(cell * 4 + side);
        if (!goal || side === direction) continue;
        const total = cost + goal.cost + STUB + ((side + 2) % 4 === direction ? 0 : BEND);
        if (total < (found?.cost ?? limit)) found = { state, goal, cost: total };
      }
      for (let next = 0; next < 4; next++) {
        if ((next + 2) % 4 === direction) continue;
        const i = (cell % X.length) + DX[next]!;
        const j = Math.floor(cell / X.length) + DY[next]!;
        if (i < 0 || j < 0 || i >= X.length || j >= Y.length) continue;
        const there = { x: X[i]!, y: Y[j]! };
        if (!near(there)) continue;
        const target = j * X.length + i;
        const key = Math.min(cell, target) * 2 + (next & 1);
        let step = steps.get(key);
        if (step === undefined) {
          step = ends.some((box) => touches(span(here, there), box, NODE_MARGIN)) ? Infinity : pieceCost(here, there, own) + distance(here, there);
          steps.set(key, step);
        }
        const total = cost + step + (next === direction ? 0 : BEND);
        const reached = target * 4 + next;
        if (total >= limit || total >= (best.get(reached) ?? Infinity)) continue;
        best.set(reached, total);
        cameFrom.set(reached, state);
        startOf.delete(reached);
        heap.push(reached, total + estimate(there));
      }
    }
    if (!found) return undefined;
    const back: Point[] = [found.goal.port, found.goal.end];
    let state = found.state;
    for (;;) {
      back.push(pointOf(state >> 2));
      const start = startOf.get(state);
      if (start) {
        back.push(start.port);
        break;
      }
      state = cameFrom.get(state)!;
    }
    // Seen from either end: the last piece has a fixed length, so a line that arrives a little
    // closer than that hops over the difference.
    return withoutHop(withoutHop(simplify(back.reverse()), own).reverse(), own).reverse();
  };

  /** Without the small step away from the node that a route can end with, when the line then keeps clear of everything. */
  const withoutHop = (points: Point[], own: number): Point[] => {
    if (points.length < 5) return points;
    const [a, b, c, d, e] = points.slice(-5) as [Point, Point, Point, Point, Point];
    const upright = d.x === e.x;
    const hop = upright ? c.y - b.y : c.x - b.x;
    const last = upright ? e.y - d.y : e.x - d.x;
    if (hop * last >= 0 || Math.abs(hop) > LINE_MARGIN || Math.abs(last) - Math.abs(hop) < MIN_STUB) return points;
    const corner = upright ? { x: e.x, y: b.y } : { x: b.x, y: e.y };
    if (pieceCost(a, corner, own) === Infinity || pieceCost(corner, e, own) === Infinity) return points;
    return simplify([...points.slice(0, -4), corner, e]);
  };

  /** A spot for the label that covers no node, no other label, no other line and no name of a group. */
  const spotFor = (label: Box, points: Point[], own: number): Box | undefined => {
    // Wanted in the middle of the longest piece.
    let longest = [points[0]!, points[1]!] as const;
    for (let i = 2; i < points.length; i++) if (distance(points[i - 1]!, points[i]!) > distance(longest[0], longest[1])) longest = [points[i - 1]!, points[i]!];
    const middle = { x: (longest[0].x + longest[1].x) / 2 - label.width / 2, y: (longest[0].y + longest[1].y) / 2 - label.height / 2 };
    const clear = (box: Box) =>
      ![...nodes.values()].some((node) => touches(box, node, 4)) &&
      !groups.some(({ name }) => touches(box, name, 2)) &&
      !edges.some((other, i) => i !== own && ((other.label && touches(box, other.label, 4)) || other.points.some((q, k) => k > 0 && touches(box, span(other.points[k - 1]!, q), 4))));
    // On the border of a group a label is harder to read, so that is the second choice.
    const onBorder = (box: Box) =>
      groups.some(({ box: g }) => touches(box, g, 0) && !(box.x > g.x && box.y > g.y && box.x + box.width < g.x + g.width && box.y + box.height < g.y + g.height));
    const spots = input.labelSpots({ ...label, ...middle }, points).filter(clear);
    return spots.find((box) => !onBorder(box)) ?? spots[0];
  };

  // The worst detours first. A second round uses the room that the first one freed.
  for (let round = 0; round < 2; round++) {
    const work = edges
      .map((edge, own) => {
        // A straight line is as good as it gets.
        if (!edge.free || edge.points.length < 3) return { own, cost: 0, excess: 0 };
        const cost = routeCost(edge.points, own);
        const [a, b] = [nodes.get(edge.from)!, nodes.get(edge.to)!];
        const gap = Math.max(0, b.x - a.x - a.width, a.x - b.x - b.width) + Math.max(0, b.y - a.y - a.height, a.y - b.y - b.height);
        return { own, cost, excess: cost - gap };
      })
      .filter((w) => w.excess > GAIN)
      .sort((p, q) => q.excess - p.excess || p.own - q.own);
    let changed = false;
    for (const { own } of work) {
      const edge = edges[own]!;
      const points = search(own, routeCost(edge.points, own) - GAIN);
      if (!points) continue;
      if (edge.label) {
        const label = spotFor(edge.label, points, own);
        if (!label) continue;
        edge.label = label;
      }
      edge.points = points;
      changed = true;
    }
    if (!changed) break;
  }
}

const clamp = (p: Point, box: Box): Point => ({ x: Math.min(Math.max(p.x, box.x), box.x + box.width), y: Math.min(Math.max(p.y, box.y), box.y + box.height) });

/** A binary heap of states by key. Ties go to the state added first, so the result never depends on chance. */
class Heap {
  private items: { state: number; key: number; order: number }[] = [];
  private count = 0;

  push(state: number, key: number): void {
    const items = this.items;
    items.push({ state, key, order: this.count++ });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.before(i, parent)) break;
      [items[i], items[parent]] = [items[parent]!, items[i]!];
      i = parent;
    }
  }

  pop(): { state: number; key: number } | undefined {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (!top || !last || items.length === 0) return top;
    items[0] = last;
    for (let i = 0; ; ) {
      let least = i;
      for (const child of [2 * i + 1, 2 * i + 2]) if (child < items.length && this.before(child, least)) least = child;
      if (least === i) return top;
      [items[i], items[least]] = [items[least]!, items[i]!];
      i = least;
    }
  }

  private before(i: number, j: number): boolean {
    const [a, b] = [this.items[i]!, this.items[j]!];
    return a.key < b.key || (a.key === b.key && a.order < b.order);
  }
}
