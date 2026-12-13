/**
 * Stars visitors place in the sky are remembered in localStorage as a compact
 * list of [x, y, isWish]. Anything stored there could be stale or tampered
 * with, so parsing is defensive.
 */

export const STORAGE_KEY = 'totm-sky-v1';
export const MAX_SAVED_STARS = 60;

const isUnit = (n) => typeof n === 'number' && Number.isFinite(n) && n >= -0.5 && n <= 10;

/**
 * @param {string|null} raw value from localStorage
 * @returns {{ x: number, y: number, wish: boolean }[]}
 */
export function parseSavedStars(raw, max = MAX_SAVED_STARS) {
  if (typeof raw !== 'string' || !raw) return [];
  let data;
  try { data = JSON.parse(raw); } catch { return []; }
  if (!Array.isArray(data)) return [];
  return data
    .filter((s) => Array.isArray(s) && isUnit(s[0]) && isUnit(s[1]))
    .slice(-max)
    .map(([x, y, w]) => ({ x, y, wish: w === 1 || w === true }));
}

/**
 * @param {{ x: number, y: number, wish?: boolean }[]} stars
 * @returns {string}
 */
export function serializeStars(stars, max = MAX_SAVED_STARS) {
  return JSON.stringify(stars.slice(-max).map((s) => [+s.x.toFixed(4), +s.y.toFixed(4), s.wish ? 1 : 0]));
}
