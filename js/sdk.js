// Thin wrapper over the YouTube Playables SDK (window.ytgame) with a local fallback for dev.
window.SA = window.SA || {};

SA.SDK = (function () {
  const yt = () => (typeof window.ytgame !== 'undefined' ? window.ytgame : null);
  const inPlayables = () => !!(yt() && yt().IN_PLAYABLES_ENV);
  const LS_KEY = 'skincare_asmr_dev_save';
  let loaded = false;

  function devAd(rewarded) {
    return new Promise((res) => {
      const d = document.createElement('div'); d.className = 'dev-ad';
      d.innerHTML = '<div><b>TEST AD</b><small>' + (rewarded ? 'rewarded' : 'interstitial') + ' · ytgame.ads in Playables</small><i></i></div>';
      document.body.appendChild(d);
      setTimeout(() => { d.remove(); res(true); }, 1600);
    });
  }

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { console.warn('[sdk]', e); return fallback; }
  }

  return {
    inPlayables,
    firstFrameReady() { safe(() => yt() && yt().game.firstFrameReady()); },
    gameReady() { safe(() => yt() && yt().game.gameReady()); },

    onPause(cb) { safe(() => yt() && yt().system.onPause(cb)); },
    onResume(cb) { safe(() => yt() && yt().system.onResume(cb)); },

    // outside Playables the SDK may answer undefined/false before it is ready: never mute the dev build
    isAudioEnabled() { return inPlayables() ? safe(() => yt().system.isAudioEnabled() !== false, true) : true; },
    onAudioEnabledChange(cb) { safe(() => inPlayables() && yt().system.onAudioEnabledChange((on) => cb(on !== false))); },

    async getLanguage() {
      try {
        if (yt()) return await yt().system.getLanguage();
      } catch (e) { /* ignore */ }
      return 'en';
    },

    async load() {
      try {
        if (inPlayables()) { const d = await yt().game.loadData(); loaded = true; return d; }
      } catch (e) { console.warn('[sdk] loadData failed', e); return ''; }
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
      this.adBusy = false; if (!SA.paused) SA.Audio.resume();
      return ok;
    },
    // no reward is ever tied to an interstitial; may not be shown at all
    async interstitial() {
      if (this.adBusy || !inPlayables()) return;
      this.adBusy = true; SA.Audio.pause();
      try { await yt().ads.requestInterstitialAd(); } catch (e) { console.warn('[sdk] interstitial failed', e); }
      this.adBusy = false; if (!SA.paused) SA.Audio.resume();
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
