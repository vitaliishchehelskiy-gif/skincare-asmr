// Economy & persistent progress. Serialized via SA.SDK.save with a schema version.
window.SA = window.SA || {};

SA.State = (function () {
  const C = SA.CONFIG;

  function fresh() {
    return {
      v: C.saveVersion,
      coins: C.startCoins,
      levels: {},              // id -> { unlocked, stars }
      owned: C.style.filter(s => s.cost === 0).map(s => s.id),
      look: { lips: 'lips_none', blush: 'blush_none', shadow: 'shadow_none', liner: 'liner_none', lashes: 'lash_none', glow: 'glow_none', sticker: 'st_none', hairdo: 'hd_none', top: 'top_none', acc: 'acc_none' },
      seenSteps: {},           // step type -> true (hint hand shown once)
      chest: C.economy.chestFirst,
      settings: { sfx: 1, music: 1, gfx: 'high', offset: true, lang: null },
    };
  }

  const s = { data: fresh(), saveTimer: null };

  function migrate(d) {
    const f = fresh();
    if (!d || typeof d !== 'object') return f;
    // v3 inserted salon levels between the skincare ones: old ids 1..5 -> 1,3,5,7,9
    if ((d.v || 1) < 3 && d.levels) {
      const lv = {};
      for (const k in d.levels) lv[String(k * 2 - 1)] = d.levels[k];
      d.levels = lv;
    }
    // older saves had on/off sound & music: turn them into volumes
    if (d.settings) {
      if (typeof d.settings.sound === 'boolean') { d.settings.sfx = d.settings.sound ? 1 : 0; delete d.settings.sound; }
      if (typeof d.settings.music === 'boolean') d.settings.music = d.settings.music ? 1 : 0;
    }
    if (Array.isArray(d.owned)) f.owned.forEach(id => { if (!d.owned.includes(id)) d.owned.push(id); });
    return Object.assign(f, d, {
      settings: Object.assign(f.settings, d.settings || {}),
      look: Object.assign(f.look, d.look || {}),
      v: C.saveVersion,
    });
  }

  s.load = async function () {
    const raw = await SA.SDK.load();
    if (raw) {
      try { s.data = migrate(JSON.parse(raw)); } catch (e) { s.data = fresh(); }
    }
    const lv1 = s.level(1); lv1.unlocked = true;
    return s.data;
  };

  s.save = function (immediate) {
    clearTimeout(s.saveTimer);
    const go = () => SA.SDK.save(JSON.stringify(s.data));
    if (immediate) return go();
    s.saveTimer = setTimeout(go, 400);
  };

  s.level = function (id) {
    if (!s.data.levels[id]) s.data.levels[id] = { unlocked: false, stars: 0 };
    return s.data.levels[id];
  };

  s.totalStars = () => Object.values(s.data.levels).reduce((a, l) => a + (l.stars || 0), 0);
  s.maxStars = () => C.levels.length * 3;

  s.addCoins = function (n) { s.data.coins = Math.max(0, s.data.coins + n); s.save(); SA.UI && SA.UI.refreshCoins(); };
  s.spend = function (n) {
    if (s.data.coins < n) return false;
    s.addCoins(-n); return true;
  };

  s.anyLevelDone = () => Object.values(s.data.levels).some(l => l.stars > 0);

  s.nextPlayable = function () {
    for (const L of C.levels) {
      const st = s.level(L.id);
      if (st.unlocked && !st.stars) return L.id;
    }
    let best = 1;
    for (const L of C.levels) if (s.level(L.id).unlocked) best = L.id;
    return best;
  };

  return s;
})();
