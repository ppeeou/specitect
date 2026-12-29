import { LineCounter, isMap, isScalar, isSeq, parseDocument } from 'yaml';
import type { Document } from 'yaml';
import { closest, hasErrors, sortDiagnostics } from './diagnostics.ts';
import type { Diagnostic } from './diagnostics.ts';
import { toRegistry } from './icons.ts';
import type { IconPack, IconRegistry } from './icons.ts';
import { FIELDS, ICON_PATTERN, ROLE_PACK, STYLED_TAGS, specSchema } from './schema.ts';
import type { Spec } from './schema.ts';

export interface ParseOptions {
  /** When given, icon references are checked and unknown ones are reported as warnings. */
  icons?: IconRegistry | Iterable<IconPack>;
}

export interface ParseResult {
  /** Present only when there are no errors. */
  spec?: Spec;
  diagnostics: Diagnostic[];
}

type Path = (string | number)[];
type Level = keyof typeof FIELDS;
type Locate = (path: Path, key?: string) => { line?: number; column?: number };
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const pathString = (path: Path): string =>
  path.map((seg, i) => (typeof seg === 'number' ? `[${seg}]` : i === 0 ? seg : `.${seg}`)).join('') || '(root)';

const typeName = (v: unknown): string =>
  v === null ? 'null' : Array.isArray(v) ? 'a list' : typeof v === 'object' ? 'a mapping' : `a ${typeof v}`;

const quoteList = (items: Iterable<string>): string => [...items].map((s) => `"${s}"`).join(', ');

/** Field names that authors and LLMs commonly reach for, mapped to the real one. */
const FIELD_ALIASES: Record<Level, Record<string, string>> = {
  views: {},
  markers: { name: 'label', title: 'label' },
  top: { name: 'title', version: 'specitect', connections: 'edges', links: 'edges', relations: 'edges', services: 'nodes', components: 'nodes', clusters: 'groups', containers: 'groups', layout: 'direction' },
  groups: { name: 'label', title: 'label', group: 'parent', type: 'kind', desc: 'description', status: 'tags', state: 'tags', tag: 'tags' },
  nodes: { name: 'label', title: 'label', text: 'label', parent: 'group', type: 'icon', desc: 'description', subtitle: 'sublabel', detail: 'sublabel', replicas: 'count', instances: 'count', status: 'tags', state: 'tags', tag: 'tags', marker: 'markers', zone: 'markers', az: 'markers', team: 'markers', owner: 'markers' },
  edges: { source: 'from', target: 'to', src: 'from', dst: 'to', dest: 'to', name: 'label', text: 'label', type: 'kind', description: 'label', order: 'step', seq: 'step', sequence: 'step', both: 'bidirectional', twoWay: 'bidirectional', bidirection: 'bidirectional', status: 'tags', state: 'tags', tag: 'tags' },
};

FIELD_ALIASES.views = { name: 'title', label: 'title', hidden: 'hide', exclude: 'hide', remove: 'hide', icon: 'icons', sublabel: 'sublabels', layout: 'direction' };
FIELD_ALIASES.nodes.kind = 'role';

const PRESENTATION_FIELDS = new Set(['x', 'y', 'width', 'height', 'position', 'pos', 'color', 'fill', 'stroke', 'style', 'font', 'fontSize', 'class', 'shape']);

function levelOf(path: Path): Level | undefined {
  if (path.length === 0) return 'top';
  const head = path[0];
  if (path.length === 2 && (head === 'groups' || head === 'nodes' || head === 'edges' || head === 'views' || head === 'markers')) return head;
  return undefined;
}

function slug(value: string): string {
  const s = value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(s) ? s : `n-${s}`.replace(/-$/, '');
}

function makeLocator(doc: Document, lineCounter: LineCounter): Locate {
  const at = (offset: number | undefined) => {
    if (offset === undefined) return {};
    const pos = lineCounter.linePos(offset);
    return { line: pos.line, column: pos.col };
  };
  return (path, key) => {
    let node: unknown = doc.contents;
    for (const seg of path) {
      const next: unknown = isMap(node) || isSeq(node) ? node.get(seg, true) : undefined;
      if (next === undefined || next === null) break;
      node = next;
    }
    if (key !== undefined && isMap(node)) {
      const pair = node.items.find((p) => isScalar(p.key) && p.key.value === key);
      if (pair && isScalar(pair.key)) return at(pair.key.range?.[0]);
    }
    return at((node as { range?: [number, number, number] | null } | null)?.range?.[0]);
  };
}

