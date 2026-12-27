import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { VALID, examplesDir } from './helpers.ts';

const cli = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const run = (args: string[], input?: string) => {
  const r = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', input });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const example = (name: string) => fileURLToPath(new URL(name, examplesDir));
const tmp = () => mkdtempSync(join(tmpdir(), 'specitect-cli-'));

test('validate: valid file exits 0', () => {
  const r = run(['validate', example('web-3tier.specitect.yaml')]);
  assert.equal(r.code, 0);
  assert.match(r.out, /valid \(0 errors, 0 warnings\)/);
});

test('validate --json: invalid spec from stdin exits 1 with structured diagnostics', () => {
  const r = run(['validate', '-', '--json'], VALID.replace('to: order-db', 'to: orderdb'));
  assert.equal(r.code, 1);
  const report = JSON.parse(r.out);
  assert.equal(report.ok, false);
  assert.deepEqual(Object.keys(report.results[0].diagnostics[0]).sort(), ['code', 'column', 'hint', 'line', 'message', 'path', 'severity']);
});

test('validate: readable report with file, line and hint', () => {
  const file = join(tmp(), 'bad.specitect.yaml');
  writeFileSync(file, VALID.replace('label: API', 'name: API'));
  const r = run(['validate', file]);
  assert.equal(r.code, 1);
  assert.match(r.out, /bad\.specitect\.yaml:8:5 error unknown-field nodes\[0\]\.name/);
  assert.match(r.out, /hint: Use "label" instead\./);
});

test('--strict turns warnings into failures', () => {
  const source = VALID.replace('    group: vpc\n', '');
  assert.equal(run(['validate', '-'], source).code, 0);
  assert.equal(run(['validate', '-', '--strict'], source).code, 1);
});

test('render writes an SVG and reports it as JSON', () => {
  const dir = tmp();
  const r = run(['render', example('k8s-web.specitect.yaml'), '--out-dir', dir, '--theme', 'dark', '--set', 'sp-font-size=16px', '--json']);
  assert.equal(r.code, 0, r.err);
  const result = JSON.parse(r.out).results[0];
  assert.equal(result.output, join(dir, 'k8s-web.svg'));
  assert.equal(result.nodes, 5);
  const svg = readFileSync(result.output, 'utf8');
  assert.ok(svg.startsWith('<svg') && svg.includes('--sp-font-size: 16px'));
});

test('render writes a PNG of the right size', () => {
  const file = join(tmp(), 'out.png');
  const r = run(['render', example('k8s-web.specitect.yaml'), '-o', file, '--scale', '2', '--json']);
  assert.equal(r.code, 0, r.err);
  const result = JSON.parse(r.out).results[0];
  const png = readFileSync(file);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [result.width * 2, result.height * 2]);
});

test('a PNG says when it had to leave out emoji; the SVG keeps them', () => {
  const dir = tmp();
  const source = VALID.replace('label: API', 'label: "Deploy \u{1F680} now"');
  const png = run(['render', '-', '-o', join(dir, 'e.png'), '--json'], source);
  assert.equal(png.code, 0, png.err);
  assert.deepEqual(JSON.parse(png.out).results[0].diagnostics.map((d: { code: string }) => d.code), ['png-emoji']);
  const svg = run(['render', '-', '-o', join(dir, 'e.svg'), '--json'], source);
  assert.deepEqual(JSON.parse(svg.out).results[0].diagnostics, []);
  assert.ok(readFileSync(join(dir, 'e.svg'), 'utf8').includes('Deploy \u{1F680} now'));
});

test('--png names the output after the input', () => {
  const dir = tmp();
  const r = run(['render', example('k8s-web.specitect.yaml'), '--out-dir', dir, '--png']);
  assert.equal(r.code, 0, r.err);
  assert.ok(existsSync(join(dir, 'k8s-web.png')));
});

test('--view and --all-views name each diagram after its view', () => {
  const dir = tmp();
  const one = run(['render', example('order-views.specitect.yaml'), '--view', 'logical', '--out-dir', dir, '--json']);
  assert.equal(one.code, 0, one.err);
  const result = JSON.parse(one.out).results[0];
  assert.deepEqual([result.view, result.output, result.groups], ['logical', join(dir, 'order-views.logical.svg'), 1]);
  const all = run(['render', example('order-views.specitect.yaml'), '--all-views', '--out-dir', dir]);
  assert.equal(all.code, 0, all.err);
  assert.ok(existsSync(join(dir, 'order-views.deployment.svg')));
  assert.match(all.err, /order-views\.specitect\.yaml \[deployment\] -> /);
  const missing = run(['render', example('order-views.specitect.yaml'), '--view', 'nope']);
  assert.equal(missing.code, 2);
  assert.match(missing.err, /has no view "nope"\. Its views are: logical, deployment\./);
});

test('a file pattern is expanded by the tool, for shells that do not', () => {
  const r = run(['validate', example('*.specitect.yaml'), '--json']);
  assert.equal(r.code, 0, r.err);
  assert.ok(JSON.parse(r.out).results.length >= 11);
});

test('render -o - prints only the SVG on stdout', () => {
  const r = run(['render', '-', '-o', '-'], VALID);
  assert.equal(r.code, 0, r.err);
  assert.ok(r.out.startsWith('<svg') && r.out.trimEnd().endsWith('</svg>'));
});

test('render refuses an invalid spec and writes nothing', () => {
  const dir = tmp();
  const file = join(dir, 'bad.specitect.yaml');
  writeFileSync(file, VALID.replace('to: order-db', 'to: nope'));
  const r = run(['render', file]);
  assert.equal(r.code, 1);
  assert.match(r.err, /unknown-reference/);
  assert.ok(!existsSync(join(dir, 'bad.svg')));
});

test('guide, schema, theme and icons print usable output', () => {
  assert.match(run(['guide']).out, /- `aws`: AWS Architecture Icons, \d+ icons/);
  assert.equal(JSON.parse(run(['schema']).out).title, 'Specitect spec');
  assert.match(run(['theme']).out, /--sp-font-size: 14px/);
  assert.match(run(['theme', 'dark']).out, /--sp-bg: #0b1220/);
  assert.equal(run(['icons', 'lambda']).out.split('\n')[0], 'aws:lambda');
  assert.equal(JSON.parse(run(['icons', 'k8s:pod', '--json']).out).matches[0].ref, 'k8s:pod');
});

test('wrong usage exits 2 with a message', () => {
  const cases = [['nope'], ['render'], ['render', 'missing.yaml'], ['render', '-', '--theme', 'missing.css'], ['render', '-', '--scale', '0'], ['icons', 'x', '--icons', '/dev/null=x']];
  for (const args of cases) {
    const r = run(args, VALID);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.err, /^specitect: /);
    assert.ok(!/\n\s+at /.test(r.err), `${args.join(' ')} prints a stack trace`);
  }
});
