import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildTheme, createPack, parse, render } from '../src/index.ts';
import type { Box, Layout, Spec } from '../src/index.ts';
import { VALID, exampleFiles, icons, readExample } from './helpers.ts';

const specOf = (source: string): Spec => {
  const { spec, diagnostics } = parse(source, { icons });
  assert.ok(spec, JSON.stringify(diagnostics));
  return spec;
};

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const lineBox = (p: { x: number; y: number }, q: { x: number; y: number }): Box => ({
  x: Math.min(p.x, q.x) - 0.5,
  y: Math.min(p.y, q.y) - 0.5,
  width: Math.abs(p.x - q.x) + 1,
  height: Math.abs(p.y - q.y) + 1,
});
const inside = (inner: Box, outer: Box) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Geometric checks that hold for every correct layout, whatever the theme. */
function assertSound(layout: Layout, context: string) {
  const canvas = { x: 0, y: 0, width: layout.width, height: layout.height };
  const groups = new Map(layout.groups.map((g) => [g.group.id, g]));
  for (const [i, a] of layout.nodes.entries()) {
    assert.ok(inside(a, canvas), `${context}: node ${a.node.id} is outside the canvas`);
    for (const b of layout.nodes.slice(i + 1)) assert.ok(!overlaps(a, b), `${context}: nodes ${a.node.id} and ${b.node.id} overlap`);
    if (a.node.group) assert.ok(inside(a, groups.get(a.node.group)!), `${context}: node ${a.node.id} is outside its group`);
    for (const g of layout.groups) {
      let parent = a.node.group;
      let member = false;
      while (parent) {
        if (parent === g.group.id) member = true;
        parent = groups.get(parent)!.group.parent;
      }
      if (!member) assert.ok(!overlaps(a, g), `${context}: node ${a.node.id} overlaps group ${g.group.id}`);
    }
    if (a.icon) assert.ok(inside(a.icon, a), `${context}: icon of ${a.node.id} leaves its node`);
  }
  for (const g of layout.groups) {
    assert.ok(inside(g, canvas), `${context}: group ${g.group.id} is outside the canvas`);
    if (g.group.parent) assert.ok(inside(g, groups.get(g.group.parent)!), `${context}: group ${g.group.id} is outside its parent`);
  }
  for (const e of layout.edges) {
    assert.ok(e.points.length >= 2, `${context}: edge ${e.edge.from} -> ${e.edge.to} has no route`);
    // A label that could not be placed cleanly must have been reported; any other label is clear
    // of nodes, of other labels and of the lines of other edges.
    if (e.label && !layout.diagnostics.some((d) => d.code === 'label-overlap' && d.path === `edges[${e.index}].label`)) {
      const box = e.label.box;
      for (const n of layout.nodes) assert.ok(!overlaps(box, n), `${context}: label "${e.edge.label}" covers node ${n.node.id}`);
      for (const other of layout.edges) {
        if (other.index === e.index) continue;
        if (other.label) assert.ok(!overlaps(box, other.label.box), `${context}: labels "${e.edge.label}" and "${other.edge.label}" overlap`);
        for (let i = 0; i < other.points.length - 1; i++) {
          assert.ok(!overlaps(box, lineBox(other.points[i]!, other.points[i + 1]!)), `${context}: label "${e.edge.label}" hides the line ${other.edge.from} -> ${other.edge.to}`);
        }
      }
    }
  }
}

const themes: Record<string, Parameters<typeof buildTheme>[0]> = {
  default: {},
  dark: { layers: ['dark'] },
  large: { vars: { '--sp-font-size': '20px', '--sp-icon-size': '72px', '--sp-node-padding': '20px' } },
  compact: { vars: { '--sp-font-size': '11px', '--sp-icon-size': '28px', '--sp-gap': '16px', '--sp-layer-gap': '40px', '--sp-node-layout': 'row' } },
};

for (const file of exampleFiles) {
  for (const [name, input] of Object.entries(themes)) {
    test(`${file} renders soundly with the ${name} theme`, async () => {
      const spec = specOf(readExample(file));
      const result = await render(spec, { theme: buildTheme(input), icons });
      assert.deepEqual(result.diagnostics, []);
      assertSound(result.layout, `${file}/${name}`);
      for (const node of spec.nodes) assert.ok(result.svg.includes(`data-id="${node.id}"`));
      const drawnIcons = result.layout.nodes.filter((n) => n.icon).length;
      assert.equal(drawnIcons, spec.nodes.filter((n) => n.icon || n.role).length, 'every icon that is named, by product or by role, is drawn');
    });
  }
}

test('the same input always gives the same SVG', async () => {
  const spec = specOf(readExample('web-3tier.specitect.yaml'));
  const [a, b] = await Promise.all([render(spec, { icons }), render(spec, { icons })]);
  assert.equal(a.svg, b.svg);
});

