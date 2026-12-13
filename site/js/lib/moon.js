import { clamp, smoothstep } from './math.js';

export const MOON_RADIUS = 40;

/**
 * SVG path for the lit part of a waxing moon centred on (0, 0).
 * The right half is always lit; the terminator is an ellipse whose width
 * shrinks to a line at half moon and grows back out to a full disc.
 * @param {number} f fraction lit, 0 (new) … 1 (full)
 */
export function moonPath(f, r = MOON_RADIUS) {
  const lit = clamp(Number.isFinite(f) ? f : 0, 0.02, 1);
  const rx = Math.abs(1 - 2 * lit) * r;
  const sweep = lit < 0.5 ? 0 : 1; // crescent bulges right, gibbous bulges left
  return `M0 ${-r} A${r} ${r} 0 0 1 0 ${r} A${rx.toFixed(2)} ${r} 0 0 ${sweep} 0 ${-r}Z`;
}

/**
 * How full the moon is for a scroll position: a sliver at the top of the page,
 * full at the bottom.
 * @param {number} progress 0 … 1
 */
export const phaseForProgress = (progress) => 0.1 + 0.9 * smoothstep(progress);

/** Scroll progress 0 … 1, safe for pages shorter than the window. */
export const scrollProgress = (scrollY, scrollHeight, viewportHeight) =>
  clamp(scrollY / Math.max(1, scrollHeight - viewportHeight), 0, 1);
