import assert from 'node:assert/strict';
import { test } from 'node:test';
import pack from './index.js';

const names = new Set(Object.keys(pack.icons));

test('pack has icons, a license and is themable', () => {
  assert.ok(names.size >= 24);
  assert.equal(pack.license.spdx, 'MIT');
  assert.equal(pack.themable, true);
});

test('every alias points to an existing icon and shadows none', () => {
  for (const [alias, target] of Object.entries(pack.aliases)) {
    assert.ok(names.has(target), `alias "${alias}" points to missing icon "${target}"`);
    assert.ok(!names.has(alias), `alias "${alias}" hides a real icon`);
  }
});

test('icons use only the theme color and carry nothing active', () => {
  for (const [name, svg] of Object.entries(pack.icons)) {
    assert.match(svg, /^<svg [^>]*viewBox="0 0 24 24"[^>]*stroke="currentColor"/, name);
    const inner = svg.replace(/^<svg [^>]*>/, '');
    assert.ok(!/(fill|stroke)="(?!none|currentColor)/.test(inner), `${name} sets its own color`);
    assert.ok(!/<script|<style|<foreignObject|href=|\son\w+=|\sid=/.test(inner), `${name} carries a script, a style, a link or an id`);
  }
});
