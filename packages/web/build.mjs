// Builds the editor into dist/: one HTML file, one stylesheet and one script that holds the
// core, the icon packs and the examples. Nothing is fetched at run time, so dist/index.html
// works when opened straight from the file system.
import { build } from 'esbuild';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = new URL('.', import.meta.url);
const dist = new URL('dist/', here);

const packs = await Promise.all(['@specitect/icons-aws', '@specitect/icons-k8s', '@specitect/icons-generic'].map(async (name) => (await import(name)).default));
const examplesDir = new URL('../../examples/', here);
const examples = readdirSync(examplesDir)
  .filter((file) => file.endsWith('.specitect.yaml'))
  .sort()
  .map((file) => ({ name: file.replace('.specitect.yaml', ''), source: readFileSync(new URL(file, examplesDir), 'utf8') }));

/** `virtual:packs` and `virtual:examples`: data gathered here, at build time, and written into the script. */
const virtual = {
  name: 'virtual',
  setup(b) {
    b.onResolve({ filter: /^virtual:/ }, (args) => ({ path: args.path, namespace: 'virtual' }));
    b.onLoad({ filter: /.*/, namespace: 'virtual' }, (args) => ({ contents: `export default ${JSON.stringify(args.path === 'virtual:packs' ? packs : examples)};`, loader: 'js' }));
  },
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
await build({
  entryPoints: [fileURLToPath(new URL('src/app.ts', here))],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  outfile: fileURLToPath(new URL('app.js', dist)),
  plugins: [virtual],
  logLevel: 'warning',
});
for (const file of ['index.html', 'style.css']) cpSync(new URL(file, here), new URL(file, dist));
console.log(`Built ${fileURLToPath(dist)}index.html (${packs.length} icon packs, ${examples.length} examples)`);
