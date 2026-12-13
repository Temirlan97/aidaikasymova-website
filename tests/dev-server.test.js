import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { safePath } from '../scripts/dev-server.js';

const SITE = resolve(fileURLToPath(new URL('../site', import.meta.url)));
const inside = (p) => p === SITE || p.startsWith(SITE + sep);

test('dev server maps URLs to files in site/', () => {
  assert.equal(safePath('/'), resolve(SITE, 'index.html'));
  assert.equal(safePath('/js/main.js?v=2'), resolve(SITE, 'js/main.js'));
});

test('dev server never resolves outside site/', () => {
  for (const url of ['/../package.json', '/%2e%2e/%2e%2e/etc/passwd', '/..%2f..%2fREADME.md', '/a/../../../x', '/..\\..\\x']) {
    const p = safePath(url);
    assert.ok(p === null || inside(p), `${url} → ${p}`);
  }
});

test('malformed URL encoding is rejected', () => {
  assert.equal(safePath('/%E0%A4%A'), null);
});
