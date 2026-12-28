// Boot, single rAF loop with deltaTime, input routing, SDK lifecycle.
window.SA = window.SA || {};

(function () {
  const cv = document.getElementById('cv'), g = cv.getContext('2d');
  let w = 0, h = 0, dpr = 1, last = 0, rafId = 0, looping = false, menuFrames = 0;
  SA.paused = false;

  const GFX = { low: { dpr: 1, fx: 0.35, paint: 1 }, mid: { dpr: 1.5, fx: 0.7, paint: 1.25 }, high: { dpr: 2, fx: 1, paint: 1.5 } };
  SA.applyGfx = function () {
    const q = GFX[SA.State.data.settings.gfx] || GFX.high;
    SA.FX.setDensity(q.fx * [1, 0.7, 0.4][ease]); SA.gfxScale = Math.max(1, q.paint - 0.25 * ease); // paint layers take the new scale from the next level on
    if (w) resize();
  };
  // A device that can't keep up gets a coarser canvas and fewer particles for this session; the player's setting stays.
  let ease = 0, sum = 0, count = 0;
  function watchSpeed(ms) {
    if (ms <= 0 || ms > 250 || SA.Game.phase !== 'play') return; // a pause or a loading hitch says nothing about speed
    sum += ms; count++;
    if (sum < 3000) return;
    if (sum / count > 29 && ease < 2) { ease++; SA.applyGfx(); }
    sum = count = 0;
  }

  function resize() {
    const q = GFX[SA.State.data.settings.gfx] || GFX.high;
    const nd = Math.max(1, Math.min(q.dpr, window.devicePixelRatio || 1) * [1, 0.8, 0.62][ease]), nw = window.innerWidth, nh = window.innerHeight;
    if (nw === w && nh === h && nd === dpr) return; // mobile browsers fire resize for no real change
    dpr = nd; w = nw; h = nh;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    SA.Game.resize(w, h);
  }

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - (last || now)) / 1000));
    if (last && SA.UI.screen === 'hud') watchSpeed(now - last);
    last = now;
    SA.UI.tickChest(dt);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (SA.UI.screen === 'hud') {
      SA.Game.update(dt);
      SA.Game.render(g);
    } else {
      SA.FX.dreamy(g, w, h);
      if (Math.random() < dt * 2.5) { // soap bubbles drifting up
        SA.FX.spawn('bubble', Math.random() * w, h + 20, (Math.random() - 0.5) * 20, -30 - Math.random() * 40, 9 + Math.random() * 6, 6 + Math.random() * 22);
      }
      SA.FX.update(dt); SA.FX.render(g);
    }
    // the loading screen is gone and the menu has been on screen for a frame: it is interactive
    if (menuFrames < 2 && ++menuFrames === 2) { SA.SDK.gameReady(); SA.Audio.preload(); }
  }

  function startLoop() { looping = true; last = 0; cancelAnimationFrame(rafId); rafId = requestAnimationFrame(frame); }

  // CSS animations stop through body.paused; running transitions have no play-state and are paused one by one
  let heldTransitions = [];
  function freezeCss(on) {
    document.body.classList.toggle('paused', on);
    if (on) {
      heldTransitions = document.getAnimations && window.CSSTransition ? document.getAnimations().filter(a => a instanceof CSSTransition) : [];
      heldTransitions.forEach(a => a.pause());
    } else {
      heldTransitions.forEach(a => { if (a.playState === 'paused') a.play(); });
      heldTransitions = [];
    }
  }

  // the platform's onPause / onResume are the only things that stop and restart the game:
  // render loop, timers, CSS animations, audio and input (see blockInput).
  function pause() {
    if (SA.paused) return;
    SA.paused = true;
    cancelAnimationFrame(rafId);
    SA.Clock.stop();
    SA.Game.cancelInput();
    SA.Audio.pause();
    SA.State.save(true);
    freezeCss(true);
  }
  function resume() {
    if (!SA.paused) return;
    SA.paused = false;
    freezeCss(false);
    SA.Audio.resume(); // stays silent if an ad is still playing
    SA.Clock.start();
    if (looping) startLoop();
  }

  function pos(e) { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  // No interaction between onPause and onResume, nor while an ad is requested or shown
  function blockInput() {
    const stop = (e) => {
      if (!SA.paused && !SA.SDK.adBusy) return;
      e.stopImmediatePropagation();
      if (e.cancelable && e.code !== 'Escape') e.preventDefault(); // no preventDefault on Esc (Playables rule)
    };
    ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchmove', 'touchend', 'click', 'keydown', 'keyup', 'input', 'change', 'wheel']
      .forEach(t => window.addEventListener(t, stop, { capture: true, passive: false }));
  }

  function bindInput() {
    cv.addEventListener('pointerdown', (e) => {
      SA.Audio.unlock();
      const [x, y] = pos(e);
      if (SA.Game.pointerDown(e, x, y)) { try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } e.preventDefault(); }
    });
    cv.addEventListener('pointermove', (e) => {
      if (e.buttons === 0) SA.Game.pointerUp(e); // released outside the window
      const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ce of (list.length ? list : [e])) { const [x, y] = pos(ce); SA.Game.pointerMove(ce, x, y); }
    });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => cv.addEventListener(t, (e) => SA.Game.pointerUp(e)));
    cv.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') SA.Game.pointerUp(e); });
    // Safari counts only touchend/click/keydown as audio-unlocking gestures
    ['touchend', 'pointerup', 'click', 'keydown'].forEach(t => document.addEventListener(t, () => SA.Audio.unlock(), { capture: true, passive: true }));
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    // block page scroll / rubber-band, but let panels with long lists (shop, settings) scroll
    document.addEventListener('touchmove', (e) => { if (e.cancelable && !(e.target.closest && e.target.closest('.sheet-panel'))) e.preventDefault(); }, { passive: false });

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      switch (e.code) {
        case 'Escape': if (SA.SDK.usesEsc) SA.UI.escape(); break; // no preventDefault on Esc (Playables rule)
        case 'KeyP': SA.UI.openPause(); break;
        case 'Space': case 'Enter': if (SA.UI.confirmPrimary()) e.preventDefault(); break; // otherwise a focused button gets its own key press
      }
    });
  }

  async function boot() {
    // lifecycle callbacks first: YouTube may pause or mute the game while it is still loading
    SA.SDK.onPause(pause); SA.SDK.onResume(resume);
    SA.Audio.setPlatform(SA.SDK.isAudioEnabled());
    SA.SDK.onAudioEnabledChange((on) => SA.Audio.setPlatform(on));
    blockInput();
    SA.SDK.firstFrameReady(); // the loading screen is on screen
    SA.UI.setLoad(0.15);
    const asked = SA.SDK.getLanguage(); // both questions to YouTube at once
    await SA.State.load();
    await SA.Clock.active();
    SA.UI.setLoad(0.5);
    const S = SA.State.data.settings;
    let lang = SA.SDK.devLang();
    if (!lang) { const l = String(await Promise.race([asked, SA.Clock.wait(1000)]) || 'en').toLowerCase(); lang = l.startsWith('ru') ? 'ru' : 'en'; }
    await SA.Clock.active();
    SA.lang = SA.I18N[lang] ? lang : 'en';

    SA.UI.init();
    SA.Audio.setSfx(S.sfx); SA.Audio.setMusic(S.music); SA.Audio.setMuted(S.mute);
    SA.applyGfx();
    // a platform build saves on onPause, which also covers leaving the game; this is for the dev build
    if (!SA.SDK.hosted()) window.addEventListener('beforeunload', () => SA.State.save(true));

    resize();
    let rq = 0; // one rebuild per burst while the window is being dragged / rotated
    window.addEventListener('resize', () => { if (!rq) rq = SA.Clock.later(() => { rq = 0; resize(); }, 60); });
    bindInput();
    SA.UI.setLoad(1);
    SA.UI.showMenu();
    startLoop();
    SA.State.sendScore(); // in case the last session ended before it was delivered
    if (!SA.State.synced) SA.State.late(() => {
      const q = SA.State.data.settings; SA.Audio.setSfx(q.sfx); SA.Audio.setMusic(q.music); SA.Audio.setMuted(q.mute); SA.UI.paintMute(); SA.applyGfx();
      if (SA.UI.screen === 'menu') SA.UI.showMenu(true);
    });
  }

  boot();
})();
