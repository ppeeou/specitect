import { closest } from './diagnostics.ts';

export interface Icon {
  /** A complete SVG document. Unless `themable`, it is embedded as-is and never modified. */
  svg: string;
  width: number;
  height: number;
  /**
   * Drawn into the diagram instead of embedded as an image, so that `currentColor` takes the
   * theme's icon color. Only for artwork whose license allows changing it.
   */
  themable?: boolean;
}

export interface PackLicense {
  spdx: string;
  url?: string;
  attribution?: string;
}

export interface IconPack {
  prefix: string;
  title?: string;
  license?: PackLicense;
  themable?: boolean;
  names(): string[];
  aliases(): Record<string, string>;
  get(name: string): Icon | undefined;
}

/** The subset of the Iconify JSON format that Specitect reads. */
export interface IconifyJSON {
  prefix?: string;
  width?: number;
  height?: number;
  icons: Record<string, { body: string; width?: number; height?: number; left?: number; top?: number }>;
  aliases?: Record<string, { parent: string }>;
}

/**
 * Plain-data description of a pack. Icon packages export this as their default export,
 * so they need no dependency on Specitect.
 */
export interface PackDefinition {
  prefix: string;
  title?: string;
  license?: PackLicense;
  /** Short names, e.g. `{ ecs: 'elastic-container-service' }`. */
  aliases?: Record<string, string>;
  /**
   * Draw the icons into the diagram so they follow the theme color. For one-color artwork that
   * uses `currentColor` and may be modified. Scripts, styles and links are removed from it.
   */
  themable?: boolean;
  format: 'iconify' | 'svg';
  /** For `format: 'iconify'`. */
  data?: IconifyJSON;
  /** For `format: 'svg'`: icon name to SVG document. */
  icons?: Record<string, string>;
}

function svgSize(svg: string): { width: number; height: number } {
  const tag = /<svg\b[^>]*>/i.exec(svg)?.[0] ?? '';
  const viewBox = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if (viewBox && viewBox.length === 4 && viewBox[2]! > 0 && viewBox[3]! > 0) {
    return { width: viewBox[2]!, height: viewBox[3]! };
  }
  const attr = (name: string) => parseFloat(new RegExp(`\\s${name}\\s*=\\s*["']([^"']+)["']`, 'i').exec(tag)?.[1] ?? '');
  const width = attr('width');
  const height = attr('height');
  return width > 0 && height > 0 ? { width, height } : { width: 24, height: 24 };
}

export function createPack(def: PackDefinition): IconPack {
  const aliases: Record<string, string> = { ...def.aliases };
  const cache = new Map<string, Icon>();
  let names: string[];
  let build: (name: string) => Icon | undefined;

  if (def.format === 'iconify') {
    const data = def.data;
    if (!data?.icons) throw new Error(`Icon pack "${def.prefix}": format "iconify" needs "data.icons".`);
    for (const [alias, target] of Object.entries(data.aliases ?? {})) aliases[alias] ??= target.parent;
    names = Object.keys(data.icons);
    build = (name) => {
      const icon = data.icons[name];
      if (!icon) return undefined;
      const width = icon.width ?? data.width ?? 16;
      const height = icon.height ?? data.height ?? 16;
      const viewBox = `${icon.left ?? 0} ${icon.top ?? 0} ${width} ${height}`;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${viewBox}">${icon.body}</svg>`;
      return { svg, width, height };
    };
  } else {
    const icons = def.icons;
    if (!icons) throw new Error(`Icon pack "${def.prefix}": format "svg" needs "icons".`);
    names = Object.keys(icons);
    build = (name) => {
      const svg = icons[name];
      return svg === undefined ? undefined : { svg, ...svgSize(svg) };
    };
  }

  const own = new Set(names);
  const themable = def.themable === true;
  if (themable) {
    const plain = build;
    build = (name) => {
      const icon = plain(name);
      return icon && { ...icon, themable: true };
    };
  }
  return {
    prefix: def.prefix,
    title: def.title,
    license: def.license,
    themable,
    names: () => names,
    aliases: () => aliases,
    get(name) {
      const target = own.has(name) ? name : aliases[name];
      if (target === undefined) return undefined;
      let icon = cache.get(target);
      if (!icon) {
        icon = build(target);
        if (icon) cache.set(target, icon);
      }
      return icon;
    },
  };
}