function valueAt(data: unknown, path: Path): unknown {
  let value = data;
  for (const seg of path) {
    if (Array.isArray(value) && typeof seg === 'number') value = value[seg];
    else if (isObj(value)) value = value[seg];
    else return undefined;
  }
  return value;
}

interface Issue {
  code: string;
  path: PropertyKey[];
  message: string;
  expected?: string;
  keys?: string[];
  values?: unknown[];
  origin?: string;
}

/** A diagnostic that also says which missing field it already explains. */
type Structural = Diagnostic & { explains?: string };

function structural(issue: Issue, data: unknown, locate: Locate, icons: IconRegistry | undefined): Structural[] {
  const path = issue.path.filter((s): s is string | number => typeof s !== 'symbol');
  const last = path[path.length - 1];
  const value = valueAt(data, path);
  const base = { severity: 'error' as const, path: pathString(path), ...locate(path) };

  if (issue.code === 'unrecognized_keys') {
    const level = levelOf(path);
    const allowed: readonly string[] = level ? FIELDS[level] : [];
    return (issue.keys ?? []).map((key) => {
      let hint: string;
      const alias = level ? FIELD_ALIASES[level][key] : undefined;
      const typo = closest(key, allowed);
      const raw = isObj(value) ? value[key] : undefined;
      if (typeof raw === 'string' && (STYLED_TAGS as readonly string[]).includes(raw)) {
        hint = `"${raw}" is a tag: write tags: [${raw}].`;
      } else if (PRESENTATION_FIELDS.has(key)) {
        hint = 'Remove it. Layout and styling are computed; use "size" or "tags" on the element and a theme for the look.';
      } else if (alias === 'tags') {
        hint = `Use "tags", which is a list: tags: [${typeof raw === 'string' ? slug(raw) : 'planned'}].`;
      } else if (alias) {
        hint = `Use "${alias}" instead.`;
      } else if (typo) {
        hint = `Did you mean "${typo}"?`;
      } else {
        hint = `Allowed fields: ${allowed.join(', ')}.`;
      }
      const intended = PRESENTATION_FIELDS.has(key) ? undefined : (alias ?? typo);
      return {
        severity: 'error',
        code: 'unknown-field',
        message: `Unknown field "${key}".`,
        path: pathString([...path, key]),
        ...locate(path, key),
        hint,
        ...(intended ? { explains: pathString([...path, intended]) } : {}),
      };
    });
  }

  if (issue.code === 'invalid_type') {
    if (value === undefined) {
      const parent = path.slice(0, -1);
      return [
        {
          ...base,
          ...locate(parent),
          code: 'missing-field',
          message: `Missing required field "${String(last)}".`,
          hint: `Add "${String(last)}" to ${parent.length ? pathString(parent) : 'the top level'}.`,
        },
      ];
    }
    const expected = issue.expected === 'array' ? 'a list' : issue.expected === 'object' ? 'a mapping' : `a ${issue.expected}`;
    // YAML reads yes, no, on and off as text, not as true and false.
    const hint = issue.expected === 'boolean' ? { hint: 'Write true or false, without quotes.' } : {};
    return [{ ...base, code: 'invalid-type', message: `"${base.path}" must be ${expected}, but is ${typeName(value)}.`, ...hint }];
  }

  if (issue.code === 'invalid_value') {
    const allowed = (issue.values ?? []).map(String);
    if (last === 'specitect') {
      return [{ ...base, code: 'invalid-value', message: '"specitect" must be 1, the format version.', hint: 'Write: specitect: 1' }];
    }
    const typo = typeof value === 'string' ? closest(value, allowed) : undefined;
    const level = levelOf(path.slice(0, -1));
    // The value may be something the format does say, in another place: a field of its own, or a tag.
    let hint: string | undefined;
    if (typo) hint = `Did you mean "${typo}"?`;
    else if (value === 'bidirectional' && level === 'edges') hint = 'Two-way is a field of its own: write bidirectional: true and keep "kind" for sync, async or data.';
    else if (typeof value === 'string' && (STYLED_TAGS as readonly string[]).includes(value)) hint = `"${value}" is a tag: write tags: [${value}].`;
    else if (typeof value === 'string' && level && (FIELDS[level] as readonly string[]).includes(value)) hint = `"${value}" is a field of its own, not a value of "${String(last)}".`;
    return [
      {
        ...base,
        code: 'invalid-value',
        message: `"${base.path}" must be one of ${allowed.join(', ')}, but is ${JSON.stringify(value)}.`,
        ...(hint ? { hint } : {}),
      },
    ];
  }

  if (issue.code === 'invalid_format' && typeof value === 'string') {
    if (last === 'icon') {
      const found = icons?.search(value, 3).map((match) => match.ref) ?? [];
      return [
        {
          ...base,
          code: 'invalid-icon',
          message: `Invalid icon reference "${value}".`,
          hint: found.length
            ? `An icon is written "pack:name". Did you mean ${quoteList(found)}?`
            : 'Use "pack:name", for example "aws:lambda". Find names with: specitect icons <query>. If no icon fits, remove the field.',
        },
      ];
    }
    const what = path.includes('tags') ? 'tag' : 'id';
    return [
      {
        ...base,
        code: `invalid-${what}`,
        message: `Invalid ${what} "${value}".`,
        hint: `Use lowercase letters, digits and hyphens, starting with a letter. Try "${slug(value)}".`,
      },
    ];
  }

  // "count" is a number of 2 or more, or the word many. Whichever part of that a value misses, say all of it.
  if (last === 'count' && (issue.code === 'invalid_union' || issue.code === 'too_small' || issue.code === 'invalid_type' || issue.code === 'invalid_value') && value !== undefined) {
    return [
      {
        ...base,
        code: 'invalid-value',
        message: `"${base.path}" must be a whole number of 2 or more, or the word many, but is ${JSON.stringify(value)}.`,
        hint: 'Leave "count" out for a single instance. Write count: many when the source gives no number.',
      },
    ];
  }

  if (issue.code === 'too_small') {
    if (typeof value === 'number') {
      return [{ ...base, code: 'invalid-value', message: `"${base.path}" must be at least ${String((issue as { minimum?: unknown }).minimum)}, but is ${value}.` }];
    }
    if (issue.origin === 'array') {
      return [{ ...base, code: 'empty-list', message: `"${base.path}" must contain at least one entry.` }];
    }
    return [{ ...base, code: 'empty-value', message: `"${base.path}" must not be empty.` }];
  }

  return [{ ...base, code: 'invalid-spec', message: issue.message }];
}

