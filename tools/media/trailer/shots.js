// The trailer's shots, as data, recorded in landscape and portrait. Runs in the
// page after runner.js, the adapter and trailer/capture.js (trailer/shoot.mjs).
// Each shot is staged in setup (not recorded), then action runs while `dur`
// seconds are recorded. Only the canvas is recorded, so the HUD is never in a
// frame. Staging is the same as the stills (tools/media/shots.js): the story
// stepped by script, spawned foes, the hero kept alive, held lenses. Moods
// pin the sky (the game's own 36-minute day would drift through a shot).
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
      M.cam({ yaw: yaw + 0.2, pitch: 0.05, zoom: T.pick(1.2, 1.4) });
      await M.secs(1);
    }, async action(M, A) { await hits(M, A, 4, 14); await A.tap('dash', M); } },
    // the mountain stands up and walks
    { name: 'uzur', hour: 'boss', dur: 4.5, async setup(M, A) {
      A.story('main_10_long_signal:legs'); A.level(15, true);
      const U = A.g.uzur; U.startFight();
      await M.until(() => U.state === 'fight', 60 * 40); await M.secs(4);
      const x = U.root.x, z = U.root.z, hx = x - 150, hz = z + 50, yaw = A.face(hx, hz, x, z);
      A.god(true); A.place(hx, hz, yaw);
      const y = A.g.motor.pos.y;
      move(M, [hx + Math.sin(yaw) * 18, y + 4, hz + Math.cos(yaw) * 18], [hx + Math.sin(yaw) * 10, y + 3, hz + Math.cos(yaw) * 10], [x, 50, z], [x, 60, z], 4.8, T.pick(55, 66));
      await M.secs(0.2);
    } },
  );
})();

