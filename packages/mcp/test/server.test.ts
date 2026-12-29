import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { INSTRUCTIONS, createServer } from '../src/tools.ts';

const VALID = `specitect: 1
title: Test
nodes:
  - id: api
    label: API
    icon: generic:service
  - id: order-db
    label: Order DB
edges:
  - from: api
    to: order-db
    label: save order
`;

type Content = { type: string; text?: string; data?: string; mimeType?: string };
const dir = mkdtempSync(join(tmpdir(), 'specitect-mcp-'));
writeFileSync(join(dir, 'ok.specitect.yaml'), VALID);

// A client and the server joined in memory: the real protocol, without starting a process.
const server = await createServer({ cwd: dir, version: '9.9.9' });
const client = new Client({ name: 'test', version: '0' });
const [a, b] = InMemoryTransport.createLinkedPair();
await Promise.all([server.connect(a), client.connect(b)]);
after(() => client.close());

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const content = result.content as Content[];
  return { content, isError: result.isError === true, text: content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') };
};

test('the server introduces itself and says in which order to work', () => {
  assert.deepEqual(client.getServerVersion(), { name: 'specitect', version: '9.9.9' });
  assert.equal(client.getInstructions(), INSTRUCTIONS);
});

test('the five tools are listed with descriptions and input schemas', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), ['guide', 'icons', 'render', 'theme', 'validate']);
  for (const tool of tools) assert.ok(tool.description && tool.description.length > 40, tool.name);
  const render = tools.find((t) => t.name === 'render')!;
  assert.deepEqual(Object.keys(render.inputSchema.properties ?? {}).sort(), ['compact', 'file', 'fold', 'max_width', 'output', 'preview', 'save_spec', 'spec', 'theme', 'vars', 'view']);
  assert.equal(tools.find((t) => t.name === 'validate')!.annotations?.readOnlyHint, true);
});