test('size variables change the layout, color variables do not', async () => {
  const spec = specOf(VALID);
  const base = await render(spec);
  const bigger = await render(spec, { vars: { '--sp-font-size': '28px' } });
  const recolored = await render(spec, { vars: { '--sp-node-bg': '#123456' } });
  const width = (r: typeof base) => r.layout.nodes.find((n) => n.node.id === 'order-db')!.width;
  assert.ok(width(bigger) > width(base));
  assert.deepEqual(recolored.layout, base.layout);
  assert.ok(recolored.svg.includes('#123456'));
});

test('node size changes the node, not the spec-wide scale', async () => {
  const layout = (await render(specOf(VALID.replace('label: Order DB', 'label: Order DB\n    size: lg')))).layout;
  const [api, db] = layout.nodes;
  assert.ok(db!.height > api!.height);
  assert.ok(db!.label.fontSize > api!.label.fontSize);
});

test('long labels wrap instead of growing without limit', async () => {
  const label = '아주 긴 이름을 가진 주문 처리 및 결제 승인 오케스트레이션 서비스';
  const layout = (await render(specOf(VALID.replace('label: API', `label: ${label}`)))).layout;
  const node = layout.nodes[0]!;
  assert.ok(node.label.lines.length > 1);
  assert.ok(node.width <= buildTheme().tokens.nodeMaxWidth);
  assert.equal(node.label.lines.join('').replace(/\s/g, ''), label.replace(/\s/g, ''));
});

