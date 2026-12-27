// Clients: pre-rendered 3D portraits (art/*.webp + js/heads.js) and everything the game puts on them:
// closed eyes, smiles, makeup, clothes, hairstyles, jewellery. All coordinates are texture units (config.tex).
window.SA = window.SA || {};

SA.Face = (function () {
  const C = SA.CONFIG, W = C.tex.w, H = C.tex.h, ART = SA.ART, S = ART.S;
  // a client whose portrait isn't in the art yet is played by a ready one of the same kind (headband or loose hair)
  const spare = [0, 1].map(b => Object.keys(ART.heads).filter(k => (b ? ART.heads[k].band : ART.heads[k].dos && ART.heads[k].hairPoly)));
  C.levels.forEach(l => { const p = spare[/^b\d/.test(l.head) ? 1 : 0]; if (!ART.heads[l.head] && p.length) l.head = p[l.id % p.length]; });
  const HX = -100, HY = -20, HW = 960, HH = 1040; // the whole portrait picture
  // <head>_x.webp holds the moving parts: eye and mouth patches plus soft masks for eyelids and lips
  const EB = [195, 345, 370, 170], MB = [205, 488, 350, 226], LB = [265, 540, 230, 130];
  const AT = { closed: [0, 0], half: [370, 0], lidO: [0, 170], lidC: [370, 170], happy: [0, 340], wince: [350, 340], lipN: [0, 566], lipH: [230, 566], lipW: [460, 566] };
  const FB = [175, 235, 410, 480]; // the part of the face that makeup can change
  const CX = 380, O0 = 312.9;      // face centre line and hook height of loose jewellery sprites
  let LS = 1.5;                    // resolution of paint layers, set by the graphics preset

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  // a paint layer: W x H texture units at the current resolution
  function layer() { const c = canvas(W * LS, H * LS); c.getContext('2d').setTransform(LS, 0, 0, LS, 0, 0); return c; }

  // ---------- pictures: loaded on demand, retried, dropped when memory gets tight ----------
  const pics = new Map(), LIMIT = 120e6; // decoded bytes kept
  let pinned = [];
  function one(url) {
    return new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => (i.decode ? i.decode().then(() => res(i), () => res(i)) : res(i));
      i.onerror = rej; i.src = url;
    });
  }
  async function fetchPic(name) {
    for (let k = 0; ; k++) {
      await SA.Clock.active(); // nothing is requested while YouTube has the game paused
      try { return await one('art/' + name + '.webp?v=' + ART.v + (k ? '&r=' + k : '')); } catch (e) { if (k >= 4) throw e; await SA.Clock.wait(500 * (k + 1)); }
    }
  }
  function load(name) {
    let r = pics.get(name);
    if (!r) pics.set(name, r = { img: null, p: null, t: 0 });
    r.t = performance.now();
    if (!r.p) { r.p = fetchPic(name).then((i) => { r.img = i; trim(); return i; }); r.p.catch(() => { r.p = null; }); }
    return r.p;
  }
  function trim() {
    let sum = 0; const list = [];
    pics.forEach((r, n) => { if (!r.img) return; const b = r.img.naturalWidth * r.img.naturalHeight * 4; sum += b; list.push([r.t, n, b]); });
    list.sort((a, b) => a[0] - b[0]);
    for (const [, n, b] of list) { if (sum <= LIMIT) break; if (pinned.includes(n)) continue; pics.delete(n); sum -= b; }
  }
  // the picture if it is here, otherwise null (and it starts loading)
  function pic(name) {
    const r = pics.get(name);
    if (r && r.img) { r.t = performance.now(); return r.img; }
    load(name).catch(() => {});
    return null;
  }
  const has = (name) => { const r = pics.get(name); return !!(r && r.img); };
  const loadAll = (names) => Promise.all(names.map(load));

  // ---------- a client ----------
  const DOS = ['bun', 'spacebuns', 'pony', 'braids', 'crown'], UP = { bun: 1, spacebuns: 1, pony: 1, braids: 1 };
  function build(headId) {
    const h = ART.heads[headId];
    return { id: headId, head: h, salon: !h.band, tied: false, mk: {}, skin: h.skin, hair: h.hair, lips: h.lips, get J() { return this.tied && h.up ? h.up : h.n; } };
  }
  const needs = (a) => [a.id, a.id + '_x'].concat(a.salon ? [a.id + '_hair'] : []);
  const needsHairdo = (a) => (a.salon ? [a.id + '_up', a.id + '_up_x'].concat(DOS.map(d => a.id + '_' + d)) : []);
  function pin(names) { pinned = names; }

  // ---------- colour helpers ----------
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  function rgba(hex, a, amt) { const c = rgb(hex).map(v => Math.max(0, Math.min(255, v + (amt || 0)))); return 'rgba(' + c.map(Math.round).join(',') + ',' + a + ')'; }
  const lum = (hex) => { const [r, g, b] = rgb(hex); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
  const mix = (a, b, k) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, '0')).join(''); };

  // How a cosmetic sits on skin: thin pigment (multiply keeps pores and light) plus some cover.
  // Dark skin needs more cover, otherwise bright colours would vanish.
  function inkPasses(kind, skin) {
    const d = Math.max(0, Math.min(1, (0.62 - lum(skin)) / 0.4)); // 0 light .. 1 deep
    if (kind === 'lips') return [['source-over', 0.3 + 0.12 * d], ['multiply', 0.66 - 0.36 * d]];
    if (kind === 'shadow') return [['source-over', 0.26 + 0.2 * d], ['multiply', 0.5 - 0.32 * d]];
    if (kind === 'blush') return [['source-over', 0.3 + 0.12 * d], ['multiply', 0.34 - 0.26 * d]];
    if (kind === 'found') return [['source-over', 0.26], ['soft-light', 0.3]];
    return [['source-over', 1]];
  }
  // draws a flat coloured picture as that cosmetic
  function ink(g, kind, skin, k, draw) {
    inkPasses(kind, skin).forEach(([op, a]) => { g.globalCompositeOperation = op; g.globalAlpha = a * k; draw(g); });
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  // ---------- curves ----------
  const pts = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
  function polyPath(a, p) { p = p || new Path2D(); for (let i = 0; i < a.length; i += 2) (i ? p.lineTo(a[i], a[i + 1]) : p.moveTo(a[i], a[i + 1])); p.closePath(); return p; }
  // lash line of an eye from the inner to the outer corner
  function rim(J, i, closed) { const a = pts(closed ? J.closed[i] : J.eyes[i].up); return i ? a : a.reverse(); }
  function at(line, t) { // point on a polyline, t 0..1
    const f = Math.max(0, Math.min(1, t)) * (line.length - 1), k = Math.min(line.length - 2, f | 0), u = f - k;
    return [line[k][0] + (line[k + 1][0] - line[k][0]) * u, line[k][1] + (line[k + 1][1] - line[k][1]) * u];
  }
  function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- makeup ----------
  const tintC = {};
  function tinted(atlas, key, col) { // a soft mask from the atlas filled with one colour
    const B = key.startsWith('lip') ? LB : EB, w = B[2] * S, h = B[3] * S, c = tintC[key] || (tintC[key] = canvas(w, h)), g = c.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
    g.drawImage(atlas, AT[key][0] * S, AT[key][1] * S, w, h, 0, 0, w, h);
    g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, w, h);
    return c;
  }
  function soft(g, x, y, rx, ry, rot, stops) { // soft elliptical spot; stops: [offset, css colour]
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
    const r = g.createRadialGradient(0, 0, 0, 0, 0, rx); stops.forEach(([o, c]) => r.addColorStop(o, c));
    g.fillStyle = r; g.beginPath(); g.arc(0, 0, rx, 0, 6.2832); g.fill(); g.restore();
  }
  function blushSpots(g, J, col, k) {
    J.cheeks.forEach(([x, y], i) => { const s = i ? 1 : -1; soft(g, x - s * 2, y - 8, 76, 37, -s * 0.46, [[0, rgba(col, 0.86 * k)], [0.25, rgba(col, 0.72 * k)], [0.5, rgba(col, 0.42 * k)], [0.75, rgba(col, 0.13 * k)], [1, rgba(col, 0)]]); });
  }
  function lashes(g, line, s, k, seed, up, col) {
    const R = rnd(seed), n = Math.round(26 + 12 * k);
    g.fillStyle = col || '#0b0706';
    for (let j = 0; j < n; j++) {
      const t = 0.08 + 0.92 * (j + R() * 0.6) / n, [x, y] = at(line, t), len = (4.5 + 9.5 * Math.pow(t, 0.8)) * k * (0.85 + R() * 0.3);
      const a = (up ? -1.5 : 1.35) + (up ? 1 : -1) * (t - 0.28) * 1.05 + (R() - 0.5) * 0.12, ex = x + s * Math.cos(a) * len, ey = y + Math.sin(a) * len;
      const bend = up ? 0.3 : 0.24, mx = (x + ex) / 2 + s * len * bend * 0.7, my = (y + ey) / 2 + len * bend * 0.5, w = 0.75 + 0.35 * k * R();
      g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(mx, my, ex, ey); g.quadraticCurveTo(mx + s * 0.4, my + w, x + w, y + 0.4); g.closePath(); g.fill();
    }
  }
  function liner(g, line, s, it, closed) {
    const n = 18, top = [], bot = [];
    for (let k = 0; k <= n; k++) { const t = 0.04 + 0.96 * k / n, [x, y] = at(line, t), w = 0.5 + 2.5 * Math.pow(t, 1.2) + (it.kind === 'wing' ? 0.9 * t : 0); top.push([x, y - w * 0.85]); bot.push([x, y + w * 0.25]); }
    const e = at(line, 1); g.fillStyle = it.value; g.beginPath();
    top.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    if (it.kind === 'wing') { g.quadraticCurveTo(e[0] + s * 6, e[1] - 3, e[0] + s * 17, e[1] - (closed ? 6 : 12)); g.quadraticCurveTo(e[0] + s * 7, e[1] + 1.4, e[0], e[1] + 1); } else g.lineTo(e[0] + s * 3, e[1] - 0.6);
    bot.reverse().forEach(p => g.lineTo(p[0], p[1])); g.closePath(); g.fill();
  }
  // everything in art.mk on a face with the given eyes ('open' | 'half' | 'closed') and mouth ('N' | 'H' | 'W')
  function makeup(g, art, atlas, eyes, mouth) {
    const J = art.J, m = art.mk, skin = art.skin, closed = eyes === 'closed';
    const bx = (B, c) => (q) => q.drawImage(c, B[0], B[1], B[2], B[3]);
    if (m.found) { // even, softly lit skin
      g.save(); g.clip(polyPath(J.face)); g.globalCompositeOperation = 'soft-light';
      J.cheeks.concat([[CX, J.brows[0][1] - 40], [CX, J.nose[1] + 105]]).forEach(([x, y]) => soft(g, x, y, 92, 66, 0, [[0, rgba(skin, 0.42, 40)], [1, rgba(skin, 0, 40)]]));
      g.restore();
    }
    if (m.blush) ink(g, 'blush', skin, m.blushK || 1, (q) => blushSpots(q, J, m.blush, 1));
    if (m.glow) {
      g.save(); g.globalCompositeOperation = lum(skin) > 0.55 ? 'soft-light' : 'screen'; const k = lum(skin) > 0.55 ? 1 : 0.42;
      const sp = (x, y, rx, ry, r, a) => soft(g, x, y, rx, ry, r, [[0, rgba(m.glow, a * k, 20)], [0.5, rgba(m.glow, a * 0.5 * k, 20)], [1, rgba(m.glow, 0)]]);
      J.cheeks.forEach(([x, y], i) => { const s = i ? 1 : -1; sp(x + s * 20, y - 30, 44, 15, -s * 0.5, 1); sp(x + s * 22, y - 32, 22, 6, -s * 0.5, 0.8); });
      sp(J.nose[0], J.nose[1] - 46, 8, 44, 0, 0.9); sp(J.nose[0], J.nose[1] - 4, 9, 8, 0, 0.9); sp(CX, J.lips[1] - 14, 13, 5, 0, 0.8);
      J.brows.forEach((b, i) => { const p = pts(b)[4]; sp(p[0] + (i ? 5 : -5), p[1] + 17, 26, 8, i ? 0.25 : -0.25, 0.8); });
      g.restore();
    }
    if (m.lips) {
      ink(g, 'lips', skin, 1, bx(LB, tinted(atlas, 'lip' + mouth, m.lips)));
      const a = pts(J.lips), y = Math.max(...a.map(p => p[1])); g.save(); g.globalCompositeOperation = 'screen'; // gloss on the lower lip
      soft(g, CX - 6, y - 15 - (mouth === 'H' ? 3 : 0), 24, 5.5, 0, [[0, 'rgba(255,235,235,0.34)'], [1, 'rgba(255,235,235,0)']]); g.restore();
    }
    if (m.shadow) {
      const put = (key, k) => ink(g, 'shadow', skin, k, bx(EB, tinted(atlas, key, m.shadow)));
      if (eyes === 'half') { put('lidO', 0.55); put('lidC', 0.55); } else put(closed ? 'lidC' : 'lidO', 1);
      if (closed) { g.save(); g.globalCompositeOperation = 'soft-light'; J.closed.forEach((c) => { const p = at(pts(c), 0.5); soft(g, p[0], p[1] - 14, 20, 8, 0, [[0, 'rgba(255,255,255,0.7)'], [1, 'rgba(255,255,255,0)']]); }); g.restore(); }
    }
    [0, 1].forEach(i => {
      const s = i ? 1 : -1; let line;
      if (eyes === 'half') { const a = rim(J, i, false), b = rim(J, i, true); line = a.map((p, k) => { const q = at(b, k / (a.length - 1)); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }); } else line = rim(J, i, closed);
      if (m.liner && m.liner.value) liner(g, line, s, m.liner, eyes !== 'open');
      if (m.lashes) { const k = m.lashes === 'drama' ? 1.7 : m.lashes === 'volume' ? 1.4 : 1.1; lashes(g, line, s, k, 11 + i * 7, eyes === 'open'); if (m.lashes !== 'mascara') lashes(g, line, s, k * 0.8, 31 + i * 5, eyes === 'open'); }
    });
    stickers(g, art, m.sticker);
  }
  function stickers(g, art, st) {
    if (!st) return;
    const J = art.J, [l, r] = J.cheeks;
    if (st === 'freckles') {
      const R = rnd(77), dark = lum(art.skin) < 0.45; g.save(); g.globalCompositeOperation = 'multiply';
      for (let k = 0; k < 64; k++) {
        const s = k % 2 ? 1 : -1, u = R(), x = CX + s * (6 + u * 96), y = J.nose[1] - 30 + (R() + R() - 1) * 26 + u * 6, z = 0.8 + R() * 1.7;
        soft(g, x, y, z * 1.5, z * 1.3, R() * 3, [[0, dark ? 'rgba(60,25,12,0.75)' : 'rgba(150,84,46,0.75)'], [0.5, dark ? 'rgba(60,25,12,0.6)' : 'rgba(150,84,46,0.55)'], [1, 'rgba(150,84,46,0)']]);
      }
      g.restore(); return;
    }
    const list = st === 'hearts' ? [[r[0] + 22, r[1] + 22, 15, '#ff5f92', 0.2], [r[0] + 50, r[1] - 8, 9.5, '#ff93b8', -0.2], [l[0] - 30, l[1] + 24, 10, '#ff93b8', -0.15]] : [[r[0] + 24, r[1] + 16, 15, '#ffc933', 0.15], [r[0] + 50, r[1] - 14, 9, '#ffe07a', -0.2], [l[0] - 28, l[1] + 22, 11, '#ffd75c', -0.15]];
    list.forEach(([x, y, z, c, a]) => { // puffy glossy stickers with a thin shadow
      g.save(); g.translate(x, y); g.rotate(a);
      const sh = st === 'hearts' ? heart : star;
      g.globalAlpha = 0.28; sh(g, 1, 2.2, z * 1.08, '#5a2a30'); g.globalAlpha = 1; sh(g, 0, 0, z * 1.1, '#ffffff'); sh(g, 0, 0, z * 0.9, c);
      soft(g, -z * 0.3, -z * 0.32, z * 0.34, z * 0.2, -0.6, [[0, 'rgba(255,255,255,0.85)'], [1, 'rgba(255,255,255,0)']]); g.restore();
    });
  }
  function heart(g, x, y, z, col) { g.fillStyle = col; g.beginPath(); g.moveTo(x, y + z * 0.95); g.bezierCurveTo(x - z * 1.7, y - z * 0.1, x - z * 0.85, y - z * 1.25, x, y - z * 0.4); g.bezierCurveTo(x + z * 0.85, y - z * 1.25, x + z * 1.7, y - z * 0.1, x, y + z * 0.95); g.fill(); }
  function star(g, x, y, r, col) {
    g.fillStyle = col; g.strokeStyle = col; g.lineJoin = 'round'; g.lineWidth = r * 0.28; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.44 : r * 0.88; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill(); g.stroke();
  }

  // Makeup is baked into copies of the face and of the moving parts, only when it changes.
  function baked(art) {
    const base = pic(art.id + (art.tied ? '_up' : '')), atlas = pic(art.id + (art.tied ? '_up_x' : '_x'));
    const m = art.mk, any = Object.keys(m).some(k => m[k]), key = (art.tied ? 'u' : 'n') + (any ? JSON.stringify(m) : '');
    if (art.bk && art.bk.key === key) return art.bk;
    if (!base || !atlas) return art.bk || null; // keep the last look until the new picture is here
    const b = { key, base, atlas, patch: null };
    if (any) {
      const p = art._p || (art._p = canvas(FB[2] * S, FB[3] * S)), g = p.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, p.width, p.height);
      g.drawImage(base, (FB[0] - HX) * S, (FB[1] - HY) * S, p.width, p.height, 0, 0, p.width, p.height);
      g.setTransform(S, 0, 0, S, -FB[0] * S, -FB[1] * S); makeup(g, art, atlas, 'open', 'N'); b.patch = p;
      const x = art._x || (art._x = canvas(atlas.naturalWidth, 566 * S)), q = x.getContext('2d');
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, x.width, x.height); q.drawImage(atlas, 0, 0);
      [['closed', EB, 'closed', 'N'], ['half', EB, 'half', 'N'], ['happy', MB, 'open', 'H'], ['wince', MB, 'open', 'W']].forEach(([k, B, e, mo]) => {
        const [ax, ay] = AT[k]; q.save(); q.setTransform(S, 0, 0, S, (ax - B[0]) * S, (ay - B[1]) * S);
        q.beginPath(); q.rect(B[0], B[1], B[2], B[3]); q.clip(); makeup(q, art, atlas, e, mo); q.restore();
      });
      q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; q.drawImage(atlas, 0, 0); q.globalCompositeOperation = 'source-over';
      b.atlas = x;
    }
    return (art.bk = b);
  }

  // ---------- drawing ----------
  // eye: 0 open .. 1 closed, happy / wince: 0..1
  function drawFace(g, art, eye, happy, wince) {
    const b = baked(art); if (!b) return false;
    g.drawImage(b.base, HX, HY, HW, HH);
    if (b.patch) g.drawImage(b.patch, FB[0], FB[1], FB[2], FB[3]);
    const part = (k, B, a) => { if (a <= 0.01) return; g.globalAlpha = Math.min(1, a); g.drawImage(b.atlas, AT[k][0] * S, AT[k][1] * S, B[2] * S, B[3] * S, B[0], B[1], B[2], B[3]); g.globalAlpha = 1; };
    part('happy', MB, happy); part('wince', MB, wince);
    if (eye > 0) { part('half', EB, eye * 2.2); part('closed', EB, eye * 2 - 1); }
    return true;
  }
  const itemOf = (id) => C.style.find(s => s.id === id);
  const valOf = (id) => { const it = itemOf(id); return it ? it.value : null; };
  function drawHair(g, art) { if (art.salon && !art.tied) { const h = pic(art.id + '_hair'); if (h) g.drawImage(h, HX, HY, HW, HH); } }
  function drawTop(g, id) { const it = itemOf(id); if (!it || !it.kind) return false; const b = ART.tops[it.kind], i = pic('top_' + it.kind); if (i) g.drawImage(i, b[0], b[1], b[2], b[3]); return !!i; }
  function sprite(g, k, x, y, z, flip) { // jewellery from the shared sheet, x/y = where its hook goes
    const i = pic('acc'), a = ART.accAt[k], b = ART.acc[k]; if (!i) return;
    g.save(); g.translate(x, y); g.scale(flip ? -z : z, z); g.drawImage(i, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]); g.restore();
  }
  const EARS = { hoops: 1, stars: 1, studs: 1, drops: 1 };
  const lobe = (art, i) => art.J.lobes[i];
  function flowerAt(art, side) { const e = art.J.lobes[side < 0 ? 0 : 1]; return [e[0] - side * (art.salon && !art.tied ? 2 : 16), art.J.iris[0][1] - 74]; }
  // under = necklaces (hair falls over them), otherwise earrings and flowers
  function drawAcc(g, art, id, under) {
    const k = valOf(id); if (!k || !ART.acc[k]) return;
    const b = ART.acc[k];
    if (!b[4]) { if (under) { const i = pic('acc'), a = ART.accAt[k]; if (i) g.drawImage(i, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]); } return; }
    if (under) return;
    if (EARS[k]) [0, 1].forEach(i => sprite(g, k, lobe(art, i)[0], lobe(art, i)[1], 1, i === 1)); else { const p = flowerAt(art, 1); sprite(g, k, p[0], p[1], 1); }
  }
  function drawClip(g, art) { const p = flowerAt(art, -1); sprite(g, 'flower', p[0], p[1], 0.9, true); }
  const upLook = (art, id) => !!(art.salon && UP[valOf(id)]);
  function drawHairdo(g, art, id) {
    const k = art.salon && valOf(id), b = k && art.head.dos && art.head.dos[k]; if (!b) return;
    const i = pic(art.id + '_' + k); if (i) g.drawImage(i, b[0], b[1], b[2], b[3]);
  }
  // Tied hair needs another portrait: switch only when it is loaded, so the head never flickers.
  function setTied(art, on) {
    if (on && !(pic(art.id + '_up') && pic(art.id + '_up_x'))) on = false;
    if (on !== art.tied) { art.tied = on; zoneC.clear(); }
    return on;
  }
  // makeup chosen in the style shop, in the form drawFace needs
  function lookMakeup(look) {
    const l = itemOf(look.liner);
    return { lips: valOf(look.lips), blush: valOf(look.blush), shadow: valOf(look.shadow), glow: valOf(look.glow), sticker: valOf(look.sticker), liner: l && l.value ? { value: l.value, kind: l.kind } : null, lashes: valOf(look.lashes) };
  }

  // ---------- zones: where a tool can work ----------
  const probe = canvas(2, 2).getContext('2d'), zoneC = new Map();
  let cur = null;
  function use(art) { cur = art; zoneC.clear(); }
  function eyeSpots(J) { return [0, 1].map(i => { const a = pts(J.closed[i]), x0 = a[0][0], x1 = a[a.length - 1][0]; return { x: (x0 + x1) / 2, y: (J.iris[i][1] + at(a, 0.5)[1]) / 2, rx: Math.abs(x1 - x0) / 2 + 9, ry: 23 }; }); }
  function paths(name) {
    const J = cur.J, p = new Path2D(); let not = null;
    if (name === 'hair') (cur.head.hairPoly || []).forEach(a => polyPath(a, p));
    else if (name === 'body') J.body.forEach(a => polyPath(a.map((v, i) => (i % 2 && v > 917 ? H : v)), p)); // down to behind the counter
    else if (name === 'lips') polyPath(J.lips, p);
    else if (name === 'lids') J.lids.forEach(a => polyPath(a, p));
    else if (name === 'cheeks') J.cheeks.forEach(([x, y], i) => { const q = new Path2D(); q.ellipse(x + (i ? 6 : -6), y - 5, 54, 34, i ? -0.42 : 0.42, 0, 6.2832); p.addPath(q); });
    else { // face skin without eyes and lips
      polyPath(J.face, p); not = new Path2D();
      eyeSpots(J).forEach(e => { const q = new Path2D(); q.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, 6.2832); not.addPath(q); }); polyPath(J.lips, not);
    }
    return { p, not };
  }
  function zone(name) { let z = zoneC.get(name); if (!z) zoneC.set(name, z = paths(name)); return z; }
  function inArea(name, x, y) { const z = zone(name || 'face'); return probe.isPointInPath(z.p, x, y) && !(z.not && probe.isPointInPath(z.not, x, y)); }
  // soft-edged picture of a zone; paint layers are cut out with it
  function mask(name) {
    name = name || 'face';
    const z = zone(name); if (z.m) return z.m;
    const c = canvas(W, H), g = c.getContext('2d'), J = cur.J;
    const atlas = pic(cur.id + (cur.tied ? '_up_x' : '_x')), fromAtlas = (k, B) => g.drawImage(atlas, AT[k][0] * S, AT[k][1] * S, B[2] * S, B[3] * S, B[0], B[1], B[2], B[3]);
    if (name === 'hair') { const h = pic(cur.id + '_hair'); if (!h) return c; g.drawImage(h, HX, HY, HW, HH); }
    else if (name === 'lips') fromAtlas('lipN', LB);
    else if (name === 'lids') fromAtlas('lidC', EB);
    else if (name === 'cheeks') blushSpots(g, J, '#ffffff', 1);
    else { // a small copy scaled up gives the soft edge without canvas filters
      const q = 3.2, t = canvas(W / q, H / q), tg = t.getContext('2d'); tg.scale(1 / q, 1 / q); tg.fill(z.p);
      if (z.not) { tg.globalCompositeOperation = 'destination-out'; tg.fill(z.not); }
      g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, W, H);
      if (name === 'body') J.body.forEach(b => { // the lather ends in bubbles under the chin, not in a straight line
        const q = pts(b), y0 = Math.min(...q.map(v => v[1])), top = q.filter(v => v[1] < y0 + 6).map(v => v[0]), R = rnd(31), a = Math.min(...top), e = Math.max(...top); if (e - a < 40) return;
        g.clearRect(a - 4, y0 - 12, e - a + 8, 30); g.fillStyle = '#fff';
        for (let x = a + 6; x < e - 4; x += 9 + R() * 7) { const u = (x - a) / (e - a) * 2 - 1; g.beginPath(); g.arc(x, y0 + 22 - 9 * u * u + R() * 4, 9 + R() * 7, 0, 6.2832); g.fill(); }
      });
    }
    return (z.m = c);
  }

  // the part of the picture a zone can touch, in steps of 8 so that it falls on whole pixels of every layer scale
  function box(name) {
    const m = mask(name), z = zone(name || 'face'); if (z.b) return z.b;
    if (!z.m) return [0, 0, W, H];
    const c = canvas(W / 8, H / 8), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    if (x1 <= x0) return (z.b = [0, 0, W, H]);
    x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(c.width, x1 + 1); y1 = Math.min(c.height, y1 + 1);
    return (z.b = [x0 * 8, y0 * 8, (x1 - x0) * 8, (y1 - y0) * 8]);
  }

  // portrait crop for thumbnails: whole head and the start of the shoulders
  function frame(art, id) { const w = art.salon ? 640 : 520, d = id && upLook(art, id) && art.head.dos && art.head.dos[valOf(id)], y = Math.max(-90, Math.min(art.head.top, d ? d[1] : 999) - 16); return [CX - w / 2, y, w, w * 1.18]; }
  // a small finished picture. o: {happy, wince, mk, tied, top, acc:[ids], hairdo, clip, mid(g)}
  function thumbnail(art, size, o) {
    o = o || {};
    const z = Math.min(2, window.devicePixelRatio || 1), c = canvas(size * z, size * 1.18 * z), g = c.getContext('2d'), f = o.box || frame(art, o.hairdo), k = size * z / f[2];
    g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, -f[0] * k, -f[1] * k);
    const keepMk = art.mk, keepTied = art.tied, keepBk = art.bk;
    if (o.mk) art.mk = o.mk;
    if (o.hairdo !== undefined) { art.tied = upLook(art, o.hairdo) && has(art.id + '_up') && has(art.id + '_up_x'); }
    const own = art.mk !== keepMk || art.tied !== keepTied, p = art._p, x = art._x;
    if (own) { art.bk = null; art._p = art._tp; art._x = art._tx; }
    drawFace(g, art, 0, o.happy || 0, o.wince || 0);
    if (o.mid) o.mid(g);
    dressUp(g, art, o);
    if (own) { art._tp = art._p; art._tx = art._x; art._p = p; art._x = x; art.mk = keepMk; art.tied = keepTied; art.bk = keepBk; }
    return c;
  }
  // clothes, hair over them, hairstyle and jewellery, in the right order
  function dressUp(g, art, o, hairPaint) {
    const acc = (o.acc || []).filter(Boolean), top = o.top && drawTop(g, o.top);
    acc.forEach(id => drawAcc(g, art, id, true));
    if (top || acc.length) drawHair(g, art);
    if (hairPaint) hairPaint(g);
    drawHairdo(g, art, o.hairdo);
    acc.forEach(id => drawAcc(g, art, id, false));
    if (o.clip) drawClip(g, art);
  }

  // menu cards use tiny pictures, so the menu never loads whole portraits
  function card(headId, smile) {
    const c = canvas(240, 283); c.className = 'face';
    const put = (i) => c.getContext('2d').drawImage(i, smile ? 240 : 0, 0, 240, 283, 0, 0, 240, 283), i = has('t_' + headId) && pic('t_' + headId);
    if (i) put(i); else load('t_' + headId).then((q) => { put(q); c.dispatchEvent(new Event('ready')); }, () => {});
    return c;
  }
  // a sprite from a shared sheet (tools, items, mini clothes)
  function sheet(g, file, r, x, y, w, h) { const i = pic(file); if (i && r) g.drawImage(i, r[0], r[1], r[2], r[3], x, y, w, h); return !!i; }

  return {
    W, H, CX, O0, canvas, layer, setScale(k) { LS = k; }, get scale() { return LS; },
    load, loadAll, pic, has, pin, build, needs, needsHairdo, use, setTied, upLook,
    inArea, mask, box, eyeSpots, pts, at, polyPath, rnd, soft, ink, rgba, mix, lum,
    drawFace, drawHair, dressUp, drawTop, drawAcc, lookMakeup, itemOf, valOf, flowerAt, sprite, thumbnail, card, sheet, heart, star,
  };
})();
