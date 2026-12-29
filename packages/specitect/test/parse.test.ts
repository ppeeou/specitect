import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parse } from '../src/index.ts';
import type { Diagnostic } from '../src/index.ts';
import { VALID, exampleFiles, icons, readExample } from './helpers.ts';

const only = (diagnostics: Diagnostic[], code: string) => {
  const found = diagnostics.filter((d) => d.code === code);
  assert.equal(found.length, 1, `expected one ${code}, got ${JSON.stringify(diagnostics)}`);
  return found[0]!;
};

test('examples are valid, with no warnings, including icon references', () => {
  assert.ok(exampleFiles.length >= 4);
  for (const file of exampleFiles) {
    const { spec, diagnostics } = parse(readExample(file), { icons });
    assert.deepEqual(diagnostics, [], file);
    assert.ok(spec, file);
  }
});

test('defaults are filled in', () => {
  const { spec } = parse(VALID);
  assert.equal(spec?.direction, 'right');
  assert.equal(spec?.nodes[0]?.size, 'md');
  assert.equal(spec?.edges[0]?.kind, 'sync');
  assert.equal(spec?.groups[0]?.kind, 'boundary');
});

test('JSON input is accepted', () => {
  const { spec, diagnostics } = parse('{"specitect": 1, "title": "T", "nodes": [{"id": "a", "label": "A"}]}');
  assert.deepEqual(diagnostics, []);
  assert.equal(spec?.nodes.length, 1);
});

test('unknown reference: location, cause and a suggested fix', () => {
  const { spec, diagnostics } = parse(VALID.replace('to: order-db', 'to: orderdb'));
  assert.equal(spec, undefined);
  const d = only(diagnostics, 'unknown-reference');
  assert.equal(d.path, 'edges[0].to');
  assert.equal(d.line, 14);
  assert.match(d.message, /"orderdb" does not exist/);
  assert.match(d.hint!, /"order-db"/);
});

test('an edge may end at a group, but not at a group that holds its other end', () => {
  const outside = parse(VALID.replace('from: api', 'from: order-db').replace('to: order-db', 'to: vpc'));
  assert.deepEqual(outside.diagnostics, []);
  assert.ok(outside.spec);
  const inside = only(parse(VALID.replace('to: order-db', 'to: vpc')).diagnostics, 'edge-inside-group');
  assert.match(inside.message, /"vpc" and "api", which is inside it/);
});

test('the new optional fields are checked', () => {
  const ok = parse(VALID.replace('label: API', 'label: API\n    sublabel: Node.js\n    count: 3').replace('to: order-db', 'to: order-db\n    step: 1\n    bidirectional: true'));
  assert.deepEqual(ok.diagnostics, []);
  assert.deepEqual([ok.spec?.nodes[0]?.count, ok.spec?.edges[0]?.step, ok.spec?.edges[0]?.bidirectional, ok.spec?.edges[1]?.bidirectional], [3, 1, true, undefined]);
  const one = only(parse(VALID.replace('label: API', 'label: API\n    count: 1')).diagnostics, 'invalid-value');
  assert.match(one.message, /2 or more, or the word many/);
  assert.equal(parse(VALID.replace('label: API', 'label: API\n    count: many')).spec?.nodes[0]?.count, 'many');
  const alias = only(parse(VALID.replace('label: API', 'label: API\n    replicas: 3')).diagnostics, 'unknown-field');
  assert.match(alias.hint!, /"count"/);
});

test('unknown field suggests the real field name', () => {
  const d = only(parse(VALID.replace('label: API', 'name: API')).diagnostics, 'unknown-field');
  assert.equal(d.path, 'nodes[0].name');
  assert.equal(d.line, 8);
  assert.match(d.hint!, /"label"/);
});

test('presentation fields are rejected with an explanation', () => {
  const d = only(parse(VALID.replace('label: API', 'label: API\n    x: 10')).diagnostics, 'unknown-field');
  assert.match(d.hint!, /theme/);
});

test('missing field', () => {
  const d = only(parse(VALID.replace('    label: API\n', '')).diagnostics, 'missing-field');
  assert.equal(d.path, 'nodes[0].label');
  assert.equal(d.line, 7);
});

test('invalid id suggests a valid one', () => {
  const d = only(parse(VALID.replace('- id: api', '- id: Order_API')).diagnostics, 'invalid-id');
  assert.match(d.hint!, /"order-api"/);
});

test('a value that belongs elsewhere in the format is pointed there', () => {
  const kind = only(parse(VALID.replace('to: order-db', 'to: order-db\n    kind: bidirectional')).diagnostics, 'invalid-value');
  assert.match(kind.hint!, /bidirectional: true/);
  const tag = only(parse(VALID.replace('to: order-db', 'to: order-db\n    kind: planned')).diagnostics, 'invalid-value');
  assert.match(tag.hint!, /tags: \[planned\]/);
  const status = only(parse(VALID.replace('label: API', 'label: API\n    status: planned')).diagnostics, 'unknown-field');
  assert.match(status.hint!, /tags: \[planned\]/);
  const yes = only(parse(VALID.replace('to: order-db', 'to: order-db\n    bidirectional: yes')).diagnostics, 'invalid-type');
  assert.match(yes.hint!, /true or false/);
});

