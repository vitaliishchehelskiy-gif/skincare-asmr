// Boot, single rAF loop with deltaTime, input routing, SDK lifecycle.
window.SA = window.SA || {};

(function () {
  const cv = document.getElementById('cv'), g = cv.getContext('2d');
  let w = 0, h = 0, dpr = 1, last = 0, rafId = 0, menuBg = null, firstFrameSent = false;
  SA.paused = false;

  const GFX = { low: { dpr: 1, fx: 0.35 }, mid: { dpr: 1.5, fx: 0.7 }, high: { dpr: 2, fx: 1 } };
  SA.applyGfx = function () {
    const q = GFX[SA.State.data.settings.gfx] || GFX.high;
    SA.FX.setDensity(q.fx);
    if (w) resize();
  };

  function resize() {
    const q = GFX[SA.State.data.settings.gfx] || GFX.high;
    const nd = Math.min(q.dpr, window.devicePixelRatio || 1), nw = window.innerWidth, nh = window.innerHeight;
    if (nw === w && nh === h && nd === dpr) return; // mobile browsers fire resize for no real change
    dpr = nd; w = nw; h = nh;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    menuBg = SA.FX.dreamy(Math.ceil(w), Math.ceil(h));
    SA.Game.resize(w, h);
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
    last = now;
    if (SA.paused) return;
    SA.Audio.update(dt);
    SA.UI.tickChest(dt);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (SA.UI.screen === 'hud') {
      SA.Game.update(dt);
      SA.Game.render(g);
    } else {
      g.drawImage(menuBg, 0, 0, w, h);
      if (Math.random() < dt * 2.5) { // soap bubbles drifting up
        SA.FX.spawn('bubble', Math.random() * w, h + 20, (Math.random() - 0.5) * 20, -30 - Math.random() * 40, 9 + Math.random() * 6, 6 + Math.random() * 22);
      }
      SA.FX.update(dt); SA.FX.render(g);
    }
    if (!firstFrameSent && SA.UI.screen === 'menu') {
      firstFrameSent = true;
      requestAnimationFrame(() => SA.SDK.gameReady()); // menu is up and interactive
    }
  }

  function pause() {
    if (SA.paused) return;
    SA.paused = true;
    SA.Game.cancelInput();
    SA.Audio.pause();
    SA.State.save(true);
    if (SA.UI.screen === 'hud') SA.UI.openPause();
  }
  function resume() {
    if (!SA.paused) return;
    SA.paused = false; last = 0;
    if (!SA.SDK.adBusy) SA.Audio.resume(); // an ad still playing keeps the game silent
  }

  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  function bindInput() {
    cv.addEventListener('pointerdown', (e) => {
      if (SA.paused) return; // no interaction between onPause and onResume
      SA.Audio.unlock();
      const [x, y] = pos(e);
      if (SA.Game.pointerDown(e, x, y)) { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } e.preventDefault(); }
    });
    cv.addEventListener('pointermove', (e) => {
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (list.length ? list : [e])) { const [x, y] = pos(ce); SA.Game.pointerMove(ce, x, y); }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, (e) => SA.Game.pointerUp(e)));
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') SA.Game.pointerUp(e); });
    // Safari counts only touchend/click/keydown as audio-unlocking gestures
    ['touchend', 'pointerup', 'click', 'keydown'].forEach(t => document.addEventListener(t, () => SA.Audio.unlock(), { capture: true, passive: true }));
    window.addEventListener('blur', () => SA.Game.cancelInput());
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    // block page scroll / rubber-band, but let panels with long lists (shop, settings) scroll
    document.addEventListener('touchmove', (e) => { if (e.cancelable && !(e.target.closest && e.target.closest('.sheet-panel'))) e.preventDefault(); }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      switch (e.code) {
        case 'Escape': SA.UI.escape(); break; // no preventDefault on Esc (Playables rule)
        case 'KeyP': SA.UI.openPause(); break;
        case 'Space': case 'Enter': if (SA.UI.confirmPrimary()) e.preventDefault(); break; // otherwise a focused button gets its own key press
      }
    });
  }

  async function boot() {
    SA.SDK.firstFrameReady(); // the loading screen is on screen
    SA.UI.setLoad(0.15);
    await SA.State.load();
    SA.UI.setLoad(0.5);
    const S = SA.State.data.settings;
    let lang = S.lang;
    if (!lang) { const l = (await SA.SDK.getLanguage() || 'en').toLowerCase(); lang = l.startsWith('ru') ? 'ru' : 'en'; }
    SA.lang = SA.I18N[lang] ? lang : 'en';

    SA.UI.init();
    SA.Audio.setSfx(S.sfx); SA.Audio.setMusic(S.music);
    SA.applyGfx();
    SA.Audio.setPlatform(SA.SDK.isAudioEnabled());
    SA.SDK.onAudioEnabledChange((on) => SA.Audio.setPlatform(on));
    SA.SDK.onPause(pause); SA.SDK.onResume(resume);
    window.addEventListener('beforeunload', () => SA.State.save(true));

    resize();
    let rq = 0; // one rebuild per burst while the window is being dragged / rotated
    window.addEventListener('resize', () => { if (!rq) rq = setTimeout(() => { rq = 0; resize(); }, 60); });
    bindInput();
    SA.UI.setLoad(1);
    SA.UI.showMenu();
    rafId = requestAnimationFrame(frame);
  }

  boot();
})();
