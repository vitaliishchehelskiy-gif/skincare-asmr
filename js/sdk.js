// Thin wrapper over the YouTube Playables SDK (window.ytgame) with a local fallback for dev.
// js/sdk-playgama.js is the same interface over Playgama Bridge; a build loads one of the two.
window.SA = window.SA || {};

SA.SDK = (function () {
  const yt = () => (typeof window.ytgame !== 'undefined' ? window.ytgame : null);
  const inPlayables = () => !!(yt() && yt().IN_PLAYABLES_ENV);
  const LS_KEY = 'skincare_asmr_dev_save';
  const LS_LANG = 'skincare_asmr_dev_lang';
  let loaded = false;

  function devAd(rewarded) {
    return new Promise((res) => {
      const d = document.createElement('div'); d.className = 'dev-ad';
      d.innerHTML = '<div><b>TEST AD</b><small>' + (rewarded ? 'rewarded' : 'interstitial') + ' · ytgame.ads in Playables</small><i></i></div>';
      document.body.appendChild(d);
      SA.Clock.later(() => { d.remove(); res(true); }, 1600);
    });
  }

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { console.warn('[sdk]', e); return fallback; }
  }

  return {
    hosted: inPlayables,   // runs on a platform: no dev tools, no own language choice
    usesEsc: true,
    rewardedReady: () => true,
    adEvery: 3,            // interstitials: every n-th finished level
    event() { /* progress messages are a Playgama thing */ },
    loading() {},
    progress() {},
    firstFrameReady() { safe(() => yt() && yt().game.firstFrameReady()); },
    gameReady() { safe(() => yt() && yt().game.gameReady()); },

    onPause(cb) { safe(() => yt() && yt().system.onPause(cb)); },
    onResume(cb) { safe(() => yt() && yt().system.onResume(cb)); },

    // outside Playables the SDK may answer undefined/false before it is ready: never mute the dev build
    isAudioEnabled() { return inPlayables() ? safe(() => yt().system.isAudioEnabled() !== false, true) : true; },
    onAudioEnabledChange(cb) { safe(() => inPlayables() && yt().system.onAudioEnabledChange((on) => cb(on !== false))); },

    // In Playables the language is only ever YouTube's; the manual choice is a dev-build convenience
    devLang(set) {
      if (inPlayables()) return null;
      try { if (set) localStorage.setItem(LS_LANG, set); return localStorage.getItem(LS_LANG); } catch (e) { return null; }
    },
    async getLanguage() {
      try {
        if (yt()) return await yt().system.getLanguage();
      } catch (e) { /* ignore */ }
      return 'en';
    },

    // Returns the save string ('' for a new player) or null when the cloud save could not be read
    async load(tries) {
      if (inPlayables()) {
        for (let i = 0; i < (tries || 1); i++) {
          if (i) await SA.Clock.wait(300 * i * i);
          try { const d = await yt().game.loadData(); loaded = true; return d || ''; }
          catch (e) { console.warn('[sdk] loadData failed', e); }
        }
        return null;
      }
      loaded = true;
      // Dev fallback only (outside Playables)
      try { return localStorage.getItem(LS_KEY) || ''; } catch (e) { return ''; }
    },

    // Ads go only through ytgame.ads. Rewarded ads are opt-in (called from a button the player pressed).
    // Audio is paused for the ad; outside Playables a short placeholder stands in so the flow can be tested.
    adBusy: false,
    async rewarded(rewardId) {
      if (this.adBusy) return false;
      this.adBusy = true; SA.Audio.pause();
      let ok = false;
      try {
        if (inPlayables()) ok = (await yt().ads.requestRewardedAd(rewardId)) === true;
        else ok = await devAd(true);
      } catch (e) { console.warn('[sdk] rewarded ad failed', e); ok = false; }
      await SA.Clock.active(); // the ad may end before YouTube resumes the game
      this.adBusy = false; SA.Audio.resume();
      return ok;
    },
    // no reward is ever tied to an interstitial; may not be shown at all
    async interstitial() {
      if (this.adBusy || !inPlayables()) return;
      this.adBusy = true; SA.Audio.pause();
      try { await yt().ads.requestInterstitialAd(); } catch (e) { console.warn('[sdk] interstitial failed', e); }
      await SA.Clock.active();
      this.adBusy = false; SA.Audio.resume();
    },

    // the player's best score for YouTube: a whole number that only grows; false = not delivered
    async sendScore(value) {
      if (!inPlayables() || !Number.isSafeInteger(value)) return false;
      try { await yt().engagement.sendScore({ value }); return true; } catch (e) { console.warn('[sdk] sendScore failed', e); return false; }
    },

    async save(str) {
      if (!loaded) return false; // saveData before a successful loadData would wipe the cloud save
      try {
        if (inPlayables()) { await yt().game.saveData(str); return true; }
      } catch (e) { console.warn('[sdk] saveData failed', e); return false; }
      try { localStorage.setItem(LS_KEY, str); } catch (e) { /* ignore */ }
      return true;
    },
  };
})();
