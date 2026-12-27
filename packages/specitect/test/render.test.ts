import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTheme, parse, render } from '../src/index.ts';
import type { Box, Layout, Spec } from '../src/index.ts';
import { VALID, exampleFiles, icons, readExample } from './helpers.ts';

const specOf = (source: string): Spec => {
  const { spec, diagnostics } = parse(source, { icons });
  assert.ok(spec, JSON.stringify(diagnostics));
  return spec;
};

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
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
    if (e.label) {
      for (const n of layout.nodes) assert.ok(!overlaps(e.label.box, n), `${context}: label "${e.edge.label}" covers node ${n.node.id}`);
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
      assert.equal(drawnIcons, spec.nodes.filter((n) => n.icon).length, 'every referenced icon is drawn');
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

test('wrapped lines are evened out', async () => {
  const layout = (await render(specOf(VALID.replace('label: API', 'label: 토스페이먼츠 결제 대행 (외부 PG)')))).layout;
  assert.deepEqual(layout.nodes[0]!.label.lines, ['토스페이먼츠 결제', '대행 (외부 PG)']);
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
