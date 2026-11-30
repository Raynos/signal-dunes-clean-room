// The trailer's shots, as data. Copy to tools/media/trailer/shots.js. Runs in
// the page after runner.js, the adapter and trailer/capture.js
// (trailer/shoot.mjs); its shot names are also read by node.
//
// A shot: { name, hour, weather, seed, dur (seconds recorded), hud (show the
// HUD), setup(M, A, T, c) (staged, not recorded), action(M, A, T, c) (runs
// while recording), after(M, A, T, c) }. T.pick(l, p) picks the landscape or
// the portrait value, since every shot is recorded in both. Record a little
// more than the edit needs (trailer/cuts.json takes frames from `in`).
(() => {
  const T = window.TRAILER;
  T.shots.push(
    { name: 'establish', hour: 9.5, dur: 3.5, async setup(M, A, T, c) {
      A.clear();
      A.place(0, 0, 0);
      M.cam({ yaw: Math.PI, pitch: 0.2, zoom: T.pick(1.4, 1.2) });
      await M.secs(0.2);
    }, async action(M, A, T, c) { /* a slow camera move */ } },
  );
})();
