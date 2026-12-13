/* =====================================================================
   THE BOOK: prices, stores and tales. Edit this file when prices change.

   Where to find the real prices: sign in at kdp.amazon.com → Bookshelf →
   on each format (Hardcover, Paperback, Kindle) click "…" → "Edit pricing".
   That page lists the list price for every Amazon store. Copy them below.

   • Leave a price as null and the site shows "See it on Amazon" instead.
   • Set a format to false if it is NOT sold in that store (the card hides).
   • Amazon uses the same ASIN (product code) in every store for KDP books.
   ===================================================================== */

export const BOOK = Object.freeze({
  title: 'Tales of the Moon',
  asin: {
    hardcover: 'B0HT5RNZ9Y',
    paperback: 'B0HTB5RH4Y',
    kindle: 'B0H7NX2TDX',
  },

  // store id → prices in that store's own currency
  prices: {
    uk: { hardcover: 19.99, paperback: 12.99, kindle: 3.99 }, // checked on Amazon.co.uk, 13 Dec 2026
    us: { hardcover: null, paperback: null, kindle: null },
    de: { hardcover: null, paperback: null, kindle: null },
    fr: { hardcover: null, paperback: null, kindle: null },
    es: { hardcover: null, paperback: null, kindle: null },
    it: { hardcover: null, paperback: null, kindle: null },
    nl: { hardcover: null, paperback: null, kindle: null },
    pl: { hardcover: null, paperback: null, kindle: false }, // no Kindle store in Poland
    se: { hardcover: null, paperback: null, kindle: false }, // no Kindle store in Sweden
    be: { hardcover: null, paperback: null, kindle: false }, // no Kindle store in Belgium
    ca: { hardcover: null, paperback: null, kindle: null },
    au: { hardcover: null, paperback: null, kindle: null }, // if KDP lists no hardcover price here, set hardcover: false
    jp: { hardcover: null, paperback: null, kindle: null },
    in: { hardcover: false, paperback: false, kindle: null }, // Kindle only in India
    br: { hardcover: false, paperback: false, kindle: null }, // Kindle only in Brazil
    mx: { hardcover: false, paperback: false, kindle: null }, // Kindle only in Mexico
  },
});

/** Amazon stores: domain, currency, and how numbers are written there. */
export const STORES = Object.freeze({
  us: { name: 'United States', flag: '🇺🇸', domain: 'amazon.com', currency: 'USD', locale: 'en-US' },
  uk: { name: 'United Kingdom', flag: '🇬🇧', domain: 'amazon.co.uk', currency: 'GBP', locale: 'en-GB' },
  de: { name: 'Deutschland', flag: '🇩🇪', domain: 'amazon.de', currency: 'EUR', locale: 'de-DE' },
  fr: { name: 'France', flag: '🇫🇷', domain: 'amazon.fr', currency: 'EUR', locale: 'fr-FR' },
  es: { name: 'España', flag: '🇪🇸', domain: 'amazon.es', currency: 'EUR', locale: 'es-ES' },
  it: { name: 'Italia', flag: '🇮🇹', domain: 'amazon.it', currency: 'EUR', locale: 'it-IT' },
  nl: { name: 'Nederland', flag: '🇳🇱', domain: 'amazon.nl', currency: 'EUR', locale: 'nl-NL' },
  be: { name: 'Belgique', flag: '🇧🇪', domain: 'amazon.com.be', currency: 'EUR', locale: 'fr-BE' },
  pl: { name: 'Polska', flag: '🇵🇱', domain: 'amazon.pl', currency: 'PLN', locale: 'pl-PL' },
  se: { name: 'Sverige', flag: '🇸🇪', domain: 'amazon.se', currency: 'SEK', locale: 'sv-SE' },
  ca: { name: 'Canada', flag: '🇨🇦', domain: 'amazon.ca', currency: 'CAD', locale: 'en-CA' },
  au: { name: 'Australia', flag: '🇦🇺', domain: 'amazon.com.au', currency: 'AUD', locale: 'en-AU' },
  jp: { name: '日本', flag: '🇯🇵', domain: 'amazon.co.jp', currency: 'JPY', locale: 'ja-JP' },
  in: { name: 'India', flag: '🇮🇳', domain: 'amazon.in', currency: 'INR', locale: 'en-IN' },
  br: { name: 'Brasil', flag: '🇧🇷', domain: 'amazon.com.br', currency: 'BRL', locale: 'pt-BR' },
  mx: { name: 'México', flag: '🇲🇽', domain: 'amazon.com.mx', currency: 'MXN', locale: 'es-MX' },
});

/** Which store each visitor's country shops at (anything not listed → amazon.com). */
export const COUNTRY_TO_STORE = Object.freeze({
  US: 'us', GB: 'uk', IE: 'uk', IM: 'uk', JE: 'uk', GG: 'uk', GI: 'uk',
  DE: 'de', AT: 'de', CH: 'de', LI: 'de', LU: 'de', CZ: 'de', DK: 'de', FI: 'de', NO: 'de',
  FR: 'fr', MC: 'fr', ES: 'es', AD: 'es', PT: 'es', IT: 'it', SM: 'it', VA: 'it', MT: 'it',
  NL: 'nl', BE: 'be', PL: 'pl', SE: 'se',
  CA: 'ca', AU: 'au', NZ: 'au', JP: 'jp', IN: 'in', BR: 'br', MX: 'mx',
});

/** The ten tales, in reading order: [title, one-line teaser]. */
export const TALES = Object.freeze([
  ['The Invisible Key', 'A key no eye can see, and the hearts it gently opens.'],
  ['Tiny Nelly', 'She is small and unlike anyone else, and that is exactly her strength.'],
  ['The Pawn’s Path', 'Proof that even the smallest piece on the board can achieve great deeds.'],
  ['The Starry Mess-Up', 'When the heavens fall into a muddle, an unsure genius saves the sky.'],
  ['The Power of a Slow Step', 'Not every journey is a race. Slow steps lead to true wisdom.'],
  ['The Five Fingers of Unity', 'Each one different, each one essential, all for the common good.'],
  ['The Rainbow of Wishes', 'Where even greed can soften and give way to friendship.'],
  ['Journey Through the Ashes', 'Fly with the Phoenix and learn that falling is only part of the journey.'],
  ['The Quiet Nectar', 'A sweet lesson in seeing the true value of simple things.'],
  ['Everything in Its Own Time', 'Every stage of life is beautiful in its own way.'],
]);

/** Little wisdoms the Moon whispers when touched. */
export const MOON_LINES = Object.freeze([
  'Psst… what truly matters is always within you.',
  'Even the smallest can do great deeds.',
  'Falling is just part of the journey.',
  'Your difference is your greatest strength.',
  'Slow steps lead to true wisdom.',
  'Every stage of life is beautiful in its own way.',
  'Look for the value in simple things.',
  'Together, everyone is essential.',
]);