test('markers are checked: defined once, used, and every one a node lists exists', () => {
  const withMarkers = VALID.replace('nodes:\n', 'markers:\n  - id: az-a\n    label: Zone A\nnodes:\n').replace('label: API', 'label: API\n    markers: [az-a]');
  assert.deepEqual(parse(withMarkers).diagnostics, []);
  const typo = only(parse(withMarkers.replace('markers: [az-a]', 'markers: [aza]')).diagnostics, 'unknown-reference');
  assert.equal(typo.path, 'nodes[0].markers[0]');
  assert.match(typo.hint!, /"az-a"/);
  const unused = parse(withMarkers.replace('\n    markers: [az-a]', '')).diagnostics;
  assert.deepEqual(unused.map((d) => [d.code, d.severity]), [['unused-marker', 'warning']]);
  const group = only(parse(VALID.replace('label: API', 'label: API\n    markers: [vpc]')).diagnostics, 'unknown-reference');
  assert.match(group.hint!, /is a group/);
  const alias = only(parse(VALID.replace('label: API', 'label: API\n    az: a')).diagnostics, 'unknown-field');
  assert.match(alias.hint!, /"markers"/);
});

test('an abbreviated value suggests the one it abbreviates', () => {
  const d = only(parse(VALID.replace('    label: VPC', '    label: VPC\n    kind: net')).diagnostics, 'invalid-value');
  assert.match(d.hint!, /"network"/);
});

test('invalid enum value suggests the closest one', () => {
  const d = only(parse(VALID.replace('to: order-db', 'to: order-db\n    kind: asynch')).diagnostics, 'invalid-value');
  assert.match(d.hint!, /"async"/);
});

test('duplicate id across groups and nodes', () => {
  const d = only(parse(VALID.replace('- id: order-db', '- id: vpc')).diagnostics, 'duplicate-id');
  assert.equal(d.path, 'nodes[1].id');
  assert.match(d.hint!, /groups\[0\]\.id on line 4/);
});

test('group cycle is reported once', () => {
  const source = VALID.replace('    label: VPC\n', '    label: VPC\n    parent: inner\n  - id: inner\n    label: Inner\n    parent: vpc\n');
  const d = only(parse(source).diagnostics, 'group-cycle');
  assert.match(d.message, /vpc -> inner -> vpc/);
});

test('all problems are reported together', () => {
  const source = VALID.replace('label: API', 'name: API').replace('to: order-db', 'to: nope').replace('specitect: 1', 'specitect: 2');
  const codes = parse(source).diagnostics.map((d) => d.code).sort();
  assert.deepEqual(codes, ['invalid-value', 'unknown-field', 'unknown-reference']);
});

test('a value under a wrong field name is still checked, so one run reports both', () => {
  const diagnostics = parse(VALID.replace('from: api', 'source: api').replace('to: order-db', 'target: orderdb')).diagnostics;
  assert.deepEqual(diagnostics.map((d) => d.code).sort(), ['unknown-field', 'unknown-field', 'unknown-reference']);
  const d = only(diagnostics, 'unknown-reference');
  assert.equal(d.path, 'edges[0].target');
  assert.match(d.hint!, /"order-db"/);
});

test('a mistyped parent does not also report its target as empty', () => {
  const source = VALID.replace('    label: VPC\n', '    label: VPC\n  - id: subnet\n    label: Subnet\n    parent: vcp\n').replace('group: vpc', 'group: subnet');
  const codes = parse(source).diagnostics.map((d) => d.code);
  assert.deepEqual(codes, ['unknown-reference']);
});

test('an icon without a pack suggests real names', () => {
  const d = only(parse(VALID.replace('label: API', 'label: API\n    icon: redis'), { icons }).diagnostics, 'invalid-icon');
  assert.match(d.hint!, /Did you mean "aws:redis"/);
});

test('a renamed field is one mistake, not two', () => {
  const codes = parse(VALID.replace('from: api', 'source: api')).diagnostics.map((d) => d.code);
  assert.deepEqual(codes, ['unknown-field']);
  const untouched = parse(VALID.replace('    label: API\n', '    color: red\n')).diagnostics.map((d) => d.code).sort();
  assert.deepEqual(untouched, ['missing-field', 'unknown-field']);
});

test('syntax error has a position', () => {
  const { spec, diagnostics } = parse('specitect: 1\ntitle: [unclosed\n');
  assert.equal(spec, undefined);
  assert.equal(diagnostics[0]?.code, 'syntax');
  assert.ok(diagnostics[0]?.line);
});

test('empty input', () => {
  assert.equal(parse('').diagnostics[0]?.code, 'invalid-type');
});

test('warnings do not block the spec', () => {
  const { spec, diagnostics } = parse(VALID.replace('    group: vpc\n', ''));
  assert.ok(spec);
  assert.equal(only(diagnostics, 'empty-group').severity, 'warning');
});

test('unknown icon is a warning with similar names', () => {
  const { spec, diagnostics } = parse(VALID.replace('label: API', 'label: API\n    icon: aws:lamda'), { icons });
  assert.ok(spec);
  const d = only(diagnostics, 'unknown-icon');
  assert.match(d.hint!, /aws:lambda/);
});

test('unknown icon pack lists the available packs', () => {
  const d = only(parse(VALID.replace('label: API', 'label: API\n    icon: gcp:run'), { icons }).diagnostics, 'unknown-icon-pack');
  assert.match(d.hint!, /aws, k8s, generic/);
});

test('icons can be given as a list of packs, as the README shows', () => {
  const packs = icons.list();
  const withIcon = (ref: string) => VALID.replace('label: API', `label: API\n    icon: ${ref}`);
  assert.deepEqual(parse(withIcon('aws:ecs'), { icons: packs }).diagnostics, []);
  const broken = withIcon('aws:nope-nope');
  only(parse(broken, { icons: packs }).diagnostics, 'unknown-icon');
});
