// Game content & economy config. Data-only: add levels/steps here without touching engine code.
window.SA = window.SA || {};

SA.CONFIG = {
  saveVersion: 2,
  startCoins: 50,

  // Face texture space (all step logic works in these units)
  tex: { w: 600, h: 720 },
  cell: 6, // coverage grid cell size in texture px (100 x 120 grid)

  step: {
    completeAt: 0.98,       // instant completion
    softCompleteAt: 0.95,   // completes after short idle
    softIdle: 1.2,          // s
    autoCompleteAt: 0.88,   // auto-complete after long idle
    autoIdle: 5,            // s without progress
    blinkIdle: 3,           // s idle -> remaining cells blink + hint hand
    skipDelay: 8,           // s before Skip appears
    skipCost: 30,
    star2: 0.90,
    star3: 0.98,
    hitboxBonus: 1.3,
    // "Gentle" meter: ASMR rewards soft, steady motion instead of speed
    roughSpeed: 0.9,        // normalized gesture speed considered rough
    calmFor3: 0.7,          // gentle share needed for 3 stars on brush steps
  },

  economy: {
    coinsPerStep: [10, 17, 25],     // by stars 1..3
    levelBonus: [10, 25, 50],       // by level stars 1..3
    chestFirst: 60,                 // s of play time
    chestInterval: 180,
    chestReward: [20, 40],
  },

  // Each level is a client with her own story, dirt type and routine.
  levels: [
    {
      id: 1, cost: 0, client: 'mia',
      character: { skin: '#f3c9a8', skinShade: '#e2a985', hair: '#3b2a24', band: 'bow', lips: '#d98088', eyes: '#7a4a2a',
        f: { hair: 'wavy', cheek: 186, jawY: 500, jaw: 92, chin: 664, open: 0.95, tilt: 4, iris: 16, browT: 7, arch: 0.85, noseW: 16, noseY: 478, lipW: 42, lipUp: 22, lipLo: 31, bow: 8, freckles: 50, blush: 0.2 } },
      dirt: { type: 'doodle', color: [70, 110, 220], seed: 11 },
      steps: ['pad', 'foam', 'rinse', 'pat', 'style'],
    },
    {
      id: 2, cost: 100, client: 'zoe',
      character: { skin: '#e8b48e', skinShade: '#cf9067', hair: '#1e1a1a', band: 'frog', lips: '#c96a74', eyes: '#3e2a1e',
        f: { hair: 'bob', cheek: 193, jawY: 530, jaw: 106, chin: 654, eyeY: 402, eyeGap: 70, eyeW: 0.96, open: 0.68, openLo: 0.78, tilt: 9, iris: 15.5, mono: 1, lash: 0.7, browT: 6, arch: 0.3, browTail: 4, browLen: 0.95, noseW: 19, noseY: 474, bridge: 3, noseTip: 12, lipW: 38, lipUp: 22, lipLo: 30, bow: 5, mole: [356, 474], blush: 0.24 } },
      dirt: { type: 'glitter', count: 14, seed: 23 },
      mask: '#8a5cc9',
      steps: ['pad', 'foam', 'rinse', 'pluck', 'maskApply', 'peel', 'style'],
    },
    {
      id: 3, cost: 150, client: 'ava',
      character: { skin: '#c98d66', skinShade: '#a96e4b', hair: '#5a3522', band: 'cloud', lips: '#b4606a', eyes: '#2e1d12',
        f: { hair: 'curly', cheek: 190, jawY: 466, jaw: 74, chin: 668, eyeY: 400, eyeW: 1.04, open: 0.82, tilt: 1, iris: 16.5, hood: 1, browT: 9, arch: 0.6, browIn: 4, noseW: 15, noseY: 486, bridge: 6, noseTip: 10, lipW: 48, lipUp: 22, lipLo: 30, bow: 10, contour: 0.24, freckles: 25 } },
      dirt: { type: 'sand', color: [214, 178, 118], count: 16, seed: 37 }, sunburn: true,
      steps: ['pad', 'foam', 'rinse', 'aloe', 'cucumber', 'guasha', 'style'],
    },
    {
      id: 4, cost: 200, client: 'nora',
      character: { skin: '#8d5a3b', skinShade: '#6f4329', hair: '#120c0a', band: 'bear', lips: '#7e3f48', eyes: '#1d120c',
        f: { hair: 'coily', cheek: 192, jawY: 548, jaw: 120, chin: 656, eyeGap: 71, eyeW: 1.06, open: 1.05, tilt: 5, iris: 17, lash: 1.2, browT: 10, arch: 1.15, noseW: 23, noseY: 480, bridge: 4, noseTip: 14, lipW: 50, lipUp: 27, lipLo: 38, bow: 11, mole: [246, 532], contour: 0.26, undereye: 0.12, blush: 0.12 } },
      dirt: { type: 'spots', color: [92, 70, 44], count: 20, seed: 41 },
      mask: '#a7b8a0',
      steps: ['pad', 'scrub', 'rinse', 'maskApply', 'maskRemove', 'toner', 'guasha', 'style'],
    },
    {
      id: 5, cost: 200, client: 'lily',
      character: { skin: '#f6d6c0', skinShade: '#e4b49a', hair: '#d8a24a', band: 'towel', lips: '#e3909a', eyes: '#3d6a8a',
        f: { hair: 'long', cheek: 180, jawY: 484, jaw: 80, chin: 670, eyeY: 396, eyeW: 1.02, open: 1.2, openLo: 1.15, tilt: -1, iris: 17.5, browT: 5.5, arch: 1.2, browDark: -50, noseW: 14, noseY: 470, bridge: 5, noseTip: 9, lipW: 41, lipUp: 19, lipLo: 33, bow: 7, blush: 0.32, undereye: 0.1 } },
      dirt: { type: 'mascara', color: [30, 26, 34], seed: 53 },
      mask: '#2f2f3a',
      steps: ['pad', 'foam', 'rinse', 'pluck', 'maskApply', 'peel', 'patches', 'style'],
    },
  ],

  // Step archetypes.
  // Brush types: erase | lather | paint. Special: tap | trace | pluck | place | peel | style
  steps: {
    pad:        { type: 'erase',  layer: 'dirt',  tool: 'pad',      sound: 'pad',   radius: 46, eyes: 'open',   par: 20 },
    foam:       { type: 'lather', layer: 'foam',  tool: 'bottle',   sound: 'foam',  radius: 52, eyes: 'closed', par: 22 },
    scrub:      { type: 'lather', layer: 'foam',  tool: 'scrub',    sound: 'scrub', radius: 50, eyes: 'closed', par: 22, grains: true },
    rinse:      { type: 'erase',  layer: 'foam',  tool: 'sponge',   sound: 'water', radius: 56, eyes: 'closed', par: 18 },
    maskApply:  { type: 'paint',  layer: 'mask',  tool: 'brush',    sound: 'cream', radius: 48, eyes: 'closed', par: 22 },
    maskRemove: { type: 'erase',  layer: 'mask',  tool: 'sponge',   sound: 'water', radius: 56, eyes: 'closed', par: 18 },
    aloe:       { type: 'paint',  layer: 'mask',  tool: 'brush',    sound: 'cream', radius: 50, eyes: 'closed', par: 20, color: '#9fe3a6', alpha: 0.6, absorb: true, react: 'cool' },
    toner:      { type: 'tap',    layer: 'glow',  tool: 'pad',      count: 12, eyes: 'closed', par: 14, color: '#ffc2d6' },
    pat:        { type: 'tap',    layer: 'glow',  tool: null,       count: 12, eyes: 'closed', par: 14, color: '#ffffff' },
    pluck:      { type: 'pluck',  tool: 'tweezers', count: 6, eyes: 'open', par: 16 },
    peel:       { type: 'peel',   layer: 'mask',  tool: null,       sound: 'peel', eyes: 'closed', par: 12 },
    cucumber:   { type: 'place',  item: 'cucumber', eyes: 'closed', par: 10, react: 'cool' },
    patches:    { type: 'place',  item: 'patch',    eyes: 'closed', par: 10, react: 'cool' },
    guasha:     { type: 'trace',  layer: 'glow',  tool: 'guasha',   sound: 'stone', eyes: 'closed', par: 24, color: '#ffffff' },
    style:      { type: 'style', eyes: 'open' },
  },

  // Style shop: makeup & stickers (no external art).
  style: [
    { id: 'lips_none',  cat: 'lips',    cost: 0,  value: null },
    { id: 'lips_rose',  cat: 'lips',    cost: 0,  value: '#e0577a' },
    { id: 'lips_berry', cat: 'lips',    cost: 40, value: '#9c2f5c' },
    { id: 'lips_coral', cat: 'lips',    cost: 40, value: '#ff7b6b' },
    { id: 'blush_none', cat: 'blush',   cost: 0,  value: null },
    { id: 'blush_pink', cat: 'blush',   cost: 0,  value: '#ff8fb1' },
    { id: 'blush_peach',cat: 'blush',   cost: 30, value: '#ffae84' },
    { id: 'shadow_none',cat: 'shadow',  cost: 0,  value: null },
    { id: 'shadow_lilac',cat:'shadow',  cost: 30, value: '#b48ce0' },
    { id: 'shadow_gold',cat: 'shadow',  cost: 50, value: '#e8b84a' },
    { id: 'st_none',    cat: 'sticker', cost: 0,  value: null },
    { id: 'st_hearts',  cat: 'sticker', cost: 30, value: 'hearts' },
    { id: 'st_stars',   cat: 'sticker', cost: 40, value: 'stars' },
    { id: 'st_freckles',cat: 'sticker', cost: 20, value: 'freckles' },
  ],
  styleCats: ['lips', 'blush', 'shadow', 'sticker'],
};
