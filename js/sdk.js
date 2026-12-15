// Thin wrapper over the YouTube Playables SDK (window.ytgame) with a local fallback for dev.
window.SA = window.SA || {};

SA.SDK = (function () {
  const yt = () => (typeof window.ytgame !== 'undefined' ? window.ytgame : null);
  const inPlayables = () => !!(yt() && yt().IN_PLAYABLES_ENV);
  const LS_KEY = 'skincare_asmr_dev_save';

  function safe(fn, fallback) {
    try { return fn(); } catch (e) { console.warn('[sdk]', e); return fallback; }
  }

  return {
    inPlayables,
    firstFrameReady() { safe(() => yt() && yt().game.firstFrameReady()); },
    gameReady() { safe(() => yt() && yt().game.gameReady()); },

    onPause(cb) { safe(() => yt() && yt().system.onPause(cb)); },
    onResume(cb) { safe(() => yt() && yt().system.onResume(cb)); },

    isAudioEnabled() { return safe(() => (yt() ? yt().system.isAudioEnabled() : true), true); },
    onAudioEnabledChange(cb) { safe(() => yt() && yt().system.onAudioEnabledChange(cb)); },

    async getLanguage() {
      try {
        if (yt()) return await yt().system.getLanguage();
      } catch (e) { /* ignore */ }
      return navigator.language || 'en';
    },

    async load() {
      try {
        if (inPlayables()) return await yt().game.loadData();
      } catch (e) { console.warn('[sdk] loadData failed', e); return ''; }
      // Dev fallback only (outside Playables)
      try { return localStorage.getItem(LS_KEY) || ''; } catch (e) { return ''; }
    },

    async save(str) {
      try {
        if (inPlayables()) { await yt().game.saveData(str); return true; }
      } catch (e) { console.warn('[sdk] saveData failed', e); return false; }
      try { localStorage.setItem(LS_KEY, str); } catch (e) { /* ignore */ }
      return true;
    },
  };
})();
