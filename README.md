# Skincare ASMR — MVP build (HTML5 / YouTube Playables)

No dependencies and no build step: open `index.html` through any static server.
Play online: https://vitaliishchehelskiy-gif.github.io/skincare-asmr/

## Structure
| File | Role |
| --- | --- |
| `js/config.js` | Levels, steps, economy, style shop: all content lives here (data only) |
| `js/i18n.js` | EN / RU strings |
| `js/sdk.js` | `ytgame` wrapper: firstFrameReady/gameReady, pause/resume, audio, save/load (localStorage fallback outside Playables only) |
| `js/state.js` | Coins, stars, unlocks, owned style, chest timer; versioned save |
| `js/audio.js` | Procedural WebAudio ASMR loops (pad, foam, water, comb, dryer, brush, curling iron…), audible even on slow strokes, plus UI sounds and ambient music |
| `js/face.js` | Procedural semi-realistic characters built from per-client features (`character.f` in config), headbands, makeup |
| `js/fx.js` | Particle pool, tools, backgrounds |
| `js/game.js` | Step Engine: brush steps on a 100×120 grid (erase / lather / paint) plus tap, trace (gua sha), pluck, place (cucumbers/patches), peel; dirt types; Gentle meter; client moods and speech bubbles |
| `js/ui.js` | DOM UI: menu, HUD, style shop, finale, modals, settings |
| `js/main.js` | Boot, rAF loop with deltaTime, Pointer Events, keyboard (Esc/P, M, Space) |

## Deviations from the spec
- Plain Canvas 2D instead of Phaser/PixiJS: the game needs only a 2D canvas and this keeps the build at ~100 KB.
- Placeholder art and sound are generated in code. Real art and audio can replace `face.js`/`fx.js` and the profiles in `audio.js`.
- 10 levels, prices 0/60/100/120/150/160/200/220/220/260, 5 per menu page.
- Not built (v1.1+): Daily Gifts, Lucky Spin, Cards, My Gifts, Spa Pass, the bonus level (its card shows "Soon"), analytics.

## Own design (not copied from the reference)
- Ten clients with a story each. Skincare levels (odd): Mia (doodles), Zoe (glitter), Ava (sand + sunburn), Nora (mud), Lily (mascara).
- Salon levels (even) between them: Emma (wash, blow-dry, comb, hairstyle), Sofia (foundation, eyeshadow, blush, lipstick, outfit), Mila (comb, curls, hairspray, hairstyle, outfit), Yuna (full hair spa + lipstick + outfit), Ivy (prom: hair, full makeup, outfit).
- Salon mechanics: hair zone with wet / foam / knot layers, comb that only works top-down, curling-iron lanes, hairspray taps, makeup painted inside lips / lids / cheeks, hairstyles (bun, side pony, braids, space buns, flower crown) and outfits + jewelry.
- Eight mechanics: wipe, lather, paint, tap drops, gua sha arrows, tweezers, drag-and-drop onto the eyes, peel-off mask.
- Gentle meter: on brush and trace steps 3 stars need ≥70% smooth (not rushed) movement.
- Live mouth (smile / wince / neutral) and speech bubbles react to the player.
- Visuals: dreamy menu with soap bubbles, mirror-shaped level cards, a vanity mirror with bulbs, headbands (bow, frog, cloud, bear, towel).
