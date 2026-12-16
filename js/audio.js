// Procedural ASMR audio (WebAudio). Tool loops react to gesture speed; no sample files needed.
window.SA = window.SA || {};

SA.Audio = (function () {
  let ctx = null, master, sfx, music, voice = null, buffers = {};
  let platformOn = true, sfxVol = 1, musVol = 1;
  let intensity = 0, popAcc = 0, nextChord = 0, chordIdx = 0;

  const PROFILES = {
    pad:   { buf: 'white', type: 'bandpass', f0: 1600, f1: 3600, q: 0.7, max: 0.5,  pops: 12, popF: [2500, 5000], popV: 0.04 },
    foam:  { buf: 'white', type: 'highpass', f0: 2200, f1: 4200, q: 0.5, max: 0.24, pops: 40, popF: [1800, 4200], popV: 0.1 },
    scrub: { buf: 'white', type: 'bandpass', f0: 2600, f1: 4800, q: 1.4, max: 0.36, pops: 60, popF: [3000, 6000], popV: 0.07 },
    water: { buf: 'brown', type: 'lowpass',  f0: 700,  f1: 1600, q: 0.6, max: 0.9,  pops: 14, popF: [600, 1400],  popV: 0.14, steady: 0.55 },
    cream: { buf: 'brown', type: 'bandpass', f0: 350,  f1: 900,  q: 2.2, max: 0.8,  pops: 10, popF: [250, 500],   popV: 0.16 },
    serum: { buf: 'pink',  type: 'bandpass', f0: 1000, f1: 2200, q: 1.2, max: 0.4,  pops: 12, popF: [900, 1800],  popV: 0.09 },
    stone: { buf: 'pink',  type: 'lowpass',  f0: 500,  f1: 1300, q: 3.0, max: 0.55, pops: 4,  popF: [300, 600],   popV: 0.08 },
    peel:  { buf: 'white', type: 'bandpass', f0: 900,  f1: 2600, q: 2.0, max: 0.32, pops: 80, popF: [1200, 3500], popV: 0.08 },
    comb:  { buf: 'white', type: 'bandpass', f0: 3000, f1: 5200, q: 3.0, max: 0.3,  pops: 110, popF: [3500, 6500], popV: 0.06 },
    dryer: { buf: 'brown', type: 'lowpass',  f0: 900,  f1: 1500, q: 0.8, max: 0.75, pops: 0, steady: 1, hum: 180 },
    spray: { buf: 'white', type: 'highpass', f0: 4500, f1: 6000, q: 0.7, max: 0.28, pops: 0, steady: 1 },
    mbrush:{ buf: 'pink',  type: 'bandpass', f0: 1800, f1: 3400, q: 0.9, max: 0.5,  pops: 8,  popF: [2000, 4000], popV: 0.04 },
    roller:{ buf: 'white', type: 'bandpass', f0: 1200, f1: 2400, q: 1.6, max: 0.36, pops: 90, popF: [700, 2200],  popV: 0.07 },
    curl:  { buf: 'white', type: 'highpass', f0: 3200, f1: 4400, q: 0.6, max: 0.2,  pops: 50, popF: [4000, 7000], popV: 0.05, steady: 1 },
  };

  // Short filtered noise burst (pat / squish)
  function burst(freq, q, vol, dur) {
    if (!ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = buffers.pink;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfx); src.start(t, Math.random()); src.stop(t + dur + 0.02);
  }

  function makeBuffers() {
    const len = ctx.sampleRate * 2;
    const mk = (fill) => { const b = ctx.createBuffer(1, len, ctx.sampleRate); fill(b.getChannelData(0)); return b; };
    buffers.white = mk(d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
    buffers.brown = mk(d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
    buffers.pink = mk(d => {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.18;
      }
    });
  }

  function applyGains() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(platformOn ? 1.2 : 0, t, 0.03); // YouTube mute wins over game sliders
    sfx.gain.setTargetAtTime(sfxVol, t, 0.03);
    music.gain.setTargetAtTime(0.16 * musVol, t, 0.3);
  }

  // iOS mutes WebAudio with the ringer switch. A looping silent <audio> tag started
  // inside a tap moves the page to the "playback" category, so the switch no longer mutes it.
  let tag = null, tagOk = false;
  function silentWav() {
    const n = 4000, b = new Uint8Array(44 + n), v = new DataView(b.buffer);
    const s = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    s(0, 'RIFF'); v.setUint32(4, 36 + n, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
    v.setUint16(32, 1, true); v.setUint16(34, 8, true); s(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44);
    let bin = ''; for (let i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
    return 'data:audio/wav;base64,' + btoa(bin);
  }
  function unmuteTag() {
    if (tagOk || SA.paused) return;
    if (!tag) {
      tag = document.createElement('audio');
      tag.setAttribute('x-webkit-airplay', 'deny'); tag.setAttribute('playsinline', '');
      tag.preload = 'auto'; tag.loop = true; tag.src = silentWav();
    }
    try { const p = tag.play(); if (p && p.then) p.then(() => { tagOk = true; }).catch(() => {}); else tagOk = true; } catch (e) { /* ignore */ }
  }

  function unlock() {
    unmuteTag();
    if (ctx) { if (ctx.state !== 'running' && !SA.paused) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iOS: play through the ringer switch like a media app
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 4; comp.connect(ctx.destination);
    master = ctx.createGain(); master.connect(comp);
    sfx = ctx.createGain(); sfx.gain.value = 1; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    makeBuffers();
    applyGains();
    nextChord = ctx.currentTime + 0.3;
    // a silent buffer started inside the gesture unlocks output on iOS/Safari
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    if (ctx.state === 'suspended') ctx.resume();
  }

  function startTool(name) {
    if (!ctx) return;
    stopTool();
    const p = PROFILES[name]; if (!p) return;
    const src = ctx.createBufferSource(); src.buffer = buffers[p.buf]; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = p.type; filt.frequency.value = p.f0; filt.Q.value = p.q;
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(filt); filt.connect(g);
    if (pan) { g.connect(pan); pan.connect(sfx); } else g.connect(sfx);
    src.start(0, Math.random());
    let hum = null;
    if (p.hum) { // motor hum of the dryer
      hum = ctx.createOscillator(); hum.type = 'sawtooth'; hum.frequency.value = p.hum;
      const hg = ctx.createGain(); hg.gain.value = 0.025; const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 600;
      hum.connect(hf); hf.connect(hg); hg.connect(g); hum.start();
    }
    voice = { src, filt, g, pan, p, name, hum };
    if (p.steady) g.gain.setTargetAtTime(p.max * p.steady, ctx.currentTime, 0.06);
  }

  function stopTool() {
    if (!voice) return;
    const v = voice; voice = null;
    try { v.g.gain.setTargetAtTime(0, ctx.currentTime, 0.06); v.src.stop(ctx.currentTime + 0.4); if (v.hum) v.hum.stop(ctx.currentTime + 0.4); } catch (e) { /* ignore */ }
  }

  // speed01: normalized gesture speed 0..1, panX: -1..1
  function setIntensity(speed01, panX) {
    intensity = speed01;
    if (!voice || !ctx) return;
    const t = ctx.currentTime, p = voice.p;
    // ASMR: slow strokes must be clearly audible, speed only adds a little texture
    const k = Math.min(1, speed01), moving = k > 0.015;
    const base = p.steady ? p.steady : 0.08;
    const lvl = moving ? Math.max(base, 0.55 + 0.45 * Math.pow(k, 0.6)) : base;
    voice.g.gain.setTargetAtTime(p.max * lvl, t, moving ? 0.04 : 0.12);
    voice.filt.frequency.setTargetAtTime(p.f0 + (p.f1 - p.f0) * k, t, 0.08);
    if (voice.pan && panX != null) voice.pan.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, panX)), t, 0.1);
  }

  function blip(freq, vol, dur, type, when) {
    if (!ctx) return;
    const t = (when || ctx.currentTime);
    const o = ctx.createOscillator(); o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 1.6, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + dur + 0.02);
  }

  function chime(notes, step, vol) {
    if (!ctx) return;
    const t = ctx.currentTime;
    notes.forEach((n, i) => {
      const f = 440 * Math.pow(2, (n - 69) / 12);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
      const g = ctx.createGain(); const s = t + i * step;
      g.gain.setValueAtTime(0.0001, s);
      g.gain.exponentialRampToValueAtTime(vol, s + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.6);
      o.connect(g); g.connect(sfx); o.start(s); o.stop(s + 0.65);
    });
  }

  function scheduleMusic() {
    const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67], [52, 55, 60, 64]];
    while (nextChord < ctx.currentTime + 0.5) {
      const ch = chords[chordIdx++ % chords.length], t = nextChord, dur = 4.2;
      ch.forEach((n, i) => {
        const o = ctx.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = 440 * Math.pow(2, (n - 69 - (i === 0 ? 12 : 0)) / 12);
        o.detune.value = (Math.random() - 0.5) * 8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 1.2);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(music); o.start(t); o.stop(t + dur + 0.05);
      });
      nextChord += 4;
    }
  }

  function update(dt) {
    if (!ctx || ctx.state !== 'running') return;
    scheduleMusic();
    if (voice && voice.p.pops && (intensity > 0.015 || voice.p.steady)) {
      popAcc += dt * voice.p.pops * (0.45 + Math.min(1, intensity) * 0.55);
      while (popAcc > 1) {
        popAcc -= Math.random() * 2;
        const [a, b] = voice.p.popF;
        blip(a + Math.random() * (b - a), voice.p.popV * (0.4 + Math.random() * 0.6), 0.03 + Math.random() * 0.05);
      }
    }
  }

  return {
    unlock, startTool, stopTool, setIntensity, update,
    get ready() { return !!ctx; },
    setPlatform(on) { platformOn = on !== false; applyGains(); },
    setSfx(v) { sfxVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    setMusic(v) { musVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    pause() { if (ctx && ctx.state === 'running') ctx.suspend(); if (tag) { tag.pause(); tagOk = false; } },
    resume() { if (ctx && ctx.state !== 'running') ctx.resume(); unmuteTag(); },
    click() { blip(700, 0.12, 0.06); },
    coin() { chime([84, 91], 0.07, 0.10); },
    star() { chime([79, 83, 86], 0.08, 0.12); },
    stepDone() { chime([72, 76, 79, 84], 0.09, 0.14); },
    levelDone() { chime([72, 76, 79, 84, 88, 91], 0.11, 0.16); },
    deny() { blip(220, 0.12, 0.12, 'square'); },
    drop() { blip(900 + Math.random() * 400, 0.12, 0.09); },
    tap() { burst(500 + Math.random() * 200, 1.5, 0.9, 0.09); blip(320 + Math.random() * 60, 0.08, 0.07); },
    pluck() { blip(2400 + Math.random() * 600, 0.1, 0.04, 'triangle'); burst(3000, 4, 0.4, 0.03); },
    squish() { burst(350, 2, 1.0, 0.18); blip(500, 0.06, 0.15); },
    spritz() { burst(6000, 0.8, 0.9, 0.22); burst(4500, 1, 0.5, 0.12); },
    sizzle() { burst(5200, 0.7, 0.7, 0.35); blip(1800, 0.03, 0.2, 'triangle'); },
    swish() { burst(1400, 0.8, 0.8, 0.25); },
    pick() { chime([79, 86], 0.05, 0.09); burst(2500, 1.2, 0.4, 0.06); },
  };
})();
