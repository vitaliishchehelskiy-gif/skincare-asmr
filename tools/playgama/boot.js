// Playgama build: Bridge first, then the game. Nothing of the game is loaded or drawn before Bridge is ready.
(async function () {
  try { await window.bridge.initialize(); } catch (e) { console.warn('[boot] bridge', e); }
  const add = (el, on) => new Promise((ok) => { el.onload = el.onerror = ok; document.head.appendChild(el); on && on(el); });
  const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = GAME.css;
  const all = [add(css)].concat(GAME.js.slice(0, -1).map(src => { const s = document.createElement('script'); s.async = false; s.src = src; return add(s); }));
  await Promise.all(all);
  document.body.classList.remove('boot');
  const main = document.createElement('script'); main.src = GAME.js[GAME.js.length - 1]; document.head.appendChild(main);
})();
