// Node-only helpers: reading icon folders, installed icon packages and theme files.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPack } from './icons.ts';
import type { IconPack, PackDefinition } from './icons.ts';
import { builtinThemes } from './theme.ts';

/** Icon packages that are loaded automatically when installed. */
export const DEFAULT_PACK_PACKAGES = ['@specitect/icons-aws', '@specitect/icons-k8s', '@specitect/icons-generic'];

/**
 * Use a folder of SVG files as an icon pack. `logo.svg` becomes `<prefix>:logo`.
 * This is how a company adds its own icons.
 */
export function directoryPack(dir: string, prefix: string): IconPack {
  if (!/^[a-z0-9-]+$/.test(prefix)) throw new Error(`Icon pack prefix "${prefix}" must use lowercase letters, digits and hyphens.`);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) throw new Error(`Icon folder "${dir}" does not exist or is not a folder.`);
  const icons: Record<string, string> = {};
  for (const file of readdirSync(dir).sort()) {
    if (extname(file).toLowerCase() !== '.svg') continue;
    const name = basename(file, extname(file)).toLowerCase().replace(/[^a-z0-9._-]+/g, '-');
    icons[name] = readFileSync(join(dir, file), 'utf8');
  }
  return createPack({ prefix, title: dir, format: 'svg', icons });
}

async function importPack(specifier: string, from: string): Promise<IconPack | undefined> {
  const attempts = [
    () => import(pathToFileURL(createRequire(join(from, 'noop.js')).resolve(specifier)).href),
    () => import(specifier),
  ];
  for (const attempt of attempts) {
    try {
      const module = (await attempt()) as { default?: PackDefinition };
      if (module.default?.prefix) return createPack(module.default);
    } catch {
      // Not installed here; try the next location.
    }
  }
  return undefined;
}

/** Load the icon packages that are installed, looking in the project first. Missing ones are skipped. */
export async function loadInstalledPacks(packages: string[] = DEFAULT_PACK_PACKAGES, from: string = process.cwd()): Promise<IconPack[]> {
  const packs = await Promise.all(packages.map((name) => importPack(name, from)));
  return packs.filter((pack): pack is IconPack => pack !== undefined);
}

// Characters drawn as color emoji, and what joins them into sequences. The PNG converter cannot
// draw these, and one of them makes it draw the whole line as empty boxes. Symbols with a text
// form, such as \u2714 \u2605 \u2192 \u00a9, are not matched: they convert fine.
const COLOR_EMOJI = /\p{Emoji_Presentation}|[\u{1F3FB}-\u{1F3FF}]|\u200D|\u20E3/gu;

/** Whether text holds a color emoji, which PNG output leaves out. */
export function hasColorEmoji(text: string): boolean {
  COLOR_EMOJI.lastIndex = 0;
  return COLOR_EMOJI.test(text);
}

/** The SVG with color emoji taken out of its text, and the gaps they leave closed up. */
export function withoutColorEmoji(svg: string): string {
  return svg.replace(/>([^<]+)</g, (whole, text: string) => {
    if (!hasColorEmoji(text)) return whole;
    return `>${text.replace(COLOR_EMOJI, '').replace(/ {2,}/g, ' ').replace(/^ +| +$/g, '')}<`;
  });
}

/**
 * Convert an SVG from `render` to a PNG. Color emoji in the text are left out, because the
 * converter cannot draw them; use `hasColorEmoji` to tell the user. Render it with `inlineVars: true`: the converter does
 * not know CSS variables. Needs the optional package `@resvg/resvg-js`, which is looked for
 * from the folder `from`.
 */
export async function svgToPng(svg: string, from: string = process.cwd()): Promise<Uint8Array> {
  type ResvgModule = { Resvg: new (svg: string, options?: object) => { render(): { asPng(): Uint8Array } } };
  let resvg: ResvgModule | undefined;
  // Looked for where the caller says (by default the project), then next to this package.
  for (const load of [
    () => import(pathToFileURL(createRequire(join(from, 'noop.js')).resolve('@resvg/resvg-js')).href),
    () => import('@resvg/resvg-js' as string),
  ]) {
    try {
      const loaded = (await load()) as ResvgModule & { default?: ResvgModule };
      resvg = loaded.Resvg ? loaded : loaded.default;
      if (resvg?.Resvg) break;
    } catch {
      // Not installed here; try the next location.
    }
  }
  if (!resvg?.Resvg) throw new Error('PNG output needs the package @resvg/resvg-js. Install it with: npm install @resvg/resvg-js');
  return new resvg.Resvg(withoutColorEmoji(svg), { font: { loadSystemFonts: true } }).render().asPng();
}

/** Turn a `--theme` value into a CSS layer: a built-in name, or a path to a CSS file. */
export function loadThemeLayer(nameOrPath: string): string {
  const builtin = builtinThemes[nameOrPath];
  if (builtin !== undefined) return builtin;
  const path = resolve(nameOrPath);
  if (!existsSync(path)) {
    throw new Error(`Theme "${nameOrPath}" is neither a built-in theme (${Object.keys(builtinThemes).join(', ')}) nor an existing CSS file.`);
  }
  return readFileSync(path, 'utf8');
}
