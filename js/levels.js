// Levels 11..60: a fixed rotation of routines and clients with seeded details, so every save sees the same levels.
// Also sets level prices for all levels.
window.SA = window.SA || {};

(function () {
  const C = SA.CONFIG;

  // Regulars of the salon: [portrait, English name, Russian name]. The ten clients of levels 1-10 come back too.
  const BAND = [['b6', 'Chloe', 'Хлоя'], ['b7', 'Zara', 'Зара'], ['b8', 'Hana', 'Хана'], ['b9', 'Daisy', 'Дейзи'], ['b10', 'Maya', 'Майя'], ['mia'], ['zoe'], ['ava'], ['nora'], ['lily']];
  const LOOSE = [['s6', 'Alice', 'Алиса'], ['s7', 'Kira', 'Кира'], ['s8', 'Ruby', 'Руби'], ['s9', 'Tara', 'Тара'], ['s10', 'Nina', 'Нина'], ['emma'], ['sofia'], ['mila'], ['yuna'], ['ivy']];
  const MARKERS = [[70, 110, 220], [214, 60, 90], [60, 160, 90], [140, 70, 200]];
  const MASKS = ['#8a5cc9', '#a7b8a0', '#2f2f3a', '#e88aa8', '#7fb8d8', '#c9a46a'];
  const SHADOW = ['#c48a5a', '#b48ce0', '#e8b84a', '#8fb8e8', '#e89ab8'];
  const BLUSH = ['#ff8a8a', '#ff8fb1', '#ffae84', '#e8735a'];
  const LIPS = ['#c2185b', '#e0577a', '#a8324e', '#9c2f5c', '#ff7b6b', '#d65a4a'];

  // routine templates; band: true = client with a skincare headband, else loose hair for the salon steps
  const T = {
    doodle:   { band: true, dirt: 'doodle', steps: ['pad', 'foam', 'rinse', 'pat', 'style'] },
    glitter:  { band: true, dirt: 'glitter', mask: true, steps: ['pad', 'foam', 'rinse', 'pluck', 'maskApply', 'peel', 'style'] },
    sand:     { band: true, dirt: 'sand', sunburn: true, steps: ['pad', 'foam', 'rinse', 'aloe', 'cucumber', 'guasha', 'style'] },
    mud:      { band: true, dirt: 'spots', mask: true, steps: ['pad', 'scrub', 'rinse', 'maskApply', 'maskRemove', 'toner', 'guasha', 'style'] },
    mascara:  { band: true, dirt: 'mascara', steps: ['pad', 'foam', 'rinse', 'patches', 'style'] },
    shelf:    { band: true, dirt: 'mixed', steps: ['sort', 'pad', 'foam', 'rinse', 'pat', 'style'] },
    hairwash: { tangle: true, steps: ['wetHair', 'shampoo', 'rinseHair', 'dryHair', 'comb', 'hairdo'] },
    makeup:   { colors: true, steps: ['foundation', 'eyeshadow', 'blushOn', 'lipstick', 'dress'] },
    party:    { tangle: true, steps: ['comb', 'curl', 'spray', 'hairdo', 'jewels'] },
    fullspa:  { dirt: 'spots', tangle: true, steps: ['pad', 'foam', 'rinse', 'wetHair', 'shampoo', 'rinseHair', 'bodyFoam', 'bodyRinse', 'dryHair', 'comb'] },
    dressup:  { tangle: true, steps: ['comb', 'hairdo', 'dress', 'jewels', 'lipstick'] },
    glam:     { colors: true, steps: ['sort', 'foundation', 'eyeshadow', 'blushOn', 'lipstick', 'hairdo', 'dress', 'jewels'] },
  };
  const ROT_A = ['doodle', 'hairwash', 'glitter', 'makeup', 'shelf', 'party', 'sand', 'fullspa', 'mud', 'dressup'];
  const ROT_B = ['mascara', 'glam', 'glitter', 'hairwash', 'shelf', 'dressup', 'sand', 'fullspa', 'mud', 'party'];

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const pick = (R, a) => a[Math.floor(R() * a.length)];
  const int = (R, a, b) => Math.round(a + R() * (b - a));

  function dirtFor(type, R, id) {
    const more = Math.floor((id - 11) / 10), seed = id * 31 + 7;
    if (type === 'mixed') type = ['spots', 'glitter', 'doodle'][id % 3];
    if (type === 'doodle') return { type, color: pick(R, MARKERS), seed };
    if (type === 'glitter') return { type, count: int(R, 12, 15) + more, seed };
    if (type === 'sand') return { type, color: pick(R, [[214, 178, 118], [196, 160, 110], [226, 196, 140]]), count: int(R, 14, 17) + more, seed };
    if (type === 'mascara') return { type, color: [30, 26, 34], seed };
    return { type: 'spots', color: pick(R, [[92, 70, 44], [110, 90, 60], [86, 84, 72], [120, 84, 60]]), count: int(R, 16, 19) + more, seed };
  }

  function make(id, key) {
    const R = rng(id * 7919 + 13), t = T[key];
    const k = id - 11, [head, en, ru] = (t.band ? BAND : LOOSE)[(Math.floor(k / 2) + Math.floor(k / 10)) % 10];
    const L = { id, cost: 0, client: en ? null : head, head, name: en ? [en, ru] : null, story: key, steps: t.steps.slice() };
    if (t.dirt) L.dirt = dirtFor(t.dirt, R, id);
    if (t.sunburn) L.sunburn = true;
    if (t.mask || L.steps.includes('maskApply')) L.mask = pick(R, MASKS);
    if (t.tangle) L.tangle = { count: int(R, 7, 10), seed: id * 13 + 1 };
    if (t.colors) L.colors = { eyeshadow: pick(R, SHADOW), blushOn: pick(R, BLUSH), lipstick: pick(R, LIPS) };
    else if (L.steps.includes('lipstick')) L.colors = { lipstick: pick(R, LIPS) };
    if (L.steps.includes('sort')) L.sortN = id < 30 ? 6 : 9;
    return L;
  }

  for (let id = 11; id <= 60; id++) {
    const k = id - 11, rot = Math.floor(k / 10) % 2 ? ROT_B : ROT_A;
    C.levels.push(make(id, rot[k % 10]));
  }
  // prices grow slowly; one good run roughly pays for the next level early on
  C.levels.forEach(l => { l.cost = l.id === 1 ? 0 : Math.round((20 + l.id * 2) / 5) * 5; });
})();
