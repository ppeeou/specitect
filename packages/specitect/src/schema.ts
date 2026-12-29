import { z } from 'zod';

/** Ids and tags: lowercase letters, digits and hyphens, starting with a letter. */
export const ID_PATTERN = /^[a-z][a-z0-9-]*$/;
/** Icon references: `pack:name`. */
export const ICON_PATTERN = /^[a-z0-9-]+:[a-z0-9][a-z0-9._-]*$/;

export const FORMAT_VERSION = 1;
export const DIRECTIONS = ['right', 'down'] as const;
export const GROUP_KINDS = ['boundary', 'network', 'zone', 'cluster'] as const;
export const EDGE_KINDS = ['sync', 'async', 'data'] as const;
export const NODE_SIZES = ['sm', 'md', 'lg'] as const;
/** How a view draws nodes: with the icon of the product, or with the icon of the role. */
export const VIEW_ICONS = ['product', 'role'] as const;
/** How many marker colors a theme defines. Further markers start again at the first. */
export const MARKER_COLORS = 8;
/** The pack that holds the icon for each `role`. */
export const ROLE_PACK = 'generic';
/** Tags that the base theme styles. Any other tag is the theme author's to define. */
export const STYLED_TAGS = ['critical', 'external', 'planned'] as const;

const id = z.string().regex(ID_PATTERN);
// References are checked against the declared ids, which gives a better message than a pattern error.
const ref = z.string();
const icon = z.string().regex(ICON_PATTERN);
const tags = z.array(z.string().regex(ID_PATTERN)).default([]);
const text = z.string().min(1);

export const groupSchema = z.strictObject({
  id,
  label: text,
  kind: z.enum(GROUP_KINDS).default('boundary'),
  parent: ref.optional(),
  icon: icon.optional(),
  description: z.string().optional(),
  tags,
});

/** A second way to group nodes that cuts across the groups: an availability zone, an owning team. */
export const markerSchema = z.strictObject({
  id,
  label: text,
});

export const nodeSchema = z.strictObject({
  id,
  label: text,
  sublabel: text.optional(),
  icon: icon.optional(),
  role: id.optional(),
  group: ref.optional(),
  description: z.string().optional(),
  size: z.enum(NODE_SIZES).default('md'),
  count: z.union([z.number().int().min(2), z.literal('many')]).optional(),
  markers: z.array(ref).default([]),
  tags,
});

export const edgeSchema = z.strictObject({
  from: ref,
  to: ref,
  label: text.optional(),
  kind: z.enum(EDGE_KINDS).default('sync'),
  step: z.number().int().min(1).optional(),
  bidirectional: z.boolean().default(false),
  tags,
});

export const viewSchema = z.strictObject({
  id,
  title: text.optional(),
  description: z.string().optional(),
  direction: z.enum(DIRECTIONS).optional(),
  icons: z.enum(VIEW_ICONS).default('product'),
  sublabels: z.boolean().default(true),
  hide: z.array(ref).default([]),
});

export const specSchema = z.strictObject({
  specitect: z.literal(FORMAT_VERSION),
  title: text,
  description: z.string().optional(),
  direction: z.enum(DIRECTIONS).default('right'),
  groups: z.array(groupSchema).default([]),
  nodes: z.array(nodeSchema).min(1),
  edges: z.array(edgeSchema).default([]),
  markers: z.array(markerSchema).default([]),
  views: z.array(viewSchema).default([]),
});

export type Spec = z.infer<typeof specSchema>;
/** A spec as written, before defaults are filled in. */
export type SpecInput = z.input<typeof specSchema>;
export type SpecGroup = z.infer<typeof groupSchema>;
export type SpecNode = z.infer<typeof nodeSchema>;
export type SpecEdge = z.infer<typeof edgeSchema>;
export type SpecView = z.infer<typeof viewSchema>;
export type SpecMarker = z.infer<typeof markerSchema>;

/** Field names per level. The guide and the "did you mean" hints are checked against this. */
export const FIELDS = {
  top: Object.keys(specSchema.shape),
  groups: Object.keys(groupSchema.shape),
  nodes: Object.keys(nodeSchema.shape),
  edges: Object.keys(edgeSchema.shape),
  views: Object.keys(viewSchema.shape),
  markers: Object.keys(markerSchema.shape),
} as const;

/** JSON Schema of the spec format, for editors and for LLM structured output. */
export function jsonSchema(): Record<string, unknown> {
  return {
    $id: 'https://github.com/ppeeou/specitect/schema/v1.json',
    title: 'Specitect spec',
    ...z.toJSONSchema(specSchema, { io: 'input' }),
  };
}
