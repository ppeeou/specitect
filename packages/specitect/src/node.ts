// Node-only helpers: reading icon folders, installed icon packages and theme files.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPack } from './icons.ts';
import type { IconPack, PackDefinition } from './icons.ts';
import { builtinThemes } from './theme.ts';

/** Icon packages that are loaded automatically when installed. */
export const DEFAULT_PACK_PACKAGES = ['@specitect/icons-aws', '@specitect/icons-k8s'];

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
