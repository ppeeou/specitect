import type { Diagnostic } from './diagnostics.ts';

/**
 * The base stylesheet. A theme is plain CSS layered on top of it, so a theme only
 * needs to contain what it changes.
 *
 * Variables in the `.specitect` block are the public theming API:
 * - Size variables are read by layout before rendering, so the diagram is laid out
 *   again for the new sizes. Sizes must be set here, as px or unitless numbers.
 * - Appearance variables are ordinary CSS.
 */
export const BASE_CSS = `.specitect {
  /* Sizes. Layout reads these. */
  --sp-font-size: 14px;
  --sp-title-font-size: 20px;
  --sp-group-font-size: 13px;
  --sp-edge-font-size: 12px;
  --sp-line-height: 1.35;
  --sp-text-width-factor: 1;
  --sp-icon-size: 48px;
  --sp-group-icon-size: 20px;
  --sp-node-layout: stack;
  --sp-node-padding: 12px;
  --sp-node-min-width: 104px;
  --sp-node-max-width: 176px;
  --sp-node-radius: 10px;
  --sp-group-padding: 20px;
  --sp-group-radius: 12px;
  --sp-gap: 36px;
  --sp-layer-gap: 72px;
  --sp-canvas-padding: 28px;
  --sp-edge-radius: 8px;
  --sp-arrow-size: 9px;
  --sp-size-sm: 0.8;
  --sp-size-lg: 1.3;

  /* Appearance. */
  --sp-font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", "Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", sans-serif;
  --sp-bg: #ffffff;
  --sp-text: #0f172a;
  --sp-muted: #475569;
  --sp-node-bg: #ffffff;
  --sp-node-border: #cbd5e1;
  --sp-group-bg: rgba(100, 116, 139, 0.06);
  --sp-group-boundary: #64748b;
  --sp-group-network: #7c3aed;
  --sp-group-zone: #0284c7;
  --sp-group-cluster: #c2410c;
  --sp-edge: #64748b;
  --sp-edge-data: #0f766e;
  --sp-edge-label-bg: var(--sp-bg);
  --sp-critical: #dc2626;

  font-family: var(--sp-font-family);
}
.specitect .sp-bg { fill: var(--sp-bg); }
.specitect text { fill: var(--sp-text); }
.specitect .sp-title { font-weight: 700; }

.specitect .sp-node-box { fill: var(--sp-node-bg); stroke: var(--sp-node-border); stroke-width: 1.5; }
.specitect .sp-label { font-weight: 500; }
.specitect .sp-node[data-tags~="critical"] .sp-node-box { stroke: var(--sp-critical); stroke-width: 2; }
.specitect .sp-node[data-tags~="external"] .sp-node-box { stroke-dasharray: 5 4; }

.specitect .sp-group-box { fill: var(--sp-group-bg); stroke: var(--sp-group-boundary); stroke-width: 1.5; stroke-dasharray: 6 4; }
.specitect .sp-group-label { fill: var(--sp-group-boundary); font-weight: 600; }
.specitect .sp-group[data-kind="network"] .sp-group-box { stroke: var(--sp-group-network); stroke-dasharray: none; }
.specitect .sp-group[data-kind="network"] .sp-group-label { fill: var(--sp-group-network); }
.specitect .sp-group[data-kind="zone"] .sp-group-box { stroke: var(--sp-group-zone); }
.specitect .sp-group[data-kind="zone"] .sp-group-label { fill: var(--sp-group-zone); }
.specitect .sp-group[data-kind="cluster"] .sp-group-box { stroke: var(--sp-group-cluster); stroke-dasharray: none; }
.specitect .sp-group[data-kind="cluster"] .sp-group-label { fill: var(--sp-group-cluster); }

.specitect .sp-edge-line { fill: none; stroke: var(--sp-edge); stroke-width: 1.5; }
.specitect .sp-edge-arrow { fill: var(--sp-edge); }
.specitect .sp-edge[data-kind="async"] .sp-edge-line { stroke-dasharray: 6 5; }
.specitect .sp-edge[data-kind="data"] .sp-edge-line { stroke: var(--sp-edge-data); }
.specitect .sp-edge[data-kind="data"] .sp-edge-arrow { fill: var(--sp-edge-data); }
.specitect .sp-edge-label-bg { fill: var(--sp-edge-label-bg); }
.specitect .sp-edge-label { fill: var(--sp-muted); }
`;

