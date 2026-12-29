#!/usr/bin/env node
import * as fs from 'node:fs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { formatDiagnostics, hasErrors, summarize } from './diagnostics.ts';
import type { Diagnostic } from './diagnostics.ts';
import { guide } from './guide.ts';
import { IconRegistry } from './icons.ts';
import { directoryPack, directoryPacks, hasColorEmoji, loadInstalledPacks, loadThemeLayer, svgToPng } from './node.ts';
import { parse } from './parse.ts';
import { applyView } from './views.ts';
import { render } from './render.ts';
import { jsonSchema } from './schema.ts';
import { BASE_CSS, buildTheme, builtinThemes } from './theme.ts';

const HELP = `specitect - write the spec, get the architecture

Usage
  specitect guide                    How to write a spec. Give this to your LLM.
  specitect schema                   JSON Schema of the spec format.
  specitect validate <file...>       Check specs and explain every problem.
  specitect render <file...>         Render specs to SVG.
  specitect icons [query]            List icon packs, or search icon names.
  specitect theme [name]             Print theme CSS to start your own from.

Use "-" as the file to read the spec from standard input.

Options
  --json                 Machine-readable output on stdout.
  --strict               Treat warnings as errors.
  --icons <dir>=<prefix> Add a folder of SVG files as an icon pack. Repeatable. Folders inside it are read too.
                         SPECITECT_ICONS=<dir>=<prefix>,... in the environment does the same.
  --no-default-icons     Do not load the installed @specitect/icons-* packages.

Render options
  -o, --output <file>    Output file ("-" for stdout). Default: next to the input, with .svg.
                         A name ending in .png gives a PNG (needs @resvg/resvg-js).
  --png                  Write PNG instead of SVG, for several inputs or the default name.
  --out-dir <dir>        Output directory, for several inputs.
  --theme <name|file>    Built-in theme (${Object.keys(builtinThemes).join(', ')}) or a CSS file. Repeatable; later ones win.
  --set <var=value>      Override one theme variable, e.g. --set sp-font-size=16px. Repeatable.
  --view <id>            Draw one of the spec's views. The output is named <input>.<view>.svg.
  --all-views            Draw every view of the spec, each to its own file.
  --compact              Lay the inside of groups out across the flow. Much narrower with nested groups.
  --max-width <px>       If the diagram is wider than this, try compact, the other direction,
                         tighter spacing, then folding wide rows into two.
  --no-fold              With --max-width: never fold rows. Flatter and faster, but may stay too wide.
  --scale <number>       Multiply the pixel size of the output.
  --fluid                No fixed pixel size; the SVG fills its container.
  --flatten              Write variable values into the CSS, for converters that lack CSS variables.

Icon search options
  --limit <number>       Maximum results. Default 20.

Exit codes: 0 ok, 1 problems found in a spec, 2 wrong usage.
`;

class UsageError extends Error {}