interface Entry {
  value: Obj;
  index: number;
}

function entries(data: Obj, key: string): Entry[] {
  const list = data[key];
  if (!Array.isArray(list)) return [];
  return list.flatMap((value, index) => (isObj(value) ? [{ value, index }] : []));
}

/**
 * Reads a field, also under the wrong names people use for it ("source" for "from").
 * The wrong name is reported separately; reading through it lets one run report what is wrong with the value too.
 */
function read(entry: Obj, level: Level, name: string): { key: string; value: unknown } {
  if (entry[name] !== undefined) return { key: name, value: entry[name] };
  for (const [alias, real] of Object.entries(FIELD_ALIASES[level])) {
    if (real === name && entry[alias] !== undefined) return { key: alias, value: entry[alias] };
  }
  return { key: name, value: undefined };
}

/** Checks that need the whole document: unique ids, references, cycles. */
function semantic(data: Obj, locate: Locate, icons: IconRegistry | undefined): Diagnostic[] {
  const out: Diagnostic[] = [];
  const groups = entries(data, 'groups');
  const nodes = entries(data, 'nodes');
  const edges = entries(data, 'edges');

  const groupIds = new Set<string>();
  const nodeIds = new Set<string>();
  const firstSeen = new Map<string, Path>();
  for (const [key, list, ids] of [['groups', groups, groupIds], ['nodes', nodes, nodeIds]] as const) {
    for (const { value, index } of list) {
      const id = value.id;
      if (typeof id !== 'string') continue;
      const path: Path = [key, index, 'id'];
      const first = firstSeen.get(id);
      if (first) {
        const line = locate(first).line;
        out.push({
          severity: 'error',
          code: 'duplicate-id',
          message: `Duplicate id "${id}".`,
          path: pathString(path),
          ...locate(path),
          hint: `Already used by ${pathString(first)}${line ? ` on line ${line}` : ''}. Ids must be unique across groups and nodes: give this one a new id, such as "${id}-2", and use it in the edges that mean this element.`,
        });
      } else {
        firstSeen.set(id, path);
        ids.add(id);
      }
    }
  }

  const parentOf = new Map<string, string>();
  const groupOfNode = new Map<string, string>();
  const markerIds = new Map<string, number>();
  // A mistyped group reference leaves its target looking empty, so "empty group" would mislead.
  let brokenGroupReference = false;
  /** `end`: an edge end, which may be a node or a group. `hide`: what a view leaves out, which may also be a marker. */
  const reference = (path: Path, target: unknown, wanted: 'group' | 'end' | 'hide') => {
    if (typeof target !== 'string') return false;
    const ids = wanted === 'group' ? groupIds : new Set([...nodeIds, ...groupIds, ...(wanted === 'hide' ? markerIds.keys() : [])]);
    if (ids.has(target)) return true;
    if (wanted === 'group') brokenGroupReference = true;
    let hint: string;
    const typo = closest(target, ids);
    if (wanted === 'group' && nodeIds.has(target)) {
      hint = `"${target}" is a node. This field must name an entry of "groups".`;
    } else if (typo) {
      hint = `Did you mean "${typo}"?`;
    } else if (wanted === 'group' && ids.size > 0) {
      hint = `Defined groups: ${quoteList(ids)}.`;
    } else if (wanted === 'group') {
      hint = 'No groups are defined. Add one under "groups" or remove this field.';
    } else if (wanted === 'hide') {
      hint = `Defined ids: ${quoteList([...ids].slice(0, 20))}${ids.size > 20 ? ', ...' : ''}.`;
    } else {
      hint = `An edge ends at the id of a node or a group. Defined nodes: ${quoteList([...nodeIds].slice(0, 12))}${nodeIds.size > 12 ? ', ...' : ''}.`;
    }
    out.push({
      severity: 'error',
      code: 'unknown-reference',
      message: `${wanted === 'group' ? 'Group' : wanted === 'hide' ? 'Node, group or marker' : 'Node or group'} "${target}" does not exist.`,
      path: pathString(path),
      ...locate(path),
      hint,
    });
    return false;
  };

  const usedGroups = new Set<string>();
  for (const { value, index } of groups) {
    const parent = read(value, 'groups', 'parent');
    if (parent.value === undefined) continue;
    if (reference(['groups', index, parent.key], parent.value, 'group') && typeof value.id === 'string') {
      parentOf.set(value.id, parent.value as string);
      usedGroups.add(parent.value as string);
    }
  }
  for (const { value, index } of nodes) {
    const group = read(value, 'nodes', 'group');
    if (group.value !== undefined && reference(['nodes', index, group.key], group.value, 'group')) {
      usedGroups.add(group.value as string);
      if (typeof value.id === 'string') groupOfNode.set(value.id, group.value as string);
    }
  }

  const inReportedCycle = new Set<string>();
  for (const { value, index } of groups) {
    const start = value.id;
    if (typeof start !== 'string' || inReportedCycle.has(start)) continue;
    const chain = [start];
    let current = parentOf.get(start);
    while (current !== undefined && current !== start && !chain.includes(current)) {
      chain.push(current);
      current = parentOf.get(current);
    }
    if (current !== start) continue;
    for (const id of chain) inReportedCycle.add(id);
    const path: Path = ['groups', index, 'parent'];
    out.push({
      severity: 'error',
      code: 'group-cycle',
      message: `Group nesting forms a cycle: ${[...chain, start].join(' -> ')}.`,
      path: pathString(path),
      ...locate(path),
      hint: 'Remove one "parent" so that the groups form a tree.',
    });
  }

  const seenEdges = new Map<string, number>();
  for (const { value, index } of edges) {
    const from = read(value, 'edges', 'from');
    const to = read(value, 'edges', 'to');
    const fromOk = reference(['edges', index, from.key], from.value, 'end');
    const toOk = reference(['edges', index, to.key], to.value, 'end');
    if (!fromOk || !toOk) continue;
    // A group cannot be joined to itself or to something inside it: there is nowhere to draw the line.
    const enclosing = (id: string): string[] => {
      const chain: string[] = [];
      for (let g = groupIds.has(id) ? id : groupOfNode.get(id), depth = 0; g !== undefined && depth < 50; g = parentOf.get(g), depth++) chain.push(g);
      return chain;
    };
    const [a, b] = [from.value as string, to.value as string];
    const outer = groupIds.has(a) && enclosing(b).includes(a) ? a : groupIds.has(b) && enclosing(a).includes(b) ? b : undefined;
    if (outer !== undefined) {
      const inner = outer === a ? b : a;
      out.push({
        severity: 'error',
        code: 'edge-inside-group',
        message: inner === outer ? `An edge cannot join the group "${outer}" to itself.` : `An edge cannot join the group "${outer}" and "${inner}", which is inside it.`,
        path: pathString(['edges', index]),
        ...locate(['edges', index]),
        hint: 'Point the edge to a node, or to a group that does not contain the other end.',
      });
      continue;
    }
    const key = JSON.stringify([from.value, to.value, value.label ?? null]);
    const first = seenEdges.get(key);
    if (first === undefined) {
      seenEdges.set(key, index);
    } else {
      out.push({
        severity: 'warning',
        code: 'duplicate-edge',
        message: `Edge from "${String(from.value)}" to "${String(to.value)}" repeats edges[${first}].`,
        path: pathString(['edges', index]),
        ...locate(['edges', index]),
        hint: 'Remove the duplicate, or set a different "label" on each edge.',
      });
    }
  }

  // Markers: their own ids, and every marker a node lists must exist.
  const usedMarkers = new Set<string>();
  const markers = entries(data, 'markers');
  for (const { value, index } of markers) {
    if (typeof value.id !== 'string') continue;
    const first = markerIds.get(value.id);
    if (first === undefined) markerIds.set(value.id, index);
    else {
      out.push({
        severity: 'error',
        code: 'duplicate-id',
        message: `Duplicate marker id "${value.id}".`,
        path: pathString(['markers', index, 'id']),
        ...locate(['markers', index, 'id']),
        hint: `Already used by markers[${first}]. Give each marker its own id.`,
      });
    }
  }
  for (const { value, index } of nodes) {
    if (!Array.isArray(value.markers)) continue;
    value.markers.forEach((marker, i) => {
      if (typeof marker !== 'string') return;
      if (markerIds.has(marker)) {
        usedMarkers.add(marker);
        return;
      }
      const typo = closest(marker, markerIds.keys());
      out.push({
        severity: 'error',
        code: 'unknown-reference',
        message: `Marker "${marker}" does not exist.`,
        path: pathString(['nodes', index, 'markers', i]),
        ...locate(['nodes', index, 'markers', i]),
        hint: typo
          ? `Did you mean "${typo}"?`
          : groupIds.has(marker)
            ? `"${marker}" is a group. A node is put in a group with "group"; markers are listed under the top-level "markers".`
            : markerIds.size
              ? `Defined markers: ${quoteList(markerIds.keys())}.`
              : `Define it under the top-level "markers": - id: ${marker}, label: ...`,
      });
    });
  }
  for (const { value, index } of markers) {
    if (typeof value.id === 'string' && markerIds.get(value.id) === index && !usedMarkers.has(value.id)) {
      out.push({
        severity: 'warning',
        code: 'unused-marker',
        message: `Marker "${value.id}" is on no node.`,
        path: pathString(['markers', index]),
        ...locate(['markers', index]),
        hint: `List it on the nodes it applies to (markers: [${value.id}]), or remove it.`,
      });
    }
  }

  // Views: their own ids, and what they hide must exist.
  const viewIds = new Map<string, number>();
  for (const { value, index } of entries(data, 'views')) {
    if (typeof value.id === 'string') {
      const first = viewIds.get(value.id);
      if (first === undefined) viewIds.set(value.id, index);
      else {
        out.push({
          severity: 'error',
          code: 'duplicate-id',
          message: `Duplicate view id "${value.id}".`,
          path: pathString(['views', index, 'id']),
          ...locate(['views', index, 'id']),
          hint: `Already used by views[${first}]. Give each view its own id.`,
        });
      }
    }
    if (Array.isArray(value.hide)) value.hide.forEach((target, i) => reference(['views', index, 'hide', i], target, 'hide'));
  }

  for (const { value, index } of groups) {
    if (!brokenGroupReference && typeof value.id === 'string' && groupIds.has(value.id) && !usedGroups.has(value.id)) {
      out.push({
        severity: 'warning',
        code: 'empty-group',
        message: `Group "${value.id}" contains no nodes or groups.`,
        path: pathString(['groups', index]),
        ...locate(['groups', index]),
        hint: `Set group: ${value.id} on the nodes that belong to it, or remove the group.`,
      });
    }
  }

  if (icons?.hasPack(ROLE_PACK)) {
    for (const { value, index } of nodes) {
      const role = value.role;
      if (typeof role !== 'string' || icons.resolve(`${ROLE_PACK}:${role}`)) continue;
      const suggestions = icons.suggest(`${ROLE_PACK}:${role}`).map((ref) => ref.slice(ROLE_PACK.length + 1));
      out.push({
        severity: 'warning',
        code: 'unknown-role',
        message: `Role "${role}" has no icon, so a view that draws roles shows this node without one.`,
        path: pathString(['nodes', index, 'role']),
        ...locate(['nodes', index, 'role']),
        hint: suggestions.length ? `Did you mean ${quoteList(suggestions)}?` : `List the roles with: specitect icons ${ROLE_PACK}:`,
      });
    }
  }

  if (icons) {
    for (const [key, list] of [['groups', groups], ['nodes', nodes]] as const) {
      for (const { value, index } of list) {
        const field = read(value, key, 'icon');
        const ref = field.value;
        if (typeof ref !== 'string' || !ICON_PATTERN.test(ref) || icons.resolve(ref)) continue;
        const prefix = ref.slice(0, ref.indexOf(':'));
        const path: Path = [key, index, field.key];
        const common = { severity: 'warning' as const, path: pathString(path), ...locate(path) };
        if (!icons.hasPack(prefix)) {
          const available = icons.prefixes();
          out.push({
            ...common,
            code: 'unknown-icon-pack',
            message: `Icon pack "${prefix}" is not available, so "${ref}" is drawn without an icon.`,
            hint: available.length ? `Available packs: ${available.join(', ')}.` : 'No icon packs are loaded. Install @specitect/icons-aws or pass --icons <dir>=<prefix>.',
          });
        } else {
          const suggestions = icons.suggest(ref);
          out.push({
            ...common,
            code: 'unknown-icon',
            message: `Icon "${ref}" does not exist, so it is drawn without an icon.`,
            hint: suggestions.length ? `Did you mean ${quoteList(suggestions)}?` : `Find names with: specitect icons ${prefix}:<query>`,
          });
        }
      }
    }
  }

  return out;
}

