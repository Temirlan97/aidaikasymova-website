import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

const CONTACT_PATH = '/api/contact';

const SITE = 'https://aidaikasymova.test';

function envWithAssets() {
  const seen = [];
  return {
    seen,
    env: {
      ASSETS: { fetch: async (req) => { seen.push(new URL(req.url).pathname); return new Response('asset', { status: 200 }); } },
      // No email secrets: requests that reach sending will report not_configured.
    },
  };
}

describe('worker routing', () => {
  test('non-API paths are handed to static assets', async () => {
    const { env, seen } = envWithAssets();
    const res = await worker.fetch(new Request(`${SITE}/missing-page`), env);
    assert.equal(await res.text(), 'asset');
    assert.deepEqual(seen, ['/missing-page']);
  });

  test('POST /api/contact runs the contact handler', async () => {
    const { env, seen } = envWithAssets();
    const res = await worker.fetch(new Request(`${SITE}${CONTACT_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', Origin: SITE },
      body: 'hi',
    }), env);
    assert.equal(res.status, 415); // reached the handler's first check
    assert.deepEqual(seen, []);
  });

  test('a trailing slash is treated the same', async () => {
    const { env } = envWithAssets();
    const res = await worker.fetch(new Request(`${SITE}${CONTACT_PATH}/`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: 'x' }), env);
    assert.equal(res.status, 415);
  });

  test('other methods on the API get 405 with Allow: POST', async () => {
    const { env } = envWithAssets();
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const res = await worker.fetch(new Request(`${SITE}${CONTACT_PATH}`, { method }), env);
      assert.equal(res.status, 405, method);
      assert.equal(res.headers.get('Allow'), 'POST');
    }
  });

  test('secrets missing in the Worker → not_configured, never a crash', async () => {
    const { env } = envWithAssets();
    const res = await worker.fetch(new Request(`${SITE}${CONTACT_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: SITE },
      body: JSON.stringify({ name: 'Ada', email: 'ada@example.org', message: 'Hello there, lovely book!', website: '', elapsedMs: 9000 }),
    }), env);
    assert.equal(res.status, 500);
    assert.equal((await res.json()).error, 'not_configured');
  });
});