// =====================================================================
// The polished 30 s trailer (cuts.json `trailer-30`; the storyboard is
// docs/media/trailer/TRAILER-30.md). Every name starts `t30-`. What these
// shots keep to, that the older ones above did not:
//   - the hero, when the subject, is seen from the front or three-quarter
//     (heroCam's `az` is the lens's bearing from the hero's own facing: 0 is
//     dead ahead, so the lens sees the face); runs, rides and slides lead or
//     flank, never chase;
//   - the world's HUD is off (A.clean: no ground warnings, dive marks or
//     aim lines; plates and numbers are page markup, never in a frame);
//   - every lens moves, on a glide already under way at any cut.
(() => {
  const T = window.TRAILER, H = window.__media;
  const lerp3 = (a, b, e) => [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e];
  /** half linear, half smoothstep: moving at any frame a cut takes, settling only at the very ends */
  const glide = (k) => 0.55 * k + 0.45 * k * k * (3 - 2 * k);
  const k01 = (f0, secs) => Math.max(0, Math.min(1, (H.frame - f0) / Math.max(1, secs * 60)));
  const val = (x, e) => (Array.isArray(x) ? x[0] + (x[1] - x[0]) * e : x);
  // this game's yaw: 0 faces -z; forward (-sin, -cos), right (cos, -sin)
  const fwd = (y) => [-Math.sin(y), -Math.cos(y)];
  const rgt = (y) => [Math.cos(y), -Math.sin(y)];
  const hy = (A, x, z) => A.g.terrain.heightAt(x, z);

  /** run fn every frame of the shot (staging and recording) */
  const every = (fn) => { const prev = T.pre; T.pre = () => { if (prev) prev(); fn(); }; };

  /** a fixed lens from p0 to p1 looking from a0 to a1 over secs; with rel, each y is metres over the ground there */
  const move = (M, A, p0, p1, a0, a1, secs, fov, rel = false) => {
    const up = (p) => (rel ? [p[0], hy(A, p[0], p[2]) + p[1], p[2]] : p);
    const P0 = up(p0), P1 = up(p1), T0 = up(a0), T1 = up(a1), f0 = H.frame;
    M.cam({ pos: () => lerp3(P0, P1, glide(k01(f0, secs))), at: () => lerp3(T0, T1, glide(k01(f0, secs))), fov });
  };

  /**
   * A lens set by the hero (B7). `az` is the lens's bearing from the facing (0 dead ahead: the face; +PI/2 the
   * hero's right; PI behind), `d` metres out, `h` up from the feet; it looks at a point `ahead` metres along the
   * facing, `side` to the right, `lookUp` up. Any of az, d, h, ahead, side, lookUp may be [from, to], glided over
   * `secs`. The heading is o.yaw, or the hero's facing at the call; o.followYaw turns with o.ofYaw() (or the hero).
   * o.follow rides along with the hero (or o.of(), a mount), smoothed by o.k; else the lens stays where they stood.
   */
  const heroCam = (M, A, o = {}) => {
    const g = A.g, f0 = H.frame, secs = o.secs ?? 4;
    const src = () => (o.of ? o.of() : g.motor.pos);
    const s0 = src(), fixed = [s0.x, s0.y, s0.z];
    let yaw = o.yaw ?? g.motor.yaw, base = null, last = -1, pos = null, at = null;
    const tick = () => {
      if (H.frame === last) return;
      last = H.frame;
      const e = glide(k01(f0, secs)), s = src();
      if (o.followYaw) { const want = o.ofYaw ? o.ofYaw() : g.motor.yaw; yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (o.ky ?? 0.08); }
      const q = o.follow ? [s.x, s.y, s.z] : fixed;
      base = base && o.follow ? lerp3(base, q, o.k ?? 0.25) : q;
      const [fx, fz] = fwd(yaw), [rx, rz] = rgt(yaw);
      const az = val(o.az ?? 0.6, e), d = val(o.d ?? 6, e), h = val(o.h ?? 1.6, e), ah = val(o.ahead ?? 0, e), lu = val(o.lookUp ?? 1.2, e), sd = val(o.side ?? 0, e);
      const dx = fx * Math.cos(az) + rx * Math.sin(az), dz = fz * Math.cos(az) + rz * Math.sin(az);
      pos = [base[0] + dx * d, base[1] + h, base[2] + dz * d];
      if (o.flatH !== undefined) pos[1] = hy(A, pos[0], pos[2]) + val(o.flatH, e);
      if (o.minUp !== undefined) pos[1] = Math.max(pos[1], hy(A, pos[0], pos[2]) + o.minUp);
      at = [base[0] + fx * ah + rx * sd, base[1] + lu, base[2] + fz * ah + rz * sd];
    };
    M.cam({ pos: () => { tick(); return pos; }, at: () => { tick(); return at; }, fov: o.fov ?? 50 });
  };
  /** a lens circling centre c [x, y, z] from bearing a0 to a1 (radians, 0 north of it), radius r0 to r1, height h0 to h1 over c */
  const orbit = (M, A, c, r0, r1, a0, a1, h0, h1, secs, fov, at = c) => {
    const f0 = H.frame;
    M.cam({ pos: () => { const e = glide(k01(f0, secs)), a = a0 + (a1 - a0) * e, r = r0 + (r1 - r0) * e; return [c[0] - Math.sin(a) * r, c[1] + h0 + (h1 - h0) * e, c[2] - Math.cos(a) * r]; }, at: () => at, fov });
  };
  /** hold the hero's facing at yaw, every frame (the game turns the hero only when they act) */
  const face = (A, yaw) => { const m = A.g.motor; m.yaw = yaw; every(() => { m.yaw = yaw; }); };
  /** run (or ride, or slide) the hero along heading yaw: the stick forward and the rig's yaw on the heading every frame */
  const run = (A, yaw, stick = { x: 0, y: 1 }) => {
    const cam = A.g.cam;
    cam.yaw = yaw;
    every(() => { cam.yaw = yaw; });
    A.stick(stick);
  };
  const hits = async (M, A, n, gap = 14, act = 'attack') => { for (let i = 0; i < n; i++) { await A.tap(act, M); await M.frames(gap); } };
  /** staged foes last the shot: hit, flinching and fighting back, but never dead before the cut */
  const tough = (foes, k = 8) => { for (const e of foes) if (e) { e.maxHp *= k; e.hp = e.maxHp; } };
  /** the hero at (x, z) facing (tx, tz), kept alive, with foes [kind, ahead, side, opts] in the hero's frame */
  const fight = (A, x, z, tx, tz, foes, o = {}) => {
    A.clear(); A.god(true);
    const yaw = A.face(x, z, tx, tz), [fx, fz] = fwd(yaw), [rx, rz] = rgt(yaw);
    A.place(x, z, yaw, o.y ?? null);
    const out = [];
    for (const [kind, ahead, side, fo = {}] of foes) {
      const ex = x + fx * ahead + rx * side, ez = z + fz * ahead + rz * side;
      const e = A.spawn(kind, ex, ez, { aggro: true, ...fo });
      if (e) { e.yaw = A.face(ex, ez, x, z); out.push(e); }
    }
    return { yaw, foes: out };
  };
  /** the weapon in the hero's right hand, fist and point, in the world */
  const blade = (A) => {
    const R = A.g.playerRig, at = (o) => { o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements; return [e[12], e[13], e[14]]; };
    return [at(R.handR), at(R.tipR)];
  };
  /**
   * The blow lands when the blade does. The game strikes everything in the move's reach at one point of the swing;
   * here each foe is struck on the frame the blade itself is within `r` of their body, with the flash at that
   * point, and the blade rests there for `stop` ticks. A swing that never meets them strikes nothing.
   */
  const contact = (A, foes, { r = 0.4, stop = 4, log = [] } = {}) => {
    const cb = A.g.combat, tick = cb.doTick.bind(cb), test = cb.shapeTest, strike = cb.strike;
    let last = 9, done = new Set(), prev = null, rest = 0, held = 0;
    cb.doTick = () => {};
    every(() => {
      const a = cb.act, now = blade(A), was = prev || now; prev = now;
      if (!cb.acting || !a.step) { last = 9; rest = 0; return; }
      if (a.t < last - 0.03) done = new Set();
      last = a.t;
      if (rest > 0) { rest--; a.t = held; return; }
      if (a.t < a.windup * 0.8 || a.t > a.windup + a.active + 0.12) return;
      for (const e of foes) {
        if (!e.alive || done.has(e)) continue;
        let near = 9, pt = null;
        for (let j = 0; j <= 3; j++) for (let i = 3; i <= 10; i++) {
          const q = lerp3(lerp3(was[0], was[1], i / 10), lerp3(now[0], now[1], i / 10), j / 3), up = q[1] - e.pos.y;
          const d = Math.hypot(Math.max(0, Math.hypot(q[0] - e.pos.x, q[2] - e.pos.z) - (o_r(e))), up < 0.2 ? 0.2 - up : up > e.height ? up - e.height : 0);
          if (d < near) { near = d; pt = q; }
        }
        if (near > r) continue;
        done.add(e);
        cb.shapeTest = () => [e];
        cb.strike = (t, o) => { if (o.point) o.point.set(pt[0], pt[1], pt[2]); return strike.call(cb, t, o); };
        const n = a.hits, k = a.ticks; a.hits = 1; a.ticks = 0; // one contact carries the whole move's weight
        try { tick(); } finally { cb.shapeTest = test; cb.strike = strike; a.hits = n; a.ticks = k; }
        rest = stop; held = a.t; log.push(H.frame);
      }
    });
  };
  /** how far out a body's skin is from its middle, a little inside the ring it is fought by */
  const o_r = (e) => Math.max(0.1, e.radius * 0.6);
  /** foes held where they were stood, facing the hero, until the first blow lands on each; `meek`: they never wind up a blow */
  const stand = (A, foes, meek = false) => {
    const m = A.g.motor, at = foes.map((e) => [e.pos.x, e.pos.z, e.hp]);
    every(() => foes.forEach((e, i) => {
      if (meek && e.alive) e.interruptAttack();
      if (!e.alive || e.hp < at[i][2]) return;
      e.pos.x = at[i][0]; e.pos.z = at[i][1]; e.yaw = A.face(e.pos.x, e.pos.z, m.pos.x, m.pos.z);
    }));
  };
  /** every t30 shot: the world's HUD off first */
  const S = (o) => ({ ...o, async setup(M, A, T2, c) {
    if (A.clean) A.clean(true);
    // `herd: false`: no wild camels ambling through a staged frame
    if (o.herd === false) every(() => { for (const w of A.g.camels.list) if (w.role === 'herd' && w.root) w.root.visible = false; });
    await o.setup(M, A, T2, c); A.hideClutter();
  } });

  /** a lens moving from p0 to p1 (absolute) that keeps a live target in view: at = target() + up, smoothed by k */
  const watch = (M, p0, p1, target, up, secs, fov, k = 0.2) => {
    const f0 = H.frame;
    let b = null, last = -1;
    const at = () => { if (H.frame !== last) { last = H.frame; const t = target(); const q = [t.x, t.y + up, t.z]; b = b ? lerp3(b, q, k) : q; } return b; };
    M.cam({ pos: () => lerp3(p0, p1, glide(k01(f0, secs))), at, fov });
  };
  /** the weapon `id` in hand (melee stance) */
  const arm = (A, id) => { const r = A.g.rpg; if (!r.hasItem(id)) r.addItem(id); r.equip(id); };
  /** the heading of the hero's velocity, or their facing when still */
  const heading = (A) => { const v = A.g.motor.vel; return Math.hypot(v.x, v.z) > 1 ? Math.atan2(-v.x, -v.z) : A.g.motor.yaw; };

  /** sand thrown up at (x, z), on the ground there */
  const sand = (A, x, z, scale, kind = 'sand_burst') => A.g.events.emit('fx:spawn', { kind, x, y: hy(A, x, z), z, yaw: 0, scale });
  /**
   * A slide that stays on the sand: the rig stands its rider upright at one point of the ground, so on a steep face
   * one boot hangs and the other sinks, and a tick off the ground stands them up. Here the body leans to the slope
   * under both boots and the surf pose holds for as long as the shot runs.
   */
  const surf = (A) => {
    const g = A.g, rig = g.playerRig, m = g.motor, anim = rig.anim, up = new g.THREE.Vector3(0, 1, 0), n = new g.THREE.Vector3(), q = new g.THREE.Quaternion(), yaw = new g.THREE.Quaternion();
    let soft = null, keep = [1, 0, 0], ys = null, v = 0, last = 0; // ys: the height, eased over a crease in the sand
    anim.update = (dt, d) => {
      const { x, z } = m.pos, r = 0.45;
      n.set(hy(A, x - r, z) - hy(A, x + r, z), 2 * r, hy(A, x, z - r) - hy(A, x, z + r)).normalize();
      soft = soft ? soft.lerp(n, 0.2).normalize() : n.clone();
      const y0 = hy(A, x, z);
      if (ys === null) { ys = y0; v = m.vel.y * dt; } else { v += (y0 - last - v) * 0.15; ys = y0 + Math.max(0, Math.min((ys + v - y0) * 0.82, 0.07)); }
      last = y0;
      const y = ys;
      if (m.pos.y - y < 0.6) { d.mode = 'slide'; d.land = 0; if (m.state === 'slide') keep = [d.tuck, d.slope, d.carve]; else [d.tuck, d.slope, d.carve] = keep; rig.group.position.y = y; }
      rig.group.quaternion.setFromUnitVectors(up, soft).multiply(yaw.setFromAxisAngle(up, m.yaw));
      Object.getPrototypeOf(anim).update.call(anim, dt, d);
    };
    return () => { delete anim.update; };
  };
  /** the Singer's jaws held open (0 to 1) while it is staged */
  const jaws = (A, k = 0.85) => { const Sg = A.g.singer; every(() => { Sg.mouthOpen = k; }); };

  /** the hero up on the Singer, called to (x, z), hooked and ridden */
  const mountSinger = async (M, A, x, z) => {
    const Sg = A.g.singer; Sg.rideable = true;
    A.place(x, z, 0); Sg.callTo(x, z);
    let r = '';
    for (let i = 0; i < 160 && r !== 'hooked'; i++) { await M.frames(15); r = Sg.tryHook(A.g.motor.pos); }
    for (let i = 0; i < 60 && Sg.mode !== 'riding'; i++) await M.frames(15);
    if (Sg.mode !== 'riding') T.note('singer not ridden: ' + Sg.mode);
  };

  T.shots.push(
    // ------------------------------------------------------------- act 1: the world
    S({ name: 't30-sight', hour: 'dawn', dur: 3.5, async setup(M, A) {
      // First Sight: the Salt Road crests the saddle and the Sleeper fills the skyline; a crane up and in
      A.story('main_01_dead_air:first_sight'); A.clear(); A.place(15, 200, 0);
      move(M, A, [10, 2.5, 190], [18, 30, 150], [138, 52, -178], [138, 46, -178], 3, 46, true);
      await M.secs(0.2);
    } }),
    S({ name: 't30-lastwater', hour: 'golden', dur: 3.5, async setup(M, A) {
      // Lastwater from the air: the walled town round its Well-Pool, Lastwater Rock over it; an orbit
      A.story('main_04_bones'); A.clear(); A.place(-8, 30, 0);
      orbit(M, A, [-10, 0, 12], 96, 66, 2.75, 1.95, 50, 30, 3.5, 48, [-12, -2, 12]);
      await M.secs(0.2);
    } }),
    S({ name: 't30-market', hour: 'golden', dur: 3, async setup(M, A) {
      // Lastwater's market street: the fruit and cloth stalls, lanterns and bunting, the traders about; a low dolly up it
      A.story('main_07_hollow_banner'); A.clear(); A.place(30, 60, 0);
      move(M, A, [-5.2, 2.0, 46.2], [-6.4, 1.8, 41.6], [-9.6, 2.3, 33], [-10.2, 2.2, 31], 3, 58, true);
      await M.secs(1);
    } }),
    S({ name: 't30-glass', hour: 'dusk', weather: 'lightning', dur: 3.5, async setup(M, A) {
      // the Glass Flats: a crane through the Fulgur Wood's lightning-glass toward the Glass Spire, bolts coming down
      A.story('main_06_third_voice'); A.clear(); A.place(140, 150, 0);
      const W = A.g.weather;
      every(() => { if (W.strikeT !== undefined && W.strikeT < 50) W.strikeT = 99; });
      move(M, A, [92, 5, 200], [108, 13, 192], [184, 22, 178], [184, 20, 178], 3.5, 50, true);
      await M.secs(0.2);
    }, async action(M, A) {
      await M.secs(1.34);
      const g = A.g; g.fx.strikeLines.weather(138, g.terrain.heightAt(138, 186), 186);
      await M.secs(0.5); g.weather.strike(172, 168, false);
    } }),
    S({ name: 't30-skull', hour: 'golden', dur: 3.5, async setup(M, A) {
      // the Wormgrave: the Skull's jaw blades and the spine of a dead Singer out of the ash-dark sand; a crane in from the west
      A.story('main_04_bones'); A.clear(); A.place(-235, -130, 0);
      move(M, A, [-232, 13, -134], [-206, 8.5, -148], [-180, 8, -172], [-180, 10, -173], 3.5, 50, true);
      await M.secs(0.2);
    } }),
    // ------------------------------------------------------------- act 2: the play
    S({ name: 't30-breach', herd: false, hour: 'golden', dur: 4, async setup(M, A) {
      // the Singer, hooked and ridden, breaching out of the Erg with the hero on its back; the lens low on the sand ahead
      A.story('main_05_undertow:ride'); A.clear(); A.g.cheat.mounts(); A.god(true);
      await mountSinger(M, A, -150, 60);
      const Sg = A.g.singer;
      Sg.rideBreachT = 99;
      run(A, A.g.motor.yaw);
      await M.secs(1);
      heroCam(M, A, { follow: true, followYaw: true, ky: 0.05, az: [-1.25, -0.7], d: [52, 34], flatH: [4, 7], lookUp: [4, 8], secs: 4.5, fov: 52, k: 0.3 });
      await M.secs(0.1);
    }, async action(M, A) {
      await M.secs(0.3); const Sg = A.g.singer; Sg.rideBreachT = 0;
      // the sand it breaks out of, thrown up under its throat as the head lifts
      for (let i = 0; i < 12; i++) {
        const p = Sg.headPos, [fx, fz] = fwd(A.g.motor.yaw), [rx, rz] = rgt(A.g.motor.yaw), s = i % 2 ? 1 : -1;
        sand(A, p.x - fx * 2 + rx * 3.5 * s, p.z - fz * 2 + rz * 3.5 * s, 4.5); await M.frames(8);
      }
    },
    async after(M, A) { A.stick(null); } }),
    S({ name: 't30-ride', hour: 'golden', dur: 4, async setup(M, A) {
      // on the Singer's back at the surge: the lens off its jaws at the front quarter, the hero up on the crest
      // against the sky, the body streaming back down the dunes, the sand thrown off its flanks
      A.story('main_05_undertow:ride'); A.clear(); A.g.cheat.mounts(); A.god(true);
      await mountSinger(M, A, -150, 60);
      const Sg = A.g.singer, ride = Sg.riderUpdate.bind(Sg);
      // the boots on the plate, not in it
      Sg.riderUpdate = (dt) => { ride(dt); if (Sg.mode === 'riding') A.g.motor.pos.y += 0.06; };
      every(() => { Sg.rideBreachT = 99; Sg.stamina = 1; });
      // ridden to the same stretch on every take, whichever way it was mounted: down past the Lantern's rock
      const m = A.g.motor, way = [-66, -32];
      every(() => { A.g.cam.yaw = A.face(m.pos.x, m.pos.z, way[0], way[1]); });
      A.stick({ x: 0, y: 1 }); A.hold('dash', true); jaws(A);
      for (let i = 0; i < 500 && Math.hypot(m.pos.x - way[0], m.pos.z - way[1]) > 9; i++) await M.frames(6);
      way[0] = 4; way[1] = -134;
      await M.secs(2.4);
      let n = 0;
      every(() => {
        if (n++ % 4) return;
        const p = Sg.headPos, [fx, fz] = fwd(m.yaw), [rx, rz] = rgt(m.yaw), s = n % 8 < 4 ? 1 : -1;
        sand(A, p.x - fx * 15 + rx * 5 * s, p.z - fz * 15 + rz * 5 * s, 1.5);
      });
      heroCam(M, A, { follow: true, followYaw: true, ky: 0.2, az: [-0.42, -0.36], d: [15.2, 13.6], h: [2.7, 2.9], minUp: 1, lookUp: 0.1, ahead: 1.7, secs: 3, fov: 31, k: 0.9 });
      T.note('ride ' + [A.g.motor.pos.x, A.g.motor.pos.z, A.g.motor.yaw].map((v) => v.toFixed(1)).join(' '));
      await M.secs(0.2);
    }, async after(M, A) { A.hold('dash', false); A.stick(null); delete A.g.singer.riderUpdate; } }),
    S({ name: 't30-camel', hour: 'golden', dur: 4, async setup(M, A) {
      // Patience at the gallop past a caravan on the road; the lens ahead, the hero riding at it
      A.story('main_04_bones'); A.g.cheat.mounts(); A.god(true);
      const m = A.g.caravans.list[0].members[0], yaw = m.yaw, [fx, fz] = fwd(yaw), [rx, rz] = rgt(yaw);
      const x = m.x + rx * 13 - fx * 22, z = m.z + rz * 13 - fz * 22;
      A.place(x, z, yaw);
      const C = A.g.camels, c = C.owned;
      c.placeAt(x + Math.cos(yaw) * 1.6, z - Math.sin(yaw) * 1.6, yaw);
      await M.frames(2); C.startMount(c); await M.secs(0.8);
      run(A, yaw); A.hold('dash', true); await M.secs(1.2);
      const p = c.pos, lx = p.x + fx * 34 + rx * 4.2, lz = p.z + fz * 34 + rz * 4.2;
      watch(M, [lx, hy(A, lx, lz) + 1.6, lz], [lx + rx * 1.5, hy(A, lx, lz) + 2.0, lz + rz * 1.5], () => c.pos, 1.8, 4.5, 40, 0.25);
      await M.secs(0.1);
    }, async after(M, A) { A.hold('dash', false); A.stick(null); } }),
    S({ name: 't30-slide', hour: 'golden', dur: 3.5, async setup(M, A, T2, c) {
      // down the Razor's slip face in a spray of sand; the lens ahead and to the side, the hero surfing at it
      A.story('main_04_bones'); A.clear();
      const yaw = -1.22;
      A.place(-166, 133, yaw);
      run(A, yaw); await M.frames(10); A.hold('slide', true);
      await M.secs(0.5); c.up = surf(A); await M.secs(0.2);
      heroCam(M, A, { of: () => A.g.playerRig.group.position, follow: true, followYaw: true, ofYaw: () => heading(A), ky: 0.1, yaw, az: [0.4, 0.5], d: [6.5, 6], h: 0.4, minUp: 0.9, lookUp: 1.1, secs: 4, fov: 52, k: 0.6 });
      await M.secs(0.1);
    }, async after(M, A, T2, c) { if (c && c.up) c.up(); else delete A.g.playerRig.anim.update; A.hold('slide', false); A.stick(null); } }),
    S({ name: 't30-grapple', hour: 'golden', dur: 3, async setup(M, A, T2, c) {
      // the whip cracked at Farseer Rock's first stage, the hero hauled up the banded face; the lens by the face
      A.story('main_04_bones'); A.clear(); A.god(true);
      const g = A.g, P = new g.THREE.Vector3(49, 16.6, -51.6);
      const hx = 49, hz = -38, yaw = A.face(hx, hz, 49, -51.6);
      A.place(hx, hz, yaw); face(A, yaw);
      c.P = P;
      const f0 = H.frame, m = A.g.motor;
      M.cam({ pos: () => { const e = glide(k01(f0, 3)); return [m.pos.x + 5.5, Math.max(m.pos.y - 1.5 + e * 1.5, hy(A, m.pos.x + 5.5, m.pos.z + 2) + 1), m.pos.z - 1 + e * 2]; }, at: () => [m.pos.x, m.pos.y + 1.2, m.pos.z], fov: 55 });
      await M.secs(0.4);
    }, async action(M, A, T2, c) {
      await M.secs(0.2);
      const g = A.g, P = c.P;
      T.pre = null;
      try {
        const a = { id: 't30', pos: P, label: 'Hook', range: 60, maxRise: 60 };
        g.combat.lash.add(a);
        g.combat.casting = { kind: 'custom', label: 'Hook', pos: P, anchor: a };
        g.combat.startGrapple(P);
      } catch (e) { T.note('grapple: ' + e); g.motor.startGrapple(P); }
    } }),
    S({ name: 't30-dervish', herd: false, hour: 'golden', dur: 3, async setup(M, A) {
      // the scimitar's combo cutting into a horned strider, every cut held until the blade is in him; the lens side-on
      A.story('main_04_bones'); A.level(10, false); arm(A, 'scimitar_tulwar');
      const f = fight(A, -58, -66, -58, -76, [['strider', 2.45, 0, { level: 9 }]]);
      tough(f.foes); stand(A, f.foes, true); contact(A, f.foes);
      heroCam(M, A, { yaw: f.yaw, follow: true, k: 0.05, az: [1.25, 1.1], d: [4.8, 4.2], h: 1.1, ahead: 0.8, lookUp: 1.1, secs: 3.5, fov: 52 });
      await M.secs(0.3);
    }, async action(M, A) { await M.frames(10); await hits(M, A, 6, 30); } }),
    S({ name: 't30-unseat', hour: 'golden', dur: 3, async setup(M, A, T2, c) {
      // the whip snaps a Banner lancer out of his saddle on the Red Road; a side-on lens, both of them in it
      A.story('main_07_hollow_banner'); A.level(12, false);
      const f = fight(A, 100, -6, 90, -6, [['rider', 7.5, 0, { level: 11, aggro: false }]]);
      tough(f.foes, 4); c.e = f.foes[0];
      const [fx, fz] = fwd(f.yaw), [rx, rz] = rgt(f.yaw);
      move(M, A, [100 + fx * 3.6 - rx * 7.2, 1.6, -6 + fz * 3.6 - rz * 7.2], [100 + fx * 3.8 - rx * 6.2, 1.5, -6 + fz * 3.8 - rz * 6.2], [100 + fx * 4.9, 1.6, -6 + fz * 4.9], [100 + fx * 4.2, 1.4, -6 + fz * 4.2], 3.5, 58, true);
      await M.secs(0.2);
    }, async action(M, A, T2, c) {
      const g = A.g, e = c.e; await M.frames(10);
      T.note('rider at ' + Math.hypot(e.pos.x - g.motor.pos.x, e.pos.z - g.motor.pos.z).toFixed(1));
      // the game throws its sand up under the camel as he leaves the saddle; here it waits for him to land
      const emit = g.events.emit; c.up = () => { g.events.emit = emit; };
      g.events.emit = function (n, d) { if (n !== 'fx:spawn' || !/^sand/.test(d.kind)) return emit.apply(this, arguments); };
      try { g.combat.startPull(e); } catch (err) { T.note('pull: ' + err); }
      // the sand comes up where he lands
      await M.frames(31); c.up(); const p = A.g.motor.pos, q = 1.5 / Math.hypot(p.x - e.pos.x, p.z - e.pos.z); sand(A, e.pos.x + (p.x - e.pos.x) * q, e.pos.z + (p.z - e.pos.z) * q, 0.35);
    }, async after(M, A, T2, c) { if (c && c.up) c.up(); } }),
    S({ name: 't30-sweep', hour: 'golden', dur: 3, async setup(M, A) {
      // the hero runs in on two Hollow Banner raiders under the Hull's ribs and the spear's Dune Sweep takes both
      A.story('main_07_hollow_banner'); A.level(12, false); arm(A, 'spear_partisan');
      const b = 4.2, f = fight(A, -72 - 0.743 * b, -94 + 0.669 * b, -52, -112, [['raider_duelist', 1.75 + b, -0.35, { level: 11 }], ['raider', 1.25 + b, 1.35, { level: 11 }]]);
      tough(f.foes); stand(A, f.foes); contact(A, f.foes, { stop: 2 });
      heroCam(M, A, { yaw: f.yaw, az: [-1.25, -1.1], d: [5.8, 5.2], h: 1.2, ahead: b + 0.9, lookUp: 1.1, secs: 2.5, fov: 55 });
      await M.secs(0.3);
    }, async action(M, A) {
      const m = A.g.motor; A.g.cam.yaw = m.yaw;
      A.stick({ x: 0, y: 1 }); await M.frames(32); A.stick(null);
      await A.tap('skill1', M); await M.secs(0.9);
    }, async after(M, A) { A.stick(null); } }),
    S({ name: 't30-finback', herd: false, hour: 'dawn', dur: 3, async setup(M, A, T2, c) {
      // a Finback tears up out of the sand and charges; the hero rolls out of its line, toward the lens, and it goes by behind
      A.story('main_04_bones'); A.level(10, false); arm(A, 'daggers_kris');
      const f = fight(A, -100, -20, -120, -40, [['burrower', 8, 0, { level: 9 }]]), side = c.side ?? -1;
      tough(f.foes); c.e = f.foes[0]; c.side = side; c.yaw = f.yaw;
      const [rx, rz] = rgt(f.yaw), cam = A.g.cam, m = A.g.motor;
      every(() => { cam.yaw = f.yaw; if (c.e.atkPh === 2) c.e.buried = 0.12; });
      await hits(M, A, 1, 16);
      await M.until(() => c.e.atkPh === 1 && c.e.atkLocked, 60 * 12);
      // its line is set: a step to the lens side of it, so it goes past him and not through him
      A.place(m.pos.x + rx * side * 0.9, m.pos.z + rz * side * 0.9, f.yaw);
      heroCam(M, A, { yaw: f.yaw, follow: true, k: 0.03, az: [side * 1.05, side * 0.95], d: [7.4, 7], h: 1.1, minUp: 0.7, ahead: [2.2, -0.4], lookUp: 0.9, secs: 1.3, fov: 50 });
      // it comes up out of the sand beside where he stood, its burst small enough to see it through
      const w = c.e.bs.charge, emit = A.g.events.emit; w.length = 9.2;
      c.up = () => { A.g.events.emit = emit; };
      A.g.events.emit = function (n, d) { if (n === 'fx:spawn' && d.kind === 'sand_burst') d.scale *= 0.6; return emit.apply(this, arguments); };
      await M.until(() => c.e.atkPh === 2, 60 * 4);
    }, async action(M, A, T2, c) {
      const m = A.g.motor;
      T.note('charge from ' + Math.hypot(c.e.pos.x - m.pos.x, c.e.pos.z - m.pos.z).toFixed(1));
      await M.frames(11); A.stick({ x: c.side, y: 0 }); await M.frames(1); m.dodge();
      await M.frames(22); A.stick({ x: c.side, y: -0.35 }); // up out of the roll and away
    }, async after(M, A, T2, c) { if (c && c.up) c.up(); A.stick(null); } }),
    S({ name: 't30-cantor', dur: 3, async setup(M, A) {
      // the Cantor in his chamber of carved singers; his hymn ring rolling out, the hero's blade at him
      A.story('main_08_undercroft:heart'); A.level(12, false); A.clear(); A.god(true);
      const g = A.g;
      g.dungeon.beginCantorMemory();
      await M.until(() => g.dungeon.cantor && g.dungeon.cantor.state === 'fight', 60 * 8);
      const C = g.dungeon.cantor, p = g.motor.pos;
      const yaw = A.face(p.x, p.z, C.pos.x, C.pos.z);
      A.place(C.pos.x + Math.sin(yaw) * 1.8, C.pos.z + Math.cos(yaw) * 1.8, yaw, p.y);
      heroCam(M, A, { yaw, follow: true, k: 0.06, az: [1.2, 1.05], d: [6.6, 6], h: 1.1, ahead: 1.4, lookUp: 2.2, secs: 3.5, fov: 60 });
      C.atk = null; C.phase = 1; C.phrase = 0; C.gap = 0; contact(A, [C], { r: 0.2 });
      await M.secs(0.3);
    }, async action(M, A) { await hits(M, A, 5, 14); } }),
    // ------------------------------------------------------------- act 3: the spectacle
    S({ name: 't30-wake', hour: 'golden', dur: 4, async setup(M, A) {
      // the mountain on every map sheds its shell and stands up: Uzur-Tor wakes
      A.story('main_09_mountain_walks:climb_out'); A.clear();
      const U = A.g.uzur;
      A.place(20, -90, 0);
      const r = U.root;
      // the lens y: metres over the ground under it
      const g0 = hy(A, 30, -100), g1 = hy(A, 38, -106);
      // aimed a touch left of it, to keep a near rock out of the right edge
      const ox = (r.z + 103) * 0.065, oz = -(r.x - 34) * 0.065;
      move(M, A, [30, g0 + 6, -100], [38, g1 + 9, -106], [r.x + ox, r.y + 55, r.z + oz], [r.x + ox, r.y + 80, r.z + oz], 4.5, 55);
      U.wake();
      await M.secs(2.4);
    } }),
    S({ name: 't30-stomp', hour: 'boss', dur: 3.5, async setup(M, A) {
      // Uzur-Tor on the white salt; its fist comes down behind the hero, who runs at the lens
      A.story('main_10_long_signal:legs'); A.clear(); A.level(12, false); A.god(true);
      const U = A.g.uzur, yaw = Math.PI;
      U.restore({ state: 'awake', x: 120, z: 100, yaw, broken: [] });
      U.startFight(); U.onApproach = false; U.rainCd = 1e9; U.addsT = 1e9;
      await M.frames(2);
      A.place(120, 200, yaw); await M.frames(1);
      U.beginStomp(); U.rainCd = 1e9;
      if (U.move !== 'stomp') T.note('no stomp: ' + U.move);
      const s = U.stompAt;
      A.place(s.x - 8.5, s.z + 8, yaw); T.note('stomp at ' + [s.x, s.z].map((v) => v.toFixed(0)).join(' '));
      run(A, yaw); A.hold('dash', true);
      heroCam(M, A, { follow: true, k: 0.35, yaw, az: [-0.35, -0.25], d: [6, 5.2], h: 0.5, lookUp: [3.9, 3.8], secs: 4, fov: 72 });
      await M.secs(0.4);
    }, async after(M, A) { A.hold('dash', false); A.stick(null); } }),
    S({ name: 't30-ram', hour: 'boss', dur: 4, async setup(M, A) {
      // the hero rides the Singer out of the sand across Uzur-Tor's front; the lens ahead and to the side
      A.story('main_05_undertow:ride'); A.clear(); A.g.cheat.mounts(); A.god(true);
      await mountSinger(M, A, -100, 30);
      const Sg = A.g.singer;
      const yaw = Math.PI / 2, [fx, fz] = fwd(yaw), [rx, rz] = rgt(yaw);
      every(() => { Sg.rideBreachT = Sg.t30 ? Sg.rideBreachT : 99; });
      run(A, yaw);
      for (let i = 0; i < 40 && Math.cos(A.g.motor.yaw - yaw) < 0.97; i++) await M.frames(15);
      const U = A.g.uzur, p = A.g.motor.pos, s = Math.sin(0.95), c0 = Math.cos(0.95);
      const ux = p.x + fx * 35 + (rx * s - fx * c0) * 125, uz = p.z + fz * 35 + (rz * s - fz * c0) * 125;
      U.restore({ state: 'awake', x: ux, z: uz, yaw: A.face(ux, uz, p.x + fx * 35, p.z + fz * 35), broken: [] });
      U.startFight(); U.onApproach = false; U.rainCd = 1e9; U.addsT = 1e9;
      T.note('ride ' + [p.x, p.z, A.g.motor.yaw, ux, uz].map((v) => v.toFixed(1)).join(' '));
      heroCam(M, A, { follow: true, yaw, az: [-0.95, -0.85], d: [44, 38], flatH: 4, lookUp: [9, 12], secs: 4.5, fov: 58, k: 0.3 });
      await M.secs(0.1);
    }, async action(M, A) { A.g.singer.t30 = true; A.g.singer.rideBreachT = 0; },
    async after(M, A) { A.g.singer.t30 = false; A.stick(null); } }),
    S({ name: 't30-hero', herd: false, hour: 'golden', dur: 4, async setup(M, A) {
      // the Caller, feet set and scimitar drawn back, and the Singer rearing out of the sand behind to hang over them,
      // jaws open; the lens at knee height, pushing in. The heavy cut comes round as the jaws come down
      A.story('main_05_undertow:ride'); A.clear(); A.level(10, false); A.god(true); arm(A, 'scimitar_tulwar');
      const x = -150, z = 50, yaw = Math.PI / 2 - 0.2, [fx, fz] = fwd(yaw), [rx, rz] = rgt(yaw), Sg = A.g.singer;
      A.place(x, z, yaw); face(A, yaw); jaws(A);
      await A.tap('attack', M); await M.secs(1.2); // the blade out of its sheath
      const bx = x - fx * 24 + rx * 10, bz = z - fz * 24 + rz * 10, sx = bx - fx * 26, sz = bz - fz * 26;
      Sg.breachNear(bx, bz, 60); Sg.placeHead(sx, sz, A.face(sx, sz, x + rx * 3, z + rz * 3), true); await M.frames(1);
      Sg.startBreach(14, false); Sg.scriptBreached = true;
      await M.frames(108); A.hold('attack', true); await M.frames(42);
      // the cut done, the blade comes up and stays up
      const cb = A.g.combat;
      every(() => { if (cb.acting && cb.act.anim === 'scim_spin' && cb.act.t > 0.76) cb.act.t -= 0.0156; });
      const y = hy(A, x, z);
      heroCam(M, A, { yaw, az: [0.3, 0.2], d: [5.8, 4.5], h: 0.3, minUp: 0.4, lookUp: [3.3, 3.05], secs: 2.6, fov: 70 });
      await M.frames(6);
      T.note('singer ' + Sg.mode + ' ' + [Sg.headPos.x - x, Sg.headPos.y - y, Sg.headPos.z - z].map((v) => v.toFixed(0)).join(' '));
    }, async action(M, A) { await M.frames(36); A.hold('attack', false); },
    async after(M, A) { A.hold('attack', false); } }),
  );
})();