function readSource(file: string): string {
  try {
    return readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (error) {
    throw new UsageError(`Cannot read "${file}": ${(error as Error).message}`);
  }
}

/** Shells on Windows pass "examples/*.yaml" through unexpanded, so patterns are expanded here too. */
function expand(files: string[]): string[] {
  const glob = (fs as { globSync?: (pattern: string) => string[] }).globSync;
  return files.flatMap((file) => {
    if (!/[*?]/.test(file) || fs.existsSync(file) || !glob) return [file];
    const found = glob(file).sort();
    return found.length ? found : [file];
  });
}

function outputPath(file: string, output: string | undefined, outDir: string | undefined, extension: string, view?: string): string {
  if (output) return output;
  if (file === '-') return '-';
  const name = `${basename(file).replace(/(\.specitect)?\.(ya?ml|json)$/i, '')}${view === undefined ? '' : `.${view}`}.${extension}`;
  return join(outDir ?? dirname(file), name);
}

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      json: { type: 'boolean' },
      strict: { type: 'boolean' },
      icons: { type: 'string', multiple: true },
      'no-default-icons': { type: 'boolean' },
      output: { type: 'string', short: 'o' },
      'out-dir': { type: 'string' },
      theme: { type: 'string', multiple: true },
      set: { type: 'string', multiple: true },
      scale: { type: 'string' },
      'max-width': { type: 'string' },
      'no-fold': { type: 'boolean' },
      compact: { type: 'boolean' },
      png: { type: 'boolean' },
      view: { type: 'string' },
      'all-views': { type: 'boolean' },
      fluid: { type: 'boolean' },
      flatten: { type: 'boolean' },
      limit: { type: 'string' },
    },
  });
  const [command, ...rawArgs] = positionals;
  const args = command === 'validate' || command === 'render' ? expand(rawArgs) : rawArgs;
  const print = (text: string) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);

  if (values.version) {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
    print(pkg.version);
    return 0;
  }
  if (values.help || command === undefined || command === 'help') {
    print(HELP);
    return 0;
  }

  const loadIcons = async (): Promise<IconRegistry> => {
    const registry = new IconRegistry(values['no-default-icons'] ? [] : await loadInstalledPacks());
    try {
      for (const pack of directoryPacks(process.env.SPECITECT_ICONS ?? '')) registry.add(pack);
    } catch (error) {
      throw new UsageError(`SPECITECT_ICONS: ${(error as Error).message}`);
    }
    for (const entry of values.icons ?? []) {
      const split = entry.lastIndexOf('=');
      if (split < 1) throw new UsageError(`--icons expects <dir>=<prefix>, got "${entry}".`);
      try {
        registry.add(directoryPack(entry.slice(0, split), entry.slice(split + 1)));
      } catch (error) {
        throw new UsageError((error as Error).message);
      }
    }
    return registry;
  };

  const failed = (diagnostics: Diagnostic[]) => hasErrors(diagnostics) || (values.strict === true && diagnostics.some((d) => d.severity === 'warning'));
  const needFiles = () => {
    if (args.length === 0) throw new UsageError(`"specitect ${command}" needs at least one spec file.`);
  };

  switch (command) {
    case 'guide': {
      const icons = await loadIcons();
      const packs = icons.list().map((pack) => ({ prefix: pack.prefix, count: pack.names().length, ...(pack.title ? { title: pack.title } : {}) }));
      print(guide({ packs }));
      return 0;
    }

    case 'schema':
      print(JSON.stringify(jsonSchema(), null, 2));
      return 0;

    case 'theme': {
      const name = args[0] ?? 'default';
      const layer = builtinThemes[name];
      if (layer === undefined) throw new UsageError(`Unknown theme "${name}". Built-in themes: ${Object.keys(builtinThemes).join(', ')}.`);
      print(name === 'default' ? BASE_CSS : layer);
      return 0;
    }

    case 'icons': {
      const icons = await loadIcons();
      const query = args.join(' ');
      if (!query) {
        const packs = icons.list().map((pack) => ({
          prefix: pack.prefix,
          title: pack.title ?? pack.prefix,
          icons: pack.names().length,
          aliases: Object.keys(pack.aliases()).length,
          license: pack.license?.spdx ?? null,
        }));
        if (values.json) print(JSON.stringify({ packs }, null, 2));
        else if (packs.length === 0) print('No icon packs are loaded. Install @specitect/icons-aws or pass --icons <dir>=<prefix>.');
        else {
          for (const p of packs) print(`${p.prefix}  ${p.title}  (${p.icons} icons, ${p.aliases} aliases${p.license ? `, ${p.license}` : ''})`);
          print('\nSearch with: specitect icons <words>   e.g. specitect icons aws:queue');
        }
        return 0;
      }
      const limit = Number(values.limit ?? 20);
      if (!Number.isInteger(limit) || limit < 1) throw new UsageError('--limit expects a positive whole number.');
      const matches = icons.search(query, limit);
      if (values.json) print(JSON.stringify({ query, matches }, null, 2));
      else if (matches.length === 0) {
        const partial = icons.searchByWord(query).map((m) => m.ref);
        print(`No icons match "${query}".${partial.length ? ` Matching one of the words: ${partial.join(', ')}.` : ''} Loaded packs: ${icons.prefixes().join(', ') || 'none'}.`);
      }
      else for (const m of matches) print(m.aliasOf ? `${m.ref}  (alias of ${m.aliasOf})` : m.ref);
      return 0;
    }

    case 'validate': {
      needFiles();
      const icons = await loadIcons();
      const results = args.map((file) => {
        const { spec, diagnostics } = parse(readSource(file), { icons });
        return { file, ok: spec !== undefined && !failed(diagnostics), diagnostics };
      });
      const ok = results.every((r) => r.ok);
      if (values.json) {
        print(JSON.stringify({ ok, results }, null, 2));
      } else {
        for (const r of results) {
          if (r.diagnostics.length) print(formatDiagnostics(r.diagnostics, r.file));
          print(`${r.file}: ${r.ok ? 'valid' : 'invalid'} (${summarize(r.diagnostics)})`);
        }
      }
      return ok ? 0 : 1;
    }

    case 'render': {
      needFiles();
      if (values.output && args.length > 1) throw new UsageError('--output takes one input file. Use --out-dir for several.');
      const scale = values.scale === undefined ? 1 : Number(values.scale);
      if (!(scale > 0)) throw new UsageError('--scale expects a positive number.');
      const maxWidth = values['max-width'] === undefined ? undefined : Number(values['max-width']);
      if (maxWidth !== undefined && !(maxWidth > 0)) throw new UsageError('--max-width expects a positive number of pixels.');
      const vars: Record<string, string> = {};
      for (const entry of values.set ?? []) {
        const split = entry.indexOf('=');
        if (split < 1) throw new UsageError(`--set expects variable=value, got "${entry}".`);
        vars[entry.slice(0, split).replace(/^(--)?/, '--')] = entry.slice(split + 1);
      }
      let layers: string[];
      try {
        layers = (values.theme ?? []).map(loadThemeLayer);
      } catch (error) {
        throw new UsageError((error as Error).message);
      }
      const theme = buildTheme({ layers, vars });
      const icons = await loadIcons();

      const results = [];
      for (const file of args) {
        const { spec, diagnostics } = parse(readSource(file), { icons });
        const base = [...diagnostics, ...theme.diagnostics];
        if (!spec || failed(base)) {
          results.push({ file, ok: false, diagnostics: base });
          continue;
        }
        // One diagram for the whole spec, or one per view that was asked for.
        const known = spec.views.map((v) => v.id);
        if (values.view !== undefined && !known.includes(values.view)) {
          throw new UsageError(`"${file}" has no view "${values.view}". ${known.length ? `Its views are: ${known.join(', ')}.` : 'It defines no views.'}`);
        }
        const targets: (string | undefined)[] = values.view !== undefined ? [values.view] : values['all-views'] && known.length ? known : [undefined];
        if (values.output && targets.length > 1) throw new UsageError('--output takes one diagram. Use --out-dir with --all-views.');
        for (const view of targets) {
          const all = [...base];
          const viewed = view === undefined ? { spec, diagnostics: [] } : applyView(spec, view);
          all.push(...viewed.diagnostics);
          const shown = viewed.spec;
          if (!shown) {
            results.push({ file, ...(view === undefined ? {} : { view }), ok: false, diagnostics: all });
            continue;
          }
          const png = values.png === true || /\.png$/i.test(values.output ?? '');
          // The PNG converter knows neither CSS variables nor a size in percent.
          const options = { theme, icons, scale, ...(maxWidth ? { maxWidth } : {}), ...(values['no-fold'] ? { fold: false } : {}), ...(values.compact ? { compact: true } : {}), ...(values.fluid && !png ? { fluid: true } : {}), ...(values.flatten || png ? { inlineVars: true } : {}) };
          const rendered = await render(shown, options);
          // Some problems only show once everything is placed: a label with no free spot, a diagram that is too wide.
          all.push(...rendered.diagnostics.filter((d) => !theme.diagnostics.includes(d)));
          if (failed(all)) {
            results.push({ file, ...(view === undefined ? {} : { view }), ok: false, diagnostics: all });
            continue;
          }
          const output = outputPath(file, values.output, values['out-dir'], png ? 'png' : 'svg', view);
          let image: Uint8Array | undefined;
          if (png && hasColorEmoji(rendered.svg)) {
            all.push({
              severity: 'warning',
              code: 'png-emoji',
              message: 'The PNG leaves out the emoji in this diagram: the converter cannot draw color emoji.',
              hint: 'The SVG output keeps them. For a PNG, use a text symbol or words instead.',
            });
          }
          if (png) {
            try {
              image = await svgToPng(rendered.svg);
            } catch (error) {
              throw new UsageError((error as Error).message);
            }
          }
          if (output === '-') {
            if (image) process.stdout.write(image);
            else if (!values.json) process.stdout.write(rendered.svg);
          } else {
            mkdirSync(dirname(output), { recursive: true });
            writeFileSync(output, image ?? rendered.svg);
          }
          results.push({
            file,
            ...(view === undefined ? {} : { view }),
            ok: true,
            output: output === '-' ? null : output,
            ...(output === '-' && values.json && !image ? { svg: rendered.svg } : {}),
            width: rendered.width,
            height: rendered.height,
            direction: rendered.direction,
            compact: rendered.compact,
            spacing: rendered.spacing,
            folded: rendered.folded,
            turned: rendered.direction !== shown.direction,
            // Whether --max-width changed anything, and whether that was enough.
            rearranged: rendered.direction !== shown.direction || rendered.compact !== (values.compact === true) || rendered.spacing !== 1 || rendered.folded,
            fits: !rendered.diagnostics.some((d) => d.code === 'too-wide'),
            nodes: shown.nodes.length,
            groups: shown.groups.length,
            edges: shown.edges.length,
            diagnostics: all,
          });
        }
      }
      const ok = results.every((r) => r.ok);
      if (values.json) {
        print(JSON.stringify({ ok, results }, null, 2));
      } else {
        // Reports go to stderr so that "-o -" leaves only the SVG on stdout.
        const report = (text: string) => process.stderr.write(`${text}\n`);
        for (const r of results) {
          if (r.diagnostics.length) report(formatDiagnostics(r.diagnostics, r.file));
          if (!r.ok) report(`${r.file}${'view' in r && r.view ? ` [${r.view}]` : ''}: not rendered (${summarize(r.diagnostics)})`);
          else if ('output' in r && r.output) report(`${r.file}${'view' in r && r.view ? ` [${r.view}]` : ''} -> ${r.output} (${r.width}x${r.height}, ${r.nodes} nodes, ${r.groups} groups, ${r.edges} edges${r.rearranged ? `, ${r.fits ? 'drawn' : 'narrowest is'} ${r.direction}${r.compact ? ' compact' : ''}${r.spacing !== 1 ? ` with spacing at ${Math.round(r.spacing * 100)}%` : ''}${r.folded ? ' and wide rows folded' : ''}${r.fits ? ' to fit' : ''}` : ''})`);
        }
      }
      return ok ? 0 : 1;
    }

    default:
      throw new UsageError(`Unknown command "${command}". Run: specitect --help`);
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    const usage = error instanceof UsageError || (error as { code?: string }).code?.startsWith('ERR_PARSE_ARGS');
    process.stderr.write(`specitect: ${(error as Error).message}\n`);
    if (!usage) process.stderr.write(`${(error as Error).stack ?? ''}\n`);
    process.exitCode = 2;
  },
);
