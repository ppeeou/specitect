import type { Diagnostic } from './diagnostics.ts';
import { adopt } from './parse.ts';
import { ROLE_PACK } from './schema.ts';
import type { Spec } from './schema.ts';

/**
 * The spec as one of its views shows it: hidden nodes removed (and stepped over when they sit
 * between others), hidden groups dissolved (what was inside moves to the group around them),
 * hidden markers taken off the nodes and out of the legend,
 * and nodes drawn by role or by product. This is how one spec gives an abstract diagram and a concrete one.
 */
export function applyView(spec: Spec, id: string): { spec?: Spec; diagnostics: Diagnostic[] } {
  const view = spec.views.find((v) => v.id === id);
  if (!view) {
    const ids = spec.views.map((v) => `"${v.id}"`).join(', ');
    return {
      diagnostics: [
        {
          severity: 'error',
          code: 'unknown-view',
          message: `The spec has no view "${id}".`,
          hint: ids ? `Its views are ${ids}.` : 'The spec defines no views. Add them under "views", or render without a view.',
        },
      ],
    };
  }

  const hidden = new Set(view.hide);
  const groupById = new Map(spec.groups.map((g) => [g.id, g]));
  // Marker ids may repeat the id of a node or a group. Such an id in `hide` means the node or the group.
  const elements = new Set([...spec.nodes.map((n) => n.id), ...groupById.keys()]);
  const markerShown = (marker: string) => !hidden.has(marker) || elements.has(marker);
  /** The nearest group around `group` that the view still shows. */
  const visible = (group: string | undefined): string | undefined => {
    let current = group;
    while (current !== undefined && hidden.has(current)) current = groupById.get(current)?.parent;
    return current;
  };

  const groups = spec.groups
    .filter((g) => !hidden.has(g.id))
    .map((g) => {
      const { parent: _parent, ...rest } = g;
      const parent = visible(g.parent);
      return parent === undefined ? rest : { ...rest, parent };
    });
  const nodes = spec.nodes
    .filter((n) => !hidden.has(n.id))
    .map((n) => {
      const { group: _group, icon: _icon, sublabel: _sublabel, ...rest } = n;
      const group = visible(n.group);
      const icon = view.icons === 'role' ? (n.role ? `${ROLE_PACK}:${n.role}` : undefined) : n.icon;
      return {
        ...rest,
        markers: n.markers.filter(markerShown),
        ...(group === undefined ? {} : { group }),
        ...(icon === undefined ? {} : { icon }),
        ...(view.sublabels && n.sublabel !== undefined ? { sublabel: n.sublabel } : {}),
      };
    });
  if (nodes.length === 0) {
    return {
      diagnostics: [{ severity: 'error', code: 'empty-view', message: `The view "${id}" hides every node.`, hint: 'Take some ids out of its "hide" list.' }],
    };
  }

  // A hidden node that sits between others is stepped over: what called it is joined to what
  // it called, so hiding a load balancer or a NAT gateway does not cut the flow.
  let edges = spec.edges;
  for (const node of spec.nodes) {
    if (!hidden.has(node.id)) continue;
    const incoming = edges.filter((e) => e.to === node.id && e.from !== node.id);
    const outgoing = edges.filter((e) => e.from === node.id && e.to !== node.id);
    const bridged = incoming.flatMap((before) =>
      outgoing
        .filter((after) => after.to !== before.from)
        .map((after) => {
          const label = before.label ?? after.label;
          const step = before.step ?? after.step;
          const kind = before.kind === 'async' || after.kind === 'async' ? 'async' : after.kind === 'data' ? 'data' : before.kind;
          const { label: _label, step: _step, ...rest } = before;
          return { ...rest, to: after.to, kind, ...(label === undefined ? {} : { label }), ...(step === undefined ? {} : { step }) } as (typeof edges)[number];
        }),
    );
    const kept = edges.filter((e) => e.from !== node.id && e.to !== node.id);
    const present = new Set(kept.map((e) => `${e.from} ${e.to}`));
    edges = [...kept, ...bridged.filter((e) => !present.has(`${e.from} ${e.to}`) && present.add(`${e.from} ${e.to}`))];
  }
  const shown = new Set([...nodes.map((n) => n.id), ...groups.map((g) => g.id)]);
  edges = edges.filter((e) => shown.has(e.from) && shown.has(e.to));
  const { description: _description, ...base } = spec;
  const description = view.description ?? spec.description;
  return {
    spec: adopt({
      ...base,
      title: view.title ?? spec.title,
      ...(description === undefined ? {} : { description }),
      direction: view.direction ?? spec.direction,
      groups,
      nodes,
      edges,
      markers: spec.markers.filter((m) => markerShown(m.id)),
      views: [],
    }),
    diagnostics: [],
  };
}
