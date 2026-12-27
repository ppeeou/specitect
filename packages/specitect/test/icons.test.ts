import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { IconRegistry, createPack } from '../src/index.ts';
import { mkdirSync } from 'node:fs';
import { directoryPack, directoryPacks, hasColorEmoji, iconNameFromFile, withoutColorEmoji } from '../src/node.ts';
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

test('color emoji are taken out for PNG output, text symbols are kept', () => {
  assert.equal(withoutColorEmoji('<text x="1">Deploy \u{1F680} now</text>'), '<text x="1">Deploy now</text>');
  assert.equal(withoutColorEmoji('<tspan>\u2705 \uBC30\uD3EC \uC644\uB8CC</tspan>'), '<tspan>\uBC30\uD3EC \uC644\uB8CC</tspan>');
  assert.equal(withoutColorEmoji('<text>dev \u{1F469}\u200D\u{1F4BB} \u{1F1F0}\u{1F1F7}</text>'), '<text>dev</text>');
  const kept = '<text>\u2714 \u2605 \u2192 \u00A9 \u2122 \u00D73 caf\u00E9</text>';
  assert.equal(withoutColorEmoji(kept), kept);
  assert.equal(hasColorEmoji(kept), false);
  assert.equal(hasColorEmoji('go \u{1F680}'), true);
  assert.equal(hasColorEmoji('go \u{1F680}'), true, 'the check keeps no state between calls');
});

test('an unpacked vendor icon set works as a folder: nested folders, numbered file names', () => {
  const dir = mkdtempSync(join(tmpdir(), 'specitect-vendor-'));
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 18 18"><rect width="18" height="18"/></svg>';
  mkdirSync(join(dir, 'Icons', 'compute'), { recursive: true });
  mkdirSync(join(dir, 'Icons', 'databases'), { recursive: true });
  writeFileSync(join(dir, 'Icons', 'compute', '10021-icon-service-Virtual-Machine.svg'), svg);
  writeFileSync(join(dir, 'Icons', 'databases', '10130-icon-service-SQL-Database.svg'), svg);
  writeFileSync(join(dir, 'Icons', 'databases', '99999-icon-service-Virtual-Machine.svg'), svg.replace('18 18', '20 20'));
  const registry = new IconRegistry(directoryPacks(`${dir}=azure`));
  assert.deepEqual(registry.search('azure:', 10).map((m) => m.ref), ['azure:sql-database', 'azure:virtual-machine']);
  assert.equal(registry.resolve('azure:virtual-machine')?.width, 18, 'the first file in path order is kept');
  assert.equal(iconNameFromFile('Compute Engine_512.svg'), 'compute-engine-512');
  assert.throws(() => directoryPacks('no-prefix'), /<dir>=<prefix>/);
  assert.deepEqual(directoryPacks(''), []);
});

test('a folder of SVG files becomes a pack', () => {
  const dir = mkdtempSync(join(tmpdir(), 'specitect-icons-'));
  writeFileSync(join(dir, 'Our Logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 10"><rect width="30" height="10"/></svg>');
  writeFileSync(join(dir, 'notes.txt'), 'ignored');
  const registry = new IconRegistry([directoryPack(dir, 'acme')]);
  assert.deepEqual(registry.search('acme:').map((m) => m.ref), ['acme:our-logo']);
  assert.deepEqual([registry.resolve('acme:our-logo')?.width, registry.resolve('acme:our-logo')?.height], [30, 10]);
});
