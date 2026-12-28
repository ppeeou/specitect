import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyView, parse, render } from '../src/index.ts';
import type { Spec } from '../src/index.ts';
import { icons, readExample } from './helpers.ts';

const SOURCE = `specitect: 1
title: Orders
groups:
  - id: vpc
    label: VPC
    kind: network
  - id: app
    label: App
    parent: vpc
nodes:
  - id: user
    label: User
    role: user
  - id: lb
    label: Load balancer
    icon: aws:alb
    group: vpc
  - id: api
    label: API
    sublabel: ECS
    icon: aws:ecs
    role: service
    group: app
  - id: db
    label: DB
    sublabel: Aurora
    icon: aws:aurora
    role: database
    group: app
  - id: metrics
    label: Metrics
edges:
  - from: user
    to: lb
    label: request
    step: 1
  - from: lb
    to: api
  - from: api
    to: db
    kind: data
  - from: metrics
    to: api
    label: scrape
views:
  - id: logical
    title: Orders, logical
    icons: role
    sublabels: false
    hide: [vpc, lb, metrics]
  - id: all
`;

const specOf = (source: string): Spec => {
  const { spec, diagnostics } = parse(source, { icons });
  assert.ok(spec, JSON.stringify(diagnostics));
  return spec;
};

test('a view hides, dissolves and steps over, and draws roles', () => {
  const { spec } = applyView(specOf(SOURCE), 'logical');
  assert.ok(spec);
  assert.equal(spec.title, 'Orders, logical');
  assert.deepEqual(spec.nodes.map((n) => n.id), ['user', 'api', 'db']);
  assert.deepEqual(spec.nodes.map((n) => n.icon), ['generic:user', 'generic:service', 'generic:database']);
  assert.ok(spec.nodes.every((n) => n.sublabel === undefined));
  // The hidden VPC is dissolved: its inner group moves to the top level and keeps its nodes.
  assert.deepEqual(spec.groups.map((g) => [g.id, g.parent]), [['app', undefined]]);
  assert.equal(spec.nodes[1]!.group, 'app');
  // The hidden load balancer is stepped over; the hidden metrics node, which only calls, just goes.
  assert.deepEqual(spec.edges.map((e) => [e.from, e.to, e.label, e.step, e.kind]), [['api', 'db', undefined, undefined, 'data'], ['user', 'api', 'request', 1, 'sync']]);
});

test('a view without settings shows the whole spec', async () => {
  const spec = specOf(SOURCE);
  const whole = await render(spec, { icons });
  const viewed = await render(spec, { icons, view: 'all' });
  assert.equal(viewed.svg, whole.svg);
});

test('a node with a role and no icon is drawn with the icon of the role', async () => {
  const { svg, layout } = await render(specOf(SOURCE), { icons });
  assert.equal(layout.nodes[0]!.icon?.ref, 'generic:user');
  assert.ok(svg.includes('data-id="user" data-size="md" data-icon="generic:user" data-role="user"'));
});

test('a view that does not exist, or hides everything, is an error with a way out', async () => {
  const spec = specOf(SOURCE);
  const missing = applyView(spec, 'nope').diagnostics[0]!;
  assert.equal(missing.code, 'unknown-view');
  assert.match(missing.hint!, /"logical", "all"/);
  await assert.rejects(render(spec, { icons, view: 'nope' }), /unknown-view/);
  const empty = applyView(specOf(SOURCE.replace('hide: [vpc, lb, metrics]', 'hide: [user, lb, api, db, metrics]')), 'logical').diagnostics[0]!;
  assert.equal(empty.code, 'empty-view');
});

test('views are validated with the spec', () => {
  const codes = (source: string) => parse(source, { icons }).diagnostics.map((d) => `${d.code} ${d.path}`);
  assert.deepEqual(codes(SOURCE.replace('hide: [vpc, lb, metrics]', 'hide: [vpc, lbb]')), ['unknown-reference views[0].hide[1]']);
  assert.deepEqual(codes(SOURCE.replace('  - id: all', '  - id: logical')), ['duplicate-id views[1].id']);
  assert.deepEqual(codes(SOURCE.replace('icons: role', 'icons: roles')), ['invalid-value views[0].icons']);
  const role = parse(SOURCE.replace('role: database', 'role: databse'), { icons }).diagnostics;
  assert.deepEqual(role.map((d) => [d.code, d.severity]), [['unknown-role', 'warning']]);
  assert.match(role[0]!.hint!, /"database"/);
});

test('the example gives a logical and a deployment diagram', async () => {
  const spec = specOf(readExample('order-views.specitect.yaml'));
  const logical = await render(spec, { icons, view: 'logical' });
  const deployment = await render(spec, { icons, view: 'deployment' });
  assert.equal(logical.layout.groups.length, 1);
  assert.ok(logical.layout.nodes.every((n) => !n.icon || n.icon.ref.startsWith('generic:')));
  assert.equal(deployment.layout.groups.length, 4);
  assert.equal(deployment.direction, 'down');
  assert.ok(deployment.layout.nodes.some((n) => n.icon?.ref === 'aws:aurora'));
});

test('a view can hide markers, and an id shared with an element means the element', () => {
  const marked = SOURCE.replace('views:\n', 'markers:\n  - id: az-a\n    label: Zone A\n  - id: db\n    label: Database team\nviews:\n')
    .replace('  - id: metrics\n    label: Metrics', '  - id: metrics\n    label: Metrics\n    markers: [az-a, db]');
  const view = (hide: string) => applyView(specOf(marked.replace('hide: [vpc, lb, metrics]', `hide: [${hide}]`)), 'logical').spec!;
  const plain = view('az-a');
  assert.deepEqual(plain.markers.map((m) => m.id), ['db']);
  assert.deepEqual(plain.nodes.find((n) => n.id === 'metrics')!.markers, ['db']);
  const shared = view('db');
  assert.ok(!shared.nodes.some((n) => n.id === 'db'));
  assert.deepEqual(shared.markers.map((m) => m.id), ['az-a', 'db']);
  const typo = parse(marked.replace('hide: [vpc, lb, metrics]', 'hide: [az-b]'), { icons }).diagnostics[0]!;
  assert.match(typo.hint!, /"az-a"/);
});