const validated = new WeakSet<object>();

/** Marks a spec derived from a validated one (a view of it) as valid too. */
export function adopt(spec: Spec): Spec {
  validated.add(spec);
  return spec;
}

/** True for a spec that `parse` returned, which is what layout and rendering rely on. */
export function isValidated(spec: unknown): spec is Spec {
  return typeof spec === 'object' && spec !== null && validated.has(spec);
}

function check(data: unknown, locate: Locate, options: ParseOptions): ParseResult {
  const icons = options.icons && toRegistry(options.icons);
  if (!isObj(data)) {
    return {
      diagnostics: [
        {
          severity: 'error',
          code: 'invalid-type',
          message: `The spec must be a mapping with "specitect", "title" and "nodes", but is ${data === undefined || data === null ? 'empty' : typeName(data)}.`,
          line: 1,
          column: 1,
          hint: 'Run: specitect guide',
        },
      ],
    };
  }
  const result = specSchema.safeParse(data);
  const diagnostics: Diagnostic[] = [];
  if (!result.success) {
    const found = result.error.issues.flatMap((issue) => structural(issue as unknown as Issue, data, locate, icons));
    // "name" instead of "label" is one mistake, so report it once: drop the "label is missing" that it explains.
    const explained = new Set(found.flatMap((d) => (d.explains ? [d.explains] : [])));
    for (const { explains: _explains, ...diagnostic } of found) {
      if (diagnostic.code === 'missing-field' && explained.has(diagnostic.path!)) continue;
      diagnostics.push(diagnostic);
    }
  }
  diagnostics.push(...semantic(data, locate, icons));

  const sorted = sortDiagnostics(diagnostics);
  if (result.success && !hasErrors(sorted)) {
    validated.add(result.data);
    return { spec: result.data, diagnostics: sorted };
  }
  return { diagnostics: sorted };
}

/**
 * Parse and validate a spec: YAML or JSON text, or an object built in code.
 * All problems are reported at once, each with a location (for text) and, where possible, a fix.
 */
export function parse(source: string | object, options: ParseOptions = {}): ParseResult {
  if (typeof source !== 'string') return check(source, () => ({}), options);
  const lineCounter = new LineCounter();
  const doc = parseDocument(source, { lineCounter, prettyErrors: true });

  if (doc.errors.length > 0) {
    return {
      diagnostics: doc.errors.map((error) => ({
        severity: 'error',
        code: 'syntax',
        message: error.message.split('\n')[0]!.replace(/ at line \d+, column \d+:?$/, ''),
        ...(error.linePos ? { line: error.linePos[0].line, column: error.linePos[0].col } : {}),
        hint: 'Fix the YAML syntax first. Check indentation and quote values that contain ": " or "#".',
      })),
    };
  }

  return check(doc.toJS(), makeLocator(doc, lineCounter), options);
}
