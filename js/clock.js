window.SA = window.SA || {};

// Timers that stop with the game: YouTube's onPause freezes them, onResume lets them run the time they had left.
SA.Clock = (function () {
  const timers = new Map();
  let seq = 0, stopped = false, waiting = [];
  function arm(id, t) {
    t.at = performance.now();
    t.h = setTimeout(() => { timers.delete(id); t.fn(); }, t.left);
  }
  return {
    later(fn, ms) { const id = ++seq, t = { fn, left: ms, at: 0, h: 0 }; timers.set(id, t); if (!stopped) arm(id, t); return id; },
    cancel(id) { const t = timers.get(id); if (t) { clearTimeout(t.h); timers.delete(id); } },
    wait(ms) { return new Promise(res => this.later(res, ms)); },
    // resolves at once while the game runs, otherwise after onResume
    active() { return stopped ? new Promise(res => waiting.push(res)) : Promise.resolve(); },
    stop() {
      if (stopped) return;
      stopped = true;
      timers.forEach(t => { clearTimeout(t.h); t.left = Math.max(0, t.left - (performance.now() - t.at)); });
    },
    start() {
      if (!stopped) return;
      stopped = false;
      timers.forEach((t, id) => arm(id, t));
      const w = waiting; waiting = []; w.forEach(res => res());
    },
  };
})();
