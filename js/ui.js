// DOM UI layer: menu, HUD, style shop, finale, modals. Canvas handles the face/gameplay.
window.SA = window.SA || {};

SA.UI = (function () {
  const C = SA.CONFIG, $ = (s, r) => (r || document).querySelector(s), $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const U = { screen: 'loading' };

  // ---------- icons (SVG masks, no external files) ----------
  const ICONS = {
    coin: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6.5" fill="#000" fill-opacity=".25"/>',
    star: '<path d="M12 1.8l3.1 6.4 7 .9-5.1 4.9 1.3 7-6.3-3.4-6.3 3.4 1.3-7L1.9 9.1l7-.9z"/>',
    play: '<path d="M6 3.5v17l14-8.5z"/>',
    pause: '<rect x="5" y="3" width="5" height="18" rx="2"/><rect x="14" y="3" width="5" height="18" rx="2"/>',
    back: '<path d="M10 4L2 12l8 8v-5h12V9H10z"/>',
    next: '<path d="M14 4l8 8-8 8v-5H2V9h12z"/>',
    prev: '<path d="M10 4L2 12l8 8v-5h12V9H10z"/>',
    soundOn: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 8a5 5 0 010 8M18.5 5a9 9 0 010 14" stroke="#000" stroke-width="2.2" fill="none" stroke-linecap="round"/>',
    soundOff: '<path d="M3 9h4l6-5v16l-6-5H3z"/><path d="M16 9l6 6M22 9l-6 6" stroke="#000" stroke-width="2.4" stroke-linecap="round"/>',
    gear: '<path d="M10 1h4l.6 3.2 2.3 1 2.7-1.9 2.8 2.8-1.9 2.7 1 2.3L23 10v4l-3.2.6-1 2.3 1.9 2.7-2.8 2.8-2.7-1.9-2.3 1L14 23h-4l-.6-3.2-2.3-1-2.7 1.9-2.8-2.8 1.9-2.7-1-2.3L1 14v-4l3.2-.6 1-2.3-1.9-2.7 2.8-2.8 2.7 1.9 2.3-1z"/><circle cx="12" cy="12" r="3.5" fill="#000" fill-opacity="1"/>',
    help: '<path d="M9 8a3 3 0 116 .5c-.5 1.6-3 2.2-3 4.5" stroke="#000" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="12" cy="19" r="2"/>',
    lock: '<rect x="4" y="10" width="16" height="12" rx="3"/><path d="M7.5 10V7a4.5 4.5 0 019 0v3" stroke="#000" stroke-width="2.6" fill="none"/>',
    chest: '<path d="M2 10a6 6 0 016-6h8a6 6 0 016 6v1H2z"/><rect x="2" y="12" width="20" height="9" rx="2"/><rect x="10" y="9.5" width="4" height="5" rx="1" fill="#000" fill-opacity=".35"/>',
    bow: '<path d="M12 11L3 5v13zM12 11l9-6v13z"/><circle cx="12" cy="11" r="3"/><path d="M11 13l-3 9h3l1-5 1 5h3l-3-9z"/>',
    skip: '<path d="M3 4l9 8-9 8zM12 4l9 8-9 8z"/>',
    heart: '<path d="M12 21s-8.5-5.3-8.5-11.2A4.8 4.8 0 0112 7a4.8 4.8 0 018.5 2.8C20.5 15.7 12 21 12 21z"/>',
    none: '<circle cx="12" cy="12" r="9" stroke="#000" stroke-width="2.4" fill="none"/><path d="M5.8 18.2L18.2 5.8" stroke="#000" stroke-width="2.4"/>',
    ad: '<path fill-rule="evenodd" d="M5.5 4h13a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-13a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM9.8 8.2v7.6l6.4-3.8z"/>',
    check: '<path d="M4 12l5 5L20 6" stroke="#000" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  function svgUrl(body) {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#000">' + body + '</svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  function installIcons() {
    let css = '';
    for (const k in ICONS) css += '.' + k + '-ico{--m:' + svgUrl(ICONS[k]) + '}';
    css += ':root{--arrow:' + svgUrl(ICONS.next) + '}';
    const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  }
  const ico = (name, cls) => '<span class="' + name + '-ico' + (cls ? ' ' + cls : '') + '"></span>';

  function setBtnIcons() {
    const map = { pause: 'pause', back: 'back', settings: 'gear', help: 'help', prevset: 'prev', nextset: 'next' };
    $$('.ibtn').forEach(b => { const a = b.dataset.act; if (map[a]) b.innerHTML = ico(map[a]); });
    $$('.coins').forEach(p => { p.querySelector('.coin-ico').className = 'coin-ico'; });
    $$('.chest-ico').forEach(e => e.className = 'chest-ico');
    $$('.star-ico').forEach(e => e.className = 'star-ico');
    $('.bow-ico').className = 'bow-ico'; $('.skip-ico').className = 'skip-ico';
    $('.play-ico').className = 'play-ico';
  }

  // ---------- generic ----------
  function show(id) {
    ['loading', 'menu', 'hud'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));
    U.screen = id;
    if (id !== 'loading') SA.Audio.song(id === 'menu' ? 'menu' : 'play');
  }
  let toastT = 0;
  U.toast = function (msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    SA.Clock.cancel(toastT); toastT = SA.Clock.later(() => t.classList.remove('show'), 1600);
  };
  U.applyTexts = function () {
    $$('[data-t]').forEach(e => { e.textContent = SA.t(e.dataset.t); });
    document.documentElement.lang = SA.lang;
  };
  U.refreshCoins = function () {
    $$('.coin-val').forEach(e => e.textContent = SA.State.data.coins);
    $$('.star-val').forEach(e => e.textContent = SA.State.totalStars() + '/' + SA.State.maxStars());
  };
  function pulseCoins() { $$('.pill.coins').forEach(p => { p.classList.remove('pulse'); void p.offsetWidth; p.classList.add('pulse'); }); }
  U.isModalOpen = () => !$('#modal').classList.contains('hidden') || !$('#style').classList.contains('hidden') || !$('#finale').classList.contains('hidden');

  // ---------- modal ----------
  let modalPrimary = null, modalOnClose = null;
  U.modal = function (title, body, buttons, onClose) {
    $('.modal-title').textContent = title;
    const b = $('.modal-body'); b.innerHTML = ''; if (typeof body === 'string') b.textContent = body; else if (body) b.appendChild(body);
    const bw = $('.modal-btns'); bw.innerHTML = ''; modalPrimary = null;
    buttons.forEach(bt => {
      if (bt.ad && !SA.SDK.rewardedReady()) return; // no ads here: no button that promises one
      const el = document.createElement('button'); el.className = 'btn' + (bt.primary ? ' primary' : '') + (bt.buy ? ' buy' : '');
      el.innerHTML = bt.html || ('<b>' + bt.label + '</b>');
      el.onclick = () => { SA.Audio.click(); if (bt.keep) { bt.onClick && bt.onClick(el); return; } U.closeModal(); bt.onClick && bt.onClick(); };
      if (bt.primary) modalPrimary = el;
      bw.appendChild(el);
    });
    modalOnClose = onClose || null;
    $('#modal').classList.remove('hidden');
    syncFreeze();
  };
  U.closeModal = function () {
    $('#modal').classList.add('hidden');
    const cb = modalOnClose; modalOnClose = null; syncFreeze(); if (cb) cb();
  };
  U.confirmPrimary = function () { if (!$('#modal').classList.contains('hidden') && modalPrimary) { modalPrimary.click(); return true; } return false; };
  function syncFreeze() {
    const styleStep = SA.Game.inStyleStep();
    SA.Game.frozen = !$('#modal').classList.contains('hidden') || (!$('#style').classList.contains('hidden') && !styleStep);
    if (SA.Game.frozen) SA.Game.cancelInput();
  }

  // ---------- menu ----------
  U.showMenu = function (home) { // home: go to the page of the next level
    if (home === true) page = -1;
    SA.Game.stop();
    show('menu');
    buildCards();
    U.refreshCoins();
  };

  const PER = 5;
  let page = -1;
  const pages = () => Math.ceil(C.levels.length / PER);
  function setPage(p) {
    page = Math.max(0, Math.min(pages() - 1, p));
    $('.setlbl').textContent = (page * PER + 1) + ' – ' + Math.min(C.levels.length, page * PER + PER);
    $('[data-act=prevset]').disabled = page === 0;
    $('[data-act=nextset]').disabled = page >= pages() - 1;
  }
  // the clients of the pages next to this one, so that paging shows no blanks
  let warmT = 0;
  function warmCards() {
    SA.Clock.cancel(warmT);
    warmT = SA.Clock.later(() => { if (U.screen === 'menu') [page, page + 1, page - 1].forEach(p => C.levels.slice(Math.max(0, p) * PER, p * PER + PER).forEach(L => SA.Face.pic('t_' + L.head))); }, 500);
  }
  function buildCards() {
    const wrap = $('#cards'); wrap.innerHTML = '';
    const next = SA.State.nextPlayable();
    if (page < 0) page = Math.floor(C.levels.findIndex(l => l.id === next) / PER);
    setPage(page);
    C.levels.slice(page * PER, page * PER + PER).forEach((L, i) => {
      const rec = SA.State.level(L.id);
      const el = document.createElement('button');
      el.className = 'card' + (rec.unlocked ? '' : ' locked') + (L.id === next ? ' next' : '');
      el.style.setProperty('--d', (-i * 0.45) + 's');
      let stars = ''; for (let k = 0; k < 3; k++) stars += ico('star', k < rec.stars ? 'on' : '');
      el.innerHTML = '<div class="art"></div><div class="cname">' + SA.tLevel(L)[0] + '</div><div class="row">' + stars + '</div><span class="num">' + L.id + '</span>';
      const art = el.querySelector('.art');
      const pic = SA.Face.card(L.head, rec.stars > 0);
      if (!SA.Face.has('t_' + L.head)) { art.classList.add('loading'); pic.addEventListener('ready', () => art.classList.remove('loading')); }
      art.appendChild(pic);
      if (!rec.unlocked) {
        const lk = document.createElement('div'); lk.className = 'lock';
        lk.innerHTML = ico('lock') + '<span class="price">' + ico('coin') + L.cost + '</span>';
        art.appendChild(lk);
      }
      el.onclick = () => onCard(L, el);
      wrap.appendChild(el);
    });
    warmCards();
    if (page < pages() - 1) return;
    const b = document.createElement('button');
    b.className = 'card bonus locked'; b.style.setProperty('--r', '2deg');
    b.innerHTML = '<div class="art">' + ico('lock') + '<span>' + SA.t('bonus') + '</span></div><div class="cname">' + SA.t('soon') + '</div><div class="row">' + ico('star') + ico('star') + ico('star') + '</div>';
    b.querySelector('.lock-ico').style.cssText = 'width:2rem;height:2rem;color:#b48ce0';
    b.onclick = () => { SA.Audio.deny(); U.toast(SA.t('soon')); };
    wrap.appendChild(b);
  }

  function onCard(L, el) {
    SA.Audio.unlock();
    const rec = SA.State.level(L.id);
    if (rec.unlocked) { SA.Audio.click(); U.startLevel(L.id); return; }
    tryUnlock(L, el);
  }

  function tryUnlock(L, el, onDone) {
    const coins = SA.State.data.coins;
    if (coins < L.cost) {
      SA.Audio.deny();
      if (el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
      // short of coins: unlock this level for a rewarded ad instead (opt-in, 'Later' always available)
      let viaAd = false;
      const open = () => { SA.State.level(L.id).unlocked = true; SA.State.save(true); SA.Audio.coin(); if (onDone) onDone(); else U.startLevel(L.id); };
      U.modal(SA.t('unlockTitle', { n: L.id }), SA.t('needCoins', { n: L.cost - coins }), [
        { label: SA.t('later') },
        { html: adBtn(SA.t('adUnlock')), buy: true, ad: true, keep: true, onClick: () => {
          viaAd = true; U.closeModal();
          SA.SDK.rewarded('unlock').then(ok => { if (ok) open(); else { U.toast(SA.t('adFail')); if (!el) U.showMenu(); } });
        } },
      ], () => { if (!viaAd && !el) U.showMenu(); }); // from the finale: never leave the player on an empty screen
      return true;
    }
    SA.Audio.click();
    U.modal(SA.t('unlockTitle', { n: L.id }), null, [
      { label: SA.t('cancel') },
      { html: ico('coin') + '<b>' + L.cost + ' · ' + SA.t('unlock') + '</b>', primary: true, onClick: () => {
        if (!SA.State.spend(L.cost)) return;
        SA.State.level(L.id).unlocked = true; SA.State.save(true); SA.Audio.coin();
        if (onDone) onDone(); else U.startLevel(L.id);
      } },
    ]);
    return true;
  }

  U.startLevel = function (id) {
    $('#finale').classList.add('hidden');
    show('hud');
    $('.lvl-lbl').textContent = SA.t('level') + ' ' + id; $('.step-title').textContent = $('.step-hint').textContent = $('.step-dots').innerHTML = '';
    U.setProgress(0); U.setCalm(null); U.showSkip(false);
    $('.stylebtn').classList.toggle('hidden', !SA.State.anyLevelDone());
    U.refreshCoins();
    SA.Game.start(id);
  };

  // ---------- HUD ----------
  // space the HUD takes at the top and at the bottom, the client is framed between
  U.hudZones = function () {
    const a = $('.hud-top').getBoundingClientRect(), b = $('.hud-bottom').getBoundingClientRect(), h = window.innerHeight;
    return a.height ? { top: a.bottom + 6, bottom: h - b.top + 10 } : { top: h * 0.12, bottom: h * 0.14 };
  };
  // space covered by the open style shop
  U.styleInset = function () {
    const e = $('#style'), r = $('.sheet-panel', e).getBoundingClientRect();
    if (e.classList.contains('hidden') || !r.height) return { right: 0, bottom: 0 };
    return window.innerWidth >= window.innerHeight * 1.25 ? { right: window.innerWidth - r.left, bottom: 0 } : { right: 0, bottom: window.innerHeight - r.top };
  };
  // free height above the products on the counter: the skip button stands there
  let shelf = 0;
  U.setShelf = function (px) { px = Math.round(px); if (px !== shelf) { shelf = px; $('#hud').style.setProperty('--shelf', px + 'px'); } };
  U.setBusy = (on) => $('#busy').classList.toggle('hidden', !on);
  U.loadFailed = function (id) {
    U.modal(SA.t('level') + ' ' + id, SA.t('loadFail'), [
      { label: SA.t('menu'), onClick: () => U.showMenu() },
      { label: SA.t('retry'), primary: true, onClick: () => U.startLevel(id) },
    ]);
  };
  U.setStep = function (stepId, idx, count, stepStars) {
    const [title, hint] = SA.tStep(stepId);
    const t = $('.step-title'); t.textContent = title; t.classList.remove('enter'); void t.offsetWidth; t.classList.add('enter');
    $('.step-hint').textContent = hint;
    renderDots(stepStars, idx);
  };
  function renderDots(stepStars, cur) {
    const L = C.levels.find(l => l.id === SA.Game.levelId());
    const play = L.steps.filter(s => C.steps[s].type !== 'style').length;
    let h = '';
    cur = stepStars.length;
    for (let k = 0; k < play; k++) h += ico('star', k < stepStars.length ? 'on' : (k === cur ? 'cur' : ''));
    $('.step-dots').innerHTML = h;
  }
  U.setProgress = function (p) {
    const v = Math.min(100, Math.floor(p * 100));
    $('#progfill').style.width = v + '%'; $('#progtxt').textContent = v + '%';
  };
  U.setCalm = function (v) {
    const p = $('.pill.calm');
    if (v == null) { p.classList.add('hidden'); return; }
    if (p.classList.contains('hidden')) {
      p.classList.remove('hidden');
      if (!SA.State.data.seenSteps._gentle) { SA.State.data.seenSteps._gentle = true; SA.Clock.later(() => U.toast(SA.t('gentleTip')), 4500); }
    }
    const pct = Math.round(v * 100);
    p.querySelector('.calm-val').textContent = pct + '%';
    p.classList.toggle('low', v < C.step.calmFor3);
  };
  U.showSkip = function (on) { $('.skipbtn').classList.toggle('hidden', !on); };
  U.stepDone = function (stars, coins, stepStars) {
    renderDots(stepStars, stepStars.length);
    SA.Audio.star();
    const f = document.createElement('div'); f.className = 'float';
    f.textContent = '★'.repeat(stars) + (coins ? '  +' + coins : '');
    $('#floater').appendChild(f); SA.Clock.later(() => f.remove(), 1200);
    if (coins) { pulseCoins(); SA.Clock.later(() => SA.Audio.coin(), 250); }
  };

  // ---------- style shop ----------
  let styleCat = 'lips', styleSel = null, cats = C.styleCats, picsT = 0;
  U.openStyle = function (open, fromHud, onlyCats) {
    const el = $('#style'); $('#hud').classList.toggle('styling', !!open);
    if (!open) { el.classList.add('hidden'); SA.Clock.cancel(picsT); SA.Game.tryOn(null); syncFreeze(); return; }
    cats = onlyCats || C.styleCats;
    if (!cats.includes(styleCat)) styleCat = cats[0];
    styleSel = null;
    el.classList.remove('hidden');
    U.preview = Object.assign({}, SA.State.data.look);
    if (fromHud) { SA.Game.setPreviewLook(U.preview); SA.Game.tryOn(cats); }
    buildTabs(); buildItems();
    syncFreeze();
  };
  function buildTabs() {
    const w = $('.tabs'); w.innerHTML = ''; w.classList.toggle('hidden', cats.length < 2);
    cats.forEach(c => {
      const b = document.createElement('button'); b.className = 'tab' + (c === styleCat ? ' on' : '');
      b.textContent = SA.t('cat_' + c);
      b.onclick = () => { SA.Audio.click(); styleCat = c; styleSel = null; buildTabs(); buildItems(); $('.items').scrollTop = 0; };
      w.appendChild(b);
    });
  }
  const GOODS = { top: 1, acc: 1 }, WORN = { hairdo: 1, liner: 1, lashes: 1 }; // pictures of things / of the client wearing them
  function swatch(it) {
    if (WORN[it.cat]) return '<span class="sw live"></span>';
    if (!it.value) return '<span class="sw none">' + ico('none') + '</span>';
    if (GOODS[it.cat]) return '<span class="sw goods"></span>';
    if (it.cat === 'sticker') return '<span class="sw sticker ' + it.value + '">' + ({ hearts: ico('heart'), stars: ico('star'), freckles: '<i></i>' }[it.value]) + '</span>';
    return '<span class="sw paint" style="--c:' + it.value + '"></span>';
  }
  function buildItems() {
    const w = $('.items'), top = w.scrollTop, owned = SA.State.data.owned, jobs = [], ready = !GOODS[styleCat] || SA.Game.goodsLoaded();
    w.innerHTML = ''; w.classList.toggle('big', !!(GOODS[styleCat] || WORN[styleCat])); SA.Clock.cancel(picsT);
    C.style.filter(s => s.cat === styleCat).forEach(it => {
      const b = document.createElement('button');
      const has = owned.includes(it.id);
      b.className = 'item' + (U.preview[it.cat] === it.id ? ' sel' : '');
      b.innerHTML = swatch(it) + (has ? (SA.State.data.look[it.cat] === it.id ? '<span class="on-mark">' + ico('check') + '</span>' : '') : '<span class="price">' + ico('coin') + it.cost + '</span>');
      const live = b.querySelector('.live'), goods = b.querySelector('.goods');
      if (live) jobs.push([live, it]);
      if (goods && ready) goods.appendChild(SA.Game.goodsPic(it, 76)); else if (goods) goods.classList.add('wait');
      b.onclick = () => {
        SA.Audio.click();
        U.preview[it.cat] = it.id;
        if (has) { SA.State.data.look[it.cat] = it.id; SA.State.save(); styleSel = null; }
        else styleSel = it;
        SA.Game.setPreviewLook(U.preview);
        buildItems();
      };
      w.appendChild(b);
    });
    w.scrollTop = top;
    updateBuy(); SA.Game.aim();
    if (jobs.length) wearPics(jobs);
    if (!ready) { const f = w.firstChild; SA.Game.goodsReady().then(() => SA.Clock.active()).then(() => { if (f.isConnected) buildItems(); }, () => { if (f.isConnected) U.toast(SA.t('loadFail')); }); }
  }
  // Pictures of the client wearing each item, one per tick; hairstyles wait for their art.
  function wearPics(jobs) {
    const hair = styleCat === 'hairdo', look = Object.assign({}, U.preview), cat = styleCat, key = (it) => cat + it.id + SA.Game.lookKey(cat, look);
    const next = () => {
      const j = jobs.shift(); if (!j) return;
      const id = key(j[1]); let c = wornPics.get(id);
      if (!c) { c = SA.Game.lookThumb(Object.assign({}, look, { [cat]: j[1].id }), 76, cat); wornPics.set(id, c); if (wornPics.size > 40) wornPics.delete(wornPics.keys().next().value); }
      j[0].appendChild(c); j[0].classList.remove('wait');
      if (jobs.length) { if (wornPics.has(key(jobs[0][1]))) next(); else picsT = SA.Clock.later(next, 12); }
    };
    if (!hair || SA.Game.hairLoaded()) { next(); return; }
    jobs.forEach(j => j[0].classList.add('wait'));
    const w = $('.items').firstChild;
    SA.Game.hairReady().then(() => SA.Clock.active()).then(() => { if (w.isConnected) next(); }, () => { if (w.isConnected) U.toast(SA.t('loadFail')); });
  }
  const wornPics = new Map();
  function updateBuy() {
    const b = $('#style [data-act=buy]');
    if (!styleSel) { b.classList.add('hidden'); $('#style [data-act=adCoins]').classList.add('hidden'); return; }
    b.classList.remove('hidden');
    b.innerHTML = ico('coin') + '<b>' + styleSel.cost + ' · ' + SA.t('buy') + '</b>';
    b.disabled = SA.State.data.coins < styleSel.cost;
    const ac = $('#style [data-act=adCoins]'); ac.classList.toggle('hidden', !b.disabled || !SA.SDK.rewardedReady()); ac.innerHTML = adBtn(SA.t('getFree'));
  }
  // says what happens and what the player gets
  function adBtn(label) { return ico('ad') + '<b>' + SA.t('watchAd') + ': ' + label + '</b>'; }
  // rewarded ad wrapper for UI: opt-in only, a failed/skipped ad just tells the player and changes nothing
  async function watchAd(id, onReward) {
    if (SA.SDK.adBusy) return;
    const ok = await SA.SDK.rewarded(id);
    if (ok) onReward(); else U.toast(SA.t('adFail'));
  }
  // short of coins: get the selected item for a rewarded ad
  function adItem() {
    const it = styleSel; if (!it) return;
    watchAd('item', () => {
      if (!SA.State.data.owned.includes(it.id)) SA.State.data.owned.push(it.id);
      SA.State.data.look[it.cat] = it.id; SA.State.save(true); SA.Audio.coin();
      if (styleSel === it) styleSel = null;
      if (!$('#style').classList.contains('hidden')) buildItems();
    });
  }
  function buyStyle() {
    if (!styleSel) return;
    if (!SA.State.spend(styleSel.cost)) { SA.Audio.deny(); U.toast(SA.t('needCoins', { n: styleSel.cost - SA.State.data.coins })); return; }
    SA.State.data.owned.push(styleSel.id);
    SA.State.data.look[styleSel.cat] = styleSel.id;
    SA.State.save(true); SA.Audio.coin();
    styleSel = null; buildItems();
  }
  function closeStyle() {
    // drop un-bought previews
    SA.Game.setPreviewLook(null);
    if (SA.Game.inStyleStep()) SA.Game.styleDone();
    else U.openStyle(false);
  }

  // ---------- finale ----------
  let finData = null;
  U.showFinale = function (d) {
    finData = d;
    $('#baBefore').innerHTML = ''; $('#baBefore').appendChild(d.before);
    $('#baAfter').innerHTML = ''; $('#baAfter').appendChild(d.after);
    let s = ''; for (let k = 0; k < 3; k++) s += ico('star', k < d.stars ? 'on' : '');
    $('.big-stars').innerHTML = s;
    $('#finCoins').textContent = '+' + d.coins;
    const ad2 = $('[data-act=adDouble]'); ad2.classList.toggle('hidden', !(d.coins > 0) || !SA.SDK.rewardedReady()); ad2.disabled = false;
    ad2.innerHTML = adBtn(SA.t('adDouble', { n: d.coins }));
    const last = !C.levels.find(l => l.id === d.levelId + 1);
    $('[data-act=next]').classList.toggle('hidden', last);
    $('.finale-end').classList.toggle('hidden', !last);
    U.refreshCoins();
    // shown after the confetti; skipped if the player already left the level
    SA.Clock.later(() => { if (finData === d && U.screen === 'hud' && SA.Game.phase === 'finale' && SA.Game.levelId() === d.levelId) $('#finale').classList.remove('hidden'); }, 900);
  };
  function adDouble() {
    const d = finData, b = $('[data-act=adDouble]'); if (!d || b.disabled) return;
    b.disabled = true;
    SA.SDK.rewarded('double').then(ok => {
      if (finData !== d) return;
      if (!ok) { b.disabled = false; U.toast(SA.t('adFail')); return; }
      SA.State.addCoins(d.coins); SA.State.save(true); SA.Audio.levelDone(); pulseCoins();
      $('#finCoins').textContent = '+' + d.coins * 2; b.classList.add('hidden');
    });
  }
  // interstitial only at a natural break: leaving a finished level, as often as the platform wants it
  let finCount = 0;
  function breakAd(go) {
    if (++finCount % SA.SDK.adEvery !== 0 || !SA.SDK.hosted()) { go(); return; }
    SA.SDK.interstitial().then(go, go);
  }
  function finaleNext() {
    const L = C.levels.find(l => l.id === finData.levelId + 1);
    if (!L) { U.showMenu(); return; }
    if (SA.State.level(L.id).unlocked) { U.startLevel(L.id); return; }
    $('#finale').classList.add('hidden');
    if (!tryUnlock(L, null, () => U.startLevel(L.id))) U.showMenu();
  }

  // ---------- pause & settings ----------
  U.openPause = function () {
    if (U.screen !== 'hud' || U.isModalOpen()) return;
    SA.Audio.click();
    SA.SDK.event('level_paused', SA.Game.levelId());
    const body = document.createElement('div'), m = document.createElement('button');
    m.className = 'ibtn small'; m.dataset.act = 'mute'; body.appendChild(m);
    U.modal(SA.t('paused'), body, [
      { label: SA.t('menu'), onClick: () => U.showMenu() },
      { label: SA.t('restart'), onClick: () => SA.Game.restart() },
      { label: SA.t('resume'), primary: true },
    ], () => SA.SDK.event('level_resumed', SA.Game.levelId()));
    U.paintMute();
  };
  U.paintMute = function () {
    const off = SA.State.data.settings.mute;
    $$('[data-act=mute]').forEach(b => { b.innerHTML = ico(off ? 'soundOff' : 'soundOn'); b.setAttribute('aria-label', SA.t('sound')); b.setAttribute('aria-pressed', String(!off)); });
  };
  function toggleMute() { const S = SA.State.data.settings; S.mute = !S.mute; SA.Audio.setMuted(S.mute); U.paintMute(); SA.State.save(); SA.Audio.click(); }
  U.openSettings = function () {
    const S = SA.State.data.settings, body = document.createElement('div');
    const row = (label, get, toggle) => {
      const r = document.createElement('div'); r.className = 'setrow';
      const l = document.createElement('span'); l.textContent = label;
      const b = document.createElement('button'); b.className = 'toggle';
      const paint = () => { const v = get(); b.classList.toggle('on', v === true); b.textContent = typeof v === 'string' ? v : SA.t(v ? 'on' : 'off'); };
      b.onclick = () => { SA.Audio.click(); toggle(); paint(); };
      paint(); r.append(l, b); body.appendChild(r);
    };
    const slider = (label, key, apply) => {
      const r = document.createElement('label'); r.className = 'setrow';
      const l = document.createElement('span'); l.textContent = label;
      const i = document.createElement('input'); i.type = 'range'; i.min = 0; i.max = 100; i.step = 5; i.className = 'vol';
      i.value = Math.round(S[key] * 100); i.setAttribute('aria-label', label);
      const fill = () => i.style.setProperty('--v', i.value + '%'); fill();
      i.oninput = () => { S[key] = i.value / 100; fill(); apply(S[key]); if (S.mute && +i.value) toggleMute(); }; // moving a slider up means the player wants to hear it
      i.onchange = () => { SA.State.save(); SA.Audio.click(); };
      r.append(l, i); body.appendChild(r);
    };
    slider(SA.t('sfxVol'), 'sfx', v => SA.Audio.setSfx(v));
    slider(SA.t('musicVol'), 'music', v => SA.Audio.setMusic(v));
    const Q = ['low', 'mid', 'high'];
    row(SA.t('graphics'), () => SA.t('gfx_' + S.gfx), () => { S.gfx = Q[(Q.indexOf(S.gfx) + 1) % Q.length]; SA.applyGfx(); SA.State.save(); });
    row(SA.t('toolOffset'), () => S.offset, () => { S.offset = !S.offset; SA.State.save(); });
    if (!SA.SDK.hosted()) row(SA.t('language'), () => SA.lang.toUpperCase(), () => {
      const langs = Object.keys(SA.I18N); SA.lang = langs[(langs.indexOf(SA.lang) + 1) % langs.length];
      SA.SDK.devLang(SA.lang); U.applyTexts(); if (U.screen === 'menu') buildCards();
      $('.modal-title').textContent = SA.t('settings');
    });
    const cr = document.createElement('div'); cr.className = 'credits'; cr.textContent = SA.t('credits'); body.appendChild(cr);
    U.modal(SA.t('settings'), body, [{ label: SA.t('close'), primary: true }]);
  };
  // Esc closes whatever sits on top; never preventDefault (Playables rule)
  U.escape = function () {
    if (!$('#modal').classList.contains('hidden')) U.closeModal();
    else if (!$('#style').classList.contains('hidden')) closeStyle();
    else if (!$('#finale').classList.contains('hidden')) { $('#finale').classList.add('hidden'); U.showMenu(); }
    else U.openPause();
  };

  // ---------- chest ----------
  U.tickChest = function (dt) {
    const show = SA.State.anyLevelDone();
    $$('.chest').forEach(c => c.classList.toggle('hidden', !show));
    if (!show) return;
    const d = SA.State.data;
    if (d.chest > 0) d.chest = Math.max(0, d.chest - dt);
    const ready = d.chest <= 0;
    const s = Math.ceil(d.chest), lbl = ready ? SA.t('claim') : Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    $$('.chest').forEach(c => { c.classList.toggle('ready', ready); c.querySelector('.chest-lbl').textContent = lbl; });
  };
  function claimChest() {
    const d = SA.State.data, E = C.economy;
    if (d.chest > 0) {
      SA.Audio.click();
      U.modal(SA.t('chestTitle'), SA.t(SA.SDK.rewardedReady() ? 'chestAdText' : 'chestWait'), [
        { label: SA.t(SA.SDK.rewardedReady() ? 'later' : 'close') },
        { html: adBtn(SA.t('openNow')), buy: true, ad: true, onClick: () => watchAd('chest', () => { d.chest = 0; claimChest(); }) },
      ]);
      return;
    }
    const n = E.chestReward[0] + Math.floor(Math.random() * (E.chestReward[1] - E.chestReward[0] + 1));
    d.chest = E.chestInterval;
    SA.State.addCoins(n); SA.State.save(true);
    SA.Audio.levelDone(); pulseCoins();
    U.modal(SA.t('chestTitle'), SA.t('chestText', { n }), [{ label: SA.t('ok'), primary: true }]);
  }

  // ---------- wiring ----------
  U.init = function () {
    installIcons(); setBtnIcons(); U.paintMute(); U.applyTexts();
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      SA.Audio.unlock();
      const a = b.dataset.act;
      switch (a) {
        case 'play': SA.Audio.click(); U.startLevel(SA.State.nextPlayable()); break;
        case 'settings': SA.Audio.click(); U.openSettings(); break;
        case 'mute': toggleMute(); break;
        case 'pause': U.openPause(); break;
        case 'back': SA.Audio.click(); U.showMenu(); break;
        case 'help': SA.Audio.click(); U.toast($('.step-hint').textContent); break;
        case 'skip': SA.Audio.click(); askSkip(); break;
        case 'style': SA.Audio.click(); U.openStyle(true, true); break;
        case 'styleDone': SA.Audio.click(); closeStyle(); break;
        case 'buy': buyStyle(); break;
        case 'chest': claimChest(); break;
        case 'prevset': SA.Audio.click(); setPage(page - 1); buildCards(); break;
        case 'nextset': SA.Audio.click(); setPage(page + 1); buildCards(); break;
        case 'next': SA.Audio.click(); breakAd(finaleNext); break;
        case 'adDouble': SA.Audio.click(); adDouble(); break;
        case 'adCoins': SA.Audio.click(); adItem(); break;
        case 'replay': SA.Audio.click(); breakAd(() => U.startLevel(finData.levelId)); break;
        case 'menu': SA.Audio.click(); $('#finale').classList.add('hidden'); if (U.screen === 'hud' && SA.Game.phase === 'finale') breakAd(U.showMenu); else U.showMenu(); break;
      }
    });
  };
  function askSkip() {
    if (!SA.Game.canSkip()) return;
    const cost = C.step.skipCost;
    U.modal(SA.t('skipTitle'), SA.t('skipText', { n: cost }), [
      { label: SA.t('cancel') },
      { html: adBtn(SA.t('skipFree')), buy: true, ad: true, onClick: () => watchAd('skip', () => { if (SA.Game.canSkip()) SA.Game.skip(); }) },
      { html: ico('coin') + '<b>' + cost + '</b>', primary: true, onClick: () => {
        if (!SA.State.spend(cost)) { SA.Audio.deny(); U.toast(SA.t('needCoins', { n: cost - SA.State.data.coins })); return; }
        SA.Game.skip();
      } },
    ]);
  }

  U.setLoad = function (p) { SA.SDK.progress(p); $('#loadfill').style.width = Math.round(p * 100) + '%'; };
  U.show = show;
  return U;
})();
