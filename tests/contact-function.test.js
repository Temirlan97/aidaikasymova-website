import { test, describe, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  handleContact,
  onRequest,
  onRequestPost,
  escapeHtml,
  splitList,
  MAX_BODY_BYTES,
  RESEND_URL,
  TURNSTILE_URL,
} from '../functions/api/contact.js';

const SITE = 'https://site.test';
const ENV = Object.freeze({ RESEND_API_KEY: 're_test', CONTACT_TO_EMAIL: 'owner@example.com' });
const GOOD = Object.freeze({
  name: 'Ada Lovelace',
  email: 'ada@example.org',
  message: 'Hello there, I loved the book!',
  website: '',
  elapsedMs: 8000,
});

/** Build a request. `body` objects are JSON-encoded. */
function makeRequest(body = GOOD, { method = 'POST', headers = {} } = {}) {
  const h = { 'Content-Type': 'application/json', Origin: SITE, ...headers };
  for (const k of Object.keys(h)) if (h[k] === undefined) delete h[k];
  return new Request(`${SITE}/api/contact`, {
    method,
    headers: h,
    body: method === 'GET' ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}

/** Mock fetch that records calls and answers from a queue of responders. */
function mockFetch(...responders) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const r = responders[calls.length - 1] ?? responders.at(-1) ?? (() => new Response('{}', { status: 200 }));
    return r(url, init);
  };
  fn.calls = calls;
  return fn;
}
const ok = () => new Response(JSON.stringify({ id: 'x' }), { status: 200 });
const turnstile = (success) => () => new Response(JSON.stringify({ success }), { status: 200 });

async function run(req, env = ENV, fetch = mockFetch(ok)) {
  const res = await handleContact(req, env, { fetch });
  return { res, body: await res.json(), fetch };
}

function assertStdHeaders(res) {
  assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
}

let errors;
let originalError;
beforeEach(() => {
  errors = [];
  originalError = console.error;
  console.error = (...args) => errors.push(args);
});
afterEach(() => {
  console.error = originalError;
});

describe('method handling', () => {
  test('non-POST returns 405 with Allow: POST', async () => {
    const res = onRequest({ request: makeRequest(null, { method: 'GET' }), env: ENV });
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('Allow'), 'POST');
    assertStdHeaders(res);
    assert.deepEqual(await res.json(), { ok: false, error: 'method_not_allowed' });
  });

  test('onRequestPost delegates to handleContact using global fetch', async () => {
    const saved = globalThis.fetch;
    const f = mockFetch(ok);
    globalThis.fetch = f;
    try {
      const res = await onRequestPost({ request: makeRequest(), env: ENV });
      assert.equal(res.status, 200);
      assert.equal(f.calls.length, 1);
    } finally {
      globalThis.fetch = saved;
    }
  });
});

