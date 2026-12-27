// Particles (pooled, no allocations in the loop), the salon around the client, tools and pointers.
window.SA = window.SA || {};

SA.FX = (function () {
  const N = 400, pool = [];
  let density = 1; // graphics setting: share of particles actually spawned
  for (let i = 0; i < N; i++) pool.push({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, size: 1, type: 0, color: '#fff', rot: 0, vr: 0 });
  const T = { bubble: 0, drop: 1, sparkle: 2, confetti: 3 };
  const CONF = ['#ff8fb1', '#b99be6', '#ffd34d', '#8fd3c7', '#ffffff', '#ff9e7a'];

  function spawn(type, x, y, vx, vy, life, size, color) {
    if (density < 1 && Math.random() > density) return null;
    for (let i = 0; i < N; i++) {
      const p = pool[i];
      if (p.on) continue;
      p.on = true; p.type = T[type]; p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.life = 0; p.max = life; p.size = size; p.color = color || '#fff';
      p.rot = Math.random() * 6.28; p.vr = (Math.random() - 0.5) * 8;
      return p;
    }
    return null;
  }

  function burst(x, y, n, spread) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = 40 + Math.random() * spread;
      spawn('sparkle', x, y, Math.cos(a) * s, Math.sin(a) * s, 0.6 + Math.random() * 0.5, 4 + Math.random() * 6, Math.random() < 0.5 ? '#fff6c8' : '#ffffff');
    }
  }

  function confetti(w, n) {
    for (let i = 0; i < n; i++) {
      spawn('confetti', Math.random() * w, -20 - Math.random() * 200, (Math.random() - 0.5) * 80, 120 + Math.random() * 160, 3 + Math.random() * 1.5, 6 + Math.random() * 6, CONF[i % CONF.length]);
    }
  }

  function update(dt) {
    for (let i = 0; i < N; i++) {
      const p = pool[i]; if (!p.on) continue;
      p.life += dt; if (p.life >= p.max) { p.on = false; continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
      if (p.type === T.drop) p.vy += 900 * dt;
      else if (p.type === T.bubble) { p.vy -= 20 * dt; p.vx *= 0.98; }
      else if (p.type === T.sparkle) { p.vx *= 0.92; p.vy *= 0.92; }
      else if (p.type === T.confetti) p.vx += Math.sin(p.life * 4 + p.rot) * 30 * dt;
    }
  }

  function render(g) {
    for (let i = 0; i < N; i++) {
      const p = pool[i]; if (!p.on) continue;
      const k = 1 - p.life / p.max;
      g.globalAlpha = Math.min(1, k * 1.6);
      if (p.type === T.bubble) { // soap bubble: clear body, iridescent rim, window highlight
        const s = Math.max(2, p.size) * 2.2;
        g.drawImage(soapSprite(), p.x - s / 2, p.y - s / 2, s, s);
      } else if (p.type === T.drop && p.color !== 'water') { // sand grain
        g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.size, 0, 6.28); g.fill();
      } else if (p.type === T.drop) { // water drop: clear, darker edge, bright highlight
        const s = p.size;
        g.save(); g.translate(p.x, p.y);
        g.beginPath(); g.moveTo(0, -s * 1.7); g.bezierCurveTo(s * 0.5, -s * 0.8, s, -s * 0.1, s, s * 0.25); g.arc(0, s * 0.25, s, 0, Math.PI); g.bezierCurveTo(-s, -s * 0.1, -s * 0.5, -s * 0.8, 0, -s * 1.7);
        const dg = g.createLinearGradient(-s, 0, s, 0);
        dg.addColorStop(0, 'rgba(120,160,200,0.55)'); dg.addColorStop(0.5, 'rgba(225,240,255,0.25)'); dg.addColorStop(1, 'rgba(110,150,195,0.6)');
        g.fillStyle = dg; g.fill();
        g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); g.ellipse(-s * 0.35, -s * 0.1, s * 0.18, s * 0.34, 0.3, 0, 6.28); g.fill();
        g.restore();
      } else if (p.type === T.sparkle) {
        const s = p.size * (0.6 + 0.4 * Math.sin(p.life * 20));
        g.fillStyle = p.color; g.beginPath();
        g.moveTo(p.x, p.y - s); g.quadraticCurveTo(p.x, p.y, p.x + s, p.y); g.quadraticCurveTo(p.x, p.y, p.x, p.y + s);
        g.quadraticCurveTo(p.x, p.y, p.x - s, p.y); g.quadraticCurveTo(p.x, p.y, p.x, p.y - s); g.fill();
      } else {
        g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillStyle = p.color;
        g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); g.restore();
      }
    }
    g.globalAlpha = 1;
  }

  let soap = null;
  function soapSprite() {
    if (soap) return soap;
    const S = 64, m = S / 2; soap = document.createElement('canvas'); soap.width = soap.height = S;
    const g = soap.getContext('2d');
    const body = g.createRadialGradient(m, m, m * 0.6, m, m, m * 0.96);
    body.addColorStop(0, 'rgba(255,255,255,0.04)'); body.addColorStop(0.75, 'rgba(225,235,255,0.18)'); body.addColorStop(1, 'rgba(200,215,240,0.55)');
    g.fillStyle = body; g.beginPath(); g.arc(m, m, m * 0.96, 0, 6.28); g.fill();
    [['rgba(255,170,210,0.45)', 2.6, 3.6], ['rgba(150,220,255,0.45)', 3.7, 4.6], ['rgba(255,230,150,0.4)', 0.2, 1.2], ['rgba(170,140,255,0.35)', 1.2, 2.2]].forEach(([c, a0, a1]) => {
      g.strokeStyle = c; g.lineWidth = 2.2; g.beginPath(); g.arc(m, m, m * 0.88, a0, a1); g.stroke();
    });
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath(); g.ellipse(m - m * 0.38, m - m * 0.4, m * 0.16, m * 0.09, -0.7, 0, 6.28); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(m + m * 0.45, m + m * 0.42, m * 0.06, 0, 6.28); g.fill();
    return soap;
  }

  function clear() { for (let i = 0; i < N; i++) pool[i].on = false; }

  // ---------- tools: pictures from art/tools.webp in screen space, the working end sits at (x, y) ----------
  const tinted = new Map(); // coloured tips (paint on a brush, a lipstick bullet) are tinted once per colour
  function tip(key, r, color) {
    const id = key + color; let c = tinted.get(id); if (c) return c;
    const im = SA.Face.pic('tools'); if (!im) return null;
    c = document.createElement('canvas'); c.width = r[2]; c.height = r[3]; const g = c.getContext('2d');
    g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]); g.globalCompositeOperation = 'multiply'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(im, r[0], r[1], r[2], r[3], 0, 0, r[2], r[3]);
    if (tinted.size > 12) tinted.delete(tinted.keys().next().value);
    tinted.set(id, c); return c;
  }
  const SWING = { pad: 0.16, sponge: -0.18, blender: -0.14, brush: 0.12, mbrush: 0.16, comb: -0.07, guasha: 0.14, lipstick: 0.08 };
  function drawTool(g, name, x, y, s, active, color, t) {
    const all = SA.ART.tools || {}, r = all[active && all[name + '_on'] ? name + '_on' : name]; if (!r) return;
    const k = s * r[6], turn = (active ? SWING[name] || 0 : 0) + Math.sin(t * 1.7) * (active ? 0 : 0.03);
    g.save(); g.translate(x, y + (active ? 0 : Math.sin(t * 2.1) * 3)); g.rotate(turn); g.scale(k, k);
    SA.Face.sheet(g, 'tools', r, -r[4], -r[5], r[2], r[3]);
    const m = all[name + '_tip'], c = m && color && tip(name, m, color);
    if (c) g.drawImage(c, m[4] - r[4], m[5] - r[5]);
    g.restore();
    if (active && name === 'shower') jets(g, x, y, s, t);
    if (active && name === 'dryer') air(g, x, y, s, t);
  }
  function jets(g, x, y, s, t) { // thin streams of water with travelling highlights
    g.save(); g.lineCap = 'round';
    for (let i = -4; i <= 4; i++) {
      const x0 = x + i * 7.5 * s, x1 = x + i * 12 * s, y0 = y - 16 * s, y1 = y + (46 + (i & 1) * 12) * s, gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.7, 'rgba(205,230,250,0.5)'); gr.addColorStop(1, 'rgba(205,230,250,0)');
      g.strokeStyle = gr; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      const q = (t * 3.4 + i * 0.37) % 1; g.strokeStyle = 'rgba(255,255,255,' + 0.9 * (1 - q) + ')'; g.lineWidth = 2.6 * s; g.beginPath(); g.moveTo(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q); g.lineTo(x0 + (x1 - x0) * Math.min(1, q + 0.12), y0 + (y1 - y0) * Math.min(1, q + 0.12)); g.stroke();
    }
    g.restore();
  }
  function air(g, x, y, s, t) { // warm air
    g.save(); g.lineCap = 'round';
    for (let k = 0; k < 4; k++) { const q = (t * 1.6 + k / 4) % 1, r = (12 + q * 46) * s; g.strokeStyle = 'rgba(255,236,205,' + 0.6 * (1 - q) + ')'; g.lineWidth = 3.4 * s; g.beginPath(); g.arc(x + 20 * s, y - 14 * s, r, 2.2, 3.5); g.stroke(); }
    g.restore();
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  function twinkle(g, x, y, s, color) { // four-pointed glint
    g.fillStyle = color; g.beginPath(); g.moveTo(x, y - s); g.quadraticCurveTo(x, y, x + s, y); g.quadraticCurveTo(x, y, x, y + s); g.quadraticCurveTo(x, y, x - s, y); g.quadraticCurveTo(x, y, x, y - s); g.fill();
  }
  // the pointing hand of the hints; its fingertip is at (x, y)
  function hand(g, x, y, size, t) {
    const k = size / 60, press = 0.5 + 0.5 * Math.sin(t * 5);
    g.save(); g.translate(x, y); g.strokeStyle = 'rgba(255,255,255,' + 0.9 * (1 - press) + ')'; g.lineWidth = 3 * k; g.beginPath(); g.arc(0, 0, (9 + press * 17) * k, 0, 6.2832); g.stroke();
    g.translate(0, press * 3 * k); g.rotate(-0.32); g.scale(k, k); g.lineJoin = 'round';
    const body = () => {
      g.beginPath(); g.moveTo(-6.5, 6); g.bezierCurveTo(-6.5, -2, 6.5, -2, 6.5, 6); g.lineTo(6.5, 27); // pointing finger
      g.bezierCurveTo(8, 23, 17, 23.5, 17.5, 29.5); g.bezierCurveTo(19, 26, 27, 27, 27, 33); g.bezierCurveTo(29, 30.5, 35, 32, 35, 37.5); // curled fingers
      g.lineTo(35, 48); g.bezierCurveTo(35, 60, 28, 66, 16, 66); g.lineTo(8, 66); g.bezierCurveTo(0, 66, -5, 62, -9, 56); g.lineTo(-20, 40); g.bezierCurveTo(-23, 34, -15, 29, -10.5, 34); g.lineTo(-6.5, 39); g.closePath();
    };
    g.save(); g.translate(2, 4); g.fillStyle = 'rgba(70,30,80,0.3)'; body(); g.fill(); g.restore();
    const gr = g.createLinearGradient(-20, 0, 30, 66); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#f3dff0'); g.fillStyle = gr; body(); g.fill(); g.strokeStyle = '#8a5fb8'; g.lineWidth = 2.6; g.stroke();
    g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); [[17.2, 31], [26.6, 34.5]].forEach(([a, b]) => { g.moveTo(a, b); g.lineTo(a, b + 11); }); g.moveTo(6.5, 28); g.lineTo(6.5, 39); g.stroke();
    g.restore();
  }

  // ---------- the salon ----------
  function cover(g, name, w, h, fx, fy) { // fill the screen with a picture, keeping (fx, fy) in view
    const im = SA.Face.pic(name); if (!im) return false;
    const z = g.getTransform().a, pw = Math.round(w * z), ph = Math.round(h * z), key = name + pw + 'x' + ph; // scaled once per screen size, then copied pixel for pixel
    if (wall.key !== key) {
      const c = wall.c, k = Math.max(pw / im.width, ph / im.height); c.width = pw; c.height = ph; wall.key = key; const q = c.getContext('2d'); q.imageSmoothingQuality = 'high';
      q.drawImage(im, (pw - im.width * k) * fx, (ph - im.height * k) * fy, im.width * k, im.height * k);
    }
    g.drawImage(wall.c, 0, 0, w, h); return true;
  }
  const wall = { c: document.createElement('canvas'), key: '' };
  function wash(g, w, h, a, b) { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  function room(g, w, h) { if (!cover(g, 'room', w, h, 0.5, 0.35)) wash(g, w, h, '#f6e2df', '#efc9d6'); }
  // menu: the same salon behind a dreamy veil; bubbles float on top (spawned by the main loop)
  function dreamy(g, w, h) {
    if (cover(g, 'room', w, h, 0.5, 0.35)) wash(g, w, h, 'rgba(178,146,232,0.62)', 'rgba(250,170,196,0.5)'); else wash(g, w, h, '#c3aeee', '#fbc1cd');
  }
  // Counter in front of the client, from y to the bottom of the screen. decor: products standing at its sides.
  let slab = null;
  function marble() { // soft veins, painted once
    if (slab) return slab;
    slab = document.createElement('canvas'); slab.width = 1024; slab.height = 256; const g = slab.getContext('2d'), R = SA.Face.rnd(77);
    g.lineCap = 'round';
    for (let i = 0; i < 15; i++) {
      let x = R() * 1100 - 60, y = -10, a = 0.5 + R() * 0.7; const w = 1 + R() * 3.4, c = R() < 0.3 ? '206,160,120' : '176,140,160';
      while (y < 270) { a += (R() - 0.5) * 0.5; a = Math.max(0.25, Math.min(1.5, a)); const nx = x + Math.cos(a) * 26, ny = y + Math.sin(a) * 15; [[w * 5, 0.035], [w * 2, 0.06], [w * 0.7, 0.13]].forEach(([l, o]) => { g.strokeStyle = 'rgba(' + c + ',' + o + ')'; g.lineWidth = l; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); }); x = nx; y = ny; }
    }
    return slab;
  }
  const decorU = (w, h) => Math.max(46, Math.min(w * 0.17, h * 0.17, 128)), decorH = (w, h) => decorU(w, h) * 1.2; // the tallest bottle
  function counter(g, w, h, y, decor) {
    const ch = h - y; if (ch <= 0) return;
    let gr = g.createLinearGradient(0, y - 26, 0, y); gr.addColorStop(0, 'rgba(90,40,60,0)'); gr.addColorStop(1, 'rgba(90,40,60,0.3)'); g.fillStyle = gr; g.fillRect(0, y - 26, w, 26); // she casts a shade on its far edge
    gr = g.createLinearGradient(0, y, 0, h); gr.addColorStop(0, '#f3e3e6'); gr.addColorStop(0.16, '#fdf4f3'); gr.addColorStop(0.7, '#fbeeee'); gr.addColorStop(1, '#f0dce2'); g.fillStyle = gr; g.fillRect(0, y, w, ch);
    const m = marble(), k = Math.max(w / m.width, ch / m.height, 0.6); g.drawImage(m, 0, 0, Math.min(m.width, w / k), Math.min(m.height, ch / k), 0, y, Math.min(m.width, w / k) * k, Math.min(m.height, ch / k) * k);
    gr = g.createLinearGradient(0, y, 0, y + 22); gr.addColorStop(0, 'rgba(120,60,80,0.26)'); gr.addColorStop(1, 'rgba(120,60,80,0)'); g.fillStyle = gr; g.fillRect(0, y, w, 22);
    g.fillStyle = 'rgba(255,255,255,0.95)'; g.fillRect(0, y - 1.5, w, 3); g.fillStyle = '#d9b27c'; g.fillRect(0, y + 1.5, w, 2);
    const it = SA.ART.items; if (!decor || !it || !SA.Face.pic('items')) return;
    const u = decorU(w, h);
    DECOR.forEach(([key, x, dy, z]) => { // anchored to the nearest side
      const r = it[key]; if (!r) return; const px = x > 0 ? x * u : w + x * u; if (Math.abs(px - w / 2) < w * 0.24) return;
      const q = u * z / r[3], by = y + 8 + dy * u; g.save(); g.globalAlpha = 0.14; g.translate(px, by + 1); g.scale(1, -0.45); SA.Face.sheet(g, 'items', r, -r[4] * q, -r[5] * q, r[2] * q, r[3] * q); g.restore();
      SA.Face.soft(g, px, by - 1, r[2] * q * 0.56, u * 0.075, 0, [[0, 'rgba(90,40,60,0.42)'], [1, 'rgba(90,40,60,0)']]); SA.Face.sheet(g, 'items', r, px - r[4] * q, by - r[5] * q, r[2] * q, r[3] * q);
    });
  }
  const DECOR = [['pump', 0.5, 0, 1.2], ['jar', 1.05, 0.08, 0.56], ['spray', -0.42, 0, 1.12], ['palette', -1.12, 0.08, 0.5], ['tube', 1.75, 0, 0.98], ['jar', 2.35, 0.1, 0.5], ['mascara', -1.85, 0, 0.9], ['lipstick', -2.3, 0.06, 0.66]];

  // open cabinet with three shelves; cols = tint of each shelf
  function cabinet(g, b, cols) {
    const r = Math.min(20, b.h * 0.06), p = Math.max(5, b.h * 0.018);
    g.save(); g.shadowColor = 'rgba(80,30,60,0.35)'; g.shadowBlur = 26; g.shadowOffsetY = 10; g.fillStyle = '#fffaf8'; roundRect(g, b.x - p, b.y - p, b.w + p * 2, b.h + p * 2, r); g.fill(); g.restore();
    let gr = g.createLinearGradient(b.x, 0, b.x + b.w, 0); gr.addColorStop(0, '#f1dfe2'); gr.addColorStop(0.5, '#fff8f6'); gr.addColorStop(1, '#eedade'); g.fillStyle = gr; roundRect(g, b.x - p, b.y - p, b.w + p * 2, b.h + p * 2, r); g.fill();
    g.save(); roundRect(g, b.x, b.y, b.w, b.h, r * 0.7); g.clip();
    cols.forEach((c, i) => {
      const y = b.y + b.rh * i, t = Math.max(6, b.rh * 0.1);
      gr = g.createLinearGradient(0, y, 0, y + b.rh); gr.addColorStop(0, SA.Face.mix(c, '#5a3048', 0.35)); gr.addColorStop(0.28, SA.Face.mix(c, '#ffffff', 0.52)); gr.addColorStop(1, SA.Face.mix(c, '#ffffff', 0.72)); g.fillStyle = gr; g.fillRect(b.x, y, b.w, b.rh);
      SA.Face.soft(g, b.x + b.w / 2, y + b.rh * 0.45, b.w * 0.46, b.rh * 0.5, 0, [[0, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
      [[b.x, 1], [b.x + b.w, -1]].forEach(([x, d]) => { gr = g.createLinearGradient(x, 0, x + d * b.w * 0.05, 0); gr.addColorStop(0, 'rgba(80,30,60,0.28)'); gr.addColorStop(1, 'rgba(80,30,60,0)'); g.fillStyle = gr; g.fillRect(Math.min(x, x + d * b.w * 0.05), y, b.w * 0.05, b.rh); });
      gr = g.createLinearGradient(0, y + b.rh - t * 1.5, 0, y + b.rh); gr.addColorStop(0, '#fffdfc'); gr.addColorStop(0.5, '#fff5f2'); gr.addColorStop(0.52, '#ecd6d6'); gr.addColorStop(1, '#dfc3c8'); g.fillStyle = gr; g.fillRect(b.x, y + b.rh - t * 1.5, b.w, t * 1.5);
    });
    g.restore();
  }

  return { setDensity(d) { density = d; }, spawn, burst, confetti, update, render, clear, drawTool, twinkle, hand, room, counter, decorH, cabinet, dreamy };
})();
