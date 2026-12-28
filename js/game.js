// Level scene + Step Engine.
// Brush mechanics (erase / lather / paint) use a coverage grid; special mechanics (tap / trace / pluck /
// place / peel / sort / dress / jewels) use their own objects but share progress, stars and hints.
// Two spaces: "tex" = portrait units (config.tex, see SA.Face), "scr" = CSS pixels. The camera (rect) maps tex to scr.
window.SA = window.SA || {};

SA.Game = (function () {
  const C = SA.CONFIG, F = SA.Face, ART = SA.ART, W = C.tex.w, H = C.tex.h, CS = C.cell, CX = F.CX;
  const GW = Math.ceil(W / CS), GH = Math.ceil(H / CS), NC = GW * GH;
  const grid = new Float32Array(NC), target = new Uint8Array(NC);
  const BRUSH = { erase: 1, lather: 1, paint: 1 };
  const CALM = { erase: 1, lather: 1, paint: 1, trace: 1, peel: 1 };
  const DRAG = { place: 1, sort: 1, dress: 1, jewels: 1 }; // things lie on the counter and stay visible while the step wraps up
  const GLITTER = ['#ff6fb0', '#62cfff', '#ffd84d', '#b98aff', '#ffffff', '#7fe8b6', '#ff9d6b'];
  const HAIR_L = ['hairWet', 'tangle', 'hairFoam', 'shine'];
  // paint layers that end up as makeup: layer -> [how it sits on skin, makeup slot]
  const INK = { found: ['found', 'found'], lidL: ['shadow', 'shadow'], cheekL: ['blush', 'blush'], lipstick: ['lips', 'lips'] };
  const FACE_CATS = C.styleCats, WEAR_CATS = ['hairdo', 'top', 'acc'];

  const G = { active: false, frozen: false, phase: 'idle' };
  let L = null, art = null, spots = [], tangles = [], zones = {}, beforeThumb = null;
  let stepIdx = -1, stepId = null, def = null, total = 1, doneCount = 0;
  let st = null, stepStars = [], coinsEarned = 0, fill = null, previewLook = null, trying = null;
  let applied = {}, stepMk = {}, wear = { top: null, acc: [], clip: false }, replay = false, token = 0;
  const view = { w: 1, h: 1, top: 0, bottom: 0 };
  const rect = { x: 0, y: 0, s: 1 }, goal = { x: 0, y: 0, s: 1 }, desk = { y: 0, goal: 0 };
  const ptr = { down: false, id: null, offset: 0, tx: 0, ty: 0, speed: 0, lastMove: 0, ang: 0 };
  const tool = { x: 0, y: 0 }, mood = { kind: 'neutral', t: 0 }, face = { eye: 0, happy: 0, wince: 0, blink: 3, b: 0 };
  let bubble = null, bubbleCd = 0, gentleT = 0, idleSaid = false, clock = 0;

  // ---------- helpers ----------
  const rng = F.rnd, soft = F.soft, rgba = F.rgba;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const toTex = (sx, sy) => [(sx - rect.x) / rect.s, (sy - rect.y) / rect.s];
  const toScr = (tx, ty) => [rect.x + tx * rect.s, rect.y + ty * rect.s];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  const css = (c, a) => 'rgba(' + c.map(v => clamp(Math.round(v), 0, 255)).join(',') + ',' + a + ')';
  const ease = (k) => k * k * (3 - 2 * k);
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 6.2832); }

  // ---------- paint layers: created when first used, returned to the pool when wiped ----------
  let layers = {}, pool = [], cmp = null;
  function layerOf(name) { return layers[name] || (layers[name] = { c: pool.pop() || F.layer(), v: 0, cut: false }); }
  // draw(g) paints on a layer; erasing keeps the soft edge that is already cut in
  function paint(name, draw, erase) {
    const l = layerOf(name), g = l.c.getContext('2d');
    l.v++; if (!erase) l.cut = false;
    g.save(); draw(g); g.restore();
  }
  function clearCanvas(c) { const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, c.width, c.height); g.restore(); }
  function wipe(name) { const l = layers[name]; if (!l) return; clearCanvas(l.c); pool.push(l.c); delete layers[name]; }
  function cutOut(c, zone) { const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(F.mask(zone), 0, 0, c.width, c.height); g.restore(); }
  // moisture shows as light on the raised parts of the face, not as white paint
  let dewC = null;
  function dew() {
    const key = art.id + (art.tied ? 1 : 0); if (dewC && dewC.key === key) return dewC;
    const J = art.J, n = J.nose, z = 0.5; dewC = F.canvas(W * z, H * z); dewC.key = key; const g = dewC.getContext('2d'); g.scale(z, z);
    g.fillStyle = 'rgba(255,255,255,0.13)'; g.fillRect(0, 0, W, H);
    const lit = (x, y, rx, ry, a, k) => soft(g, x, y, rx, ry, a, [[0, 'rgba(255,255,255,' + k + ')'], [0.45, 'rgba(255,255,255,' + k * 0.55 + ')'], [1, 'rgba(255,255,255,0)']]);
    J.cheeks.forEach(([x, y], i) => { const q = i ? 1 : -1; lit(x + q * 16, y - 26, 56, 26, -q * 0.5, 0.95); lit(x - q * 6, y + 26, 46, 34, 0, 0.35); });
    lit(CX, J.brows[0][1] - 46, 88, 34, 0, 0.6); lit(n[0], n[1] - 46, 13, 56, 0, 0.9); lit(n[0], n[1] - 4, 16, 13, 0, 1); lit(CX, J.lips[1] - 13, 18, 8, 0, 0.8); lit(CX, F.pts(J.face).reduce((m, q) => Math.max(m, q[1]), 0) - 36, 38, 18, 0, 0.75);
    return dewC;
  }
  function trim(c, zone, name) { cutOut(c, zone); if (name !== 'glow') return; const g = c.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(dew(), 0, 0, c.width, c.height); g.restore(); }
  function cut(name, zone) { const l = layers[name]; if (l && !l.cut) { trim(l.c, zone, name); l.cut = true; l.zone = zone; l.v++; } }
  const areaOf = (name) => { const l = layers[name]; return F.box(l && l.cut ? l.zone : def && def.zone); }; // nothing of the layer shows outside this box
  // the layer as it should be seen: cut to its zone, with the finishing fill fading in
  function shown(name, fading) {
    const l = layers[name], fin = fading && fill && def.layer === name ? fading : 0;
    if (!l && !fin) return null;
    if (l && l.cut && !fin) return l.c;
    if (!cmp) cmp = { c: F.layer(), key: '' };
    const key = name + '|' + (l ? l.v : 0) + '|' + fin;
    if (cmp.key !== key) {
      const g = cmp.c.getContext('2d'); cmp.key = key; clearCanvas(cmp.c);
      g.save(); const [bx, by, bw, bh] = F.box(def.zone); g.beginPath(); g.rect(bx, by, bw, bh); g.clip(); g.setTransform(1, 0, 0, 1, 0, 0);
      if (l) g.drawImage(l.c, 0, 0);
      if (fin) { g.globalAlpha = fin; g.drawImage(fill, 0, 0); }
      trim(cmp.c, def.zone, name); g.restore();
    }
    return cmp.c;
  }

  // ---------- coverage zones ----------
  function zoneOf(name) {
    name = name || 'face';
    if (zones[name]) return zones[name];
    const z = new Uint8Array(NC), noHair = name === 'body' && art.salon ? zoneOf('hair') : null;
    for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
      const i = gy * GW + gx;
      if (F.inArea(name, (gx + 0.5) * CS, (gy + 0.5) * CS) && !(noHair && noHair[i])) z[i] = 1;
    }
    return (zones[name] = z);
  }
  function forCells(tx, ty, r, fn) {
    const x0 = Math.max(0, Math.floor((tx - r) / CS)), x1 = Math.min(GW - 1, Math.floor((tx + r) / CS));
    const y0 = Math.max(0, Math.floor((ty - r) / CS)), y1 = Math.min(GH - 1, Math.floor((ty + r) / CS));
    const r2 = r * r;
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const dx = (gx + 0.5) * CS - tx, dy = (gy + 0.5) * CS - ty, d2 = dx * dx + dy * dy;
      if (d2 <= r2) fn(gy * GW + gx, Math.sqrt(d2) / r);
    }
  }
  const cellX = (i) => (i % GW + 0.5) * CS, cellY = (i) => (Math.floor(i / GW) + 0.5) * CS;
  // a random place well inside a zone, away from the points in `avoid`
  function randomZonePoint(R, avoid, minD, zname, pad) {
    const z = zoneOf(zname), p = pad == null ? 14 : pad, inside = (x, y) => F.inArea(zname, x, y);
    let last = null;
    for (let k = 0; k < 900; k++) {
      const i = Math.floor(R() * NC); if (!z[i]) continue;
      const x = cellX(i), y = cellY(i); last = last || { x, y };
      if (p && !(inside(x - p, y) && inside(x + p, y) && inside(x, y - p) && inside(x, y + p))) continue;
      if (avoid && avoid.some(q => dist(q.x, q.y, x, y) < minD * (k > 500 ? 0.5 : 1))) continue;
      return { x, y };
    }
    return last || { x: CX, y: 500 };
  }
  function quadPts(a, c, b, step) { // points along a quadratic curve
    const len = dist(a[0], a[1], c[0], c[1]) + dist(c[0], c[1], b[0], b[1]), n = Math.max(2, Math.ceil(len / (step || 6))), out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push({ x: u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y: u * u * a[1] + 2 * u * t * c[1] + t * t * b[1] }); }
    return out;
  }
  // face outline: how far the skin reaches to the left and right at a height, and its top and bottom
  function faceBox() { const p = F.pts(art.J.face), ys = p.map(q => q[1]); return { top: Math.min(...ys), bottom: Math.max(...ys) }; }
  function faceSpan(y) {
    const p = F.pts(art.J.face); let a = CX, b = CX;
    for (let i = 0; i < p.length; i++) {
      const q = p[i], r = p[(i + 1) % p.length]; if ((q[1] > y) === (r[1] > y)) continue;
      const x = q[0] + (y - q[1]) / (r[1] - q[1]) * (r[0] - q[0]); a = Math.min(a, x); b = Math.max(b, x);
    }
    return [a, b];
  }

  // ---------- client mood & speech ----------
  function setMood(kind, dur) {
    if (def && def.tint && G.phase === 'play' && st && st.phase === 'play') kind = 'neutral'; // keep the lips still while painting them
    mood.kind = kind; mood.t = dur;
  }
  function say(textOrKind, life, raw) { bubble = { text: raw ? textOrKind : SA.tReact(textOrKind), t: 0, life: life || 1.8 }; bubbleCd = 2.2; }

  // ---------- dirt ----------
  // wobbly closed blob around a point
  function blob(g, R, x, y, r, rough) {
    const n = 11, p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832, q = r * (1 - rough + R() * rough * 2); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q * 0.9]); }
    g.beginPath(); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (i) g.quadraticCurveTo(a[0], a[1], mx, my); else { const z = p[n - 1]; g.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); g.quadraticCurveTo(a[0], a[1], mx, my); } }
    g.closePath();
  }
  function strokes(g, polys, width, col) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    polys.forEach(p => {
      [[width, col(0.62)], [width * 0.7, col(0.5)]].forEach(([w, c]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); });
      p.forEach((q, i) => { if (i % 2 === 0) spots.push({ x: q.x, y: q.y, r: width / 2 + 9 }); });
    });
  }
  const DIRT = {
    spots(g, R, D) { // mud: splashes with dried edges, cracks and droplets
      const c = D.color, k = (d, a) => css([c[0] + d, c[1] + d, c[2] + d], a);
      while (spots.length < D.count) { const p = randomZonePoint(R, spots, 46); spots.push({ x: p.x, y: p.y, r: 19 + R() * 24 }); }
      spots.forEach(s => {
        for (let i = 0; i < 7; i++) { const a = R() * 6.28, q = s.r * (1 + R() * 0.9); g.fillStyle = k(R() * 16 - 6, 0.85); blob(g, R, s.x + Math.cos(a) * q, s.y + Math.sin(a) * q, 1.5 + R() * 4.2, 0.25); g.fill(); }
        g.save(); g.translate(1.2, 2.2); g.fillStyle = 'rgba(40,20,10,0.22)'; const q0 = rng(s.x * 7 | 0); blob(g, q0, s.x, s.y, s.r * 0.86, 0.2); g.fill(); g.restore();
        const q1 = rng(s.x * 7 | 0); blob(g, q1, s.x, s.y, s.r * 0.86, 0.2);
        const gr = g.createRadialGradient(s.x - s.r * 0.2, s.y - s.r * 0.25, 1, s.x, s.y, s.r); gr.addColorStop(0, k(24, 0.9)); gr.addColorStop(0.7, k(2, 0.93)); gr.addColorStop(1, k(-26, 0.96));
        g.fillStyle = gr; g.fill();
        g.save(); g.clip();
        for (let i = 0; i < 26; i++) { g.fillStyle = R() < 0.5 ? k(34, 0.35) : k(-34, 0.35); circle(g, s.x + (R() - 0.5) * s.r * 1.8, s.y + (R() - 0.5) * s.r * 1.8, 0.7 + R() * 2.2); g.fill(); }
        g.strokeStyle = k(-48, 0.5); g.lineWidth = 0.9; // cracks
        for (let i = 0; i < 4; i++) { let x = s.x + (R() - 0.5) * s.r, y = s.y + (R() - 0.5) * s.r, a = R() * 6.28; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { a += (R() - 0.5) * 1.3; x += Math.cos(a) * s.r * 0.26; y += Math.sin(a) * s.r * 0.26; g.lineTo(x, y); } g.stroke(); }
        soft(g, s.x - s.r * 0.3, s.y - s.r * 0.42, s.r * 0.5, s.r * 0.22, -0.4, [[0, k(74, 0.4)], [1, k(74, 0)]]); g.restore();
        s.r += 5;
      });
    },
    sand(g, R, D) {
      const c = D.color, k = (d, a) => css([c[0] + d, c[1] + d, c[2] + d], a);
      while (spots.length < D.count) { const p = randomZonePoint(R, spots, 40); spots.push({ x: p.x, y: p.y, r: 24 + R() * 18 }); }
      spots.forEach(s => {
        soft(g, s.x, s.y, s.r, s.r * 0.9, 0, [[0, k(-18, 0.55)], [0.6, k(-10, 0.3)], [1, k(0, 0)]]);
        for (let i = 0; i < 230; i++) {
          const a = R() * 6.28, r = Math.pow(R(), 0.62) * s.r * 1.12, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r, z = 0.6 + R() * 1.3, t = R();
          g.fillStyle = 'rgba(70,40,16,0.3)'; g.fillRect(x - z * 0.6, y, z * 1.6, z * 1.3);
          g.fillStyle = t < 0.45 ? k(6, 1) : t < 0.7 ? k(-46, 1) : t < 0.92 ? k(30, 1) : '#fffaf0'; g.fillRect(x - z / 2, y - z / 2, z * 1.3, z);
        }
      });
    },
    glitter(g, R, D) {
      while (spots.length < D.count) { const p = randomZonePoint(R, spots, 52); spots.push({ x: p.x, y: p.y, r: 28 + R() * 16 }); }
      spots.forEach(s => {
        soft(g, s.x, s.y, s.r, s.r, 0, [[0, 'rgba(235,170,240,0.3)'], [1, 'rgba(235,170,240,0)']]);
        for (let i = 0; i < 120; i++) {
          const a = R() * 6.28, r = Math.pow(R(), 0.7) * s.r * 1.1, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r, z = 0.9 + R() * R() * 3.4, q = R() * 1.05, col = GLITTER[Math.floor(R() * GLITTER.length)];
          g.fillStyle = 'rgba(70,30,60,0.22)'; circle(g, x + 0.5, y + 0.9, z); g.fill();
          g.fillStyle = rgba(col, 1, Math.floor(R() * 90) - 55); g.beginPath(); for (let j = 0; j < 6; j++) g.lineTo(x + Math.cos(q + j * 1.047) * z, y + Math.sin(q + j * 1.047) * z); g.closePath(); g.fill();
          if (R() < 0.3) { g.fillStyle = 'rgba(255,255,255,0.95)'; circle(g, x - z * 0.25, y - z * 0.25, z * 0.42); g.fill(); }
        }
      });
    },
    doodle(g, R, D) {
      const J = art.J, polys = [], [lc, rc] = J.cheeks, lip = F.pts(J.lips), ly = Math.min(...lip.map(p => p[1])), my = (J.nose[1] + ly) / 2 + 8, fb = faceBox(), fy = Math.max(fb.top + 22, J.brows[0][1] - 52);
      const P = (a) => a.map(([x, y]) => ({ x, y }));
      [-1, 1].forEach(s => polys.push(quadPts([CX + s * 3, my], [CX + s * 32, my - 11], [CX + s * 56, my + 5]).concat(quadPts([CX + s * 56, my + 5], [CX + s * 78, my + 12], [CX + s * 70, my - 14])))); // curly moustache
      const h = []; for (let t = 0; t <= 6.35; t += 0.12) h.push([lc[0] - 8 + 25 * Math.pow(Math.sin(t), 3), lc[1] + 6 - 1.55 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]); polys.push(P(h));
      const s = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 12 : 29; s.push([rc[0] + 8 + Math.cos(a) * r, rc[1] + 8 + Math.sin(a) * r]); } polys.push(P(s));
      polys.push(P([-54, -34, -14, 8, 28, 48].map((x, i) => [CX + x, fy + (i % 2 ? -9 : 9)])));
      const sw = []; for (let t = 0; t < 12; t += 0.25) sw.push([CX + Math.cos(t) * (2 + t * 1.5), fb.bottom - 42 + Math.sin(t) * (2 + t * 1.2)]); polys.push(P(sw));
      strokes(g, polys, 7.5, (a) => css(D.color, a));
    },
    mascara(g, R, D) {
      const col = (a) => css(D.color, a), J = art.J;
      J.eyes.forEach((e, i) => {
        const lo = F.pts(e.lo), m = F.at(lo, 0.5), bx = m[0], by = m[1] + 6;
        soft(g, bx, by + 6, 50, 21, i ? -0.08 : 0.08, [[0, col(0.62)], [0.5, col(0.36)], [1, col(0)]]);
        spots.push({ x: bx - 26, y: by + 6, r: 17 }, { x: bx, y: by + 8, r: 17 }, { x: bx + 26, y: by + 6, r: 17 });
        for (let k = 0; k < 4; k++) { // runny streaks that thin out and end in a drop
          const x0 = bx - 30 + k * 20 + (R() - 0.5) * 9, len = 46 + R() * 74, w = 2.6 + R() * 2.6; let x = x0; const p = [];
          for (let y = 0; y <= len; y += 4) { x += (R() - 0.5) * 1.5 + (i ? 0.16 : -0.16); p.push({ x, y: by + 4 + y }); }
          p.forEach((q, j) => { const z = w * (1 - 0.6 * j / p.length) + (j > p.length - 3 ? 0.9 : 0); g.fillStyle = col(0.5); circle(g, q.x, q.y, z); g.fill(); if (j % 2 === 0) spots.push({ x: q.x, y: q.y, r: 11 }); });
          soft(g, x0, by + 14, w * 3.2, 24, 0, [[0, col(0.32)], [1, col(0)]]);
        }
      });
      // smudged lipstick at the corner of the mouth
      const lip = F.pts(J.lips), rx = Math.max(...lip.map(p => p[0])), ry = lip.find(p => p[0] === rx)[1];
      quadPts([rx - 6, ry + 2], [rx + 20, ry + 2], [rx + 34, ry + 22]).forEach((q, j, a) => { const z = 9 - 4 * j / a.length; soft(g, q.x, q.y, z * 1.5, z * 1.2, 0.5, [[0, rgba(art.lips, 0.42)], [1, rgba(art.lips, 0)]]); spots.push({ x: q.x, y: q.y, r: 13 }); });
    },
  };
  function genDirt() {
    spots = []; if (!L.dirt) return;
    const R = rng(L.dirt.seed);
    paint('dirt', (g) => DIRT[L.dirt.type || 'spots'](g, R, L.dirt)); cut('dirt');
    if (!L.sunburn) return;
    paint('burn', (g) => {
      const J = art.J, r = [[0, 'rgba(228,74,60,0.62)'], [0.55, 'rgba(228,74,60,0.36)'], [1, 'rgba(228,74,60,0)']];
      J.cheeks.forEach(([x, y], i) => soft(g, x + (i ? 8 : -8), y + 2, 78, 60, i ? -0.3 : 0.3, r));
      soft(g, J.nose[0], J.nose[1] - 22, 46, 54, 0, r); soft(g, CX, J.brows[0][1] - 44, 96, 40, 0, r); soft(g, CX, faceBox().bottom - 34, 44, 30, 0, r);
    }); cut('burn');
  }
  // tired skin that foundation evens out: redness, shadows under the eyes, a few blemishes
  function genUneven() {
    if (!L.steps.includes('foundation')) return;
    const R = rng(L.id * 53 + 5), J = art.J, dark = F.lum(art.skin) < 0.42, red = dark ? '120,40,26' : '214,84,70', brown = dark ? '40,16,10' : '122,70,66';
    const s = (g, x, y, a, b, c, k, r) => soft(g, x, y, a, b, r || 0, [[0, 'rgba(' + c + ',' + k + ')'], [0.6, 'rgba(' + c + ',' + k * 0.55 + ')'], [1, 'rgba(' + c + ',0)']]);
    paint('uneven', (g) => {
      J.cheeks.forEach(([x, y], i) => { s(g, x, y + 6, 58, 44, red, 0.3); s(g, x + (i ? -26 : 26), y + 24, 30, 26, red, 0.22); });
      s(g, J.nose[0], J.nose[1] - 4, 30, 24, red, 0.34); s(g, CX, faceBox().bottom - 36, 38, 26, red, 0.26); s(g, CX - 26, J.brows[0][1] - 44, 60, 28, red, 0.18);
      J.eyes.forEach((e, i) => { const m = F.at(F.pts(e.lo), 0.45); s(g, m[0], m[1] + 15, 42, 15, brown, 0.42, i ? 0.1 : -0.1); });
      const pts = []; for (let k = 0; k < 15; k++) { const p = randomZonePoint(R, pts, 34); pts.push(p); const z = 2.2 + R() * 2.4; s(g, p.x, p.y, z * 2.6, z * 2.4, red, 0.55); s(g, p.x, p.y, z, z, brown, 0.45); }
    }); cut('uneven');
  }
  // knots in the hair: matted loops of loose strands
  function genTangles() {
    tangles = []; if (!L.tangle || !art.salon) return;
    const R = rng(L.tangle.seed), bright = F.lum(art.hair) > 0.3;
    for (let n = 0; n < L.tangle.count; n++) { const p = randomZonePoint(R, tangles, 78, 'hair', 20); tangles.push({ x: p.x, y: p.y, r: 44 }); }
    const tone = () => { const k = R(); return k < 0.4 ? rgba(art.hair, 0.95, bright ? -52 : -16) : k < 0.8 ? rgba(art.hair, 0.95, 12 + R() * 22) : rgba(art.hair, 0.9, 44 + R() * 40); };
    paint('tangle', (g) => {
      g.lineCap = 'round';
      tangles.forEach(t => {
        soft(g, t.x + 2, t.y + 5, t.r * 1.05, t.r * 0.95, 0, [[0, 'rgba(16,8,6,0.55)'], [0.6, 'rgba(16,8,6,0.32)'], [1, 'rgba(16,8,6,0)']]);
        for (let k = 0; k < 150; k++) {
          const a = R() * 6.28, r = Math.pow(R(), 0.7) * t.r * 0.72; let x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r * 0.9, d = R() * 6.28; const turn = (R() - 0.5) * 1.1, len = 4 + R() * 5;
          g.strokeStyle = tone(); g.lineWidth = 0.7 + R() * 1.1; g.beginPath(); g.moveTo(x, y);
          for (let j = 0; j < 9; j++) { d += turn + (R() - 0.5) * 0.5; if (dist(x, y, t.x, t.y) > t.r) d = Math.atan2(t.y - y, t.x - x) + (R() - 0.5); const nx = x + Math.cos(d) * len, ny = y + Math.sin(d) * len; g.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); x = nx; y = ny; } g.stroke();
        }
        for (let k = 0; k < 12; k++) { const a = R() * 6.28, q = t.r * (1 + R() * 0.7); g.strokeStyle = tone(); g.lineWidth = 0.8; g.beginPath(); g.moveTo(t.x + Math.cos(a) * 14, t.y + Math.sin(a) * 14); g.quadraticCurveTo(t.x + Math.cos(a + 0.8) * q * 0.8, t.y + Math.sin(a + 0.8) * q * 0.8, t.x + Math.cos(a + 0.3) * q, t.y + Math.sin(a + 0.3) * q); g.stroke(); }
      });
    }); cut('tangle', 'hair');
  }

  // ---------- brush visuals ----------
  const FOAM = [];
  function foamSprites() { // clumps of lather: packed clear bubbles over a soft white body
    for (let v = 0; v < 8; v++) {
      const S = 128, c = F.canvas(S, S), g = c.getContext('2d'), m = S / 2, R = rng(91 + v * 17), n = 150;
      soft(g, m, m, m, m, 0, [[0, 'rgba(255,255,255,0.98)'], [0.5, 'rgba(250,252,255,0.9)'], [0.8, 'rgba(244,247,253,0.5)'], [1, 'rgba(240,244,252,0)']]);
      soft(g, m + 12, m + 20, m * 0.72, m * 0.6, 0, [[0, 'rgba(150,166,200,0.3)'], [1, 'rgba(150,166,200,0)']]);
      for (let i = 0; i < n; i++) {
        const a = R() * 6.28, d = Math.pow(R(), 0.6) * (m - 12), x = m + Math.cos(a) * d, y = m + Math.sin(a) * d, r = R() < 0.78 ? 1.6 + R() * 3.6 : 5 + R() * 6.5, k = 1 - Math.pow(d / m, 3);
        const b = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r); b.addColorStop(0, 'rgba(255,255,255,' + 0.75 * k + ')'); b.addColorStop(0.65, 'rgba(238,244,253,' + 0.4 * k + ')'); b.addColorStop(0.92, 'rgba(158,176,210,' + 0.5 * k + ')'); b.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = b; circle(g, x, y, r); g.fill();
        if (r > 3) { g.fillStyle = 'rgba(255,255,255,' + 0.95 * k + ')'; circle(g, x - r * 0.38, y - r * 0.4, r * 0.17); g.fill(); }
      }
      FOAM.push(c);
    }
  }
  function foamDot(g, x, y, R, size) {
    if (!FOAM.length) foamSprites();
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.92, s = (size || 30) * (0.75 + Math.random() * 0.7);
    g.save(); g.translate(x + Math.cos(a) * r, y + Math.sin(a) * r); g.rotate((Math.random() - 0.5) * 0.9); g.drawImage(FOAM[(Math.random() * FOAM.length) | 0], -s / 2, -s / 2, s, s); g.restore();
  }
  function droplet(g, x, y, r) { // a bead of water: darker rim, clear body, bright glint
    soft(g, x + r * 0.15, y + r * 0.35, r * 1.15, r * 1.05, 0, [[0, 'rgba(40,20,20,0.28)'], [0.7, 'rgba(40,20,20,0.16)'], [1, 'rgba(40,20,20,0)']]);
    const b = g.createRadialGradient(x, y + r * 0.45, r * 0.1, x, y, r); b.addColorStop(0, 'rgba(255,255,255,0.5)'); b.addColorStop(0.7, 'rgba(255,255,255,0.1)'); b.addColorStop(1, 'rgba(255,255,255,0.3)');
    g.fillStyle = b; circle(g, x, y, r); g.fill(); g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(x - r * 0.35, y - r * 0.4, r * 0.26, r * 0.17, -0.6, 0, 6.28); g.fill();
  }
  function paintColor(d) {
    d = d || def;
    const ov = d === def && L.colors && L.colors[stepId];
    if (ov) return [ov, d.alpha != null ? d.alpha : 0.8];
    if (d.color === 'skin') return [F.mix(art.skin, '#ffe2cc', 0.18), 1];
    if (d.color) return [d.color, d.alpha != null ? d.alpha : (d.layer === 'glow' ? 0.5 : 0.92)];
    if (d.layer === 'mask') return [L.mask || '#8fc79a', 0.95];
    return ['#ffffff', 0.45];
  }
  // cream or clay: a soft body plus the grooves the bristles leave along the stroke
  function cream(g, x, y, r, col, a, ang) {
    soft(g, x, y, r, r, 0, [[0, rgba(col, a)], [0.74, rgba(col, a)], [0.9, rgba(col, a * 0.7)], [1, rgba(col, 0)]]);
    g.save(); g.translate(x, y); g.rotate(ang); g.lineCap = 'round';
    for (let k = -5; k <= 5; k++) {
      const yy = k / 5.6 * r * 0.86, hw = Math.sqrt(Math.max(0, r * r * 0.7 - yy * yy)) * 0.75, d = [26, -20, 12, -30, 34, -12, 20, -26, 30, -16, 14][k + 5];
      g.strokeStyle = rgba(col, 0.34 * a, d); g.lineWidth = 1.6 + (k & 1) * 1.6; g.beginPath(); g.moveTo(-hw, yy); g.lineTo(hw, yy + 0.8); g.stroke();
    }
    g.restore();
  }
  function paintBlob(g, x, y, r, d) {
    d = d || def; const [col, a0] = paintColor(d);
    if (d.layer === 'mask') { cream(g, x, y, r, col, a0, ptr.ang); return; }
    const a = INK[d.layer] || d.layer === 'hairWet' || d.layer === 'shine' ? 1 : a0;
    soft(g, x, y, r, r, 0, [[0, rgba(col, a)], [0.62, rgba(col, a)], [1, rgba(col, 0)]]);
  }
  function rub(name, x, y, r) { // take away a round soft piece of a layer
    if (layers[name]) paint(name, (g) => { g.globalCompositeOperation = 'destination-out'; soft(g, x, y, r, r, 0, [[0, '#000'], [0.6, '#000'], [1, 'rgba(0,0,0,0)']]); }, true);
  }
  function stampVisual(x, y, d) {
    const R = def.radius;
    if (def.type === 'erase') {
      const r = R * C.step.hitboxBonus; rub(def.layer, x, y, r);
      if (def.sound === 'water' && def.zone !== 'hair' && d > 0 && Math.random() < 0.35) { // beads of water stay behind for a moment
        const a = Math.random() * 6.28, q = Math.random() * R, px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
        if (F.inArea(def.zone, px, py) && F.inArea(def.zone, px, py + 6)) paint('drops', (g) => droplet(g, px, py, 1.6 + Math.random() * 3.2), true);
      }
      return;
    }
    paint(def.layer, (g) => {
      if (def.type !== 'lather') { paintBlob(g, x, y, R * C.step.hitboxBonus); return; }
      soft(g, x, y, R, R, 0, [[0, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)']]);
      const n = Math.min(5, Math.ceil(d / 9)), hair = def.zone === 'hair';
      for (let k = 0; k < n; k++) foamDot(g, x, y, R, hair ? 40 : 32);
      if (def.grains) for (let k = 0; k < n * 3; k++) { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.9, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, z = 0.9 + Math.random() * 1.5; g.fillStyle = 'rgba(80,40,20,0.3)'; circle(g, px + 0.4, py + 0.7, z); g.fill(); g.fillStyle = ['#b9743f', '#e0a673', '#8f5228', '#f3cfa4'][(Math.random() * 4) | 0]; circle(g, px, py, z); g.fill(); }
    });
    if (def.layer === 'found') rub('uneven', x, y, R * C.step.hitboxBonus);
  }
  function makeFill() { // what the finished layer looks like: it fades in when the step completes
    const c = F.layer(), g = c.getContext('2d'), z = zoneOf(def.zone);
    if (def.type === 'lather') {
      const hair = def.zone === 'hair';
      g.fillStyle = hair ? 'rgba(246,248,252,0.7)' : 'rgba(255,255,255,0.6)'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < NC; i++) if (z[i] && Math.random() < (hair ? 0.24 : 0.3)) foamDot(g, cellX(i), cellY(i), 8, hair ? 40 : 30);
    } else if (def.layer === 'mask') { const [col, a] = paintColor(); g.fillStyle = rgba(col, a); g.fillRect(0, 0, W, H); for (let y = 200; y < 740; y += 26) for (let x = 170; x < 600; x += 30) if (z[Math.floor(y / CS) * GW + Math.floor(x / CS)]) cream(g, x, y, 34, col, a * 0.8, Math.sin(x * 0.02 + y * 0.013) * 0.7); }
    else { const [col, a] = paintColor(); g.fillStyle = rgba(col, INK[def.layer] || def.layer === 'hairWet' ? 1 : a); g.fillRect(0, 0, W, H); }
    return c;
  }
  function brushStamp(tx, ty, d) {
    const R = def.radius, bonus = R * C.step.hitboxBonus;
    if (def.type === 'erase') forCells(tx, ty, bonus, (i) => { if (target[i] && grid[i] > 0) { grid[i] = 0; doneCount++; } });
    else if (def.type === 'lather') {
      if (d <= 0) return;
      const k = d / (R * 1.6);
      forCells(tx, ty, R, (i, q) => { if (!target[i] || grid[i] >= 1) return; grid[i] += k * (1 - q * 0.5); if (grid[i] >= 1) doneCount++; });
    } else forCells(tx, ty, bonus, (i) => { if (target[i] && grid[i] < 1) { grid[i] = 1; doneCount++; } });
    stampVisual(tx, ty, d);
  }
  function remainingCells(maxN) {
    const rem = [];
    for (let i = 0; i < NC; i++) if (target[i] && (def.type === 'erase' ? grid[i] > 0 : grid[i] < 1)) rem.push(i);
    if (rem.length <= maxN) return rem;
    const out = [], step = rem.length / maxN;
    for (let k = 0; k < maxN; k++) out.push(rem[Math.floor(k * step)]);
    return out;
  }

  // ---------- special mechanics ----------
  function guaPaths() { // massage lines: jaw, cheeks and forehead, from the middle outwards and up
    const J = art.J, n = J.nose, lip = F.pts(J.lips), ly = lip.reduce((s, p) => s + p[1], 0) / lip.length, fb = faceBox(), iy = J.iris[0][1], by = J.brows[0][1], out = [];
    const edge = (y, s, d) => faceSpan(y)[s < 0 ? 0 : 1] - s * d, fy = Math.max(fb.top + 20, by - 48);
    [-1, 1].forEach(s => out.push([[CX + s * 34, n[1] + 24], [CX + s * 96, n[1] + 30], [edge(iy + 62, s, 22), iy + 56]]));
    [-1, 1].forEach(s => out.push([[CX + s * 16, fb.bottom - 22], [edge(ly + 40, s, 26), fb.bottom - 34], [edge(ly - 40, s, 18), ly - 44]]));
    [-1, 1].forEach(s => out.push([[CX + s * 14, fy + 4], [CX + s * 62, fy - 8], [edge(fy + 26, s, 26), fy + 26]]));
    return out;
  }
  function curlPaths() { // lanes for the curling iron down both sides of the hair
    const z = zoneOf('hair'), [x0, x1, yb] = art.head.hw, out = [], yTop = art.J.iris[0][1] - 40, span = (x) => { let a = 0, b = 0; for (let y = yTop; y < Math.min(yb, 880); y += CS) if (z[Math.floor(y / CS) * GW + Math.floor(x / CS)]) { if (!a) a = y; b = y; } return [a, b]; };
    [-1, 1].forEach(s => {
      const inner = faceSpan(art.J.iris[0][1] + 60)[s < 0 ? 0 : 1], outer = s < 0 ? x0 : x1, lanes = [];
      for (let q = 0.12; q < 0.95; q += 0.08) { const x = inner + (outer - inner) * q, [a, b] = span(x); if (b - a > 110) lanes.push([x, a + 8, b - 12]); }
      const n = lanes.length, a0 = lanes[Math.floor(n * 0.2)], b0 = lanes[Math.floor(n * 0.72)], pick = n > 3 && Math.abs(a0[0] - b0[0]) > 44 ? [a0, b0] : n ? [lanes[n >> 1]] : []; // two lanes only when they don't merge
      pick.forEach(([x, a, b]) => out.push([[x, a], [x + s * 10, (a + b) / 2], [x - s * 3, b]]));
    });
    return out.length ? out : [[[x0 + 40, yTop], [x0 + 30, yTop + 120], [x0 + 40, yTop + 240]]];
  }
  function strokePath(g, pts, a, b) { g.beginPath(); for (let k = a; k <= b; k++) (k > a ? g.lineTo(pts[k].x, pts[k].y) : g.moveTo(pts[k].x, pts[k].y)); g.stroke(); }

  const MECH = {
    tap: {
      setup() { st.drops = []; st.spawned = 0; st.R = rng(stepIdx * 31 + L.id); total = def.count; for (let k = 0; k < 3; k++) this.spawn(); },
      spawn() {
        if (st.spawned >= def.count) return;
        const p = randomZonePoint(st.R, st.drops.filter(d => !d.hit), 95, def.zone, 22);
        st.drops.push({ x: p.x, y: p.y, r: 34, age: 0, hit: false, pop: 0 }); st.spawned++;
      },
      down(tx, ty) {
        let best = null, bd = 1e9;
        st.drops.forEach(d => { if (d.hit) return; const q = dist(d.x, d.y, tx, ty); if (q < Math.max(d.r * 1.5, 34 / rect.s) && q < bd) { bd = q; best = d; } });
        if (!best) return;
        best.hit = true; doneCount++;
        paint(def.layer, (g) => paintBlob(g, best.x, best.y, 72));
        const [sx, sy] = toScr(best.x, best.y);
        for (let k = 0; k < 8; k++) { const a = k * 0.785; SA.FX.spawn(def.sfx === 'spritz' ? 'sparkle' : 'drop', sx, sy, Math.cos(a) * 90, Math.sin(a) * 90 - 60, 0.5, 4, def.sfx === 'spritz' ? '#ffffff' : 'water'); }
        (SA.Audio[def.sfx] || SA.Audio.tap)();
        tool.x = sx; tool.y = sy; setMood('happy', 0.5);
        if (doneCount % 5 === 0 && bubbleCd <= 0) say('good');
        this.spawn();
      },
      update(dt) { st.drops.forEach(d => { d.age += dt; if (d.hit) d.pop += dt; }); },
      render(g) {
        const col = def.color === '#ffffff' ? '#bfe0ff' : def.color;
        st.drops.forEach(d => {
          if (d.hit) { if (d.pop > 0.5) return; g.strokeStyle = 'rgba(255,255,255,' + (1 - d.pop * 2) + ')'; g.lineWidth = 4 * (1 - d.pop); circle(g, d.x, d.y, 16 + d.pop * 110); g.stroke(); return; }
          const s = ease(Math.min(1, d.age * 4)), pulse = (d.age * 1.1) % 1, z = 17 * s * (1 + 0.05 * Math.sin(d.age * 5));
          g.strokeStyle = 'rgba(255,255,255,' + (0.85 - pulse * 0.85) + ')'; g.lineWidth = 2.5; circle(g, d.x, d.y, 20 + pulse * 26); g.stroke();
          soft(g, d.x + 1, d.y + 6, z * 1.2, z, 0, [[0, 'rgba(60,20,30,0.38)'], [0.7, 'rgba(60,20,30,0.2)'], [1, 'rgba(60,20,30,0)']]);
          const b = g.createRadialGradient(d.x - z * 0.1, d.y + z * 0.45, z * 0.1, d.x, d.y, z); b.addColorStop(0, rgba(col, 0.75, 60)); b.addColorStop(0.65, rgba(col, 0.62)); b.addColorStop(1, rgba(col, 0.92, -34));
          g.fillStyle = b; circle(g, d.x, d.y, z); g.fill();
          g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.ellipse(d.x - z * 0.36, d.y - z * 0.42, z * 0.27, z * 0.17, -0.6, 0, 6.28); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; circle(g, d.x + z * 0.4, d.y + z * 0.44, z * 0.09); g.fill();
        });
      },
      hint() { const d = st.drops.find(q => !q.hit); return d ? toScr(d.x, d.y) : null; },
    },

    trace: {
      setup() { st.paths = (def.paths === 'curls' ? curlPaths() : guaPaths()).map(([a, c, b]) => ({ pts: quadPts(a, c, b, 8), idx: 0 })); st.pi = 0; total = st.paths.reduce((s, p) => s + p.pts.length - 1, 0); },
      move(tx, ty) {
        const P = st.paths[st.pi]; if (!P) return;
        const end = Math.min(P.pts.length - 1, P.idx + 6), reach = Math.max(44, 34 / rect.s); let adv = P.idx;
        for (let k = P.idx + 1; k <= end; k++) if (dist(tx, ty, P.pts[k].x, P.pts[k].y) < reach) adv = k;
        if (adv <= P.idx) return;
        paint(def.layer, (g) => {
          for (let k = P.idx + 1; k <= adv; k++) {
            const q = P.pts[k];
            if (def.paths !== 'curls') { paintBlob(g, q.x, q.y, 27); continue; }
            const w = Math.sin(k * 0.55) * 7; // glossy waves left by the iron
            soft(g, q.x + w, q.y, 21, 9, 0.5 * Math.cos(k * 0.55), [[0, 'rgba(255,255,255,0.9)'], [0.5, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
          }
        });
        doneCount += adv - P.idx; P.idx = adv;
        if (P.idx >= P.pts.length - 1) { st.pi++; SA.Audio.star(); const [sx, sy] = toScr(P.pts[P.idx].x, P.pts[P.idx].y); SA.FX.burst(sx, sy, 12, 160); }
      },
      render(g) {
        g.lineCap = 'round';
        st.paths.forEach((P, i) => {
          const pts = P.pts, cur = i === st.pi, n = pts.length - 1;
          if (P.idx >= n) return;
          [['rgba(90,40,90,0.28)', cur ? 13 : 9, 1.5], [cur ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.42)', cur ? 8 : 5, 0]].forEach(([c, w, dy]) => { g.save(); g.translate(0, dy); g.setLineDash([1, cur ? 15 : 13]); g.lineDashOffset = cur ? -st.t * 30 : 0; g.strokeStyle = c; g.lineWidth = w; strokePath(g, pts, P.idx, n); g.restore(); });
          if (!cur) return;
          const a = pts[n], b = pts[n - 2], s = pts[P.idx], pulse = (st.t * 1.5) % 1;
          g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(a.y - b.y, a.x - b.x)); g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(180,120,200,0.8)'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); g.moveTo(17, 0); g.lineTo(-7, -12); g.lineTo(-2, 0); g.lineTo(-7, 12); g.closePath(); g.fill(); g.stroke(); g.restore();
          g.strokeStyle = 'rgba(255,255,255,' + (1 - pulse) + ')'; g.lineWidth = 3; circle(g, s.x, s.y, 14 + pulse * 20); g.stroke();
        });
      },
      hint() { const P = st.paths[st.pi]; if (!P) return null; const k = Math.min(P.pts.length - 1, P.idx + Math.floor(((st.t * 0.8) % 1) * (P.pts.length - P.idx))); return toScr(P.pts[k].x, P.pts[k].y); },
    },

    pluck: {
      setup() {
        const R = rng(L.id * 7 + stepIdx), all = []; st.hairs = [];
        art.J.brows.forEach((b, i) => { const p = F.pts(b), y = (t, d) => { const q = F.at(p, t); return [q[0], q[1] + d]; }; all.push([...y(0.3, -15), -1], [...y(0.72, 15), 1], [...y(0.62, -16), -1], [...y(0.35, 16), 1]); if (!i) all.push([CX, p.reduce((s, q) => s + q[1], 0) / p.length, 1]); });
        for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
        for (let i = 0; i < def.count; i++) { const [x, y, up] = all[i % all.length]; st.hairs.push({ x: x + (R() - 0.5) * 8, y: y + (R() - 0.5) * 4, a: up * Math.PI / 2 + (R() - 0.5) * 1.1, len: 17 + R() * 8, curl: (R() - 0.5) * 12, state: 0, vx: 0, vy: 0, rot: 0, t: 0 }); }
        total = st.hairs.length; st.grab = null;
      },
      mid: (h) => [h.x + Math.cos(h.a) * h.len / 2, h.y + Math.sin(h.a) * h.len / 2],
      down(tx, ty) { let best = null, bd = Math.max(40, 34 / rect.s); st.hairs.forEach(h => { if (h.state) return; const [x, y] = this.mid(h), q = dist(x, y, tx, ty); if (q < bd) { bd = q; best = h; } }); if (best) { st.grab = best; st.gx = tx; st.gy = ty; SA.Audio.click(); } },
      move(tx, ty) {
        const h = st.grab; if (!h || dist(tx, ty, st.gx, st.gy) <= 26) return;
        h.state = 1; h.vx = (tx - st.gx) * 8; h.vy = (ty - st.gy) * 8 - 200; st.grab = null; doneCount++;
        SA.Audio.pluck(); setMood('wince', 0.45); if (Math.random() < 0.5 && bubbleCd <= 0) say('pluck');
        const [sx, sy] = toScr(h.x, h.y); SA.FX.burst(sx, sy, 6, 80);
      },
      up() { st.grab = null; },
      update(dt) { st.hairs.forEach(h => { if (h.state !== 1) return; h.t += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vy += 900 * dt; h.rot += dt * 10; if (h.t > 0.9) h.state = 2; }); },
      render(g) {
        const col = F.lum(art.hair) > 0.4 ? rgba(art.hair, 1, -60) : art.hair;
        st.hairs.forEach((h, i) => {
          if (h.state === 2) return;
          if (!h.state) { const [x, y] = this.mid(h), p = (st.t * 0.8 + i * 0.17) % 1; g.strokeStyle = 'rgba(255,255,255,' + 0.75 * (1 - p) + ')'; g.lineWidth = 2; circle(g, x, y, 10 + p * 9); g.stroke(); }
          g.save(); g.translate(h.x, h.y); g.rotate(h.a + h.rot); g.globalAlpha = h.state === 1 ? Math.max(0, 1 - h.t) : 1;
          const e = st.grab === h ? 1.25 : 1; g.fillStyle = col; g.beginPath(); g.moveTo(0, -1.5); g.quadraticCurveTo(h.len * 0.5, h.curl - 1.1, h.len * e, 0); g.quadraticCurveTo(h.len * 0.5, h.curl + 1.1, 0, 1.5); g.closePath(); g.fill(); g.restore();
        });
      },
      hint() { const h = st.hairs.find(q => !q.state); return h ? toScr(...this.mid(h)) : null; },
    },

    peel: {
      setup() { const b = faceBox(); st.start = b.bottom + 4; st.edge = st.start; st.top = b.top - 26; st.grab = false; total = 100; },
      bend: (x) => Math.pow((x - CX) / 190, 2) * 46, // the middle is pulled up first, the sides follow
      down(tx, ty) { if (Math.abs(ty - st.edge) < Math.max(80, 60 / rect.s) && Math.abs(tx - CX) < 210) { st.grab = true; st.off = st.edge - ty; SA.Audio.startTool('peel'); } },
      move(tx, ty) {
        if (!st.grab) return;
        const ny = clamp(ty + st.off, st.top - 40, st.edge); if (ny >= st.edge) return;
        st.edge = ny;
        paint('mask', (g) => { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 20) g.lineTo(x, st.edge + this.bend(x)); g.lineTo(W, H); g.closePath(); g.fill(); }, true);
        doneCount = Math.min(100, Math.round((st.start - st.edge) / (st.start - st.top) * 100));
      },
      up() { st.grab = false; },
      render(g) {
        if (st.edge <= st.top + 6) return;
        const k = clamp((st.start - st.edge) / 60, 0.2, 1), col = L.mask || '#8a5cc9', y0 = st.edge, sp = faceSpan(clamp(y0 - 8, st.top + 30, st.start - 26)), a = sp[0] + 6, b = sp[1] - 6, h = (st.grab ? 52 : 34) * k, n = 16;
        const top = [], bot = []; for (let i = 0; i <= n; i++) { const u = i / n, x = a + (b - a) * u, y = y0 + this.bend(x) - 5; top.push([x, y]); bot.push([x + (u - 0.5) * -14, y + h * Math.pow(Math.sin(Math.PI * clamp(u, 0.04, 0.96)), 0.4) + Math.sin(u * 17 + st.t * 2) * 1.6]); }
        const shape = (dy) => { g.beginPath(); top.forEach((p, i) => (i ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy))); bot.slice().reverse().forEach(p => g.lineTo(p[0], p[1] + dy)); g.closePath(); };
        g.save(); g.lineJoin = 'round'; g.fillStyle = 'rgba(40,16,30,0.2)'; shape(7); g.fill(); g.fillStyle = 'rgba(40,16,30,0.14)'; shape(12); g.fill();
        const gr = g.createLinearGradient(0, y0 - 6, 0, y0 + h + 12); gr.addColorStop(0, rgba(col, 1, -26)); gr.addColorStop(0.2, rgba(col, 1, 30)); gr.addColorStop(0.42, rgba(col, 1, 118)); gr.addColorStop(0.6, rgba(col, 1, 46)); gr.addColorStop(1, rgba(col, 1, 4));
        g.fillStyle = gr; shape(0); g.fill(); g.strokeStyle = rgba(col, 0.6, -50); g.lineWidth = 1; g.stroke(); g.restore();
      },
      hint() { return toScr(CX, st.edge + 12 - ease((st.t * 0.6) % 1) * 120); },
    },
  };

  // ---------- drag-and-drop mechanics: items lie on the counter in screen space ----------
  const itemPx = () => clamp(Math.min(view.w * 0.25, view.h * 0.15), 62, 128);
  function homeOf(i, n, rows) { // place i of n on the counter strip
    rows = rows || 1; const per = Math.ceil(n / rows), row = Math.floor(i / per), inRow = Math.min(per, n - row * per), px = itemPx(), gap = Math.min(px * 1.3, view.w * 0.94 / per), sh = stripH();
    return [view.w / 2 + (i % per - (inRow - 1) / 2) * gap, desk.y + sh * (row + 0.5) / rows + 4];
  }
  function stripH() { if (!def || !DRAG[def.type] || G.phase !== 'play') return 0; return itemPx() * (def.type === 'sort' ? 0.98 * sortRows() : def.type === 'place' ? 0.95 : 1.16) + 6; }
  const sortRows = () => ((L.sortN || 6) > 6 && view.w < 620 ? 2 : 1);
  function dragDown(sx, sy) {
    let best = null, bd = itemPx() * 0.72;
    st.items.forEach(i => { if (i.placed) return; const q = dist(i.x, i.y, sx, sy); if (q < bd) { bd = q; best = i; } });
    if (best) { st.grab = best; st.ox = best.x - sx; st.oy = best.y - sy; SA.Audio.click(); }
  }
  function dragMove(sx, sy) { if (st.grab) { st.grab.x = sx + st.ox; st.grab.y = sy + st.oy; } }
  function slideHome(dt) {
    st.items.forEach((i, k) => {
      if (i.shake > 0) i.shake -= dt;
      if (i.placed || i === st.grab) return;
      const [hx, hy] = homeOf(k, st.items.length, st.rows); if (i.x == null) { i.x = hx; i.y = hy; } i.x += (hx - i.x) * Math.min(1, dt * 11); i.y += (hy - i.y) * Math.min(1, dt * 11);
    });
  }
  const stripFit = (key, size) => { const r = ART.items && ART.items[key], n = st.items.length, gap = Math.min(itemPx() * 1.3, view.w * 0.94 / Math.ceil(n / (st.rows || 1))); return r ? Math.min(size, gap * 0.9 * r[3] / r[2]) : size; }; // sprite height that fits its place on the counter
  const shakeX = (i) => (i.shake > 0 ? Math.sin(i.shake * 60) * 7 : 0);
  function wrongDrop(it) { it.shake = 0.45; SA.Audio.deny(); if (bubbleCd <= 0) say('rough'); }
  function rightDrop(sx, sy) { SA.Audio.pick(); setMood('happy', 1); if (bubbleCd <= 0) say('good'); SA.FX.burst(sx, sy, 14, 150); }
  function dragHint(from, to) { const t = ease(Math.min(1, ((st.t * 0.55) % 1) * 1.25)); return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]; }
  // a round porcelain dish that shows an item off
  function dish(g, x, y, r) {
    soft(g, x, y + r * 0.2, r * 1.18, r * 1.06, 0, [[0, 'rgba(90,40,70,0.34)'], [0.75, 'rgba(90,40,70,0.2)'], [1, 'rgba(90,40,70,0)']]);
    const b = g.createLinearGradient(0, y - r, 0, y + r); b.addColorStop(0, '#ffffff'); b.addColorStop(1, '#f1e2ea'); g.fillStyle = b; circle(g, x, y, r); g.fill();
    const c = g.createLinearGradient(0, y - r, 0, y + r); c.addColorStop(0, '#eadbe4'); c.addColorStop(1, '#ffffff'); g.fillStyle = c; circle(g, x, y, r * 0.9); g.fill(); g.fillStyle = '#fdf8fb'; circle(g, x, y, r * 0.86); g.fill();
  }
  function ringSlot(g, x, y, rx, ry) { const p = 0.5 + 0.5 * Math.sin(st.t * 4); soft(g, x, y, rx * 1.25, ry * 1.25, 0, [[0, 'rgba(255,255,255,' + (0.18 + 0.16 * p) + ')'], [0.7, 'rgba(255,255,255,0.16)'], [1, 'rgba(255,255,255,0)']]); g.setLineDash([7, 8]); g.lineDashOffset = -st.t * 14; g.lineCap = 'round'; g.strokeStyle = 'rgba(120,50,110,0.35)'; g.lineWidth = 5; g.beginPath(); g.ellipse(x, y + 1, rx, ry, 0, 0, 6.28); g.stroke(); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.stroke(); g.setLineDash([]); }
  // sprite from the items sheet; (x, y) is its anchor point, size = its height in current units
  function item(g, key, x, y, size, flip) { const r = ART.items && ART.items[key]; if (!r) return; const k = size / r[3]; g.save(); g.translate(x, y); if (flip) g.scale(-1, 1); F.sheet(g, 'items', r, -r[4] * k, -r[5] * k, r[2] * k, r[3] * k); g.restore(); }

  const CATS = ['skin', 'hair', 'makeup'];
  const COSM = { skin: { col: '#5fbf98', kinds: ['jar', 'tube', 'pump'] }, hair: { col: '#6f9fe0', kinds: ['brush', 'spray', 'combk'] }, makeup: { col: '#ee7ba3', kinds: ['lipstick', 'palette', 'mascara'] } };
  // the thumbnail of a piece of clothing or jewellery
  // a garment on a dish or a card shows its collar and shoulders: the picture runs over the edge, `half` = distance to it
  function goods(g, it, x, y, size, half) {
    if (it.cat === 'top') {
      const r = ART.mini && ART.mini[it.kind]; if (!r) return; const k = (half ? half * 2.5 : size) / r[2], h = r[3] * k;
      F.sheet(g, 'mini', r, x - r[2] * k / 2, half ? Math.max(y + half * 0.96 - h, y - half * 0.62) : y - h / 2, r[2] * k, h); return;
    }
    const key = it.id === 'clip' ? 'flower' : it.value, r = ART.accAt && ART.accAt[key]; if (!r) return;
    const pair = ART.acc[key][4] && key !== 'flower', big = Math.max(r[2] * (pair ? 2.5 : 1), r[3]), k = size / big;
    if (pair) [-0.75, 0.75].forEach(o => { g.save(); g.translate(x + o * r[2] * k, y); if (o > 0) g.scale(-1, 1); F.sheet(g, 'acc', r, -r[2] * k / 2, -r[3] * k / 2, r[2] * k, r[3] * k); g.restore(); }); else F.sheet(g, 'acc', r, x - r[2] * k / 2, y - r[3] * k / 2, r[2] * k, r[3] * k);
  }

  Object.assign(MECH, {
    place: {
      setup() {
        const patch = def.item === 'patch', J = art.J; st.items = [0, 1].map(() => ({ x: null, y: null, placed: null, shake: 0 })); st.grab = null; total = 2;
        st.slots = [0, 1].map(i => { const c = F.at(F.pts(J.closed[i]), 0.5); return { x: patch ? F.at(F.pts(J.eyes[i].lo), 0.5)[0] + (i ? 5 : -5) : J.iris[i][0], y: patch ? c[1] + 24 : c[1] - 6, used: false, side: i ? 1 : -1 }; });
      },
      down: (tx, ty, sx, sy) => dragDown(sx, sy), move: (tx, ty, sx, sy) => dragMove(sx, sy),
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        let best = null, bd = Math.max(100 * rect.s, 60); st.slots.forEach(s => { if (s.used) return; const [x, y] = toScr(s.x, s.y), q = dist(x, y, it.x, it.y); if (q < bd) { bd = q; best = s; } });
        if (!best) return;
        best.used = true; it.placed = best; best.t = st.t; doneCount++; SA.Audio.squish(); setMood('happy', 1.2); say(def.react || 'good');
        const [sx, sy] = toScr(best.x, best.y); SA.FX.burst(sx, sy, 10, 120);
      },
      update: slideHome,
      thing(g, x, y, size, side) { if (def.item === 'patch') item(g, 'patch', x, y, size * 0.5, side > 0); else item(g, 'cucumber', x, y, size); },
      render(g) { // on the face
        const fade = st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.6) : 1; if (fade <= 0) return; g.globalAlpha = fade;
        st.slots.forEach(s => {
          if (!s.used) { if (def.item === 'patch') ringSlot(g, s.x, s.y, 46, 20); else ringSlot(g, s.x, s.y, 40, 38); return; }
          const k = 1 + 0.12 * Math.max(0, 1 - (st.t - s.t) * 5); soft(g, s.x + 1, s.y + 5, def.item === 'patch' ? 52 : 46, def.item === 'patch' ? 24 : 44, 0, [[0, 'rgba(60,20,20,0.4)'], [0.72, 'rgba(60,20,20,0.26)'], [1, 'rgba(60,20,20,0)']]); g.globalAlpha = fade; this.thing(g, s.x, s.y, 84 * k, s.side);
        }); g.globalAlpha = 1;
      },
      over(g) { const px = itemPx(); st.items.forEach((i, k) => { if (i.placed || i.x == null) return; if (i !== st.grab) dish(g, i.x, i.y, px * 0.44); this.thing(g, i.x, i.y, px * (i === st.grab ? 0.84 : 0.62), k ? 1 : -1); }); },
      hint() { const i = st.items.find(q => !q.placed), s = st.slots.find(q => !q.used); return i && s && i.x != null ? dragHint([i.x, i.y], toScr(s.x, s.y)) : null; },
    },

    sort: {
      setup() {
        const R = rng(L.id * 17 + 5), n = L.sortN || 6, items = [];
        for (let i = 0; i < n; i++) { const cat = CATS[i % 3]; items.push({ cat, kind: COSM[cat].kinds[Math.floor(i / 3) % 3], x: null, y: null, placed: false, shake: 0 }); }
        for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
        st.items = items; st.rows = sortRows(); st.filled = [0, 0, 0]; st.grab = null; total = n;
      },
      box() { const y = view.top + 2, h = desk.goal - y - 4, w = Math.min(view.w * 0.95, Math.max(320, h * 1.15), 700); return { x: (view.w - w) / 2, y, w, h, rh: h / 3 }; },
      slot(si, k) { const b = this.box(), pw = b.w * 0.27, per = Math.max(2, (L.sortN || 6) / 3); return [b.x + pw + (k + 0.5) * (b.w - pw - b.w * 0.05) / per, b.y + b.rh * (si + 1) - b.rh * 0.13]; },
      size() { return Math.min(this.box().rh * 0.7, itemPx() * 1.02); },
      down: (tx, ty, sx, sy) => dragDown(sx, sy), move: (tx, ty, sx, sy) => dragMove(sx, sy),
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        const b = this.box(), si = Math.floor((it.y - b.y) / b.rh); if (si < 0 || si > 2 || it.x < b.x - 30 || it.x > b.x + b.w + 30) return;
        if (CATS[si] !== it.cat) { wrongDrop(it); return; }
        it.placed = true; it.si = si; it.k = st.filled[si]++; doneCount++; const [x, y] = this.slot(si, it.k); rightDrop(x, y - this.size() / 2);
      },
      update: slideHome,
      over(g) {
        const up = st.phase === 'done' ? Math.pow(Math.min(1, st.ft / 0.8), 2) : 0, b = this.box(), z = this.size(), px = itemPx();
        g.save(); g.translate(0, -up * (b.y + b.h + 60)); SA.FX.cabinet(g, b, CATS.map(c => COSM[c].col));
        CATS.forEach((c, i) => { const x = b.x + b.w * 0.15, y = b.y + b.rh * (i + 0.5), r = Math.min(b.w * 0.1, b.rh * 0.36); dish(g, x, y, r); g.strokeStyle = COSM[c].col; g.lineWidth = Math.max(2, r * 0.09); circle(g, x, y, r * 0.95); g.stroke(); item(g, COSM[c].kinds[0], x, y + r * 0.6, r * 1.25); });
        st.items.forEach(i => { if (!i.placed) return; const [x, y] = this.slot(i.si, i.k); soft(g, x, y, z * 0.42, z * 0.08, 0, [[0, 'rgba(60,20,40,0.4)'], [1, 'rgba(60,20,40,0)']]); item(g, i.kind, x, y, z); });
        g.restore();
        st.items.filter(i => !i.placed && i !== st.grab && i.x != null).forEach(i => { soft(g, i.x, i.y + px * 0.4, px * 0.36, px * 0.08, 0, [[0, 'rgba(60,20,40,0.35)'], [1, 'rgba(60,20,40,0)']]); item(g, i.kind, i.x + shakeX(i), i.y + px * 0.42, stripFit(i.kind, px * 0.84)); });
        if (st.grab) item(g, st.grab.kind, st.grab.x, st.grab.y + z * 0.5, z * 1.08);
      },
      hint() { const it = st.items.find(i => !i.placed); if (!it || it.x == null) return null; const si = CATS.indexOf(it.cat), [x, y] = this.slot(si, st.filled[si]); return dragHint([it.x, it.y], [x, y - this.size() / 2]); },
    },

    dress: {
      setup() { st.items = topsFor(L).map(it => ({ item: it, x: null, y: null, shake: 0 })); st.grab = null; total = 1; },
      down: (tx, ty, sx, sy) => dragDown(sx, sy), move: (tx, ty, sx, sy) => dragMove(sx, sy),
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        const [x, y] = toScr(CX, 800); if (Math.abs(it.x - x) > 300 * rect.s || it.y < y - 420 * rect.s || it.y > desk.y + 6) return;
        wear.top = it.item.id; it.placed = true; doneCount = 1; SA.Audio.swish(); rightDrop(x, Math.min(y, desk.y - 40)); say('done');
      },
      update: slideHome,
      render(g) { if (!wear.top) ringSlot(g, CX, Math.min(860, (desk.y - rect.y) / rect.s - 60), 190, 44); },
      over(g) { const px = itemPx(), a = st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.5) : 1; if (a <= 0) return; g.globalAlpha = a; st.items.forEach(i => { if (i.placed || i.x == null) return; if (i === st.grab) { goods(g, i.item, i.x, i.y, px * 1.8); return; } dish(g, i.x + shakeX(i), i.y, px * 0.54); g.save(); circle(g, i.x + shakeX(i), i.y, px * 0.465); g.clip(); goods(g, i.item, i.x + shakeX(i), i.y, px, px * 0.465); g.restore(); }); g.globalAlpha = 1; },
      hint() { const i = st.items[1] || st.items[0]; return wear.top || i.x == null ? null : dragHint([i.x, i.y], toScr(CX, 800)); },
    },

    jewels: {
      setup() {
        const R = rng(L.id * 41 + 9), J = art.J, of = (id) => F.itemOf(id), pick = (a) => a[Math.floor(R() * a.length)];
        st.slots = [{ type: 'ear', x: J.lobes[0][0], y: J.lobes[0][1] + 8 }, { type: 'ear', x: J.lobes[1][0], y: J.lobes[1][1] + 8 }, { type: 'neck', x: CX, y: 778 }];
        st.items = [{ type: 'ear', item: of(pick(['acc_hoops', 'acc_stars', 'acc_studs', 'acc_drops'])) }, { type: 'neck', item: of(pick(['acc_pearls', 'acc_choker', 'acc_pendant', 'acc_layers'])) }];
        const p = F.flowerAt(art, -1); st.slots.push({ type: 'clip', x: p[0], y: p[1] }); st.items.push({ type: 'clip', item: { id: 'clip', cat: 'acc' } });
        st.items.forEach(i => { i.x = i.y = null; i.shake = 0; }); st.grab = null; total = st.items.length;
      },
      down: (tx, ty, sx, sy) => dragDown(sx, sy), move: (tx, ty, sx, sy) => dragMove(sx, sy),
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        let best = null, bd = Math.max(110 * rect.s, 64); st.slots.forEach(s => { if (s.used) return; const [x, y] = toScr(s.x, s.y), q = dist(x, y, it.x, it.y); if (q < bd) { bd = q; best = s; } });
        if (!best) return;
        if (best.type !== it.type) { wrongDrop(it); return; }
        st.slots.forEach(s => { if (s.type === it.type) s.used = true; });
        it.placed = true; doneCount++; if (it.type === 'clip') wear.clip = true; else wear.acc.push(it.item.id);
        rightDrop(...toScr(best.x, best.y));
      },
      update: slideHome,
      render(g) { st.slots.forEach(s => { if (s.used) return; if (s.type === 'neck') ringSlot(g, s.x, s.y, 74, 26); else ringSlot(g, s.x, s.y, s.type === 'clip' ? 36 : 24, s.type === 'clip' ? 36 : 24); }); },
      over(g) { const px = itemPx(); st.items.forEach(i => { if (i.placed || i.x == null) return; if (i !== st.grab) dish(g, i.x + shakeX(i), i.y, px * 0.5); goods(g, i.item, i.x + shakeX(i), i.y, px * (i === st.grab ? 0.95 : 0.68)); }); },
      hint() { const i = st.items.find(q => !q.placed); if (!i || i.x == null) return null; const s = st.slots.find(q => !q.used && q.type === i.type); return dragHint([i.x, i.y], toScr(s.x, s.y)); },
    },
  });
  function topsFor(lv) { const R = rng(lv.id * 29 + 3), p = C.style.filter(s => s.cat === 'top' && s.value); for (let i = p.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return p.slice(0, 3); }

  // ---------- camera: every step frames the part of the client it works on ----------
  function frameFor() {
    const h = art.head, hair = art.salon ? [Math.min(h.hw[0], 170) - 6, h.top - 8, Math.max(h.hw[1], 590) + 6, Math.min(Math.max(h.hw[2], 760), 900)] : null;
    if (G.phase === 'finale') return [60, Math.min(60, h.top - 60), 700, 940];
    if (G.phase === 'style' || trying) { const c = trying || def.cats; if (c.includes('top')) return [70, 60, 690, 960]; if (c.includes('hairdo')) return [Math.min(hair[0], 90), Math.min(h.top - 70, 40), Math.max(hair[2], 670), 800]; return [165, art.salon ? 180 : h.top + 6, 595, 735]; }
    switch (def && (def.zone || def.type)) {
      case 'hair': return hair;
      case 'body': return [70, 560, 690, 940];
      case 'lips': return [215, 440, 545, 720];
      case 'lids': return [180, 300, 580, 580];
      case 'cheeks': return [165, 320, 595, 735];
      case 'dress': return [80, h.top - 20, 680, 960];
      case 'jewels': return [120, h.top - 10, 640, 850];
      case 'pluck': return [180, 260, 580, 560];
      default: return [162, art.salon ? 190 : h.top - 4, 598, 770];
    }
  }
  function aim(snap) {
    const hud = SA.UI.hudZones(); // the client is framed between the HUD rows
    view.top = clamp(hud.top, 36, view.h * 0.3); view.bottom = clamp(hud.bottom, 54, view.h * 0.34);
    if (!art) return;
    const inset = G.phase === 'style' || trying ? SA.UI.styleInset() : { right: 0, bottom: 0 }, short = view.h < 500 && view.w > view.h;
    desk.goal = view.h - view.bottom - stripH();
    const x0 = view.w * 0.03, x1 = view.w * 0.97 - inset.right, y0 = view.top, y1 = Math.min(desk.goal, view.h - inset.bottom), b = frameFor(), bw = b[2] - b[0], bh = b[3] - b[1];
    const s = Math.min((x1 - x0) / bw, (y1 - y0) / bh, short ? 1.6 : 2.2);
    goal.s = s; goal.x = (x0 + x1) / 2 - (b[0] + b[2]) / 2 * s; goal.y = y0 + (y1 - y0 - bh * s) / 2 - b[1] * s;
    goal.y = Math.max(goal.y, Math.min(desk.goal, y1 + 40) - (art.salon || (def && def.zone === 'body') ? 957 : 1014) * s); // the portrait and its paint always reach down behind the counter
    SA.UI.setShelf(view.h - desk.goal + (def && DRAG[def.type] && G.phase === 'play' ? 10 : SA.FX.decorH(view.w, view.h) + 10));
    if (snap) { Object.assign(rect, goal); desk.y = desk.goal; }
    dropHidden();
  }
  function dropHidden() { // places behind the counter or past the screen edge can't be reached: they don't count
    if (G.phase !== 'play' || !st || st.phase !== 'play' || !def || !BRUSH[def.type]) return;
    const yMax = (desk.goal - 5 - goal.y) / goal.s, x0 = (5 - goal.x) / goal.s, x1 = (view.w - 5 - goal.x) / goal.s;
    for (let i = 0; i < NC; i++) if (target[i]) {
      const x = cellX(i); if (cellY(i) <= yMax && x >= x0 && x <= x1) continue;
      target[i] = 0; total--; if (def.type === 'erase' ? !grid[i] : grid[i] >= 1) doneCount--;
    }
    total = Math.max(1, total);
  }

  // ---------- step flow ----------
  function setupStep() {
    def = C.steps[stepId]; fill = null; wipe('drops');
    st = { t: 0, idle: 0, phase: 'play', ft: 0, best: 0, blink: null, blinkT: 0, first: !SA.State.data.seenSteps[stepId], touched: false, stars: 0, skipped: false, smooth: 0, rough: 0, grab: null };
    G.phase = def.type === 'style' ? 'style' : 'play';
    SA.UI.setStep(stepId, stepIdx, L.steps.length, stepStars);
    SA.UI.setCalm(CALM[def.type] ? 1 : null);
    idleSaid = false; gentleT = 0; total = 0; doneCount = 0;
    if (def.type === 'style') { previewLook = Object.assign({}, SA.State.data.look); SA.UI.showSkip(false); SA.UI.openStyle(true, false, def.cats); aim(); return; }
    dress(); // the hairstyle decides which portrait the zones belong to
    if (BRUSH[def.type]) {
      const zone = zoneOf(def.zone), sp = def.layer === 'dirt' ? spots : def.layer === 'tangle' ? tangles : null; let sx = 0, sy = 0;
      for (let i = 0; i < NC; i++) {
        let t = zone[i];
        if (t && def.type === 'erase' && sp) { const x = cellX(i), y = cellY(i); t = 0; for (let k = 0; k < sp.length; k++) { const s = sp[k], dx = x - s.x, dy = y - s.y; if (dx * dx + dy * dy <= s.r * s.r) { t = 1; break; } } }
        target[i] = t; total += t; grid[i] = def.type === 'erase' ? t : 0; if (t) { sx += cellX(i); sy += cellY(i); }
      }
      st.c = total ? heart(sx / total, sy / total) : [CX, 480];
    } else MECH[def.type].setup();
    total = Math.max(1, total);
    SA.UI.setProgress(0); SA.UI.showSkip(false); aim();
  }
  // where the hint hand rubs: the middle of the target, or the fullest place near it when the middle is empty (hair, cheeks, marks)
  function heart(x, y) {
    const on = (gx, gy) => gx >= 0 && gy >= 0 && gx < GW && gy < GH && target[gy * GW + gx] ? 1 : 0, full = (gx, gy) => { let n = 0; for (let a = -4; a <= 4; a += 2) for (let b = -4; b <= 4; b += 2) n += on(gx + a, gy + b); return n; };
    if (full(Math.floor(x / CS), Math.floor(y / CS)) > 22) return [x, y];
    let best = [x, y], bs = -1e9;
    for (let i = 0; i < NC; i += 3) if (target[i]) { const q = full(i % GW, Math.floor(i / GW)) * 14 - dist(cellX(i), cellY(i), x, y); if (q > bs) { bs = q; best = [cellX(i), cellY(i)]; } }
    return best;
  }
  function calmShare() { const s = st.smooth + st.rough; return s < 0.3 ? 1 : st.smooth / s; }
  function finish(skipped) {
    if (st.phase !== 'play') return;
    const c = doneCount / total;
    st.phase = 'finishing'; st.ft = 0; st.skipped = !!skipped;
    const gentleOK = CALM[def.type] ? calmShare() >= C.step.calmFor3 : st.t <= def.par;
    st.stars = skipped ? 1 : (c >= C.step.star3 && gentleOK ? 3 : c >= C.step.star2 ? 2 : 1);
    st.blink = null;
    release();
    if (skipped) finishSkipped();
    SA.UI.showSkip(false); SA.UI.setProgress(1);
    fill = BRUSH[def.type] && def.type !== 'erase' && !def.absorb ? makeFill() : null;
    SA.State.data.seenSteps[stepId] = true;
  }
  function finishSkipped() { // a skipped drag step still leaves its result
    if (def.type === 'dress' && !wear.top) wear.top = st.items[0].item.id;
    if (def.type === 'jewels') st.items.forEach(i => { if (i.placed) return; i.placed = true; if (i.type === 'clip') wear.clip = true; else wear.acc.push(i.item.id); });
    if (st.slots) st.slots.forEach(s => { s.used = true; s.t = s.t || 0; });
    if (def.type === 'jewels' || def.type === 'place') st.items.forEach(i => { i.placed = i.placed || true; });
  }
  function bake() {
    const name = def.layer;
    if (name && (def.type === 'erase' || def.absorb || def.type === 'peel')) wipe(name);
    else if (name) { if (fill) paint(name, (g) => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fill, 0, 0); }); cut(name, def.zone); }
    if (def.absorb) wipe('burn');
    if (INK[name]) { // painted makeup becomes part of the face
      stepMk[INK[name][1]] = paintColor()[0]; if (name !== 'found') wipe(name); else wipe('uneven');
    }
    fill = null;
    stepStars.push(st.stars);
    let coins = st.skipped ? 0 : C.economy.coinsPerStep[st.stars - 1];
    if (replay) coins = Math.ceil(coins * C.economy.replayRate);
    coinsEarned += coins;
    if (coins) SA.State.addCoins(coins);
    SA.State.save();
    SA.Audio.stepDone();
    setMood('happy', 1.4);
    if (st.stars === 3) say('done');
    const [cx, cy] = toScr(CX, 500);
    SA.FX.burst(cx, cy, 30, Math.min(520 * rect.s, 460));
    SA.UI.stepDone(st.stars, coins, stepStars);
  }
  function nextStep() {
    if (layers.found) wipe('found');
    stepIdx++;
    if (stepIdx >= L.steps.length) { finishLevel(); return; }
    stepId = L.steps[stepIdx];
    setupStep();
  }
  function finishLevel() {
    G.phase = 'finale'; wipe('drops');
    SA.UI.setCalm(null); setMood('happy', 999);
    const n = stepStars.length || 1, stars = clamp(Math.round(stepStars.reduce((a, b) => a + b, 0) / n), 1, 3);
    let bonus = C.economy.levelBonus[stars - 1];
    if (replay) bonus = Math.ceil(bonus * C.economy.replayRate);
    SA.State.addCoins(bonus);
    const rec = SA.State.level(L.id);
    rec.stars = Math.max(rec.stars || 0, stars);
    SA.State.save(true);
    SA.SDK.event('level_completed', L.id);
    const o = dress(); aim();
    const after = F.thumbnail(art, 260, Object.assign({ happy: 1, mk: art.mk, mid: (g) => skinLayers(g, 0) }, o));
    SA.Audio.levelDone(); SA.FX.confetti(view.w, 90); say('done', 3);
    SA.UI.showFinale({ levelId: L.id, stars, coins: coinsEarned + bonus, before: beforeThumb, after });
  }
  function release() {
    if (!ptr.down) return;
    ptr.down = false; SA.Audio.stopTool(); document.body.classList.remove('gesturing');
    if (def && MECH[def.type] && MECH[def.type].up && st && st.phase === 'play') MECH[def.type].up();
  }

  // What the client wears right now: only things from finished steps, the open shop, or everything at the end.
  function lookNow() {
    const look = previewLook || SA.State.data.look, open = trying || (G.phase === 'style' ? def.cats : []), fin = G.phase === 'finale', o = {};
    FACE_CATS.concat(WEAR_CATS).forEach(c => { const has = L.steps.some(s => (C.steps[s].cats || []).includes(c)); o[c] = applied[c] || open.includes(c) || (fin && (has || FACE_CATS.includes(c))) ? look[c] : null; });
    return o;
  }
  function makeupOf(look) { const m = F.lookMakeup(look); Object.keys(stepMk).forEach(k => { m[k] = stepMk[k]; }); return m; }
  function dress() {
    const l = lookNow(); art.mk = makeupOf(l);
    if (F.setTied(art, F.upLook(art, l.hairdo)) !== art.zoneTied) { art.zoneTied = art.tied; zones = {}; }
    return { hairdo: l.hairdo, top: wear.top || l.top, acc: wear.acc.concat(l.acc ? [l.acc] : []), clip: wear.clip };
  }

  // ---------- public API ----------
  G.start = async function (levelId) {
    const mine = ++token;
    release(); L = C.levels.find(l => l.id === levelId); def = null; st = null; trying = null; previewLook = null; bubble = null;
    G.active = true; G.frozen = false; G.phase = 'load'; art = F.build(L.head); SA.FX.clear();
    aim(); desk.y = desk.goal = view.h - view.bottom;
    const need = F.needs(art).concat(G.common, ART.accAt && L.steps.includes('jewels') ? ['acc'] : [], ART.mini && L.steps.includes('dress') ? ['mini'] : []);
    F.pin(need);
    if (!need.every(F.has)) { SA.UI.setBusy(true); SA.SDK.loading(true); try { await F.loadAll(need); } catch (e) { SA.SDK.loading(false); if (mine === token) { SA.UI.setBusy(false); SA.UI.loadFailed(levelId); } return; } SA.SDK.loading(false); await SA.Clock.active(); }
    if (mine !== token || !G.active) return;
    SA.UI.setBusy(false); SA.Audio.prepare(L.steps.map(s => C.steps[s].sound)); begin(); SA.SDK.event('level_started', L.id);
    // the rest of the level loads while she is being taken care of
    const later = (art.salon && L.steps.some(s => (C.steps[s].cats || []).includes('hairdo')) ? F.needsHairdo(art) : []).concat(L.steps.includes('dress') ? topsFor(L).map(t => 'top_' + t.kind) : [], L.steps.some(s => (C.steps[s].cats || []).includes('top')) ? ['mini', 'acc'].concat(topOf()) : [], ['acc']);
    F.pin(need.concat(later));
    for (const n of later) { if (mine !== token) return; try { await F.load(n); } catch (e) { /* drawn without it, tried again when needed */ } }
  };
  const topOf = () => { const t = F.itemOf(SA.State.data.look.top); return t && t.kind ? ['top_' + t.kind] : []; };
  function begin() {
    F.setScale(SA.gfxScale || 1.5); pool = []; layers = {}; cmp = null; fill = null;
    F.use(art); zones = {}; applied = {}; stepMk = {}; art.mk = {}; art.zoneTied = art.tied; wear = { top: null, acc: [], clip: false };
    replay = SA.State.level(L.id).stars > 0;
    genDirt(); genUneven(); genTangles();
    beforeThumb = F.thumbnail(art, 260, { wince: 1, mid: (g) => { skinLayers(g, 0); hairLayers(g, 0); } });
    stepStars = []; coinsEarned = 0; stepIdx = -1;
    Object.assign(face, { eye: 0, happy: 0, wince: 0, blink: 2, b: 0 });
    tool.x = view.w * 0.62; tool.y = view.h * 0.7;
    setMood('neutral', 0);
    const [name, req] = SA.tLevel(L); say(name + ': ' + req, 4.6, true);
    nextStep(); aim(true);
  }
  G.stop = function () { token++; release(); G.active = false; G.phase = 'idle'; trying = null; layers = {}; pool = []; cmp = null; fill = null; SA.FX.clear(); bubble = null; SA.UI.setBusy(false); };
  G.restart = function () { G.start(L.id); };
  G.common = ['room', 'tools', 'items'].filter(n => ART[n]); // pictures every level needs
  G.levelId = () => (L ? L.id : 1);
  G.canSkip = () => G.phase === 'play' && !!st && st.phase === 'play';
  G.skip = function () { if (G.canSkip()) finish(true); };
  G.setPreviewLook = function (look) { previewLook = look; };
  G.tryOn = function (cats) { trying = G.phase === 'play' ? cats : null; aim(); }; // shop opened from the HUD: show the makeup on her
  G.styleDone = function () { if (def && def.cats) def.cats.forEach(c => { applied[c] = true; }); previewLook = null; SA.UI.openStyle(false); nextStep(); };
  G.inStyleStep = () => G.phase === 'style';
  G.aim = aim;
  // pictures of the current client for the style shop
  G.lookThumb = function (look, size, cat) {
    if (!art || !F.has(art.id)) return F.canvas(size, size * 1.18);
    const J = art.J, i = J.iris[1], box = cat === 'liner' || cat === 'lashes' ? [i[0] - 62, i[1] - 80, 134, 158] : cat === 'hairdo' ? [40, Math.min(30, art.head.top - 60), 680, 802] : null;
    const l = Object.assign({}, look); if (!art.salon) l.hairdo = null; const wearsNow = cat === 'hairdo' ? {} : { top: wear.top, acc: wear.acc, clip: wear.clip };
    return F.thumbnail(art, size, Object.assign({ mk: makeupOf(l), hairdo: cat === 'hairdo' ? l.hairdo : lookNow().hairdo, box }, wearsNow));
  };
  G.lookKey = (cat, look) => [L.id, stepIdx, cat === 'hairdo' ? '' : JSON.stringify([look.lips, look.blush, look.shadow, look.liner, look.lashes, look.glow, look.sticker])].join('|');
  G.goodsPic = function (it, size) { const z = Math.min(2, window.devicePixelRatio || 1), c = F.canvas(size * z, size * z); goods(c.getContext('2d'), it, size * z / 2, size * z / 2, size * z * 0.86, size * z / 2); return c; };
  const wares = () => ['mini', 'acc'].filter(n => n === 'mini' ? ART.mini : ART.accAt);
  G.goodsLoaded = () => wares().every(F.has);
  G.goodsReady = () => F.loadAll(wares());
  G.hairReady = () => F.loadAll(F.needsHairdo(art));
  G.hairLoaded = () => F.needsHairdo(art).every(F.has);

  G.resize = function (w, h) {
    view.w = w; view.h = h;
    if (G.active) aim(true);
  };

  G.update = function (dt) {
    if (!G.active) return;
    if (G.frozen) { if (trying) { clock += dt; animate(dt); } return; }
    SA.FX.update(dt); clock += dt;
    if (G.phase === 'load') return;
    if (bubble) { bubble.t += dt; if (bubble.t > bubble.life) bubble = null; }
    bubbleCd -= dt;
    if (mood.t > 0) { mood.t -= dt; if (mood.t <= 0) mood.kind = 'neutral'; }
    animate(dt);
    if (performance.now() - ptr.lastMove > 60) ptr.speed *= Math.exp(-dt * 10);
    SA.Audio.setIntensity(ptr.down ? ptr.speed : 0, (ptr.tx - W / 2) / (W / 2));
    if (!ptr.down) { const rx = view.w / 2 + Math.min(view.w * 0.3, 260 * rect.s), ry = desk.y - Math.min(74, view.h * 0.09); tool.x += (rx - tool.x) * Math.min(1, dt * 8); tool.y += (ry - tool.y) * Math.min(1, dt * 8); }
    if (G.phase !== 'play' || !st) return;
    st.t += dt;
    const M = MECH[def.type];
    if (M && M.update) M.update(dt);
    if (st.phase === 'play') {
      const p = doneCount / total;
      if (p > st.best + 0.0005) { st.best = p; st.idle = 0; st.blink = null; idleSaid = false; } else st.idle += dt;
      SA.UI.setProgress(p);
      if (CALM[def.type]) SA.UI.setCalm(calmShare());
      const S = C.step;
      if (p >= S.completeAt || (p >= S.softCompleteAt && st.idle >= S.softIdle) || (BRUSH[def.type] && p >= S.autoCompleteAt && st.idle >= S.autoIdle)) finish(false);
      else if (st.idle >= S.blinkIdle && !ptr.down && BRUSH[def.type]) {
        st.blinkT -= dt;
        if (!st.blink || st.blinkT <= 0) { st.blink = remainingCells(30); st.blinkT = 1; }
      }
      if (st.idle > 9 && !idleSaid && !ptr.down) { idleSaid = true; say('idle', 2); }
      if (st.t >= S.skipDelay) SA.UI.showSkip(true);
    } else if (st.phase === 'finishing') {
      st.ft += dt;
      if (st.ft >= 0.7) { bake(); st.phase = 'done'; st.ft = 0; }
    } else if (st.phase === 'done') {
      st.ft += dt;
      if (st.ft >= (DRAG[def.type] ? 1.1 : 0.6)) nextStep();
    }
  };
  // camera, counter, eyelids and mouth glide towards where they should be
  function animate(dt) {
    const k = 1 - Math.exp(-dt * 5.5); ['x', 'y', 's'].forEach(p => { rect[p] += (goal[p] - rect[p]) * k; }); desk.y += (desk.goal - desk.y) * k;
    const sleepy = G.phase === 'play' && def && def.eyes === 'closed' && !trying, to = (v, t, r) => { const d = t - v, m = dt * r; return Math.abs(d) <= m ? t : v + Math.sign(d) * m; };
    face.blink -= dt; if (face.blink <= 0) { face.b = 1; face.blink = 2.2 + Math.random() * 3.4; } else if (face.b > 0) face.b = Math.max(0, face.b - dt * 5.5);
    const lids = sleepy ? 1 : mood.kind === 'wince' ? 1 : Math.sin(Math.PI * Math.min(1, face.b * 1.1));
    face.eye = sleepy || face.b <= 0 ? to(face.eye, lids, 5) : Math.max(lids, face.eye - dt * 5);
    face.happy = to(face.happy, mood.kind === 'happy' ? 1 : 0, 5); face.wince = to(face.wince, mood.kind === 'wince' ? 1 : 0, 6);
  }

  // ---------- drawing ----------
  function drawLayer(g, name, fading, comp, alpha) {
    const vanish = def && (def.type === 'erase' || def.absorb || def.type === 'peel'), c = shown(name, fading); if (!c) return;
    const a = (alpha == null ? 1 : alpha) * (fading && ((def.layer === name && vanish) || (name === 'burn' && def.absorb) || (name === 'uneven' && def.layer === 'found')) ? 1 - fading : 1);
    if (a <= 0) return;
    const [bx, by, bw, bh] = areaOf(name), z = c.width / W, put = (q, dx, dy) => q.drawImage(c, bx * z, by * z, bw * z, bh * z, bx + dx, by + dy, bw, bh);
    if (INK[name]) { F.ink(g, INK[name][0], art.skin, a, (q) => put(q, 0, 0)); return; }
    g.globalAlpha = a; if (comp) g.globalCompositeOperation = comp;
    if (name === 'mask') { g.globalCompositeOperation = 'multiply'; g.globalAlpha = a * 0.5; put(g, 1.4, 3.2); g.globalAlpha = a * 0.9; put(g, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = a * 0.74; } // the cream has thickness, and the shape of the face shows in it
    put(g, 0, 0);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  function skinLayers(g, fading) {
    drawLayer(g, 'uneven', fading, 'multiply'); drawLayer(g, 'burn', fading, 'multiply'); drawLayer(g, 'dirt', fading);
    drawLayer(g, 'found', fading, null, st && st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.55) : 1);
    ['lidL', 'cheekL', 'lipstick', 'mask'].forEach(n => drawLayer(g, n, fading));
    if (layers.glow) { drawLayer(g, 'glow', fading, 'soft-light', 0.6); drawLayer(g, 'glow', fading, 'screen', F.lum(art.skin) > 0.5 ? 0.3 : 0.22); }
    drawLayer(g, 'foam', fading); drawLayer(g, 'drops', 0, null, st && st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.5) : 1);
  }
  function hairLayers(g, fading) {
    if (!art.salon || art.tied) return;
    drawLayer(g, 'tangle', fading); drawLayer(g, 'hairWet', fading, 'multiply', 0.62); drawLayer(g, 'hairFoam', fading);
    const k = F.lum(art.hair) > 0.3 ? 1 : 1.5; drawLayer(g, 'shine', fading, 'soft-light', Math.min(1, 0.62 * k)); drawLayer(g, 'shine', fading, 'screen', 0.07 * k);
  }
  G.render = function (g) {
    if (!G.active) return;
    SA.FX.room(g, view.w, view.h);
    if (G.phase === 'load') { SA.FX.counter(g, view.w, view.h, desk.y, true); return; }
    const o = dress(), fading = st && st.phase === 'finishing' ? Math.min(1, st.ft / 0.7) : 0, playing = G.phase === 'play' && st, M = playing && MECH[def.type];
    const hidden = playing && def.type === 'sort' && st.phase !== 'done';
    if (!hidden) {
      const br = 1 + 0.0024 * Math.sin(clock * 1.6); // she breathes
      g.save(); g.translate(rect.x, rect.y); g.scale(rect.s, rect.s); g.translate(0, 1000 * (1 - br)); g.scale(1, br);
      F.drawFace(g, art, face.eye, face.happy, face.wince);
      skinLayers(g, fading);
      if (playing && def.zone === 'body') F.drawHair(g, art); // the lather goes under the hair
      F.dressUp(g, art, o, (q) => hairLayers(q, fading));
      if (M && M.render && (st.phase !== 'done' || DRAG[def.type]) && !trying) M.render(g);
      if (st && st.blink && st.phase === 'play' && !trying) st.blink.forEach((i, k) => { const a = 0.5 + 0.5 * Math.sin(st.t * 5 + k * 1.7), z = (3 + 5 * a) / Math.max(0.6, rect.s); SA.FX.twinkle(g, cellX(i), cellY(i), z, 'rgba(255,255,255,' + (0.35 + 0.6 * a) + ')'); });
      g.restore();
    }
    SA.FX.counter(g, view.w, view.h, desk.y, !(playing && DRAG[def.type]));
    if (M && M.over) M.over(g);
    if (trying) { SA.FX.render(g); return; }
    if (playing && st.phase === 'play' && !ptr.down && ((st.first && !st.touched) || st.idle >= C.step.blinkIdle)) drawHint(g);
    if (playing && def.tool) {
      const col = def.tool === 'brush' ? (def.color || L.mask || '#8fc79a') : (def.tool === 'mbrush' || def.tool === 'lipstick') ? paintColor()[0] : (stepId === 'toner' ? '#ffd3e0' : null);
      SA.FX.drawTool(g, def.tool, tool.x, tool.y, clamp(rect.s, 0.6, 1.25), ptr.down, col, clock);
    }
    SA.FX.render(g);
    if (bubble) drawBubble(g);
  };

  function drawHint(g) {
    const M = MECH[def.type]; let p;
    if (M) { p = M.hint(); if (!p) return; }
    else { const i = st.blink && st.blink.length ? st.blink[st.blink.length >> 1] : -1, c = i >= 0 ? [cellX(i), cellY(i)] : st.c, r = Math.min(70, def.radius * 1.5) * rect.s; p = toScr(c[0], c[1]); if (def.dir === 'down') p[1] += (((st.t * 0.7) % 1) - 0.5) * 150 * rect.s; else { p[0] += Math.sin(st.t * 2.6) * r; p[1] += Math.sin(st.t * 5.2) * r * 0.32; } }
    SA.FX.hand(g, p[0], p[1], clamp(Math.min(view.w, view.h) / 9, 44, 74), clock);
  }

  function drawBubble(g) {
    const b = bubble, k = Math.min(1, b.t * 6, (b.life - b.t) * 4);
    if (k <= 0) return;
    const fs = clamp(Math.min(view.w, view.h) / 34, 13, 19);
    g.font = '800 ' + fs + 'px Nunito, "Trebuchet MS", "Segoe UI", sans-serif';
    const maxW = Math.min(260, view.w * 0.55), words = b.text.split(' '), lines = []; let line = '';
    words.forEach(w => { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; });
    lines.push(line);
    const lw = Math.max(...lines.map(l => g.measureText(l).width)), pad = fs * 0.8, bw = lw + pad * 2, bh = lines.length * fs * 1.25 + pad * 1.3;
    const side = toScr(CX + (art.salon && !art.tied ? art.head.hw[1] - CX - 20 : 178), art.head.top + 150), wide = side[0] + bw + 12 < view.w - SA.UI.styleInset().right; // beside the head when there is room, else over it
    const [ax, ay] = wide ? side : toScr(CX + 96, art.head.top + 26), bx = clamp(ax, 8, view.w - SA.UI.styleInset().right - bw - 8), by = clamp(ay - bh - 16, view.top + 2, view.h - bh - 30), r = 16;
    g.save(); g.globalAlpha = k; const z = 0.85 + 0.15 * k;
    g.translate(bx + 30, by + bh); g.scale(z, z); g.translate(-(bx + 30), -(by + bh));
    const path = () => { g.beginPath(); g.moveTo(bx + r, by); g.arcTo(bx + bw, by, bx + bw, by + bh, r); g.arcTo(bx + bw, by + bh, bx, by + bh, r); g.lineTo(bx + 38, by + bh); g.quadraticCurveTo(bx + 28, by + bh + 12, bx + 13, by + bh + 15); g.quadraticCurveTo(bx + 21, by + bh + 7, bx + 21, by + bh); g.arcTo(bx, by + bh, bx, by, r); g.arcTo(bx, by, bx + bw, by, r); g.closePath(); };
    g.save(); g.translate(0, 4); g.fillStyle = 'rgba(90,40,90,0.22)'; path(); g.fill(); g.restore();
    g.fillStyle = '#ffffff'; path(); g.fill();
    g.fillStyle = '#5a3d7a'; g.textBaseline = 'top'; g.textAlign = 'left';
    lines.forEach((l, i) => g.fillText(l, bx + pad, by + pad * 0.7 + i * fs * 1.25));
    g.restore();
  }

  // ---------- input ----------
  G.pointerDown = function (e, sx, sy) {
    if (!G.active || G.frozen || G.phase !== 'play' || !st || st.phase !== 'play') return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    if (e.isPrimary === false || (ptr.down && e.pointerId !== ptr.id)) return false; // a second finger never steals the stroke
    const edge = 16;
    if (e.pointerType !== 'mouse' && (sx < edge || sy < edge || sx > view.w - edge || sy > view.h - edge)) return false;
    const special = MECH[def.type];
    ptr.down = true; ptr.id = e.pointerId;
    // drag-and-tap mechanics act right under the finger; brush tools float above it
    ptr.offset = (!special || def.type === 'trace') && e.pointerType !== 'mouse' && SA.State.data.settings.offset ? 50 : 0;
    tool.x = sx; tool.y = sy - ptr.offset;
    [ptr.tx, ptr.ty] = toTex(tool.x, tool.y);
    ptr.lastMove = performance.now(); ptr.speed = 0;
    st.touched = true; st.blink = null;
    if (def.sound && def.type !== 'peel') SA.Audio.startTool(def.sound);
    document.body.classList.add('gesturing');
    if (special) { if (special.down) special.down(ptr.tx, ptr.ty, sx, sy); }
    else brushStamp(ptr.tx, ptr.ty, 0);
    return true;
  };
  G.pointerMove = function (e, sx, sy) {
    if (!G.active || G.frozen) return;
    if (!ptr.down) { if (e.pointerType === 'mouse' && G.phase === 'play' && sx > 0) { tool.x = sx; tool.y = sy; } return; }
    if (e.pointerId !== ptr.id) return;
    tool.x = sx; tool.y = sy - ptr.offset;
    const [nx, ny] = toTex(tool.x, tool.y), dx = nx - ptr.tx, dy = ny - ptr.ty, d = Math.hypot(dx, dy);
    const now = performance.now(), mdt = Math.max(1 / 240, (now - ptr.lastMove) / 1000);
    ptr.lastMove = now;
    ptr.speed += (Math.min(1, (d / mdt) / 1300) - ptr.speed) * 0.35;
    if (d > 0 && st && st.phase === 'play') {
      if (d > 1.5) ptr.ang = Math.atan2(dy, dx);
      const M = MECH[def.type], working = !M || def.type === 'trace' || (def.type === 'peel' && st.grab);
      if (CALM[def.type] && working) {
        if (ptr.speed > C.step.roughSpeed) {
          st.rough += mdt;
          if (mood.kind !== 'wince') setMood('wince', 0.6);
          if (bubbleCd <= 0) say('rough');
        } else if (ptr.speed > 0.05) {
          st.smooth += mdt; gentleT += mdt;
          if (mood.kind === 'neutral') setMood('happy', 0.5);
          if (gentleT > 5 && bubbleCd <= 0) { gentleT = 0; say(def.react || 'good'); }
        }
      }
      if (M) { if (M.move) M.move(nx, ny, sx, sy); }
      else if (def.dir === 'down' && dy <= Math.abs(dx) * 0.4) { /* the comb only works top-down */ }
      else {
        const step = Math.max(2, def.radius * 0.3), n = Math.ceil(d / step);
        for (let k = 1; k <= n; k++) brushStamp(ptr.tx + dx * k / n, ptr.ty + dy * k / n, d / n);
        particles();
      }
    }
    ptr.tx = nx; ptr.ty = ny;
  };
  function particles() {
    if (Math.random() > 0.25 + ptr.speed) return;
    const s = clamp(rect.s, 0.5, 1.3), j = () => (Math.random() - 0.5) * 100 * s;
    if (def.type === 'lather') SA.FX.spawn('bubble', tool.x + j(), tool.y, (Math.random() - 0.5) * 30, -40 - Math.random() * 40, 1 + Math.random(), 3 + Math.random() * 6);
    else if (def.sound === 'dryer') SA.FX.spawn('sparkle', tool.x + j(), tool.y + 30 * s, j(), 60, 0.5, 3 + Math.random() * 3, '#fff1d0');
    else if (def.sound === 'water') SA.FX.spawn('drop', tool.x + j(), tool.y + 20 * s, (Math.random() - 0.5) * 60, 40, 0.8, 4 + Math.random() * 3, 'water');
    else if (def.layer === 'dirt' && L.dirt.type === 'glitter') for (let k = 0; k < 2; k++) SA.FX.spawn('sparkle', tool.x + j(), tool.y + j(), j(), -60, 0.7, 4 + Math.random() * 4, GLITTER[Math.floor(Math.random() * GLITTER.length)]);
    else if (def.layer === 'dirt' && L.dirt.type === 'sand') SA.FX.spawn('drop', tool.x + j(), tool.y + 10, j(), 20, 0.6, 2.2, 'rgba(214,178,118,0.95)');
    else SA.FX.spawn('sparkle', tool.x + j(), tool.y + j(), 0, -20, 0.6, 4 + Math.random() * 4, '#ffffff');
  }
  G.pointerUp = function (e) {
    if (!ptr.down) return;
    if (e && e.pointerId != null && e.pointerId !== ptr.id && e.type !== 'blur') return;
    release();
  };
  G.cancelInput = release;
  return G;
})();