describe('request checks', () => {
  test('415 when Content-Type is not JSON', async () => {
    const { res, body, fetch } = await run(makeRequest(GOOD, { headers: { 'Content-Type': 'text/plain' } }));
    assert.equal(res.status, 415);
    assertStdHeaders(res);
    assert.equal(body.ok, false);
    assert.equal(fetch.calls.length, 0);
  });

  test('415 when Content-Type is missing', async () => {
    const req = new Request(`${SITE}/api/contact`, { method: 'POST', body: new Uint8Array([123, 125]) });
    const { res } = await run(req);
    assert.equal(res.status, 415);
  });

  test('accepts application/json with charset parameter', async () => {
    const { res } = await run(makeRequest(GOOD, { headers: { 'Content-Type': 'Application/JSON; charset=utf-8' } }));
    assert.equal(res.status, 200);
  });

  test('413 when declared Content-Length is too large', async () => {
    const req = makeRequest(GOOD, { headers: { 'Content-Length': String(MAX_BODY_BYTES + 1) } });
    const { res, body, fetch } = await run(req);
    assert.equal(res.status, 413);
    assert.equal(body.ok, false);
    assert.equal(fetch.calls.length, 0);
  });

  test('413 when the actual body is too large (no Content-Length)', async () => {
    const big = JSON.stringify({ ...GOOD, message: 'x'.repeat(MAX_BODY_BYTES) });
    const stream = new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(big));
        c.close();
      },
    });
    const req = new Request(`${SITE}/api/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: stream,
      duplex: 'half',
    });
    assert.equal(req.headers.get('Content-Length'), null);
    const { res } = await run(req);
    assert.equal(res.status, 413);
  });

  test('400 bad_request on invalid JSON', async () => {
    const { res, body } = await run(makeRequest('{not json'));
    assert.equal(res.status, 400);
    assert.deepEqual(body, { ok: false, error: 'bad_request' });
  });

  for (const raw of ['[1,2]', '"text"', '42', 'null']) {
    test(`400 bad_request on non-object JSON ${raw}`, async () => {
      const { res, body } = await run(makeRequest(raw));
      assert.equal(res.status, 400);
      assert.deepEqual(body, { ok: false, error: 'bad_request' });
    });
  }

  test('403 forbidden on foreign Origin', async () => {
    const { res, body, fetch } = await run(makeRequest(GOOD, { headers: { Origin: 'https://evil.test' } }));
    assert.equal(res.status, 403);
    assert.deepEqual(body, { ok: false, error: 'forbidden' });
    assert.equal(fetch.calls.length, 0);
  });

  test('extra origin from ALLOWED_ORIGINS is accepted', async () => {
    const env = { ...ENV, ALLOWED_ORIGINS: 'https://a.test, https://www.site.test ,' };
    const { res } = await run(makeRequest(GOOD, { headers: { Origin: 'https://www.site.test' } }), env);
    assert.equal(res.status, 200);
  });

  test('missing Origin header is allowed', async () => {
    const { res, fetch } = await run(makeRequest(GOOD, { headers: { Origin: undefined } }));
    assert.equal(res.status, 200);
    assert.equal(fetch.calls.length, 1);
  });
});

describe('bot checks', () => {
  test('honeypot filled: 200 ok, nothing sent', async () => {
    const { res, body, fetch } = await run(makeRequest({ ...GOOD, website: 'http://spam.test' }));
    assert.equal(res.status, 200);
    assert.deepEqual(body, { ok: true });
    assert.equal(fetch.calls.length, 0);
  });

  test('too fast: 200 ok, nothing sent', async () => {
    const { res, body, fetch } = await run(makeRequest({ ...GOOD, elapsedMs: 100 }));
    assert.equal(res.status, 200);
    assert.deepEqual(body, { ok: true });
    assert.equal(fetch.calls.length, 0);
  });
});

describe('turnstile', () => {
  const env = { ...ENV, TURNSTILE_SECRET_KEY: 'ts_secret' };

  test('pass: verifies with secret, token and remoteip, then sends', async () => {
    const f = mockFetch(turnstile(true), ok);
    const req = makeRequest({ ...GOOD, turnstileToken: 'tok123' }, { headers: { 'CF-Connecting-IP': '203.0.113.7' } });
    const { res } = await run(req, env, f);
    assert.equal(res.status, 200);
    assert.equal(f.calls.length, 2);
    assert.equal(f.calls[0].url, TURNSTILE_URL);
    assert.equal(f.calls[0].init.method, 'POST');
    assert.equal(f.calls[0].init.headers['Content-Type'], 'application/x-www-form-urlencoded');
    const form = new URLSearchParams(f.calls[0].init.body);
    assert.equal(form.get('secret'), 'ts_secret');
    assert.equal(form.get('response'), 'tok123');
    assert.equal(form.get('remoteip'), '203.0.113.7');
    assert.equal(f.calls[1].url, RESEND_URL);
  });

  test('pass without CF-Connecting-IP omits remoteip', async () => {
    const f = mockFetch(turnstile(true), ok);
    const { res } = await run(makeRequest({ ...GOOD, turnstileToken: 'tok' }), env, f);
    assert.equal(res.status, 200);
    assert.equal(new URLSearchParams(f.calls[0].init.body).has('remoteip'), false);
  });

  test('fail: 403 captcha, no email sent', async () => {
    const f = mockFetch(turnstile(false));
    const { res, body } = await run(makeRequest({ ...GOOD, turnstileToken: 'bad' }), env, f);
    assert.equal(res.status, 403);
    assert.deepEqual(body, { ok: false, error: 'captcha' });
    assert.equal(f.calls.length, 1);
  });

  test('missing token: 403 captcha without calling Cloudflare', async () => {
    const f = mockFetch(ok);
    const { res, body } = await run(makeRequest(GOOD), env, f);
    assert.equal(res.status, 403);
    assert.equal(body.error, 'captcha');
    assert.equal(f.calls.length, 0);
  });

  test('siteverify non-2xx: 403 captcha', async () => {
    const f = mockFetch(() => new Response('oops', { status: 500 }));
    const { res } = await run(makeRequest({ ...GOOD, turnstileToken: 't' }), env, f);
    assert.equal(res.status, 403);
  });

  test('siteverify network error: 403 captcha', async () => {
    const f = mockFetch(() => {
      throw new Error('down');
    });
    const { res } = await run(makeRequest({ ...GOOD, turnstileToken: 't' }), env, f);
    assert.equal(res.status, 403);
  });

  test('skipped when TURNSTILE_SECRET_KEY is unset', async () => {
    const f = mockFetch(ok);
    const { res } = await run(makeRequest(GOOD), ENV, f);
    assert.equal(res.status, 200);
    assert.equal(f.calls.length, 1);
    assert.equal(f.calls[0].url, RESEND_URL);
  });
});

describe('validation and config', () => {
  test('invalid fields: 400 with field codes', async () => {
    const { res, body, fetch } = await run(makeRequest({ ...GOOD, name: '  ', email: 'nope', message: 'short' }));
    assert.equal(res.status, 400);
    assert.deepEqual(body, {
      ok: false,
      error: 'invalid',
      fields: { name: 'required', email: 'invalid', message: 'too_short' },
    });
    assert.equal(fetch.calls.length, 0);
  });

  test('missing RESEND_API_KEY: 500 not_configured', async () => {
    const { res, body, fetch } = await run(makeRequest(), { CONTACT_TO_EMAIL: 'owner@example.com' });
    assert.equal(res.status, 500);
    assert.deepEqual(body, { ok: false, error: 'not_configured' });
    assert.equal(fetch.calls.length, 0);
  });

  test('missing CONTACT_TO_EMAIL: 500 not_configured', async () => {
    const { res, body } = await run(makeRequest(), { RESEND_API_KEY: 're_test' });
    assert.equal(res.status, 500);
    assert.equal(body.error, 'not_configured');
  });

  test('env defaults to empty object', async () => {
    const res = await handleContact(makeRequest(), undefined, { fetch: mockFetch(ok) });
    assert.equal(res.status, 500);
  });
});

describe('sending', () => {
  test('Resend non-2xx: 502 send_failed', async () => {
    const f = mockFetch(() => new Response('{"message":"bad"}', { status: 422 }));
    const { res, body } = await run(makeRequest(), ENV, f);
    assert.equal(res.status, 502);
    assert.deepEqual(body, { ok: false, error: 'send_failed' });
  });

  test('fetch throws: 502 send_failed', async () => {
    const f = mockFetch(() => {
      throw new TypeError('network');
    });
    const { res, body } = await run(makeRequest(), ENV, f);
    assert.equal(res.status, 502);
    assert.equal(body.error, 'send_failed');
  });

  test('success: exact Resend payload with escaped HTML', async () => {
    const f = mockFetch(ok);
    const input = {
      ...GOOD,
      name: '  Eve <script>alert(1)</script>  ',
      email: 'eve@example.org',
      message: 'Hi & "hello"\r\n<script>x()</script> it\'s me',
    };
    const { res, body } = await run(makeRequest(input), ENV, f);
    assert.equal(res.status, 200);
    assertStdHeaders(res);
    assert.deepEqual(body, { ok: true });
    assert.equal(f.calls.length, 1);
    const { url, init } = f.calls[0];
    assert.equal(url, RESEND_URL);
    assert.equal(init.method, 'POST');
    assert.equal(init.headers.Authorization, 'Bearer re_test');
    assert.equal(init.headers['Content-Type'], 'application/json');
    const payload = JSON.parse(init.body);
    const name = 'Eve <script>alert(1)</script>';
    const message = 'Hi & "hello"\n<script>x()</script> it\'s me';
    assert.deepEqual(payload, {
      from: 'Website <onboarding@resend.dev>',
      to: ['owner@example.com'],
      reply_to: 'eve@example.org',
      subject: `New message from ${name} via the website`,
      text: `Name: ${name}\nEmail: eve@example.org\n\n${message}\n`,
      html:
        '<p><strong>Name:</strong> Eve &lt;script&gt;alert(1)&lt;/script&gt;<br>' +
        '<strong>Email:</strong> eve@example.org</p>' +
        '<p style="white-space:pre-wrap">Hi &amp; &quot;hello&quot;\n&lt;script&gt;x()&lt;/script&gt; it&#39;s me</p>',
    });
    assert.ok(!payload.html.includes('<script'));
  });

  test('multiple CONTACT_TO_EMAIL recipients and custom from', async () => {
    const f = mockFetch(ok);
    const env = { ...ENV, CONTACT_TO_EMAIL: 'a@example.com, b@example.com,', CONTACT_FROM_EMAIL: 'Site <hi@example.com>' };
    const { res } = await run(makeRequest(), env, f);
    assert.equal(res.status, 200);
    const payload = JSON.parse(f.calls[0].init.body);
    assert.deepEqual(payload.to, ['a@example.com', 'b@example.com']);
    assert.equal(payload.from, 'Site <hi@example.com>');
  });
});

describe('privacy', () => {
  test('console.error never receives user-provided data', async () => {
    const secretish = { name: 'Zed Uniquename', email: 'zed.unique@example.net', message: 'Very private message text' };
    const input = { ...GOOD, ...secretish, turnstileToken: 'tok-unique' };
    const throwing = () => {
      throw new Error(`boom ${secretish.email}`);
    };
    const scenarios = [
      [{ ...ENV, TURNSTILE_SECRET_KEY: 's' }, mockFetch(() => new Response('', { status: 500 }))],
      [{ ...ENV, TURNSTILE_SECRET_KEY: 's' }, mockFetch(throwing)],
      [{}, mockFetch(ok)],
      [ENV, mockFetch(() => new Response('', { status: 500 }))],
      [ENV, mockFetch(throwing)],
    ];
    for (const [env, f] of scenarios) await handleContact(makeRequest(input), env, { fetch: f });
    assert.ok(errors.length >= scenarios.length);
    const logged = JSON.stringify(errors);
    for (const v of [...Object.values(secretish), 'tok-unique', 'Zed', 'zed.unique', 'private']) {
      assert.ok(!logged.includes(v), `logged ${v}`);
    }
  });
});

describe('helpers', () => {
  test('escapeHtml escapes all special characters and handles nullish', () => {
    assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(5), '5');
  });

  test('splitList trims and drops empties', () => {
    assert.deepEqual(splitList(' a , ,b,'), ['a', 'b']);
    assert.deepEqual(splitList(undefined), []);
  });
});

describe('review fixes', () => {
  test('a 5000-character Japanese message with a long name fits the size limit', async () => {
    const big = { ...GOOD, name: '月'.repeat(100), message: '月'.repeat(5000), turnstileToken: 'x'.repeat(2048) };
    const { res, fetch } = await run(makeRequest(big));
    assert.equal(res.status, 200);
    assert.equal(fetch.calls.length, 1);
  });

  test('a foreign origin is refused before the body is read', async () => {
    const req = makeRequest('x'.repeat(MAX_BODY_BYTES + 10), { headers: { Origin: 'https://evil.test' } });
    const { res } = await run(req);
    assert.equal(res.status, 403);
    assert.equal(req.bodyUsed, false);
  });

  test('a request with no body at all is a bad request, not a crash', async () => {
    const req = new Request(`${SITE}/api/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: SITE } });
    const { res, body } = await run(req);
    assert.equal(res.status, 400);
    assert.equal(body.error, 'bad_request');
  });

  test('a streamed body over the limit (no Content-Length) is cut off with 413', async () => {
    const chunk = new Uint8Array(16 * 1024).fill(97);
    let sent = 0;
    const stream = new ReadableStream({
      pull(c) { if (sent++ < 8) c.enqueue(chunk); else c.close(); },
    });
    const req = new Request(`${SITE}/api/contact`, {
      method: 'POST', body: stream, duplex: 'half',
      headers: { 'Content-Type': 'application/json', Origin: SITE },
    });
    const { res } = await run(req);
    assert.equal(res.status, 413);
    assert.ok(sent < 8, 'stopped reading early');
  });
});
