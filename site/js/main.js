/* ===================== Tales of the Moon: the magic ===================== */
import { createSky } from './sky.js';
import { initContactForm } from './contact-form.js';
import { BOOK, STORES, COUNTRY_TO_STORE, TALES, MOON_LINES } from './data/book.js';
import { guessStore, storeView } from './lib/store.js';
import { moonPath, phaseForProgress, scrollProgress } from './lib/moon.js';
import { ROMAN, starPositions, linesOn, litCount } from './lib/constellation.js';
import { rand } from './lib/math.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(pointer: fine)').matches;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/** localStorage can throw (privacy modes, disabled storage): never let that break the page. */
const storage = (() => {
  try { const s = window.localStorage; s.getItem('x'); return s; } catch { return null; }
})();
const STORE_KEY = 'totm-store';

/** Restart a CSS animation class on an element. */
function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // force reflow so the animation runs again
  el.classList.add(cls);
}

/* ------------------------------------------------------------------
   1. The sky
------------------------------------------------------------------ */
const sky = createSky({ canvas: $('#sky'), reduce, fine, storage });

/* ------------------------------------------------------------------
   2. Whispers from the Moon
------------------------------------------------------------------ */
const whisperEl = $('#whisper');
let whisperTimer = 0;
function whisper(text, ms = 4200) {
  whisperEl.textContent = text;
  whisperEl.classList.add('show');
  clearTimeout(whisperTimer);
  whisperTimer = setTimeout(() => whisperEl.classList.remove('show'), ms);
}

const moon = $('#moon');
let moonTaps = 0;
moon.addEventListener('click', () => {
  moonTaps++;
  replay(moon, 'pulse');
  const r = moon.getBoundingClientRect();
  sky.burst(r.left + r.width / 2, r.top + r.height / 2, 22);
  whisper(moonTaps === 7
    ? 'Shh… you have found the Moon’s favourite secret: it is always listening. ☾'
    : MOON_LINES[(moonTaps - 1) % MOON_LINES.length]);
  sky.shootingStar();
});

/* ------------------------------------------------------------------
   3. Tap the empty sky to leave a star (remembered between visits)
------------------------------------------------------------------ */
let placedOnce = false;
document.addEventListener('click', (e) => {
  if (e.target.closest('a, button, input, textarea, select, label, form, .card, .tale-card, .constellation, .book, h1, h2, h3, p, blockquote')) return;
  if (String(window.getSelection())) return;
  sky.placeStar(e.clientX, e.clientY);
  if (!placedOnce) {
    placedOnce = true;
    whisper('You lit a star. It will still be here when you come back.');
  }
});

/* ------------------------------------------------------------------
   4. The Moon waxes as you scroll; the floating "Get the book" pill
------------------------------------------------------------------ */
const root = document.documentElement;
const clipPath = $('#moonClipPath');
let ticking = false;
function onScroll() {
  sky.setScroll(window.scrollY);
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const p = scrollProgress(window.scrollY, root.scrollHeight, innerHeight);
    const f = phaseForProgress(p);
    root.style.setProperty('--p', p.toFixed(3));
    clipPath.setAttribute('d', moonPath(f));
    moon.style.setProperty('--f', f.toFixed(3));
  });
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

const floatBuy = $('#floatBuy');
// The pill hides while any of these is on screen (the hero, the prices themselves, forms).
const hiders = new Map([[null, true]]); // hidden until the observers report in
const updatePill = () => floatBuy.classList.toggle('show', [...hiders.values()].every((v) => !v));
['.hero', '#formats', '#contact', '#wish-section', '#taleCard'].forEach((sel) => {
  const el = $(sel);
  if (!el) return;
  new IntersectionObserver(([e]) => {
    hiders.delete(null);
    hiders.set(el, e.isIntersecting);
    updatePill();
  }, { threshold: 0.05 }).observe(el);
});

/* ------------------------------------------------------------------
   5. Hero title: letters drift in like dust settling
------------------------------------------------------------------ */
let delay = 0.25;
$$('[data-split]').forEach((el) => {
  const text = el.textContent;
  el.textContent = '';
  el.setAttribute('aria-hidden', 'true');
  for (const c of text) {
    const s = document.createElement('span');
    s.className = 'ch';
    s.textContent = c === ' ' ? ' ' : c;
    s.style.animationDelay = `${delay.toFixed(2)}s`;
    delay += 0.07;
    el.appendChild(s);
  }
});

