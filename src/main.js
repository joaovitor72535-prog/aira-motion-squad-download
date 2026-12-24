import { createEyes } from './eyes.js';
import { playIntro } from './intro.js';

const $ = (s) => document.querySelector(s);
const root = document.documentElement, reduce = matchMedia('(prefers-reduced-motion: reduce)');
const eyesBox = $('.eyes'), eyesCanvas = $('.eyes canvas'), title = $('h1'), tag = $('.tag'), panel = $('.download-panel');
const video = $('.crew-video'), pauseButton = $('.scene-pause');
let paused = reduce.matches, ready = !root.classList.contains('loading'), started = 0, eyesVisible = true;

let eyes = null;
try { eyes = createEyes(eyesCanvas); eyesBox.classList.add('is-3d'); } catch (e) { console.warn('3D indisponível, usando a imagem da marca.', e); }

/* ---------- mouse ou toque ---------- */
const mouse = { x: -9999, y: -9999, on: false, until: Infinity };
addEventListener('pointermove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true; mouse.until = e.pointerType === 'mouse' ? Infinity : performance.now() + 1800; }, { passive: true });
document.addEventListener('pointerleave', () => { mouse.on = false; });
addEventListener('pointerdown', (e) => {
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = true;
  if (e.pointerType !== 'mouse') mouse.until = performance.now() + 1800;
  if (!paused) ripple(e.clientX, e.clientY, 0.8);
}, { passive: true });
eyesCanvas.addEventListener('click', () => { if (!paused) { eyes?.spin(); eyes?.blink(0, 1.0); } });

/* ---------- fundo pontilhado ---------- */
const bg = $('.dots-bg'), bctx = bg.getContext('2d'), GAP = 13;
let BW, BH, ripples = [];
function ripple(x, y, power = 1) { ripples.push({ x, y, t: 0, power }); if (ripples.length > 5) ripples.shift(); }
function sizeBg() {
  const d = Math.min(devicePixelRatio || 1, 2);
  BW = innerWidth; BH = innerHeight; bg.width = BW * d; bg.height = BH * d; bctx.setTransform(d, 0, 0, d, 0, 0);
}
function drawBg(time) {
  bctx.clearRect(0, 0, BW, BH); bctx.fillStyle = '#fff';
  const offset = -(scrollY % GAP);
  for (let y = offset + GAP / 2; y < BH + GAP; y += GAP) for (let x = (BW % GAP) / 2; x < BW; x += GAP) {
    const ex = (x - BW / 2) / (BW * 0.62), ey = (y - BH * 0.3) / (BH * 0.78), mask = 1 - (ex * ex + ey * ey);
    let a = mask > 0 ? mask * (0.17 + 0.09 * Math.sin(x * 0.011 + time * 0.8 + Math.sin(y * 0.013 - time * 0.5) * 2)) : 0, px = x, py = y, r = 1.3;
    if (mouse.on) {
      const dx = x - mouse.x, dy = y - mouse.y, d2 = dx * dx + dy * dy;
      if (d2 < 25600) { const d = Math.sqrt(d2) || 1, f = (1 - d / 160) ** 2; px += dx / d * f * 15; py += dy / d * f * 15; a += f * 0.6; r += f * 1.3; }
    }
    for (const w of ripples) {
      const dx = x - w.x, dy = y - w.y, d = Math.sqrt(dx * dx + dy * dy) || 1, q = (d - w.t * 760) / 75;
      if (q > -2 && q < 2) { const f = Math.exp(-q * q) * Math.max(0, 1 - w.t / 1.5) * w.power; px += dx / d * f * 14; py += dy / d * f * 14; a += f * 0.6; r += f * 1.2; }
    }
    if (a < 0.02) continue;
    bctx.globalAlpha = Math.min(0.9, a); bctx.fillRect(px - r / 2, py - r / 2, r, r);
  }
}

/* ---------- título: cada letra reage ---------- */
const letters = [];
title.querySelectorAll('.word').forEach((word) => {
  const text = word.textContent; word.textContent = '';
  for (const c of text) { const s = document.createElement('span'); s.className = 'letter'; s.textContent = c; word.append(s); letters.push({ el: s, p: 0, cx: 0, cy: 0 }); }
});
let titleSize = 80;
function measure() {
  titleSize = parseFloat(getComputedStyle(title).fontSize);
  for (const l of letters) { l.el.style.cssText = ''; l.shape = 0; }
  for (const l of letters) { const r = l.el.getBoundingClientRect(); l.cx = r.left + r.width / 2; l.cy = r.top + r.height / 2 + scrollY; }
}
function drawTitle(dt, time) {
  const size = titleSize, reach = size * 2.4, age = time - started;
  const head = (age - 1.6) % 5.2 * 9 - 2; // onda que passa pelas letras a cada 5 segundos
  letters.forEach((l, i) => {
    const dx = mouse.x - l.cx, dy = mouse.y + scrollY - l.cy, d = Math.hypot(dx, dy * 1.25);
    const near = mouse.on ? Math.max(0, 1 - d / reach) ** 1.4 : 0;
    l.p += (near - l.p) * (1 - Math.exp(-dt * 11));
    const wave = age > 1.6 ? Math.exp(-((i - head) ** 2) / 3.2) : 0, k = Math.max(l.p, wave * 0.7);
    const inn = 1 - Math.pow(1 - Math.min(1, Math.max(0, (age - 0.12 - i * 0.035) / 0.7)), 4);
    const idle = Math.sin(time * 1.5 + i * 0.55) * 0.018;
    l.el.style.opacity = inn;
    // só 21 formas da fonte: criar uma variação nova por quadro pesa no navegador
    const shape = Math.round(k * 20);
    if (shape !== l.shape) { l.shape = shape; l.el.style.fontVariationSettings = `"wdth" ${94 + shape * 1.55}, "wght" ${790 + shape * 5.5}`; }
    l.el.style.transform = `translateY(${(-0.17 * k + idle + (1 - inn) * 0.7).toFixed(3)}em) rotateX(${((1 - inn) * -85 + l.p * Math.max(-1, Math.min(1, -dy / size)) * 24).toFixed(1)}deg) rotateY(${(l.p * Math.max(-1, Math.min(1, dx / size)) * 30).toFixed(1)}deg)`;
    const depth = (0.055 * k).toFixed(3);
    l.el.style.textShadow = k > 0.03 ? `0 ${depth}em 0 #8a8a8a, 0 ${(depth * 2).toFixed(3)}em 0 #4a4a4a` : '';
  });
}

/* ---------- frase: decodifica ao abrir e ao passar o mouse ---------- */
const tagText = tag.textContent, CODE = '01<>/{}[]=+*;$_#%';
const tagView = document.createElement('span'); tagView.setAttribute('aria-hidden', 'true');
const tagRead = document.createElement('span'); tagRead.className = 'sr'; tagRead.textContent = tagText;
tag.replaceChildren(tagRead, tagView); tagView.textContent = tagText;
let tagT = 9;
function drawTag(dt) {
  if (tagT > 2) return;
  tagT += dt;
  const n = tagT > 2 ? tagText.length : Math.floor(tagT * 42);
  tagView.textContent = [...tagText].map((c, i) => i < n || c === ' ' ? c : i < n + 9 ? CODE[Math.floor(Math.random() * CODE.length)] : '\u00a0').join('');
}
tag.addEventListener('pointerenter', () => { if (!paused && tagT > 1.2) tagT = 0; });

/* ---------- painel inclina com o mouse ---------- */
const tilt = { x: 0, y: 0 };
function drawPanel(dt) {
  const r = panel.getBoundingClientRect(), inside = mouse.on && mouse.until === Infinity && mouse.x > r.left && mouse.x < r.right && mouse.y > r.top && mouse.y < r.bottom;
  const nx = inside ? (mouse.x - r.left) / r.width - 0.5 : 0, ny = inside ? (mouse.y - r.top) / r.height - 0.5 : 0, e = 1 - Math.exp(-dt * 7);
  tilt.x += (-ny * 7 - tilt.x) * e; tilt.y += (nx * 9 - tilt.y) * e;
  panel.style.transform = `perspective(1100px) rotateX(${tilt.x.toFixed(2)}deg) rotateY(${tilt.y.toFixed(2)}deg)`;
  panel.style.setProperty('--mx', mouse.x - r.left + 'px'); panel.style.setProperty('--my', mouse.y - r.top + 'px');
  panel.style.setProperty('--lit', mouse.on ? 1 : 0);
}

/* ---------- ciclo ---------- */
let last = 0, clock = 0, running = false, pace = 16, tick = 0; // pace: tempo médio por quadro; em computador lento o fundo desenha menos
function drawEyes(dt) {
  if (!eyes || !eyesVisible) return;
  const r = eyesCanvas.getBoundingClientRect(), dx = mouse.x - r.left - r.width / 2, dy = mouse.y - r.top - r.height / 2;
  const soft = (v, s) => Math.max(-1, Math.min(1, v / s));
  eyes.update(dt, mouse.on ? { x: soft(dx, innerWidth * 0.36), y: soft(dy, innerHeight * 0.45) } : null, mouse.on && Math.abs(dx) < r.width * 0.36 && Math.abs(dy) < r.height * 0.36);
}
function frame(now) {
  if (paused) { running = false; return; }
  const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; clock += dt;
  if (dt) pace += (dt * 1000 - pace) * 0.05;
  tick++;
  if (now > mouse.until) { mouse.on = false; mouse.until = Infinity; }
  if (ready) {
    for (const w of ripples) w.t += dt;
    ripples = ripples.filter((w) => w.t < 1.5);
    if (pace < 23 || tick % (pace < 34 ? 2 : 3) === 0) drawBg(clock);
    drawEyes(dt); drawTitle(dt, clock); drawTag(dt); drawPanel(dt);
  }
  requestAnimationFrame(frame);
}
function start() { if (!running && !paused) { running = true; last = 0; requestAnimationFrame(frame); } }
function still() { // quadro parado para quem pausou ou pediu menos movimento
  mouse.on = false; ripples = []; letters.forEach((l) => { l.p = 0; l.shape = 0; l.el.style.cssText = ''; });
  panel.style.transform = ''; panel.style.setProperty('--lit', 0); tagView.textContent = tagText; tagT = 9;
  drawBg(clock); drawEyes(0);
}
function setPaused(v) {
  paused = v;
  pauseButton.setAttribute('aria-pressed', v); pauseButton.setAttribute('aria-label', v ? 'Continuar animações' : 'Pausar animações');
  pauseButton.firstElementChild.textContent = v ? '\u25B6\uFE0E' : '\u2161';
  if (v) { video.pause(); still(); } else { video.play().catch(() => {}); start(); }
}
function reveal() {
  ready = true; started = clock; tagT = -0.5; tagView.textContent = '\u00a0'; root.classList.add('shown');
  eyes?.enter();
  const r = eyesCanvas.getBoundingClientRect(); ripple(r.left + r.width / 2, r.top + r.height / 2, 1.3);
}
function resize() { sizeBg(); eyes?.resize(); measure(); if (paused) still(); }

new IntersectionObserver(([e]) => { eyesVisible = e.isIntersecting; }).observe(eyesCanvas);
addEventListener('resize', resize);
addEventListener('scroll', () => { if (paused) drawBg(clock); }, { passive: true });
document.fonts?.ready.then(measure);
pauseButton.addEventListener('click', () => setPaused(!paused));
reduce.addEventListener('change', () => { pauseButton.hidden = reduce.matches; setPaused(reduce.matches); });

window.airaReady = true;
resize();
pauseButton.hidden = reduce.matches;
setPaused(reduce.matches);
if (ready) root.classList.add('shown'); else playIntro({ onOpen: reveal, onDone() {} });
