/**
 * Picking the visitor's Amazon store and describing what to show for it.
 * Pure functions: the browser passes in time zone, languages and saved choice.
 */

/** Time zone → ISO country, for the stores we care about. */
export const TIME_ZONES = Object.freeze({
  'Europe/London': 'GB', 'Europe/Dublin': 'IE', 'Europe/Berlin': 'DE', 'Europe/Vienna': 'AT', 'Europe/Zurich': 'CH',
  'Europe/Paris': 'FR', 'Europe/Madrid': 'ES', 'Atlantic/Canary': 'ES', 'Europe/Lisbon': 'PT', 'Europe/Rome': 'IT',
  'Europe/Amsterdam': 'NL', 'Europe/Brussels': 'BE', 'Europe/Warsaw': 'PL', 'Europe/Stockholm': 'SE',
  'Europe/Helsinki': 'FI', 'Europe/Oslo': 'NO', 'Europe/Copenhagen': 'DK', 'Europe/Prague': 'CZ',
  'Europe/Luxembourg': 'LU', 'Europe/Malta': 'MT', 'Asia/Tokyo': 'JP', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN',
  'America/Sao_Paulo': 'BR', 'America/Fortaleza': 'BR', 'America/Recife': 'BR', 'America/Manaus': 'BR',
  'America/Bahia': 'BR', 'America/Belem': 'BR',
  'America/Mexico_City': 'MX', 'America/Cancun': 'MX', 'America/Tijuana': 'MX', 'America/Monterrey': 'MX',
  'America/Merida': 'MX', 'America/Chihuahua': 'MX', 'America/Bahia_Banderas': 'MX',
  'America/Toronto': 'CA', 'America/Vancouver': 'CA', 'America/Edmonton': 'CA', 'America/Winnipeg': 'CA',
  'America/Halifax': 'CA', 'America/St_Johns': 'CA', 'America/Regina': 'CA', 'America/Montreal': 'CA',
  'America/Moncton': 'CA', 'America/Whitehorse': 'CA',
  'America/New_York': 'US', 'America/Chicago': 'US', 'America/Denver': 'US', 'America/Los_Angeles': 'US',
  'America/Phoenix': 'US', 'America/Anchorage': 'US', 'Pacific/Honolulu': 'US', 'America/Detroit': 'US',
  'America/Boise': 'US', 'Pacific/Auckland': 'NZ', 'Pacific/Chatham': 'NZ',
});

/** @param {string} tz IANA time zone, e.g. "Europe/London" */
export function countryFromTimeZone(tz) {
  if (typeof tz !== 'string' || !tz) return '';
  if (TIME_ZONES[tz]) return TIME_ZONES[tz];
  if (tz.startsWith('Australia/')) return 'AU';
  if (/^America\/(Indiana|Kentucky|North_Dakota)\//.test(tz)) return 'US';
  return '';
}

/** @param {readonly string[]} languages e.g. navigator.languages ["en-GB", "en"] */
export function countryFromLanguages(languages) {
  const list = Array.isArray(languages) ? languages : [];
  const tagged = list.find((l) => typeof l === 'string' && /-[a-z]{2}$/i.test(l));
  return tagged ? tagged.slice(-2).toUpperCase() : '';
}

/**
 * Best guess at the visitor's store. A saved choice wins, then time zone
 * (most reliable: language is often "en-US" everywhere), then language.
 * @param {{ saved?: string|null, timeZone?: string, languages?: readonly string[] }} hints
 * @param {Record<string, object>} stores
 * @param {Record<string, string>} countryToStore
 */
export function guessStore({ saved, timeZone, languages } = {}, stores, countryToStore) {
  if (saved && Object.hasOwn(stores, saved)) return saved;
  const country = countryFromTimeZone(timeZone) || countryFromLanguages(languages);
  const id = countryToStore[country];
  return id && Object.hasOwn(stores, id) ? id : 'us';
}

/** "amazon.co.uk" → "Amazon.co.uk" */
export const storeLabel = (domain) => domain.replace(/^amazon/, 'Amazon');

/**
 * Everything the price cards need for one store.
 * @returns {{ note: string, formats: Record<string, { hidden: boolean, href: string, price: string, isPrice: boolean, button: string }> }}
 */
export function storeView(storeId, book, stores) {
  const store = stores[storeId] || stores.us;
  const prices = book.prices[storeId] || {};
  const label = storeLabel(store.domain);
  const fmt = new Intl.NumberFormat(store.locale, { style: 'currency', currency: store.currency });
  const formats = {};
  for (const [format, asin] of Object.entries(book.asin)) {
    const price = prices[format];
    const isPrice = typeof price === 'number' && Number.isFinite(price);
    formats[format] = {
      hidden: price === false,
      href: `https://www.${store.domain}/dp/${encodeURIComponent(asin)}`,
      price: isPrice ? fmt.format(price) : 'Price on Amazon',
      isPrice,
      button: isPrice ? `Buy on ${label}` : `See it on ${label}`,
    };
  }
  return {
    note: `Showing ${store.name} prices in ${store.currency}. Prices are set by ${label} and may change.`,
    formats,
  };
}
