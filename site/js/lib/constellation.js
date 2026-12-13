/** Layout and state for the "ten stars, ten tales" constellation. */

export const ROMAN = Object.freeze(['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']);

/**
 * Star positions in percent of the container.
 * Wide screens: a wave from left to right. Narrow screens: a zig-zag downwards.
 * @param {number} count
 * @param {boolean} narrow
 * @returns {{ x: number, y: number }[]}
 */
export function starPositions(count, narrow) {
  const span = Math.max(1, count - 1);
  return Array.from({ length: count }, (_, i) => (narrow
    ? { x: 50 + 34 * Math.sin(i * 1.15 + 0.5), y: 6 + i * (88 / span) }
    : { x: 6 + i * (88 / span), y: 50 + 34 * Math.sin(i * 0.95 + 0.4) }));
}

/**
 * Which connecting lines are drawn: line i joins star i and i+1,
 * and shows once both are lit.
 * @param {boolean[]} lit
 */
export const linesOn = (lit) => lit.slice(0, -1).map((on, i) => on && lit[i + 1]);

export const litCount = (lit) => lit.filter(Boolean).length;
