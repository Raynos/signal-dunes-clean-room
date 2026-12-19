// The media adapter for Signal Dunes: the one file in tools/media that knows
// this game. shoot.mjs and trailer/shoot.mjs read its plain fields in node;
// the page gets it after runner.js.
//
// Conventions for shots.js and clips.js:
//   - Coordinates are game metres (src/world/zone.ts): x east, z south, y up,
//     the zone square x, z in [-250, 250], road level y 0, the basin floor
//     about y -11 to -15. North is -z.
//   - Yaw (src/core/contracts.ts): yaw 0 faces north (-z); the forward vector
//     of a yaw is (-sin yaw, -cos yaw). Facing from (x, z) toward (tx, tz) is
//     atan2(-(tx - x), -(tz - z)). The hero and the camera rig share it.
//   - M.cam(hold) takes one of two shapes:
//       { yaw, pitch, zoom }               the game's own orbit rig, held at
//                                          that yaw and pitch (radians, pitch
//                                          up is positive); zoom scales the
//                                          boom (1 is the game's own length)
//       { pos: [x,y,z], at: [x,y,z], fov } a fixed lens: the stage's free
//                                          look-dev camera (G.view), HUD as
//                                          it is; with cine: true the rig's
//                                          cinematic shot instead (cam.cine,
//                                          the boss cutscenes' camera, which
//                                          hides the HUD); pos and at may be
//                                          functions of the frame for moves
//   - Time of day: the sky runs on a 36-minute day (SKY and DAY_SECONDS in
//     src/worldlogic/weather.ts) through the moods in src/render/atmosphere.ts
//     MOODS (dawn, noon, golden, dusk, night, plus storm and boss).
//     A.hour(mood) pins a mood by name through the game's own preview and
//     quest override (Weather.preview, Weather.override), so the clock cannot
//     drift it; `hour` in an item is that mood name.
//   - Weather: 'clear', 'wind', 'storm' (the sandstorm) or 'lightning', with
//     an intensity, through the game's own Weather.set.
//   - V2 pins the actual tier before world construction. `fresh` is the game's own
//     "new game, no title screen" switch (src/game.ts). Never `dev=`: that loads
//     a look-dev page instead of the game.
//   - Story state is reached through the game's own debug jump
//     (G.cheat.jump, src/worldlogic/cheat.ts): every earlier chapter is
//     completed through the real quest actions, then the step is started.
//   - Time: the frame time is the rAF timestamp (src/stage.ts), so the fixed
//     clock steps it. `virtualNow` moves the HUD's toast and gold-row timers
//     (performance.now) onto it too. The play-test bots in tools/ run on
//     setInterval and are not used here; every input is a frame-counted
//     press from this adapter.
window.MEDIA_ADAPTER = {
  // ======================================================== node side (data)

  query(item, view) {
    return (item?.titleCard ? '' : 'fresh&') + 'tier=' + (view === 'd' ? 'desktop' : 'phone') + '&res=1';
  },

  views: { p: [402, 874, 2], l: [874, 402, 2], d: [1440, 900, 1] },

  init: { touch: true, virtualNow: true },

  // staging frames pumped back to back (the kit README, "Faster takes"):
  // checked 2026-12-05 on 33 stills from every section, three views, against
  // two plain runs: mean pixel difference max 4.86 (plain against plain 4.81,
  // both combat/dune-rays), the worst takes the same picture by eye (a
  // banner's slide-in a few pixels behind, on the game clock); staging 5.9 s
  // to 0.8 s a take
  fastPump: true,

  inject: [],

  // ====================================================== page side (verbs)

  get g() { return window.G; },

  defaults: { hour: 'golden', weather: 'clear' },

  ready(item) {
    const g = window.G;
    if (!window.__ready || !g || !g.ui || !g.motor || !g.quests || !g.cam || !g.spawner) return false;
    if (item && item.titleCard) return !!document.querySelector('.scr.title.on');
    return true;
  },

  _view: 'p',
  _god: false,
  _shake: false,
  _natural: false,
  _mood: null,
  _weather: null,
  _stick: null,
  _lens: null,

  async freshStart(item, view, M) {
    const g = this.g;
    this._shake = !!item.shake;
    this._natural = !!item.natural;
    this._god = false;
    this._mood = null;
    this._weather = null;
    this._stick = null;
    this.patch();
    if (item.titleCard) { await M.frames(30); return; }
    if (!this._natural) {
      // no random happenings and no streamed camps unless an item asks
      g.happenings.enabled = false;
      g.spawner.setSuppressed(true);
      this.clear();
    }
    await M.frames(10);
    this.hideClutter();
  },

  /** the game's own handles, patched from the page once per load */
  patch() {
    const g = this.g;
    if (g.__media) return;
    g.__media = true;
    const A = this;
    // god mode: the blow lands (numbers, flinch, red edge) but health never falls below 85%
    const R = g.rpg;
    const dmg = R.damage.bind(R);
    R.damage = (n) => {
      const left = dmg(n);
      if (A._god && R.hp < R.maxHp * 0.85) R.hp = Math.round(R.maxHp * 0.85);
      return R.hp;
    };
    // camera shake only when an item asks for it
    const shake = g.cam.shake.bind(g.cam);
    g.cam.shake = (a, d) => { if (A._shake) shake(a, d); };
    // a clean world (A.clean, trailer only): what the game draws in the scene as HUD is never seen. The
    // ground telegraphs (fx:telegraph: rings, cones, lanes), the dive marks under kites and rays, the
    // Cantor's floor guides and the mountain's foothold and vent guides are off; hit-stop and slow motion
    // (which read as freezes in a cut) are skipped. Plates, bars and numbers are page markup, never in a frame.
    const fx = g.fx, tel = fx.telegraph.bind(fx);
    fx.telegraph = (e) => { if (!A._clean) tel(e); };
    for (const k of ['diveShadows', 'cantorFloor', 'mountainSignal']) {
      const o = fx[k];
      if (!o || !o.update) continue;
      const up = o.update.bind(o);
      o.update = (...a) => {
        if (A._clean && !(k === 'mountainSignal' && A._signal)) { if (o.mesh) o.mesh.visible = false; if (o.group) o.group.visible = false; return; }
        if (o.group) o.group.visible = true;
        up(...a);
      };
    }
    const hs = g.hitStop, sm = g.slowMo;
    g.hitStop = (s) => { if (!A._clean) hs(s); };
    g.slowMo = (k, s) => { if (!A._clean) sm(k, s); };
  },

  _clean: false,
  _signal: false,
  /** the world without its HUD (ground warnings, dive marks, floor guides) and without hit-stop, for the trailer; off for stills */
  clean(on = true) {
    this._clean = on;
    if (on) for (const t of this.g.fx.tgs) { t.on = false; t.mesh.visible = false; }
    // the light columns over lit resonators read as waypoint markers
    this.g.scene.traverse((o) => { if (/column of sound$/.test(o.name)) o.material.visible = !on; });
  },

  /** p portrait touch, l landscape touch, d desktop mouse: the UI picks its layout from the device and the window */
  layout(view) {
    this._view = view;
    const g = this.g;
    if (!g || !g.input) return;
    g.input.setDevice(view === 'd' ? 'kbm' : 'touch');
    window.dispatchEvent(new Event('resize'));
    if (g.render) g.render.resize();
    if (g.ui) g.ui.relayout();
  },

  // ----------------------------------------------------------- mood and weather

  /** pin one of the seven sky moods by name (preview holds it off the clock) */
  async hour(mood) {
    const W = this.g.weather;
    this._mood = mood;
    if ('preview' in W) W.preview = { mood, kind: 'clear', intensity: 0 };
    W.override = mood;
    W.apply(0);
  },
  /** 'clear', 'wind', 'storm' (the sandstorm), 'lightning', or { kind, intensity } */
  async weather(kind) {
    const W = this.g.weather;
    const o = typeof kind === 'object' ? kind : { kind, intensity: kind === 'clear' ? 0 : 1 };
    this._weather = o;
    if (W.preview) Object.assign(W.preview, { kind: o.kind, intensity: o.intensity ?? 1 });
    W.set(o.kind, o.intensity ?? 1, 0);
  },
  /** let the game's own weather run again (happenings), the mood held by override */
  freeWeather() { this._weather = null; this.g.weather.preview = null; this.g.weather.apply(0); },
  /** run the sky, fog and wind until they settle on the held mood and weather */
  async settle() { await window.MEDIA.frames(20); },

  // ----------------------------------------------------------- camera

  camera(hold, snap) {
    const g = this.g, cam = g.cam;
    if (hold.pos) {
      const f = window.__media.frame;
      const pos = typeof hold.pos === 'function' ? hold.pos(f) : hold.pos;
      const at = typeof hold.at === 'function' ? hold.at(f) : hold.at;
      const fov = hold.fov ?? (this._view === 'p' ? 62 : 50);
      if (hold.cine) {
        // the rig's cinematic shot: the HUD steps aside as in the game's cutscenes
        const c = cam.cine;
        c.pos.set(pos[0], pos[1], pos[2]);
        c.look.set(at[0], at[1], at[2]);
        c.fov = fov;
        c.active = true;
        cam.shotT = 0;
        if (snap) c.blend = 1;
      } else {
        // a held lens wins over a cutscene the story or a boss started (the cutscene hides the HUD)
        if (cam.cine.active && !hold.keepCine) { cam.cine.active = false; cam.cine.blend = 0; cam.shotT = 0; }
        // the stage's free camera (src/stage.ts G.look): the HUD stays as it is
        const v = g.view, dx = at[0] - pos[0], dy = at[1] - pos[1], dz = at[2] - pos[2];
        v.on = true;
        v.x = pos[0]; v.z = pos[2]; v.h = pos[1] - g.terrain.heightAt(pos[0], pos[2]);
        v.yaw = Math.atan2(-dx, -dz);
        v.pitch = Math.atan2(dy, Math.hypot(dx, dz));
        if (Math.abs(g.camera.fov - fov) > 0.01) { g.camera.fov = fov; g.camera.updateProjectionMatrix(); }
      }
      this._lens = hold;
    } else {
      if (this._lens) this.lensOff();
      // a held rig camera wins over a cutscene the story started
      if (cam.cine.active && !hold.keepCine) { cam.cine.active = false; cam.cine.blend = 0; cam.shotT = 0; }
      if (hold.zoom !== undefined && hold.zoom !== 1) {
        const land = g.camera.aspect > 1.2;
        cam.follow = { dist: (land ? 4.6 : 5.4) * hold.zoom, height: hold.height ?? 1.42, __media: true };
      } else if (cam.follow && cam.follow.__media) cam.follow = null;
      if (snap) cam.snap(hold.yaw ?? cam.yaw, hold.pitch ?? cam.pitch);
      else {
        if (hold.yaw !== undefined) cam.yaw = hold.yaw;
        if (hold.pitch !== undefined) cam.pitch = hold.pitch;
      }
    }
  },
  lensOff() {
    const g = this.g;
    if (this._lens && this._lens.cine) { g.cam.cine.active = false; g.cam.cine.blend = 0; }
    g.view.on = false;
    this._lens = null;
  },
  cameraFree() {
    const cam = this.g.cam;
    if (this._lens) this.lensOff();
    if (cam.follow && cam.follow.__media) cam.follow = null;
  },

  pre(frame) {
    const g = this.g;
    if (!g || !g.__media) return;
    const W = g.weather;
    if (this._mood && W.override !== this._mood) { W.override = this._mood; W.apply(0); }
    // The game's preview pin wins over override and set(): keep it in step
    // with mood and weather changed mid-take (clips, trailer ramps).
    const P = W.preview;
    if (P && ((this._mood && P.mood !== this._mood) || (this._weather && (P.kind !== this._weather.kind || Math.abs(P.intensity - (this._weather.intensity ?? 1)) > 0.01)))) {
      if (this._mood) P.mood = this._mood;
      if (this._weather) Object.assign(P, { kind: this._weather.kind, intensity: this._weather.intensity ?? 1 });
      W.apply(0);
    }
    if (this._weather && (W.kind !== this._weather.kind || Math.abs(W.intensity - (this._weather.intensity ?? 1)) > 0.01)) W.set(this._weather.kind, this._weather.intensity ?? 1, 0);
    if (this._god) { const R = g.rpg; if (R.hp < R.maxHp * 0.85) R.hp = Math.round(R.maxHp * 0.85); }
    if (this._stick) g.input.virtualMove(this._stick.x ?? 0, this._stick.y ?? 0);
  },

  god(on = true) { this._god = on; },

  // ----------------------------------------------------------- places

  /** the highest solid ground (terrain, rock, props) under (x, z), searching down from `from` */
  ground(x, z, from = 400) {
    const g = this.g;
    const ray = this._ray || (this._ray = new g.RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 }));
    ray.origin.x = x; ray.origin.y = from; ray.origin.z = z;
    const h = g.physics.castRay(ray, 700, true, undefined, ((0xffff << 16) | 3) >>> 0);
    return h ? from - h.timeOfImpact : g.terrain.heightAt(x, z);
  },

  /** yaw facing from (x, z) toward (tx, tz) */
  face(x, z, tx, tz) { return Math.atan2(-(tx - x), -(tz - z)); },

  /** the hero at (x, z) facing yaw, on the ground unless y is given */
  place(x, z, yaw = 0, y = null, from = 400) {
    const g = this.g;
    this.dismount();
    g.cheat.tp(x, z, y === null ? this.ground(x, z, from) + 0.1 : y);
    g.motor.yaw = yaw;
    g.cam.snap(yaw, g.cam.pitch);
    return g.motor.pos.y;
  },

  /** off any camel or the Singer */
  dismount() {
    const g = this.g;
    try { if (g.camels && g.camels.riding) g.camels.dismount('none'); } catch (e) { /* not mounted */ }
  },

  /** spawn an enemy (base, rare or elite id) at (x, z); o.level, o.rare, o.aggro, o.y */
  spawn(kind, x, z, o = {}) {
    const g = this.g;
    const e = g.spawner.spawnGroup(kind, 1, x, z, 0, { aggro: o.aggro ?? true, level: o.level, rare: o.rare, rank: o.rank, tag: o.tag ?? 'media', y: o.y, leash: o.leash ?? 80 })[0];
    if (e && o.yaw !== undefined) e.yaw = o.yaw;
    return e;
  },

  clear() {
    const g = this.g;
    g.spawner.reset();
    g.spawner.setSuppressed(!this._natural);
  },

  openPanel(name, arg) { this.g.ui.open(name, arg); },
  closePanels() { this.g.ui.close(); },

  hideClutter() {
    const h = this.g.ui.hud;
    h.toasts.innerHTML = '';
    h.loot.innerHTML = '';
    h.bannerQ.length = 0;
    h.bannerT = 0;
    h.banner.classList.remove('go');
    h.rootF.set('has-banner', false);
  },

  // ----------------------------------------------------------- the thumbs

  /** hold the stick every frame ({ x, y }: y 1 is forward); null lets go */
  stick(s) {
    this._stick = s;
    if (!s) this.g.input.virtualMove(null);
  },
  /** hold or let go of an action */
  hold(a, down) { this.g.input.virtualPress(a, down); },
  /** one press of an action, as a tap on the HUD does, counted in frames */
  async tap(a, M, frames = 3) {
    const I = this.g.input;
    I.virtualPress(a, true);
    await M.frames(frames);
    I.virtualPress(a, false);
    await M.frames(1);
  },

  // ----------------------------------------------------------- story state

  /** the main quest (or any quest) at step `ref` ('quest:step', 'step' or 'quest') */
  story(ref) {
    const g = this.g;
    g.cheat.jump(ref);
    this.clear();
  },
  /** level the hero to n and give the best gear for that level */
  level(n, gear = true) {
    const g = this.g;
    g.cheat.level(n);
    if (gear) g.cheat.gear();
    g.rpg.setHp(g.rpg.maxHp);
  },

  async afterSetup(item, view, M) {
    if (!item.keep) this.hideClutter();
    if (item.hud === false) this.trailer.hud(false);
  },

  // ============================================================== trailer
  trailer: {
    canvas() { return document.getElementById('game'); },
    hud(on) {
      const h = document.getElementById('ui');
      // opacity, not visibility: shown children (.on) override a hidden parent
      if (h) { h.style.visibility = on ? '' : 'hidden'; h.style.opacity = on ? '' : '0'; }
    },
    reset() {
      const A = window.MEDIA_ADAPTER;
      if (A.g) { A.cameraFree(); A.stick(null); }
    },
    card: { title: 'SIGNAL DUNES', sub: 'Something under the sand is singing', end: 'Ride it. If you dare.' },
    // card variants (trailer/card.js; recorded as `card-<name>`)
    cards: {
      // the polished cut's card: the game's own seal and title type (public/signal/arrival.css, the loading screen),
      // centred on a dark plate so it reads over the sand, over the Erg at golden hour with the Sleeper on the skyline
      t30: {
        hour: 'golden',
        html: '<div class="sdc"><span class="signal-seal" aria-hidden="true"><i></i><i></i><i></i><i></i></span>'
          + '<p class="k">The Long Signal</p><h1>Signal Dunes</h1><p class="tag">Something under the sand is singing.</p>'
          + '<p class="end">Ride it &middot; if you dare</p></div>',
        css: ' .tcard{background:radial-gradient(ellipse 46% 50% at 50% 50%,rgba(16,23,35,.62),rgba(16,23,35,.3) 55%,rgba(16,23,35,0) 82%)}'
          + ' .tcard .sdc{display:flex;flex-direction:column;align-items:center;color:#fff0d9;text-shadow:0 2px 14px rgba(16,23,35,.75);animation:tc-in .9s cubic-bezier(.2,1.2,.3,1) both}'
          + ' .tcard .sdc .signal-seal{color:#d4af79;font-size:min(5.4vw,9.6vh)}'
          + ' .tcard .sdc .k{margin:1.4vh 0 0;color:#e2c08c;font:700 min(1.4vw,2.5vh)/1.2 system-ui,sans-serif;letter-spacing:.32em;text-transform:uppercase}'
          + ' .tcard .sdc h1{margin:.6vh 0 0;font:500 min(10.4vw,18.5vh)/.9 "Cormorant Garamond",Georgia,serif;letter-spacing:-.04em}'
          + ' .tcard .sdc .tag{margin:2.2vh 0 0;font:500 min(3.2vw,5.6vh)/1.2 "Cormorant Garamond",Georgia,serif;font-style:italic;animation:tc-fade .8s .45s both}'
          + ' .tcard .sdc .end{margin:2.4vh 0 0;padding:.5em 1.3em;border:1px solid rgba(212,175,121,.7);background:rgba(16,23,35,.55);color:#e2c08c;'
          + 'font:700 min(1.45vw,2.6vh)/1.2 system-ui,sans-serif;letter-spacing:.3em;text-transform:uppercase;animation:tc-fade .8s .9s both}',
        async scene(M, A) {
          A.clear();
          A.place(-60, 40, 0);
          const g = A.g, t0 = window.__media.frame, h0 = g.terrain.heightAt(-110, 120);
          M.cam({ pos: (f) => { const t = (f - t0) / 60; return [-112 + t * 5, h0 + 30 + t * 2, 122 - t * 5]; }, at: [138, 45, -178], fov: 48 });
          await M.secs(0.5);
        },
      },
    },
    async cardScene(M, A) {
      A.clear();
      A.place(15, 186, A.face(15, 186, 138, -178));
      const t0 = window.__media.frame;
      M.cam({ pos: (f) => { const t = (f - t0) / 60; return [30 - t * 1.2, 20 + t * 0.15, 200 - t * 0.4]; }, at: [138, 40, -178], fov: 50 });
      await M.secs(0.5);
    },
  },
};
