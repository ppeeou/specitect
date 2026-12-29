import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { BASE_CSS, IconRegistry, buildTheme, builtinThemes, formatDiagnostics, guide, parse, render, summarize } from 'specitect';
import type { Diagnostic, RenderOptions } from 'specitect';
import { DEFAULT_PACK_PACKAGES, directoryPacks, hasColorEmoji, loadInstalledPacks, loadThemeLayer, svgToPng } from 'specitect/node';
import { z } from 'zod';

const HERE = fileURLToPath(new URL('.', import.meta.url));

/** Told to the client when it connects, so that an agent knows the order of work without being asked. */
export const INSTRUCTIONS = `Specitect draws system architecture diagrams from a spec with a fixed grammar.
Call "guide" before writing a spec: it is the whole format and how to model with it.
Then call "validate" and fix everything it reports, then "render".
"render" returns a picture of the result. Look at it, and fix the spec if it does not read well.`;

/** The longest side of the picture that `render` returns, in px. Larger diagrams are scaled down. */
const PREVIEW_MAX = 1600;

/** Icon packs of the project the server runs in, then the ones that come with this package. */
export async function loadPacks(cwd: string = process.cwd(), folders: string = process.env.SPECITECT_ICONS ?? ''): Promise<IconRegistry> {
  const project = await loadInstalledPacks(DEFAULT_PACK_PACKAGES, cwd);
  const have = new Set(project.map((pack) => pack.prefix));
  const bundled = (await loadInstalledPacks(DEFAULT_PACK_PACKAGES, HERE)).filter((pack) => !have.has(pack.prefix));
  // Folders of icons that cannot come as a package: a company's own, or a vendor set under terms that forbid redistribution.
  return new IconRegistry([...project, ...bundled, ...directoryPacks(folders, cwd)]);
}

const text = (value: string): CallToolResult => ({ content: [{ type: 'text', text: value }] });
const failure = (message: string): CallToolResult => ({ content: [{ type: 'text', text: message }], isError: true });

const specInput = {
  spec: z.string().optional().describe('The spec as YAML or JSON text. Give this or "file", not both.'),
  file: z.string().optional().describe('Path of a spec file, relative to the folder the server runs in. Give this or "spec".'),
};

/** The spec text from `spec` or `file`, or a message saying what is wrong with the arguments. */
function readSpec(args: { spec?: string | undefined; file?: string | undefined }, cwd: string): { source: string; name: string } | { error: string } {
  if ((args.spec === undefined) === (args.file === undefined)) return { error: 'Give exactly one of "spec" (the text) or "file" (a path).' };
  if (args.spec !== undefined) return { source: args.spec, name: 'spec' };
  try {
    return { source: readFileSync(resolve(cwd, args.file!), 'utf8'), name: args.file! };
  } catch (error) {
    return { error: `Cannot read "${args.file}": ${(error as Error).message}` };
  }
}

/** Arguments of `render` that are easily written into the spec by mistake. None is a field of the format. */
const RENDER_ARGUMENTS = ['output', 'save_spec', 'view', 'vars', 'compact', 'max_width', 'fold', 'preview'];

/** The core words its hints for the command line. Here they name the tools instead. */
function forTools(diagnostic: Diagnostic): Diagnostic {
  if (diagnostic.code === 'unknown-field' && diagnostic.path && RENDER_ARGUMENTS.includes(diagnostic.path)) {
    return { ...diagnostic, hint: `"${diagnostic.path}" is an argument of the "render" tool. Take it out of the spec text and pass it next to "spec".` };
  }
  if (!diagnostic.hint) return diagnostic;
  const hint = diagnostic.hint
    .replace(/specitect icons ([\w:<>-]+)/, 'the "icons" tool, query "$1"')
    .replace('--compact', '"compact"')
    .replace('--max-width', '"max_width"')
    .replace('--no-fold', '"fold": false')
    .replace(/ or pass --icons <dir>=<prefix>/, ' or set SPECITECT_ICONS for the server');
  return { ...diagnostic, hint };
}

