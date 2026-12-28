// Recorded ASMR audio: every tool is a loop mixed from real foley, music is played on a sampled grand piano
// (see snd/CREDITS.txt, built by tools/audio/build.py). The speed of the stroke drives loudness and brightness.
window.SA = window.SA || {};

SA.Audio = (function () {
  const DIR = 'snd/', V = 1, PAD = 0.15; // every loop file carries PAD seconds of itself on both sides, so its seam is never heard
  // s: loop length; max: loudness; steady: share of it that sounds while the tool is held still; lp: brightness slow -> fast, Hz
  const TOOLS = {
    pad:    { s: 7, max: 1.1, lp: [3200, 8000] },
    foam:   { s: 8, max: 1.0, lp: [5000, 11000] },
    scrub:  { s: 7, max: 1.0, lp: [4500, 10000] },
    water:  { s: 9, max: 1.0, lp: [3500, 7500], steady: 0.6 },
    cream:  { s: 7, max: 1.1, lp: [2500, 5000] },
    serum:  { s: 7, max: 0.9, lp: [3000, 6500] },
    stone:  { s: 7, max: 1.2, lp: [1500, 3200] },
    peel:   { s: 7, max: 1.0, lp: [4500, 9000] },
    comb:   { s: 7, max: 0.9, lp: [5500, 10000] },
    dryer:  { s: 8, max: 0.8, lp: [3500, 4500], steady: 1 },
    spray:  { s: 6, max: 0.6, lp: [8000, 11000], steady: 1 },
    mbrush: { s: 7, max: 1.0, lp: [4000, 9000] },
    roller: { s: 7, max: 1.2, lp: [1800, 3500] },
    curl:   { s: 8, max: 0.7, lp: [4500, 7000], steady: 1 },
  };
  const MUSIC = { menu: { f: 'm_menu', s: 4800 / 76, vol: 0.5 }, play: { f: 'm_play', s: 5760 / 58, vol: 0.38 } }; // bars * 4 * 60 / bpm
  const SHOTS = ['click', 'coin', 'star', 'step', 'level', 'deny', 'drop1', 'drop2', 'tap', 'pluck', 'squish1', 'squish2', 'spritz', 'sizzle', 'swish', 'pick'];

  let ctx = null, master, sfx, music, voice = null, song = null, wantSong = null, wantTool = null;
  let platformOn = true, muted = false, sfxVol = 1, musVol = 1, started = false;
  const files = {}, buffers = {}, decoding = {};

  const halted = () => SA.paused || SA.SDK.adBusy; // never wake audio while paused or during an ad

  // ---------- files ----------
  function file(name) {
    if (!files[name]) files[name] = fetch(DIR + name + '.mp3?v=' + V).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .catch(e => { delete files[name]; throw e; });
    return files[name];
  }
  // decoded sound; decodeAudioData takes the bytes away, so it gets a copy
  function sound(name) {
    if (buffers[name]) return Promise.resolve(buffers[name]);
    if (!decoding[name]) decoding[name] = file(name).then(b => new Promise((ok, no) => ctx.decodeAudioData(b.slice(0), ok, no)))
      .then(b => { delete decoding[name]; return (buffers[name] = b); }, e => { delete decoding[name]; throw e; });
    return decoding[name];
  }
  const quiet = (p) => p.catch(() => { /* the game goes on without this sound, the next use asks again */ });

  // called when the menu is up: from here on sounds may load
  function preload() {
    started = true;
    SHOTS.forEach(n => quiet(ctx ? sound(n) : file(n)));
    if (wantSong) quiet(file(MUSIC[wantSong].f));
    playSong();
  }
  // the tools of a level, decoded ahead of the first stroke; the ones it doesn't need are dropped from memory
  let need = [];
  function prepare(names) {
    need = names.filter((n, i) => TOOLS[n] && names.indexOf(n) === i);
    Object.keys(TOOLS).forEach(n => { if (!need.includes(n)) delete buffers['t_' + n]; });
    need.forEach(n => quiet(ctx ? sound('t_' + n) : file('t_' + n)));
  }

  function applyGains() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(platformOn && !muted ? 1 : 0, t, 0.03); // the platform's mute wins over the game's sliders
    sfx.gain.setTargetAtTime(sfxVol, t, 0.03);
    music.gain.setTargetAtTime(musVol, t, 0.1);
  }

  // GitHub Pages / dev build only: on a platform the device's own audio settings are respected as is.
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
    if (tagOk || halted() || SA.SDK.hosted()) return;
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
    try { if (!SA.SDK.hosted() && navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* ignore */ }
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); // only catches peaks when several sounds meet
    comp.threshold.value = -10; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.005; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    master = ctx.createGain(); master.gain.value = platformOn && !muted ? 1 : 0; master.connect(comp);
    sfx = ctx.createGain(); sfx.gain.value = sfxVol; sfx.connect(master);
    music = ctx.createGain(); music.gain.value = musVol; music.connect(master);
    // a silent buffer started inside the gesture unlocks output on iOS/Safari
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    if (ctx.state === 'suspended') ctx.resume();
    if (started) { SHOTS.forEach(n => quiet(sound(n))); need.forEach(n => quiet(sound('t_' + n))); playSong(); }
  }

  // ---------- loops ----------
  function loop(buf, len, out, from) {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = PAD; src.loopEnd = Math.min(buf.duration, PAD + len);
    const g = ctx.createGain(); g.gain.value = 0; src.connect(g); if (out) g.connect(out);
    src.start(0, PAD + from);
    return { src, g };
  }
  function fadeOut(v, tau) {
    try { const t = ctx.currentTime; v.g.gain.cancelScheduledValues(t); v.g.gain.setTargetAtTime(0, t, tau); v.src.stop(t + tau * 6); } catch (e) { /* ignore */ }
  }

  function startTool(name) {
    stopTool();
    const p = TOOLS[name]; if (!ctx || !p) return;
    wantTool = name;
    const buf = buffers['t_' + name];
    if (!buf) { quiet(sound('t_' + name).then(() => { if (wantTool === name && !voice) startTool(name); })); return; }
    const t = ctx.currentTime, v = loop(buf, p.s, null, Math.random() * p.s);
    v.p = p; v.lp = ctx.createBiquadFilter(); v.lp.type = 'lowpass'; v.lp.Q.value = 0.4; v.lp.frequency.value = p.lp[0];
    v.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    v.g.connect(v.lp); if (v.pan) { v.lp.connect(v.pan); v.pan.connect(sfx); } else v.lp.connect(sfx);
    voice = v;
    if (p.steady) v.g.gain.setTargetAtTime(p.max * p.steady, t, 0.08);
  }
  function stopTool() {
    wantTool = null;
    if (!voice) return;
    fadeOut(voice, 0.07); voice = null;
  }
  // speed01: normalized gesture speed 0..1, panX: -1..1
  function setIntensity(speed01, panX) {
    if (!voice || !ctx) return;
    const t = ctx.currentTime, p = voice.p, k = Math.min(1, speed01), moving = k > 0.015, base = p.steady || 0;
    // ASMR: slow strokes must be clearly audible, speed only adds a little texture
    voice.g.gain.setTargetAtTime(p.max * (moving ? Math.max(base, 0.5 + 0.5 * Math.pow(k, 0.6)) : base), t, moving ? 0.05 : 0.14);
    voice.lp.frequency.setTargetAtTime(p.lp[0] + (p.lp[1] - p.lp[0]) * k, t, 0.1);
    voice.src.playbackRate.setTargetAtTime(p.steady ? 1 : 0.92 + 0.16 * k, t, 0.12);
    if (panX != null && voice.pan) voice.pan.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, panX)), t, 0.1);
  }

  // ---------- music ----------
  function setSong(name) { if (wantSong === name) return; wantSong = name; playSong(); }
  function playSong() {
    if (!ctx || !started || !wantSong || (song && song.name === wantSong)) return;
    const name = wantSong, m = MUSIC[name];
    if (song) { fadeOut(song, 0.5); delete buffers[MUSIC[song.name].f]; song = null; } // one decoded track in memory at a time
    quiet(sound(m.f).then(buf => {
      if (wantSong !== name || (song && song.name === name)) { if (wantSong !== name) delete buffers[m.f]; return; }
      song = loop(buf, m.s, music, 0); song.name = name;
      song.g.gain.setTargetAtTime(m.vol, ctx.currentTime, 0.7);
    }));
  }

  // ---------- one-shots ----------
  function shot(name, vol, spread) {
    if (!ctx || ctx.state !== 'running') return; // nothing piles up while the audio sleeps
    const buf = buffers[name]; if (!buf) { quiet(sound(name)); return; }
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = 1 + (Math.random() * 2 - 1) * (spread || 0);
    const g = ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(sfx); s.start();
  }
  const either = (a, b) => (Math.random() < 0.5 ? a : b);

  return {
    unlock, preload, prepare, startTool, stopTool, setIntensity, song: setSong,
    get ready() { return !!ctx; },
    get state() { return { ctx: ctx && ctx.state, song: song && song.name, tool: voice && wantTool, buffers: Object.keys(buffers), silent: !platformOn || muted }; },
    setPlatform(on) { platformOn = on !== false; applyGains(); },
    setMuted(on) { muted = !!on; applyGains(); },
    setSfx(v) { sfxVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    setMusic(v) { musVol = Math.max(0, Math.min(1, +v || 0)); applyGains(); },
    pause() { if (ctx) ctx.suspend(); /* also cancels a resume still in flight */ if (tag) { tag.pause(); tagOk = false; } },
    resume() { if (halted()) return; if (ctx && ctx.state !== 'running') ctx.resume(); unmuteTag(); },
    click() { shot('click', 0.6, 0.06); },
    coin() { shot('coin', 0.7, 0.05); },
    star() { shot('star', 0.7); },
    stepDone() { shot('step', 0.7); },
    levelDone() { shot('level', 0.75); },
    deny() { shot('deny', 0.6, 0.04); },
    drop() { shot(either('drop1', 'drop2'), 0.6, 0.15); },
    tap() { shot('tap', 0.8, 0.12); },
    pluck() { shot('pluck', 0.7, 0.12); },
    squish() { shot(either('squish1', 'squish2'), 0.8, 0.12); },
    spritz() { shot('spritz', 0.7, 0.08); },
    sizzle() { shot('sizzle', 0.7, 0.08); },
    swish() { shot('swish', 0.8, 0.08); },
    pick() { shot('pick', 0.8); },
  };
})();