const DARK_CSS = `.specitect {
  --sp-bg: #0b1220;
  --sp-text: #e2e8f0;
  --sp-muted: #94a3b8;
  --sp-node-bg: #111c30;
  --sp-node-border: #334155;
  --sp-group-bg: rgba(148, 163, 184, 0.07);
  --sp-group-boundary: #94a3b8;
  --sp-group-network: #a78bfa;
  --sp-group-zone: #38bdf8;
  --sp-group-cluster: #fb923c;
  --sp-edge: #94a3b8;
  --sp-edge-data: #2dd4bf;
  --sp-critical: #f87171;
}
`;

/** Built-in theme layers by name. `default` adds nothing to the base. */
export const builtinThemes: Record<string, string> = { default: '', dark: DARK_CSS };

/** Sizes that layout needs before anything is drawn. All lengths are px. */
export interface Tokens {
  fontSize: number;
  titleFontSize: number;
  groupFontSize: number;
  edgeFontSize: number;
  lineHeight: number;
  textWidthFactor: number;
  iconSize: number;
  groupIconSize: number;
  nodeLayout: 'stack' | 'row';
  nodePadding: number;
  nodeMinWidth: number;
  nodeMaxWidth: number;
  nodeRadius: number;
  groupPadding: number;
  groupRadius: number;
  gap: number;
  layerGap: number;
  canvasPadding: number;
  edgeRadius: number;
  arrowSize: number;
  sizeSm: number;
  sizeLg: number;
}

type NumericToken = Exclude<keyof Tokens, 'nodeLayout'>;

const NUMERIC_VARS: Record<NumericToken, string> = {
  fontSize: '--sp-font-size',
  titleFontSize: '--sp-title-font-size',
  groupFontSize: '--sp-group-font-size',
  edgeFontSize: '--sp-edge-font-size',
  lineHeight: '--sp-line-height',
  textWidthFactor: '--sp-text-width-factor',
  iconSize: '--sp-icon-size',
  groupIconSize: '--sp-group-icon-size',
  nodePadding: '--sp-node-padding',
  nodeMinWidth: '--sp-node-min-width',
  nodeMaxWidth: '--sp-node-max-width',
  nodeRadius: '--sp-node-radius',
  groupPadding: '--sp-group-padding',
  groupRadius: '--sp-group-radius',
  gap: '--sp-gap',
  layerGap: '--sp-layer-gap',
  canvasPadding: '--sp-canvas-padding',
  edgeRadius: '--sp-edge-radius',
  arrowSize: '--sp-arrow-size',
  sizeSm: '--sp-size-sm',
  sizeLg: '--sp-size-lg',
};

/** Names of the variables that change layout. */
export const SIZE_VARIABLES: string[] = [...Object.values(NUMERIC_VARS), '--sp-node-layout'];

export interface Theme {
  /** Base CSS, theme layers and variable overrides, in that order. */
  css: string;
  /** Final values of the custom properties declared in `.specitect` blocks. */
  vars: Record<string, string>;
  tokens: Tokens;
  diagnostics: Diagnostic[];
}

export interface ThemeInput {
  /** CSS texts or built-in theme names, applied in order on top of the base. */
  layers?: string[];
  /** Variable overrides applied last, e.g. `{ '--sp-font-size': '16px' }`. */
  vars?: Record<string, string>;
}

const ROOT_SELECTORS = new Set(['.specitect', 'svg.specitect', ':root']);

