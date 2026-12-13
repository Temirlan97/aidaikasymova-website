import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { moonPath, phaseForProgress, scrollProgress, MOON_RADIUS } from '../site/js/lib/moon.js';
import { starPositions, linesOn, litCount, ROMAN } from '../site/js/lib/constellation.js';
import { clamp, rand, smoothstep } from '../site/js/lib/math.js';
import { parseSavedStars, serializeStars, MAX_SAVED_STARS } from '../site/js/lib/saved-stars.js';
import { TALES, MOON_LINES } from '../site/js/data/book.js';

describe('math', () => {
  test('clamp', () => {
    assert.equal(clamp(5, 0, 1), 1);
    assert.equal(clamp(-5, 0, 1), 0);
    assert.equal(clamp(0.4, 0, 1), 0.4);
  });
  test('rand stays in range and is injectable', () => {
    assert.equal(rand(2, 4, () => 0), 2);
    assert.equal(rand(2, 4, () => 0.5), 3);
    for (let i = 0; i < 100; i++) { const r = rand(1, 2); assert.ok(r >= 1 && r < 2); }
  });
  test('smoothstep eases and clamps', () => {
    assert.equal(smoothstep(0), 0);
    assert.equal(smoothstep(1), 1);
    assert.equal(smoothstep(0.5), 0.5);
    assert.equal(smoothstep(2), 1);
    assert.equal(smoothstep(-1), 0);
  });
});

describe('moon', () => {
  const terminator = (d) => d.match(/A([\d.]+) [\d.]+ 0 0 (\d) 0 -40Z$/);

  test('full moon: terminator is a full half-circle on the left', () => {
    const [, rx, sweep] = terminator(moonPath(1));
    assert.equal(Number(rx), MOON_RADIUS);
    assert.equal(sweep, '1');
  });
  test('half moon: terminator is a straight line', () => {
    assert.equal(Number(terminator(moonPath(0.5))[1]), 0);
  });
  test('crescent bulges right, gibbous bulges left', () => {
    assert.equal(terminator(moonPath(0.2))[2], '0');
    assert.equal(terminator(moonPath(0.8))[2], '1');
  });
  test('out-of-range or garbage input never produces NaN', () => {
    for (const f of [-1, 0, 2, Number.NaN, undefined, Infinity]) {
      assert.doesNotMatch(moonPath(f), /NaN|Infinity/);
    }
  });
  test('phase grows from a sliver to full as you scroll', () => {
    assert.equal(phaseForProgress(0), 0.1);
    assert.equal(phaseForProgress(1), 1);
    assert.ok(phaseForProgress(0.3) < phaseForProgress(0.6));
  });
  test('scroll progress is safe for short pages', () => {
    assert.equal(scrollProgress(0, 500, 800), 0);
    assert.equal(scrollProgress(500, 1800, 800), 0.5);
    assert.equal(scrollProgress(5000, 1800, 800), 1);
  });
});

describe('constellation', () => {
  test('positions stay inside the container on both layouts', () => {
    for (const narrow of [true, false]) {
      const pos = starPositions(10, narrow);
      assert.equal(pos.length, 10);
      for (const { x, y } of pos) {
        assert.ok(x >= 0 && x <= 100 && y >= 0 && y <= 100, `${x},${y} out of bounds`);
      }
    }
  });
  test('wide layout goes left→right, narrow goes top→bottom', () => {
    const wide = starPositions(10, false), tall = starPositions(10, true);
    for (let i = 1; i < 10; i++) {
      assert.ok(wide[i].x > wide[i - 1].x);
      assert.ok(tall[i].y > tall[i - 1].y);
    }
  });
  test('handles a single star without dividing by zero', () => {
    assert.deepEqual(starPositions(1, false).map((p) => Number.isFinite(p.x)), [true]);
  });
  test('a line lights only when both its stars are lit', () => {
    assert.deepEqual(linesOn([true, true, false, true]), [true, false, false]);
    assert.deepEqual(linesOn([]), []);
  });
  test('counts lit stars', () => {
    assert.equal(litCount([true, false, true]), 2);
  });
  test('there is a numeral for every tale', () => {
    assert.ok(ROMAN.length >= TALES.length);
    assert.equal(TALES.length, 10);
    assert.ok(MOON_LINES.length > 0);
  });
});

describe('saved stars', () => {
  test('round-trips through storage', () => {
    const stars = [{ x: 0.12345678, y: 0.5, wish: true }, { x: 1, y: 0, wish: false }];
    assert.deepEqual(parseSavedStars(serializeStars(stars)), [
      { x: 0.1235, y: 0.5, wish: true },
      { x: 1, y: 0, wish: false },
    ]);
  });
  test('keeps only the most recent stars', () => {
    const many = Array.from({ length: MAX_SAVED_STARS + 10 }, (_, i) => ({ x: i / 100, y: 0.1 }));
    const parsed = parseSavedStars(serializeStars(many, 1000));
    assert.equal(parsed.length, MAX_SAVED_STARS);
    assert.equal(parsed.at(-1).x, (MAX_SAVED_STARS + 9) / 100);
  });
  test('survives corrupted or tampered storage', () => {
    for (const raw of [null, '', 'not json', '{}', '42', '[[1]]', '[["a","b"]]', '[[1e99, 0]]', '[[null, null]]']) {
      assert.deepEqual(parseSavedStars(raw), [], `raw=${raw}`);
    }
  });
  test('drops bad entries but keeps good ones', () => {
    assert.deepEqual(parseSavedStars('[[0.2,0.3,1],"x",[0.4,"y"],[0.5,0.6]]'), [
      { x: 0.2, y: 0.3, wish: true },
      { x: 0.5, y: 0.6, wish: false },
    ]);
  });
});