/* ------------------------------------------------------------------
   6. The book: tilts toward the pointer, turns over on tap
------------------------------------------------------------------ */
const book = $('#book');
const tilt = $('.book-tilt');
const front = $('.front');
book.addEventListener('click', () => {
  const flipped = book.classList.toggle('flipped');
  book.setAttribute('aria-label', flipped ? 'Turn the book back to the cover' : 'Turn the book over');
  const r = book.getBoundingClientRect();
  sky.burst(r.left + r.width / 2, r.top + r.height / 2, 26, { w: r.width, h: r.height, speed: 2 });
});
if (fine && !reduce) {
  book.addEventListener('pointermove', (e) => {
    const r = book.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    tilt.style.setProperty('--ry', `${x * 22}deg`);
    tilt.style.setProperty('--rx', `${-y * 16}deg`);
    front.style.setProperty('--sheen', `${100 - (x + 0.5) * 100}%`);
  });
  book.addEventListener('pointerleave', () => {
    tilt.style.removeProperty('--ry');
    tilt.style.removeProperty('--rx');
  });
}

/* ------------------------------------------------------------------
   7. Scroll reveals
------------------------------------------------------------------ */
$$('[data-words]').forEach((el) => {
  const words = el.textContent.trim().split(/\s+/);
  el.textContent = '';
  words.forEach((w, i) => {
    const s = document.createElement('span');
    s.className = 'w';
    s.textContent = w;
    s.style.transitionDelay = `${i * 0.07}s`;
    el.append(s, ' ');
  });
});
$$('[data-shimmer]').forEach((el) => {
  const text = el.textContent;
  el.setAttribute('aria-label', text);
  el.textContent = '';
  [...text].forEach((c, i) => {
    const s = document.createElement('span');
    s.className = 'ch';
    s.setAttribute('aria-hidden', 'true');
    s.textContent = c;
    s.style.transitionDelay = `${i * 0.035}s`;
    el.appendChild(s);
  });
});
const revealer = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) { e.target.classList.add('in'); revealer.unobserve(e.target); }
  }
}, { threshold: 0.25, rootMargin: '0px 0px -8% 0px' });
$$('.reveal, [data-words], [data-shimmer]').forEach((el) => revealer.observe(el));

// Moonlight follows the pointer on the price cards
if (fine) {
  $$('.card').forEach((c) => c.addEventListener('pointermove', (e) => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }));
}

/* ------------------------------------------------------------------
   8. The constellation of ten tales
------------------------------------------------------------------ */
const cons = $('#constellation');
const svg = $('.c-lines', cons);
const card = $('#taleCard');
const count = $('#cCount span');
const lit = new Array(TALES.length).fill(false);
const NS = 'http://www.w3.org/2000/svg';
const narrow = matchMedia('(max-width: 760px)');

const starBtns = TALES.map(([title], i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'cstar';
  b.style.setProperty('--d', `${(i * 0.27).toFixed(2)}s`);
  b.setAttribute('aria-label', `Tale ${ROMAN[i]}: ${title}`);
  const core = document.createElement('span'); core.className = 'core';
  const num = document.createElement('span'); num.className = 'num'; num.textContent = ROMAN[i];
  b.append(core, num);
  b.addEventListener('click', () => lightTale(i));
  cons.appendChild(b);
  return b;
});
const hintLines = [], litLines = [];
for (let i = 0; i < TALES.length - 1; i++) {
  const h = document.createElementNS(NS, 'line'); h.setAttribute('class', 'hint');
  const l = document.createElementNS(NS, 'line'); l.setAttribute('pathLength', '1');
  svg.append(h, l); hintLines.push(h); litLines.push(l);
}
// Lines are drawn in real pixels so strokes and dashes stay crisp at any size
function layoutConstellation() {
  const pos = starPositions(TALES.length, narrow.matches);
  const w = cons.clientWidth, h = cons.clientHeight;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  starBtns.forEach((b, i) => { b.style.left = `${pos[i].x}%`; b.style.top = `${pos[i].y}%`; });
  for (let i = 0; i < litLines.length; i++) {
    for (const el of [hintLines[i], litLines[i]]) {
      el.setAttribute('x1', (pos[i].x * w) / 100); el.setAttribute('y1', (pos[i].y * h) / 100);
      el.setAttribute('x2', (pos[i + 1].x * w) / 100); el.setAttribute('y2', (pos[i + 1].y * h) / 100);
    }
  }
}
layoutConstellation();
new ResizeObserver(layoutConstellation).observe(cons);

