/**
 * Contact form rules, shared by the browser (instant feedback) and the
 * server function (the real gatekeeper). Pure functions, no DOM.
 */

export const LIMITS = Object.freeze({
  name: 100,
  email: 254,
  messageMin: 10,
  message: 5000,
  /** Humans take a few seconds to write; bots submit instantly. */
  minFillMs: 2500,
});

// Practical check: plain local part @ dotted hostname with a letters-only TLD.
// No spaces, commas or angle brackets (Resend would reject those anyway).
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const asString = (v) => (typeof v === 'string' ? v : '');
/** Length in characters as people count them (an emoji is 1, not 2). */
export const charCount = (s) => [...s].length;

/**
 * Normalise and validate a contact submission.
 * @param {Record<string, unknown>} input
 * @returns {{ ok: boolean, errors: Record<string, string>, value: { name: string, email: string, message: string } }}
 */
export function validateContact(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  // Names and emails end up in email headers: no newlines or control characters.
  const name = asString(src.name).replace(CONTROL, '').replace(/\s+/g, ' ').trim();
  // Inner spaces are left in so they fail the format check rather than being silently removed.
  const email = asString(src.email).replace(CONTROL, '').trim();
  // Messages keep their line breaks, lose other control characters.
  const message = asString(src.message).replace(CONTROL, '').replace(/\r\n?/g, '\n').trim();

  const errors = {};
  if (!name) errors.name = 'required';
  else if (charCount(name) > LIMITS.name) errors.name = 'too_long';

  if (!email) errors.email = 'required';
  else if (email.length > LIMITS.email) errors.email = 'too_long';
  else if (!EMAIL_RE.test(email)) errors.email = 'invalid';

  if (!message) errors.message = 'required';
  else if (charCount(message) < LIMITS.messageMin) errors.message = 'too_short';
  else if (charCount(message) > LIMITS.message) errors.message = 'too_long';

  return { ok: Object.keys(errors).length === 0, errors, value: { name, email, message } };
}

/**
 * Cheap bot signals: the hidden "website" field was filled in, or the form
 * was submitted faster than a person could type.
 * @param {{ website?: unknown, elapsedMs?: unknown }} input
 */
export function looksLikeBot(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  if (asString(src.website).trim() !== '') return true;
  const elapsed = Number(src.elapsedMs);
  return !Number.isFinite(elapsed) || elapsed < LIMITS.minFillMs;
}

/** Friendly wording for each error code, shown under the field. */
export const ERROR_TEXT = Object.freeze({
  name: { required: 'Please tell us your name.', too_long: `Please keep your name under ${LIMITS.name} characters.` },
  email: {
    required: 'We need an email address to write back to you.',
    invalid: 'That email address doesn’t look quite right.',
    too_long: 'That email address is too long.',
  },
  message: {
    required: 'Your message is empty.',
    too_short: `Please write at least ${LIMITS.messageMin} characters.`,
    too_long: `Please keep your message under ${LIMITS.message} characters.`,
  },
});
