import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BASE_CSS, SIZE_VARIABLES, buildTheme, parseVars } from '../src/index.ts';

test('every size variable is declared in the base theme', () => {
  const vars = parseVars(BASE_CSS);
  for (const name of SIZE_VARIABLES) assert.ok(name in vars, name);
  assert.deepEqual(buildTheme().diagnostics, []);
});

test('layers override the base, and overrides win over layers', () => {
  const layer = '/* brand */ .specitect { --sp-font-size: 16px; --sp-bg: #000; }';
  assert.equal(buildTheme({ layers: [layer] }).tokens.fontSize, 16);
  const theme = buildTheme({ layers: [layer], vars: { 'sp-font-size': '18' } });
  assert.equal(theme.tokens.fontSize, 18);
  assert.equal(theme.vars['--sp-bg'], '#000');
});

test('variables in narrower selectors do not affect layout', () => {
  const theme = buildTheme({ layers: ['.specitect .sp-node { --sp-font-size: 40px; }'] });
  assert.equal(theme.tokens.fontSize, 14);
});

test('unusable size values fall back with a warning', () => {
  const theme = buildTheme({ vars: { '--sp-font-size': '1.2em', '--sp-node-layout': 'grid' } });
  assert.equal(theme.tokens.fontSize, 14);
  assert.equal(theme.tokens.nodeLayout, 'stack');
  assert.deepEqual(theme.diagnostics.map((d) => d.code), ['invalid-theme-value', 'invalid-theme-value']);
});

test('a variable that does not exist is flagged with the likely one', () => {
  const override = buildTheme({ vars: { 'font-size': '20' } }).diagnostics;
  assert.deepEqual(override.map((d) => d.code), ['unknown-theme-variable']);
  assert.match(override[0]!.hint!, /--sp-font-size/);
  const layer = buildTheme({ layers: ['.specitect { --sp-fontsize: 20px; --brand: red; }'] }).diagnostics;
  assert.deepEqual(layer.map((d) => d.code), ['unknown-theme-variable']);
});

test('a rule outside .specitect is flagged, at-rules are not', () => {
  const codes = (css: string) => buildTheme({ layers: [css] }).diagnostics.map((d) => d.code);
  assert.deepEqual(codes('text { fill: red; }'), ['theme-unscoped-rule']);
  assert.deepEqual(codes('.specitect text { fill: red; }\nsvg.specitect { background: red; }'), []);
  assert.deepEqual(codes('@font-face { font-family: X; }\n@media print { .specitect .sp-bg { fill: none; } }'), []);
});

test('the built-in themes produce no warnings', () => {
  assert.deepEqual(buildTheme({ layers: ['dark'] }).diagnostics, []);
});

test('font-size in a rule is flagged because layout cannot see it', () => {
  const theme = buildTheme({ layers: ['.specitect .sp-label { font-size: 30px; }'] });
  assert.deepEqual(theme.diagnostics.map((d) => d.code), ['theme-font-size']);
  assert.deepEqual(buildTheme({ layers: ['.specitect { --sp-font-size: 30px; }'] }).diagnostics, []);
});
