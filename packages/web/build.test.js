import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const here = new URL('.', import.meta.url);

test('the editor builds into three files that need nothing else', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('build.mjs', here))], { stdio: 'pipe' });
  const html = readFileSync(new URL('dist/index.html', here), 'utf8');
  assert.match(html, /<script src="app\.js"><\/script>/);
  assert.ok(!/https?:\/\//.test(html), 'the page loads nothing from the network');
  assert.ok(statSync(new URL('dist/style.css', here)).size > 500);
  const script = readFileSync(new URL('dist/app.js', here), 'utf8');
  assert.ok(script.length > 1_000_000, 'the script holds the core and the icon packs');
  // The packs and the examples are inside the script.
  for (const marker of ['aws-icons-for-plantuml', 'generic', 'web-3tier', 'order-views']) assert.ok(script.includes(marker), marker);
  assert.ok(!/require\(["']node:|from ["']node:/.test(script), 'no Node module is needed in the browser');
});
