// Procedural ASMR audio (WebAudio), no sample files.
// Each tool = a stereo noise "bed" (friction) whose loudness is roughened by a slow noise LFO,
// plus granular events rendered once into tiny buffers: bubble pops, crackles, comb ticks, drips, squishes.
// Everything passes a warm EQ and a small room reverb, so it sounds close-miked rather than synthetic.
window.SA = window.SA || {};

SA.Audio = (function () {
  let ctx = null, master, sfx, music, verbIn, voice = null, buffers = {}, grains = {};
  let platformOn = true, sfxVol = 1, musVol = 1;
  let intensity = 0, nextChord = 0, chordIdx = 0;

  // bed: noise colour, filter sweep (slow -> fast stroke), loudness; tex: roughness LFO (rate Hz, depth 0..1)
  // gr: grain layers [kind, events/s at full speed, pitch range (playbackRate), volume]
  const PROFILES = {
    pad:   { buf: 'pink',  type: 'bandpass', f0: 900,  f1: 2100, q: 0.6, max: 0.75, tex: [38, 0.55], gr: [['fiber', 26, [0.8, 1.3], 0.10]] },
    foam:  { buf: 'white', type: 'bandpass', f0: 2600, f1: 3600, q: 0.5, max: 0.14, tex: [20, 0.7],  gr: [['bubble', 70, [0.6, 1.2], 0.22], ['crackle', 45, [0.8, 1.4], 0.07], ['squish', 2.5, [0.9, 1.2], 0.11]] },
    scrub: { buf: 'pink',  type: 'bandpass', f0: 1800, f1: 3400, q: 0.9, max: 0.7, tex: [55, 0.75], gr: [['crackle', 70, [0.6, 1.1], 0.10], ['fiber', 30, [1.0, 1.6], 0.08]] },
    water: { buf: 'brown', type: 'lowpass',  f0: 1500, f1: 2600, q: 0.5, max: 0.80, steady: 0.6, tex: [9, 0.35], gr: [['bubble', 70, [0.35, 1.0], 0.12], ['drip', 6, [0.8, 1.5], 0.16]] },
    cream: { buf: 'brown', type: 'bandpass', f0: 380,  f1: 750,  q: 1.4, max: 0.45, tex: [12, 0.6],  gr: [['squish', 9, [0.8, 1.3], 0.2], ['bubble', 8, [0.3, 0.6], 0.06]] },
    serum: { buf: 'pink',  type: 'bandpass', f0: 1100, f1: 1900, q: 1.0, max: 0.35, tex: [14, 0.5],  gr: [['squish', 4, [1.3, 1.8], 0.14], ['drip', 2, [1.0, 1.4], 0.12]] },
    stone: { buf: 'pink',  type: 'lowpass',  f0: 650,  f1: 1150, q: 0.8, max: 0.5, tex: [6, 0.3],   gr: [['tick', 3, [0.5, 0.8], 0.05]] },
    peel:  { buf: 'pink',  type: 'bandpass', f0: 1300, f1: 2600, q: 1.6, max: 0.5, tex: [70, 0.8],  gr: [['crackle', 130, [0.45, 0.9], 0.16]] },
    comb:  { buf: 'pink',  type: 'bandpass', f0: 3000, f1: 4600, q: 1.2, max: 0.55, tex: [25, 0.6],  gr: [['tick', 55, [0.8, 1.3], 0.28]] },
    dryer: { buf: 'brown', type: 'lowpass',  f0: 1300, f1: 1700, q: 0.6, max: 0.65, steady: 1, tex: [3, 0.12], hum: 118, hiss: 0.07 },
    spray: { buf: 'white', type: 'bandpass', f0: 5200, f1: 6200, q: 0.5, max: 0.30, steady: 1, tex: [8, 0.2] },
    mbrush:{ buf: 'pink',  type: 'bandpass', f0: 2400, f1: 3600, q: 0.6, max: 0.6, tex: [60, 0.7],  gr: [['fiber', 40, [1.1, 1.8], 0.06]] },
    roller:{ buf: 'brown', type: 'bandpass', f0: 320,  f1: 600,  q: 1.0, max: 0.60, tex: [10, 0.4],  gr: [['tick', 18, [0.4, 0.6], 0.09]] },
    curl:  { buf: 'pink',  type: 'bandpass', f0: 3200, f1: 3800, q: 0.7, max: 0.22, steady: 1, tex: [15, 0.5], gr: [['crackle', 45, [0.5, 0.9], 0.07]] },
  };

  // ---------- buffers ----------
  function makeBuffers() {
    const sr = ctx.sampleRate, len = sr * 3;
    const st = (fill) => { const b = ctx.createBuffer(2, len, sr); fill(b.getChannelData(0)); fill(b.getChannelData(1)); return b; }; // decorrelated L/R = width
    buffers.white = st(d => { for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * 0.6; });
    buffers.brown = st(d => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } });
    buffers.pink = st(d => {
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
      }
    });
    // very slow noise for the roughness LFO (played at playbackRate = tex rate / 10)
    buffers.lfo = (() => { const b = ctx.createBuffer(1, sr * 4, sr), d = b.getChannelData(0); let v = 0, tg = 0; for (let i = 0; i < d.length; i++) { if (i % 2400 === 0) tg = Math.random() * 2 - 1; v += (tg - v) * 0.002; d[i] = v; } return b; })();
  }

  function mono(sec, fill) { const n = Math.max(8, Math.round(ctx.sampleRate * sec)), b = ctx.createBuffer(1, n, ctx.sampleRate); fill(b.getChannelData(0), ctx.sampleRate); return b; }
  function makeGrains() {
    const set = (k, n, mk) => { grains[k] = []; for (let i = 0; i < n; i++) grains[k].push(mk(i)); };
    // soap bubble pop: damped sine whose pitch rises as it shrinks (Minnaert bubble)
    set('bubble', 10, i => { const f0 = 1500 * Math.pow(1.16, i), tau = 0.0016 + 5 / f0; return mono(tau * 6, (d, sr) => { let ph = 0; for (let n = 0; n < d.length; n++) { const t = n / sr; ph += 2 * Math.PI * f0 * (1 + 2.2 * t / (tau * 6)) / sr; d[n] = Math.sin(ph) * Math.exp(-t / tau) * Math.min(1, n / 12); } }); });
    // crackle: 1-4 ms of high-passed noise (popping micro-foam, peel-off, granules)
    set('crackle', 8, i => { const dur = 0.001 + i * 0.0004; return mono(dur * 3, (d, sr) => { let p = 0; for (let n = 0; n < d.length; n++) { const w = Math.random() * 2 - 1, t = n / sr; d[n] = (w - p) * Math.exp(-t / dur); p = w; } }); });
    // fiber: soft scratch of cotton / bristles (band-limited noise, 8-20 ms)
    set('fiber', 6, i => { const dur = 0.008 + i * 0.002; return mono(dur * 2.5, (d, sr) => { let a = 0, b = 0; for (let n = 0; n < d.length; n++) { const t = n / sr, w = Math.random() * 2 - 1; a += (w - a) * 0.35; b += (a - b) * 0.5; d[n] = (a - b) * 2.2 * Math.sin(Math.PI * Math.min(1, t / (dur * 2.5))); } }); });
    // comb tine / roller tick: sharp click with a short ring
    set('tick', 6, i => { const f = 2600 + i * 450; return mono(0.018, (d, sr) => { for (let n = 0; n < d.length; n++) { const t = n / sr; d[n] = (Math.sin(2 * Math.PI * f * t) * 0.6 + (Math.random() * 2 - 1) * 0.5) * Math.exp(-t / 0.0028); } }); });
    // drip: water drop "plip", fast upward chirp
    set('drip', 5, i => { const f0 = 700 + i * 160; return mono(0.05, (d, sr) => { let ph = 0; for (let n = 0; n < d.length; n++) { const t = n / sr, f = f0 * (1 + 1.6 * Math.min(1, t / 0.012)); ph += 2 * Math.PI * f / sr; d[n] = Math.sin(ph) * Math.exp(-t / 0.011) * Math.min(1, n / 20); } }); });
    // squish: wet low-passed noise with a resonant body (cream, lather squeeze)
    set('squish', 5, i => { const dur = 0.05 + i * 0.015, fr = 260 + i * 70; return mono(dur, (d, sr) => { let y1 = 0, y2 = 0; const w0 = 2 * Math.PI * fr / sr, r = 0.985, c1 = 2 * r * Math.cos(w0), c2 = -r * r; for (let n = 0; n < d.length; n++) { const t = n / dur / sr, env = Math.sin(Math.PI * t) * Math.pow(1 - t, 0.6), x = (Math.random() * 2 - 1) * env; const y = x * 0.08 + c1 * y1 + c2 * y2; y2 = y1; y1 = y; d[n] = y * 1.0 + x * 0.12; } }); });
  }

  // small warm room: decaying stereo noise, darker towards the tail
  function makeVerb() {
    const sr = ctx.sampleRate, len = Math.round(sr * 1.4), b = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let n = 0; n < len; n++) { const t = n / len, k = 0.6 - t * 0.5; lp += ((Math.random() * 2 - 1) - lp) * k; d[n] = lp * Math.pow(1 - t, 3) * (n < sr * 0.012 ? n / (sr * 0.012) : 1); } }
    const cv = ctx.createConvolver(); cv.buffer = b; return cv;
  }

  const halted = () => SA.paused || SA.SDK.adBusy; // never wake audio while paused or during an ad

  function applyGains() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(platformOn ? 1.1 : 0, t, 0.03); // YouTube mute wins over game sliders
    sfx.gain.setTargetAtTime(sfxVol, t, 0.03);
    music.gain.setTargetAtTime(0.14 * musVol, t, 0.3);
  }

  // GitHub Pages / dev build only: inside Playables the device's own audio settings are respected as is.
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
    if (tagOk || halted() || SA.SDK.inPlayables()) return;
    if (!tag) {
      tag = document.createElement('audio');
      tag.setAttribute('x-webkit-airplay', 'deny'); tag.setAttribute('playsinline', '');
      tag.preload = 'auto'; tag.loop = true; tag.src = silentWav();
    }
    try { const p = tag.play(); if (p && p.then) p.then(() => { tagOk = true; }).catch(() => {}); else tagOk = true; } catch (e) { /* ignore */ }
  }

  function unlock() {
    if (halted()) return;
    unmuteTag();
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // iOS dev build: play through the ringer switch like a media app
    try { if (!SA.SDK.inPlayables() && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 14; comp.ratio.value = 3.5; comp.attack.value = 0.008; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    // warm tone: a touch of body, softened top end (no harsh hiss)
    const lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 180; lo.gain.value = 2.5;
    const hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 7500; hi.gain.value = -5;
    master = ctx.createGain(); master.gain.value = platformOn ? 1.1 : 0; master.connect(lo); lo.connect(hi); hi.connect(comp);
    const verb = makeVerb(), wet = ctx.createGain(); wet.gain.value = 0.5; verb.connect(wet); wet.connect(master);
    verbIn = ctx.createGain(); verbIn.gain.value = 1; verbIn.connect(verb);
    sfx = ctx.createGain(); sfx.gain.value = sfxVol; sfx.connect(master);
    const sfxSend = ctx.createGain(); sfxSend.gain.value = 0.12; sfx.connect(sfxSend); sfxSend.connect(verbIn); // close-miked: little room
    music = ctx.createGain(); music.gain.value = 0; music.connect(master);
    const musSend = ctx.createGain(); musSend.gain.value = 0.7; music.connect(musSend); musSend.connect(verbIn);
    makeBuffers(); makeGrains();
    applyGains();
    nextChord = ctx.currentTime + 0.3;
    // a silent buffer started inside the gesture unlocks output on iOS/Safari
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    if (ctx.state === 'suspended') ctx.resume();
  }

  // ---------- tool loops ----------
  function startTool(name) {
    if (!ctx) return;
    stopTool();
    const p = PROFILES[name]; if (!p) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = buffers[p.buf]; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = p.type; filt.frequency.value = p.f0; filt.Q.value = p.q;
    const rough = ctx.createGain(); rough.gain.value = 1 - p.tex[1] * 0.5; // roughness: LFO adds +-depth/2
    const g = ctx.createGain(); g.gain.value = 0;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(filt); filt.connect(rough); rough.connect(g);
    const out = pan || sfx; if (pan) pan.connect(sfx); g.connect(out);
    const lfo = ctx.createBufferSource(); lfo.buffer = buffers.lfo; lfo.loop = true; lfo.playbackRate.value = p.tex[0] / 10;
    const lg = ctx.createGain(); lg.gain.value = p.tex[1] * 0.8; lfo.connect(lg); lg.connect(rough.gain);
    src.start(t, Math.random() * 2); lfo.start(t, Math.random() * 3);
    const extra = [];
    if (p.hum) { // dryer motor: fundamental + a few soft harmonics, slightly wobbling
      [1, 2, 3.02].forEach((h, i) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = p.hum * h;
        const og = ctx.createGain(); og.gain.value = [0.05, 0.025, 0.012][i]; o.connect(og); og.connect(g); o.start(t); extra.push(o);
      });
      const hs = ctx.createBufferSource(); hs.buffer = buffers.white; hs.loop = true;
      const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 3800; hf.Q.value = 0.6;
      const hg = ctx.createGain(); hg.gain.value = p.hiss; hs.connect(hf); hf.connect(hg); hg.connect(g); hs.start(t, Math.random()); extra.push(hs);
    }
    voice = { src, lfo, filt, g, pan, p, name, extra, acc: p.gr ? p.gr.map(() => 0) : [], panX: 0 };
    if (p.steady) g.gain.setTargetAtTime(p.max * p.steady, t, 0.08);
  }

  function stopTool() {
    if (!voice) return;
    const v = voice; voice = null;
    try {
      const t = ctx.currentTime;
      v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, 0.07);
      v.src.stop(t + 0.5); v.lfo.stop(t + 0.5); v.extra.forEach(o => o.stop(t + 0.5));
    } catch (e) { /* ignore */ }
  }

  // speed01: normalized gesture speed 0..1, panX: -1..1
  function setIntensity(speed01, panX) {
    intensity = speed01;
    if (!voice || !ctx) return;
    const t = ctx.currentTime, p = voice.p;
    // ASMR: slow strokes must be clearly audible, speed only adds a little texture
    const k = Math.min(1, speed01), moving = k > 0.015;
    const base = p.steady ? p.steady : 0.0;
    const lvl = moving ? Math.max(base, 0.5 + 0.5 * Math.pow(k, 0.6)) : base;
    voice.g.gain.setTargetAtTime(p.max * lvl, t, moving ? 0.05 : 0.14);
    voice.filt.frequency.setTargetAtTime(p.f0 + (p.f1 - p.f0) * k, t, 0.1);
    if (panX != null) { voice.panX = Math.max(-0.8, Math.min(0.8, panX)); if (voice.pan) voice.pan.pan.setTargetAtTime(voice.panX, t, 0.1); }
  }

  // one grain from a pre-rendered set
  function grain(kind, rate, vol, panX, when) {
    if (!ctx) return;
    const set = grains[kind]; if (!set) return;
    const t = when || ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = set[(Math.random() * set.length) | 0]; s.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(g);
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (panX || 0) + (Math.random() - 0.5) * 0.5)); g.connect(p); p.connect(sfx); }
    else g.connect(sfx);
    s.start(t);
  }

  // short filtered noise burst
  function burst(freq, q, vol, dur, type) {
    if (!ctx) return;
    const t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = buffers.pink;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(sfx); src.start(t, Math.random() * 2); src.stop(t + dur + 0.02);
  }

  // soft bell: sine + quiet inharmonic partial, long gentle decay
  function bell(freq, vol, when, dec) {
    const t = when, d = dec || 0.9;
    [[1, 1], [2.76, 0.18], [5.4, 0.05]].forEach(([m, a]) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq * m;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * a, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d / m * 1.5);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + d * 1.6);
    });
  }
  function chime(notes, step, vol) {
    if (!ctx) return;
    const t = ctx.currentTime;
    notes.forEach((n, i) => bell(440 * Math.pow(2, (n - 69) / 12), vol, t + i * step, 1.1));
  }
  // wooden "tock" for UI
  function tock(freq, vol) {
    if (!ctx) return;
    const t = ctx.currentTime, o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.5, t); o.frequency.exponentialRampToValueAtTime(freq, t + 0.03);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.1);
    grain('crackle', 0.5, vol * 0.4, 0);
  }

  function scheduleMusic() {
    // slow, warm pad: filtered triangles fading in and out
    const chords = [[57, 60, 64, 71], [53, 57, 60, 67], [55, 59, 62, 69], [52, 55, 59, 67]];
    while (nextChord < ctx.currentTime + 0.5) {
      const ch = chords[chordIdx++ % chords.length], t = nextChord, dur = 6.5;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.Q.value = 0.3; lp.connect(music);
      ch.forEach((n, i) => {
        const o = ctx.createOscillator(); o.type = i === 0 ? 'sine' : 'triangle';
        o.frequency.value = 440 * Math.pow(2, (n - 69 - (i === 0 ? 12 : 0)) / 12);
        o.detune.value = (Math.random() - 0.5) * 10;
        const g = ctx.createGain(), v = i === 0 ? 0.22 : 0.12;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(v, t + 2.2);
        g.gain.linearRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.05);
      });
      if (chordIdx % 2 === 0) bellMusic(440 * Math.pow(2, (ch[3] + 12 - 69) / 12), t + 1.5);
      nextChord += 5;
    }
  }
  function bellMusic(f, t) { const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 3); o.connect(g); g.connect(music); o.start(t); o.stop(t + 3.1); }

  function update(dt) {
    if (!ctx || ctx.state !== 'running') return;
    scheduleMusic();
    if (!voice || !voice.p.gr) return;
    const p = voice.p, k = Math.min(1, intensity), active = k > 0.015 || p.steady;
    if (!active) return;
    const now = ctx.currentTime;
    p.gr.forEach(([kind, rate, pr, vol], i) => {
      voice.acc[i] += dt * rate * (p.steady ? 0.6 + 0.4 * k : 0.25 + 0.75 * k);
      let guard = 0;
      while (voice.acc[i] >= 1 && guard++ < 12) {
        voice.acc[i] -= 0.4 + Math.random() * 1.2; // irregular spacing sounds natural
        grain(kind, pr[0] + Math.random() * (pr[1] - pr[0]), vol * (0.35 + Math.random() * 0.65) * (0.7 + 0.3 * k), voice.panX, now + Math.random() * dt);
      }
    });
  }

  return {
    unlock, startTool, stopTool, setIntensity, update,
    get ready() { return !!ctx; },
    setPlatform(on) { platformOn = on !== false; applyGains(); },
    setSfx(v) { sfxVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    setMusic(v) { musVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    pause() { if (ctx) ctx.suspend(); /* also cancels a resume still in flight */ if (tag) { tag.pause(); tagOk = false; } },
    resume() { if (halted()) return; if (ctx && ctx.state !== 'running') ctx.resume(); unmuteTag(); },
    click() { tock(900, 0.22); },
    coin() { chime([88, 95], 0.06, 0.09); },
    star() { chime([79, 83, 86], 0.09, 0.1); },
    stepDone() { chime([72, 76, 79, 84], 0.11, 0.11); },
    levelDone() { chime([72, 76, 79, 84, 88, 91], 0.13, 0.12); },
    deny() { tock(240, 0.3); },
    drop() { grain('drip', 0.9 + Math.random() * 0.5, 0.3, 0); },
    tap() { burst(450 + Math.random() * 150, 1.2, 0.7, 0.08, 'lowpass'); tock(300 + Math.random() * 60, 0.12); },
    pluck() { grain('tick', 1.2 + Math.random() * 0.4, 0.22, 0); grain('crackle', 0.8, 0.18, 0); },
    squish() { grain('squish', 0.9 + Math.random() * 0.3, 0.5, 0); grain('squish', 1.3, 0.25, 0); },
    spritz() { burst(5500, 0.6, 0.6, 0.25); },
    sizzle() { burst(5200, 0.7, 0.4, 0.35); for (let i = 0; i < 8; i++) grain('crackle', 1 + Math.random(), 0.1, 0, ctx && ctx.currentTime + Math.random() * 0.3); },
    swish() { burst(1300, 0.7, 0.55, 0.3); },
    pick() { chime([79, 86], 0.05, 0.08); grain('tick', 0.6, 0.12, 0); },
  };
})();