/**
 * After a long YAML text, models tend to go on in YAML and write the next arguments as top-level
 * lines of the spec. A hint did not stop them from repeating it, and what they mean is clear, so
 * `render` takes these lines out and uses them. The format stays strict: `validate` reports them.
 */
function liftArguments(source: string, given: Record<string, unknown>): { source: string; lifted: Partial<Record<'output' | 'save_spec' | 'view', string>> } {
  const lifted: Partial<Record<'output' | 'save_spec' | 'view', string>> = {};
  const rest = source.replace(/^(output|save_spec|view):[ \t]+(["']?)([^"'\s#][^"'\r\n#]*?)\2[ \t]*(?:\r?\n|$)/gm, (line, name: 'output' | 'save_spec' | 'view', _quote, value: string) => {
    if (given[name] !== undefined || lifted[name] !== undefined) return line;
    lifted[name] = value;
    return '';
  });
  return { source: rest, lifted };
}

const report = (diagnostics: Diagnostic[], name: string) => (diagnostics.length ? `${formatDiagnostics(diagnostics.map(forTools), name)}\n` : '');

export interface ServerOptions {
  /** The folder that file paths are relative to. Default: where the server runs. */
  cwd?: string;
  version?: string;
  /** Icon folders as `<dir>=<prefix>,...`. Default: the `SPECITECT_ICONS` environment variable. */
  icons?: string;
}

/** An MCP server with the Specitect tools. Connect it to a transport to serve. */
export async function createServer(options: ServerOptions = {}): Promise<McpServer> {
  const cwd = options.cwd ?? process.cwd();
  const icons = await loadPacks(cwd, options.icons);
  const server = new McpServer({ name: 'specitect', version: options.version ?? '0.0.0' }, { instructions: INSTRUCTIONS });
  const readOnly = { readOnlyHint: true, openWorldHint: false };

  server.registerTool(
    'guide',
    {
      title: 'How to write a spec',
      description: 'Returns the complete guide to the Specitect spec format: fields, rules, how to model, an example. Read it before writing a spec.',
      annotations: readOnly,
    },
    async () => {
      const packs = icons.list().map((pack) => ({ prefix: pack.prefix, count: pack.names().length, ...(pack.title ? { title: pack.title } : {}) }));
      return text(guide({ packs, audience: 'mcp' }));
    },
  );

  server.registerTool(
    'validate',
    {
      title: 'Check a spec',
      description: 'Checks a spec and reports every problem at once, each with its location, the cause and how to fix it. Call it again after fixing until it reports "valid".',
      inputSchema: specInput,
      annotations: readOnly,
    },
    async (args) => {
      const input = readSpec(args, cwd);
      if ('error' in input) return failure(input.error);
      const { spec, diagnostics } = parse(input.source, { icons });
      return text(`${report(diagnostics, input.name)}${input.name}: ${spec ? 'valid' : 'invalid'} (${summarize(diagnostics)})`);
    },
  );

  server.registerTool(
    'render',
    {
      title: 'Draw the diagram',
      description:
        'Draws a valid spec. Writes an SVG or PNG file when "output" is given and the spec itself when "save_spec" is given, and returns a picture of the result so you can look at it. Also reports problems that only show once the diagram is laid out, such as a label with no free spot.',
      inputSchema: {
        ...specInput,
        output: z.string().optional().describe('File to write, ending in .svg or .png, relative to the folder the server runs in. Without it no picture file is written.'),
        save_spec: z.string().optional().describe('File to write the spec text to, ending in .specitect.yaml, relative to the folder the server runs in. Use it with "spec" when you cannot write files yourself: the spec is the source of the diagram, and later calls can take it as "file". Written only when the spec is valid. Replaces an existing file.'),
        theme: z.array(z.string()).optional().describe(`Themes layered in order: a built-in name (${Object.keys(builtinThemes).join(', ')}), the path of a CSS file, or CSS text.`),
        vars: z.record(z.string(), z.string()).optional().describe('Theme variables to override, for example {"--sp-font-size": "16px"}.'),
        view: z.string().optional().describe('Id of one of the spec\'s views to draw instead of the whole spec.'),
        compact: z.boolean().optional().describe('Lay the inside of groups out across the flow: narrower and taller.'),
        max_width: z.number().positive().optional().describe('Widest acceptable diagram in px. If it is wider, compact, the other direction, tighter spacing and then folding wide rows into two are tried. If nothing fits, the report says what makes it wide.'),
        fold: z.boolean().optional().describe('With "max_width": whether wide rows may be folded into two. Default true. Set false for a flatter diagram that may stay too wide.'),
        preview: z.boolean().optional().describe('Return a picture of the result. Default true. Set false to save tokens when you do not need to look.'),
      },
      annotations: { readOnlyHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (given) => {
      const input = readSpec(given, cwd);
      if ('error' in input) return failure(input.error);
      const { source, lifted } = given.spec === undefined ? { source: input.source, lifted: {} } : liftArguments(input.source, given);
      input.source = source;
      const args = { ...given, ...lifted };
      const format = args.output === undefined ? undefined : extname(args.output).toLowerCase();
      if (format !== undefined && format !== '.svg' && format !== '.png') return failure('"output" must end in .svg or .png.');

      if (args.save_spec !== undefined) {
        if (args.spec === undefined) return failure('"save_spec" saves the text given as "spec". With "file" the spec is already saved.');
        if (!/\.specitect\.ya?ml$/i.test(args.save_spec)) return failure('"save_spec" must end in .specitect.yaml.');
      }

      let layers: string[];
      try {
        // CSS text is used as it is; a built-in name or a file path is loaded.
        layers = (args.theme ?? []).map((entry) => (entry.includes('{') ? entry : loadThemeLayer(entry in builtinThemes ? entry : resolve(cwd, entry))));
      } catch (error) {
        return failure((error as Error).message);
      }
      const theme = buildTheme({ layers, ...(args.vars ? { vars: args.vars } : {}) });

      const { spec, diagnostics } = parse(input.source, { icons });
      if (!spec) return text(`${report(diagnostics, input.name)}${input.name}: not rendered (${summarize(diagnostics)}). Fix the errors and call render again.`);

      if (args.view !== undefined && !spec.views.some((v) => v.id === args.view)) {
        const known = spec.views.map((v) => v.id);
        return failure(`The spec has no view "${args.view}". ${known.length ? `Its views are: ${known.join(', ')}.` : 'It defines no views.'}`);
      }
      const base: RenderOptions = { theme, icons, ...(args.view ? { view: args.view } : {}), ...(args.compact ? { compact: true } : {}), ...(args.max_width ? { maxWidth: args.max_width } : {}), ...(args.fold === false ? { fold: false } : {}) };
      const drawn = await render(spec, base);
      const all = [...diagnostics, ...drawn.diagnostics];
      const lines = [report(all, input.name).trimEnd()].filter(Boolean);
      const names = Object.keys(lifted).map((name) => `"${name}"`);
      if (names.length) lines.push(`Took ${names.join(' and ')} out of the spec text and used ${names.length > 1 ? 'them as arguments' : 'it as an argument'} of "render". Next time pass ${names.length > 1 ? 'them' : 'it'} next to "spec".`);

      // A PNG needs variable values written out, and the preview is scaled to a size worth looking at.
      const png = async (scale: number) => svgToPng((await render(spec, { ...base, inlineVars: true, scale })).svg, HERE);

      if (args.save_spec !== undefined) {
        const target = resolve(cwd, args.save_spec);
        try {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, input.source);
          lines.push(`Saved the spec to ${target}.`);
        } catch (error) {
          return failure(`Could not write "${args.save_spec}": ${(error as Error).message}`);
        }
      }

      if (args.output !== undefined) {
        const target = resolve(cwd, args.output);
        try {
          const data = format === '.png' ? await png(1) : drawn.svg;
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, data);
          lines.push(`Wrote ${target}.`);
        } catch (error) {
          return failure(`Could not write "${args.output}": ${(error as Error).message}`);
        }
      }

      const arrangement = `${drawn.direction}${drawn.compact ? ', compact' : ''}${drawn.spacing !== 1 ? `, spacing at ${Math.round(drawn.spacing * 100)}%` : ''}${drawn.folded ? ', wide rows folded' : ''}`;
      lines.push(
        `${input.name}${args.view ? ` [${args.view}]` : ''}: rendered ${drawn.width}x${drawn.height} px (${arrangement}), ${drawn.layout.nodes.length} nodes, ${drawn.layout.groups.length} groups, ${drawn.layout.edges.length} edges, ${summarize(all)}.`,
      );

      const result: CallToolResult = { content: [] };
      if (args.preview !== false) {
        try {
          const scale = Math.min(1, PREVIEW_MAX / Math.max(drawn.width, drawn.height));
          const image = await png(scale);
          if (scale < 1) lines.push(`The picture below is scaled to ${Math.round(scale * 100)}%.`);
          if (hasColorEmoji(drawn.svg)) lines.push('The picture leaves out emoji, which the PNG converter cannot draw. The SVG keeps them.');
          result.content.push({ type: 'image', data: Buffer.from(image).toString('base64'), mimeType: 'image/png' });
        } catch (error) {
          lines.push(`No picture: ${(error as Error).message}`);
        }
      }
      result.content.unshift({ type: 'text', text: lines.join('\n') });
      return result;
    },
  );

  server.registerTool(
    'icons',
    {
      title: 'Find icon names',
      description: 'Without a query, lists the icon packs. With one, finds icon names by words, for example "queue" or "aws:load balancer". "generic:" lists a whole pack.',
      inputSchema: {
        query: z.string().optional().describe('Words to look for, optionally limited to a pack with "pack:".'),
        limit: z.number().int().min(1).max(200).optional().describe('Most results to return. Default 20.'),
      },
      annotations: readOnly,
    },
    async (args) => {
      if (!args.query) {
        const packs = icons.list().map((pack) => `${pack.prefix}  ${pack.title ?? pack.prefix}  (${pack.names().length} icons${pack.license ? `, ${pack.license.spdx}` : ''})`);
        return text(packs.length ? `${packs.join('\n')}\n\nSearch with a query, for example "queue" or "generic:".` : 'No icon packs are loaded.');
      }
      const matches = icons.search(args.query, args.limit ?? 20);
      if (matches.length === 0) {
        const partial = icons.searchByWord(args.query).map((match) => match.ref);
        return text(`No icons match "${args.query}".${partial.length ? ` Matching one of the words: ${partial.join(', ')}.` : ''} Loaded packs: ${icons.prefixes().join(', ') || 'none'}. If nothing fits, leave "icon" out.`);
      }
      return text(matches.map((match) => (match.aliasOf ? `${match.ref}  (alias of ${match.aliasOf})` : match.ref)).join('\n'));
    },
  );

  server.registerTool(
    'theme',
    {
      title: 'Theme CSS to start from',
      description: 'Returns the CSS of a built-in theme with every variable, as a starting point for your own theme. "default" is the base that all themes are layered on.',
      inputSchema: { name: z.enum(Object.keys(builtinThemes) as [string, ...string[]]).optional().describe('Default: "default".') },
      annotations: readOnly,
    },
    async (args) => text(!args.name || args.name === 'default' ? BASE_CSS : builtinThemes[args.name]!),
  );

  return server;
}
