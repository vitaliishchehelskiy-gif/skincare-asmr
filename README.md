# Skincare ASMR — MVP build (HTML5 / YouTube Playables)

No dependencies and no build step: open `index.html` through any static server.
Play online: https://vitaliishchehelskiy-gif.github.io/skincare-asmr/

## Structure
| File | Role |
| --- | --- |
| `js/config.js` | Levels 1–10, steps, economy, style shop (data only) |
| `js/levels.js` | Levels 11–60 from a seeded rotation of 12 routines (same for every player), level prices |
| `js/i18n.js` | EN / RU strings |
| `js/sdk.js` | `ytgame` wrapper: firstFrameReady/gameReady, pause/resume, audio, save/load (localStorage fallback outside Playables only) |
| `js/state.js` | Coins, stars, unlocks, owned style, chest timer; versioned save |
| `js/audio.js` | Procedural WebAudio ASMR: stereo noise beds roughened by a noise LFO plus granular events (bubble pops, crackles, comb ticks, drips, squishes), warm EQ and a small room reverb; soft bell UI sounds and an ambient pad |
| `js/face.js` | Procedural semi-realistic characters built from per-client features (`character.f` in config), headbands, makeup |
| `js/fx.js` | Particle pool, tools, backgrounds |
| `js/game.js` | Step Engine: brush steps on a 100×120 grid (erase / lather / paint) plus tap, trace (gua sha), pluck, place (cucumbers/patches), peel; dirt types; Gentle meter; client moods and speech bubbles |
| `js/ui.js` | DOM UI: menu, HUD, style shop, finale, modals, settings (effects and music volume, graphics low/medium/high, tool offset, language) |
| `js/main.js` | Boot, rAF loop with deltaTime, graphics presets, Pointer Events, keyboard (Esc closes the top dialog or pauses, P, Space/Enter) |

## Deviations from the spec
- Plain Canvas 2D instead of Phaser/PixiJS: the game needs only a 2D canvas and this keeps the build at ~100 KB.
- Placeholder art and sound are generated in code. Real art and audio can replace `face.js`/`fx.js` and the profiles in `audio.js`.
- 60 levels, 5 per menu page. Price = 20 + 2 × level (rounded to 5), so level 60 costs 140.
- Coins: 2/4/6 per step by stars, level bonus 5/10/20, replays pay half, free gift 10–20. A good first run roughly pays for the next level early on; later levels need a replay or two.
- Not built (v1.1+): Daily Gifts, Lucky Spin, Cards, My Gifts, Spa Pass, the bonus level (its card shows "Soon"), analytics.

## Own design (not copied from the reference)
- Levels 11–60 rotate 12 routines: doodle, glitter, sand, mud, mascara, shelf (sort products onto shelves first), hair wash, makeup, party, full spa (face + hair + shoulders), dress-up and glam.
- Chore mechanics: sort cosmetics onto skincare / hair / makeup shelves, drag an outfit onto the client, put jewelry in place (earrings, necklace, hair clip), lather and rinse the shoulders.
- The first ten clients have a story each. Skincare levels (odd): Mia (doodles), Zoe (glitter), Ava (sand + sunburn), Nora (mud), Lily (mascara).
- Salon levels (even) between them: Emma (wash, blow-dry, comb, hairstyle), Sofia (foundation, eyeshadow, blush, lipstick, outfit), Mila (comb, curls, hairspray, hairstyle, outfit), Yuna (full hair spa + lipstick + outfit), Ivy (prom: hair, full makeup, outfit).
- Salon mechanics: hair zone with wet / foam / knot layers, comb that only works top-down, curling-iron lanes, hairspray taps, makeup painted inside lips / lids / cheeks, hairstyles (bun, side pony, braids, space buns, flower crown) and outfits + jewelry.
- Eight mechanics: wipe, lather, paint, tap drops, gua sha arrows, tweezers, drag-and-drop onto the eyes, peel-off mask.
- Gentle meter: on brush and trace steps 3 stars need ≥70% smooth (not rushed) movement.
- Live mouth (smile / wince / neutral) and speech bubbles react to the player.
- Visuals: dreamy menu with soap bubbles, mirror-shaped level cards, a vanity mirror with bulbs, headbands (bow, frog, cloud, bear, towel).

## Playables compliance notes

- No in-game master mute: YouTube's mute (`isAudioEnabled` / `onAudioEnabledChange`) silences the master bus; the in-game sliders only set effects and music volume.
- Pause and resume come only from `onPause` / `onResume`, registered before loading starts; there is no Page Visibility, blur or unload listener in Playables. While paused nothing runs: render loop, timers (`SA.Clock`, use it instead of `setTimeout`), CSS animations and transitions, audio and input. The game goes on from the same spot after `onResume`.
- Language comes from `getLanguage` (falls back to English, never `navigator.language`) and is not stored in the cloud save; the language switch in the settings exists only outside Playables.
- `firstFrameReady` fires with the loading screen and `gameReady` once the menu is interactive.
- `saveData` is refused until `loadData` has succeeded, so a failed load never wipes the cloud save; `loadData` is retried, and if it only works later, the session's progress is merged into the cloud save. localStorage is used only outside Playables (dev and GitHub Pages).
- The iOS trick that plays through the ringer switch is used only outside Playables; inside, the device's audio settings are respected.
- `sendScore` is not used (optional).
- The last level's finale says there is no more content yet.
- At most 6 face arts stay cached (each is about 7 MB of canvas), which keeps iPhone memory in check.

## Ads (monetization)

- Ads go only through `ytgame.ads` (`js/sdk.js`); outside Playables a 1.6 s "TEST AD" placeholder grants the reward so the flow can be tested.
- Rewarded ads are opt-in, always behind a button the player pressed, and never block progress (every prompt also offers a free path or "Later"):
  - finale: "x2" level coins;
  - gift chest: open now instead of waiting for the timer;
  - step skip: free for an ad, or pay coins;
  - shop / level unlock: when the player is short of coins, the item or level can be taken for an ad.
- Interstitials (`requestInterstitialAd`) only at a natural break: leaving a finished level, every 3rd time. No reward is tied to them.
- Audio is paused during an ad and resumed afterwards (unless the game was paused by YouTube).
- Ads must be enabled for the game in the Playables Developer Portal; until then `ytgame.ads` returns no ad and the game just shows "Ad is not available right now".
