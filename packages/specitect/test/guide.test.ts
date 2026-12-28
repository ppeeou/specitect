import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTIONS, EDGE_KINDS, FIELDS, GROUP_KINDS, GUIDE_EXAMPLE, NODE_SIZES, VIEW_ICONS, guide, jsonSchema, parse } from '../src/index.ts';
import { icons } from './helpers.ts';

const text = guide();
const forTools = guide({ audience: 'mcp' });

test('the guide documents every field and every allowed value', () => {
  for (const version of [text, forTools]) {
    for (const field of new Set(Object.values(FIELDS).flat())) assert.ok(version.includes(`\`${field}\``), `field ${field}`);
    for (const value of [...DIRECTIONS, ...GROUP_KINDS, ...EDGE_KINDS, ...NODE_SIZES, ...VIEW_ICONS]) assert.ok(version.includes(`\`${value}\``), `value ${value}`);
  }
});

test('the example in the guide is valid and uses real icons', () => {
  assert.ok(text.includes(GUIDE_EXAMPLE));
  const { spec, diagnostics } = parse(GUIDE_EXAMPLE, { icons });
  assert.deepEqual(diagnostics, []);
  assert.ok(spec);
});

test('the JSON Schema lists the same fields', () => {
  const schema = jsonSchema() as { properties: Record<string, { items?: { properties: object } }>; additionalProperties: boolean };
  assert.deepEqual(Object.keys(schema.properties), FIELDS.top);
  assert.deepEqual(Object.keys(schema.properties.nodes!.items!.properties), FIELDS.nodes);
  assert.equal(schema.additionalProperties, false);
});
