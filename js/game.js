// Level scene + Step Engine.
// Brush mechanics (erase / lather / paint) use a coverage grid; special mechanics
// (tap / trace / pluck / place / peel) use their own objects but share progress, stars and hints.
window.SA = window.SA || {};

SA.Game = (function () {
  const C = SA.CONFIG, W = C.tex.w, H = C.tex.h, CS = C.cell;
  const GW = Math.ceil(W / CS), GH = Math.ceil(H / CS), NC = GW * GH;
  const grid = new Float32Array(NC), target = new Uint8Array(NC);
  const BRUSH = { erase: 1, lather: 1, paint: 1 };
  const CALM = { erase: 1, lather: 1, paint: 1, trace: 1, peel: 1 };
  const GLITTER = ['#ff7ab8', '#7ad7ff', '#ffe066', '#c49bff', '#ffffff', '#9ff2c4'];
  const HAIR_L = { hairWet: 1, hairFoam: 1, shine: 1 };
  // translucent paint layers: painted flat, shown at this alpha (no blotchy build-up)
  const LA = { shine: 0.3, hairWet: 0.5, found: 0.4, lidL: 0.62, cheekL: 0.34 };
  let zones = {}, tangles = [], applied = {}, scratchC = null, hairOn = false, replay = false;
  let wear = { top: null, acc: [], clip: false };

  const G = { active: false, frozen: false, phase: 'idle' };
  let L = null, art = null, layers = {}, spots = [], beforeThumb = null;
  let stepIdx = -1, stepId = null, def = null, total = 1, doneCount = 0;
  let st = null, stepStars = [], coinsEarned = 0, fillCanvas = null, previewLook = null;
  const rect = { x: 0, y: 0, s: 1 }, view = { w: 1, h: 1 };
  const ptr = { down: false, id: null, offset: 0, tx: 0, ty: 0, speed: 0, lastMove: 0 };
  const tool = { x: 0, y: 0 };
  const mood = { kind: 'neutral', t: 0 };
  let bubble = null, bubbleCd = 0, gentleT = 0, idleSaid = false, bg = null;

  // ---------- helpers ----------
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // every write to a layer goes through ctxOf: it marks the layer non-empty and bumps its version
  const ctxOf = (c) => { c._used = true; c._v = (c._v || 0) + 1; return c.getContext('2d'); };
  function wipe(c) { c.getContext('2d').clearRect(0, 0, W, H); c._used = false; c._v = (c._v || 0) + 1; }
  const toTex = (sx, sy) => [(sx - rect.x) / rect.s, (sy - rect.y) / rect.s];
  const toScr = (tx, ty) => [rect.x + tx * rect.s, rect.y + ty * rect.s];
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
  function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function tone(hex, amt, a) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, v + amt)));
    return 'rgba(' + c.join(',') + ',' + a + ')';
  }
  // coverage zones by name (face skin, hair, lips, lids, cheeks), built lazily per level
  function zoneOf(name) {
    name = name || 'face';
    if (!zones[name]) {
      const z = new Uint8Array(NC);
      for (let gy = 0; gy < GH; gy++) for (let gx = 0; gx < GW; gx++) {
        if (SA.Face.inArea(name, (gx + 0.5) * CS, (gy + 0.5) * CS)) z[gy * GW + gx] = 1;
      }
      zones[name] = z;
    }
    return zones[name];
  }
  function scratch() { if (!scratchC) scratchC = SA.Face.canvas(W, H); return scratchC; }
  function forCells(tx, ty, r, fn) {
    const x0 = Math.max(0, Math.floor((tx - r) / CS)), x1 = Math.min(GW - 1, Math.floor((tx + r) / CS));
    const y0 = Math.max(0, Math.floor((ty - r) / CS)), y1 = Math.min(GH - 1, Math.floor((ty + r) / CS));
    const r2 = r * r;
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
      const dx = (gx + 0.5) * CS - tx, dy = (gy + 0.5) * CS - ty, d2 = dx * dx + dy * dy;
      if (d2 <= r2) fn(gy * GW + gx, Math.sqrt(d2) / r);
    }
  }
  function randomZonePoint(R, avoid, minD, zname) {
    if (zname && zname !== 'face') {
      const z = zoneOf(zname);
      for (let k = 0; k < 400; k++) {
        const i = Math.floor(R() * NC); if (!z[i]) continue;
        const x = (i % GW + 0.5) * CS, y = (Math.floor(i / GW) + 0.5) * CS;
        if (y > 660 || (avoid && avoid.some(p => dist(p.x, p.y, x, y) < minD))) continue;
        return { x, y };
      }
      return { x: 300 - art.geo.f.cheek - 30, y: 420 };
    }
    for (let k = 0; k < 200; k++) {
      const x = 150 + R() * 300, y = 280 + R() * 360;
      if (!SA.Face.inZone(x, y)) continue;
      if (avoid && avoid.some(p => dist(p.x, p.y, x, y) < minD)) continue;
      return { x, y };
    }
    return { x: 300, y: 470 };
  }
  // Sample a polyline / curve into points; returns [{x,y}]
  function quadPts(a, c, b, step) {
    const len = dist(a[0], a[1], c[0], c[1]) + dist(c[0], c[1], b[0], b[1]);
    const n = Math.max(2, Math.ceil(len / (step || 6))), out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push({ x: u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], y: u * u * a[1] + 2 * u * t * c[1] + t * t * b[1] });
    }
    return out;
  }

  // ---------- client mood & speech ----------
  function setMood(kind, dur) {
    if (def && def.tint && G.phase === 'play' && st && st.phase === 'play') kind = 'neutral'; // keep the lips still while painting them
    mood.kind = kind; mood.t = dur;
  }
  function say(textOrKind, life, raw) {
    const text = raw ? textOrKind : SA.tReact(textOrKind);
    bubble = { text, t: 0, life: life || 1.8 };
    bubbleCd = 2.2;
  }

  // ---------- dirt generators ----------
  function drawStrokes(g, polys, width, col) {
    g.strokeStyle = col; g.lineWidth = width; g.lineCap = 'round'; g.lineJoin = 'round';
    polys.forEach(p => { g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.stroke(); });
    polys.forEach(p => p.forEach((q, i) => { if (i % 2 === 0) spots.push({ x: q.x, y: q.y, r: width / 2 + 9 }); }));
  }

  const DIRT = {
    spots(g, R, D) {
      const [cr, cg, cb] = D.color;
      while (spots.length < D.count) { const p = randomZonePoint(R); spots.push({ x: p.x, y: p.y, r: 20 + R() * 22 }); }
      spots.forEach(s => {
        for (let k = 0; k < 6; k++) {
          const ox = (R() - 0.5) * s.r * 0.9, oy = (R() - 0.5) * s.r * 0.9, rr = s.r * (0.45 + R() * 0.4);
          const gr = g.createRadialGradient(s.x + ox, s.y + oy, 0, s.x + ox, s.y + oy, rr);
          gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',0.75)'); gr.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
          g.fillStyle = gr; g.beginPath(); g.arc(s.x + ox, s.y + oy, rr, 0, 6.28); g.fill();
        }
        g.fillStyle = 'rgba(' + (cr - 25) + ',' + (cg - 25) + ',' + (cb - 25) + ',0.6)';
        for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(s.x + (R() - 0.5) * s.r, s.y + (R() - 0.5) * s.r, 2 + R() * 4, 0, 6.28); g.fill(); }
      });
    },
    sand(g, R, D) {
      const [cr, cg, cb] = D.color;
      while (spots.length < D.count) { const p = randomZonePoint(R); spots.push({ x: p.x, y: p.y, r: 22 + R() * 18 }); }
      spots.forEach(s => {
        const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',0.45)'); gr.addColorStop(1, 'rgba(' + cr + ',' + cg + ',' + cb + ',0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.28); g.fill();
        for (let k = 0; k < 80; k++) {
          const a = R() * 6.28, r = Math.sqrt(R()) * s.r, t = R();
          g.fillStyle = t < 0.5 ? 'rgb(' + cr + ',' + cg + ',' + cb + ')' : t < 0.85 ? 'rgb(' + (cr - 50) + ',' + (cg - 50) + ',' + (cb - 40) + ')' : '#fff8e8';
          g.beginPath(); g.arc(s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, 1.3 + R() * 2, 0, 6.28); g.fill();
        }
      });
    },
    glitter(g, R, D) {
      while (spots.length < D.count) { const p = randomZonePoint(R, spots, 50); spots.push({ x: p.x, y: p.y, r: 26 + R() * 16 }); }
      spots.forEach(s => {
        const gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r);
        gr.addColorStop(0, 'rgba(230,180,255,0.35)'); gr.addColorStop(1, 'rgba(230,180,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.28); g.fill();
        for (let k = 0; k < 50; k++) {
          const a = R() * 6.28, r = Math.sqrt(R()) * s.r, x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r, z = 2 + R() * 3.5;
          g.fillStyle = GLITTER[Math.floor(R() * GLITTER.length)];
          g.beginPath(); g.moveTo(x, y - z); g.lineTo(x + z * 0.6, y); g.lineTo(x, y + z); g.lineTo(x - z * 0.6, y); g.closePath(); g.fill();
        }
      });
    },
    doodle(g, R, D) {
      const col = 'rgba(' + D.color.join(',') + ',0.85)', polys = [];
      // curly mustache
      polys.push(quadPts([298, 508], [270, 500], [246, 514]).concat(quadPts([246, 514], [228, 520], [236, 498])));
      polys.push(quadPts([302, 508], [330, 500], [354, 514]).concat(quadPts([354, 514], [372, 520], [364, 498])));
      // heart on left cheek
      const h = []; for (let t = 0; t <= 6.3; t += 0.12) h.push({ x: 202 + 1.7 * 16 * Math.pow(Math.sin(t), 3), y: 466 - 1.7 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) });
      polys.push(h);
      // star on right cheek
      const s = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 13 : 32; s.push({ x: 398 + Math.cos(a) * r, y: 470 + Math.sin(a) * r }); }
      polys.push(s);
      // zigzag on forehead, swirl on chin
      polys.push([{ x: 250, y: 306 }, { x: 270, y: 292 }, { x: 290, y: 310 }, { x: 310, y: 292 }, { x: 330, y: 310 }, { x: 350, y: 294 }]);
      const sw = []; for (let t = 0; t < 14; t += 0.25) sw.push({ x: 300 + Math.cos(t) * (3 + t * 1.6), y: 618 + Math.sin(t) * (3 + t * 1.3) });
      polys.push(sw);
      drawStrokes(g, polys, 9, col);
    },
    mascara(g, R, D) {
      const col = 'rgba(' + D.color.join(',') + ',0.8)', polys = [];
      SA.Face.EYES.forEach(e => {
        const sm = g.createRadialGradient(e.x, e.y + 34, 2, e.x, e.y + 34, 40);
        sm.addColorStop(0, 'rgba(' + D.color.join(',') + ',0.45)'); sm.addColorStop(1, 'rgba(' + D.color.join(',') + ',0)');
        g.fillStyle = sm; g.beginPath(); g.ellipse(e.x, e.y + 34, 42, 18, 0, 0, 6.28); g.fill();
        spots.push({ x: e.x - 22, y: e.y + 40, r: 16 }, { x: e.x + 22, y: e.y + 40, r: 16 });
        for (let k = 0; k < 3; k++) {
          const x0 = e.x - 20 + k * 20 + (R() - 0.5) * 8, len = 70 + R() * 70, p = [];
          for (let y = 0; y <= len; y += 6) p.push({ x: x0 + Math.sin(y * 0.08 + k) * 5, y: e.y + 30 + y });
          polys.push(p);
        }
      });
      drawStrokes(g, polys, 8, col);
      // smudged lipstick
      const lp = quadPts([340, 556], [372, 560], [392, 590]);
      drawStrokes(g, [lp], 16, hexA(L.character.lips, 0.75));
    },
  };

  // frizzy knots in the hair for the comb step
  function genTangles() {
    tangles = [];
    if (!L.tangle) return;
    const g = ctxOf(layers.tangle), R = rng(L.tangle.seed), col = L.character.hair;
    for (let n = 0; n < L.tangle.count; n++) { const p = randomZonePoint(R, tangles, 64, 'hair'); tangles.push({ x: p.x, y: p.y, r: 42 }); }
    g.lineCap = 'round';
    tangles.forEach(t => {
      for (let k = 0; k < 70; k++) {
        const a = R() * 6.28, r = Math.sqrt(R()) * t.r * 0.85, x = t.x + Math.cos(a) * r, y = t.y + Math.sin(a) * r, rr = 5 + R() * 15, s = R() * 6;
        g.strokeStyle = R() < 0.5 ? tone(col, 55 + R() * 40, 0.75) : tone(col, -30, 0.8);
        g.lineWidth = 1 + R() * 1.6; g.beginPath(); g.arc(x, y, rr, s, s + 3.5 + R() * 2.5); g.stroke();
      }
      for (let k = 0; k < 6; k++) { // flyaways
        const a = R() * 6.28; g.strokeStyle = tone(col, 40, 0.7); g.lineWidth = 1;
        g.beginPath(); g.moveTo(t.x, t.y); g.quadraticCurveTo(t.x + Math.cos(a) * 40, t.y + Math.sin(a) * 10, t.x + Math.cos(a) * 60, t.y + Math.sin(a) * 50); g.stroke();
      }
    });
    g.globalCompositeOperation = 'destination-in'; g.drawImage(art.hairMask, 0, 0); g.globalCompositeOperation = 'source-over';
  }

  function genDirt() {
    if (!L.dirt) { spots = []; return; }
    const g = ctxOf(layers.dirt), R = rng(L.dirt.seed);
    spots = [];
    g.save(); SA.Face.clipSkin(g);
    DIRT[L.dirt.type || 'spots'](g, R, L.dirt);
    g.restore();
    if (L.sunburn) {
      const b = ctxOf(layers.burn);
      b.save(); b.clip(SA.Face.facePath);
      [[205, 470, 75], [395, 470, 75], [300, 462, 42], [300, 305, 60]].forEach(([x, y, r]) => {
        const gr = b.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(236,84,74,0.42)'); gr.addColorStop(1, 'rgba(236,84,74,0)');
        b.fillStyle = gr; b.beginPath(); b.arc(x, y, r, 0, 6.28); b.fill();
      });
      b.restore();
    }
  }

  // ---------- brush visuals ----------
  // lather: pre-rendered clumps of micro-foam (soft white body, many tiny translucent bubbles, light from top-left)
  const FOAM = [];
  function foamSprites() {
    for (let v = 0; v < 8; v++) {
      const S = 64, c = SA.Face.canvas(S, S), g = c.getContext('2d'), m = S / 2;
      const body = g.createRadialGradient(m - 4, m - 5, 2, m, m, m);
      body.addColorStop(0, 'rgba(255,255,255,0.95)'); body.addColorStop(0.55, 'rgba(250,251,255,0.8)'); body.addColorStop(1, 'rgba(240,244,252,0)');
      g.fillStyle = body; g.beginPath(); g.arc(m, m, m, 0, 6.28); g.fill();
      const sh = g.createRadialGradient(m + 6, m + 9, 2, m + 6, m + 9, m * 0.8); // self-shadow underneath
      sh.addColorStop(0, 'rgba(176,188,212,0.22)'); sh.addColorStop(1, 'rgba(176,188,212,0)');
      g.fillStyle = sh; g.beginPath(); g.arc(m, m, m, 0, 6.28); g.fill();
      const n = 22 + v * 3;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * (m - 9), x = m + Math.cos(a) * d, y = m + Math.sin(a) * d;
        const r = Math.random() < 0.8 ? 1.2 + Math.random() * 2.8 : 3.5 + Math.random() * 3.5;
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
        g.strokeStyle = 'rgba(190,204,226,0.55)'; g.lineWidth = 0.7; g.beginPath(); g.arc(x, y, r, 0.2, 3.6); g.stroke();
        if (r > 2.5) { g.strokeStyle = 'rgba(214,190,236,0.35)'; g.beginPath(); g.arc(x, y, r * 0.8, 3.3, 4.6); g.stroke(); } // faint film colour
        g.fillStyle = 'rgba(255,255,255,0.95)'; g.beginPath(); g.arc(x - r * 0.38, y - r * 0.38, Math.max(0.5, r * 0.24), 0, 6.28); g.fill();
      }
      FOAM.push(c);
    }
  }
  function bubbleDot(g, tx, ty, R) {
    if (!FOAM.length) foamSprites();
    const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * R * 0.9, s = 20 + Math.random() * 26;
    g.drawImage(FOAM[(Math.random() * FOAM.length) | 0], tx + Math.cos(a) * r - s / 2, ty + Math.sin(a) * r - s / 2, s, s);
  }
  function paintColor(d) {
    d = d || def;
    const ov = d === def && L.colors && L.colors[stepId];
    if (ov) return [ov, d.alpha != null ? d.alpha : 0.8];
    if (d.color === 'skin') return [L.character.skin, d.alpha];
    if (d.color) return [d.color, d.alpha != null ? d.alpha : (d.layer === 'glow' ? 0.45 : 0.92)];
    if (d.layer === 'mask') return [L.mask || '#8fc79a', 0.92];
    return ['#ffffff', 0.45];
  }
  function paintBlob(g, tx, ty, rr, d) {
    const [col, a0] = paintColor(d), a = LA[(d || def).layer] ? 1 : a0;
    const gr = g.createRadialGradient(tx, ty, 0, tx, ty, rr);
    gr.addColorStop(0, hexA(col, a)); gr.addColorStop(0.6, hexA(col, a)); gr.addColorStop(1, hexA(col, 0));
    g.fillStyle = gr; g.beginPath(); g.arc(tx, ty, rr, 0, 6.28); g.fill();
    if ((d || def).layer === 'mask' && !(d || def).color) {
      g.fillStyle = 'rgba(0,0,0,0.06)';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(tx + (Math.random() - 0.5) * rr, ty + (Math.random() - 0.5) * rr, 2 + Math.random() * 3, 0, 6.28); g.fill(); }
    }
  }
  function stampVisual(tx, ty, d) {
    const R = def.radius, g = ctxOf(layers[def.layer]);
    if (def.type === 'erase') {
      const rr = R * C.step.hitboxBonus;
      g.save(); g.globalCompositeOperation = 'destination-out';
      const gr = g.createRadialGradient(tx, ty, 0, tx, ty, rr);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(tx, ty, rr, 0, 6.28); g.fill(); g.restore();
      return;
    }
    g.save(); SA.Face.clipArea(g, def.zone);
    if (def.type === 'lather') {
      const gr = g.createRadialGradient(tx, ty, 0, tx, ty, R);
      gr.addColorStop(0, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(tx, ty, R, 0, 6.28); g.fill();
      const n = Math.min(6, Math.ceil(d / 8));
      for (let k = 0; k < n; k++) bubbleDot(g, tx, ty, R);
      if (def.grains) for (let k = 0; k < n; k++) {
        g.fillStyle = k % 2 ? '#d79a6a' : '#f0c7a0';
        const a = Math.random() * 6.28, r = Math.random() * R * 0.9;
        g.beginPath(); g.arc(tx + Math.cos(a) * r, ty + Math.sin(a) * r, 2.2, 0, 6.28); g.fill();
      }
    } else paintBlob(g, tx, ty, R * C.step.hitboxBonus);
    g.restore();
  }
  function makeFill() {
    const c = SA.Face.canvas(W, H), g = ctxOf(c);
    g.save(); SA.Face.clipArea(g, def.zone);
    if (def.type === 'lather') {
      const hair = def.zone === 'hair', body = def.zone === 'body';
      g.fillStyle = hair ? 'rgba(246,248,252,0.72)' : 'rgba(255,255,255,0.55)'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < (hair ? 1900 : 700); i++) bubbleDot(g, hair || body ? Math.random() * W : 130 + Math.random() * 340, body ? 630 + Math.random() * 90 : hair ? 90 + Math.random() * 630 : 250 + Math.random() * 420, 10);
    } else { const [col, a] = paintColor(); g.fillStyle = hexA(col, LA[def.layer] ? 1 : a); g.fillRect(0, 0, W, H); }
    g.restore();
    return c;
  }
  function brushStamp(tx, ty, d) {
    const R = def.radius;
    if (def.type === 'erase') {
      forCells(tx, ty, R * C.step.hitboxBonus, (i) => { if (target[i] && grid[i] > 0) { grid[i] = 0; doneCount++; } });
    } else if (def.type === 'lather') {
      if (d <= 0) return;
      const k = d / (R * 2.2);
      forCells(tx, ty, R, (i, q) => {
        if (!target[i] || grid[i] >= 1) return;
        grid[i] += k * (1 - q * 0.5);
        if (grid[i] >= 1) doneCount++;
      });
    } else {
      forCells(tx, ty, R * C.step.hitboxBonus, (i) => { if (target[i] && grid[i] < 1) { grid[i] = 1; doneCount++; } });
    }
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
  const GUA = [
    [[276, 505], [222, 512], [150, 455]], [[324, 505], [378, 512], [450, 455]],
    [[286, 628], [210, 610], [148, 515]], [[314, 628], [390, 610], [452, 515]],
    [[280, 338], [230, 316], [184, 344]], [[320, 338], [370, 316], [416, 344]],
  ];
  const EYE_T = SA.Face.EYES;

  const MECH = {
    tap: {
      setup() {
        st.drops = []; st.spawned = 0; st.R = rng(stepIdx * 31 + L.id);
        total = def.count;
        for (let k = 0; k < 3; k++) this.spawn();
      },
      spawn() {
        if (st.spawned >= def.count) return;
        const p = randomZonePoint(st.R, st.drops.filter(d => !d.hit), 95, def.zone);
        st.drops.push({ x: p.x, y: p.y, r: 34, age: 0, hit: false, pop: 0 });
        st.spawned++;
      },
      down(tx, ty) {
        let best = null, bd = 1e9;
        st.drops.forEach(d => { if (d.hit) return; const q = dist(d.x, d.y, tx, ty); if (q < d.r * 1.5 && q < bd) { bd = q; best = d; } });
        if (!best) return;
        best.hit = true; doneCount++;
        const g = ctxOf(layers[def.layer]); g.save(); SA.Face.clipArea(g, def.zone); paintBlob(g, best.x, best.y, 70); g.restore();
        const [sx, sy] = toScr(best.x, best.y);
        for (let k = 0; k < 8; k++) { const a = k * 0.785; SA.FX.spawn(def.sfx === 'spritz' ? 'sparkle' : 'drop', sx, sy, Math.cos(a) * 90, Math.sin(a) * 90 - 60, 0.5, 4, hexA(def.color || '#ffffff', 0.9)); }
        (SA.Audio[def.sfx] || SA.Audio.tap)();
        tool.x = sx; tool.y = sy;
        setMood('happy', 0.5);
        if (doneCount % 5 === 0 && bubbleCd <= 0) say('good');
        this.spawn();
      },
      update(dt) { st.drops.forEach(d => { d.age += dt; if (d.hit) d.pop += dt; }); },
      render(g) {
        st.drops.forEach(d => {
          if (d.hit) {
            if (d.pop > 0.5) return;
            g.strokeStyle = 'rgba(255,255,255,' + (1 - d.pop * 2) + ')'; g.lineWidth = 4;
            g.beginPath(); g.arc(d.x, d.y, d.r + d.pop * 90, 0, 6.28); g.stroke();
            return;
          }
          const s = Math.min(1, d.age * 4), pulse = (d.age * 1.4) % 1;
          g.strokeStyle = 'rgba(255,255,255,' + (0.8 - pulse * 0.8) + ')'; g.lineWidth = 3;
          g.beginPath(); g.arc(d.x, d.y, d.r * (1 + pulse * 0.6), 0, 6.28); g.stroke();
          g.save(); g.translate(d.x, d.y); g.scale(s, s);
          g.fillStyle = hexA(def.color === '#ffffff' ? '#cfe6ff' : def.color, 0.9);
          g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(20, 2, 0, 16); g.quadraticCurveTo(-20, 2, 0, -24); g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 2.5; g.stroke();
          g.fillStyle = '#fff'; g.beginPath(); g.ellipse(-5, -2, 3.5, 6, 0.3, 0, 6.28); g.fill();
          g.restore();
        });
      },
      hint() { const d = st.drops.find(q => !q.hit); return d ? [d.x, d.y, 0] : null; },
    },

    trace: {
      setup() {
        st.paths = (def.paths === 'curls' ? curlPaths() : GUA).map(([a, c, b]) => ({ pts: quadPts(a, c, b, 8), idx: 0 }));
        st.pi = 0; total = st.paths.reduce((s, p) => s + p.pts.length - 1, 0);
      },
      move(tx, ty) {
        const P = st.paths[st.pi]; if (!P) return;
        const end = Math.min(P.pts.length - 1, P.idx + 6);
        let adv = P.idx;
        for (let k = P.idx + 1; k <= end; k++) if (dist(tx, ty, P.pts[k].x, P.pts[k].y) < 44) adv = k;
        if (adv > P.idx) {
          const g = ctxOf(layers[def.layer]); g.save(); SA.Face.clipArea(g, def.zone);
          for (let k = P.idx + 1; k <= adv; k++) {
            paintBlob(g, P.pts[k].x, P.pts[k].y, 26);
            if (def.paths === 'curls' && k % 3 === 0) { // spiral curl highlight
              g.strokeStyle = '#ffffff'; g.lineWidth = 2.5;
              g.beginPath(); g.ellipse(P.pts[k].x, P.pts[k].y, 15, 9, 0.5, 0, 5.2); g.stroke();
            }
          }
          g.restore();
          doneCount += adv - P.idx; P.idx = adv;
          if (P.idx >= P.pts.length - 1) {
            st.pi++; SA.Audio.star();
            const [sx, sy] = toScr(P.pts[P.idx].x, P.pts[P.idx].y); SA.FX.burst(sx, sy, 12, 160);
          }
        }
      },
      render(g) {
        const t = st.t;
        st.paths.forEach((P, i) => {
          const pts = P.pts, cur = i === st.pi;
          if (P.idx > 0) {
            g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 10; g.lineCap = 'round';
            g.beginPath(); for (let k = 0; k <= P.idx; k++) (k ? g.lineTo(pts[k].x, pts[k].y) : g.moveTo(pts[k].x, pts[k].y)); g.stroke();
          }
          if (P.idx >= pts.length - 1) return;
          g.setLineDash([3, 14]); g.lineDashOffset = cur ? -t * 30 : 0;
          g.strokeStyle = cur ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.35)'; g.lineWidth = cur ? 7 : 5;
          g.beginPath(); for (let k = P.idx; k < pts.length; k++) (k > P.idx ? g.lineTo(pts[k].x, pts[k].y) : g.moveTo(pts[k].x, pts[k].y)); g.stroke();
          g.setLineDash([]);
          if (cur) { // arrow head + start pulse
            const a = pts[pts.length - 1], b = pts[pts.length - 3], ang = Math.atan2(a.y - b.y, a.x - b.x);
            g.fillStyle = '#fff'; g.save(); g.translate(a.x, a.y); g.rotate(ang);
            g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, -10); g.lineTo(-8, 10); g.closePath(); g.fill(); g.restore();
            const s = pts[P.idx], pulse = (t * 1.5) % 1;
            g.strokeStyle = 'rgba(255,255,255,' + (1 - pulse) + ')'; g.lineWidth = 3;
            g.beginPath(); g.arc(s.x, s.y, 14 + pulse * 20, 0, 6.28); g.stroke();
          }
        });
      },
      hint() {
        const P = st.paths[st.pi]; if (!P) return null;
        const k = Math.min(P.pts.length - 1, P.idx + Math.floor(((st.t * 0.8) % 1) * (P.pts.length - P.idx)));
        return [P.pts[k].x, P.pts[k].y, 1];
      },
    },

    pluck: {
      setup() {
        const R = rng(L.id * 7 + stepIdx), spots2 = [
          [205, 336], [244, 330], [356, 330], [395, 336], [292, 352], [308, 348], [226, 372], [374, 372],
        ];
        st.hairs = [];
        for (let i = 0; i < def.count; i++) {
          const [x, y] = spots2[i % spots2.length];
          const up = y < 360 ? -1 : 1;
          st.hairs.push({ x: x + (R() - 0.5) * 10, y: y + (R() - 0.5) * 6, a: up * Math.PI / 2 + (R() - 0.5) * 0.9, len: 16 + R() * 8, curl: (R() - 0.5) * 10, state: 0, vx: 0, vy: 0, rot: 0, t: 0 });
        }
        total = st.hairs.length; st.grab = null;
      },
      down(tx, ty) {
        let best = null, bd = 46;
        st.hairs.forEach(h => { if (h.state) return; const q = dist(h.x + Math.cos(h.a) * h.len / 2, h.y + Math.sin(h.a) * h.len / 2, tx, ty); if (q < bd) { bd = q; best = h; } });
        if (best) { st.grab = best; st.gx = tx; st.gy = ty; SA.Audio.click(); }
      },
      move(tx, ty) {
        const h = st.grab; if (!h) return;
        if (dist(tx, ty, st.gx, st.gy) > 30) {
          h.state = 1; h.vx = (tx - st.gx) * 8; h.vy = (ty - st.gy) * 8 - 200; st.grab = null; doneCount++;
          SA.Audio.pluck(); setMood('wince', 0.45);
          if (Math.random() < 0.5 && bubbleCd <= 0) say('pluck');
          const [sx, sy] = toScr(h.x, h.y); SA.FX.burst(sx, sy, 6, 80);
        }
      },
      up() { st.grab = null; },
      update(dt) { st.hairs.forEach(h => { if (h.state !== 1) return; h.t += dt; h.x += h.vx * dt; h.y += h.vy * dt; h.vy += 900 * dt; h.rot += dt * 10; if (h.t > 0.9) h.state = 2; }); },
      render(g) {
        g.lineCap = 'round';
        st.hairs.forEach(h => {
          if (h.state === 2) return;
          g.save(); g.translate(h.x, h.y); g.rotate(h.a + h.rot);
          g.globalAlpha = h.state === 1 ? Math.max(0, 1 - h.t) : 1;
          g.strokeStyle = L.character.hair; g.lineWidth = 3.2;
          g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(h.len / 2, h.curl, h.len, 0); g.stroke();
          if (st.grab === h) { g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(h.len / 2, 0, 14, 0, 6.28); g.stroke(); }
          g.restore();
        });
        g.globalAlpha = 1;
      },
      hint() { const h = st.hairs.find(q => !q.state); return h ? [h.x + Math.cos(h.a) * h.len / 2, h.y + Math.sin(h.a) * h.len / 2, 2] : null; },
    },

    place: {
      setup() {
        const patch = def.item === 'patch';
        st.slots = EYE_T.map(e => ({ x: e.x, y: e.y + (patch ? 40 : 0), used: false }));
        st.items = [{ hx: 62, hy: 560 }, { hx: 538, hy: 560 }].map(h => ({ x: h.hx, y: h.hy, hx: h.hx, hy: h.hy, placed: null }));
        total = 2; st.grab = null;
      },
      down(tx, ty) {
        const it = st.items.find(i => !i.placed && dist(i.x, i.y, tx, ty) < 70);
        if (it) { st.grab = it; st.ox = it.x - tx; st.oy = it.y - ty; SA.Audio.click(); }
      },
      move(tx, ty) { if (st.grab) { st.grab.x = tx + st.ox; st.grab.y = ty + st.oy; } },
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        let best = null, bd = 85;
        st.slots.forEach(s => { if (s.used) return; const q = dist(s.x, s.y, it.x, it.y); if (q < bd) { bd = q; best = s; } });
        if (!best) return;
        best.used = true; it.placed = best; it.x = best.x; it.y = best.y; doneCount++;
        SA.Audio.squish(); setMood('happy', 1.2); say(def.react || 'good');
        const [sx, sy] = toScr(best.x, best.y); SA.FX.burst(sx, sy, 10, 120);
      },
      update(dt) {
        st.items.forEach(i => { if (i.placed || i === st.grab) return; i.x += (i.hx - i.x) * Math.min(1, dt * 10); i.y += (i.hy - i.y) * Math.min(1, dt * 10); });
      },
      render(g) {
        const fade = st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.6) : 1;
        st.slots.forEach(s => {
          if (s.used) return;
          g.setLineDash([6, 8]); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
          g.beginPath(); g.ellipse(s.x, s.y, 46, def.item === 'patch' ? 22 : 42, 0, 0, 6.28); g.stroke(); g.setLineDash([]);
        });
        g.globalAlpha = fade;
        st.items.forEach((i, k) => (def.item === 'patch' ? drawPatch(g, i.x, i.y, k ? 1 : -1) : drawCucumber(g, i.x, i.y)));
        g.globalAlpha = 1;
      },
      hint() {
        const i = st.items.find(q => !q.placed), s = st.slots.find(q => !q.used); if (!i || !s) return null;
        const t = (st.t * 0.6) % 1;
        return [i.hx + (s.x - i.hx) * t, i.hy + (s.y - i.hy) * t, 3];
      },
    },

    peel: {
      setup() { st.edge = 668; st.top = 248; st.grab = false; total = 100; },
      down(tx, ty) { if (Math.abs(ty - st.edge) < 70 && tx > 120 && tx < 480) { st.grab = true; SA.Audio.startTool('peel'); } },
      move(tx, ty) {
        if (!st.grab) return;
        const ny = Math.max(st.top, Math.min(st.edge, ty));
        if (ny < st.edge) {
          ctxOf(layers.mask).clearRect(0, ny, W, H - ny);
          st.edge = ny;
          const v = Math.round((668 - st.edge) / (668 - st.top) * 100);
          doneCount = Math.min(100, v);
        }
      },
      up() { st.grab = false; },
      render(g) {
        if (st.edge <= st.top + 2) return;
        g.save(); g.clip(SA.Face.facePath);
        const col = L.mask || '#8a5cc9', y = st.edge;
        const gr = g.createLinearGradient(0, y - 4, 0, y + 22);
        gr.addColorStop(0, hexA(col, 1)); gr.addColorStop(0.45, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, hexA(col, 0.95));
        g.fillStyle = gr; g.fillRect(100, y - 4, 400, 24);
        if (st.grab) { g.fillStyle = hexA(col, 0.55); g.fillRect(100, y + 20, 400, 30); }
        g.restore();
      },
      hint() { return [300, st.edge - ((st.t * 0.7) % 1) * 80, 4]; },
    },
  };

  // ---------- salon chores: shelf sorting, drag-on clothes, jewelry ----------
  const SHELF_Y = [214, 352, 490], CATS = ['skin', 'hair', 'makeup'];
  const COSM = {
    skin:   { col: '#6fcfa8', kinds: ['jar', 'tube', 'pump'] },
    hair:   { col: '#7fb0ee', kinds: ['brush', 'spray', 'combk'] },
    makeup: { col: '#f58fb2', kinds: ['lipstick', 'palette', 'mascara'] },
  };
  const KEEP = { place: 1, sort: 1, dress: 1, jewels: 1 }; // drawn while the step wraps up
  const TOP_M = { sort: 1, dress: 1, jewels: 1 };
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // a cosmetic product standing on (x, y)
  function drawCosm(g, kind, x, y, s, col) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.lineWidth = 2; g.strokeStyle = 'rgba(90,60,110,0.35)';
    const body = (x0, y0, w, h, r, c) => { rr(g, x0, y0, w, h, r); g.fillStyle = c; g.fill(); g.stroke(); };
    const gloss = (x0, y0, w, h) => { g.fillStyle = 'rgba(255,255,255,0.5)'; rr(g, x0, y0, w, h, w / 2); g.fill(); };
    if (kind === 'jar') { body(-27, -36, 54, 36, 9, '#fff8fb'); body(-29, -50, 58, 16, 6, col); g.fillStyle = hexA(col, 0.45); rr(g, -17, -27, 34, 13, 4); g.fill(); }
    else if (kind === 'tube') { body(-15, -74, 30, 54, 6, '#ffffff'); body(-11, -22, 22, 22, 5, col); g.fillStyle = col; g.fillRect(-15, -76, 30, 6); gloss(-10, -68, 5, 38); }
    else if (kind === 'pump') { body(-19, -56, 38, 56, 11, hexA(col, 0.9)); body(-6, -68, 12, 12, 2, '#ffffff'); body(-4, -80, 22, 8, 3, '#ffffff'); gloss(-13, -50, 6, 36); }
    else if (kind === 'brush') { body(-6, -42, 12, 42, 5, col); g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, -62, 21, 25, 0, 0, 6.28); g.fill(); g.stroke(); g.fillStyle = hexA(col, 0.8); for (let i = 0; i < 9; i++) { g.beginPath(); g.arc(-10 + (i % 3) * 10, -74 + Math.floor(i / 3) * 12, 2.6, 0, 6.28); g.fill(); } }
    else if (kind === 'spray') { body(-16, -58, 32, 58, 8, hexA(col, 0.9)); body(-10, -74, 20, 16, 4, '#ffffff'); g.fillStyle = '#ffffff'; g.fillRect(10, -70, 9, 5); gloss(-10, -52, 5, 40); }
    else if (kind === 'combk') { g.rotate(-0.35); body(-34, -30, 68, 14, 5, col); g.strokeStyle = hexA(col, 1); g.lineWidth = 3; for (let x = -30; x <= 30; x += 6) { g.beginPath(); g.moveTo(x, -16); g.lineTo(x, -2); g.stroke(); } }
    else if (kind === 'lipstick') { body(-13, -30, 26, 30, 4, '#e8c46a'); body(-10, -46, 20, 16, 3, '#3d2b45'); g.fillStyle = col; g.beginPath(); g.moveTo(-8, -46); g.lineTo(-8, -62); g.lineTo(8, -72); g.lineTo(8, -46); g.closePath(); g.fill(); g.stroke(); }
    else if (kind === 'palette') { body(-34, -32, 68, 32, 7, '#4a3a55'); ['#f7c1d4', col, '#e8b84a', '#b48ce0'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(-22 + i * 15, -16, 6, 0, 6.28); g.fill(); }); }
    else if (kind === 'mascara') { body(-8, -76, 16, 50, 6, col); body(-7, -28, 14, 28, 4, '#3d2b45'); gloss(-4, -70, 4, 30); }
    g.restore();
  }
  function drawGarment(g, it, x, y, s) {
    const col = it.value, k = it.kind;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(0, 0, 52, 0, 6.28); g.fill(); g.strokeStyle = '#ead6ee'; g.lineWidth = 3; g.stroke();
    if (k === 'hoodie') { g.fillStyle = tone(col, -25, 1); g.beginPath(); g.ellipse(0, -30, 20, 12, 0, 0, 6.28); g.fill(); }
    g.fillStyle = col; g.strokeStyle = 'rgba(90,60,110,0.4)'; g.lineWidth = 2; g.beginPath();
    if (k === 'cami') { g.moveTo(-17, -22); g.quadraticCurveTo(0, -12, 17, -22); g.lineTo(24, 32); g.lineTo(-24, 32); g.closePath(); }
    else { g.moveTo(-13, -30); g.quadraticCurveTo(0, -20, 13, -30); g.lineTo(36, -18); g.lineTo(30, 2); g.lineTo(22, -2); g.lineTo(22, 32); g.lineTo(-22, 32); g.lineTo(-22, -2); g.lineTo(-30, 2); g.lineTo(-36, -18); g.closePath(); }
    g.fill(); g.stroke();
    if (k === 'cami') { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.moveTo(-14, -21); g.lineTo(-12, -36); g.moveTo(14, -21); g.lineTo(12, -36); g.stroke(); }
    else if (k === 'sweater') { g.fillStyle = tone(col, -18, 1); g.fillRect(-12, -38, 24, 12); }
    else if (k === 'kimono') { g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.moveTo(-12, -28); g.lineTo(4, 10); g.moveTo(12, -28); g.lineTo(-4, 10); g.stroke(); }
    else if (k === 'hoodie') { g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(-5, -24); g.lineTo(-6, -6); g.moveTo(5, -24); g.lineTo(6, -6); g.stroke(); }
    else SA.Face.star(g, 0, 8, 8, '#ffffff');
    g.restore();
  }
  function drawJewel(g, it, x, y, s) {
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.arc(0, 0, 46, 0, 6.28); g.fill(); g.strokeStyle = '#ead6ee'; g.lineWidth = 3; g.stroke();
    if (it.id === 'acc_hoops') { g.strokeStyle = '#e8b84a'; g.lineWidth = 5; [-14, 14].forEach(dx => { g.beginPath(); g.arc(dx, 4, 13, 0, 6.28); g.stroke(); }); }
    else if (it.id === 'acc_stars') { SA.Face.star(g, -14, 0, 12, '#ffd34d'); SA.Face.star(g, 14, 0, 12, '#ffd34d'); }
    else if (it.id === 'acc_pearls') { for (let i = 0; i <= 8; i++) { const a = Math.PI * 0.15 + i * Math.PI * 0.7 / 8; g.fillStyle = '#f6efe6'; g.strokeStyle = '#d8cbbd'; g.lineWidth = 1; g.beginPath(); g.arc(Math.cos(a) * 26, Math.sin(a) * 26 - 12, 5.5, 0, 6.28); g.fill(); g.stroke(); } }
    else if (it.id === 'acc_choker') { g.fillStyle = '#3a2a40'; rr(g, -28, -10, 56, 10, 4); g.fill(); SA.Face.heart(g, 0, 12, 12, '#ff6f9c'); }
    else { SA.Face.flower(g, 12, -8, 13, '#fff3f8'); SA.Face.flower(g, -6, 6, 17, '#ff9cc2'); }
    g.restore();
  }
  function dragDown(tx, ty, r) {
    let best = null, bd = r;
    st.items.forEach(i => { if (i.placed || i.gone) return; const q = dist(i.x, i.y, tx, ty); if (q < bd) { bd = q; best = i; } });
    if (best) { st.grab = best; st.ox = best.x - tx; st.oy = best.y - ty; SA.Audio.click(); }
  }
  function dragMove(tx, ty) { if (st.grab) { st.grab.x = tx + st.ox; st.grab.y = ty + st.oy; } }
  function homeItems(dt) {
    st.items.forEach(i => {
      if (i.shake > 0) i.shake -= dt;
      if (i.placed || i.gone || i === st.grab) return;
      i.x += (i.hx - i.x) * Math.min(1, dt * 9); i.y += (i.hy - i.y) * Math.min(1, dt * 9);
    });
  }
  function wrongDrop(it) { it.shake = 0.45; SA.Audio.deny(); if (bubbleCd <= 0) say('rough'); }
  function rightDrop(x, y) { SA.Audio.pick(); setMood('happy', 1); if (bubbleCd <= 0) say('good'); const [sx, sy] = toScr(x, y); SA.FX.burst(sx, sy, 12, 140); }
  function fadeOut(g) { g.globalAlpha = st.phase === 'done' ? Math.max(0, 1 - st.ft / 0.6) : 1; }

  Object.assign(MECH, {
    sort: {
      setup() {
        const R = rng(L.id * 17 + 5), n = L.sortN || 6, items = [];
        for (let i = 0; i < n; i++) { const cat = CATS[i % 3]; items.push({ cat, kind: COSM[cat].kinds[Math.floor(i / 3) % 3] }); }
        for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [items[i], items[j]] = [items[j], items[i]]; }
        const dx = 460 / (n - 1);
        st.items = items.map((it, i) => Object.assign(it, { hx: 70 + i * dx, hy: 676 - (i % 2) * 26, placed: false, shake: 0 }));
        st.items.forEach(i => { i.x = i.hx; i.y = i.hy; });
        st.filled = [0, 0, 0]; st.grab = null; total = n;
      },
      down(tx, ty) { dragDown(tx, ty + 34, 52); },
      move: dragMove,
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        const si = SHELF_Y.findIndex(y => it.y > y - 130 && it.y < y + 34);
        if (si < 0) return;
        if (CATS[si] !== it.cat) { wrongDrop(it); return; }
        const k = st.filled[si]++;
        it.placed = true; it.x = 200 + k * 110; it.y = SHELF_Y[si]; doneCount++;
        rightDrop(it.x, it.y - 34);
      },
      update: homeItems,
      render(g) {
        g.save(); fadeOut(g);
        rr(g, 14, 40, 572, 668, 26);
        const wg = g.createLinearGradient(0, 40, 0, 708); wg.addColorStop(0, '#fff6fb'); wg.addColorStop(1, '#f2e0ee');
        g.fillStyle = wg; g.fill(); g.strokeStyle = '#e2c8e6'; g.lineWidth = 5; g.stroke();
        SHELF_Y.forEach((y, i) => {
          const c = COSM[CATS[i]];
          g.fillStyle = hexA(c.col, 0.18); rr(g, 46, y - 124, 508, 120, 16); g.fill();
          g.fillStyle = '#ffffff'; g.beginPath(); g.arc(98, y - 56, 36, 0, 6.28); g.fill(); g.strokeStyle = c.col; g.lineWidth = 4; g.stroke();
          drawCosm(g, c.kinds[0], 98, y - 28, 0.6, c.col);
          g.fillStyle = '#e6c29c'; rr(g, 36, y, 528, 16, 5); g.fill();
          g.fillStyle = 'rgba(120,80,50,0.22)'; g.fillRect(42, y + 12, 516, 4);
        });
        g.fillStyle = '#ffffff'; rr(g, 26, 600, 548, 96, 18); g.fill(); g.strokeStyle = '#ead6ee'; g.lineWidth = 3; g.stroke();
        st.items.filter(i => i !== st.grab).concat(st.grab ? [st.grab] : []).forEach(it => {
          const sh = it.shake > 0 ? Math.sin(it.shake * 60) * 8 : 0;
          drawCosm(g, it.kind, it.x + sh, it.y, it === st.grab ? 1.08 : 0.9, COSM[it.cat].col);
        });
        g.restore();
      },
      hint() {
        const it = st.items.find(i => !i.placed); if (!it) return null;
        const si = CATS.indexOf(it.cat), t = (st.t * 0.6) % 1, x1 = 200 + st.filled[si] * 110, y1 = SHELF_Y[si] - 34;
        return [it.hx + (x1 - it.hx) * t, it.hy - 34 + (y1 - it.hy + 34) * t, 3];
      },
    },

    dress: {
      setup() {
        const R = rng(L.id * 29 + 3), pool = C.style.filter(s => s.cat === 'top' && s.value);
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
        st.items = pool.slice(0, 3).map((it, i) => { const [hx, hy] = [[66, 330], [534, 330], [66, 520]][i]; return { item: it, x: hx, y: hy, hx, hy, shake: 0 }; });
        st.grab = null; total = 1;
      },
      down(tx, ty) { dragDown(tx, ty, 60); },
      move: dragMove,
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        if (it.y < 560 || Math.abs(it.x - 300) > 260) return;
        wear.top = it.item.id; it.gone = true; doneCount = 1;
        SA.Audio.swish(); rightDrop(300, 680); say('done');
      },
      update: homeItems,
      render(g) {
        g.save(); fadeOut(g);
        if (!wear.top) { g.setLineDash([8, 10]); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.ellipse(300, 688, 200, 34, 0, 0, 6.28); g.stroke(); g.setLineDash([]); }
        st.items.forEach(i => { if (!i.gone) drawGarment(g, i.item, i.x, i.y, i === st.grab ? 1.1 : 1); });
        g.restore();
      },
      hint() { if (wear.top) return null; const i = st.items[0], t = (st.t * 0.6) % 1; return [i.hx + (300 - i.hx) * t, i.hy + (680 - i.hy) * t, 3]; },
    },

    jewels: {
      setup() {
        const R = rng(L.id * 41 + 9), cw = art.geo.f.cheek;
        st.slots = [{ type: 'ear', x: 300 - cw - 4, y: 474 }, { type: 'ear', x: 300 + cw + 4, y: 474 }, { type: 'neck', x: 300, y: 652 }];
        st.items = [{ type: 'ear', id: R() < 0.5 ? 'acc_hoops' : 'acc_stars', hx: 66, hy: 330 }, { type: 'neck', id: R() < 0.5 ? 'acc_pearls' : 'acc_choker', hx: 534, hy: 420 }];
        if (art.ch.band === 'none') { st.slots.push({ type: 'clip', x: 300 - cw * 0.55, y: 238 }); st.items.push({ type: 'clip', id: 'clip', hx: 66, hy: 520 }); }
        st.items.forEach(i => { i.x = i.hx; i.y = i.hy; i.shake = 0; });
        st.grab = null; total = st.items.length;
      },
      down(tx, ty) { dragDown(tx, ty, 56); },
      move: dragMove,
      up() {
        const it = st.grab; st.grab = null; if (!it) return;
        let best = null, bd = 80;
        st.slots.forEach(s => { if (s.used) return; const q = dist(s.x, s.y, it.x, it.y); if (q < bd) { bd = q; best = s; } });
        if (!best) return;
        if (best.type !== it.type) { wrongDrop(it); return; }
        st.slots.forEach(s => { if (s.type === it.type) s.used = true; });
        it.placed = true; doneCount++;
        if (it.type === 'clip') wear.clip = true; else wear.acc.push(it.id);
        rightDrop(best.x, best.y);
      },
      update: homeItems,
      render(g) {
        g.save(); fadeOut(g);
        st.slots.forEach(s => {
          if (s.used) return;
          g.setLineDash([6, 8]); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; g.beginPath();
          if (s.type === 'neck') g.ellipse(s.x, s.y, 66, 24, 0, 0, 6.28); else g.arc(s.x, s.y, s.type === 'clip' ? 32 : 22, 0, 6.28);
          g.stroke(); g.setLineDash([]);
        });
        st.items.forEach(i => { if (i.placed) return; const sh = i.shake > 0 ? Math.sin(i.shake * 60) * 8 : 0; drawJewel(g, i, i.x + sh, i.y, i === st.grab ? 1.05 : 0.95); });
        g.restore();
      },
      hint() {
        const i = st.items.find(q => !q.placed); if (!i) return null;
        const s = st.slots.find(q => !q.used && q.type === i.type), t = (st.t * 0.6) % 1;
        return [i.hx + (s.x - i.hx) * t, i.hy + (s.y - i.hy) * t, 3];
      },
    },
  });

  // clothes and jewelry put on by drag steps (per level, on top of the style look)
  function drawWear(g) {
    if (wear.top) SA.Face.drawOutfit(g, { top: wear.top }, art);
    wear.acc.forEach(id => SA.Face.drawOutfit(g, { acc: id }, art));
  }
  function drawClip(g) {
    if (!wear.clip) return;
    const x = 300 - art.geo.f.cheek * 0.55, y = 238;
    SA.Face.flower(g, x + 24, y - 12, 13, '#fff3f8'); SA.Face.flower(g, x, y, 17, '#ff9cc2');
  }

  // curling-iron lanes down both sides of the hair
  function curlPaths() {
    const f = art.geo.f, cw = f.cheek, h = f.hair;
    const oh = h === 'coily' ? 110 : h === 'curly' ? 70 : 42, yEnd = h === 'bob' ? 600 : h === 'coily' ? 480 : h === 'curly' ? 570 : 650;
    const qs = h === 'coily' || h === 'curly' ? [0.15, 0.4] : [0.3, 0.75];
    const out = [];
    [-1, 1].forEach(s => qs.forEach((q, j) => {
      const x = 300 + s * (cw + oh * q);
      out.push([[x, 330 + j * 30], [x + s * 12, (330 + yEnd) / 2], [x - s * 4, yEnd]]);
    }));
    return out;
  }

  function drawCucumber(g, x, y) {
    g.save(); g.translate(x, y);
    g.fillStyle = '#4f9a45'; g.beginPath(); g.arc(0, 0, 44, 0, 6.28); g.fill();
    g.fillStyle = '#c9ef9c'; g.beginPath(); g.arc(0, 0, 38, 0, 6.28); g.fill();
    g.fillStyle = '#e4f8c8'; g.beginPath(); g.arc(0, 0, 22, 0, 6.28); g.fill();
    g.fillStyle = '#f7fde9';
    for (let k = 0; k < 8; k++) { const a = k * 0.785; g.beginPath(); g.ellipse(Math.cos(a) * 14, Math.sin(a) * 14, 4, 2.2, a, 0, 6.28); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.ellipse(-14, -18, 10, 5, -0.6, 0, 6.28); g.fill();
    g.restore();
  }
  function drawPatch(g, x, y, side) {
    g.save(); g.translate(x, y); g.rotate(side * 0.12);
    const gr = g.createLinearGradient(-50, 0, 50, 0);
    gr.addColorStop(0, '#f6d77a'); gr.addColorStop(0.5, '#fff1b8'); gr.addColorStop(1, '#e8b84a');
    g.fillStyle = gr; g.globalAlpha *= 0.92;
    g.beginPath(); g.moveTo(-50, -8); g.quadraticCurveTo(0, 8, 50, -8); g.quadraticCurveTo(42, 26, 0, 28); g.quadraticCurveTo(-42, 26, -50, -8); g.fill();
    g.fillStyle = '#fff';
    [[-20, 8], [6, 14], [26, 4]].forEach(([a, b]) => { g.beginPath(); g.arc(a, b, 2, 0, 6.28); g.fill(); });
    g.restore();
  }

  // ---------- step flow ----------
  function setupStep() {
    def = C.steps[stepId];
    st = { t: 0, idle: 0, phase: 'play', ft: 0, best: 0, blink: null, blinkT: 0, first: !SA.State.data.seenSteps[stepId], touched: false, stars: 0, skipped: false, smooth: 0, rough: 0 };
    SA.UI.setStep(stepId, stepIdx, L.steps.length, stepStars);
    SA.UI.setCalm(CALM[def.type] ? 1 : null);
    idleSaid = false; gentleT = 0;
    if (def.type === 'style') {
      G.phase = 'style'; previewLook = Object.assign({}, SA.State.data.look);
      SA.UI.openStyle(true, false, def.cats);
      return;
    }
    const zone = zoneOf(def.zone), sp = def.layer === 'dirt' ? spots : def.layer === 'tangle' ? tangles : null;
    G.phase = 'play';
    total = 0; doneCount = 0;
    if (BRUSH[def.type]) {
      for (let i = 0; i < NC; i++) {
        let t = 0;
        if (zone[i]) {
          if (def.type === 'erase' && sp) {
            const x = (i % GW + 0.5) * CS, y = (Math.floor(i / GW) + 0.5) * CS;
            for (let k = 0; k < sp.length; k++) { const s = sp[k], dx = x - s.x, dy = y - s.y; if (dx * dx + dy * dy <= s.r * s.r) { t = 1; break; } }
          } else t = 1;
        }
        target[i] = t; total += t;
        grid[i] = def.type === 'erase' ? t : 0;
      }
    } else MECH[def.type].setup();
    total = Math.max(1, total);
    SA.UI.setProgress(0);
    SA.UI.showSkip(false);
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
    SA.UI.showSkip(false);
    SA.UI.setProgress(1);
    fillCanvas = BRUSH[def.type] && def.type !== 'erase' && !def.absorb ? makeFill() : null;
    SA.State.data.seenSteps[stepId] = true;
  }

  function bake() {
    if (def.layer && (def.type === 'erase' || def.absorb || def.type === 'peel')) wipe(layers[def.layer]);
    else if (fillCanvas) ctxOf(layers[def.layer]).drawImage(fillCanvas, 0, 0);
    if (def.absorb) wipe(layers.burn);
    if (def.tint) { art.lipTint = paintColor()[0]; wipe(layers[def.layer]); }
    fillCanvas = null;
    stepStars.push(st.stars);
    let coins = st.skipped ? 0 : C.economy.coinsPerStep[st.stars - 1];
    if (replay) coins = Math.ceil(coins * C.economy.replayRate);
    coinsEarned += coins;
    if (coins) SA.State.addCoins(coins);
    SA.State.save();
    SA.Audio.stepDone();
    setMood('happy', 1.4);
    if (st.stars === 3) say('done');
    const [cx, cy] = toScr(300, 430);
    SA.FX.burst(cx, cy, 30, 520 * rect.s);
    SA.UI.stepDone(st.stars, coins, stepStars);
  }

  function nextStep() {
    stepIdx++;
    if (stepIdx >= L.steps.length) { finishLevel(); return; }
    stepId = L.steps[stepIdx];
    setupStep();
  }

  function finishLevel() {
    G.phase = 'finale';
    SA.UI.setCalm(null);
    setMood('happy', 999);
    const n = stepStars.length || 1;
    const stars = Math.max(1, Math.min(3, Math.round(stepStars.reduce((a, b) => a + b, 0) / n)));
    let bonus = C.economy.levelBonus[stars - 1];
    if (replay) bonus = Math.ceil(bonus * C.economy.replayRate);
    SA.State.addCoins(bonus);
    const rec = SA.State.level(L.id);
    rec.stars = Math.max(rec.stars || 0, stars);
    SA.State.save(true);
    const ex = SA.Face.canvas(W, H), eg = ctxOf(ex);
    ['found', 'lidL', 'cheekL'].forEach(n => { eg.globalAlpha = LA[n]; eg.drawImage(layers[n], 0, 0); }); eg.globalAlpha = 1;
    if (hairOn && !SA.Face.isUp(SA.State.data.look, art)) { eg.globalAlpha = LA.shine; eg.drawImage(maskedHair('shine', 1, 0), 0, 0); eg.globalAlpha = 1; }
    const ov = SA.Face.canvas(W, H), og = ctxOf(ov); drawWear(og); drawClip(og);
    const after = SA.Face.thumbnail(art, 260, null, lookFor(L, SA.State.data.look), ex, ov);
    SA.Audio.levelDone();
    SA.FX.confetti(view.w, 90);
    say('done', 3);
    SA.UI.showFinale({ levelId: L.id, stars, coins: coinsEarned + bonus, before: beforeThumb, after });
  }

  function release() {
    if (!ptr.down) return;
    ptr.down = false; SA.Audio.stopTool(); document.body.classList.remove('gesturing');
    if (def && MECH[def.type] && MECH[def.type].up && st && st.phase === 'play') MECH[def.type].up();
  }

  // ---------- public API ----------
  G.start = function (levelId) {
    L = C.levels.find(l => l.id === levelId);
    art = artFor(L); art.lipTint = null;
    SA.Face.use(art); zones = {}; applied = {}; wear = { top: null, acc: [], clip: false };
    replay = SA.State.level(L.id).stars > 0;
    layers = {};
    ['dirt', 'foam', 'mask', 'glow', 'burn', 'found', 'lidL', 'cheekL', 'lipstick', 'hairWet', 'hairFoam', 'tangle', 'shine'].forEach(n => { layers[n] = SA.Face.canvas(W, H); });
    hairOn = !!L.tangle || L.steps.some(s => C.steps[s].zone === 'hair');
    genDirt(); genTangles();
    const tmp = SA.Face.canvas(W, H), tg = ctxOf(tmp); tg.drawImage(layers.burn, 0, 0); tg.drawImage(layers.dirt, 0, 0); tg.drawImage(layers.tangle, 0, 0);
    beforeThumb = SA.Face.thumbnail(art, 260, tmp);
    stepStars = []; coinsEarned = 0; stepIdx = -1; previewLook = null;
    G.active = true; G.frozen = false;
    SA.FX.clear();
    tool.x = view.w * 0.62; tool.y = view.h * 0.7;
    setMood('wince', 2.5);
    const [name, req] = SA.tLevel(L);
    say(name + ': ' + req, 4.2, true);
    nextStep();
  };

  G.stop = function () { release(); G.active = false; G.phase = 'idle'; SA.FX.clear(); bubble = null; };
  G.restart = function () { G.start(L.id); };
  G.levelId = () => (L ? L.id : 1);
  G.canSkip = () => G.phase === 'play' && st && st.phase === 'play';
  G.skip = function () { if (G.canSkip()) finish(true); };
  G.setPreviewLook = function (look) { previewLook = look; };
  G.styleDone = function () { if (def && def.cats) def.cats.forEach(c => { applied[c] = true; }); previewLook = null; SA.UI.openStyle(false); nextStep(); };
  G.inStyleStep = () => G.phase === 'style';
  // each face art holds four 600x720 canvases (~7 MB): keep only a few, or 60 levels exhaust iPhone canvas memory
  const artCache = new Map(), ART_KEEP = 6;
  // hairstyle / outfit only show on levels that have that step
  function lookFor(lv, look) {
    const out = Object.assign({}, look), has = (c) => lv.steps.some(s => (C.steps[s].cats || []).includes(c));
    ['hairdo', 'top', 'acc'].forEach(c => { if (!has(c)) out[c] = null; });
    return out;
  }
  function artFor(lv) {
    let a = artCache.get(lv.id);
    if (a) { artCache.delete(lv.id); artCache.set(lv.id, a); return a; }
    a = SA.Face.build(lv.character); artCache.set(lv.id, a);
    for (const [id, old] of artCache) {
      if (artCache.size <= ART_KEEP) break;
      if (old !== art) artCache.delete(id); // never drop the face being played
    }
    return a;
  }
  G.thumbFor = function (levelId, look, size) {
    const lv = C.levels.find(l => l.id === levelId);
    return SA.Face.thumbnail(artFor(lv), size || 150, null, look && lookFor(lv, look));
  };

  G.resize = function (w, h) {
    view.w = w; view.h = h;
    const short = h < 500 && w > h; // phone in landscape: the HUD shrinks, give the face the room
    const top = short ? 58 : Math.max(76, Math.min(130, h * 0.17)), bottom = short ? 70 : Math.max(84, Math.min(140, h * 0.19));
    const availH = Math.max(120, h - top - bottom);
    const s = Math.min(availH / H, (w * (w < h ? 0.94 : 0.86)) / W);
    rect.s = s; rect.x = (w - W * s) / 2; rect.y = top + (availH - H * s) / 2;
    bg = SA.FX.vanity(Math.ceil(w), Math.ceil(h), rect);
  };

  G.update = function (dt) {
    if (!G.active || G.frozen) return;
    SA.FX.update(dt);
    if (bubble) { bubble.t += dt; if (bubble.t > bubble.life) bubble = null; }
    bubbleCd -= dt;
    if (mood.t > 0) { mood.t -= dt; if (mood.t <= 0) mood.kind = 'neutral'; }
    const now = performance.now();
    if (now - ptr.lastMove > 60) ptr.speed *= Math.exp(-dt * 10);
    SA.Audio.setIntensity(ptr.down ? ptr.speed : 0, (ptr.tx - W / 2) / (W / 2));
    if (!ptr.down) {
      const [rx, ry] = toScr(470, 600);
      tool.x += (rx - tool.x) * Math.min(1, dt * 8); tool.y += (ry - tool.y) * Math.min(1, dt * 8);
    }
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
        if (!st.blink || st.blinkT <= 0) { st.blink = remainingCells(36); st.blinkT = 1; }
      }
      if (st.idle > 9 && !idleSaid && !ptr.down) { idleSaid = true; say('idle', 2); }
      if (st.t >= S.skipDelay) SA.UI.showSkip(true);
    } else if (st.phase === 'finishing') {
      st.ft += dt;
      if (st.ft >= 0.7) { bake(); st.phase = 'done'; st.ft = 0; }
    } else if (st.phase === 'done') {
      st.ft += dt;
      if (st.ft >= (KEEP[def.type] ? 1.1 : 0.6)) nextStep();
    }
  };

  G.render = function (g) {
    if (!G.active) return;
    if (bg) g.drawImage(bg, 0, 0, view.w, view.h);
    const eyesOpen = G.phase === 'finale' || G.phase === 'style' || (def && def.eyes === 'open');
    const fading = st && st.phase === 'finishing' ? Math.min(1, st.ft / 0.7) : 0;
    const showLook = G.phase === 'style' || G.phase === 'finale';
    const look = previewLook || SA.State.data.look;
    g.save(); g.translate(rect.x, rect.y); g.scale(rect.s, rect.s);
    const lk = lookFor(L, look), dressed = { hairdo: showLook || applied.hairdo ? lk.hairdo : null, top: showLook || applied.top ? lk.top : null, acc: showLook || applied.acc ? lk.acc : null };
    const upDo = SA.Face.isUp(dressed, art), base = upDo ? art.up() : art;
    g.drawImage(eyesOpen ? base.open : base.closed, 0, 0);
    if (showLook) SA.Face.drawLook(g, look, true);
    SA.Face.drawMouth(g, art.ch, mood.kind, (showLook && SA.Face.lookLip(look)) || art.lipTint);
    const vanish = def && (def.type === 'erase' || def.absorb || def.type === 'peel');
    const drawLayer = (name, comp, alpha) => {
      const a = alpha || 1;
      const la = fading && ((def.layer === name && vanish) || (name === 'burn' && def.absorb)) ? 1 - fading : 1;
      const fin = fading && def.layer === name && fillCanvas ? fading : 0;
      if (!layers[name]._used && !fin) return; // empty layer: nothing to draw
      if (comp) g.globalCompositeOperation = comp;
      if (HAIR_L[name]) { g.globalAlpha = a; g.drawImage(maskedHair(name, la, fin), 0, 0); }
      else {
        g.globalAlpha = a * la; g.drawImage(layers[name], 0, 0);
        if (fin) { g.globalAlpha = a * fin; g.drawImage(fillCanvas, 0, 0); }
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    };
    drawLayer('burn'); drawLayer('dirt'); drawLayer('found', null, LA.found); drawLayer('lidL', null, LA.lidL); drawLayer('cheekL', null, LA.cheekL); drawLayer('lipstick'); drawLayer('mask'); drawLayer('glow', 'screen', 0.85); drawLayer('foam');
    const capFirst = art.ch.band === 'none'; // salon: the hair cap gets wet / foamy too
    if (capFirst) g.drawImage(art.top, 0, 0);
    if (hairOn && !upDo) { drawLayer('hairWet', null, LA.hairWet); drawLayer('tangle'); drawLayer('hairFoam'); drawLayer('shine', 'screen', LA.shine); }
    if (G.phase === 'play' && st && MECH[def.type] && (st.phase !== 'done' || KEEP[def.type]) && !TOP_M[def.type]) MECH[def.type].render(g);
    SA.Face.drawOutfit(g, dressed, art); drawWear(g);
    if (st && st.blink && st.phase === 'play') {
      const a = 0.35 + 0.35 * Math.sin(st.t * 9);
      g.strokeStyle = 'rgba(255,255,255,' + a + ')'; g.lineWidth = 4;
      st.blink.forEach(i => { g.beginPath(); g.arc((i % GW + 0.5) * CS, (Math.floor(i / GW) + 0.5) * CS, 12, 0, 6.28); g.stroke(); });
    }
    if (!capFirst) g.drawImage(art.top, 0, 0);
    SA.Face.drawHairdo(g, dressed, art); drawClip(g);
    if (G.phase === 'play' && st && TOP_M[def.type]) MECH[def.type].render(g); // dragged items above hair; the shelf covers the mirror
    g.restore();

    if (G.phase === 'play' && st && st.phase === 'play' && !ptr.down && ((st.first && !st.touched) || st.idle >= C.step.blinkIdle)) drawHint(g);
    if (G.phase === 'play' && def && def.tool) {
      const col = def.tool === 'brush' ? (def.color || L.mask || '#8fc79a') : (def.tool === 'mbrush' || def.tool === 'lipstick') ? paintColor()[0] : (stepId === 'toner' ? '#ffe3ec' : null);
      SA.FX.drawTool(g, def.tool, tool.x, tool.y, rect.s, ptr.down || (st && st.grab), col);
    }
    SA.FX.render(g);
    if (bubble) drawBubble(g);
  };

  // hair layers are clipped to the hair silhouette at draw time
  const hairCache = {};
  function maskedHair(name, la, fin) {
    const key = layers[name]._v + '|' + la + '|' + fin + '|' + (fin ? fillCanvas._v : 0);
    let hc = hairCache[name];
    if (!hc) hc = hairCache[name] = { c: SA.Face.canvas(W, H), key: '', src: null, mask: null };
    if (hc.key === key && hc.src === layers[name] && hc.mask === art.hairMask) return hc.c;
    hc.key = key; hc.src = layers[name]; hc.mask = art.hairMask;
    const s = hc.c, sg = s.getContext('2d');
    sg.globalCompositeOperation = 'source-over'; sg.clearRect(0, 0, W, H);
    sg.globalAlpha = la; sg.drawImage(layers[name], 0, 0);
    if (fin) { sg.globalAlpha = fin; sg.drawImage(fillCanvas, 0, 0); }
    sg.globalAlpha = 1; sg.globalCompositeOperation = 'destination-in'; sg.drawImage(art.hairMask, 0, 0);
    sg.globalCompositeOperation = 'source-over';
    return s;
  }

  function drawHint(g) {
    let tx = 300, ty = 470;
    const M = MECH[def.type];
    if (M) { const h = M.hint(); if (!h) return; tx = h[0]; ty = h[1]; }
    else if (st.blink && st.blink.length) { const i = st.blink[st.blink.length >> 1]; tx = (i % GW + 0.5) * CS; ty = (Math.floor(i / GW) + 0.5) * CS; }
    const [sx, sy] = toScr(tx, ty), t = st.t;
    const wob = M ? 0 : 1;
    const ox = Math.sin(t * 3) * 80 * rect.s * wob, oy = Math.cos(t * 6) * 24 * rect.s * wob;
    const r = 20, pulse = (t * 1.5) % 1;
    g.strokeStyle = 'rgba(255,255,255,' + (1 - pulse) + ')'; g.lineWidth = 3;
    g.beginPath(); g.arc(sx + ox, sy + oy, r + pulse * 24, 0, 6.28); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.strokeStyle = 'rgba(120,80,160,0.8)';
    g.beginPath(); g.arc(sx + ox, sy + oy, r, 0, 6.28); g.fill(); g.stroke();
    g.fillStyle = 'rgba(180,140,224,0.9)'; g.beginPath(); g.arc(sx + ox, sy + oy, r * 0.4, 0, 6.28); g.fill();
  }

  function drawBubble(g) {
    const b = bubble, k = Math.min(1, b.t * 6, (b.life - b.t) * 4);
    if (k <= 0) return;
    const fs = Math.max(13, Math.min(19, Math.min(view.w, view.h) / 34));
    g.font = '800 ' + fs + 'px Nunito, "Trebuchet MS", "Segoe UI", sans-serif';
    const maxW = Math.min(260, view.w * 0.55), words = b.text.split(' '), lines = [];
    let line = '';
    words.forEach(w => { const tst = line ? line + ' ' + w : w; if (g.measureText(tst).width > maxW && line) { lines.push(line); line = w; } else line = tst; });
    lines.push(line);
    const lw = Math.max(...lines.map(l => g.measureText(l).width)), pad = fs * 0.7;
    const bw = lw + pad * 2, bh = lines.length * fs * 1.25 + pad * 1.4;
    let [ax, ay] = toScr(440, 250);
    let bx = Math.min(view.w - bw - 8, ax), by = Math.max(8, ay - bh - 14);
    bx = Math.max(8, bx);
    g.save(); g.globalAlpha = k;
    g.translate(bx + bw / 2, by + bh); g.scale(0.85 + 0.15 * k, 0.85 + 0.15 * k); g.translate(-(bx + bw / 2), -(by + bh));
    g.fillStyle = '#fff'; g.strokeStyle = '#d7c2ef'; g.lineWidth = 3;
    g.beginPath();
    const r = 14;
    g.moveTo(bx + r, by); g.arcTo(bx + bw, by, bx + bw, by + bh, r); g.arcTo(bx + bw, by + bh, bx, by + bh, r);
    g.lineTo(bx + 34, by + bh); g.lineTo(bx + 18, by + bh + 14); g.lineTo(bx + 22, by + bh);
    g.arcTo(bx, by + bh, bx, by, r); g.arcTo(bx, by, bx + bw, by, r); g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = '#5a3d7a'; g.textBaseline = 'top';
    lines.forEach((l, i) => g.fillText(l, bx + pad, by + pad * 0.7 + i * fs * 1.25));
    g.restore();
  }

  // ---------- input ----------
  G.pointerDown = function (e, sx, sy) {
    if (!G.active || G.frozen || G.phase !== 'play' || !st || st.phase !== 'play') return false;
    if (e.pointerType === 'mouse' && e.button !== 0) return false;
    if (e.isPrimary === false || (ptr.down && e.pointerId !== ptr.id)) return false; // a second finger never steals the stroke
    const edge = 24;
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
    if (special) { if (special.down) special.down(ptr.tx, ptr.ty); }
    else brushStamp(ptr.tx, ptr.ty, 0);
    return true;
  };

  G.pointerMove = function (e, sx, sy) {
    if (!G.active || G.frozen) return;
    if (!ptr.down) {
      if (e.pointerType === 'mouse' && G.phase === 'play' && sx > 0) { tool.x = sx; tool.y = sy; }
      return;
    }
    if (e.pointerId !== ptr.id) return;
    tool.x = sx; tool.y = sy - ptr.offset;
    const [nx, ny] = toTex(tool.x, tool.y);
    const dx = nx - ptr.tx, dy = ny - ptr.ty, d = Math.hypot(dx, dy);
    const now = performance.now(), mdt = Math.max(1 / 240, (now - ptr.lastMove) / 1000);
    ptr.lastMove = now;
    const raw = Math.min(1, (d / mdt) / 1300);
    ptr.speed += (raw - ptr.speed) * 0.35;
    if (d > 0 && st && st.phase === 'play') {
      const M = MECH[def.type];
      const working = !M || def.type === 'trace' || (def.type === 'peel' && st.grab);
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
      if (M) { if (M.move) M.move(nx, ny); }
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
    const j = () => (Math.random() - 0.5) * 100 * rect.s;
    if (def.type === 'lather') SA.FX.spawn('bubble', tool.x + j(), tool.y, (Math.random() - 0.5) * 30, -40 - Math.random() * 40, 1 + Math.random(), 3 + Math.random() * 6);
    else if (def.sound === 'dryer') SA.FX.spawn('sparkle', tool.x + j(), tool.y + 30 * rect.s, j(), 60, 0.5, 3 + Math.random() * 3, '#fff1d0');
    else if (def.sound === 'water') SA.FX.spawn('drop', tool.x + j(), tool.y + 20 * rect.s, (Math.random() - 0.5) * 60, 40, 0.8, 4 + Math.random() * 3, 'water');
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
