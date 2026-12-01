// The trailer's shots, as data, recorded in landscape and portrait. Runs in the
// page after runner.js, the adapter and trailer/capture.js (trailer/shoot.mjs).
// Each shot is staged in setup (not recorded), then action runs while `dur`
// seconds are recorded. Only the canvas is recorded, so the HUD is never in a
// frame. Staging is the same as the stills (tools/media/shots.js): the story
// stepped by script, spawned foes, the hero kept alive, held lenses. Moods
// stand in for hours (the game has no clock).
//
// A shot: { name, hour, weather, seed, dur, setup(M, A, T, c), action(M, A, T, c), after(M, A, T, c) }.
// T.pick(l, p) picks the landscape or the portrait value.
(() => {
  const T = window.TRAILER;
  const ease = (k) => k * k * (3 - 2 * k);
  const lerp3 = (a, b, e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  /** a held lens moving from p0 to p1 over secs, looking from a0 to a1 (absolute metres) */
  const move = (M, p0, p1, a0, a1, secs, fov) => {
    const n = Math.max(1, Math.round(secs * 60));
    let f = 0, g = 0;
    M.cam({ pos: () => lerp3(p0, p1, ease(Math.min(1, f++ / n))), at: () => lerp3(a0, a1, ease(Math.min(1, g++ / n))), fov });
  };
  const hy = (A, x, z) => A.g.terrain.heightAt(x, z);
  const hits = async (M, A, n, gap = 14) => { for (let i = 0; i < n; i++) { await A.tap('attack', M); await M.frames(gap); } };
  /** the hero at (x, z) facing (tx, tz), kept alive, with foes [kind, ahead, side, opts] */
  const fight = async (M, A, x, z, tx, tz, foes, o = {}) => {
    A.clear(); A.god(true);
    const yaw = A.face(x, z, tx, tz), fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    A.place(x, z, yaw, o.y ?? null);
    for (const [kind, ahead, side, fo = {}] of foes) {
      const ex = x + fx * ahead + rx * side, ez = z + fz * ahead + rz * side;
      const e = A.spawn(kind, ex, ez, { aggro: true, ...fo });
      if (e) e.yaw = A.face(ex, ez, x, z);
    }
    M.cam({ yaw: yaw + (o.turn ?? 0.4), pitch: o.pitch ?? -0.1, zoom: T.pick(o.zoom ?? 1.1, (o.zoom ?? 1.1) * 1.2) });
    await M.secs(o.settle ?? 0.4);
  };

  T.shots.push(
    // the Salt Road crests the saddle and the mountain fills the sky
    { name: 'first-sight', hour: 'dawn', dur: 4.5, async setup(M, A) {
      A.story('main_01_dead_air:first_sight'); A.clear();
      A.place(20, 186, A.face(20, 186, 138, -178));
      const y = hy(A, 20, 196);
      move(M, [16, y + 3, 200], [20, y + 7, 192], [80, 40, 0], [138, 70, -178], 4.8, T.pick(50, 62));
      A.stick({ x: 0, y: 1 });
      await M.secs(0.2);
    } },
    // Lastwater from the air, drifting in
    { name: 'lastwater', dur: 4.5, async setup(M, A) {
      A.story('main_02_lastwater'); A.clear(); A.place(-8, 30, 0);
      move(M, [80, 75, 95], [45, 50, 60], [-10, 0, 10], [-12, -4, 12], 4.8, T.pick(45, 60));
      await M.secs(0.2);
    } },
    // Patience at the gallop on the Bone Road
    { name: 'camel', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.clear(); A.g.cheat.mounts();
      const yaw = A.face(-78, 12, -160, 30);
      A.place(-78, 12, yaw);
      const C = A.g.camels, c = C.owned;
      c.placeAt(-78 + Math.cos(yaw) * 1.6, 12 - Math.sin(yaw) * 1.6, yaw);
      await M.frames(2); C.startMount(c); await M.secs(1);
      A.stick({ x: 0, y: 1 }); A.hold('dash', true); await M.secs(1.2);
      M.cam({ yaw: yaw + 0.9, pitch: -0.06, zoom: T.pick(1.3, 1.5) });
      await M.secs(0.3);
    }, async after(M, A) { A.hold('dash', false); A.stick(null); } },
    // down the Razor's slip face
    { name: 'slide', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.clear();
      const yaw = A.face(-164, 135, -128, 146);
      A.place(-164, 135, yaw);
      M.cam({ yaw: yaw + 0.35, pitch: -0.22, zoom: T.pick(1.2, 1.4) });
      A.stick({ x: 0, y: 1 }); await M.frames(20); A.hold('slide', true);
      await M.secs(0.3);
    }, async after(M, A) { A.hold('slide', false); A.stick(null); } },
    // the Singer: hooked and ridden across the Erg
    { name: 'singer', dur: 4.5, async setup(M, A) {
      A.story('main_05_undertow:ride'); A.clear(); A.g.cheat.mounts(); A.god(true);
      const S = A.g.singer; S.rideable = true;
      A.place(-150, 60, 0); S.callTo(-150, 60);
      let r = '';
      for (let i = 0; i < 160 && r !== 'hooked'; i++) { await M.frames(15); r = S.tryHook(A.g.motor.pos); }
      for (let i = 0; i < 60 && S.mode !== 'riding'; i++) await M.frames(15);
      if (S.mode !== 'riding') T.note('singer not ridden: ' + S.mode);
      M.cam({ yaw: A.g.cam.yaw + 1.1, pitch: -0.16, zoom: T.pick(2.3, 2.6) });
      A.stick({ x: 0.4, y: 1 });
      await M.secs(0.6);
    }, async after(M, A) { A.stick(null); } },
    // the whip pulls the hero up Farseer Rock
    { name: 'grapple', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.clear();
      const yaw = A.face(56, -50, 56, -66);
      A.place(56, -50, yaw);
      M.cam({ yaw: yaw + 0.6, pitch: 0.45, zoom: 1.6 });
      await M.secs(0.6);
    }, async action(M, A) { await M.secs(0.6); await A.tap('alt', M, 2); } },
    // a scimitar fight with a jackal pack
    { name: 'fight', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.level(10, true);
      await fight(M, A, -130, 60, -130, 50, [['jackal', 3, 0.3, { level: 9 }], ['jackal', 4.5, -1.6, { level: 9 }], ['jackal', 5, 1.8, { level: 9 }]]);
    }, async action(M, A) { await hits(M, A, 3, 13); await A.tap('skill1', M); await M.secs(1); await hits(M, A, 2, 13); } },
    // a caravan crosses the open sand
    { name: 'caravan', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.clear();
      const m = A.g.caravans.list[0].members[0];
      const px = m.x + Math.cos(m.yaw) * 16, pz = m.z - Math.sin(m.yaw) * 16;
      A.place(px + 3, pz + 3, 0);
      move(M, [px, hy(A, px, pz) + 2.5, pz], [px - Math.sin(m.yaw) * 4, hy(A, px, pz) + 3.5, pz - Math.cos(m.yaw) * 4], [m.x, hy(A, m.x, m.z) + 1.5, m.z], [m.x - Math.sin(m.yaw) * 6, hy(A, m.x, m.z) + 1.5, m.z - Math.cos(m.yaw) * 6], 4.8, T.pick(50, 62));
      await M.secs(0.2);
    } },
    // a sandstorm swallows Lastwater
    { name: 'sandstorm', dur: 4.5, async setup(M, A) {
      A.story('main_04_bones'); A.clear(); A.place(-6, 40, 0);
      const y = hy(A, -4, 38);
      move(M, [-4, y + 3, 38], [-8, y + 3.5, 34], [-26, y + 4, 14], [-28, y + 5, 12], 4.8, T.pick(55, 66));
      await M.secs(0.2);
    }, async action(M, A) {
      for (let i = 0; i <= 54; i++) { A._weather = { kind: 'storm', intensity: Math.min(1, i / 40) }; await M.frames(5); }
    } },
    // the Cantor in his chamber
    { name: 'cantor', dur: 4.5, async setup(M, A) {
      A.story('main_08_undercroft:heart'); A.level(12, true); A.clear(); A.god(true);
      const yaw = A.face(66, 158, 66, 172);
      A.place(66, 158, yaw, -85.9);
      M.cam({ yaw: yaw + 0.25, pitch: 0.05, zoom: T.pick(1.2, 1.4) });
      A.stick({ x: 0, y: 1 }); await M.secs(1.8); A.stick(null);
    }, async action(M, A) { await hits(M, A, 4, 14); await A.tap('dash', M); } },
    // the mountain stands up and walks
    { name: 'uzur', hour: 'boss', dur: 4.5, async setup(M, A) {
      A.story('main_10_long_signal:legs'); A.level(15, true);
      const U = A.g.uzur; U.startFight();
      await M.until(() => U.state === 'fight', 60 * 40); await M.secs(4);
      const x = U.root.x, z = U.root.z, hx = x - 50, hz = z + 140, yaw = A.face(hx, hz, x, z);
      A.god(true); A.place(hx, hz, yaw);
      const y = A.g.motor.pos.y;
      move(M, [hx + Math.sin(yaw) * 18, y + 4, hz + Math.cos(yaw) * 18], [hx + Math.sin(yaw) * 10, y + 3, hz + Math.cos(yaw) * 10], [x, 50, z], [x, 60, z], 4.8, T.pick(55, 66));
      await M.secs(0.2);
    } },
  );
})();