test('guide returns the guide with the packs that are loaded', async () => {
  const { text } = await call('guide');
  assert.match(text, /^# Writing a Specitect spec/);
  assert.match(text, /- `generic`: Generic concept icons, 28 icons/);
  assert.match(text, /- `aws`: AWS Architecture Icons/);
  // An agent with only these tools has no command line to run.
  assert.doesNotMatch(text, /specitect (validate|render|icons|theme) |--[a-z]+ </);
  assert.match(text, /Call `validate`/);
});

test('validate reports every problem with location and fix, as text or from a file', async () => {
  const broken = await call('validate', { spec: VALID.replace('to: order-db', 'to: orderdb').replace('label: API', 'name: API') });
  assert.equal(broken.isError, false);
  assert.match(broken.text, /spec:5:5 error unknown-field nodes\[0\]\.name/);
  assert.match(broken.text, /hint: Did you mean "order-db"\?/);
  assert.match(broken.text, /spec: invalid \(2 errors, 0 warnings\)$/);
  assert.match((await call('validate', { file: 'ok.specitect.yaml' })).text, /^ok\.specitect\.yaml: valid \(0 errors, 0 warnings\)$/);
});

test('wrong arguments are tool errors with a message', async () => {
  for (const args of [{}, { spec: VALID, file: 'ok.specitect.yaml' }, { file: 'missing.yaml' }]) {
    const r = await call('validate', args);
    assert.equal(r.isError, true, JSON.stringify(args));
    assert.ok(r.text.length > 10);
  }
  assert.match((await call('render', { spec: VALID, output: 'out.txt' })).text, /must end in \.svg or \.png/);
  assert.equal((await call('render', { spec: VALID, theme: ['missing.css'] })).isError, true);
});

test('render returns a summary and a picture, and writes nothing without an output', async () => {
  const r = await call('render', { spec: VALID });
  assert.equal(r.isError, false);
  assert.match(r.text, /spec: rendered \d+x\d+ px \(right\), 2 nodes, 0 groups, 1 edges, 0 errors, 0 warnings\./);
  const image = r.content.find((c) => c.type === 'image')!;
  assert.equal(image.mimeType, 'image/png');
  assert.deepEqual([...Buffer.from(image.data!, 'base64').subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.ok(!existsSync(join(dir, 'spec.svg')));
});

test('render writes SVG and PNG files, takes themes and options, and can skip the picture', async () => {
  const svg = await call('render', { spec: VALID, output: 'out/a.svg', theme: ['dark', '.specitect { --sp-gap: 40px; }'], vars: { '--sp-font-size': '16px' }, preview: false });
  assert.equal(svg.content.length, 1, 'no picture when preview is false');
  assert.ok(svg.text.includes(`Wrote ${join(dir, 'out/a.svg')}.`), 'the full path, so the agent can say where the file is');
  const written = readFileSync(join(dir, 'out/a.svg'), 'utf8');
  assert.ok(written.startsWith('<svg') && written.includes('--sp-font-size: 16px') && written.includes('#0b1220') && written.includes('var(--sp-bg)'), 'the SVG file keeps its variables');
  const png = await call('render', { file: 'ok.specitect.yaml', output: 'a.png', preview: false });
  assert.ok(png.text.includes(`Wrote ${join(dir, 'a.png')}.`));
  assert.deepEqual([...readFileSync(join(dir, 'a.png')).subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
});

test('render saves the spec for an agent that cannot write files', async () => {
  const saved = await call('render', { spec: VALID, save_spec: 'kept/a.specitect.yaml', preview: false });
  assert.ok(saved.text.includes(`Saved the spec to ${join(dir, 'kept/a.specitect.yaml')}.`));
  assert.equal(readFileSync(join(dir, 'kept/a.specitect.yaml'), 'utf8'), VALID);
  assert.match((await call('validate', { file: 'kept/a.specitect.yaml' })).text, /valid \(0 errors/);
  await call('render', { spec: VALID.replace('to: order-db', 'to: nope'), save_spec: 'bad.specitect.yaml' });
  assert.ok(!existsSync(join(dir, 'bad.specitect.yaml')), 'an invalid spec is not saved');
  for (const args of [{ spec: VALID, save_spec: 'package.json' }, { file: 'ok.specitect.yaml', save_spec: 'b.specitect.yaml' }]) assert.equal((await call('render', args)).isError, true);
});

test('render uses arguments that were written into the spec text by mistake', async () => {
  const r = await call('render', { spec: `${VALID}output: "lifted.svg"\nsave_spec: lifted.specitect.yaml\n`, preview: false });
  assert.match(r.text, /Took "output" and "save_spec" out of the spec text/);
  assert.ok(existsSync(join(dir, 'lifted.svg')));
  assert.equal(readFileSync(join(dir, 'lifted.specitect.yaml'), 'utf8'), VALID, 'the saved spec is clean');
  // The checks on arguments still apply, and an argument that was given wins.
  assert.equal((await call('render', { spec: `${VALID}output: lifted.txt\n` })).isError, true);
  assert.match((await call('render', { spec: `${VALID}output: b.svg\n`, output: 'c.svg' })).text, /unknown-field/);
  assert.ok(!existsSync(join(dir, 'b.svg')) && !existsSync(join(dir, 'c.svg')));
});

test('hints name the tools, not the command line', async () => {
  const misplaced = await call('validate', { spec: `${VALID}output: a.svg\n` });
  assert.match(misplaced.text, /hint: "output" is an argument of the "render" tool\./);
  const icon = await call('validate', { spec: VALID.replace('generic:service', 'generic:zzzzzz') });
  assert.match(icon.text, /the "icons" tool, query "generic:<query>"/);
  assert.doesNotMatch(icon.text, /specitect icons/);
});

test('render refuses an invalid spec and says what to fix', async () => {
  const r = await call('render', { spec: VALID.replace('to: order-db', 'to: nope'), output: 'bad.svg' });
  assert.equal(r.isError, false);
  assert.match(r.text, /unknown-reference/);
  assert.match(r.text, /not rendered \(1 error, 0 warnings\)\. Fix the errors and call render again\./);
  assert.ok(!existsSync(join(dir, 'bad.svg')));
});

test('render reports layout warnings and the arrangement it chose', async () => {
  const wide = `specitect: 1\ntitle: Wide\ngroups:\n  - id: g\n    label: G\nnodes:\n${[1, 2, 3, 4, 5, 6].map((i) => `  - id: n${i}\n    label: Step ${i}\n    group: g`).join('\n')}\nedges:\n${[1, 2, 3, 4, 5].map((i) => `  - from: n${i}\n    to: n${i + 1}`).join('\n')}\n`;
  const r = await call('render', { spec: wide, max_width: 400, preview: false });
  assert.match(r.text, /\((right, compact|down)\)/);
  const tooWide = await call('render', { spec: wide, max_width: 50, preview: false });
  assert.match(tooWide.text, /warning too-wide/);
});

test('render draws one view of a spec', async () => {
  const withViews = `${VALID}views:\n  - id: bare\n    title: Bare\n    hide: [order-db]\n`;
  const r = await call('render', { spec: withViews, view: 'bare', preview: false });
  assert.match(r.text, /spec \[bare\]: rendered \d+x\d+ px \(right\), 1 nodes, 0 groups, 0 edges/);
  const missing = await call('render', { spec: withViews, view: 'nope', preview: false });
  assert.equal(missing.isError, true);
  assert.match(missing.text, /Its views are: bare\./);
});

test('icons lists packs, finds names and says what to do when nothing matches', async () => {
  assert.match((await call('icons')).text, /generic {2}Generic concept icons {2}\(28 icons, MIT\)/);
  assert.equal((await call('icons', { query: 'generic:data' })).text, 'generic:database');
  assert.match((await call('icons', { query: 'sqs' })).text, /^aws:sqs {2}\(alias of aws:simple-queue-service\)/);
  assert.equal((await call('icons', { query: 'queue', limit: 2 })).text.split('\n').length, 2);
  assert.match((await call('icons', { query: 'aws:ecs fargate' })).text, /Matching one of the words: .*aws:fargate/);
  assert.match((await call('icons', { query: 'zzzz' })).text, /leave "icon" out/);
});

test('icon folders named in the server options are available as packs', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'specitect-mcp-icons-'));
  writeFileSync(join(folder, 'Our Logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
  const other = await createServer({ cwd: dir, icons: `${folder}=acme` });
  const second = new Client({ name: 'test', version: '0' });
  const [x, y] = InMemoryTransport.createLinkedPair();
  await Promise.all([other.connect(x), second.connect(y)]);
  const result = await second.callTool({ name: 'icons', arguments: { query: 'acme:' } });
  assert.equal((result.content as Content[])[0]!.text, 'acme:our-logo');
  await second.close();
});

test('theme returns CSS to start from', async () => {
  assert.match((await call('theme')).text, /--sp-font-size: 14px/);
  assert.match((await call('theme', { name: 'dark' })).text, /--sp-bg: #0b1220/);
});

test('the server starts as a process and speaks the protocol over stdio', async () => {
  const entry = fileURLToPath(new URL('../src/server.ts', import.meta.url));
  // Started in another folder, as a client may do: the project folder comes from the environment.
  const transport = new StdioClientTransport({ command: process.execPath, args: [entry], cwd: tmpdir(), env: { ...process.env, SPECITECT_ROOT: dir } as Record<string, string>, stderr: 'pipe' });
  const remote = new Client({ name: 'stdio-test', version: '0' });
  await remote.connect(transport);
  try {
    assert.equal(remote.getServerVersion()?.name, 'specitect');
    assert.equal((await remote.listTools()).tools.length, 5);
    const result = await remote.callTool({ name: 'validate', arguments: { file: 'ok.specitect.yaml' } });
    assert.match((result.content as Content[])[0]!.text!, /valid \(0 errors, 0 warnings\)/);
  } finally {
    await remote.close();
  }
});
