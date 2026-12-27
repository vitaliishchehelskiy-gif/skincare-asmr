// Game content & economy config. Data-only: add levels/steps here without touching engine code.
window.SA = window.SA || {};

SA.CONFIG = {
  saveVersion: 3,
  startCoins: 30,

  // Portrait space (all step logic works in these units)
  tex: { w: 760, h: 960 },
  cell: 6, // coverage grid cell size in portrait units

  step: {
    completeAt: 0.98,       // instant completion
    softCompleteAt: 0.95,   // completes after short idle
    softIdle: 1.2,          // s
    autoCompleteAt: 0.88,   // auto-complete after long idle
    autoIdle: 5,            // s without progress
    blinkIdle: 3,           // s idle -> remaining cells blink + hint hand
    skipDelay: 8,           // s before Skip appears
    skipCost: 20,
    star2: 0.90,
    star3: 0.98,
    hitboxBonus: 1.3,
    // "Gentle" meter: ASMR rewards soft, steady motion instead of speed
    roughSpeed: 0.9,        // normalized gesture speed considered rough
    calmFor3: 0.7,          // gentle share needed for 3 stars on brush steps
  },

  economy: {
    coinsPerStep: [2, 4, 6],        // by stars 1..3
    levelBonus: [5, 10, 20],        // by level stars 1..3
    replayRate: 0.5,                // replaying a finished level pays half
    chestFirst: 60,                 // s of play time
    chestInterval: 180,
    chestReward: [10, 20],
  },

  // Each level is a client with her own story, dirt type and routine. `head` is her portrait in art/ (see SA.ART).
  levels: [
    {
      id: 1, cost: 0, client: 'mia', head: 'mia',
      dirt: { type: 'doodle', color: [70, 110, 220], seed: 11 },
      steps: ['pad', 'foam', 'rinse', 'pat', 'style'],
    },
    { // hair salon: wash, dry, comb, hairdo
      id: 2, cost: 60, client: 'emma', head: 'emma',
      tangle: { count: 9, seed: 71 },
      steps: ['wetHair', 'shampoo', 'rinseHair', 'dryHair', 'comb', 'hairdo'],
    },
    {
      id: 3, cost: 100, client: 'zoe', head: 'zoe',
      dirt: { type: 'glitter', count: 14, seed: 23 },
      mask: '#8a5cc9',
      steps: ['pad', 'foam', 'rinse', 'pluck', 'maskApply', 'peel', 'style'],
    },
    { // makeup artist
      id: 4, cost: 120, client: 'sofia', head: 'sofia',
      colors: { eyeshadow: '#c48a5a', blushOn: '#ff8a8a', lipstick: '#c2185b' },
      steps: ['foundation', 'eyeshadow', 'blushOn', 'lipstick', 'outfit'],
    },
    {
      id: 5, cost: 150, client: 'ava', head: 'ava',
      dirt: { type: 'sand', color: [214, 178, 118], count: 16, seed: 37 }, sunburn: true,
      steps: ['pad', 'foam', 'rinse', 'aloe', 'cucumber', 'guasha', 'style'],
    },
    { // party prep: comb, curls, hairspray, outfit
      id: 6, cost: 160, client: 'mila', head: 'mila',
      tangle: { count: 8, seed: 83 },
      steps: ['comb', 'curl', 'spray', 'hairdo', 'outfit'],
    },
    {
      id: 7, cost: 200, client: 'nora', head: 'nora',
      dirt: { type: 'spots', color: [92, 70, 44], count: 20, seed: 41 },
      mask: '#a7b8a0',
      steps: ['pad', 'scrub', 'rinse', 'maskApply', 'maskRemove', 'toner', 'guasha', 'style'],
    },
    { // full salon day
      id: 8, cost: 220, client: 'yuna', head: 'yuna',
      tangle: { count: 10, seed: 97 },
      colors: { lipstick: '#a8324e' },
      steps: ['wetHair', 'shampoo', 'rinseHair', 'dryHair', 'comb', 'curl', 'spray', 'hairdo', 'lipstick', 'outfit'],
    },
    {
      id: 9, cost: 220, client: 'lily', head: 'lily',
      dirt: { type: 'mascara', color: [30, 26, 34], seed: 53 },
      mask: '#2f2f3a',
      steps: ['pad', 'foam', 'rinse', 'pluck', 'maskApply', 'peel', 'patches', 'style'],
    },
    { // prom night: hair + full makeup + outfit
      id: 10, cost: 260, client: 'ivy', head: 'ivy',
      tangle: { count: 7, seed: 109 },
      colors: { eyeshadow: '#e8b84a', blushOn: '#e8735a', lipstick: '#9c2f5c' },
      steps: ['comb', 'curl', 'spray', 'hairdo', 'foundation', 'eyeshadow', 'blushOn', 'lipstick', 'outfit'],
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
    style:      { type: 'style', eyes: 'open', cats: ['lips', 'blush', 'shadow', 'liner', 'lashes', 'glow', 'sticker'] },
    // hair salon (zone: hair)
    wetHair:    { type: 'paint',  layer: 'hairWet',  zone: 'hair', tool: 'shower', sound: 'water', radius: 60, eyes: 'closed', par: 20, color: '#1b1320' },
    shampoo:    { type: 'lather', layer: 'hairFoam', zone: 'hair', tool: 'bottle', sound: 'foam',  radius: 58, eyes: 'closed', par: 24 },
    rinseHair:  { type: 'erase',  layer: 'hairFoam', zone: 'hair', tool: 'shower', sound: 'water', radius: 62, eyes: 'closed', par: 18 },
    dryHair:    { type: 'erase',  layer: 'hairWet',  zone: 'hair', tool: 'dryer',  sound: 'dryer', radius: 62, eyes: 'closed', par: 18, react: 'warm' },
    comb:       { type: 'erase',  layer: 'tangle',   zone: 'hair', tool: 'comb',   sound: 'comb',  radius: 40, eyes: 'open',   par: 20, dir: 'down' },
    curl:       { type: 'trace',  layer: 'shine',    zone: 'hair', tool: 'curler', sound: 'curl',  paths: 'curls', eyes: 'open', par: 24, color: '#fff2dc' },
    spray:      { type: 'tap',    layer: 'shine',    zone: 'hair', tool: 'spray',  sfx: 'spritz',  count: 10, eyes: 'closed', par: 14, color: '#e6f4ff' },
    hairdo:     { type: 'style', eyes: 'open', cats: ['hairdo'] },
    // makeup
    foundation: { type: 'paint',  layer: 'found',    tool: 'blender',  sound: 'cream',  radius: 50, eyes: 'closed', par: 22, color: 'skin' },
    eyeshadow:  { type: 'paint',  layer: 'lidL',     zone: 'lids',   tool: 'mbrush',   sound: 'mbrush', radius: 24, eyes: 'closed', par: 18, color: '#b48ce0' },
    blushOn:    { type: 'paint',  layer: 'cheekL',   zone: 'cheeks', tool: 'mbrush',   sound: 'mbrush', radius: 30, eyes: 'open',   par: 16, color: '#ff8fb1' },
    lipstick:   { type: 'paint',  layer: 'lipstick', zone: 'lips',   tool: 'lipstick', sound: 'serum',  radius: 14, eyes: 'open',   par: 18, color: '#e0577a', alpha: 0.85, tint: true },
    outfit:     { type: 'style', eyes: 'open', cats: ['top', 'acc'] },
    // salon chores
    sort:       { type: 'sort',   eyes: 'open', par: 30 },
    dress:      { type: 'dress',  eyes: 'open', par: 12 },
    jewels:     { type: 'jewels', eyes: 'open', par: 18 },
    bodyFoam:   { type: 'lather', layer: 'foam', zone: 'body', tool: 'bottle', sound: 'foam',  radius: 56, eyes: 'closed', par: 20 },
    bodyRinse:  { type: 'erase',  layer: 'foam', zone: 'body', tool: 'shower', sound: 'water', radius: 62, eyes: 'closed', par: 16 },
  },

  // Style shop. Makeup is painted on the portrait; hairstyles, clothes and jewellery are pictures in art/.
  style: [
    { id: 'lips_none',  cat: 'lips',    cost: 0,  value: null },
    { id: 'lips_rose',  cat: 'lips',    cost: 0,  value: '#e0577a' },
    { id: 'lips_berry', cat: 'lips',    cost: 40, value: '#9c2f5c' },
    { id: 'lips_coral', cat: 'lips',    cost: 40, value: '#ff7b6b' },
    { id: 'lips_nude',  cat: 'lips',    cost: 30, value: '#c98b7f' },
    { id: 'lips_peach', cat: 'lips',    cost: 30, value: '#f29a7e' },
    { id: 'lips_mauve', cat: 'lips',    cost: 40, value: '#b06c80' },
    { id: 'lips_red',   cat: 'lips',    cost: 60, value: '#c4182c' },
    { id: 'lips_plum',  cat: 'lips',    cost: 60, value: '#7d2e52' },
    { id: 'blush_none', cat: 'blush',   cost: 0,  value: null },
    { id: 'blush_pink', cat: 'blush',   cost: 0,  value: '#ff8fb1' },
    { id: 'blush_peach',cat: 'blush',   cost: 30, value: '#ffae84' },
    { id: 'blush_coral',cat: 'blush',   cost: 30, value: '#ff8a70' },
    { id: 'blush_berry',cat: 'blush',   cost: 40, value: '#d8527a' },
    { id: 'blush_bronze',cat:'blush',   cost: 50, value: '#c07a52' },
    { id: 'shadow_none',cat: 'shadow',  cost: 0,  value: null },
    { id: 'shadow_lilac',cat:'shadow',  cost: 30, value: '#b48ce0' },
    { id: 'shadow_gold',cat: 'shadow',  cost: 50, value: '#e8b84a' },
    { id: 'shadow_brown',cat:'shadow',  cost: 0,  value: '#8a5a44' },
    { id: 'shadow_rose',cat: 'shadow',  cost: 30, value: '#d98a8f' },
    { id: 'shadow_pink',cat: 'shadow',  cost: 30, value: '#f39bbd' },
    { id: 'shadow_bronze',cat:'shadow', cost: 50, value: '#a8683e' },
    { id: 'shadow_teal',cat: 'shadow',  cost: 60, value: '#3f9a9a' },
    { id: 'shadow_smoky',cat:'shadow',  cost: 70, value: '#4a3c45' },
    { id: 'liner_none', cat: 'liner',   cost: 0,  value: null },
    { id: 'liner_thin', cat: 'liner',   cost: 0,  value: '#1b120f', kind: 'thin' },
    { id: 'liner_brown',cat: 'liner',   cost: 30, value: '#5a3522', kind: 'thin' },
    { id: 'liner_wing', cat: 'liner',   cost: 50, value: '#1b120f', kind: 'wing' },
    { id: 'liner_blue', cat: 'liner',   cost: 60, value: '#2f5bb0', kind: 'wing' },
    { id: 'lash_none',  cat: 'lashes',  cost: 0,  value: null },
    { id: 'lash_mascara',cat:'lashes',  cost: 0,  value: 'mascara' },
    { id: 'lash_volume',cat: 'lashes',  cost: 40, value: 'volume' },
    { id: 'lash_drama', cat: 'lashes',  cost: 70, value: 'drama' },
    { id: 'glow_none',  cat: 'glow',    cost: 0,  value: null },
    { id: 'glow_pearl', cat: 'glow',    cost: 30, value: '#fff4ea' },
    { id: 'glow_rose',  cat: 'glow',    cost: 40, value: '#ffd6e0' },
    { id: 'glow_gold',  cat: 'glow',    cost: 50, value: '#ffdf9e' },
    { id: 'st_none',    cat: 'sticker', cost: 0,  value: null },
    { id: 'st_hearts',  cat: 'sticker', cost: 30, value: 'hearts' },
    { id: 'st_stars',   cat: 'sticker', cost: 40, value: 'stars' },
    { id: 'st_freckles',cat: 'sticker', cost: 20, value: 'freckles' },
    { id: 'hd_none',    cat: 'hairdo',  cost: 0,  value: null },
    { id: 'hd_bun',     cat: 'hairdo',  cost: 0,  value: 'bun' },
    { id: 'hd_pony',    cat: 'hairdo',  cost: 0,  value: 'pony' },
    { id: 'hd_braids',  cat: 'hairdo',  cost: 30, value: 'braids' },
    { id: 'hd_spacebuns',cat:'hairdo',  cost: 40, value: 'spacebuns' },
    { id: 'hd_crown',   cat: 'hairdo',  cost: 50, value: 'crown' },
    { id: 'top_none',   cat: 'top',     cost: 0,  value: null },
    { id: 'top_tee',    cat: 'top',     cost: 0,  value: '#ffb3c7', kind: 'tee' },
    { id: 'top_hoodie', cat: 'top',     cost: 0,  value: '#b8d8ff', kind: 'hoodie' },
    { id: 'top_cami',   cat: 'top',     cost: 30, value: '#c9a7ff', kind: 'cami' },
    { id: 'top_sweater',cat: 'top',     cost: 40, value: '#ffe08a', kind: 'sweater' },
    { id: 'top_kimono', cat: 'top',     cost: 50, value: '#9fe3c8', kind: 'kimono' },
    { id: 'top_blouse', cat: 'top',     cost: 40, value: '#f6c3d4', kind: 'blouse' },
    { id: 'top_cardigan',cat:'top',     cost: 40, value: '#d9c3a5', kind: 'cardigan' },
    { id: 'top_sport',  cat: 'top',     cost: 50, value: '#6b7cff', kind: 'sport' },
    { id: 'top_denim',  cat: 'top',     cost: 60, value: '#6f93c4', kind: 'denim' },
    { id: 'top_sailor', cat: 'top',     cost: 60, value: '#ffffff', kind: 'sailor' },
    { id: 'top_offsh',  cat: 'top',     cost: 70, value: '#fbe7ef', kind: 'offshoulder' },
    { id: 'top_dress',  cat: 'top',     cost: 80, value: '#e0577a', kind: 'dress' },
    { id: 'top_satin',  cat: 'top',     cost: 90, value: '#c9b8e8', kind: 'satin' },
    { id: 'acc_none',   cat: 'acc',     cost: 0,  value: null },
    { id: 'acc_pearls', cat: 'acc',     cost: 0,  value: 'pearls' },
    { id: 'acc_hoops',  cat: 'acc',     cost: 30, value: 'hoops' },
    { id: 'acc_stars',  cat: 'acc',     cost: 30, value: 'stars' },
    { id: 'acc_choker', cat: 'acc',     cost: 40, value: 'choker' },
    { id: 'acc_studs',  cat: 'acc',     cost: 30, value: 'studs' },
    { id: 'acc_pendant',cat: 'acc',     cost: 40, value: 'pendant' },
    { id: 'acc_drops',  cat: 'acc',     cost: 50, value: 'drops' },
    { id: 'acc_scarf',  cat: 'acc',     cost: 50, value: 'scarf' },
    { id: 'acc_flower', cat: 'acc',     cost: 60, value: 'flower' },
    { id: 'acc_layers', cat: 'acc',     cost: 70, value: 'layers' },
  ],
  styleCats: ['lips', 'blush', 'shadow', 'liner', 'lashes', 'glow', 'sticker'],
};
