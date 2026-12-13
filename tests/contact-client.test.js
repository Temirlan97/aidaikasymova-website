import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { sendContact, FAILURE_TEXT, CONTACT_ENDPOINT } from '../site/js/lib/contact-client.js';

const respond = (status, body) => async () => new Response(
  typeof body === 'string' ? body : JSON.stringify(body),
  { status, headers: { 'Content-Type': 'application/json' } },
);

describe('sendContact', () => {
  test('posts JSON to the endpoint', async () => {
    let call;
    const fetch = async (url, init) => { call = { url, init }; return new Response('{"ok":true}', { status: 200 }); };
    await sendContact({ name: 'Ada' }, { fetch });
    assert.equal(call.url, CONTACT_ENDPOINT);
    assert.equal(call.init.method, 'POST');
    assert.equal(call.init.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(call.init.body), { name: 'Ada' });
    assert.ok(call.init.signal instanceof AbortSignal);
  });

  test('200 ok → sent', async () => {
    assert.deepEqual(await sendContact({}, { fetch: respond(200, { ok: true }) }), { status: 'sent' });
  });

  test('200 without ok:true is not treated as success', async () => {
    assert.deepEqual(await sendContact({}, { fetch: respond(200, { ok: false }) }), { status: 'failed', reason: 'server' });
  });

  test('400 invalid → field errors', async () => {
    const r = await sendContact({}, { fetch: respond(400, { ok: false, error: 'invalid', fields: { email: 'invalid' } }) });
    assert.deepEqual(r, { status: 'invalid', fields: { email: 'invalid' } });
  });

  test('400 without fields is a generic failure', async () => {
    const r = await sendContact({}, { fetch: respond(400, { ok: false, error: 'bad_request' }) });
    assert.deepEqual(r, { status: 'failed', reason: 'server' });
  });

  test('403 captcha → captcha', async () => {
    const r = await sendContact({}, { fetch: respond(403, { ok: false, error: 'captcha' }) });
    assert.deepEqual(r, { status: 'failed', reason: 'captcha' });
  });

  test('429 → busy', async () => {
    assert.deepEqual(await sendContact({}, { fetch: respond(429, {}) }), { status: 'failed', reason: 'busy' });
  });

  test('5xx with an HTML error page → server', async () => {
    assert.deepEqual(await sendContact({}, { fetch: respond(502, '<html>oops</html>') }), { status: 'failed', reason: 'server' });
  });

  test('network error → offline', async () => {
    const fetch = async () => { throw new TypeError('Failed to fetch'); };
    assert.deepEqual(await sendContact({}, { fetch }), { status: 'failed', reason: 'offline' });
  });

  test('times out → offline', async () => {
    const fetch = (_url, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
    assert.deepEqual(await sendContact({}, { fetch, timeoutMs: 10 }), { status: 'failed', reason: 'offline' });
  });

  test('every failure reason has friendly text', () => {
    for (const reason of ['captcha', 'busy', 'offline', 'server']) assert.ok(FAILURE_TEXT[reason]);
  });
});