export interface IconMatch {
  /** `pack:name`, usable as an `icon` value. */
  ref: string;
  /** Set when `ref` is an alias: the full name it points to. */
  aliasOf?: string;
}

export class IconRegistry {
  private readonly packs = new Map<string, IconPack>();

  constructor(packs: Iterable<IconPack> = []) {
    for (const pack of packs) this.add(pack);
  }

  add(pack: IconPack): this {
    this.packs.set(pack.prefix, pack);
    return this;
  }

  list(): IconPack[] {
    return [...this.packs.values()];
  }

  prefixes(): string[] {
    return [...this.packs.keys()];
  }

  hasPack(prefix: string): boolean {
    return this.packs.has(prefix);
  }

  resolve(ref: string): Icon | undefined {
    const split = ref.indexOf(':');
    if (split < 0) return undefined;
    return this.packs.get(ref.slice(0, split))?.get(ref.slice(split + 1));
  }

  /** Find icons by words. `aws:queue` limits the search to one pack. */
  search(query: string, limit = 20): IconMatch[] {
    const split = query.indexOf(':');
    const only = split >= 0 ? query.slice(0, split) : undefined;
    const needle = (split >= 0 ? query.slice(split + 1) : query).toLowerCase();
    const tokens = needle.split(/[^a-z0-9.]+/).filter(Boolean);
    const scored: { match: IconMatch; score: number }[] = [];
    for (const pack of this.packs.values()) {
      if (only !== undefined && pack.prefix !== only) continue;
      const consider = (name: string, aliasOf?: string) => {
        let score: number;
        if (tokens.length === 0) score = 3;
        else if (name === needle) score = 0;
        else if (name.startsWith(needle)) score = 1;
        else if (tokens.every((t) => name.includes(t))) score = 2;
        else return;
        const match: IconMatch = { ref: `${pack.prefix}:${name}` };
        if (aliasOf !== undefined) match.aliasOf = `${pack.prefix}:${aliasOf}`;
        scored.push({ match, score: score + name.length / 1000 });
      };
      for (const name of pack.names()) consider(name);
      for (const [alias, target] of Object.entries(pack.aliases())) consider(alias, target);
    }
    // A query that is the name of a pack lists that pack first: "generic" means the generic pack,
    // not every icon elsewhere with "generic" in its name.
    const named = only === undefined ? this.packs.get(needle) : undefined;
    if (named) {
      for (const entry of scored) if (entry.match.ref.startsWith(`${named.prefix}:`)) entry.score -= 10;
      const listed = new Set(scored.map((entry) => entry.match.ref));
      for (const name of named.names()) {
        const ref = `${named.prefix}:${name}`;
        if (!listed.has(ref)) scored.push({ match: { ref }, score: -5 + name.length / 1000 });
      }
    }
    scored.sort((a, b) => a.score - b.score || (a.match.ref < b.match.ref ? -1 : 1));
    return scored.slice(0, limit).map((s) => s.match);
  }

  /**
   * For a query of several words that finds nothing: what its single words find, best match of
   * each word first. "ecs fargate" names no icon, but "ecs" and "fargate" each do.
   */
  searchByWord(query: string, limit = 5): IconMatch[] {
    const split = query.indexOf(':');
    const prefix = split >= 0 ? query.slice(0, split + 1) : '';
    const words = query.slice(split + 1).split(/\s+/).filter((word) => word.length > 1);
    if (words.length < 2) return [];
    const found = words.map((word) => this.search(`${prefix}${word}`, limit));
    const ranked = Array.from({ length: limit }, (_, i) => found.flatMap((matches) => matches[i] ?? [])).flat();
    return [...new Map(ranked.map((match) => [match.ref, match])).values()].slice(0, limit);
  }

  /** Likely intended icons for a reference that does not resolve. */
  suggest(ref: string, limit = 3): string[] {
    const split = ref.indexOf(':');
    const prefix = ref.slice(0, split);
    const name = ref.slice(split + 1);
    const pack = this.packs.get(prefix);
    if (!pack) return [];
    const found = this.search(ref, limit).map((m) => m.ref);
    if (found.length > 0) return found;
    const typo = closest(name, [...pack.names(), ...Object.keys(pack.aliases())]);
    return typo ? [`${prefix}:${typo}`] : [];
  }
}

export function toRegistry(icons: IconRegistry | Iterable<IconPack> | undefined): IconRegistry {
  return icons instanceof IconRegistry ? icons : new IconRegistry(icons ?? []);
}
