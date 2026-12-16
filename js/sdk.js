// Thin wrapper over the YouTube Playables SDK (window.ytgame) with a local fallback for dev.
window.SA = window.SA || {};

SA.SDK = (function () {
  const yt = () => (typeof window.ytgame !== 'undefined' ? window.ytgame : null);
  const inPlayables = () => !!(yt() && yt().IN_PLAYABLES_ENV);
  const LS_KEY = 'skincare_asmr_dev_save';
  let loaded = false;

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
