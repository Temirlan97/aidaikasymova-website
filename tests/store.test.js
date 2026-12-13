import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  countryFromTimeZone, countryFromLanguages, guessStore, storeView, storeLabel, TIME_ZONES,
} from '../site/js/lib/store.js';
import { BOOK, STORES, COUNTRY_TO_STORE } from '../site/js/data/book.js';

describe('countryFromTimeZone', () => {
  test('maps known zones', () => {
    assert.equal(countryFromTimeZone('Europe/London'), 'GB');
    assert.equal(countryFromTimeZone('America/Toronto'), 'CA');
    assert.equal(countryFromTimeZone('Asia/Tokyo'), 'JP');
  });
  test('maps every Australian zone and US sub-zones by prefix', () => {
    assert.equal(countryFromTimeZone('Australia/Perth'), 'AU');
    assert.equal(countryFromTimeZone('America/Indiana/Indianapolis'), 'US');
    assert.equal(countryFromTimeZone('America/Kentucky/Louisville'), 'US');
  });
  test('unknown, empty or non-string zones give no country', () => {
    assert.equal(countryFromTimeZone('Asia/Bishkek'), '');
    assert.equal(countryFromTimeZone(''), '');
    assert.equal(countryFromTimeZone(undefined), '');
    assert.equal(countryFromTimeZone(42), '');
  });
});

describe('countryFromLanguages', () => {
  test('uses the first language that has a region', () => {
    assert.equal(countryFromLanguages(['fr', 'de-AT', 'en-US']), 'AT');
  });
  test('is case-insensitive about the region', () => {
    assert.equal(countryFromLanguages(['en-gb']), 'GB');
  });
  test('no regions or bad input → empty', () => {
    assert.equal(countryFromLanguages(['en', 'fr']), '');
    assert.equal(countryFromLanguages(undefined), '');
    assert.equal(countryFromLanguages([null, 3]), '');
  });
});

describe('guessStore', () => {
  const guess = (hints) => guessStore(hints, STORES, COUNTRY_TO_STORE);

  test('a saved choice wins', () => {
    assert.equal(guess({ saved: 'jp', timeZone: 'Europe/London' }), 'jp');
  });
  test('an invalid saved choice is ignored', () => {
    assert.equal(guess({ saved: 'xx', timeZone: 'Europe/London' }), 'uk');
    assert.equal(guess({ saved: '__proto__', timeZone: 'Europe/Berlin' }), 'de');
  });
  test('time zone beats language (language is often en-US everywhere)', () => {
    assert.equal(guess({ timeZone: 'Europe/Paris', languages: ['en-US'] }), 'fr');
  });
  test('falls back to language when the zone is unknown', () => {
    assert.equal(guess({ timeZone: 'Asia/Bishkek', languages: ['de-CH'] }), 'de');
  });
  test('countries without their own store go to the nearest one', () => {
    assert.equal(guess({ timeZone: 'Europe/Dublin' }), 'uk');
    assert.equal(guess({ timeZone: 'Pacific/Auckland' }), 'au');
    assert.equal(guess({ timeZone: 'Europe/Oslo' }), 'de');
  });
  test('everyone else goes to amazon.com', () => {
    assert.equal(guess({ timeZone: 'Asia/Bishkek', languages: ['ky'] }), 'us');
    assert.equal(guess({}), 'us');
    assert.equal(guessStore(undefined, STORES, COUNTRY_TO_STORE), 'us');
  });
});

describe('storeView', () => {
  test('UK shows real formatted prices and buy links', () => {
    const v = storeView('uk', BOOK, STORES);
    assert.equal(v.formats.hardcover.price, '£19.99');
    assert.equal(v.formats.paperback.price, '£12.99');
    assert.equal(v.formats.kindle.price, '£3.99');
    assert.equal(v.formats.hardcover.isPrice, true);
    assert.equal(v.formats.hardcover.href, 'https://www.amazon.co.uk/dp/B0HT5RNZ9Y');
    assert.equal(v.formats.kindle.button, 'Buy on Amazon.co.uk');
    assert.match(v.note, /United Kingdom prices in GBP/);
  });
  test('stores without a price show a gentle "see it" link instead', () => {
    const v = storeView('us', BOOK, STORES);
    assert.equal(v.formats.paperback.isPrice, false);
    assert.equal(v.formats.paperback.price, 'Price on Amazon');
    assert.equal(v.formats.paperback.button, 'See it on Amazon.com');
    assert.equal(v.formats.paperback.href, 'https://www.amazon.com/dp/B0HTB5RH4Y');
  });
  test('formats not sold in a store are hidden', () => {
    const v = storeView('in', BOOK, STORES);
    assert.equal(v.formats.hardcover.hidden, true);
    assert.equal(v.formats.paperback.hidden, true);
    assert.equal(v.formats.kindle.hidden, false);
  });
  test('formats prices in the local currency and style', () => {
    const book = { asin: { kindle: 'K1' }, prices: { de: { kindle: 4.99 }, jp: { kindle: 500 } } };
    assert.match(storeView('de', book, STORES).formats.kindle.price, /4,99\s?€/);
    assert.match(storeView('jp', book, STORES).formats.kindle.price, /500/);
  });
  test('ignores non-finite prices', () => {
    const book = { asin: { kindle: 'K1' }, prices: { uk: { kindle: Number.NaN } } };
    assert.equal(storeView('uk', book, STORES).formats.kindle.isPrice, false);
  });
  test('unknown store id falls back to the US store', () => {
    const v = storeView('zz', BOOK, STORES);
    assert.match(v.formats.kindle.href, /^https:\/\/www\.amazon\.com\//);
  });
  test('ASINs are URL-encoded', () => {
    const book = { asin: { kindle: 'A B/C' }, prices: {} };
    assert.equal(storeView('uk', book, STORES).formats.kindle.href, 'https://www.amazon.co.uk/dp/A%20B%2FC');
  });
});

describe('book data integrity', () => {
  test('every priced store exists and every country maps to a real store', () => {
    for (const id of Object.keys(BOOK.prices)) assert.ok(STORES[id], `prices for unknown store ${id}`);
    for (const [c, id] of Object.entries(COUNTRY_TO_STORE)) assert.ok(STORES[id], `${c} → unknown store ${id}`);
  });
  test('every store has prices for every format (number, null or false)', () => {
    for (const id of Object.keys(STORES)) {
      for (const f of Object.keys(BOOK.asin)) {
        const p = BOOK.prices[id]?.[f];
        assert.ok(p === null || p === false || (typeof p === 'number' && p > 0), `${id}.${f} = ${p}`);
      }
    }
  });
  test('every store has a valid currency and locale', () => {
    for (const s of Object.values(STORES)) {
      assert.doesNotThrow(() => new Intl.NumberFormat(s.locale, { style: 'currency', currency: s.currency }));
      assert.match(s.domain, /^amazon\.[a-z.]+$/);
    }
  });
  test('every mapped time zone points to a country that has a store', () => {
    for (const [tz, c] of Object.entries(TIME_ZONES)) assert.ok(COUNTRY_TO_STORE[c], `${tz} → ${c} has no store`);
  });
  test('storeLabel capitalises Amazon', () => {
    assert.equal(storeLabel('amazon.co.jp'), 'Amazon.co.jp');
  });
});
