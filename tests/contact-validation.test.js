import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { validateContact, looksLikeBot, charCount, LIMITS, ERROR_TEXT } from '../site/js/lib/contact-validation.js';

const GOOD = { name: 'Ada', email: 'ada@example.org', message: 'Hello there, friend.' };

describe('validateContact normalisation', () => {
  test('valid input passes', () => {
    const r = validateContact(GOOD);
    assert.equal(r.ok, true);
    assert.deepEqual(r.errors, {});
    assert.deepEqual(r.value, GOOD);
  });

  test('trims and collapses whitespace in name', () => {
    assert.equal(validateContact({ ...GOOD, name: '  Ada \t  Lovelace  ' }).value.name, 'Ada Lovelace');
  });

  test('CRLF in name is removed (no header injection)', () => {
    const { value } = validateContact({ ...GOOD, name: 'Ada\r\nBcc: x@evil.test' });
    assert.equal(value.name, 'Ada Bcc: x@evil.test');
    assert.ok(!/[\r\n]/.test(value.name));
  });

  test('strips control characters from all fields', () => {
    const { value } = validateContact({
      name: 'A\u0000d\u0007a\u007F',
      email: 'ada\u0001@example.org',
      message: 'Hello\u0000 there\u001B friend',
    });
    assert.equal(value.name, 'Ada');
    assert.equal(value.email, 'ada@example.org');
    assert.equal(value.message, 'Hello there friend');
  });

  test('email is trimmed at the ends', () => {
    assert.equal(validateContact({ ...GOOD, email: '  ada@example.org \n' }).value.email, 'ada@example.org');
  });

  test('email with inner spaces is rejected, not silently squashed', () => {
    const r = validateContact({ ...GOOD, email: 'a da@example.org' });
    assert.equal(r.ok, false);
    assert.equal(r.errors.email, 'invalid');
  });

  test('email with an injected header line is rejected', () => {
    const r = validateContact({ ...GOOD, email: 'ada@example.org\nBcc: x@evil.test' });
    assert.equal(r.errors.email, 'invalid');
  });

  test('message keeps newlines and normalises CRLF/CR', () => {
    const { value } = validateContact({ ...GOOD, message: '  Line one\r\nLine two\rLine three\n\nEnd  ' });
    assert.equal(value.message, 'Line one\nLine two\nLine three\n\nEnd');
  });
});

describe('validateContact error codes', () => {
  test('required for each empty field', () => {
    const r = validateContact({ name: ' ', email: '', message: '\n\n' });
    assert.equal(r.ok, false);
    assert.deepEqual(r.errors, { name: 'required', email: 'required', message: 'required' });
  });

  test('name too_long', () => {
    assert.equal(validateContact({ ...GOOD, name: 'a'.repeat(LIMITS.name + 1) }).errors.name, 'too_long');
  });

  test('email invalid', () => {
    for (const e of ['plain', 'a@b', 'a@b.c', '@example.org', 'a@@example.org', 'a@ex@ample.org']) {
      assert.equal(validateContact({ ...GOOD, email: e }).errors.email, 'invalid', e);
    }
  });

  test('email too_long', () => {
    const email = `${'a'.repeat(LIMITS.email)}@x.org`;
    assert.equal(validateContact({ ...GOOD, email }).errors.email, 'too_long');
  });

  test('message too_short and too_long', () => {
    assert.equal(validateContact({ ...GOOD, message: 'a'.repeat(LIMITS.messageMin - 1) }).errors.message, 'too_short');
    assert.equal(validateContact({ ...GOOD, message: 'a'.repeat(LIMITS.message + 1) }).errors.message, 'too_long');
  });

  test('every error code has friendly text', () => {
    assert.ok(ERROR_TEXT.name.required && ERROR_TEXT.name.too_long);
    assert.ok(ERROR_TEXT.email.required && ERROR_TEXT.email.invalid && ERROR_TEXT.email.too_long);
    assert.ok(ERROR_TEXT.message.required && ERROR_TEXT.message.too_short && ERROR_TEXT.message.too_long);
  });
});