function showTale(i) {
  const num = document.createElement('p'); num.className = 'tc-num'; num.textContent = ROMAN[i];
  const title = document.createElement('h3'); title.className = 'tc-title'; title.textContent = TALES[i][0];
  const line = document.createElement('p'); line.className = 'tc-line'; line.textContent = TALES[i][1];
  card.replaceChildren(num, title, line);
  replay(card, 'swap');
}

function lightTale(i) {
  const first = !lit[i];
  lit[i] = true;
  starBtns.forEach((b, j) => b.classList.toggle('active', j === i));
  starBtns[i].classList.add('lit');
  linesOn(lit).forEach((on, k) => litLines[k].classList.toggle('on', on));
  showTale(i);

  const r = starBtns[i].getBoundingClientRect();
  sky.burst(r.left + r.width / 2, r.top + r.height / 2, first ? 26 : 10);

  const n = litCount(lit);
  count.textContent = String(n);
  if (first && n === TALES.length) {
    cons.classList.add('complete');
    $('.c-count').textContent = '✦ The whole constellation is awake ✦';
    whisper('You have found all ten tales. The sky is very proud of you. ✦', 5200);
    if (!reduce) for (let k = 0; k < 5; k++) setTimeout(() => sky.shootingStar(), k * 260);
  }
}

/* ------------------------------------------------------------------
   9. Make a wish: the words rise and become a star
------------------------------------------------------------------ */
const wishForm = $('#wishForm');
const wishInput = $('#wishInput');
wishForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const wish = wishInput.value.trim();
  if (!wish) {
    replay(wishForm, 'shake');
    wishInput.focus();
    return;
  }
  wishInput.blur();
  const r = wishInput.getBoundingClientRect();
  sky.burst(r.left + r.width / 2, r.top + r.height / 2, Math.min(90, 20 + wish.length * 2), { up: true, w: r.width * 0.8, h: r.height * 0.5 });
  wishInput.classList.add('sent');
  setTimeout(() => {
    wishInput.value = '';
    wishInput.classList.remove('sent');
    const x = rand(sky.width * 0.15, sky.width * 0.85), y = rand(sky.height * 0.08, sky.height * 0.3);
    sky.placeStar(x, y, true);
    sky.shootingStar(x, y);
    whisper('Your wish is now a star. Look up, it is the golden one. ✦', 5000);
  }, reduce ? 0 : 1300);
});

/* ------------------------------------------------------------------
   10. Local prices: send each visitor to their own Amazon store
       (guessed on the device from time zone + language)
------------------------------------------------------------------ */
const select = $('#storeSelect');
const cardsEl = $('.cards');
const priceNote = $('#priceNote');
Object.entries(STORES).forEach(([id, s]) => select.add(new Option(`${s.name} ${s.flag}`, id)));

let lastSwap = 0;
function applyStore(id, animate) {
  const view = storeView(id, BOOK, STORES);
  select.value = id;
  $$('.card[data-format]').forEach((c) => {
    const f = view.formats[c.dataset.format];
    if (!f) return;
    c.classList.toggle('hidden', f.hidden);
    const priceEl = $('.price', c), buy = $('.buy', c);
    buy.href = f.href;
    buy.textContent = f.button;
    priceEl.textContent = f.price;
    priceEl.classList.toggle('ask', !f.isPrice);
  });
  priceNote.textContent = view.note;
  if (animate && performance.now() - lastSwap > 700) { // debounce keyboard arrowing
    lastSwap = performance.now();
    replay(cardsEl, 'swap');
    const r = select.getBoundingClientRect();
    sky.burst(r.left + r.width / 2, r.top + r.height / 2, 14);
  }
}
select.addEventListener('change', () => {
  try { storage?.setItem(STORE_KEY, select.value); } catch { /* ignore */ }
  applyStore(select.value, true);
});

let timeZone = '';
try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* very old browser */ }
applyStore(guessStore({
  saved: storage?.getItem(STORE_KEY),
  timeZone,
  languages: navigator.languages || [navigator.language],
}, STORES, COUNTRY_TO_STORE), false);

/* ------------------------------------------------------------------
   11. Write to Aidai
------------------------------------------------------------------ */
initContactForm({ form: $('#contactForm'), sky, whisper, reduce });
