// Abertura: duas mãos em caracteres se aproximam, encostam e a tela se abre ao meio.
// Arte: detalhe de "A Criação de Adão", Michelangelo (domínio público).
const RAMP = '.:-=+*%$#@', NOISE = '01<>/{}[]=+*;$_';
const GLYPHS = RAMP + NOISE;
const SRC = { w: 1500, h: 230, split: 833, L: [828, 124], R: [839, 111] };
const APPROACH = 2.1, TOUCH = 0.34, OPEN = 0.95;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

export function playIntro({ onOpen, onDone }) {
  const root = document.documentElement, el = document.getElementById('intro');
  const canvas = el.querySelector('canvas'), label = el.querySelector('span'), ctx = canvas.getContext('2d');
  let W, H, dpr, cw, ch, cells = [], atlas, phase = 'approach', t = 0, last = 0, pct = -1, opened = false, over = false;
  const art = new Image();

  function buildAtlas() {
    atlas = document.createElement('canvas');
    atlas.width = Math.ceil(cw * dpr) * GLYPHS.length; atlas.height = Math.ceil(ch * dpr);
    const a = atlas.getContext('2d'), step = atlas.width / GLYPHS.length;
    a.fillStyle = '#fff'; a.textAlign = 'center'; a.textBaseline = 'middle';
    a.font = `700 ${ch * dpr * 0.98}px ui-monospace, Consolas, Menlo, monospace`;
    [...GLYPHS].forEach((g, i) => a.fillText(g, (i + 0.5) * step, atlas.height / 2));
  }

  function layout() {
    W = innerWidth; H = innerHeight; dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    cw = W < 700 ? 4 : 5; ch = W < 700 ? 6.5 : 8;
    buildAtlas();
    const s = Math.max(W * 0.5 / 700, 0.5), my = H * 0.46;
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = Math.ceil(H);
    const c = tmp.getContext('2d', { willReadFrequently: true });
    c.fillRect(0, 0, W, H); c.imageSmoothingQuality = 'high';
    const put = (sx, sw, tip, x) => c.drawImage(art, sx, 0, sw, SRC.h, x + (sx - tip[0]) * s, my - tip[1] * s, sw * s, SRC.h * s);
    put(0, SRC.split, SRC.L, W / 2 - 1); put(SRC.split, SRC.w - SRC.split, SRC.R, W / 2 + 1);
    const d = c.getImageData(0, 0, W, tmp.height).data;
    cells = []; let low = my;
    for (let y = 0; y < H - ch; y += ch) for (let x = 0; x < W - cw; x += cw) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += d[((Math.floor(y + ch * (k < 2 ? 0.25 : 0.75)) * W) + Math.floor(x + cw * (k % 2 ? 0.75 : 0.25))) * 4];
      const b = sum / 1020;
      if (b < 0.05) continue;
      const side = x + cw / 2 < W / 2 ? -1 : 1, far = Math.min(1, Math.abs(x - W / 2) / (W / 2)), a = Math.random() * 6.28;
      cells.push({ x, y, b, side, delay: (1 - far) * 0.95 + Math.random() * 0.25, dx: Math.cos(a), dy: Math.sin(a), g: Math.floor(Math.random() * NOISE.length) });
      if (b > 0.15) low = Math.max(low, y);
    }
    label.style.top = Math.min(H - 60, low + 44) + 'px';
  }

  function finish() {
    if (over) return;
    over = true;
    removeEventListener('resize', layout); removeEventListener('keydown', skip); el.removeEventListener('pointerdown', skip);
    if (!opened) { opened = true; onOpen(); }
    el.remove(); root.classList.remove('loading'); onDone();
  }
  function open() { phase = 'open'; t = 0; el.classList.add('opening'); }
  function skip() { if (phase !== 'open') open(); }

  function draw() {
    const mid = W / 2;
    let apart = 0, slide = 0, spark = 0;
    if (phase === 'approach') apart = W * 0.3 * Math.pow(1 - clamp(t / APPROACH), 2.2);
    if (phase === 'touch') spark = Math.sin(clamp(t / TOUCH) * Math.PI / 2);
    if (phase === 'open') { const p = clamp(t / OPEN); slide = (mid + 90) * (p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2); spark = Math.max(0, 1 - t / 0.35); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#080808'; ctx.fillRect(-slide, 0, mid + 0.5, H); ctx.fillRect(mid + slide, 0, mid + 1, H);
    const step = atlas.width / GLYPHS.length, age = phase === 'approach' ? t : 9;
    for (const c of cells) {
      const v = clamp((age - c.delay) / 0.4);
      if (!v) continue;
      const x = c.x + c.side * (apart + slide) + c.dx * (1 - v) * 16, y = c.y + c.dy * (1 - v) * 16;
      if (x < -cw || x > W) continue;
      let g;
      if (v < 0.9 || Math.random() < 0.006) { if (Math.random() < 0.35) c.g = Math.floor(Math.random() * NOISE.length); g = RAMP.length + c.g; }
      else g = Math.floor(clamp(c.b ** 1.2 + (Math.random() - 0.5) * 0.05) * (RAMP.length - 0.01));
      let a = 0.16 + c.b * 1.05;
      if (spark) a += spark * Math.exp(-((c.x - mid) ** 2 + (c.y - H * 0.46) ** 2) / 5200);
      ctx.globalAlpha = Math.min(1, a) * v;
      ctx.drawImage(atlas, g * step, 0, step, atlas.height, x, y, cw, ch);
    }
    if (spark > 0.01) {
      const y = H * 0.46, r = 30 + spark * 110, glow = ctx.createRadialGradient(mid, y, 0, mid, y, r);
      glow.addColorStop(0, `rgba(255,255,255,${0.95 * spark})`); glow.addColorStop(0.12, `rgba(255,255,255,${0.35 * spark})`); glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = glow; ctx.fillRect(mid - r, y - r, r * 2, r * 2);
    }
  }

  function frame(now) {
    if (over) return;
    const dt = Math.min(0.25, (now - (last || now)) / 1000); last = now; t += dt;
    if (phase === 'approach') {
      const p = Math.round(clamp(t / APPROACH) * 100);
      if (p !== pct) label.textContent = (pct = p) + '%';
      if (t >= APPROACH) { phase = 'touch'; t = 0; }
    } else if (phase === 'touch' && t >= TOUCH) open();
    else if (phase === 'open') {
      if (!opened && t > OPEN * 0.4) { opened = true; onOpen(); }
      if (t >= OPEN) return finish();
    }
    draw(); el.classList.add('live'); requestAnimationFrame(frame);
  }

  art.onload = () => { layout(); addEventListener('resize', layout); addEventListener('keydown', skip); el.addEventListener('pointerdown', skip); requestAnimationFrame(frame); };
  art.onerror = finish;
  art.src = './hands.webp';
}