describe('validateContact boundaries', () => {
  test('values exactly at limits are accepted', () => {
    const email = `${'a'.repeat(LIMITS.email - '@example.org'.length)}@example.org`;
    assert.equal(email.length, LIMITS.email);
    const r = validateContact({
      name: 'n'.repeat(LIMITS.name),
      email,
      message: 'm'.repeat(LIMITS.message),
    });
    assert.equal(r.ok, true, JSON.stringify(r.errors));
    assert.equal(validateContact({ ...GOOD, message: 'm'.repeat(LIMITS.messageMin) }).ok, true);
  });

  test('limits are frozen', () => {
    assert.ok(Object.isFrozen(LIMITS));
  });
});

describe('validateContact garbage input', () => {
  for (const input of [undefined, null, 42, 'string', true, [], () => {}]) {
    test(`does not throw on ${Array.isArray(input) ? 'array' : typeof input} ${String(input)}`, () => {
      const r = validateContact(input);
      assert.equal(r.ok, false);
      assert.deepEqual(r.errors, { name: 'required', email: 'required', message: 'required' });
    });
  }

  test('non-string field values are treated as empty', () => {
    const r = validateContact({ name: 123, email: { a: 1 }, message: ['hello world!!'] });
    assert.deepEqual(r.errors, { name: 'required', email: 'required', message: 'required' });
  });
});

describe('looksLikeBot', () => {
  test('honeypot filled', () => {
    assert.equal(looksLikeBot({ website: 'http://x.test', elapsedMs: 10000 }), true);
  });

  test('whitespace-only honeypot is ignored', () => {
    assert.equal(looksLikeBot({ website: '   ', elapsedMs: 10000 }), false);
  });

  test('missing elapsedMs', () => {
    assert.equal(looksLikeBot({ website: '' }), true);
  });

  test('NaN / non-numeric / infinite elapsedMs', () => {
    for (const elapsedMs of [NaN, 'abc', Infinity, undefined]) {
      assert.equal(looksLikeBot({ elapsedMs }), true, String(elapsedMs));
    }
  });

  test('too fast', () => {
    assert.equal(looksLikeBot({ elapsedMs: LIMITS.minFillMs - 1 }), true);
  });

  test('ok at and above minFillMs (numeric strings too)', () => {
    assert.equal(looksLikeBot({ elapsedMs: LIMITS.minFillMs }), false);
    assert.equal(looksLikeBot({ website: '', elapsedMs: String(LIMITS.minFillMs + 1000) }), false);
  });

  test('garbage input', () => {
    for (const input of [undefined, null, 'x', 5]) assert.equal(looksLikeBot(input), true);
  });
});

describe('review fixes', () => {
  test('length limits count characters, not UTF-16 units (emoji = 1)', () => {
    assert.equal(charCount('🌙🌙'), 2);
    assert.equal(validateContact({ ...GOOD, name: '🌙'.repeat(LIMITS.name) }).ok, true);
    assert.equal(validateContact({ ...GOOD, name: '🌙'.repeat(LIMITS.name + 1) }).errors.name, 'too_long');
    assert.equal(validateContact({ ...GOOD, message: '🌙'.repeat(LIMITS.message) }).ok, true);
  });

  test('emails with commas, brackets, quotes or bad hostnames are rejected', () => {
    for (const email of ['a@b.co,x.com', '<a@b.co>', '"a"@b.co', 'a@-b.co', 'a@b-.co', 'a@b..co', 'a@b.c0m', 'a@b']) {
      assert.equal(validateContact({ ...GOOD, email }).errors.email, 'invalid', email);
    }
  });

  test('ordinary real-world emails are accepted', () => {
    for (const email of ['first.last+books@mail.example.co.uk', "o'brien@example.ie", 'x_y-z@sub-domain.example.org']) {
      assert.equal(validateContact({ ...GOOD, email }).ok, true, email);
    }
  });
});
