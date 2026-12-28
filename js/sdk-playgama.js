// The interface of js/sdk.js over Playgama Bridge (window.bridge, initialized by the page before the game loads).
window.SA = window.SA || {};

SA.SDK = (function () {
  const B = window.bridge, KEY = 'save', AD = { opened: 'opened', closed: 'closed', failed: 'failed', rewarded: 'rewarded' };
  const E = (n) => (B.EVENT_NAME || {})[n] || n.toLowerCase();
  let loaded = false;

  function safe(fn, fallback) {
    try { const r = fn(); if (r && r.catch) r.catch(e => console.warn('[sdk]', e)); return r; } catch (e) { console.warn('[sdk]', e); return fallback; }
  }

  // One ad from request to the end. Resolves with whether the reward was earned.
  function ad(kind, show) {
    return new Promise((res) => {
      let got = false, open = false, over = false, t = 0;
      const end = () => { if (over) return; over = true; clearTimeout(t); B.advertisement.off(kind, on); res(got); };
      function on(s) {
        if (s === AD.opened) open = true;
        else if (s === AD.rewarded) { open = true; got = true; }
        else if (s === AD.closed || s === AD.failed) end();
      }
      B.advertisement.on(kind, on);
      t = setTimeout(() => { if (!open) end(); }, 12000); // an ad that never answers must not hold the game
      try { show(); } catch (e) { console.warn('[sdk]', e); end(); }
    });
  }

  // paused while the platform says so or the page is hidden
  let paused = false, onP = () => {}, onR = () => {};
  function check() {
    const now = !!safe(() => B.platform.isPaused, false) || document.visibilityState === 'hidden';
    if (now === paused) return;
    paused = now; (now ? onP : onR)();
  }

  return {
    hosted: () => true,
    usesEsc: false,
    rewardedReady: () => !!safe(() => B.advertisement.isRewardedSupported, false),
    adEvery: 1, // the platform itself spaces interstitials
    event(name, level) { safe(() => B.platform.sendMessage(name, { world: '1', level: String(level) })); },
    loading(on) { safe(() => B.platform.sendMessage(on ? 'in_game_loading_started' : 'in_game_loading_stopped')); },
    progress(p) { safe(() => B.setGameLoadingProgress(Math.round(p * 100))); },

    firstFrameReady() {},
    gameReady() { safe(() => B.platform.sendMessage('game_ready')); },

    onPause(cb) { onP = cb; },
    onResume(cb) {
      onR = cb;
      safe(() => B.platform.on(E('PAUSE_STATE_CHANGED'), check));
      document.addEventListener('visibilitychange', check);
      check();
    },
    isAudioEnabled() { return safe(() => B.platform.isAudioEnabled !== false, true); },
    onAudioEnabledChange(cb) { safe(() => B.platform.on(E('AUDIO_STATE_CHANGED'), on => cb(on !== false))); },

    devLang: () => null,
    async getLanguage() { return safe(() => B.platform.language, 'en') || 'en'; },

    // the save string, '' for a new player, null when the storage could not be read
    async load(tries) {
      for (let i = 0; i < (tries || 1); i++) {
        if (i) await SA.Clock.wait(300 * i * i);
        try {
          const [d] = await B.storage.get([KEY], false);
          loaded = true;
          return d ? (typeof d === 'string' ? d : JSON.stringify(d)) : '';
        } catch (e) { console.warn('[sdk] storage.get failed', e); }
      }
      return null;
    },
    async save(str) {
      if (!loaded) return false;
      try { await B.storage.set([KEY], [str]); return true; } catch (e) { console.warn('[sdk] storage.set failed', e); return false; }
    },

    adBusy: false,
    async run(kind, show) {
      if (this.adBusy) return false;
      this.adBusy = true; SA.Audio.pause();
      const ok = await ad(kind, show);
      await SA.Clock.active();
      this.adBusy = false; SA.Audio.resume();
      return ok;
    },
    async rewarded(id) { return this.rewardedReady() && this.run(E('REWARDED_STATE_CHANGED'), () => B.advertisement.showRewarded(id)); },
    async interstitial() { if (safe(() => B.advertisement.isInterstitialSupported, false)) await this.run(E('INTERSTITIAL_STATE_CHANGED'), () => B.advertisement.showInterstitial('level_completed')); },

    async sendScore() { return false; },
  };
})();
