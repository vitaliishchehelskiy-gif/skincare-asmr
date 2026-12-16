// Particles (pooled, no allocations in the loop), tools and backgrounds.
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

  // ---------- tools (drawn in screen space, contact point at 0,0, s = scale) ----------
  function drawTool(g, name, x, y, s, active, color) {
    g.save(); g.translate(x, y); g.scale(s, s);
    if (density > 0.5) { g.shadowColor = 'rgba(80,40,80,0.25)'; g.shadowBlur = 18; g.shadowOffsetY = 8; } // blur is costly on weak phones
    if (name === 'pad') {
      g.rotate(active ? 0.15 : 0);
      g.fillStyle = color || '#ffffff'; g.beginPath(); g.arc(0, 0, 54, 0, 6.28); g.fill();
      g.shadowColor = 'transparent';
      g.strokeStyle = 'rgba(190,190,210,0.7)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 50, 0, 6.28); g.stroke();
      g.strokeStyle = 'rgba(200,200,220,0.5)'; g.lineWidth = 1.5;
      for (let i = 0; i < 26; i++) { const a = i * 0.9, r = 10 + (i * 7) % 36; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 5, a, a + 2); g.stroke(); }
    } else if (name === 'bottle' || name === 'scrub') {
      const body = name === 'bottle' ? '#8db8f0' : '#f2b5c9';
      g.rotate(-0.25);
      g.fillStyle = body; roundRect(g, 4, 14, 64, 110, 18); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255,255,255,0.35)'; roundRect(g, 12, 26, 12, 84, 6); g.fill();
      g.fillStyle = '#ffffff'; roundRect(g, 18, 56, 36, 34, 8); g.fill();
      g.fillStyle = body; g.beginPath(); g.arc(36, 73, 8, 0, 6.28); g.fill();
      g.fillStyle = '#4a6fa5'; g.fillRect(26, -6, 20, 22); g.fillRect(-6, -10, 44, 10);
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.beginPath(); g.arc(-6, -4, 10, 0, 6.28); g.arc(2, -14, 7, 0, 6.28); g.fill();
    } else if (name === 'sponge') {
      g.rotate(active ? -0.1 : 0.1);
      g.fillStyle = '#ffd56b'; roundRect(g, -56, -38, 112, 76, 24); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#f3b94a'; roundRect(g, -56, 14, 112, 24, 12); g.fill();
      g.fillStyle = 'rgba(210,150,40,0.5)';
      const holes = [[-30, -18], [-4, -24], [24, -14], [-16, 0], [12, 4], [38, -2], [-38, 2]];
      holes.forEach(([hx, hy]) => { g.beginPath(); g.ellipse(hx, hy, 6, 4, 0.3, 0, 6.28); g.fill(); });
    } else if (name === 'brush') {
      g.rotate(-0.7);
      g.fillStyle = color || '#8fc79a'; g.beginPath(); g.ellipse(0, -6, 22, 28, 0, 0, 6.28); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#e9d7c0'; g.fillRect(-20, -46, 40, 30);
      g.fillStyle = '#c0c4d6'; g.fillRect(-16, -62, 32, 18);
      g.fillStyle = '#b48ce0'; roundRect(g, -10, -170, 20, 112, 10); g.fill();
    } else if (name === 'guasha') {
      g.rotate(-0.4);
      const gr = g.createLinearGradient(-40, -40, 40, 40);
      gr.addColorStop(0, '#ffd3e2'); gr.addColorStop(0.5, '#f7a8c6'); gr.addColorStop(1, '#e889b0');
      g.fillStyle = gr; g.globalAlpha = 0.95;
      g.beginPath(); g.moveTo(0, 34);
      g.bezierCurveTo(-60, -6, -36, -58, 0, -26); g.bezierCurveTo(36, -58, 60, -6, 0, 34); g.fill();
      g.shadowColor = 'transparent'; g.globalAlpha = 1;
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
      g.beginPath(); g.arc(-18, -22, 12, 3.6, 5.2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(14, -16, 5, 3, 0.6, 0, 6.28); g.fill();
    } else if (name === 'tweezers') {
      g.rotate(0.5);
      const gap = active ? 0 : 7;
      g.strokeStyle = '#c7cad8'; g.lineWidth = 7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-gap, 0); g.lineTo(-10, -120); g.stroke();
      g.beginPath(); g.moveTo(gap, 0); g.lineTo(10, -120); g.stroke();
      g.shadowColor = 'transparent';
      g.strokeStyle = '#ff9cc2'; g.lineWidth = 9;
      g.beginPath(); g.moveTo(-8, -70); g.lineTo(-10, -112); g.stroke();
      g.beginPath(); g.moveTo(8, -70); g.lineTo(10, -112); g.stroke();
      g.fillStyle = '#ff9cc2'; g.beginPath(); g.arc(0, -124, 12, 0, 6.28); g.fill();
    } else if (name === 'dropper') {
      g.rotate(0.35);
      g.fillStyle = 'rgba(255,190,210,0.95)'; g.beginPath(); g.moveTo(-6, -10); g.lineTo(0, 4); g.lineTo(6, -10); g.closePath(); g.fill();
      g.fillStyle = 'rgba(230,240,255,0.85)'; roundRect(g, -10, -90, 20, 82, 8); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(255,170,200,0.9)'; roundRect(g, -8, -48, 16, 38, 6); g.fill();
      g.fillStyle = '#b48ce0'; roundRect(g, -14, -132, 28, 46, 12); g.fill();
    } else if (name === 'comb') {
      g.rotate(-0.2);
      g.fillStyle = '#ffb3cf'; roundRect(g, -80, -40, 160, 26, 10); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#ff9cc2';
      for (let i = 0; i < 17; i++) { const x = -74 + i * 9.2; roundRect(g, x, -18, 5, i < 7 ? 34 : 26, 2.5); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.5)'; roundRect(g, -70, -36, 120, 6, 3); g.fill();
    } else if (name === 'dryer') {
      g.rotate(-0.5);
      g.fillStyle = '#c9a7ff'; roundRect(g, -16, -60, 110, 56, 28); g.fill();
      g.fillStyle = '#b48ce0'; roundRect(g, 50, -12, 30, 96, 14); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#8e6cc9'; roundRect(g, -30, -52, 22, 40, 8); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; roundRect(g, 0, -54, 70, 10, 5); g.fill();
      g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(65, 20, 6, 0, 6.28); g.fill();
      if (active) { g.strokeStyle = 'rgba(255,240,210,0.8)'; g.lineWidth = 3; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(-48 - k * 14, -32, 10 + k * 6, 2.2, 4.1); g.stroke(); } }
    } else if (name === 'spray') {
      g.rotate(0.15);
      g.fillStyle = '#9fd8ff'; roundRect(g, -26, 0, 52, 100, 16); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#ffffff'; roundRect(g, -16, 26, 32, 40, 8); g.fill();
      g.fillStyle = '#ff9cc2'; g.beginPath(); g.arc(0, 46, 9, 0, 6.28); g.fill();
      g.fillStyle = '#e9eef8'; roundRect(g, -12, -22, 24, 24, 6); g.fill();
      g.fillStyle = '#ffffff'; roundRect(g, -20, -36, 34, 16, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.4)'; roundRect(g, -20, 10, 8, 80, 4); g.fill();
    } else if (name === 'mbrush') {
      g.rotate(-0.6);
      g.fillStyle = color || '#ff9cc2'; g.beginPath(); g.ellipse(0, -10, 18, 26, 0, 0, 6.28); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#f6efe6'; g.beginPath(); g.ellipse(0, -22, 18, 18, 0, Math.PI, 0); g.fill();
      g.fillStyle = '#e8b84a'; g.fillRect(-12, -52, 24, 22);
      g.fillStyle = '#2a2230'; roundRect(g, -8, -170, 16, 120, 8); g.fill();
    } else if (name === 'lipstick') {
      g.rotate(0.35);
      g.fillStyle = color || '#e0577a';
      g.beginPath(); g.moveTo(-12, 0); g.lineTo(-12, -30); g.lineTo(12, -44); g.lineTo(12, 0); g.closePath(); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#e8b84a'; g.fillRect(-15, -2, 30, 22);
      g.fillStyle = '#2a2230'; roundRect(g, -17, 18, 34, 70, 6); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-8, -28, 4, 26);
      g.translate(0, 44); g.rotate(-0.35); g.translate(0, -44);
    } else if (name === 'blender') {
      g.rotate(-0.2);
      const bg2 = g.createRadialGradient(-10, -20, 4, 0, 0, 50);
      bg2.addColorStop(0, '#ffd0de'); bg2.addColorStop(1, '#f58fb0');
      g.fillStyle = bg2; g.beginPath(); g.moveTo(0, -70);
      g.bezierCurveTo(30, -60, 42, -10, 38, 10); g.bezierCurveTo(34, 36, -34, 36, -38, 10); g.bezierCurveTo(-42, -10, -30, -60, 0, -70); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = 'rgba(200,90,130,0.25)'; for (let i = 0; i < 14; i++) { g.beginPath(); g.arc(-24 + (i * 17) % 48, -40 + (i * 23) % 60, 2, 0, 6.28); g.fill(); }
    } else if (name === 'shower') {
      g.rotate(0.5);
      g.fillStyle = '#d7dce8'; roundRect(g, -14, -150, 28, 110, 12); g.fill();
      g.fillStyle = '#eef1f8'; g.beginPath(); g.ellipse(0, -30, 44, 28, 0, 0, 6.28); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#9fb3cf';
      for (let i = -2; i <= 2; i++) for (let k = -1; k <= 1; k++) { g.beginPath(); g.arc(i * 13, -30 + k * 10, 2.4, 0, 6.28); g.fill(); }
      if (active) { g.strokeStyle = 'rgba(140,190,240,0.7)'; g.lineWidth = 2.5; for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 13, -4); g.lineTo(i * 18, 30); g.stroke(); } }
    } else if (name === 'curler') {
      g.rotate(-0.8);
      g.fillStyle = '#f0c3d6'; roundRect(g, -12, -20, 24, 120, 12); g.fill();
      g.fillStyle = '#c7cad8'; roundRect(g, -9, -150, 18, 132, 9); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#9aa0b4'; roundRect(g, 8, -140, 8, 110, 4); g.fill();
      g.fillStyle = active ? '#ff7a5a' : '#ffb38a'; g.beginPath(); g.arc(0, 60, 5, 0, 6.28); g.fill();
    }
    g.restore();
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  // ---------- backgrounds ----------
  // Game: a cozy vanity — tiled wall, round mirror with bulbs behind the client, counter with jars.
  function vanity(w, h, rect) {
    const c = SA.Face.canvas(w, h), g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#ffe7de'); bg.addColorStop(1, '#f6cfdc');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const ts = Math.max(48, Math.min(w, h) / 9);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
    for (let x = (w / 2) % ts; x < w; x += ts) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y < h; y += ts) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // round mirror
    const cx = rect.x + 300 * rect.s, cy = rect.y + 390 * rect.s, R = Math.min(w * 0.5 - 26, 340 * rect.s); // ring + bulbs stay on screen on narrow phones
    const mg = g.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.1, cx, cy, R);
    mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, '#dfeaf6');
    g.fillStyle = '#f2c46d'; g.beginPath(); g.arc(cx, cy, R + 16, 0, 6.28); g.fill();
    g.fillStyle = mg; g.beginPath(); g.arc(cx, cy, R, 0, 6.28); g.fill();
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 6.28); g.clip();
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath(); g.moveTo(cx - R, cy - R * 0.2); g.lineTo(cx - R * 0.2, cy - R); g.lineTo(cx, cy - R); g.lineTo(cx - R, cy); g.closePath(); g.fill();
    g.restore();
    for (let i = 0; i < 16; i++) { // bulbs
      const a = i / 16 * 6.28, bx = cx + Math.cos(a) * (R + 16), by = cy + Math.sin(a) * (R + 16);
      const gl = g.createRadialGradient(bx, by, 0, bx, by, 22);
      gl.addColorStop(0, 'rgba(255,240,190,0.9)'); gl.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = gl; g.beginPath(); g.arc(bx, by, 22, 0, 6.28); g.fill();
      g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(bx, by, 7, 0, 6.28); g.fill();
    }
    // counter with jars
    const ch = Math.max(40, h * 0.09), cy2 = h - ch;
    g.fillStyle = '#fff6ee'; g.fillRect(0, cy2, w, ch);
    g.fillStyle = 'rgba(200,150,170,0.25)'; g.fillRect(0, cy2, w, 5);
    const jar = (x, jw, jh, col, lid) => {
      g.fillStyle = col; roundRect(g, x, cy2 - jh + 6, jw, jh, 10); g.fill();
      g.fillStyle = lid; roundRect(g, x + jw * 0.15, cy2 - jh - 4, jw * 0.7, 14, 5); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.45)'; roundRect(g, x + 6, cy2 - jh + 14, 6, jh * 0.5, 3); g.fill();
    };
    const u = Math.min(w, h) / 14;
    jar(w * 0.04, u * 0.9, u * 1.4, '#cfe9ff', '#8fb6e6');
    jar(w * 0.04 + u * 1.1, u * 1.1, u * 0.9, '#ffd2e4', '#f2a0bf');
    jar(w * 0.96 - u * 0.9, u * 0.9, u * 1.6, '#d9f2d4', '#9fd18f');
    jar(w * 0.96 - u * 2.1, u * 1.0, u * 1.0, '#fff1c4', '#f0c96a');
    return c;
  }

  // Menu: dreamy gradient with soft bokeh; bubbles float on top (spawned by main loop).
  function dreamy(w, h) {
    const c = SA.Face.canvas(w, h), g = c.getContext('2d');
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#c7b5f2'); bg.addColorStop(0.55, '#f5b8d4'); bg.addColorStop(1, '#ffd6b8');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const R = (n) => { n = Math.sin(n * 91.7) * 43758.5; return n - Math.floor(n); };
    for (let i = 0; i < 18; i++) {
      const x = R(i) * w, y = R(i + 50) * h, r = (0.05 + R(i + 9) * 0.12) * Math.max(w, h);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.28)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 6.28); g.fill();
    }
    return c;
  }

  return { setDensity(d) { density = d; }, spawn, burst, confetti, update, render, clear, drawTool, vanity, dreamy };
})();
