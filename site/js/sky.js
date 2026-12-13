/**
 * The living night sky: one canvas, sprite-based so it stays light on phones.
 * Twinkling stars with scroll parallax, shooting stars, stardust bursts,
 * stars visitors place, and the "wand" magic that follows the mouse or finger.
 */
import { clamp, rand } from './lib/math.js';
import { parseSavedStars, serializeStars, STORAGE_KEY, MAX_SAVED_STARS } from './lib/saved-stars.js';

const WAND_RADIUS = 150;
const PLACED_DEPTH = 0.18; // parallax depth of visitor-placed stars

function glowSprite(inner, outer) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, '#fff');
  gr.addColorStop(0.12, inner);
  gr.addColorStop(0.35, outer);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function sparkleSprite(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  const halo = g.createRadialGradient(0, 0, 0, 0, 0, 20);
  halo.addColorStop(0, color); halo.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = halo; g.fillRect(-32, -32, 64, 64);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, 30);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.25, color); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 ? 4.5 : 30;
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath(); g.fill();
  return c;
}

/**
 * @param {{ canvas: HTMLCanvasElement, reduce: boolean, fine: boolean, storage?: Storage|null }} opts
 */
export function createSky({ canvas, reduce, fine, storage = null }) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, DPR = 1, scrollY = window.scrollY;
  let stars = [], raf = 0, nextShoot = 0;
  const shooting = [], dust = [], sparks = [], mine = [], trail = [], near = [];
  const ptr = { x: -999, y: -999, tx: -999, ty: -999, on: false, fade: 0, last: 0, moved: 0 };

  const SPR_COOL = glowSprite('rgba(235,235,255,.95)', 'rgba(170,180,255,.18)');
  const SPR_WARM = glowSprite('rgba(255,240,200,.95)', 'rgba(242,212,143,.22)');
  const SPR_ICE = glowSprite('rgba(210,240,255,.95)', 'rgba(174,224,255,.2)');
  const SPARKS = [
    sparkleSprite('rgba(255,226,160,.95)'), sparkleSprite('rgba(190,230,255,.95)'),
    sparkleSprite('rgba(255,196,228,.9)'), sparkleSprite('rgba(208,192,255,.95)'),
  ];

  /* ---------------- stars ---------------- */
  function seed() {
    const n = Math.round(clamp((W * H) / 3000, 140, 460));
    stars = [];
    for (let i = 0; i < n; i++) {
      const layer = Math.random();
      const d = layer < 0.6 ? 0.06 : layer < 0.9 ? 0.14 : 0.28;
      const big = Math.random() < 0.05;
      stars.push({
        x: Math.random(), y: Math.random(), d,
        r: (0.5 + d * 3.2) * rand(0.6, 1.2) * (big ? 2 : 1),
        p: rand(0, 6.28), s: rand(0.4, 2), a: rand(0.35, 0.95),
        spr: Math.random() < 0.14 ? SPR_WARM : Math.random() < 0.2 ? SPR_ICE : SPR_COOL,
        glint: big,
      });
    }
  }

  function resize() {
    const w = innerWidth, h = innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * DPR);
    canvas.height = Math.round(h * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    const reseed = !stars.length || Math.abs(w - W) > 60; // ignore mobile URL-bar height jitter
    W = w; H = h;
    if (reseed) seed();
    if (reduce) draw(0);
  }

  const wrapY = (y) => ((y % H) + H) % H;

  function drawGlint(x, y, len, alpha) {
    ctx.globalAlpha = alpha * 0.7;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
    ctx.moveTo(x, y - len); ctx.lineTo(x, y + len);
    ctx.stroke();
  }

  /* ---------------- particles ---------------- */
  function addSpark(x, y, o = {}) {
    if (reduce || sparks.length > 260) return;
    const a = o.angle ?? rand(0, Math.PI * 2), v = o.speed ?? rand(0.2, 1.4);
    sparks.push({
      x, y, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v + (o.vy || 0),
      rot: rand(0, Math.PI), vr: rand(-0.06, 0.06), life: 0, max: Math.round(rand(40, 85)),
      size: o.size ?? rand(7, 18), spr: SPARKS[(Math.random() * SPARKS.length) | 0], tw: rand(0.2, 0.5),
    });
  }

  function shootingStar(fromX, fromY) {
    if (reduce) return;
    const ang = rand(0.35, 0.65) * (Math.random() < 0.5 ? 1 : -1);
    const dir = ang > 0 ? 1 : -1;
    const speed = rand(9, 15) * Math.min(1, W / 900 + 0.4);
    shooting.push({
      x: fromX ?? (dir > 0 ? rand(0, W * 0.6) : rand(W * 0.4, W)),
      y: fromY ?? rand(0, H * 0.45),
      vx: Math.cos(Math.abs(ang)) * speed * dir,
      vy: Math.sin(Math.abs(ang)) * speed,
      life: 0, max: Math.round(rand(45, 70)), tail: rand(7, 11),
    });
  }

  /**
   * Stardust + sparkles bursting from a point (or a box w×h around it).
   * @param {{ w?: number, h?: number, speed?: number, up?: boolean, big?: boolean }} opts
   */
  function burst(x, y, n = 18, opts = {}) {
    if (reduce) return;
    const jx = () => rand(-(opts.w || 0) / 2, (opts.w || 0) / 2);
    const jy = () => rand(-(opts.h || 0) / 2, (opts.h || 0) / 2);
    for (let i = 0; i < n / 2; i++) {
      addSpark(x + jx(), y + jy(), opts.up ? { angle: rand(-2.4, -0.7), speed: rand(1, 2.6) } : { speed: rand(0.8, 3) });
    }
    for (let i = 0; i < n && dust.length < 400; i++) {
      const a = rand(0, Math.PI * 2), v = rand(0.5, opts.speed || 3);
      dust.push({
        x: x + jx(), y: y + jy(),
        vx: opts.up ? rand(-0.6, 0.6) : Math.cos(a) * v,
        vy: opts.up ? rand(-3.2, -1.2) : Math.sin(a) * v,
        g: opts.up ? -0.02 : 0.015,
        r: rand(5, opts.big ? 16 : 11), a: rand(0.6, 1),
        life: 0, max: Math.round(rand(40, opts.up ? 110 : 75)),
        spr: Math.random() < 0.6 ? SPR_WARM : SPR_ICE,
      });
    }
  }

  /** Sparkles flying off the edges of an element (hover delight). */
  function shimmerAround(el) {
    const r = el.getBoundingClientRect();
    const n = Math.round(clamp((r.width + r.height) / 18, 6, 16));
    for (let i = 0; i < n; i++) {
      const side = (Math.random() * 4) | 0;
      const x = side === 0 ? r.left : side === 1 ? r.right : rand(r.left, r.right);
      const y = side === 2 ? r.top : side === 3 ? r.bottom : rand(r.top, r.bottom);
      const ang = Math.atan2(y - (r.top + r.height / 2), x - (r.left + r.width / 2));
      addSpark(x, y, { angle: ang, speed: rand(0.4, 1.6), size: rand(6, 13) });
    }
  }

  /* ---------------- visitor-placed stars ---------------- */
  try {
    parseSavedStars(storage?.getItem(STORAGE_KEY)).forEach((s) => mine.push({ ...s, born: -9999, p: rand(0, 6.28) }));
  } catch { /* storage blocked: the sky just forgets */ }

  function placeStar(clientX, clientY, wish = false) {
    mine.push({ x: clientX / W, y: (clientY + scrollY * PLACED_DEPTH) / H, wish, born: performance.now(), p: rand(0, 6.28) });
    if (mine.length > MAX_SAVED_STARS) mine.shift();
    try { storage?.setItem(STORAGE_KEY, serializeStars(mine)); } catch { /* quota / private mode */ }
    burst(clientX, clientY, wish ? 34 : 16, { big: wish });
    if (reduce) draw(0);
  }

  /* ---------------- the wand ---------------- */
  function moveWand(x, y) {
    if (reduce) return;
    if (!ptr.on || ptr.fade < 0.05) { ptr.x = ptr.tx = x; ptr.y = ptr.ty = y; trail.length = 0; }
    ptr.moved += Math.hypot(x - ptr.tx, y - ptr.ty) || 0;
    ptr.tx = x; ptr.ty = y; ptr.on = true; ptr.last = performance.now();
  }
  const wandAway = () => { ptr.on = false; };

  /* ---------------- drawing ---------------- */
  function drawStars(t) {
    near.length = 0;
    for (const s of stars) {
      const x = s.x * W;
      const y = wrapY(s.y * H - scrollY * s.d);
      const tw = reduce ? 1 : 0.6 + 0.4 * Math.sin(t * 0.001 * s.s + s.p);
      let a = s.a * tw;
      let sz = s.r * 8;
      if (ptr.fade > 0.02) { // stars wake up near the wand
        const dx = x - ptr.x, dy = y - ptr.y, d2 = dx * dx + dy * dy;
        if (d2 < WAND_RADIUS * WAND_RADIUS) {
          const k = (1 - Math.sqrt(d2) / WAND_RADIUS) * ptr.fade;
          a = Math.min(1, a + k * 0.9);
          sz *= 1 + k * 1.6;
          near.push({ x, y, k });
        }
      }
      ctx.globalAlpha = a;
      ctx.drawImage(s.spr, x - sz / 2, y - sz / 2, sz, sz);
      if (s.glint) drawGlint(x, y, sz * 0.9 * tw, a);
    }
  }

  function drawWandConstellation() {
    if (!near.length) return;
    near.sort((p, q) => q.k - p.k);
    const count = Math.min(7, near.length);
    ctx.strokeStyle = '#fff4d6';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < count; i++) {
      const p = near[i];
      ctx.globalAlpha = p.k * 0.5;
      ctx.beginPath(); ctx.moveTo(ptr.x, ptr.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      if (i + 1 < count) {
        const q = near[i + 1];
        ctx.globalAlpha = Math.min(p.k, q.k) * 0.3;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke();
      }
      drawGlint(p.x, p.y, 4 + p.k * 9, p.k);
    }
  }

  function drawPlaced(t) {
    for (const m of mine) {
      const x = m.x * W;
      const y = wrapY(m.y * H - scrollY * PLACED_DEPTH);
      const age = reduce ? 9999 : t - m.born;
      const grow = clamp(age / 900, 0, 1);
      const tw = reduce ? 1 : 0.75 + 0.25 * Math.sin(t * 0.002 + m.p);
      const sz = (m.wish ? 30 : 20) * (0.3 + 0.7 * grow) * tw;
      ctx.globalAlpha = 0.95;
      ctx.drawImage(m.wish ? SPR_WARM : SPR_ICE, x - sz / 2, y - sz / 2, sz, sz);
      drawGlint(x, y, sz * 0.75, 0.9 * grow);
      if (age < 1200) { // birth ring
        const k = age / 1200;
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = m.wish ? '#f2d48f' : '#aee0ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(x, y, 6 + k * 46, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawShootingStars() {
    for (let i = shooting.length - 1; i >= 0; i--) {
      const s = shooting[i];
      s.x += s.vx; s.y += s.vy; s.life++;
      const alpha = Math.sin(Math.PI * (s.life / s.max));
      const tx = s.x - s.vx * s.tail, ty = s.y - s.vy * s.tail;
      const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
      g.addColorStop(0, `rgba(255,250,235,${alpha})`);
      g.addColorStop(1, 'rgba(203,188,255,0)');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.globalAlpha = alpha;
      ctx.drawImage(SPR_WARM, s.x - 9, s.y - 9, 18, 18);
      if (s.life >= s.max) shooting.splice(i, 1);
    }
  }

  function drawDust() {
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.x += p.vx; p.y += p.vy; p.vy += p.g; p.vx *= 0.985; p.life++;
      const k = p.life / p.max;
      ctx.globalAlpha = (1 - k) * p.a;
      const sz = p.r * (1 - k * 0.5);
      ctx.drawImage(p.spr, p.x - sz / 2, p.y - sz / 2, sz, sz);
      if (p.life >= p.max) dust.splice(i, 1);
    }
  }

  function drawWand(t, now) {
    if (ptr.fade <= 0.02 || reduce) { trail.length = 0; return; }
    // Comet ribbon
    trail.push({ x: ptr.x, y: ptr.y });
    if (trail.length > 22) trail.shift();
    ctx.lineCap = 'round';
    for (let i = 1; i < trail.length; i++) {
      const k = i / trail.length;
      ctx.globalAlpha = k * k * 0.55 * ptr.fade;
      ctx.strokeStyle = k > 0.6 ? '#fff4d6' : k > 0.3 ? '#f2d48f' : '#cbbcff';
      ctx.lineWidth = 0.5 + k * 4.5;
      ctx.beginPath(); ctx.moveTo(trail[i - 1].x, trail[i - 1].y); ctx.lineTo(trail[i].x, trail[i].y); ctx.stroke();
    }
    ctx.lineCap = 'butt';
    // Sparkles shed by movement: faster movement, more sparkles
    const n = Math.min(5, ptr.moved / 9);
    ptr.moved = 0;
    for (let i = 0; i < n; i++) {
      if (Math.random() < n / (i + 1)) addSpark(ptr.x + rand(-6, 6), ptr.y + rand(-6, 6), { speed: rand(0.1, 0.9), vy: 0.35 });
    }
    // Resting wand: fairy lights circle it
    const idle = clamp((now - ptr.last - 500) / 800, 0, 1) * ptr.fade;
    if (idle > 0.01) {
      for (let i = 0; i < 3; i++) {
        const ang = t * 0.0032 + (i * Math.PI * 2) / 3;
        const rr = 20 + 4 * Math.sin(t * 0.004 + i);
        ctx.globalAlpha = idle * 0.9;
        ctx.drawImage(SPARKS[i], ptr.x + Math.cos(ang) * rr - 7, ptr.y + Math.sin(ang) * rr * 0.75 - 7, 14, 14);
      }
    }
    // Soft moonlight around the wand
    ctx.globalAlpha = 0.16 * ptr.fade;
    ctx.drawImage(SPR_WARM, ptr.x - 60, ptr.y - 60, 120, 120);
    ctx.globalAlpha = 0.5 * ptr.fade;
    ctx.drawImage(SPR_COOL, ptr.x - 10, ptr.y - 10, 20, 20);
  }

  function drawSparks() {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.x += s.vx; s.y += s.vy; s.vx *= 0.97; s.vy = s.vy * 0.97 + 0.015; s.rot += s.vr; s.life++;
      const k = s.life / s.max;
      ctx.globalAlpha = (1 - k) * (0.55 + 0.45 * Math.sin(s.life * s.tw));
      const sz = s.size * (k < 0.15 ? k / 0.15 : 1 - k * 0.4);
      const c = Math.cos(s.rot) * DPR, sn = Math.sin(s.rot) * DPR;
      ctx.setTransform(c, sn, -sn, c, s.x * DPR, s.y * DPR); // cheaper than save/rotate/restore
      ctx.drawImage(s.spr, -sz / 2, -sz / 2, sz, sz);
      if (s.life >= s.max) sparks.splice(i, 1);
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  function draw(t) {
    const now = performance.now();
    // Ease the wand toward the pointer; fade in while moving, dim when idle, out when gone
    if (ptr.on) { ptr.x += (ptr.tx - ptr.x) * 0.35; ptr.y += (ptr.ty - ptr.y) * 0.35; }
    const target = ptr.on ? (now - ptr.last < 2500 ? 1 : 0.35) : 0;
    ptr.fade += (target - ptr.fade) * 0.06;

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    drawStars(t);
    drawWandConstellation();
    drawPlaced(t);
    drawShootingStars();
    drawDust();
    drawWand(t, now);
    drawSparks();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (!reduce && t > nextShoot) {
      shootingStar();
      nextShoot = t + rand(4500, 11000);
    }
  }

  const loop = (t) => { draw(t); raf = requestAnimationFrame(loop); };

  /* ---------------- wiring ---------------- */
  resize();
  addEventListener('resize', resize, { passive: true });
  if (!reduce) {
    raf = requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(loop);
    });

    addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') moveWand(e.clientX, e.clientY); }, { passive: true });
    document.documentElement.addEventListener('pointerleave', wandAway);
    addEventListener('blur', wandAway);
    // Touch: keep the magic alive even while the finger scrolls the page
    addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      ptr.moved = 0;
      moveWand(t.clientX, t.clientY);
    }, { passive: true });
    addEventListener('touchmove', (e) => { const t = e.touches[0]; moveWand(t.clientX, t.clientY); }, { passive: true });
    const touchEnd = (e) => { if (!e.touches.length) wandAway(); };
    addEventListener('touchend', touchEnd, { passive: true });
    addEventListener('touchcancel', touchEnd, { passive: true });

    if (fine) {
      document.addEventListener('pointerover', (e) => {
        const el = e.target.closest('.btn, .cstar, .moon, .card-icon, .float-buy, .orb');
        if (el && !el.contains(e.relatedTarget)) shimmerAround(el);
      });
    }
  }

  return {
    burst,
    shootingStar,
    placeStar,
    /** Keep the parallax in sync; call on scroll. */
    setScroll(y) { scrollY = y; if (reduce) draw(0); },
    get width() { return W; },
    get height() { return H; },
  };
}
