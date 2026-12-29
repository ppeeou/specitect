// Checks what npm users would get: packs every public package, installs the tarballs in an empty
// project outside the repository, and uses them there. Nothing is published.
//   pnpm check:packages            (after pnpm build)
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const work = mkdtempSync(join(tmpdir(), 'specitect-packages-'));
const app = join(work, 'app');
mkdirSync(app);
// npm and pnpm are .cmd files on Windows, which only start through a shell.
const tool = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: 'utf8', shell: process.platform === 'win32', stdio: ['ignore', 'pipe', 'inherit'] });
const node = (args, input) => {
  const run = spawnSync(process.execPath, args, { cwd: app, encoding: 'utf8', input });
  assert.equal(run.status, 0, `node ${args.join(' ')}\n${run.stdout}${run.stderr}`);
  return run.stdout;
};

try {
  const names = readdirSync(join(root, 'packages'));
  const packages = names.map((name) => ({ dir: join(root, 'packages', name), manifest: JSON.parse(readFileSync(join(root, 'packages', name, 'package.json'), 'utf8')) })).filter((p) => !p.manifest.private);
  const versions = new Set(packages.map((p) => p.manifest.version));
  assert.equal(versions.size, 1, `All packages share one version, found ${[...versions].join(', ')}`);
  const [version] = versions;

  for (const { dir } of packages) tool('pnpm', ['pack', '--pack-destination', work], dir);
  const tarballs = readdirSync(work).filter((file) => file.endsWith('.tgz'));
  assert.equal(tarballs.length, packages.length);
  writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'app', private: true, type: 'module' }));
  tool('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', ...tarballs.map((file) => `../${file}`), '@resvg/resvg-js@2'], app);

  for (const { manifest } of packages) {
    const installed = join(app, 'node_modules', manifest.name);
    const files = readdirSync(installed);
    for (const file of ['README.md', 'LICENSE']) assert.ok(files.includes(file), `${manifest.name} has no ${file}`);
    for (const file of ['src', 'test', 'pack.test.js']) assert.ok(!files.includes(file), `${manifest.name} ships ${file}`);
    const shipped = readFileSync(join(installed, 'package.json'), 'utf8');
    assert.ok(!shipped.includes('workspace:'), `${manifest.name} refers to the workspace`);
    assert.ok(JSON.parse(shipped).repository?.url, `${manifest.name} has no repository`);
    // Relative links lead nowhere on the npm page.
    assert.doesNotMatch(readFileSync(join(installed, 'README.md'), 'utf8'), /\]\(\.\.?\//, `${manifest.name}: relative link in README.md`);
  }

  // The command line.
  const cli = join('node_modules', 'specitect', 'dist', 'cli.js');
  writeFileSync(join(app, 'a.specitect.yaml'), 'specitect: 1\ntitle: A\nnodes:\n  - id: api\n    label: API\n    icon: aws:ecs\n  - id: pod\n    label: Pod\n    icon: k8s:pod\n  - id: db\n    label: DB\n    role: database\nedges:\n  - from: api\n    to: db\n    label: save\n');
  assert.equal(node([cli, '--version']).trim(), version);
  node([cli, 'validate', '--strict', 'a.specitect.yaml']);
  node([cli, 'render', '--strict', 'a.specitect.yaml']);
  assert.match(readFileSync(join(app, 'a.svg'), 'utf8'), /^<svg/);
  node([cli, 'render', 'a.specitect.yaml', '-o', 'a.png']);
  assert.equal(readFileSync(join(app, 'a.png')).subarray(1, 4).toString(), 'PNG');
  for (const pack of ['aws', 'k8s', 'generic']) assert.match(node([cli, 'guide']), new RegExp(`- \`${pack}\``));

  // The library, with its types.
  writeFileSync(
    join(app, 'use.ts'),
    `import { parse, render } from 'specitect';\nimport { loadInstalledPacks } from 'specitect/node';\nimport { readFileSync } from 'node:fs';\nconst icons = await loadInstalledPacks();\nconst { spec } = parse(readFileSync('a.specitect.yaml', 'utf8'), { icons });\nif (!spec) throw new Error('invalid');\nconst { svg, width }: { svg: string; width: number } = await render(spec, { icons, theme: ['dark'] });\nconsole.log(svg.length > 1000 && width > 100);\n`,
  );
  const typescript = join(root, 'packages', 'specitect', 'node_modules');
  node([join(typescript, 'typescript', 'bin', 'tsc'), '--strict', '--module', 'nodenext', '--target', 'es2023', '--types', 'node', '--typeRoots', join(typescript, '@types'), 'use.ts']);
  assert.equal(node(['use.js']).trim(), 'true');

  // The MCP server.
  const messages = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'check', version: '0' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'render', arguments: { file: 'a.specitect.yaml' } } },
  ];
  const answers = await talk(join('node_modules', '@specitect', 'mcp', 'dist', 'server.js'), messages, 2);
  assert.equal(answers.find((a) => a.id === 1).result.serverInfo.version, version);
  assert.ok(answers.find((a) => a.id === 2).result.content.some((c) => c.type === 'image'), 'render returns a picture');

  console.log(`${packages.length} packages at ${version} install and work outside the repository (Node ${process.version}).`);
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5 });
}

/** Send messages to a stdio server and collect answers until there are `count`. */
async function talk(entry, messages, count) {
  const { spawn } = await import('node:child_process');
  const child = spawn(process.execPath, [entry], { cwd: app, stdio: ['pipe', 'pipe', 'inherit'] });
  const timer = setTimeout(() => child.kill(), 30_000);
  child.stdin.write(messages.map((m) => `${JSON.stringify(m)}\n`).join(''));
  const answers = [];
  let rest = '';
  for await (const chunk of child.stdout.setEncoding('utf8')) {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop();
    answers.push(...lines.filter(Boolean).map((line) => JSON.parse(line)));
    if (answers.length >= count) break;
  }
  clearTimeout(timer);
  const closed = new Promise((done) => child.once('exit', done));
  child.kill();
  await closed;
  return answers;
}
