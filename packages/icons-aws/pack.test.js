import assert from 'node:assert/strict';
import { test } from 'node:test';
import pack from './index.js';

const names = new Set(Object.keys(pack.format === 'iconify' ? pack.data.icons : pack.icons));

test('pack has icons and a license', () => {
  assert.ok(names.size >= 40);
  assert.ok(pack.license.spdx);
});

test('every alias points to an existing icon and shadows none', () => {
  for (const [alias, target] of Object.entries(pack.aliases)) {
    assert.ok(names.has(target), `alias "${alias}" points to missing icon "${target}"`);
    assert.ok(!names.has(alias), `alias "${alias}" hides a real icon`);
  }
});
