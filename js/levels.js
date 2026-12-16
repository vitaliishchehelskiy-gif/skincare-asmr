// Levels 11..60: a fixed rotation of routines with seeded clients, so every save sees the same levels.
// Also sets level prices for all levels.
window.SA = window.SA || {};

(function () {
  const C = SA.CONFIG;

  const NAMES = [
    ['Chloe', 'Хлоя'], ['Aria', 'Ария'], ['Luna', 'Луна'], ['Maya', 'Майя'], ['Nina', 'Нина'],
    ['Rosa', 'Роза'], ['Kira', 'Кира'], ['Leah', 'Лея'], ['Hana', 'Хана'], ['Iris', 'Ирис'],
    ['Daisy', 'Дейзи'], ['Elsa', 'Эльза'], ['Tara', 'Тара'], ['Vera', 'Вера'], ['Alice', 'Алиса'],
    ['Polly', 'Полли'], ['Amy', 'Эми'], ['Jade', 'Джейд'], ['Mira', 'Мира'], ['Eva', 'Ева'],
    ['Sara', 'Сара'], ['Lola', 'Лола'], ['Dina', 'Дина'], ['Ruby', 'Руби'], ['Zara', 'Зара'],
    ['Gina', 'Джина'], ['Nadia', 'Надя'], ['Lea', 'Лиа'], ['Olivia', 'Оливия'], ['Bella', 'Белла'],
    ['Kate', 'Кейт'], ['Anya', 'Аня'], ['Sasha', 'Саша'], ['Ella', 'Элла'], ['Milana', 'Милана'],
    ['Paula', 'Паула'], ['Stella', 'Стелла'], ['Lisa', 'Лиза'], ['Dasha', 'Даша'], ['Coco', 'Коко'],
    ['Nori', 'Нори'], ['Fiona', 'Фиона'], ['Grace', 'Грейс'], ['Tina', 'Тина'], ['Wendy', 'Венди'],
    ['Yara', 'Яра'], ['Uma', 'Ума'], ['Rita', 'Рита'], ['Lana', 'Лана'], ['Sky', 'Скай'],
  ];
  // skin, shade, lips, eyes
  const LOOKS = [
    ['#f3c9a8', '#e2a985', '#d98088', '#7a4a2a'], ['#f7d9c4', '#e5b49a', '#d98a8a', '#5d7a3a'],
    ['#e8b48e', '#cf9067', '#c96a74', '#3e2a1e'], ['#d9a27c', '#bd8160', '#b9646c', '#6b4a26'],
    ['#c98d66', '#a96e4b', '#b4606a', '#2e1d12'], ['#f0c9a6', '#dba886', '#d27a86', '#2f2420'],
    ['#8d5a3b', '#6f4329', '#7e3f48', '#1d120c'], ['#a8734f', '#8a5838', '#94505a', '#24160e'],
    ['#f6d6c0', '#e4b49a', '#e3909a', '#3d6a8a'], ['#6e4630', '#55331f', '#6f3540', '#1a0f0a'],
    ['#fbe0cf', '#ebbba2', '#e69aa2', '#4f6f9a'], ['#b97f58', '#9a6240', '#a0565e', '#3a2414'],
  ];
  const HAIR = ['#3b2a24', '#a6452a', '#1e1a1a', '#2b1d18', '#5a3522', '#1d1b26', '#120c0a', '#d8a24a', '#7a4a2e', '#c9a27a', '#4a2a1a', '#e6c27a'];
  const BANDS = ['bow', 'frog', 'cloud', 'bear', 'towel'];
  const MARKERS = [[70, 110, 220], [214, 60, 90], [60, 160, 90], [140, 70, 200]];
  const MASKS = ['#8a5cc9', '#a7b8a0', '#2f2f3a', '#e88aa8', '#7fb8d8', '#c9a46a'];
  const SHADOW = ['#c48a5a', '#b48ce0', '#e8b84a', '#8fb8e8', '#e89ab8'];
  const BLUSH = ['#ff8a8a', '#ff8fb1', '#ffae84', '#e8735a'];
  const LIPS = ['#c2185b', '#e0577a', '#a8324e', '#9c2f5c', '#ff7b6b', '#d65a4a'];

  // routine templates; band: true = skincare headband, else loose hair for the salon steps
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
  const num = (R, a, b) => +(a + R() * (b - a)).toFixed(2);
  const int = (R, a, b) => Math.round(a + R() * (b - a));
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255); };

  function face(R, hair) {
    const f = {
      hair, cheek: int(R, 180, 196), jawY: int(R, 466, 548), jaw: int(R, 74, 120), chin: int(R, 650, 672),
      eyeGap: int(R, 66, 74), eyeY: int(R, 396, 404), eyeW: num(R, 0.96, 1.08), open: num(R, 0.72, 1.18), tilt: int(R, -1, 9),
      iris: num(R, 15.5, 17.5), lash: num(R, 0.7, 1.4), browT: num(R, 5.5, 10), arch: num(R, 0.3, 1.3), browDark: int(R, -50, -5),
      noseW: int(R, 14, 23), noseY: int(R, 470, 486), bridge: int(R, 3, 6), noseTip: int(R, 9, 14),
      lipW: int(R, 37, 50), lipUp: int(R, 19, 27), lipLo: int(R, 29, 38), bow: int(R, 5, 12),
      contour: num(R, 0.14, 0.28), blush: num(R, 0.1, 0.32),
    };
    if (R() < 0.3) f.hood = num(R, 0.3, 1);
    if (R() < 0.25) f.mono = num(R, 0.5, 1);
    if (R() < 0.3) f.freckles = int(R, 20, 80);
    if (R() < 0.25) f.mole = [300 + (R() < 0.5 ? -1 : 1) * int(R, 50, 80), int(R, 470, 530)];
    return f;
  }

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
    const lk = pick(R, LOOKS), dark = lum(lk[0]) < 150;
    const hair = pick(R, dark ? ['curly', 'coily', 'wavy', 'long'] : ['long', 'wavy', 'bob', 'curly', 'long']);
    const L = {
      id, cost: 0, client: null, name: NAMES[(id - 11) % NAMES.length], story: key,
      character: { skin: lk[0], skinShade: lk[1], lips: lk[2], eyes: lk[3], hair: pick(R, HAIR), band: t.band ? BANDS[id % BANDS.length] : 'none', f: face(R, hair) },
      steps: t.steps.slice(),
    };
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
