/** Small math helpers shared across modules. */

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** Random number in [a, b). Pass `random` to make it deterministic in tests. */
export const rand = (a, b, random = Math.random) => a + random() * (b - a);

/** Smoothstep easing on [0, 1]. */
export const smoothstep = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};
