/**
 * Cloudflare Pages Function: POST /api/contact
 *
 * Receives the website contact form as JSON, checks it, and forwards it to the
 * author's inbox through Resend. All responses are small JSON objects.
 *
 * Environment (see .dev.vars.example):
 *   RESEND_API_KEY        required  Resend API key
 *   CONTACT_TO_EMAIL      required  recipient(s), comma-separated
 *   CONTACT_FROM_EMAIL    optional  verified sender, e.g. "Website <hello@example.com>"
 *   TURNSTILE_SECRET_KEY  optional  enables Cloudflare Turnstile verification
 *   ALLOWED_ORIGINS       optional  extra allowed Origin values, comma-separated
 *
 * Privacy: nothing the visitor typed is ever logged; only short error codes.
 */
import { validateContact, looksLikeBot } from '../../site/js/lib/contact-validation.js';

/** Largest accepted request body, in bytes. */
// Generous: 5000 non-Latin characters can be ~15 KB of UTF-8, plus a Turnstile token.
export const MAX_BODY_BYTES = 64 * 1024;
export const RESEND_URL = 'https://api.resend.com/emails';
export const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DEFAULT_FROM = 'Website <onboarding@resend.dev>';

/**
 * Build a JSON response with the standard headers.
 * @param {number} status
 * @param {unknown} body
 * @param {Record<string, string>} [extraHeaders]
 * @returns {Response}
 */
export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

/**
 * Escape text for safe inclusion in HTML.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Split a comma-separated env value into trimmed, non-empty items.
 * @param {string | undefined} value
 * @returns {string[]}
 */
export function splitList(value) {
  return String(value ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** @param {Request} request */
function isJsonRequest(request) {
  const type = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase();
  return type === 'application/json';
}

/**
 * Is the Origin header (if any) the site itself or an explicitly allowed one?
 * Requests without an Origin header (e.g. same-origin from some clients) pass.
 * @param {Request} request
 * @param {Record<string, string | undefined>} env
 */
export function isOriginAllowed(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return true;
  const allowed = new Set([new URL(request.url).origin, ...splitList(env.ALLOWED_ORIGINS)]);
  return allowed.has(origin);
}

/**
 * Read the body as text, refusing anything larger than MAX_BODY_BYTES.
 * Checks the declared Content-Length first, then streams the body and stops
 * as soon as it passes the limit (so a huge upload is never fully buffered).
 * @param {Request} request
 * @returns {Promise<{ tooLarge: true } | { tooLarge: false, text: string }>}
 */
export async function readBody(request) {
  const declared = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return { tooLarge: true };
  if (!request.body) return { tooLarge: false, text: '' };
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return { tooLarge: true };
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) { bytes.set(c, offset); offset += c.byteLength; }
  return { tooLarge: false, text: new TextDecoder().decode(bytes) };
}

/**
 * Parse text as a JSON object (not an array or primitive).
 * @param {string} text
 * @returns {Record<string, unknown> | null}
 */
export function parseJsonObject(text) {
  try {
    const value = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/**
 * Verify a Turnstile token with Cloudflare.
 * @param {string} secret
 * @param {unknown} token
 * @param {string | null} ip
 * @param {typeof fetch} fetchFn
 * @returns {Promise<boolean>}
 */
export async function verifyTurnstile(secret, token, ip, fetchFn) {
  if (typeof token !== 'string' || !token) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);
  try {
    const res = await fetchFn(TURNSTILE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    });
    if (!res.ok) {
      console.error('contact: turnstile http', res.status);
      return false;
    }
    const data = await res.json();
    return data?.success === true;
  } catch {
    console.error('contact: turnstile_error');
    return false;
  }
}

/**
 * Build the Resend email payload from validated values.
 * @param {{ name: string, email: string, message: string }} value
 * @param {Record<string, string | undefined>} env
 */
export function buildEmail({ name, email, message }, env) {
  const text = `Name: ${name}\nEmail: ${email}\n\n${message}\n`;
  const html =
    `<p><strong>Name:</strong> ${escapeHtml(name)}<br>` +
    `<strong>Email:</strong> ${escapeHtml(email)}</p>` +
    `<p style="white-space:pre-wrap">${escapeHtml(message)}</p>`;
  return {
    from: env.CONTACT_FROM_EMAIL || DEFAULT_FROM,
    to: splitList(env.CONTACT_TO_EMAIL),
    reply_to: email,
    subject: `New message from ${name} via the website`,
    text,
    html,
  };
}

/**
 * Send an email through Resend.
 * @param {object} payload
 * @param {string} apiKey
 * @param {typeof fetch} fetchFn
 * @returns {Promise<boolean>} true when Resend accepted it
 */
export async function sendEmail(payload, apiKey, fetchFn) {
  try {
    const res = await fetchFn(RESEND_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) console.error('contact: resend http', res.status);
    return res.ok;
  } catch {
    console.error('contact: resend_network_error');
    return false;
  }
}

/**
 * Handle a contact form submission. Dependencies are injected for testing.
 * @param {Request} request
 * @param {Record<string, string | undefined>} env
 * @param {{ fetch: typeof fetch }} [deps]
 * @returns {Promise<Response>}
 */
export async function handleContact(request, env = {}, deps = { fetch: globalThis.fetch }) {
  if (!isJsonRequest(request)) return json(415, { ok: false, error: 'unsupported_media_type' });
  // Reject other websites before spending any effort reading their upload.
  if (!isOriginAllowed(request, env)) return json(403, { ok: false, error: 'forbidden' });

  const body = await readBody(request);
  if (body.tooLarge) return json(413, { ok: false, error: 'too_large' });

  const data = parseJsonObject(body.text);
  if (!data) return json(400, { ok: false, error: 'bad_request' });

  // Pretend success so bots learn nothing.
  if (looksLikeBot(data)) return json(200, { ok: true });

  if (env.TURNSTILE_SECRET_KEY) {
    const ip = request.headers.get('CF-Connecting-IP');
    const passed = await verifyTurnstile(env.TURNSTILE_SECRET_KEY, data.turnstileToken, ip, deps.fetch);
    if (!passed) return json(403, { ok: false, error: 'captcha' });
  }

  const result = validateContact(data);
  if (!result.ok) return json(400, { ok: false, error: 'invalid', fields: result.errors });

  if (!env.RESEND_API_KEY || splitList(env.CONTACT_TO_EMAIL).length === 0) {
    console.error('contact: not_configured');
    return json(500, { ok: false, error: 'not_configured' });
  }

  const sent = await sendEmail(buildEmail(result.value, env), env.RESEND_API_KEY, deps.fetch);
  if (!sent) return json(502, { ok: false, error: 'send_failed' });

  return json(200, { ok: true });
}

/** Pages Functions entry point for POST. */
export const onRequestPost = (context) => handleContact(context.request, context.env);

/** Any other method: 405. Pages prefers onRequestPost for POST. */
export const onRequest = () => json(405, { ok: false, error: 'method_not_allowed' }, { Allow: 'POST' });
