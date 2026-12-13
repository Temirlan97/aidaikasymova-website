/**
 * Browser side of the contact form: talks to /api/contact and turns every
 * possible outcome into one of three plain results the page can show.
 */

export const CONTACT_ENDPOINT = '/api/contact';

/** What visitors see when something goes wrong (never technical). */
export const FAILURE_TEXT = Object.freeze({
  captcha: 'The sky couldn’t confirm you’re human. Please try again.',
  busy: 'Lots of letters are flying right now. Please try again in a minute.',
  offline: 'Your message couldn’t take off. Please check your connection and try again.',
  server: 'Something went wrong on our side. Please try again a little later.',
});

/**
 * @typedef {{ status: 'sent' }
 *   | { status: 'invalid', fields: Record<string, string> }
 *   | { status: 'failed', reason: keyof typeof FAILURE_TEXT }} ContactResult
 */

/**
 * @param {Record<string, unknown>} payload
 * @param {{ fetch?: typeof fetch, endpoint?: string, timeoutMs?: number }} [opts]
 * @returns {Promise<ContactResult>}
 */
export async function sendContact(payload, { fetch: doFetch = globalThis.fetch, endpoint = CONTACT_ENDPOINT, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await doFetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    return { status: 'failed', reason: 'offline' };
  } finally {
    clearTimeout(timer);
  }

  let body = {};
  try { body = await res.json(); } catch { /* non-JSON error page */ }

  if (res.ok && body.ok) return { status: 'sent' };
  if (res.status === 400 && body.error === 'invalid' && body.fields && typeof body.fields === 'object') {
    return { status: 'invalid', fields: body.fields };
  }
  if (res.status === 403 && body.error === 'captcha') return { status: 'failed', reason: 'captcha' };
  if (res.status === 429) return { status: 'failed', reason: 'busy' };
  return { status: 'failed', reason: 'server' };
}