/** Custom properties declared in `.specitect` (or `:root`) blocks. Later declarations win. */
export function parseVars(css: string): Record<string, string> {
  const vars: Record<string, string> = {};
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const [, selectors, body] of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selectors!.split(',').some((s) => ROOT_SELECTORS.has(s.trim()))) continue;
    for (const declaration of body!.split(';')) {
      const colon = declaration.indexOf(':');
      if (colon < 0) continue;
      const name = declaration.slice(0, colon).trim();
      if (name.startsWith('--')) vars[name] = declaration.slice(colon + 1).trim();
    }
  }
  return vars;
}

function readTokens(vars: Record<string, string>, diagnostics: Diagnostic[]): Tokens {
  const base = parseVars(BASE_CSS);
  const number = (name: string): number => {
    const raw = vars[name] ?? base[name]!;
    const value = /^-?\d*\.?\d+(px)?$/.test(raw) ? parseFloat(raw) : NaN;
    if (Number.isFinite(value) && value >= 0) return value;
    diagnostics.push({
      severity: 'warning',
      code: 'invalid-theme-value',
      message: `Theme variable ${name} is "${raw}", which layout cannot use. The default ${base[name]} is used instead.`,
      hint: 'Size variables take a px value or a plain number, for example 16px.',
    });
    return parseFloat(base[name]!);
  };
  const tokens = Object.fromEntries(
    (Object.entries(NUMERIC_VARS) as [NumericToken, string][]).map(([key, name]) => [key, number(name)]),
  ) as Record<NumericToken, number>;

  const layoutValue = vars['--sp-node-layout'] ?? 'stack';
  if (layoutValue !== 'stack' && layoutValue !== 'row') {
    diagnostics.push({
      severity: 'warning',
      code: 'invalid-theme-value',
      message: `Theme variable --sp-node-layout is "${layoutValue}". "stack" is used instead.`,
      hint: 'Use stack (icon above the label) or row (icon beside the label).',
    });
  }
  return { ...tokens, nodeLayout: layoutValue === 'row' ? 'row' : 'stack' };
}

/** Combine the base stylesheet with theme layers and variable overrides. */
export function buildTheme(input: ThemeInput = {}): Theme {
  const diagnostics: Diagnostic[] = [];
  const layers = (input.layers ?? []).map((layer) => builtinThemes[layer] ?? layer);

  for (const layer of layers) {
    if (/(^|[;{\s])font-size\s*:/.test(layer.replace(/\/\*[\s\S]*?\*\//g, ''))) {
      diagnostics.push({
        severity: 'warning',
        code: 'theme-font-size',
        message: 'The theme sets font-size in a CSS rule. Layout does not see it, so text may overflow.',
        hint: 'Set --sp-font-size, --sp-group-font-size, --sp-edge-font-size or --sp-title-font-size in the .specitect block instead.',
      });
      break;
    }
  }

  const overrides = Object.entries(input.vars ?? {});
  const overrideCss = overrides.length
    ? `.specitect {\n${overrides.map(([name, value]) => `  ${name.startsWith('--') ? name : `--${name}`}: ${value};`).join('\n')}\n}\n`
    : '';
  const css = [BASE_CSS, ...layers, overrideCss].filter((part) => part.trim() !== '').join('\n');
  const vars = parseVars(css);
  return { css, vars, tokens: readTokens(vars, diagnostics), diagnostics };
}

/**
 * Replace `var(--x)` with its value, for renderers without custom property support
 * (many SVG-to-PNG converters). Variables overridden in narrower selectors are not
 * followed: only values from `.specitect` blocks are used.
 */
export function inlineVars(css: string, vars: Record<string, string>): string {
  const pattern = /var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\)[^()]*)*))?\)/g;
  let out = css;
  for (let pass = 0; pass < 8 && pattern.test(out); pass++) {
    out = out.replace(pattern, (whole, name: string, fallback?: string) => vars[name] ?? fallback?.trim() ?? whole);
  }
  return out;
}
