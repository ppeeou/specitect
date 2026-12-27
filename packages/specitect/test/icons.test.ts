import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { IconRegistry, createPack } from '../src/index.ts';
import { directoryPack } from '../src/node.ts';
import { icons } from './helpers.ts';

test('installed packs are loaded', () => {
  assert.deepEqual(icons.prefixes(), ['aws', 'k8s', 'generic']);
  assert.ok(icons.resolve('aws:lambda'));
  assert.ok(icons.resolve('k8s:pod'));
  assert.equal(icons.resolve('aws:nope'), undefined);
});

test('aliases resolve to the same icon as the full name', () => {
  assert.equal(icons.resolve('aws:ecs'), icons.resolve('aws:elastic-container-service'));
  assert.equal(icons.resolve('k8s:ingress'), icons.resolve('k8s:ing'));
});

test('search finds by words, exact matches first, aliases marked', () => {
  assert.equal(icons.search('lambda')[0]?.ref, 'aws:lambda');
  assert.deepEqual(icons.search('aws:sqs')[0], { ref: 'aws:sqs', aliasOf: 'aws:simple-queue-service' });
  assert.ok(icons.search('load balancer').some((m) => m.ref === 'aws:elastic-load-balancing-application-load-balancer'));
  assert.ok(icons.search('k8s:po').every((m) => m.ref.startsWith('k8s:')));
  assert.equal(icons.search('lambda', 2).length, 2);
});

test('the name of a pack lists that pack before icons elsewhere with the word in their name', () => {
  const found = icons.search('generic', 40).map((m) => m.ref);
  const firstOther = found.findIndex((ref) => !ref.startsWith('generic:'));
  assert.ok(found.slice(0, 28).every((ref) => ref.startsWith('generic:')), found.slice(0, 5).join(' '));
  assert.ok(firstOther === -1 || firstOther >= 28);
  assert.ok(icons.search('generic:', 40).some((m) => m.ref === 'generic:database'));
});

test('an Iconify pack uses per-icon and default sizes', () => {
  const pack = createPack({
    prefix: 'x',
    format: 'iconify',
    data: { width: 24, height: 24, icons: { a: { body: '<path d="M0 0"/>' }, b: { body: '<g/>', width: 10, height: 20 } }, aliases: { c: { parent: 'b' } } },
  });
  assert.equal(pack.get('a')?.width, 24);
  assert.deepEqual([pack.get('c')?.width, pack.get('c')?.height], [10, 20]);
  assert.match(pack.get('a')!.svg, /^<svg [^>]*viewBox="0 0 24 24"[^>]*><path d="M0 0"\/><\/svg>$/);
});

test('a folder of SVG files becomes a pack', () => {
  const dir = mkdtempSync(join(tmpdir(), 'specitect-icons-'));
  writeFileSync(join(dir, 'Our Logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 10"><rect width="30" height="10"/></svg>');
  writeFileSync(join(dir, 'notes.txt'), 'ignored');
  const registry = new IconRegistry([directoryPack(dir, 'acme')]);
  assert.deepEqual(registry.search('acme:').map((m) => m.ref), ['acme:our-logo']);
  assert.deepEqual([registry.resolve('acme:our-logo')?.width, registry.resolve('acme:our-logo')?.height], [30, 10]);
});