test('a plain object is validated before it is drawn', async () => {
  const result = await render({ specitect: 1, title: 'T', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b' }] });
  assert.equal(result.layout.nodes.length, 2);
  await assert.rejects(
    render({ specitect: 1, title: 'T', nodes: [{ id: 'a', label: 'A' }], edges: [{ from: 'a', to: 'nope' }] }),
    /invalid spec:[\s\S]*unknown-reference edges\[0\]\.to/,
  );
});

test('wrapped lines are evened out', async () => {
  const layout = (await render(specOf(VALID.replace('label: API', 'label: 토스페이먼츠 결제 대행 (외부 PG)')))).layout;
  assert.deepEqual(layout.nodes[0]!.label.lines, ['토스페이먼츠 결제', '대행 (외부 PG)']);
});

test('a sublabel, a count, a step and a two-way arrow are drawn', async () => {
  const plain = await render(specOf(VALID));
  const source = VALID.replace('label: API', 'label: API\n    sublabel: Node.js on Fargate\n    count: 3').replace('to: order-db', 'to: order-db\n    step: 2\n    bidirectional: true');
  const { layout, svg } = await render(specOf(source));
  const [before, after] = [plain.layout.nodes[0]!, layout.nodes[0]!];
  assert.deepEqual(after.sublabel?.lines, ['Node.js on Fargate']);
  assert.ok(after.card.height > before.height, 'the sublabel makes the card taller');
  assert.ok(after.width > after.card.width && after.height > after.card.height, 'the footprint holds the cards behind');
  assert.equal(after.badge?.text.lines[0], '\u00d73');
  for (const box of [after.card, after.badge!.box]) {
    assert.ok(box.x >= after.x && box.y >= after.y && box.x + box.width <= after.x + after.width + 0.01 && box.y + box.height <= after.y + after.height + 0.01);
  }
  assert.equal(layout.edges[0]!.label?.step?.text.lines[0], '2');
  assert.equal((svg.match(/class="sp-edge-arrow"/g) ?? []).length, 2);
  assert.equal((svg.match(/class="sp-node-stack"/g) ?? []).length, 2);
  assertSound(layout, 'new fields');
});

test('a node that nothing connects to sits below the diagram, not beside the entry point', async () => {
  const source = VALID.replace('nodes:\n', 'nodes:\n  - id: search\n    label: Search\n    tags: [planned]\n');
  const { layout } = await render(specOf(source));
  const box = (id: string) => layout.nodes.find((n) => n.node.id === id)!;
  const lowest = Math.max(...['api', 'order-db'].map((id) => box(id).y + box(id).height), ...layout.groups.map((g) => g.y + g.height));
  assert.ok(box('search').y >= lowest, 'below everything that is connected');
  assert.ok(box('search').y + box('search').height <= layout.height);
  assertSound(layout, 'loose node');
});

test('markers are dots on the node and a legend below the diagram', async () => {
  const source = VALID.replace('nodes:\n', 'markers:\n  - id: az-a\n    label: Zone A\n  - id: team\n    label: Payments team\nnodes:\n')
    .replace('label: API', 'label: API\n    markers: [az-a, team]')
    .replace('label: Order DB', 'label: Order DB\n    markers: [team]');
  const plain = await render(specOf(VALID));
  const { layout, svg } = await render(specOf(source));
  const [api, db] = layout.nodes;
  assert.deepEqual(api!.markers.map((m) => [m.id, m.index]), [['az-a', 1], ['team', 2]]);
  assert.deepEqual(db!.markers.map((m) => [m.id, m.index]), [['team', 2]]);
  for (const m of api!.markers) assert.ok(Math.abs(m.cy - api!.card.y) < 0.01 && m.cx > api!.card.x && m.cx < api!.card.x + api!.card.width, 'on the top border of the card');
  assert.deepEqual(layout.legend.map((item) => item.label.lines[0]), ['Zone A', 'Payments team']);
  const lowest = Math.max(...layout.nodes.map((n) => n.y + n.height), ...layout.groups.map((g) => g.y + g.height));
  for (const item of layout.legend) assert.ok(item.cy - item.r >= lowest && item.cy + item.r <= layout.height, 'the legend is below the diagram and on the canvas');
  assert.ok(layout.height > plain.layout.height);
  assert.equal(api!.width, plain.layout.nodes[0]!.width, 'markers do not change the size of a node');
  assert.equal((svg.match(/<circle class="sp-marker"/g) ?? []).length, 5);
  assert.deepEqual(plain.layout.legend, []);
});

test('count: many draws the stack without a number', async () => {
  const { layout, svg } = await render(specOf(VALID.replace('label: API', 'label: API\n    count: many')));
  assert.equal(layout.nodes[0]!.badge, undefined);
  assert.equal((svg.match(/class="sp-node-stack"/g) ?? []).length, 2);
  assert.ok(!svg.includes('class="sp-count-text"'));
});

test('an edge that returns is laid out like a forward edge and drawn as written', async () => {
  const source = `specitect: 1
title: Webhook
groups:
  - id: vpc
    label: VPC
nodes:
  - id: api
    label: API
    group: vpc
  - id: worker
    label: Worker
    group: vpc
  - id: provider
    label: Payment provider
  - id: queue
    label: Queue
edges:
  - from: api
    to: provider
    label: charge
  - from: provider
    to: api
    label: webhook
  - from: api
    to: queue
  - from: queue
    to: worker
`;
  const { layout } = await render(specOf(source));
  const box = (id: string) => layout.nodes.find((n) => n.node.id === id)!;
  const group = layout.groups[0]!;
  const edge = (from: string, to: string) => layout.edges.find((e) => e.edge.from === from && e.edge.to === to)!;
  for (const [from, to] of [['provider', 'api'], ['queue', 'worker']] as const) {
    const points = edge(from, to).points;
    // Drawn from its source to its target, and without leaving the area between them.
    assert.ok(Math.abs(points[0]!.x - box(from).x) < 1, `${from} -> ${to} starts at ${from}`);
    assert.ok(Math.abs(points.at(-1)!.x - (box(to).x + box(to).width)) < 1, `${from} -> ${to} ends at ${to}`);
    for (const p of points) assert.ok(p.x >= group.x && p.x <= box(from).x + 1 && p.y >= group.y - 1 && p.y <= layout.height, `${from} -> ${to} does not run around the diagram`);
  }
});

test('an edge to a group ends at the group border', async () => {
  const { layout } = await render(specOf(VALID.replace('from: api', 'from: order-db').replace('to: order-db', 'to: vpc')));
  const group = layout.groups[0]!;
  const end = layout.edges[0]!.points.at(-1)!;
  const onBorder = [group.x, group.x + group.width].some((x) => Math.abs(end.x - x) < 1) || [group.y, group.y + group.height].some((y) => Math.abs(end.y - y) < 1);
  assert.ok(onBorder, JSON.stringify({ end, group: { x: group.x, y: group.y, width: group.width, height: group.height } }));
});

test('a long edge label wraps, and labels stay clear of each other', async () => {
  const source = VALID.replace('to: order-db', 'to: order-db\n    label: a long edge label explaining that the cache is read through with a five minute TTL');
  const { layout } = await render(specOf(source));
  const label = layout.edges[0]!.label!;
  assert.ok(label.text.lines.length >= 3);
  assert.ok(label.box.width <= buildTheme().tokens.edgeLabelMaxWidth + 12);
  assertSound(layout, 'long edge label');
});

test('a labeled edge costs less room than two full layer gaps', async () => {
  const gap = async (label: string) => {
    const { layout } = await render(specOf(`specitect: 1\ntitle: T\nnodes:\n  - id: a\n    label: A\n  - id: b\n    label: B\nedges:\n  - from: a\n    to: b${label}\n`));
    return layout.nodes[1]!.x - (layout.nodes[0]!.x + layout.nodes[0]!.width);
  };
  const layerGap = buildTheme().tokens.layerGap;
  assert.equal(await gap(''), layerGap);
  assert.ok((await gap('\n    label: ab')) <= 2 * layerGap + 2);
});

test('a first node that only a cycle leads back to starts the diagram', async () => {
  const source = `specitect: 1
title: Push back to the app
groups:
  - id: vpc
    label: VPC
nodes:
  - id: app
    label: App
  - id: cdn
    label: CDN
  - id: api
    label: API
    group: vpc
  - id: push
    label: Push service
edges:
  - from: app
    to: cdn
  - from: cdn
    to: api
  - from: api
    to: push
  - from: push
    to: app
`;
  const { layout } = await render(specOf(source));
  const x = (id: string) => layout.nodes.find((n) => n.node.id === id)!.x;
  assert.ok(x('app') < x('cdn') && x('cdn') < x('api') && x('api') < x('push'));
});

test('maxWidth tries compact, then the other direction, and says so when nothing fits', async () => {
  const spec = specOf(readExample('eks-microservices.specitect.yaml'));
  const wide = await render(spec, { icons });
  assert.deepEqual([wide.direction, wide.compact], ['right', false]);
  const unchanged = await render(spec, { icons, maxWidth: 5000 });
  assert.deepEqual([unchanged.direction, unchanged.compact], ['right', false]);
  const compact = await render(spec, { icons, maxWidth: 1400 });
  assert.deepEqual([compact.direction, compact.compact], ['right', true]);
  assert.ok(compact.width <= 1400);
  const turned = await render(spec, { icons, maxWidth: 1000 });
  assert.equal(turned.direction, 'down');
  assert.ok(turned.width <= 1000 && turned.svg.includes('data-direction="down"'));
  assert.deepEqual((await render(spec, { icons, maxWidth: 300 })).diagnostics.map((d) => d.code).filter((c) => c === 'too-wide'), ['too-wide']);
});

test('maxWidth tightens the spacing when rearranging is not enough, and keeps text and icons', async () => {
  // Four layers of four: about as wide left to right as top to bottom, so turning does not help.
  const ids = ['a', 'b', 'c', 'd'].flatMap((layer) => [1, 2, 3, 4].map((i) => `${layer}${i}`));
  const edges = ['a', 'b', 'c'].flatMap((layer, l) => [1, 2, 3, 4].map((i) => `  - from: ${layer}${i}\n    to: ${['b', 'c', 'd'][l]}${i}`));
  const source = `specitect: 1\ntitle: Grid\ndirection: down\nnodes:\n${ids.map((id) => `  - id: ${id}\n    label: Node ${id}`).join('\n')}\nedges:\n${edges.join('\n')}\n`;
  const spec = specOf(source);
  const down = await render(spec);
  const right = await render(specOf(source.replace('direction: down', 'direction: right')));
  const limit = Math.min(down.width, right.width) - 30;
  const fitted = await render(spec, { maxWidth: limit });
  assert.ok(fitted.spacing < 1 && fitted.width <= limit, `${fitted.width} px at spacing ${fitted.spacing}, limit ${limit}`);
  assert.deepEqual(fitted.diagnostics, []);
  const [a, b] = [down.layout.nodes[1]!, fitted.layout.nodes[1]!];
  assert.deepEqual([b.width, b.height, b.label.fontSize], [a.width, a.height, a.label.fontSize]);
});

for (const [name, before] of [['wide-vpc', 1238], ['large-shop', 1218]] as const) {
  test(`maxWidth folds wide rows when no arrangement fits: ${name}`, async () => {
    const spec = specOf(readFileSync(new URL(`fixtures/${name}.specitect.yaml`, import.meta.url), 'utf8'));
    const result = await render(spec, { icons, maxWidth: 1000 });
    assert.ok(result.folded && result.width <= 1000, `${result.width} px, ${before} px without folding`);
    // Folding costs height, and the result says how much.
    assert.deepEqual(result.diagnostics.map((d) => [d.severity, d.code]), [['info', 'rows-folded']]);
    assert.ok(result.diagnostics[0]!.message.includes(`The diagram is ${result.width} x ${result.height} px; without folding it is about ${before} x `), result.diagnostics[0]!.message);
    assertSound(result.layout, name);
    // Without folding the diagram stays flatter and too wide, and folding is not offered.
    const flat = await render(spec, { icons, maxWidth: 1000, fold: false });
    assert.deepEqual([flat.folded, flat.width], [false, before]);
    assert.ok(flat.height < result.height);
    assert.deepEqual(flat.diagnostics.map((d) => d.code), ['too-wide']);
    assert.doesNotMatch(flat.diagnostics[0]!.hint!, /[Ff]old/);
    // The ordering that folds a row is not an edge of the diagram.
    assert.equal(result.svg.match(/class="sp-edge-line"/g)!.length, spec.edges.length);
  });
}

test('render stops when its signal is aborted', async () => {
  const spec = specOf(readFileSync(new URL('fixtures/large-shop.specitect.yaml', import.meta.url), 'utf8'));
  const controller = new AbortController();
  const work = render(spec, { icons, maxWidth: 1000, signal: controller.signal });
  setTimeout(() => controller.abort(new Error('newer text')), 50);
  await assert.rejects(work, /newer text/);
});

test('rows are not folded when an arrangement fits, and unconnected nodes stay out of it', async () => {
  const saas = await render(specOf(readExample('saas-platform.specitect.yaml')), { icons, maxWidth: 1000 });
  assert.ok(saas.width <= 1000 && !saas.folded);
  const row = [1, 2, 3, 4, 5, 6].map((i) => `  - id: store-${i}\n    label: Store number ${i}`).join('\n');
  const edges = [1, 2, 3, 4, 5, 6].map((i) => `  - from: api\n    to: store-${i}`).join('\n');
  const spec = specOf(`specitect: 1\ntitle: Fan\ndirection: down\nnodes:\n  - id: api\n    label: API\n${row}\n  - id: idea\n    label: Idea\n  - id: plan\n    label: Plan\nedges:\n${edges}\n`);
  const fan = await render(spec, { maxWidth: 340 });
  assert.ok(fan.folded && fan.width <= 340, `${fan.width} px`);
  assertSound(fan.layout, 'fan');
  const bottom = Math.max(...fan.layout.nodes.filter((n) => n.node.id.startsWith('store')).map((n) => n.y + n.height));
  for (const n of fan.layout.nodes) if (n.node.id === 'idea' || n.node.id === 'plan') assert.ok(n.y > bottom);
});

test('when nothing fits, the warning names the row that makes the diagram wide', async () => {
  const row = [1, 2, 3, 4, 5].map((i) => `  - id: store-${i}\n    label: Store number ${i}\n    group: data`).join('\n');
  const edges = [1, 2, 3, 4, 5].map((i) => `  - from: api\n    to: store-${i}`).join('\n');
  const spec = specOf(`specitect: 1\ntitle: Fan out\ngroups:\n  - id: data\n    label: Data\nnodes:\n  - id: api\n    label: API\n    group: data\n${row}\nedges:\n${edges}\n`);
  const result = await render(spec, { maxWidth: 150 });
  const warning = result.diagnostics.find((d) => d.code === 'too-wide')!;
  assert.match(warning.message, /is \d+ px wide in its narrowest arrangement, more than the 150 px asked for\./);
  assert.match(warning.hint!, /^Inside "data", the widest row holds ("[a-z0-9-]+", )+"[a-z0-9-]+" and is \d+ px wide\. Put fewer elements side by side, or split the diagram\. /);
  // Folding would not reach the limit, so it is not done, but the width it can reach is named and holds.
  assert.equal(result.folded, false);
  const [, width, size] = /--max-width (\d+) would give about (\d+ x \d+) px\.$/.exec(warning.hint!)!;
  const folded = await render(spec, { maxWidth: Number(width) });
  assert.ok(folded.folded);
  assert.equal(`${folded.width} x ${folded.height}`, size);
  // Labels wider than the limit in a chain: there is no row to fold.
  const chain = specOf('specitect: 1\ntitle: Chain\nnodes:\n  - id: a\n    label: A\n  - id: b\n    label: B\nedges:\n  - from: a\n    to: b\n');
  const narrow = await render(chain, { maxWidth: 50 });
  assert.ok(!narrow.folded);
  assert.match(narrow.diagnostics.find((d) => d.code === 'too-wide')!.hint!, /^The element "[ab]" alone is \d+ px wide\. Put fewer elements side by side, or split the diagram\.$/);
  assert.equal(result.spacing, 0.55);
});

for (const file of exampleFiles) {
  test(`${file} is sound when groups run across the flow`, async () => {
    const spec = specOf(readExample(file));
    const { layout } = await render(spec, { icons, compact: true });
    assertSound(layout, `${file}/compact`);
    for (const e of layout.edges) {
      for (let i = 0; i < e.points.length - 1; i++) {
        const [p, q] = [e.points[i]!, e.points[i + 1]!];
        assert.ok(Math.abs(p.x - q.x) < 0.02 || Math.abs(p.y - q.y) < 0.02, `${file}: the edge ${e.edge.from} -> ${e.edge.to} has a slanted piece where two parts join`);
      }
    }
  });
}

test('compact: a line takes the short way out of a group instead of following the flow inside it', async () => {
  const { layout } = await render(specOf(readExample('feature-tour.specitect.yaml')), { icons, compact: true });
  const presence = layout.edges.find((e) => e.edge.from === 'chat' && e.edge.to === 'presence')!;
  assert.equal(presence.points.length, 2, 'straight from the side of one node to the side of the other');
  const dr = await render(specOf(readExample('multi-region-dr.specitect.yaml')), { icons, compact: true });
  const replication = dr.layout.edges.find((e) => e.edge.from === 'seoul-s3' && e.edge.to === 'tokyo-s3')!;
  const bottom = Math.max(...dr.layout.nodes.filter((n) => n.node.group).map((n) => n.y + n.height));
  assert.ok(replication.points.every((p) => p.y < bottom), 'not below the last node');
});

test('compact: lines end on their nodes and keep clear of the others', async () => {
  const fixtures = ['wide-vpc', 'large-shop'].map((name) => readFileSync(new URL(`fixtures/${name}.specitect.yaml`, import.meta.url), 'utf8'));
  for (const source of [...exampleFiles.map(readExample), ...fixtures]) {
    const spec = specOf(source);
    const { layout } = await render(spec, { icons, compact: true });
    const boxes = new Map<string, Box>([...layout.nodes.map((n) => [n.node.id, n] as const), ...layout.groups.map((g) => [g.group.id, g] as const)]);
    for (const e of layout.edges) {
      const name = `${spec.title}: ${e.edge.from} -> ${e.edge.to}`;
      const ends = [[e.points[0]!, e.edge.from], [e.points[e.points.length - 1]!, e.edge.to]] as const;
      for (const [p, id] of ends) assert.ok(overlaps(lineBox(p, p), boxes.get(id)!), `${name} does not reach ${id}`);
      for (const n of layout.nodes) {
        const inner = { x: n.x + 1, y: n.y + 1, width: n.width - 2, height: n.height - 2 };
        for (let i = 0; i < e.points.length - 1; i++) assert.ok(!overlaps(lineBox(e.points[i]!, e.points[i + 1]!), inner), `${name} runs through ${n.node.id}`);
      }
    }
  }
});

test('compact says so when it is wider than the normal layout', async () => {
  const source = `specitect: 1
title: Few groups, edges straight across
groups:
  - id: left
    label: Left
  - id: right
    label: Right
nodes:
${[1, 2, 3, 4].map((i) => `  - id: a${i}\n    label: Service ${i}\n    group: left`).join('\n')}
${[1, 2, 3, 4].map((i) => `  - id: b${i}\n    label: Store ${i}\n    group: right`).join('\n')}
edges:
${[1, 2, 3, 4].map((i) => `  - from: a1\n    to: b${i}\n    label: reads and writes`).join('\n')}
`;
  const spec = specOf(source);
  const compact = await render(spec, { compact: true });
  assert.deepEqual(compact.diagnostics.map((d) => d.code), ['compact-wider']);
  assert.deepEqual((await render(spec)).diagnostics, []);
});

test('a dark theme uses the dark variant of an icon when the pack has one', async () => {
  const spec = specOf(VALID.replace('label: API', 'label: API\n    icon: aws:user').replace('label: Order DB', 'label: Order DB\n    icon: aws:rds'));
  const icon = (r: Awaited<ReturnType<typeof render>>, id: string) => r.layout.nodes.find((n) => n.node.id === id)!.icon!.icon;
  const light = await render(spec, { icons });
  const dark = await render(spec, { icons, theme: ['dark'] });
  assert.equal(icon(light, 'api'), icons.resolve('aws:user'));
  assert.equal(icon(dark, 'api'), icons.resolve('aws:user-dark'));
  assert.notEqual(icons.resolve('aws:user-dark'), icons.resolve('aws:user'));
  assert.equal(icon(dark, 'order-db'), icons.resolve('aws:rds'), 'an icon without a variant is used as it is');
});

test('a themable icon is drawn into the diagram and takes the theme color', async () => {
  const spec = specOf(VALID.replace('label: API', 'label: API\n    icon: generic:service').replace('label: Order DB', 'label: Order DB\n    icon: aws:rds'));
  const { svg } = await render(spec, { icons, vars: { '--sp-icon-color': '#ff00aa' } });
  assert.match(svg, /<svg class="sp-icon" x="[\d.]+" y="[\d.]+" width="48" height="48" viewBox="0 0 24 24"[^>]*stroke="currentColor"/);
  assert.ok(svg.includes('--sp-icon-color: #ff00aa'));
  assert.equal((svg.match(/<image class="sp-icon"/g) ?? []).length, 1, 'the AWS icon is still an embedded image');
});

test('a themable icon from another pack is stripped of anything active', async () => {
  const hostile = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" onload="alert(1)"><style>* { fill: red }</style><script>alert(2)</script><a href="https://example.com"><rect id="x" width="10" height="10" onclick="alert(3)" fill="currentColor"/></a><use href="#x"/></svg>';
  const pack = createPack({ prefix: 'acme', format: 'svg', themable: true, icons: { logo: hostile } });
  const { svg } = await render(specOf(VALID.replace('label: API', 'label: API\n    icon: acme:logo')), { icons: [pack] });
  const icon = /<svg class="sp-icon"[\s\S]*?<\/svg>/.exec(svg)![0];
  assert.ok(!/script|<style|onload|onclick|example\.com|\sid=/.test(icon), icon);
  assert.ok(icon.includes('fill="currentColor"') && icon.includes('href="#x"'));
});

test('rules are tied to the theme, so diagrams with different themes can share a page', async () => {
  const spec = specOf(VALID);
  const [light, same, dark] = await Promise.all([render(spec), render(spec), render(spec, { theme: ['dark'] })]);
  const id = (svg: string) => /data-theme="([a-z0-9]+)"/.exec(svg)![1]!;
  assert.equal(id(light.svg), id(same.svg));
  assert.notEqual(id(light.svg), id(dark.svg));
  const css = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(dark.svg)![1]!;
  assert.ok(css.includes(`.specitect[data-theme="${id(dark.svg)}"] .sp-node-box`));
  assert.ok(!/\.specitect(?!\[data-theme=)/.test(css), 'no rule applies to every diagram on the page');
});

test('compact keeps the top level in the direction of the diagram and stacks the inside of groups', async () => {
  const spec = specOf(readExample('multi-region-dr.specitect.yaml'));
  const normal = await render(spec, { icons });
  const compact = await render(spec, { icons, compact: true });
  assert.ok(compact.width < normal.width * 0.75, `${compact.width} vs ${normal.width}`);
  const box = (r: typeof compact, id: string) => r.layout.nodes.find((n) => n.node.id === id)!;
  const group = (id: string) => compact.layout.groups.find((g) => g.group.id === id)!;
  assert.ok(group('seoul').x + group('seoul').width <= group('tokyo').x, 'the regions stand side by side');
  assert.ok(box(compact, 'seoul-alb').y < box(compact, 'seoul-api').y, 'inside a region the flow runs down');
});

test('a line break avoids splitting parentheses', async () => {
  const layout = (await render(specOf(VALID.replace('label: API', 'label: 챗봇 API (ECS Fargate)\n    size: lg')))).layout;
  assert.deepEqual(layout.nodes[0]!.label.lines, ['챗봇 API', '(ECS Fargate)']);
});

test('a flow without a cycle is not reordered by the order of the spec', async () => {
  const source = `specitect: 1
title: Listed backwards
direction: down
nodes:
  - id: store
    label: Store
  - id: query
    label: Query
  - id: dashboard
    label: Dashboard
edges:
  - from: query
    to: store
  - from: dashboard
    to: query
`;
  const layout = (await render(specOf(source))).layout;
  const y = (id: string) => layout.nodes.find((n) => n.node.id === id)!.y;
  assert.ok(y('dashboard') < y('query') && y('query') < y('store'));
});

test('a cycle keeps the nodes listed first in front', async () => {
  const source = `specitect: 1
title: Cycle
nodes:
  - id: user
    label: User
  - id: chat
    label: Chat
  - id: bot
    label: Bot
edges:
  - from: user
    to: chat
  - from: chat
    to: bot
  - from: bot
    to: chat
`;
  const layout = (await render(specOf(source))).layout;
  const x = (id: string) => layout.nodes.find((n) => n.node.id === id)!.x;
  assert.ok(x('user') < x('chat') && x('chat') < x('bot'));
});

test('scale and fluid change the pixel size only', async () => {
  const spec = specOf(VALID);
  const base = await render(spec);
  const scaled = await render(spec, { scale: 2 });
  const fluid = await render(spec, { fluid: true });
  assert.ok(scaled.svg.includes(`width="${base.width * 2}" height="${base.height * 2}"`));
  assert.ok(scaled.svg.includes(`viewBox="0 0 ${base.width} ${base.height}"`));
  assert.ok(!/<svg[^>]* width=/.test(fluid.svg));
});

test('text from the spec is escaped', async () => {
  const source = VALID.replace('title: Test', 'title: "<script>alert(1)</script> & co"').replace('label: API', 'label: "<img onerror=x>"');
  const { svg } = await render(specOf(source));
  assert.ok(!svg.includes('<script>'));
  assert.ok(!svg.includes('<img'));
  assert.ok(svg.includes('&lt;script&gt;'));
});

test('icons are embedded unmodified', async () => {
  const spec = specOf(VALID.replace('label: API', 'label: API\n    icon: aws:lambda'));
  const { svg } = await render(spec, { icons });
  const data = /href="data:image\/svg\+xml;base64,([^"]+)"/.exec(svg)?.[1];
  assert.equal(Buffer.from(data!, 'base64').toString('utf8'), icons.resolve('aws:lambda')!.svg);
});

test('inlineVars leaves no var() for converters without CSS variable support', async () => {
  const { svg } = await render(specOf(VALID), { theme: ['dark'], inlineVars: true });
  assert.ok(!svg.includes('var('));
  assert.ok(svg.includes('#0b1220'));
});

test('a group name moves along the top of its group to stay clear of lines', async () => {
  const crossed = (layout: Layout, box: Box) =>
    layout.edges.some((e) => (e.label && overlaps(box, e.label.box)) || e.points.some((p, i) => i > 0 && overlaps(box, lineBox(e.points[i - 1]!, p))));
  let moved = 0;
  for (const file of exampleFiles) {
    const spec = { ...specOf(readExample(file)), direction: 'down' as const };
    for (const compact of [false, true]) {
      const { layout } = await render(spec, { icons, compact });
      for (const g of layout.groups) {
        const context = `${file} ${g.group.id}`;
        const inset = 16;
        assert.ok(inside(g.header, g), `${context}: the name leaves its group`);
        assert.ok(g.label.x >= g.header.x && g.label.x < g.header.x + g.header.width, `${context}: the text is not on its backdrop`);
        for (const n of layout.nodes) assert.ok(!overlaps(g.header, n), `${context}: the name covers ${n.node.id}`);
        if (g.header.x > g.x + inset + 0.01) moved++;
        if (!crossed(layout, g.header)) continue;
        // Crossed only when no place in the strip is free.
        for (let x = g.x + inset; x + g.header.width + inset <= g.x + g.width; x += 4) {
          assert.ok(crossed(layout, { ...g.header, x: x - 10, width: g.header.width + 20 }), `${context}: the name is crossed although there is room at ${x}`);
        }
      }
    }
  }
  assert.ok(moved > 0, 'the examples contain groups whose name has to move');
});

test('no line passes behind a group name, in narrow groups either', async () => {
  for (const file of exampleFiles) {
    const spec = specOf(readExample(file));
    for (const options of [{}, { compact: true }, { maxWidth: 1000 }]) {
      const { layout } = await render(spec, { icons, ...options });
      for (const g of layout.groups) {
        assert.ok(inside(g.header, g), `${file}: the name of ${g.group.id} leaves its group`);
        for (const e of layout.edges) {
          for (let i = 0; i < e.points.length - 1; i++) {
            assert.ok(!overlaps(g.header, lineBox(e.points[i]!, e.points[i + 1]!)), `${file} ${JSON.stringify(options)}: ${e.edge.from} -> ${e.edge.to} crosses the name of ${g.group.id}`);
          }
        }
      }
    }
  }
});

test('a group is at least as wide as its name, in every direction', async () => {
  for (const direction of ['down', 'right']) {
    for (const compact of [false, true]) {
      const spec = specOf(`specitect: 1\ntitle: Names\ndirection: ${direction}\ngroups:\n  - id: net\n    label: Production application subnet (private)\nnodes:\n  - id: user\n    label: User\n  - id: app\n    label: App\n    group: net\nedges:\n  - from: user\n    to: app\n`);
      const { layout } = await render(spec, { compact });
      const group = layout.groups[0]!;
      assert.ok(inside(group.header, group), `${direction}, compact ${compact}: ${group.header.width} px in ${group.width} px`);
      assert.ok(group.height < 200, `${direction}, compact ${compact}: ${group.height} px high`);
    }
  }
});

test('labels without a free spot get more room instead of covering something', async () => {
  const theme = buildTheme({ vars: { '--sp-font-size': '20px', '--sp-edge-font-size': '20px' } });
  for (const file of exampleFiles) {
    for (const direction of ['right', 'down'] as const) {
      for (const compact of [false, true]) {
        const { layout } = await render({ ...specOf(readExample(file)), direction }, { icons, theme, compact });
        assertSound(layout, `${file} ${direction}`);
        assert.deepEqual(layout.diagnostics, [], `${file} ${direction} compact=${compact}`);
      }
    }
  }
});

test('more room for labels does not break a width limit', async () => {
  const spec = specOf(readExample('saas-platform.specitect.yaml'));
  const vars = { '--sp-edge-font-size': '20px', '--sp-font-size': '20px' };
  const free = await render({ ...spec, direction: 'down' }, { icons, vars });
  const limit = free.width - 1;
  const limited = await render({ ...spec, direction: 'down' }, { icons, vars, maxWidth: limit });
  assert.ok(limited.width <= limit);
});
