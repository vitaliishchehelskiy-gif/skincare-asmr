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
      settings: { sfx: 1, music: 1, mute: false, gfx: 'high', offset: true },
    };
  }

  const s = { data: fresh(), saveTimer: null, synced: false };
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);

  function migrate(d) {
    const f = fresh();
    if (!isObj(d)) return f;
    // a damaged or very old field falls back to its default instead of breaking the game
    ['levels', 'look', 'seenSteps', 'settings'].forEach(k => { if (!isObj(d[k])) delete d[k]; });
    if (!Array.isArray(d.owned)) delete d.owned;
    ['coins', 'chest'].forEach(k => { if (!Number.isFinite(d[k])) delete d[k]; });
    for (const k in d.levels) if (!isObj(d.levels[k])) delete d.levels[k];
    // v3 inserted salon levels between the skincare ones: old ids 1..5 -> 1,3,5,7,9
    if ((d.v || 1) < 3 && d.levels) {
      const lv = {};
      for (const k in d.levels) lv[String(k * 2 - 1)] = d.levels[k];
      d.levels = lv;
    }
    if (d.settings) delete d.settings.lang; // language always comes from the platform, never from the save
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

  function parse(raw) { try { return migrate(JSON.parse(raw)); } catch (e) { console.warn('[state] bad save', e); return fresh(); } }

  // The cloud save could not be read at start: read it later and add this session's progress to it,
  // so neither the old save nor the new progress is lost.
  let recovering = false;
  async function recover() {
    if (recovering) return;
    recovering = true;
    const raw = await SA.SDK.load(1);
    recovering = false;
    if (raw === null) return; // still unavailable, the next save tries again
    s.synced = true;
    if (raw) {
      const now = s.data, old = parse(raw);
      old.coins = Math.max(0, old.coins + now.coins - C.startCoins);
      for (const id in now.levels) {
        const a = old.levels[id] || { unlocked: false, stars: 0 }, b = now.levels[id];
        old.levels[id] = { unlocked: !!(a.unlocked || b.unlocked), stars: Math.max(a.stars || 0, b.stars || 0) };
      }
      now.owned.forEach(id => { if (!old.owned.includes(id)) old.owned.push(id); });
      Object.assign(old.seenSteps, now.seenSteps);
      const def = fresh().settings; Object.keys(now.settings).forEach(k => { if (now.settings[k] !== def[k]) old.settings[k] = now.settings[k]; }); // only what was changed in this session
      Object.assign(s.data, old); // keep the object: the UI holds references to it
      if (SA.UI) SA.UI.refreshCoins();
    }
    s.save(true);
  }

  s.load = async function () {
    // the menu must be up within 5 s (Playables): a slow or failing cloud save is merged in later, see s.late
    const raw = await Promise.race([SA.SDK.load(2), SA.Clock.wait(2000).then(() => null)]);
    s.synced = raw !== null;
    if (raw) s.data = parse(raw);
    const lv1 = s.level(1); lv1.unlocked = true;
    return s.data;
  };

  // keeps asking for a save that wasn't there in time; nothing is written to the cloud before it has been read
  s.late = async function (done) {
    for (let i = 1; i < 6 && !s.synced; i++) { await SA.Clock.wait(700 * i); if (!s.synced) await recover(); }
    if (s.synced) done();
  };

  // The score is the total of stars. It goes out only for what is in the cloud save, so the two always match (Playables rule).
  let sent = 0;
  s.sendScore = async function () {
    const v = s.totalStars(); if (!s.synced || v <= sent) return;
    const before = sent; sent = v;
    if (!await SA.SDK.sendScore(v) && sent === v) sent = before; // tried again with the next save
  };

  s.save = function (immediate) {
    SA.Clock.cancel(s.saveTimer);
    const go = async () => { if (!s.synced) return recover(); if (await SA.SDK.save(JSON.stringify(s.data))) s.sendScore(); };
    if (immediate) return go();
    s.saveTimer = SA.Clock.later(go, 400);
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
