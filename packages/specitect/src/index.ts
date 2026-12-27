// Browser-safe entry point: nothing here touches the file system.
// File and package helpers live in `specitect/node`.

export { parse } from './parse.ts';
export type { ParseOptions, ParseResult } from './parse.ts';

export { render, toSvg } from './render.ts';
export type { RenderOptions, RenderResult } from './render.ts';

export { computeLayout } from './layout.ts';
export type { Box, EdgeLayout, GroupLayout, Layout, LegendItem, MarkerDot, NodeLayout, PlacedIcon, Point, TextBlock } from './layout.ts';

export { BASE_CSS, SIZE_VARIABLES, buildTheme, builtinThemes, inlineVars, parseVars } from './theme.ts';
export type { Theme, ThemeInput, Tokens } from './theme.ts';

export { IconRegistry, createPack } from './icons.ts';
export type { Icon, IconMatch, IconPack, IconifyJSON, PackDefinition, PackLicense } from './icons.ts';

export { formatDiagnostics, hasErrors, summarize } from './diagnostics.ts';
export type { Diagnostic, Severity } from './diagnostics.ts';

export { DIRECTIONS, EDGE_KINDS, FIELDS, FORMAT_VERSION, GROUP_KINDS, NODE_SIZES, ROLE_PACK, STYLED_TAGS, VIEW_ICONS, jsonSchema, specSchema } from './schema.ts';
export type { Spec, SpecEdge, SpecGroup, SpecInput, SpecMarker, SpecNode, SpecView } from './schema.ts';

export { applyView } from './views.ts';

export { GUIDE_EXAMPLE, guide } from './guide.ts';
export type { GuideOptions } from './guide.ts';
