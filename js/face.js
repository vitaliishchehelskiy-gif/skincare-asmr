// Procedural character art: semi-realistic painted face built from per-client feature params
// (face shape, eyes, brows, nose, lips, hair style, freckles), headband top layer, makeup overlay.
// Geometry (face / eye / lip zones) of the active client is shared with the Step Engine via use(art).
window.SA = window.SA || {};

SA.Face = (function () {
  const W = SA.CONFIG.tex.w, H = SA.CONFIG.tex.h;

  // default features; each client overrides some of them in config (character.f)
  const DEF = {
    hair: 'long', cheek: 188, jawY: 480, jaw: 88, chin: 662,
    eyeGap: 68, eyeY: 398, eyeW: 1, open: 1, openLo: 1, tilt: 6, iris: 16.5, hood: 0, mono: 0, lash: 1,
    browT: 7, arch: 1, browIn: 0, browTail: 0, browLen: 1, browDark: -10,
    noseW: 17, noseY: 476, bridge: 5, noseTip: 11,
    lipY: 551, lipW: 44, lipUp: 24, lipLo: 33, bow: 9,
    blush: 0.2, contour: 0.18, undereye: 0.08, freckles: 0, mole: null,
  };
  const feat = (ch) => Object.assign({}, DEF, ch.f || {});

  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(hex, amt) {
    const c = rgbOf(hex).map(v => Math.max(0, Math.min(255, v + amt)));
    return 'rgb(' + c.join(',') + ')';
  }
  function hexShade(hex, amt) {
    return '#' + rgbOf(hex).map(v => Math.max(0, Math.min(255, Math.round(v + amt))).toString(16).padStart(2, '0')).join('');
  }
  function rgba(hex, a, amt) {
    const c = rgbOf(hex).map(v => Math.max(0, Math.min(255, v + (amt || 0))));
    return 'rgba(' + c.join(',') + ',' + a + ')';
  }
  // deterministic noise
  function rnd(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // Soft (blurred) shape via an off-screen shadow: works in every canvas implementation, unlike ctx.filter.
  function soft(g, build, color, blur, mode) {
    const m = g.getTransform(), s = Math.hypot(m.a, m.b) || 1;
    g.save();
    g.shadowColor = color; g.shadowBlur = blur * s;
    g.shadowOffsetX = 3000 * m.a; g.shadowOffsetY = 3000 * m.b;
    g.translate(-3000, 0);
    g.beginPath(); build(g);
    if (mode === 'stroke') { g.lineWidth = Math.max(2, blur * 0.6); g.lineCap = 'round'; g.strokeStyle = '#000'; g.stroke(); } else { g.fillStyle = '#000'; g.fill(); }
    g.restore();
  }
  const ell = (x, y, rx, ry, rot) => (g) => g.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);

  // ---------- geometry per client ----------
  function geometry(f) {
    const cw = f.cheek, face = new Path2D();
    face.moveTo(300, 170);
    face.bezierCurveTo(300 + cw * 0.64, 170, 300 + cw + 4, 262, 300 + cw, 392);
    face.bezierCurveTo(300 + cw - 4, f.jawY, 300 + f.jaw, f.chin - 16, 300, f.chin);
    face.bezierCurveTo(300 - f.jaw, f.chin - 16, 300 - cw + 4, f.jawY, 300 - cw, 392);
    face.bezierCurveTo(300 - cw - 4, 262, 300 - cw * 0.64, 170, 300, 170);
    face.closePath();
    const eyes = [{ x: 300 - f.eyeGap, y: f.eyeY }, { x: 300 + f.eyeGap, y: f.eyeY }];
    const eyeZones = eyes.map(e => { const p = new Path2D(); p.ellipse(e.x + (e.x < 300 ? -3 : 3), e.y, 58 * f.eyeW, 36 + 4 * f.open, 0, 0, Math.PI * 2); return p; });
    const lips = new Path2D(); lips.ellipse(300, f.lipY + 2, f.lipW + 18, 34, 0, 0, Math.PI * 2);
    // hair cap over the forehead for clients without a headband (salon levels)
    const cap = new Path2D();
    cap.moveTo(300 - cw - 8, 362);
    cap.bezierCurveTo(300 - cw - 16, 200, 300 - cw * 0.6, 122, 300, 122);
    cap.bezierCurveTo(300 + cw * 0.6, 122, 300 + cw + 16, 200, 300 + cw + 8, 362);
    cap.bezierCurveTo(300 + cw - 16, 296, 300 + cw * 0.55, 212, 310, 222);
    cap.quadraticCurveTo(300, 212, 290, 222);
    cap.bezierCurveTo(300 - cw * 0.55, 212, 300 - cw + 16, 296, 300 - cw - 8, 362);
    cap.closePath();
    // makeup areas
    const lp = lipPaths(false, f), lipArea = new Path2D(); lipArea.addPath(lp.upper); lipArea.addPath(lp.lower);
    const lids = new Path2D(), cheeks = new Path2D();
    eyes.forEach(e => { lids.moveTo(e.x + 46 * f.eyeW, e.y - 12); lids.ellipse(e.x + (e.x < 300 ? -4 : 4), e.y - 12, 46 * f.eyeW, 22, 0, 0, Math.PI * 2); });
    [300 - cw * 0.52, 300 + cw * 0.52].forEach(x => { cheeks.moveTo(x + 46, 486); cheeks.arc(x, 486, 46, 0, Math.PI * 2); });
    return { f, face, eyes, eyeZones, lips, cap, areas: { lips: lipArea, lids, cheeks, body: SH } };
  }

  // shoulders (drawn over the hair)
  const SH = new Path2D();
  SH.moveTo(226, 640); SH.bezierCurveTo(220, 680, 120, 690, 20, 720); SH.lineTo(580, 720);
  SH.bezierCurveTo(480, 690, 380, 680, 374, 640); SH.closePath();

  const bandPath = new Path2D();
  bandPath.moveTo(86, 452);
  bandPath.bezierCurveTo(66, 250, 160, 98, 300, 98);
  bandPath.bezierCurveTo(440, 98, 534, 250, 514, 452);
  bandPath.bezierCurveTo(504, 476, 478, 476, 470, 446);
  bandPath.bezierCurveTo(462, 330, 420, 254, 300, 256);
  bandPath.bezierCurveTo(180, 254, 138, 330, 130, 446);
  bandPath.bezierCurveTo(122, 476, 96, 476, 86, 452);
  bandPath.closePath();

  // ---------- eyes ----------
  // Upper and lower lid curves; flip = -1 (left eye, outer corner to the left) / 1.
  function lids(e, flip, f) {
    const hw = 42.5 * f.eyeW, uh = 23 * f.open, lh = 16 * f.openLo, t = f.tilt;
    const ix = e.x - flip * hw * 0.92, ox = e.x + flip * hw * 1.08;
    const iy = e.y + 3 + t * 0.25, oy = e.y + 4 - t;
    const po = f.mono ? 0.2 : 0; // monolid: flatter inner lid, apex shifted outwards
    return {
      ix, iy, ox, oy, hw, uh, lh,
      up: [ix, iy, e.x - flip * hw * (0.5 - po), e.y - uh * (0.96 - po * 0.6), e.x + flip * hw * (0.47 + po * 0.3), e.y - uh - t * 0.3, ox, oy],
      lo: [ox, oy, e.x + flip * hw * 0.54, e.y + lh * 0.78, e.x - flip * hw * 0.38, e.y + lh * 1.1, ix, iy],
    };
  }
  function bez(b, t) {
    const u = 1 - t;
    return [u * u * u * b[0] + 3 * u * u * t * b[2] + 3 * u * t * t * b[4] + t * t * t * b[6],
            u * u * u * b[1] + 3 * u * u * t * b[3] + 3 * u * t * t * b[5] + t * t * t * b[7]];
  }
  function bezNormalUp(b, t) { // derivative-based normal pointing "up" (negative y)
    const a = bez(b, Math.max(0, t - 0.01)), c = bez(b, Math.min(1, t + 0.01));
    let nx = c[1] - a[1], ny = -(c[0] - a[0]);
    const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (ny > 0) { nx = -nx; ny = -ny; }
    return [nx, ny];
  }
  function socket(g, e, ch, f) {
    const deep = f.hood ? 1.6 : 1;
    soft(g, ell(e.x, e.y - 6, 54 * f.eyeW, 30), rgba(ch.skinShade, 0.22 * deep, -15), 24);
    soft(g, ell(e.x + 4, e.y - 14 - 4 * f.open, 42 * f.eyeW, 12), 'rgba(200,120,120,0.12)', 14);  // lid tint
    soft(g, ell(e.x, e.y + 22 + 8 * f.openLo, 32, 7), rgba(ch.skinShade, f.undereye, -30), 10);    // under-eye
    soft(g, ell(e.x, e.y + 38, 34, 8), 'rgba(255,240,230,0.12)', 12);
    soft(g, ell(e.x + 4, e.y - 38, 46, 9), 'rgba(255,245,235,' + (f.hood ? 0.3 : 0.18) + ')', 12); // brow bone
  }
  function crease(g, e, flip, ch, y, a, f) {
    const path = (q) => { q.moveTo(e.x - flip * 32 * f.eyeW, e.y + y + 12); q.bezierCurveTo(e.x - flip * 12, e.y + y - 7, e.x + flip * 22, e.y + y - 8, e.x + flip * 48 * f.eyeW, e.y + y + 2 - f.tilt * 0.5); };
    soft(g, path, rgba(ch.skinShade, a * 1.3, -50), 4, 'stroke');
  }

  // Fine, slightly clumped lashes along a lid curve; dir 1 = up (open eye), -1 = down (closed eye).
  function lashFan(g, curve, flip, col, dir, f, seed) {
    const R = rnd(seed), n = Math.round(20 + 10 * f.lash);
    g.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const t = 0.12 + (i + (R() - 0.5) * 0.6) / n * 0.88, [px, py] = bez(curve, t);
      let [nx, ny] = bezNormalUp(curve, t); ny *= dir;
      const len = (3 + t * t * 11 + R() * 2.5) * f.lash, sweep = flip * (1 + t * t * 8);
      const tx = px + nx * len + sweep + (R() - 0.5) * 1.5, ty = py + ny * len;
      const cx = px + nx * len * 0.7, cy = py + ny * len * 0.7 + (dir > 0 ? -1 : 1);
      const bw = 0.45 + R() * 0.35;
      g.beginPath(); g.moveTo(px - bw, py);
      g.quadraticCurveTo(cx, cy, tx, ty);
      g.quadraticCurveTo(cx + flip * 0.8, cy + 0.6 * dir, px + bw, py);
      g.fill();
    }
  }

  function drawEyeOpen(g, e, ch, flip, f) {
    const L = lids(e, flip, f);
    socket(g, e, ch, f);
    if (f.mono) { // smooth lid, fold sits right on the lash line
      soft(g, ell(e.x + flip * 6, e.y - L.uh * 0.8, 36 * f.eyeW, 8), rgba(ch.skinShade, 0.25, -30), 8);
    } else if (f.hood) { // hooded: skin fold hangs low over the lid
      soft(g, ell(e.x + flip * 4, e.y - L.uh - 2, 38 * f.eyeW, 7), rgba(ch.skinShade, 0.35, -40), 6);
      crease(g, e, flip, ch, -L.uh - 5, 0.4, f);
    } else {
      soft(g, ell(e.x + flip * 2, e.y - L.uh * 0.68, 34 * f.eyeW, 9), 'rgba(255,240,230,0.18)', 8);
      crease(g, e, flip, ch, -L.uh - 10, 0.3, f);
    }
    const shape = new Path2D();
    shape.moveTo(L.ix, L.iy); shape.bezierCurveTo(...L.up.slice(2));
    shape.bezierCurveTo(...L.lo.slice(2)); shape.closePath();
    // sclera: off-white, shaded towards the corners
    const sg = g.createRadialGradient(e.x, e.y, 6, e.x, e.y, L.hw * 1.1);
    sg.addColorStop(0, '#fbf8f5'); sg.addColorStop(0.65, '#ece3dd'); sg.addColorStop(1, '#c9b2a8');
    g.fillStyle = sg; g.fill(shape);
    g.save(); g.clip(shape);
    const R = rnd(Math.round(e.x * 7 + rgbOf(ch.eyes)[2]));
    g.lineWidth = 0.5; // faint vessels near the corners
    for (let i = 0; i < 6; i++) {
      const sx = (i < 3 ? L.ix : L.ox), sy = e.y + (R() - 0.5) * 8, d = (i < 3 ? flip : -flip);
      g.strokeStyle = 'rgba(200,90,90,0.22)';
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + d * 6, sy + (R() - 0.5) * 6, sx + d * (9 + R() * 6), sy + (R() - 0.5) * 8); g.stroke();
    }
    const ix = e.x - flip * 1, iy = e.y + 2, IR = f.iris;
    const ig = g.createRadialGradient(ix, iy, 2, ix, iy, IR);
    ig.addColorStop(0, shade(ch.eyes, 45)); ig.addColorStop(0.4, shade(ch.eyes, 20)); ig.addColorStop(0.8, ch.eyes); ig.addColorStop(1, shade(ch.eyes, -50));
    g.fillStyle = ig; g.beginPath(); g.arc(ix, iy, IR, 0, Math.PI * 2); g.fill();
    g.lineWidth = 0.9;
    for (let i = 0; i < 90; i++) { // radial fibres
      const a = R() * Math.PI * 2, r0 = IR * 0.42 + R() * 2, r1 = IR * (0.6 + R() * 0.38);
      g.strokeStyle = R() < 0.5 ? rgba(ch.eyes, 0.3, 60) : rgba(ch.eyes, 0.35, -45);
      g.beginPath(); g.moveTo(ix + Math.cos(a) * r0, iy + Math.sin(a) * r0); g.lineTo(ix + Math.cos(a) * r1, iy + Math.sin(a) * r1); g.stroke();
    }
    g.strokeStyle = rgba(ch.eyes, 0.35, 50); g.lineWidth = 1.2; // collarette
    g.beginPath(); g.arc(ix, iy, IR * 0.5, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = rgba(ch.eyes, 0.85, -75); g.lineWidth = 1.6;   // limbal ring
    g.beginPath(); g.arc(ix, iy, IR - 0.7, 0, Math.PI * 2); g.stroke();
    const glow = g.createRadialGradient(ix, iy + IR * 0.6, 1, ix, iy + IR * 0.5, IR * 0.7);
    glow.addColorStop(0, rgba(ch.eyes, 0.4, 90)); glow.addColorStop(1, rgba(ch.eyes, 0, 90));
    g.fillStyle = glow; g.beginPath(); g.arc(ix, iy, IR - 2, 0.15, Math.PI - 0.15); g.fill();
    const PR = IR * 0.4, pg = g.createRadialGradient(ix, iy, 1, ix, iy, PR);
    pg.addColorStop(0, '#050303'); pg.addColorStop(0.85, '#0d0807'); pg.addColorStop(1, 'rgba(13,8,7,0)');
    g.fillStyle = pg; g.beginPath(); g.arc(ix, iy, PR, 0, Math.PI * 2); g.fill();
    // shadow cast by the upper lid and lashes
    const lg = g.createLinearGradient(0, e.y - L.uh, 0, e.y + 2);
    lg.addColorStop(0, 'rgba(50,25,20,0.6)'); lg.addColorStop(0.5, 'rgba(50,25,20,0.2)'); lg.addColorStop(1, 'rgba(50,25,20,0)');
    g.fillStyle = lg; g.fillRect(e.x - 60, e.y - 40, 120, 42);
    // catchlights: window reflection + soft fill
    g.fillStyle = 'rgba(255,255,255,0.92)'; g.beginPath(); g.ellipse(ix + IR * 0.32, iy - IR * 0.38, 3.6, 2.8, -0.4, 0, Math.PI * 2); g.fill();
    soft(g, ell(ix - IR * 0.3, iy + IR * 0.4, 3, 1.6), 'rgba(255,255,255,0.35)', 3);
    g.restore();
    // waterline + tear duct
    g.save(); g.lineCap = 'round';
    g.strokeStyle = 'rgba(214,140,140,0.5)'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(L.lo[0] - flip * 4, L.lo[1] + 1); g.bezierCurveTo(L.lo[2], L.lo[3] + 1, L.lo[4], L.lo[5] + 1, L.ix + flip * 5, L.iy + 1); g.stroke();
    g.fillStyle = 'rgba(214,120,120,0.55)'; g.beginPath(); g.ellipse(L.ix + flip * 3, L.iy, 4, 2.6, 0, 0, Math.PI * 2); g.fill();
    if (f.mono) { // epicanthic fold over the inner corner
      soft(g, (q) => { q.moveTo(L.ix - flip * 3, L.iy + 4); q.quadraticCurveTo(L.ix + flip * 2, L.iy - 8, L.ix + flip * 14, L.iy - 10); }, rgba(ch.skinShade, 0.45, -40), 2, 'stroke');
    }
    // lower lid line (soft)
    g.strokeStyle = rgba(ch.skinShade, 0.22, -45); g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(L.lo[0], L.lo[1] + 2); g.bezierCurveTo(L.lo[2], L.lo[3] + 3, L.lo[4], L.lo[5] + 3, L.ix, L.iy + 2); g.stroke();
    // upper lash line
    const lash = '#1b120f';
    g.strokeStyle = lash; g.lineWidth = 2 + f.lash * 0.6;
    g.beginPath(); g.moveTo(L.ix + flip * 4, L.iy - 1); g.bezierCurveTo(...L.up.slice(2)); g.stroke();
    lashFan(g, L.up, flip, lash, 1, f, Math.round(e.x * 3));
    // sparse lower lashes towards the outer corner
    const RL = rnd(Math.round(e.x * 7)); g.lineCap = 'round';
    for (let i = 0; i < 11; i++) { // fine, uneven, mostly at the outer corner
      const t = 0.02 + Math.pow(RL(), 1.6) * 0.6, [px, py] = bez(L.lo, t), len = (2 + (1 - t) * 3.5 + RL() * 1.5) * f.lash;
      g.strokeStyle = 'rgba(30,20,18,' + (0.12 + RL() * 0.18) + ')'; g.lineWidth = 0.5 + RL() * 0.3;
      g.beginPath(); g.moveTo(px, py + 2); g.quadraticCurveTo(px + flip * 0.6, py + 2 + len * 0.6, px + flip * (1 + (1 - t) * 1.8), py + 2 + len); g.stroke();
    }
    g.restore();
  }

  function drawEyeClosed(g, e, ch, flip, f) {
    const L = lids(e, flip, f);
    socket(g, e, ch, f);
    soft(g, ell(e.x + flip * 2, e.y - 6, 30 * f.eyeW, 10 + 4 * f.open), 'rgba(255,240,230,0.22)', 16);
    soft(g, ell(e.x, e.y + 9, 34 * f.eyeW, 4), rgba(ch.skinShade, 0.25, -35), 6);
    if (!f.mono) crease(g, e, flip, ch, f.hood ? -14 : -22, 0.28, f);
    const lid = [L.ix, L.iy, e.x - flip * 16, e.y + 6 + 7 * f.openLo, e.x + flip * 22, e.y + 4 + 5 * f.openLo, L.ox, L.oy];
    g.save(); g.lineCap = 'round';
    g.strokeStyle = '#1b120f'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(lid[0], lid[1]); g.bezierCurveTo(...lid.slice(2)); g.stroke();
    lashFan(g, lid, flip, '#1b120f', -1, f, Math.round(e.x * 5));
    g.restore();
  }

  // ---------- brows: hair-by-hair ----------
  function drawBrow(g, e, ch, flip, seed, f) {
    const by = e.y - 46, bl = f.browLen;
    const inner = [e.x - flip * 36, by + f.browIn], peak = [e.x + flip * (14 + 4 * f.arch), by - 4 - 22 * f.arch], tail = [e.x + flip * (50 * bl + 2), by - 4 + f.browTail];
    const spine = (t) => { const u = 1 - t; return [u * u * inner[0] + 2 * u * t * peak[0] + t * t * tail[0], u * u * inner[1] + 2 * u * t * peak[1] + t * t * tail[1]]; };
    // full body near the inner third, tapering to a fine tail
    const R = rnd(seed), col = hexShade(ch.hair, f.browDark), bw = (t) => f.browT * 1.3 * (t < 0.3 ? 0.8 + t * 0.66 : 1 - (t - 0.3) * 1.05);
    g.save(); g.lineCap = 'round';
    for (let t = 0; t <= 1; t += 0.025) { // soft "powder" base under the hairs
      const [x, y] = spine(t);
      soft(g, ell(x, y, 4.5, bw(t) * 0.5), rgba(col, 0.09 * (1 - t * 0.5)), 3);
    }
    const n = Math.round(170 + f.browT * 28);
    for (let i = 0; i < n; i++) {
      const t = R(), [x, y] = spine(t), off = (R() - 0.5) * bw(t);
      const [x2, y2] = spine(Math.min(1, t + 0.04));
      let dx = x2 - x, dy = y2 - y; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const up = t < 0.18 ? 1 - t / 0.18 : 0; // inner hairs point up
      const hx = dx * (1 - up), hy = dy * (1 - up) - up;
      const len = 6 + R() * 5;
      g.lineWidth = 0.7 + R() * 0.6;
      g.strokeStyle = rgba(col, 0.3 + R() * 0.45, (R() - 0.5) * 50);
      g.beginPath(); g.moveTo(x, y + off); g.quadraticCurveTo(x + hx * len * 0.5, y + off + hy * len * 0.5 - 0.8, x + hx * len, y + off + hy * len - off * 0.2); g.stroke();
    }
    g.restore();
  }

  // ---------- hair (behind the face): long, wavy, bob, curly, coily ----------
  function curlMass(g, ch, cx, cy, rx, ry, bottom, seed, coil) {
    const R = rnd(seed), p = new Path2D();
    for (let a = 0; a < Math.PI * 2; a += 0.22) {
      const x = cx + Math.cos(a) * rx, y = Math.min(bottom, cy + Math.sin(a) * ry), r = (coil ? 34 : 46) + R() * 22;
      p.moveTo(x + r, y); p.arc(x, y, r, 0, Math.PI * 2);
    }
    p.moveTo(cx + rx, cy); p.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    const hg = g.createRadialGradient(cx - 60, cy - 80, 30, cx, cy, Math.max(rx, ry) + 60);
    hg.addColorStop(0, shade(ch.hair, 22)); hg.addColorStop(0.6, ch.hair); hg.addColorStop(1, shade(ch.hair, -25));
    g.fillStyle = hg; g.fill(p);
    g.save(); g.clip(p); g.lineCap = 'round';
    ringlets(g, ch, R, coil ? 1500 : 950, () => { // dense spiral curls, darker ones first for depth
      const a = R() * Math.PI * 2, d = Math.sqrt(R());
      return [cx + Math.cos(a) * rx * 1.12 * d, cy + Math.sin(a) * ry * 1.12 * d - 14];
    }, coil, cx);
    soft(g, ell(cx - rx * 0.45, cy - ry * 0.35, rx * 0.35, ry * 0.25, -0.5), rgba(ch.hair, 0.25, 60), 30);
    g.restore();
  }

  // one spiral curl seen from the side: dark body + thin highlight offset towards the light
  function ringlet(g, ch, R, x, y, coil, ang, dark) {
    const L = coil ? 10 + R() * 10 : 22 + R() * 24, r = coil ? 2.4 + R() * 1.6 : 3.8 + R() * 2.6, turns = L / (r * (coil ? 3 : 4.2));
    const dx = Math.cos(ang), dy = Math.sin(ang), n = Math.max(6, Math.ceil(turns * 8)), p = new Path2D();
    for (let k = 0; k <= n; k++) {
      const t = k / n, s = t * L, o = Math.sin(t * turns * 6.283) * r * (1 - t * 0.3);
      const px = x + dx * s - dy * o, py = y + dy * s + dx * o;
      if (k) p.lineTo(px, py); else p.moveTo(px, py);
    }
    // a curl is a twisted tube: shadowed edge, body, then a thin highlight on the lit side
    g.strokeStyle = rgba(ch.hair, 0.55, -55); g.lineWidth = r * 1.5; g.stroke(p);
    if (dark) return;
    g.strokeStyle = rgba(ch.hair, 0.95, -8 + R() * 22); g.lineWidth = r * 0.85; g.stroke(p);
    g.save(); g.translate(-r * 0.22, -r * 0.28);
    g.strokeStyle = rgba(ch.hair, 0.55, 50 + R() * 30); g.lineWidth = Math.max(0.7, r * 0.22); g.stroke(p);
    g.restore();
  }
  function ringlets(g, ch, R, n, pick, coil, cx) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const [x, y] = pick(), lean = Math.max(-1, Math.min(1, (x - cx) / 200)) * 0.6;
      ringlet(g, ch, R, x, y, coil, Math.PI / 2 - lean + (R() - 0.5) * 1.1, i < n * 0.35);
    }
  }

  function strandHair(g, ch, hp, f, wavy, bottom) {
    const hg = g.createLinearGradient(60, 0, 540, 0);
    hg.addColorStop(0, shade(ch.hair, -25)); hg.addColorStop(0.3, shade(ch.hair, 10)); hg.addColorStop(0.7, ch.hair); hg.addColorStop(1, shade(ch.hair, -30));
    g.fillStyle = hg; g.fill(hp);
    g.save(); g.clip(hp);
    const R = rnd(rgbOf(ch.hair)[0] * 31 + 7);
    g.lineCap = 'round';
    for (let i = 0; i < 320; i++) {
      const side = R() < 0.5 ? -1 : 1, x0 = 300 + side * (130 + R() * 110), y0 = 140 + R() * 220;
      const amp = wavy ? 10 + R() * 8 : 0, ph = R() * 6;
      g.strokeStyle = R() < 0.55 ? rgba(ch.hair, 0.22, 35 + R() * 30) : rgba(ch.hair, 0.3, -35);
      g.lineWidth = 0.8 + R() * 2;
      g.beginPath(); g.moveTo(x0, y0);
      for (let y = y0; y <= bottom; y += 12) {
        const k = (y - y0) / (bottom - y0);
        g.lineTo(x0 + side * k * 30 + Math.sin(y * 0.035 + ph) * amp * k, y);
      }
      g.stroke();
    }
    (wavy ? [330, 470, 610] : [420]).forEach(y => { // sheen
      soft(g, ell(300 - f.cheek - 34, y, 16, wavy ? 40 : 150, 0.08), rgba(ch.hair, 0.35, 70), 20);
      soft(g, ell(300 + f.cheek + 30, y + (wavy ? 30 : 0), 13, wavy ? 36 : 140, -0.08), rgba(ch.hair, 0.22, 60), 20);
    });
    g.restore();
  }

  function drawHair(g, ch, f) {
    const cw = f.cheek, st = f.hair;
    if (st === 'tied') { // pulled back for an up-do
      if (f.tiedFrom === 'coily' || f.tiedFrom === 'curly') return curlMass(g, ch, 300, 300, cw + 4, 186, 430, 55, f.tiedFrom === 'coily');
      const p = new Path2D();
      p.moveTo(300 - cw - 12, 440); p.bezierCurveTo(300 - cw - 24, 220, 300 - cw * 0.6, 112, 300, 112);
      p.bezierCurveTo(300 + cw * 0.6, 112, 300 + cw + 24, 220, 300 + cw + 12, 440); p.closePath();
      return strandHair(g, ch, p, f, false, 440);
    }
    if (st === 'coily') return curlMass(g, ch, 300, 330, cw + 110, 250, 600, 77, true);
    if (st === 'curly') return curlMass(g, ch, 300, 400, cw + 70, 300, 700, 91, false);
    const hp = new Path2D(), o = cw + 42;
    if (st === 'bob') { // sleek chin-length bob with a blunt cut
      hp.moveTo(300, 118);
      hp.bezierCurveTo(300 + o * 0.85, 118, 300 + o + 8, 240, 300 + o, 400);
      hp.bezierCurveTo(300 + o - 2, 520, 300 + o + 4, 590, 300 + o + 10, 636);
      hp.lineTo(300 - o - 10, 636);
      hp.bezierCurveTo(300 - o - 4, 590, 300 - o + 2, 520, 300 - o, 400);
      hp.bezierCurveTo(300 - o - 8, 240, 300 - o * 0.85, 118, 300, 118);
      hp.closePath();
      return strandHair(g, ch, hp, f, false, 640);
    }
    const wavy = st === 'wavy';
    hp.moveTo(300, 120);
    hp.bezierCurveTo(300 + o * 0.74, 120, 300 + o + 12, 260, 300 + o, 420);
    if (wavy) { for (let y = 465; y <= 735; y += 45) hp.quadraticCurveTo(300 + o + 26 - (y - 420) * 0.02, y - 22, 300 + o + 4 - (y - 420) * 0.06, y); }
    else hp.bezierCurveTo(300 + o - 6, 540, 300 + o - 30, 640, 300 + o - 60, 720);
    hp.lineTo(300 - o + 60, 735);
    if (wavy) { for (let y = 690; y >= 420; y -= 45) hp.quadraticCurveTo(300 - o - 26 + (y - 420) * 0.02, y + 22, 300 - o - 4 + (y - 420) * 0.06, y); }
    else hp.bezierCurveTo(300 - o + 30, 640, 300 - o + 6, 540, 300 - o, 420);
    hp.bezierCurveTo(300 - o - 12, 260, 300 - o * 0.74, 120, 300, 120);
    hp.closePath();
    strandHair(g, ch, hp, f, wavy, 720);
  }

  // a few loose strands / curls at the temples, over the face edge
  function frontHair(g, ch, f) {
    const R = rnd(rgbOf(ch.hair)[1] * 17 + 3), cw = f.cheek, curly = f.hair === 'coily' || f.hair === 'curly';
    g.save(); g.lineCap = 'round';
    [-1, 1].forEach(s => {
      const x = 300 + s * (cw - 8);
      if (curly) {
        for (let i = 0; i < 4; i++) {
          g.strokeStyle = rgba(ch.hair, 0.75, (R() - 0.5) * 40); g.lineWidth = f.hair === 'coily' ? 1.4 : 2;
          const r = f.hair === 'coily' ? 3 : 6, y = 440 + i * (f.hair === 'coily' ? 7 : 14);
          g.beginPath(); g.arc(x + s * (2 + R() * 4), y, r, 0, Math.PI * 1.7); g.stroke();
        }
      } else {
        for (let i = 0; i < 6; i++) {
          g.strokeStyle = rgba(ch.hair, 0.4 + R() * 0.4, (R() - 0.5) * 40); g.lineWidth = 0.7 + R() * 0.8;
          const x0 = x - s * R() * 6;
          g.beginPath(); g.moveTo(x0, 440); g.bezierCurveTo(x0 - s * 6, 480, x0 + s * 4, 520, x0 + s * (6 + R() * 8), 560 + R() * 30); g.stroke();
        }
      }
    });
    g.restore();
  }

  // ---------- base face ----------
  function drawBase(geo, ch, eyesOpen) {
    const f = geo.f, facePath = geo.face, cw = f.cheek;
    const c = canvas(W, H), g = c.getContext('2d');
    drawHair(g, ch, f);
    const sh = SH;
    const sgd = g.createLinearGradient(0, 640, 0, 720);
    sgd.addColorStop(0, ch.skinShade); sgd.addColorStop(1, ch.skin);
    g.fillStyle = sgd; g.fill(sh);
    // neck
    const ng = g.createLinearGradient(226, 0, 374, 0);
    ng.addColorStop(0, shade(ch.skin, -4)); ng.addColorStop(0.55, ch.skin); ng.addColorStop(1, shade(ch.skinShade, -18));
    g.fillStyle = ng; g.beginPath();
    g.moveTo(248, 560); g.bezierCurveTo(248, 620, 242, 662, 230, 700); g.lineTo(370, 700);
    g.bezierCurveTo(358, 662, 352, 620, 352, 560); g.closePath(); g.fill();
    g.save(); g.clip(sh);
    soft(g, ell(300, 690, 50, 10), rgba(ch.skinShade, 0.4, -30), 14); // collarbone notch
    g.restore();
    soft(g, ell(300, f.chin - 22, 70 + f.jaw * 0.12, 36), rgba(ch.skinShade, 0.5, -40), 24); // jaw shadow on the neck
    soft(g, (q) => { q.moveTo(250, 600); q.quadraticCurveTo(262, 650, 256, 700); }, rgba(ch.skinShade, 0.3, -40), 8, 'stroke');
    soft(g, (q) => { q.moveTo(350, 600); q.quadraticCurveTo(338, 650, 344, 700); }, rgba(ch.skinShade, 0.3, -40), 8, 'stroke');
    // towel
    const tw = new Path2D();
    tw.moveTo(0, 700); tw.bezierCurveTo(150, 684, 240, 700, 300, 712); tw.bezierCurveTo(360, 700, 450, 684, 600, 700); tw.lineTo(600, 720); tw.lineTo(0, 720); tw.closePath();
    g.fillStyle = '#fbf3f6'; g.fill(tw);
    soft(g, (q) => { q.moveTo(0, 703); q.bezierCurveTo(150, 687, 240, 703, 300, 715); q.bezierCurveTo(360, 703, 450, 687, 600, 703); }, 'rgba(160,110,130,0.35)', 5, 'stroke');
    // ears
    [[300 - cw, -0.15, -1], [300 + cw, 0.15, 1]].forEach(([x, r, s]) => {
      const eg = g.createRadialGradient(x - s * 6, 410, 4, x, 420, 44);
      eg.addColorStop(0, ch.skin); eg.addColorStop(1, shade(ch.skinShade, -15));
      g.fillStyle = eg; g.beginPath(); g.ellipse(x, 420, 22, 40, r, 0, Math.PI * 2); g.fill();
      soft(g, (q) => { q.moveTo(x + s * 4, 392); q.quadraticCurveTo(x + s * 14, 420, x + s * 2, 450); }, rgba(ch.skinShade, 0.5, -50), 4, 'stroke');
    });
    // face: base tone lit from upper left
    const fg = g.createRadialGradient(270, 360, 40, 300, 420, 320);
    fg.addColorStop(0, shade(ch.skin, 12)); fg.addColorStop(0.55, ch.skin); fg.addColorStop(1, shade(ch.skinShade, -10));
    g.fillStyle = fg; g.fill(facePath);
    g.save(); g.clip(facePath);
    // rim shading along the face edge
    g.save(); g.strokeStyle = '#000'; g.lineWidth = 60;
    g.shadowColor = rgba(ch.skinShade, 0.55, -15); g.shadowBlur = 40; g.shadowOffsetX = 3000;
    g.translate(-3000, 0); g.stroke(facePath); g.restore();
    soft(g, ell(300 + cw - 12, 430, 44, 180), rgba(ch.skinShade, 0.25, -20), 40);           // shadow side
    const ct = f.contour, hy = 520 + (f.jawY - 480) * 0.3;
    soft(g, ell(300 - cw + 26, hy, 22, 64, 0.35), rgba(ch.skinShade, ct, -15), 30);       // hollow under cheekbones
    soft(g, ell(300 + cw - 26, hy, 22, 64, -0.35), rgba(ch.skinShade, ct + 0.05, -20), 30);
    soft(g, ell(300, f.chin - 10, f.jaw, 20), rgba(ch.skinShade, 0.22, -20), 22);          // under jaw
    // natural light: forehead, cheekbones, chin, cupid's bow
    soft(g, ell(285, 300, 90, 40), 'rgba(255,250,244,0.26)', 30);
    soft(g, ell(300 - cw * 0.48, 440, 52, 20, -0.4), 'rgba(255,248,240,0.34)', 20);
    soft(g, ell(300 + cw * 0.48, 440, 44, 17, 0.4), 'rgba(255,248,240,0.2)', 20);
    soft(g, ell(300, f.chin - 34, 22, 11), 'rgba(255,248,240,0.16)', 12);
    soft(g, ell(300, f.lipY - f.lipUp - 3, 10, 4), 'rgba(255,250,244,0.35)', 4);
    // cheeks: blush / natural flush
    soft(g, ell(300 - cw * 0.53, 482, 48, 30, -0.2), 'rgba(236,110,120,' + f.blush + ')', 30);
    soft(g, ell(300 + cw * 0.53, 482, 48, 30, 0.2), 'rgba(236,110,120,' + (f.blush * 0.9) + ')', 30);
    // nose
    const w = f.noseW, ty = f.noseY, tr = f.noseTip, top = f.eyeY - 4;
    soft(g, ell(300, ty + 6, w + 12, 16), 'rgba(220,110,100,0.07)', 12);                    // redness around the nose
    soft(g, (q) => { q.moveTo(300 - w * 0.5, top); q.quadraticCurveTo(300 - w * 0.62, ty - 36, 300 - w * 0.8, ty - 4); }, rgba(ch.skinShade, 0.16, -20), 8, 'stroke');
    soft(g, (q) => { q.moveTo(300 + w * 0.5, top); q.quadraticCurveTo(300 + w * 0.66, ty - 36, 300 + w * 0.86, ty - 4); }, rgba(ch.skinShade, 0.3, -28), 9, 'stroke');
    soft(g, ell(299, (top + ty) / 2 - 6, f.bridge, (ty - top) / 2 - 6), 'rgba(255,250,244,0.38)', 7);  // bridge
    soft(g, ell(300, ty + 18, w + 2, 5), rgba(ch.skinShade, 0.42, -45), 6);                // under the tip
    [-1, 1].forEach(s => { // alae: crescent shadow around each wing + light on top
      soft(g, (q) => { q.moveTo(300 + s * (w - 7), ty - 6); q.quadraticCurveTo(300 + s * (w + 8), ty + 2, 300 + s * (w - 1), ty + 17); }, rgba(ch.skinShade, s < 0 ? 0.3 : 0.4, -45), 4, 'stroke');
      soft(g, ell(300 + s * (w - 4), ty + 6, 4.5, 3.5), 'rgba(255,248,240,0.22)', 3);
    });
    soft(g, ell(299, ty - 2, tr, tr * 0.8), 'rgba(255,250,244,0.45)', 6);                  // tip
    soft(g, ell(300 - w * 0.48, ty + 15, w * 0.28, 2.6, 0.35), rgba(ch.skinShade, 0.6, -85), 2); // nostrils
    soft(g, ell(300 + w * 0.48, ty + 15, w * 0.28, 2.6, -0.35), rgba(ch.skinShade, 0.6, -85), 2);
    // philtrum + faint smile lines
    const pt = ty + 26, pb = f.lipY - f.lipUp - 1;
    soft(g, (q) => { q.moveTo(294, pt); q.lineTo(293, pb); }, rgba(ch.skinShade, 0.18, -25), 4, 'stroke');
    soft(g, (q) => { q.moveTo(306, pt); q.lineTo(307, pb); }, rgba(ch.skinShade, 0.22, -25), 4, 'stroke');
    [-1, 1].forEach(s => soft(g, (q) => { q.moveTo(300 + s * (w + 10), ty + 12); q.quadraticCurveTo(300 + s * (f.lipW + 14), f.lipY - 18, 300 + s * (f.lipW + 10), f.lipY + 12); }, rgba(ch.skinShade, 0.1, -30), 8, 'stroke'));
    // skin texture: pores, freckles, mole
    const R = rnd(rgbOf(ch.skin)[1] * 13);
    const poreA = rgba(ch.skinShade, 0.05, -35), poreB = rgba(ch.skinShade, 0.07, -40);
    for (let i = 0; i < 2600; i++) {
      const x = 300 + (R() - 0.5) * 2 * cw, y = 170 + R() * 500;
      g.fillStyle = R() < 0.55 ? 'rgba(255,255,255,0.035)' : poreA;
      g.fillRect(x, y, 1.1, 1.1);
    }
    const fc = hexShade(ch.skinShade, -40);
    for (let i = 0; i < f.freckles; i++) {
      const sp = R() * R(), dx = (R() < 0.5 ? -1 : 1) * sp * 110, x = 300 + dx, y = ty - 22 + (R() - 0.5) * (24 + sp * 40) + Math.abs(dx) * 0.1;
      g.fillStyle = rgba(fc, 0.08 + R() * 0.2);
      g.beginPath(); g.ellipse(x, y, 1 + R() * 1.4, 0.9 + R() * 1.1, R() * 3, 0, Math.PI * 2); g.fill();
    }
    // living skin: uneven warm/cool tone, red shadows (subsurface scattering), finer pores on nose and cheeks
    for (let i = 0; i < 46; i++) {
      const x = 300 + (R() - 0.5) * 2 * cw, y = 200 + R() * 460, r = 18 + R() * 40;
      soft(g, ell(x, y, r, r * (0.6 + R() * 0.5)), R() < 0.6 ? 'rgba(214,96,86,0.035)' : 'rgba(236,196,120,0.035)', 18);
    }
    soft(g, ell(300 - cw + 10, 420, 18, 150), 'rgba(196,70,60,0.07)', 26);
    soft(g, ell(300 + cw - 10, 430, 20, 150), 'rgba(196,70,60,0.09)', 26);
    soft(g, ell(300, f.chin - 4, f.jaw * 0.8, 10), 'rgba(196,70,60,0.06)', 14);
    for (let i = 0; i < 5200; i++) {
      const cx = R() < 0.5 ? 300 + (R() - 0.5) * 2 * f.noseW * 1.6 : 300 + (R() < 0.5 ? -1 : 1) * (cw * 0.25 + R() * cw * 0.45);
      const y = R() < 0.5 ? f.noseY - 20 + R() * 70 : 430 + R() * 110, sz = 0.6 + R() * 0.7;
      g.fillStyle = R() < 0.5 ? poreB : 'rgba(255,255,255,0.05)';
      g.fillRect(cx, y, sz, sz);
    }
    // dewy T-zone sheen (skin after skincare reads as slightly glossy)
    g.save(); g.globalCompositeOperation = 'lighter';
    soft(g, ell(296, 292, 46, 18), 'rgba(255,246,236,0.07)', 18);
    soft(g, ell(299, f.noseY - 30, 6, 26), 'rgba(255,246,236,0.08)', 6);
    soft(g, ell(300 - cw * 0.46, 428, 26, 9, -0.35), 'rgba(255,246,236,0.07)', 10);
    soft(g, ell(300 + cw * 0.46, 428, 20, 7, 0.35), 'rgba(255,246,236,0.04)', 10);
    soft(g, ell(296, f.chin - 30, 12, 6), 'rgba(255,246,236,0.06)', 8);
    g.restore();
    if (f.mole) {
      g.fillStyle = rgba(hexShade(ch.skinShade, -90), 0.85);
      g.beginPath(); g.ellipse(f.mole[0], f.mole[1], 2.6, 2.3, 0.3, 0, Math.PI * 2); g.fill();
    }
    frontHair(g, ch, f);
    g.restore();
    // brows & eyes
    const [EL, ER] = geo.eyes;
    drawBrow(g, EL, ch, -1, 11, f); drawBrow(g, ER, ch, 1, 29, f);
    if (eyesOpen) { drawEyeOpen(g, EL, ch, -1, f); drawEyeOpen(g, ER, ch, 1, f); }
    else { drawEyeClosed(g, EL, ch, -1, f); drawEyeClosed(g, ER, ch, 1, f); }
    return c; // lips are drawn live by drawMouth (client mood)
  }

  // ---------- mouth / mood (pre-rendered per character + mood + colour) ----------
  const MX = 220, MY = 500, MW = 160, MH = 110, MS = 2;
  const mouthCache = new Map();

  function paintLips(g, col, P, skinShade) {
    soft(g, ell(300, P.bot + 4, P.w * 0.55, 5), rgba(skinShade, 0.32, -40), 8); // shadow under lower lip
    g.save(); g.shadowColor = rgba(col, 0.45); g.shadowBlur = 1.5 * MS;
    const lg = g.createLinearGradient(0, P.c, 0, P.bot);
    lg.addColorStop(0, rgba(col, 1, -14)); lg.addColorStop(0.45, rgba(col, 1, 12)); lg.addColorStop(1, rgba(col, 1, -8));
    g.fillStyle = lg; g.fill(P.lower);
    const ug = g.createLinearGradient(0, P.top, 0, P.c + 4);
    ug.addColorStop(0, rgba(col, 1, -4)); ug.addColorStop(1, rgba(col, 1, -38));
    g.fillStyle = ug; g.fill(P.upper);
    g.restore();
    [P.upper, P.lower].forEach((path, k) => { // vertical lip lines (texture)
      g.save(); g.clip(path); g.lineWidth = 0.5;
      g.strokeStyle = rgba(col, 0.18, -45);
      for (let x = P.xl + 6; x < P.xr - 6; x += 2.6) {
        g.beginPath(); g.moveTo(x, k ? P.c + 2 : P.top); g.lineTo(x + (x - 300) * 0.04, k ? P.bot : P.c); g.stroke();
      }
      g.restore();
    });
    g.save(); g.strokeStyle = rgba(col, 0.3, -45); g.lineWidth = 0.7;
    g.stroke(P.upper); g.stroke(P.lower); g.restore();
    soft(g, P.line, rgba(col, 0.85, -115), 2.5, 'stroke');
    g.save(); g.strokeStyle = rgba(col, 0.9, -110); g.lineWidth = 1.1; g.lineCap = 'round'; g.beginPath(); P.line(g); g.stroke(); g.restore();
    soft(g, ell(P.xl + 1, P.c + 1, 2.5, 2), rgba(col, 0.7, -120), 2); // corners
    soft(g, ell(P.xr - 1, P.c + 1, 2.5, 2), rgba(col, 0.7, -120), 2);
    // natural sheen
    const sy = (P.c + P.bot) / 2;
    soft(g, ell(303, sy + 1, P.w * 0.34, 4), 'rgba(255,255,255,0.35)', 5);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(308, sy, 3, 1.2, -0.15, 0, Math.PI * 2); g.fill();
    soft(g, ell(288, P.top + 9, 6, 1.8), 'rgba(255,255,255,0.22)', 2);
  }

  function lipPaths(happy, f) {
    const c = f.lipY - (happy ? 13 : 0), w = f.lipW + (happy ? 6 : 0), xl = 300 - w, xr = 300 + w;
    const top = f.lipY - f.lipUp, dip = top + f.bow, mid = c + (happy ? 11 : 6), lift = happy ? 6 : 12;
    const bot = f.lipY + f.lipLo + (happy ? 1 : 0);
    const upper = new Path2D();
    upper.moveTo(xl, c); upper.bezierCurveTo(xl + 14, c - lift, 300 - 14, top, 300, dip);
    upper.bezierCurveTo(300 + 14, top, xr - 14, c - lift, xr, c);
    upper.quadraticCurveTo(300, mid, xl, c); upper.closePath();
    const lower = new Path2D();
    lower.moveTo(xl, c); lower.quadraticCurveTo(300, mid, xr, c);
    lower.bezierCurveTo(xr - w * 0.22, bot, xl + w * 0.22, bot, xl, c); lower.closePath();
    const line = (q) => { q.moveTo(xl, c); q.quadraticCurveTo(300, mid, xr, c); };
    // visual bottom of the lower lip (bezier peak is at 3/4 of the control offset)
    return { upper, lower, line, xl, xr, c, w, top, bot: c + (bot - c) * 0.75 };
  }

  function renderMouth(ch, mood, col) {
    const f = feat(ch), c = canvas(MW * MS, MH * MS), g = c.getContext('2d');
    g.scale(MS, MS); g.translate(-MX, -MY);
    if (mood === 'wince') {
      const y = f.lipY + 3, outer = new Path2D(); outer.ellipse(300, y, 18 + f.lipW * 0.05, 13 + f.lipLo * 0.06, 0, 0, Math.PI * 2);
      soft(g, ell(300, y + 20, 20, 5), rgba(ch.skinShade, 0.3, -40), 6);
      const og = g.createLinearGradient(0, y - 16, 0, y + 16);
      og.addColorStop(0, rgba(col, 1, -24)); og.addColorStop(1, rgba(col, 1, 8));
      g.fillStyle = og; g.fill(outer);
      const ig = g.createRadialGradient(300, y - 2, 1, 300, y, 11);
      ig.addColorStop(0, '#3a1218'); ig.addColorStop(1, '#6a2a34');
      g.fillStyle = ig; g.beginPath(); g.ellipse(300, y + 1, 10, 7, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#efe6dc'; g.beginPath(); g.ellipse(300, y - 4.5, 7, 2.2, 0, 0, Math.PI * 2); g.fill();
      soft(g, ell(306, y + 10, 6, 2), 'rgba(255,255,255,0.4)', 2);
      return c;
    }
    const happy = mood === 'happy', P = lipPaths(happy, f);
    paintLips(g, col, P, ch.skinShade);
    if (happy) { // lifted corners + soft cheek folds
      soft(g, (q) => { q.moveTo(P.xl - 6, P.c + 2); q.quadraticCurveTo(P.xl - 2, P.c - 3, P.xl + 4, P.c - 1); }, rgba(ch.skinShade, 0.45, -50), 3, 'stroke');
      soft(g, (q) => { q.moveTo(P.xr + 6, P.c + 2); q.quadraticCurveTo(P.xr + 2, P.c - 3, P.xr - 4, P.c - 1); }, rgba(ch.skinShade, 0.45, -50), 3, 'stroke');
      soft(g, ell(P.xl - 10, P.c + 4, 4, 5), rgba(ch.skinShade, 0.22, -40), 4);
      soft(g, ell(P.xr + 10, P.c + 4, 4, 5), rgba(ch.skinShade, 0.22, -40), 4);
    }
    return c;
  }

  function drawMouth(g, ch, mood, lipColor) {
    const col = lipColor || ch.lips, m = mood === 'happy' || mood === 'wince' ? mood : 'neutral';
    const key = ch.skin + ch.lips + ch.band + m + col;
    let c = mouthCache.get(key);
    if (!c) { c = renderMouth(ch, m, col); mouthCache.set(key, c); }
    g.drawImage(c, MX, MY, MW, MH);
  }

  // ---------- headbands (original set: bow, frog, cloud, towel, bear) ----------
  const OUT = 'rgba(60,40,70,0.55)';
  const BAND = {
    bow:   { fill: '#a8e6cf', dots: 'rgba(255,255,255,0.45)' },
    frog:  { fill: '#8fd17a', dots: 'rgba(60,130,60,0.35)' },
    cloud: { fill: '#a9d4ff', dots: null },
    towel: { fill: '#ffe1b8', dots: null },
    bear:  { fill: '#b98b6a', dots: 'rgba(255,255,255,0.12)' },
  };

  function puff(g, x, y, r) {
    g.beginPath();
    g.arc(x - r * 0.9, y, r * 0.6, 0, 6.28); g.arc(x, y - r * 0.35, r * 0.8, 0, 6.28); g.arc(x + r * 0.9, y, r * 0.6, 0, 6.28);
    g.fill();
  }

  function decorBehind(g, kind) {
    if (kind === 'bear') {
      [190, 410].forEach(x => {
        g.fillStyle = BAND.bear.fill; g.strokeStyle = OUT; g.lineWidth = 4;
        g.beginPath(); g.arc(x, 122, 50, 0, 6.28); g.fill(); g.stroke();
        g.fillStyle = '#f2c9a0'; g.beginPath(); g.arc(x, 126, 27, 0, 6.28); g.fill();
      });
    } else if (kind === 'towel') {
      g.fillStyle = BAND.towel.fill; g.strokeStyle = OUT; g.lineWidth = 4;
      g.beginPath(); g.ellipse(300, 90, 96, 64, 0, 0, 6.28); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(190,120,60,0.35)'; g.lineWidth = 3;
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.arc(300 + i * 30, 122, 62, Math.PI * 1.2, Math.PI * 1.6); g.stroke(); }
    }
  }

  function decorFront(g, kind) {
    g.strokeStyle = OUT; g.lineWidth = 4;
    if (kind === 'bow') {
      g.fillStyle = '#ff9cc2';
      g.beginPath(); g.moveTo(300, 112); g.bezierCurveTo(250, 40, 196, 70, 214, 120); g.bezierCurveTo(226, 160, 270, 140, 300, 112); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(300, 112); g.bezierCurveTo(350, 40, 404, 70, 386, 120); g.bezierCurveTo(374, 160, 330, 140, 300, 112); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.beginPath(); g.ellipse(240, 92, 12, 6, -0.5, 0, 6.28); g.fill(); g.beginPath(); g.ellipse(360, 92, 12, 6, 0.5, 0, 6.28); g.fill();
      g.fillStyle = '#ff7fae'; g.beginPath(); g.ellipse(300, 114, 20, 18, 0, 0, 6.28); g.fill(); g.stroke();
    } else if (kind === 'frog') {
      [215, 385].forEach(x => {
        g.fillStyle = BAND.frog.fill; g.beginPath(); g.arc(x, 118, 44, 0, 6.28); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 112, 29, 0, 6.28); g.fill();
        g.fillStyle = '#2a2230'; g.beginPath(); g.arc(x + 4, 116, 15, 0, 6.28); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 9, 109, 5, 0, 6.28); g.fill();
      });
      g.fillStyle = 'rgba(255,140,170,0.6)';
      g.beginPath(); g.ellipse(165, 190, 16, 9, -0.6, 0, 6.28); g.fill(); g.beginPath(); g.ellipse(435, 190, 16, 9, 0.6, 0, 6.28); g.fill();
    } else if (kind === 'cloud') {
      // star hair clip
      g.save(); g.translate(420, 176); g.rotate(0.3);
      g.fillStyle = '#ffd84d'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 15 : 34; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); g.stroke(); g.restore();
    } else if (kind === 'bear') {
      g.fillStyle = '#ffd56b'; // honey bow
      g.beginPath(); g.moveTo(410, 200); g.lineTo(374, 176); g.lineTo(376, 226); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(410, 200); g.lineTo(446, 176); g.lineTo(444, 226); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(410, 201, 11, 0, 6.28); g.fill(); g.stroke();
    }
  }

  // hair over the forehead with a centre part (no headband)
  function hairTexture(g, ch, f, x0, y0, x1, y1, seed) {
    const R = rnd(seed), curly = f.hair === 'coily' || f.hair === 'curly';
    g.lineCap = 'round';
    for (let i = 0; i < (curly ? 420 : 160); i++) {
      const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0);
      g.strokeStyle = R() < 0.5 ? rgba(ch.hair, 0.3, 40 + R() * 30) : rgba(ch.hair, 0.4, -40);
      if (curly) ringlet(g, ch, R, x, y, f.hair === 'coily', Math.PI / 2 - Math.max(-1, Math.min(1, (x - 300) / 200)) * 0.8 + (R() - 0.5), i < 120);
      else { g.lineWidth = 0.8 + R() * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (x - 300) * 0.2, y + 30, x + (x - 300) * 0.35, y + 70); g.stroke(); }
    }
  }
  function drawCap(geo, ch) {
    const c = canvas(W, H), g = c.getContext('2d'), f = geo.f, cw = f.cheek, cap = geo.cap;
    g.save(); g.clip(geo.face);
    soft(g, (q) => { q.moveTo(300 - cw, 372); q.bezierCurveTo(300 - cw + 20, 300, 300 - cw * 0.55, 226, 300, 232); q.bezierCurveTo(300 + cw * 0.55, 226, 300 + cw - 20, 300, 300 + cw, 372); }, rgba(ch.skinShade, 0.55, -40), 16, 'stroke');
    g.restore();
    const hg = g.createLinearGradient(0, 120, 0, 360);
    hg.addColorStop(0, shade(ch.hair, 18)); hg.addColorStop(1, shade(ch.hair, -18));
    g.fillStyle = hg; g.fill(cap);
    g.save(); g.clip(cap);
    const curly = f.hair === 'coily' || f.hair === 'curly';
    if (!curly) {
      const R = rnd(rgbOf(ch.hair)[2] * 13 + 5); g.lineCap = 'round';
      for (let i = 0; i < 260; i++) { // strands sweep from the part to the temples
        const s = R() < 0.5 ? -1 : 1, k = R();
        g.strokeStyle = R() < 0.55 ? rgba(ch.hair, 0.3, 30 + R() * 35) : rgba(ch.hair, 0.35, -40);
        g.lineWidth = 0.8 + R() * 1.8;
        g.beginPath(); g.moveTo(300 + s * R() * 6, 124 + R() * 10);
        g.bezierCurveTo(300 + s * (40 + k * 80), 130 + k * 20, 300 + s * (cw * 0.6 + k * 60), 180 + k * 60, 300 + s * (cw + 10), 250 + k * 130);
        g.stroke();
      }
      soft(g, ell(300 - cw * 0.45, 170, 60, 18, -0.4), rgba(ch.hair, 0.4, 70), 18); // sheen
      soft(g, ell(300 + cw * 0.45, 170, 60, 18, 0.4), rgba(ch.hair, 0.25, 60), 18);
      soft(g, (q) => { q.moveTo(300, 120); q.lineTo(300, 216); }, rgba(ch.skinShade, 0.6, -10), 4, 'stroke'); // part
    } else hairTexture(g, ch, f, 300 - cw - 20, 110, 300 + cw + 20, 370, 61);
    g.restore();
    // soft hairline: fine baby hairs spill over the forehead instead of a hard edge
    const RB = rnd(rgbOf(ch.hair)[0] * 7 + 11), bz = (a, b, c2, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c2 + t * t * t * d; };
    g.lineCap = 'round';
    if (curly) for (let i = 0; i < 46; i++) { // a few curls fall over the hairline
      const s = i % 2 ? 1 : -1, t = 0.05 + RB() * 0.85, x = 300 + s * (300 - bz(290, 300 - cw * 0.55, 300 - cw + 16, 300 - cw - 8, t)), y = bz(222, 212, 296, 362, t) - 6;
      ringlet(g, ch, RB, x, y, f.hair === 'coily', Math.PI / 2 - s * (0.25 + t * 0.6) + (RB() - 0.5) * 0.5, false);
    }
    for (let i = 0; i < 280; i++) {
      const s = i % 2 ? 1 : -1, t = RB() * 0.95;
      const x = 300 + s * (300 - bz(290, 300 - cw * 0.55, 300 - cw + 16, 300 - cw - 8, t)), y = bz(222, 212, 296, 362, t);
      let vx = 300 - x, vy = 430 - y; const vl = Math.hypot(vx, vy); vx /= vl; vy /= vl;
      const len = (curly ? 2.5 : 3) + RB() * (curly ? 4 : 8), x0 = x - vx * 3, y0 = y - vy * 3;
      g.strokeStyle = rgba(ch.hair, 0.3 + RB() * 0.4, (RB() - 0.5) * 30); g.lineWidth = curly ? 0.9 + RB() * 0.6 : 0.5 + RB() * 0.5;
      g.beginPath(); g.moveTo(x0, y0);
      if (curly) g.arc(x0 + vx * len * 0.5, y0 + vy * len * 0.5, len * 0.5, Math.atan2(-vy, -vx), Math.atan2(-vy, -vx) + 4.5);
      else g.quadraticCurveTo(x0 + vx * len * 0.5 + s * 2, y0 + vy * len * 0.5, x0 + vx * len + s * (RB() * 3), y0 + vy * len);
      g.stroke();
    }
    return c;
  }
  // alpha mask of the visible hair (for hair-wash / comb steps)
  function hairMaskOf(geo, ch) {
    const c = canvas(W, H), g = c.getContext('2d');
    drawHair(g, ch, geo.f);
    g.globalCompositeOperation = 'destination-out'; g.fill(geo.face); g.fill(SH);
    g.globalCompositeOperation = 'source-over';
    if (ch.band === 'none') { g.fillStyle = '#000'; g.fill(geo.cap); }
    return c;
  }

  function drawBand(geo, ch) {
    if (ch.band === 'none') return drawCap(geo, ch);
    const c = canvas(W, H), g = c.getContext('2d');
    const kind = ch.band, B = BAND[kind] || BAND.bow;
    decorBehind(g, kind);
    // soft shadow the band casts on the forehead
    g.save(); g.clip(geo.face);
    soft(g, (q) => { q.moveTo(126, 470); q.bezierCurveTo(134, 340, 180, 266, 300, 268); q.bezierCurveTo(420, 266, 466, 340, 474, 470); }, 'rgba(60,30,30,0.35)', 14, 'stroke');
    g.restore();
    g.fillStyle = B.fill; g.fill(bandPath);
    g.save(); g.clip(bandPath);
    // fabric volume: lit from the upper left
    const vg = g.createLinearGradient(80, 100, 520, 460);
    vg.addColorStop(0, 'rgba(255,255,255,0.28)'); vg.addColorStop(0.5, 'rgba(255,255,255,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)');
    g.fillStyle = vg; g.fill(bandPath);
    if (kind === 'cloud') {
      g.fillStyle = 'rgba(255,255,255,0.9)';
      [[150, 300, 26], [300, 160, 30], [430, 300, 24], [220, 210, 20], [390, 200, 22], [120, 410, 18], [480, 410, 18]].forEach(([x, y, r]) => puff(g, x, y, r));
    } else if (kind === 'towel') {
      g.strokeStyle = 'rgba(190,120,60,0.25)'; g.lineWidth = 3;
      for (let y = 110; y < 470; y += 14) { g.beginPath(); g.moveTo(60, y); g.quadraticCurveTo(300, y - 20, 540, y); g.stroke(); }
    } else if (B.dots) { // terry loops / spots
      g.fillStyle = B.dots;
      const R = (n) => { n = Math.sin(n * 127.1) * 43758.5453; return n - Math.floor(n); };
      for (let i = 0; i < 90; i++) { g.beginPath(); g.arc(70 + R(i) * 460, 100 + R(i + 99) * 370, kind === 'frog' ? 6 + R(i + 7) * 9 : 3 + R(i + 7) * 3, 0, 6.28); g.fill(); }
    }
    g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 14;
    g.beginPath(); g.moveTo(130, 446); g.bezierCurveTo(138, 330, 180, 254, 300, 256); g.bezierCurveTo(420, 254, 462, 330, 470, 446); g.stroke();
    g.restore();
    g.strokeStyle = OUT; g.lineWidth = 2.5; g.stroke(bandPath);
    decorFront(g, kind);
    return c;
  }

  // ---------- makeup / stickers ----------
  function heart(g, x, y, s, col) {
    g.fillStyle = col; g.beginPath();
    g.moveTo(x, y + s * 0.35);
    g.bezierCurveTo(x - s, y - s * 0.4, x - s * 0.4, y - s, x, y - s * 0.35);
    g.bezierCurveTo(x + s * 0.4, y - s, x + s, y - s * 0.4, x, y + s * 0.35);
    g.fill();
  }
  function star(g, x, y, r, col) {
    g.fillStyle = col; g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r;
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
  }

  function drawLook(g, look, eyesOpen, geo) {
    geo = geo || cur;
    const f = geo.f;
    const S = SA.CONFIG.style, val = (id) => { const it = S.find(s => s.id === id); return it ? it.value : null; };
    const shadow = val(look.shadow), blush = val(look.blush), st = val(look.sticker), glow = val(look.glow);
    const liner = itemOf(look.liner), lashes = val(look.lashes), cw = f.cheek;
    g.save(); g.clip(geo.face);
    // contour-aware blush: swept along the cheekbone towards the temple, soft edges
    if (blush) {
      [-1, 1].forEach(s => {
        const x = 300 + s * cw * 0.5, y = 476;
        g.save(); g.translate(x, y); g.rotate(-s * 0.38); g.scale(1, 0.55);
        const bg = g.createRadialGradient(0, 0, 4, 0, 0, 66);
        bg.addColorStop(0, rgba(blush, 0.42)); bg.addColorStop(0.55, rgba(blush, 0.2)); bg.addColorStop(1, rgba(blush, 0));
        g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 66, 0, Math.PI * 2); g.fill();
        g.restore();
      });
    }
    // highlighter: cheekbone tops, nose bridge, cupid's bow, brow bone
    if (glow) {
      g.save(); g.globalCompositeOperation = 'screen';
      const spot = (x, y, rx, ry, rot, a) => {
        g.save(); g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
        const hg = g.createRadialGradient(0, 0, 1, 0, 0, rx);
        hg.addColorStop(0, rgba(glow, a)); hg.addColorStop(1, rgba(glow, 0));
        g.fillStyle = hg; g.beginPath(); g.arc(0, 0, rx, 0, Math.PI * 2); g.fill(); g.restore();
      };
      [-1, 1].forEach(s => { spot(300 + s * cw * 0.55, 440, 40, 11, -s * 0.45, 0.55); spot(300 + s * 66, f.eyeY - 44, 22, 7, s * 0.2, 0.35); });
      spot(300, f.noseY - 40, 7, 30, 0, 0.45); spot(300, f.noseY + 8, 6, 5, 0, 0.5);
      spot(300, f.lipY - f.lipUp - 6, 9, 4, 0, 0.5);
      g.restore();
    }
    geo.eyes.forEach((e, i) => {
      const flip = i ? 1 : -1, L = lids(e, flip, f);
      const lid = eyesOpen ? L.up : [L.ix, L.iy, e.x - flip * 16, e.y + 6 + 7 * f.openLo, e.x + flip * 22, e.y + 4 + 5 * f.openLo, L.ox, L.oy];
      // eyeshadow: only on the lid, deepest at the outer corner, blended up into the crease
      if (shadow) {
        const top = eyesOpen ? e.y - L.uh - 30 : e.y - 34;
        const p = new Path2D(); p.moveTo(lid[0], lid[1]); p.bezierCurveTo(...lid.slice(2));
        p.quadraticCurveTo(L.ox + flip * 16, L.oy - 14, e.x + flip * 10, top);
        p.quadraticCurveTo(e.x - flip * 30, top + 2, lid[0] - flip * 4, lid[1] - 6); p.closePath();
        g.save(); g.clip(p);
        const sg = g.createRadialGradient(e.x + flip * 22, e.y - 8, 3, e.x + flip * 8, e.y - 10, 58);
        sg.addColorStop(0, rgba(shadow, 0.78)); sg.addColorStop(0.5, rgba(shadow, 0.45)); sg.addColorStop(1, rgba(shadow, 0));
        g.fillStyle = sg; g.fillRect(e.x - 80, e.y - 90, 160, 110);
        if (eyesOpen) { // shimmer on the centre of the lid
          const sh = g.createRadialGradient(e.x, e.y - L.uh * 0.9, 1, e.x, e.y - L.uh * 0.9, 14);
          sh.addColorStop(0, 'rgba(255,255,255,0.35)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sh; g.fillRect(e.x - 20, e.y - L.uh - 16, 40, 32);
        }
        g.restore();
        if (eyesOpen) { // smudged along the lower lash line, outer half
          g.save(); g.lineCap = 'round'; g.strokeStyle = rgba(shadow, 0.35); g.lineWidth = 4;
          g.beginPath(); g.moveTo(L.lo[0], L.lo[1] + 2); g.bezierCurveTo(L.lo[2], L.lo[3] + 3, (L.lo[2] + L.lo[4]) / 2, (L.lo[3] + L.lo[5]) / 2 + 3, e.x - flip * 6, e.y + L.lh + 1); g.stroke();
          g.restore();
        }
      }
      // eyeliner along the lash line; the wing lifts from the outer corner
      if (liner && liner.value) {
        g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = liner.value; g.fillStyle = liner.value;
        g.lineWidth = 2.2; g.beginPath(); g.moveTo(lid[0] + flip * 6, lid[1] - 1); g.bezierCurveTo(...lid.slice(2)); g.stroke();
        const [mx, my] = bez(lid, 0.55);
        g.lineWidth = 3.6; g.beginPath(); g.moveTo(mx, my - 0.5); g.quadraticCurveTo(...bez(lid, 0.8), lid[6], lid[7]); g.stroke();
        if (liner.kind === 'wing') {
          const wx = lid[6] + flip * 17, wy = lid[7] - (eyesOpen ? 10 : 4);
          g.beginPath(); g.moveTo(lid[6] - flip * 10, lid[7] - 2); g.quadraticCurveTo(lid[6] + flip * 6, lid[7] - 2, wx, wy);
          g.quadraticCurveTo(lid[6] + flip * 3, lid[7] + 1.5, lid[6] - flip * 12, lid[7] + 0.5); g.closePath(); g.fill();
        }
        g.restore();
      }
      // mascara: longer, darker, fuller lashes on top of the natural ones
      if (lashes) {
        const k = lashes === 'drama' ? 1.75 : lashes === 'volume' ? 1.45 : 1.22, fl = Object.assign({}, f, { lash: f.lash * k });
        const reps = lashes === 'mascara' ? 1 : 2;
        for (let r = 0; r < reps; r++) lashFan(g, lid, flip, '#0b0706', eyesOpen ? 1 : -1, fl, Math.round(e.x * 11) + r * 7);
      }
    });
    if (st === 'freckles') {
      g.fillStyle = 'rgba(140,80,50,0.45)';
      const pts = [[250, 462], [262, 474], [240, 478], [272, 458], [350, 462], [338, 474], [360, 478], [328, 458], [292, 450], [308, 452]];
      pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); });
    } else if (st === 'hearts') {
      heart(g, 410, 488, 20, '#ff6f9c'); heart(g, 440, 455, 12, '#ff9fbf'); heart(g, 188, 500, 10, '#ff9fbf');
    } else if (st === 'stars') {
      star(g, 412, 470, 18, '#ffd34d'); star(g, 438, 440, 10, '#fff1a6'); star(g, 192, 486, 11, '#ffe27a');
    }
    g.restore();
  }

  // ---------- hairdos & outfits (salon levels) ----------
  const itemOf = (id) => SA.CONFIG.style.find(s => s.id === id);
  function hairBlob(g, ch, build, seed) {
    const p = new Path2D(); build(p);
    const b = g.createLinearGradient(0, 40, 0, 720);
    b.addColorStop(0, shade(ch.hair, 26)); b.addColorStop(1, shade(ch.hair, -22));
    g.fillStyle = b; g.fill(p);
    g.save(); g.clip(p);
    const R = rnd(seed); g.lineCap = 'round';
    const hk = ch.f && ch.f.hair;
    if (hk === 'coily' || hk === 'curly') ringlets(g, ch, R, 700, () => [R() * W, R() * H], hk === 'coily', 300);
    else for (let i = 0; i < 260; i++) {
      const x = R() * W, y = R() * H, a = R() * 6.28, r = 18 + R() * 40;
      g.strokeStyle = R() < 0.5 ? rgba(ch.hair, 0.3, 45 + R() * 25) : rgba(ch.hair, 0.38, -40);
      g.lineWidth = 0.7 + R() * 1.3; g.beginPath(); g.arc(x, y, r, a, a + 0.9); g.stroke();
    }
    g.restore();
  }
  function scrunchie(g, x, y, rx, ry, col) {
    g.fillStyle = col; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.28); g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.15)'; g.lineWidth = 2;
    for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * rx * 0.35, y - ry); g.lineTo(x + k * rx * 0.35, y + ry); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x - rx * 0.3, y - ry * 0.4, rx * 0.35, ry * 0.25, 0, 0, 6.28); g.fill();
  }
  function braid(g, ch, x0, y0, x1, y1, seed) {
    const n = 11;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, s = i % 2 ? 1 : -1, w = 24 - t * 8;
      hairBlob(g, ch, (p) => p.ellipse(x + s * 6, y, w, 22, s * 0.6, 0, 6.28), seed + i);
      g.strokeStyle = rgba(ch.hair, 0.5, -50); g.lineWidth = 2;
      g.beginPath(); g.ellipse(x + s * 6, y, w, 22, s * 0.6, 0, 6.28); g.stroke();
    }
    scrunchie(g, x1, y1 + 18, 14, 9, '#ff8fb1');
  }
  function flower(g, x, y, r, col) {
    g.fillStyle = col;
    for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6, r * 0.55, 0, 6.28); g.fill(); }
    g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(x, y, r * 0.35, 0, 6.28); g.fill();
  }
  const UP = { bun: 1, spacebuns: 1, pony: 1, braids: 1 };
  function isUp(look, art) {
    if (!look || art.ch.band !== 'none') return false;
    const it = itemOf(look.hairdo); return !!(it && UP[it.value]);
  }
  // hairdos are drawn every frame in salon steps: bake each one once per client
  function drawHairdo(g, look, art) {
    if (!look || art.ch.band !== 'none') return;
    const it = itemOf(look.hairdo); if (!it || !it.value) return;
    if (!art._hd || art._hd.k !== it.value) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      hairdoRaw(c.getContext('2d'), art, it.value); art._hd = { k: it.value, c };
    }
    g.drawImage(art._hd.c, 0, 0);
  }
  function hairdoRaw(g, art, k) {
    const ch = art.ch, cw = art.geo.f.cheek;
    g.save();
    if (k === 'bun') {
      hairBlob(g, ch, (p) => p.arc(300, 96, 60, 0, 6.28), 5);
      scrunchie(g, 300, 150, 44, 13, '#ff9cc2');
    } else if (k === 'spacebuns') {
      [-1, 1].forEach(s => { hairBlob(g, ch, (p) => p.arc(300 + s * cw * 0.6, 118, 46, 0, 6.28), 9 + s); scrunchie(g, 300 + s * cw * 0.6, 160, 30, 9, '#b8e0ff'); });
    } else if (k === 'pony') {
      const x = 300 + cw + 6;
      hairBlob(g, ch, (p) => { p.moveTo(x - 10, 300); p.bezierCurveTo(x + 70, 340, x + 70, 520, x + 30, 690); p.bezierCurveTo(x + 10, 640, x - 20, 560, x - 24, 330); p.closePath(); }, 13);
      scrunchie(g, x, 306, 20, 26, '#c9a7ff');
    } else if (k === 'braids') {
      braid(g, ch, 300 - cw - 18, 390, 300 - cw - 34, 668, 21);
      braid(g, ch, 300 + cw + 18, 390, 300 + cw + 34, 668, 41);
    } else if (k === 'crown') {
      const cols = ['#ff9cc2', '#fff3f8', '#c9a7ff', '#ffb38a', '#9fd8ff'];
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI + i * Math.PI / 10, x = 300 + Math.cos(a) * (cw + 6), y = 300 + Math.sin(a) * 172;
        g.fillStyle = '#6fbf73'; g.beginPath(); g.ellipse(x + 10, y + 6, 12, 5, a, 0, 6.28); g.fill();
        flower(g, x, y, 15 + (i % 2) * 5, cols[i % cols.length]);
      }
    }
    g.restore();
  }
  function topPath(nw, nd) {
    const p = new Path2D();
    p.moveTo(0, 720); p.lineTo(4, 706);
    p.bezierCurveTo(90, 688, 170, 676, 300 - nw, 668);
    p.quadraticCurveTo(300, 668 + nd * 2, 300 + nw, 668);
    p.bezierCurveTo(430, 676, 510, 688, 596, 706); p.lineTo(600, 720); p.closePath();
    return p;
  }
  function drawOutfit(g, look, art) {
    if (!look) return;
    const ch = art.ch, cw = art.geo.f.cheek;
    const top = itemOf(look.top), acc = itemOf(look.acc);
    g.save();
    if (top && top.value) {
      const col = top.value, k = top.kind;
      if (k === 'sweater') { // turtleneck
        g.fillStyle = shade(col, -8); g.beginPath(); g.moveTo(244, 598); g.lineTo(356, 598); g.lineTo(360, 676); g.lineTo(240, 676); g.closePath(); g.fill();
        g.strokeStyle = rgba(col, 0.6, -40); g.lineWidth = 2;
        for (let x = 250; x < 356; x += 12) { g.beginPath(); g.moveTo(x, 602); g.lineTo(x, 672); g.stroke(); }
      }
      const NECK = { kimono: [30, 30], cami: [110, 6], sweater: [60, -4], dress: [104, 16], offshoulder: [190, -2], blouse: [46, 10], denim: [40, 34], sailor: [40, 30], sport: [44, 4], cardigan: [36, 40], satin: [100, 20] };
      const nk = NECK[k] || [52, 14], p = topPath(nk[0], nk[1]);
      const tg = g.createLinearGradient(0, 660, 0, 720); tg.addColorStop(0, shade(col, 12)); tg.addColorStop(1, shade(col, -14));
      g.fillStyle = tg; g.fill(p);
      g.save(); g.clip(p);
      if (k === 'kimono') {
        g.strokeStyle = '#fff3f8'; g.lineWidth = 10; g.beginPath(); g.moveTo(240, 668); g.lineTo(300, 720); g.lineTo(360, 668); g.stroke();
        for (let i = 0; i < 9; i++) flower(g, 40 + i * 64, 704 - (i % 2) * 8, 6, i % 2 ? '#ffffff' : '#ffd2e2');
      } else if (k === 'hoodie') {
        g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.beginPath(); g.moveTo(286, 690); g.lineTo(282, 720); g.moveTo(314, 690); g.lineTo(318, 720); g.stroke();
        g.fillStyle = rgba(col, 0.9, -20); g.beginPath(); g.ellipse(300, 668, 70, 12, 0, 0, 6.28); g.fill();
      } else if (k === 'cami') {
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 2; g.setLineDash([4, 5]);
        g.beginPath(); g.moveTo(186, 690); g.quadraticCurveTo(300, 716, 414, 690); g.stroke(); g.setLineDash([]);
      } else if (k === 'tee') {
        g.strokeStyle = rgba(col, 0.8, -30); g.lineWidth = 4; g.beginPath(); g.moveTo(248, 668); g.quadraticCurveTo(300, 698, 352, 668); g.stroke();
        star(g, 420, 708, 8, '#ffffff');
      } else if (k === 'dress' || k === 'satin') { // sweetheart neckline; satin gets a lace trim and sheen
        if (k === 'satin') {
          const sh = g.createLinearGradient(120, 0, 480, 0); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.35, 'rgba(255,255,255,0.35)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(0.75, 'rgba(255,255,255,0.25)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = sh; g.fillRect(0, 660, 600, 60);
          g.fillStyle = '#fff7f0'; for (let x = 196; x <= 404; x += 9) { const y = 668 + (1 - Math.pow((x - 300) / 104, 2)) * 22; g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI); g.fill(); }
        } else {
          g.strokeStyle = rgba(col, 0.7, -35); g.lineWidth = 2; g.beginPath(); g.moveTo(196, 670); g.quadraticCurveTo(250, 700, 300, 686); g.quadraticCurveTo(350, 700, 404, 670); g.stroke();
        }
      } else if (k === 'offshoulder') { // ruffle across the shoulders
        g.fillStyle = rgba(col, 1, 18);
        for (let x = 0; x <= 600; x += 22) { g.beginPath(); g.ellipse(x, 678 + Math.abs(x - 300) * 0.03, 14, 10, 0, 0, Math.PI * 2); g.fill(); }
        g.strokeStyle = rgba(col, 0.5, -35); g.lineWidth = 1.5;
        for (let x = 0; x <= 600; x += 22) { g.beginPath(); g.moveTo(x - 6, 672); g.lineTo(x - 2, 688); g.stroke(); }
      } else if (k === 'blouse') { // rounded white collar + buttons
        g.fillStyle = '#ffffff'; g.strokeStyle = 'rgba(150,130,150,0.5)'; g.lineWidth = 1.5;
        [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300, 676); g.bezierCurveTo(300 + s * 20, 668, 300 + s * 62, 664, 300 + s * 70, 672); g.bezierCurveTo(300 + s * 74, 696, 300 + s * 30, 706, 300, 682); g.closePath(); g.fill(); g.stroke(); });
        g.fillStyle = rgba(col, 1, -40); [698, 712].forEach(y => { g.beginPath(); g.arc(300, y, 2.6, 0, Math.PI * 2); g.fill(); });
      } else if (k === 'denim') { // jacket with lapels over a white tee, orange stitching
        g.fillStyle = '#f7f4f0'; g.beginPath(); g.moveTo(262, 668); g.quadraticCurveTo(300, 712, 338, 668); g.lineTo(326, 720); g.lineTo(274, 720); g.closePath(); g.fill();
        g.fillStyle = rgba(col, 1, -18);
        [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300 + s * 40, 666); g.lineTo(300 + s * 70, 672); g.lineTo(300 + s * 34, 720); g.lineTo(300 + s * 24, 720); g.closePath(); g.fill(); });
        g.strokeStyle = 'rgba(230,150,70,0.85)'; g.lineWidth = 1.2; g.setLineDash([3, 3]);
        [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300 + s * 64, 676); g.lineTo(300 + s * 32, 718); g.moveTo(300 + s * 150, 690); g.lineTo(300 + s * 150, 720); g.stroke(); });
        g.setLineDash([]);
      } else if (k === 'sailor') { // square navy collar with white stripes + red bow
        g.fillStyle = '#26365f';
        [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300 + s * 40, 668); g.lineTo(300 + s * 130, 674); g.lineTo(300 + s * 140, 720); g.lineTo(300, 720); g.lineTo(300, 704); g.closePath(); g.fill(); });
        g.strokeStyle = '#ffffff'; g.lineWidth = 2.5;
        [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300 + s * 46, 676); g.lineTo(300 + s * 122, 680); g.lineTo(300 + s * 130, 720); g.stroke(); });
        g.fillStyle = '#e04a5a'; g.beginPath(); g.moveTo(300, 706); g.lineTo(282, 696); g.lineTo(282, 716); g.closePath(); g.moveTo(300, 706); g.lineTo(318, 696); g.lineTo(318, 716); g.closePath(); g.fill();
        g.beginPath(); g.arc(300, 706, 4.5, 0, Math.PI * 2); g.fill();
      } else if (k === 'sport') { // track jacket: stand collar, zipper, side stripes
        g.fillStyle = rgba(col, 1, -16); g.beginPath(); g.moveTo(252, 668); g.quadraticCurveTo(300, 676, 348, 668); g.lineTo(350, 684); g.quadraticCurveTo(300, 692, 250, 684); g.closePath(); g.fill();
        g.strokeStyle = '#d9d9e3'; g.lineWidth = 3; g.beginPath(); g.moveTo(300, 676); g.lineTo(300, 720); g.stroke();
        g.fillStyle = '#c0c0cc'; g.fillRect(296, 684, 8, 10);
        g.strokeStyle = '#ffffff'; g.lineWidth = 4; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(300 + s * 200, 700); g.lineTo(300 + s * 280, 712); g.stroke(); });
      } else if (k === 'cardigan') { // V-neck knit with buttons and ribbing
        g.strokeStyle = rgba(col, 0.9, -28); g.lineWidth = 6;
        g.beginPath(); g.moveTo(264, 668); g.lineTo(300, 720); g.lineTo(336, 668); g.stroke();
        g.fillStyle = '#fff6e8'; [700, 714].forEach(y => { g.beginPath(); g.arc(300 + (720 - y) * 0.02, y, 3, 0, Math.PI * 2); g.fill(); });
        g.strokeStyle = rgba(col, 0.35, -30); g.lineWidth = 1;
        for (let x = 12; x < 600; x += 10) { g.beginPath(); g.moveTo(x, 690); g.lineTo(x, 720); g.stroke(); }
      }
      g.restore();
      if (k === 'dress') { g.strokeStyle = shade(col, -10); g.lineWidth = 6; g.beginPath(); g.moveTo(212, 676); g.lineTo(232, 640); g.moveTo(388, 676); g.lineTo(368, 640); g.stroke(); }
      if (k === 'cami') { g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(198, 690); g.lineTo(222, 650); g.moveTo(402, 690); g.lineTo(378, 650); g.stroke(); }
    }
    if (acc && acc.value) {
      const k = acc.value;
      if (k === 'pearls') {
        for (let t = 0; t <= 1.0001; t += 1 / 14) { const u = 1 - t, x = u * u * 250 + 2 * u * t * 300 + t * t * 350, y = u * u * 650 + 2 * u * t * 704 + t * t * 650;
          const pg = g.createRadialGradient(x - 2, y - 2, 1, x, y, 7); pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#e6dccf');
          g.fillStyle = pg; g.beginPath(); g.arc(x, y, 6.5, 0, 6.28); g.fill(); }
      } else if (k === 'choker') {
        g.fillStyle = '#3a2a40'; g.beginPath(); g.moveTo(250, 600); g.quadraticCurveTo(300, 614, 350, 600); g.lineTo(351, 614); g.quadraticCurveTo(300, 628, 249, 614); g.closePath(); g.fill();
        heart(g, 300, 630, 12, '#ff6f9c');
      } else if (k === 'pendant' || k === 'layers') { // fine gold chain(s) with a drop
        const chain = (dy, drop) => {
          g.strokeStyle = '#d9a93c'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(246, 640); g.quadraticCurveTo(300, 690 + dy * 2, 354, 640); g.stroke();
          if (drop) { const y = 665 + dy; const pg = g.createRadialGradient(298, y + 4, 1, 300, y + 6, 8); pg.addColorStop(0, '#fff2c0'); pg.addColorStop(1, '#c99228');
            g.fillStyle = pg; g.beginPath(); g.moveTo(300, y); g.quadraticCurveTo(308, y + 8, 300, y + 15); g.quadraticCurveTo(292, y + 8, 300, y); g.fill(); }
        };
        chain(0, true); if (k === 'layers') { chain(12, false); chain(22, true); }
      } else if (k === 'scarf') { // silk neck scarf tied at the side
        g.fillStyle = '#e86f8a'; g.beginPath(); g.moveTo(246, 612); g.quadraticCurveTo(300, 636, 354, 612); g.lineTo(356, 632); g.quadraticCurveTo(300, 656, 244, 632); g.closePath(); g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)'; for (let x = 256; x < 350; x += 14) { g.beginPath(); g.arc(x, 626 + Math.sin((x - 246) / 34) * 4, 2.2, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = '#d65577'; g.beginPath(); g.moveTo(336, 628); g.lineTo(366, 668); g.lineTo(348, 672); g.closePath(); g.moveTo(340, 628); g.lineTo(380, 650); g.lineTo(372, 664); g.closePath(); g.fill();
        g.beginPath(); g.arc(340, 630, 9, 0, Math.PI * 2); g.fill();
      } else if (k === 'flower') { // hair flower by the temple
        flower(g, 300 + cw - 18, 300, 20, '#ff8fb1'); flower(g, 300 + cw + 8, 326, 13, '#ffffff');
        g.fillStyle = '#6fbf73'; g.beginPath(); g.ellipse(300 + cw - 40, 316, 14, 5, -0.6, 0, 6.28); g.fill();
      } else if (k === 'drops' || k === 'studs') {
        [-1, 1].forEach(s => {
          const x = 300 + s * (cw + 4), y = 462;
          if (k === 'studs') { star(g, x, y, 6, '#ffffff'); g.fillStyle = 'rgba(190,220,255,0.9)'; g.beginPath(); g.arc(x, y, 3, 0, 6.28); g.fill(); return; }
          g.strokeStyle = '#d9a93c'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 18); g.stroke();
          const pg = g.createRadialGradient(x - 2, y + 22, 1, x, y + 24, 8); pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#e2d6c8');
          g.fillStyle = pg; g.beginPath(); g.arc(x, y + 25, 7, 0, 6.28); g.fill();
        });
      } else if (k === 'hoops' || k === 'stars') {
        [-1, 1].forEach(s => {
          const x = 300 + s * (cw + 4), y = 458;
          if (k === 'hoops') { g.strokeStyle = '#e8b84a'; g.lineWidth = 4; g.beginPath(); g.arc(x, y + 18, 16, 0, 6.28); g.stroke(); }
          else star(g, x, y + 8, 11, '#ffd34d');
        });
      }
    }
    g.restore();
  }

  // ---------- public ----------
  function build(ch) {
    const geo = geometry(feat(ch));
    const art = {
      ch, geo, lipTint: null,
      open: drawBase(geo, ch, true),
      top: drawBand(geo, ch),
    };
    // menu thumbnails only need the open-eyed face: the rest is drawn on first use in a level
    const lazy = (name, make) => Object.defineProperty(art, name, { configurable: true, get() { const v = make(); Object.defineProperty(art, name, { value: v, writable: true }); return v; } });
    lazy('closed', () => drawBase(geo, ch, false));
    lazy('hairMask', () => hairMaskOf(geo, ch));
    // hair pulled back, drawn lazily the first time an up-do is chosen
    art.up = () => art._up || (art._up = (() => {
      const gt = Object.assign({}, geo, { f: Object.assign({}, geo.f, { hair: 'tied', tiedFrom: geo.f.hair }) });
      return { open: drawBase(gt, ch, true), closed: drawBase(gt, ch, false) };
    })());
    return art;
  }

  // Active client geometry, used by the Step Engine (zones, clipping, eye slots).
  const EYES = [{ x: 232, y: 398 }, { x: 368, y: 398 }];
  let cur = geometry(DEF), curTop = bandPath, hairA = null;
  function use(art) {
    cur = art.geo; curTop = art.ch.band === 'none' ? cur.cap : bandPath;
    hairA = art.hairMask.getContext('2d').getImageData(0, 0, W, H).data;
    cur.eyes.forEach((e, i) => { EYES[i].x = e.x; EYES[i].y = e.y; });
  }

  // Returns a zone predicate for the coverage grid: skin under the band, minus eyes & lips.
  const probe = canvas(2, 2).getContext('2d');
  function inZone(x, y) {
    return probe.isPointInPath(cur.face, x, y) && !probe.isPointInPath(curTop, x, y) &&
      !probe.isPointInPath(cur.eyeZones[0], x, y) && !probe.isPointInPath(cur.eyeZones[1], x, y) &&
      !probe.isPointInPath(cur.lips, x, y);
  }
  // Zones by name: face (skin), hair, lips, lids, cheeks
  function inArea(name, x, y) {
    if (!name || name === 'face') return inZone(x, y);
    if (name === 'hair') { const xi = x | 0, yi = y | 0; return !!hairA && xi >= 0 && yi >= 0 && xi < W && yi < H && hairA[(yi * W + xi) * 4 + 3] > 100; }
    return probe.isPointInPath(cur.areas[name], x, y);
  }
  // Clip for paint stamps of a zone (hair is masked at render time instead)
  function clipArea(g, name) {
    if (!name || name === 'face') return clipSkin(g);
    if (name === 'hair') return;
    g.clip(cur.areas[name]);
  }

  // Clip helper: face minus eyes & lips (used by mask/foam layers)
  function clipSkin(g) {
    const p = new Path2D();
    p.addPath(cur.face);
    p.addPath(cur.eyeZones[0]); p.addPath(cur.eyeZones[1]); p.addPath(cur.lips);
    g.clip(p, 'evenodd');
  }

  function thumbnail(art, size, dirtCanvas, look, extra, over) {
    const c = canvas(size, Math.round(size * H / W)), g = c.getContext('2d');
    g.scale(size / W, size / W);
    g.drawImage(isUp(look, art) ? art.up().open : art.open, 0, 0);
    if (look) drawLook(g, look, true, art.geo);
    drawMouth(g, art.ch, dirtCanvas ? 'wince' : 'happy', (look && lookLip(look)) || art.lipTint || null);
    if (dirtCanvas) g.drawImage(dirtCanvas, 0, 0);
    if (extra) g.drawImage(extra, 0, 0);
    if (look) drawOutfit(g, look, art);
    g.drawImage(art.top, 0, 0);
    if (look) drawHairdo(g, look, art);
    if (over) g.drawImage(over, 0, 0);
    return c;
  }

  function lookLip(look) {
    const it = SA.CONFIG.style.find(s => s.id === look.lips);
    return it ? it.value : null;
  }

  return { W, H, build, use, inZone, inArea, clipArea, drawHairdo, drawOutfit, isUp, clipSkin, drawLook, drawMouth, lookLip, thumbnail, canvas, heart, star, flower, EYES, get facePath() { return cur.face; } };
})();
