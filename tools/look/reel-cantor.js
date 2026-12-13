// Fixture levelling and skipped chapters produce the ordinary notifications.
// Discard that feed before the live encounter starts. The fight can still
// publish captions, warnings, quest updates and earned rewards.
function clearReelSetupNotices(g) {
  const hud = g.ui.hud;
  hud.bannerQ.length = 0;
  hud.bannerT = 0;
  hud.currentNotice = null;
  hud.banner.classList.remove('go');
  hud.rootF.set('has-banner', false);
  hud.toasts.textContent = '';
}

// Start from an ordinary third-movement checkpoint. Wake and advance
// under the real fight clock, then use the normal movement and attack input.
export const CANTOR_REEL = [{
  id: 'reel/cantor',
  hour: 'night',
  keep: true,
  shake: true,
  sequence: [0, 49, 92, 135, 169, 193, 205, 240, 276, 312, 360, 422, 510, 600],

  async setup(M, A) {
    const g = A.g;
    const { dungeon, motor, input, rpg, events } = g;
    if (!g.cheat.jump('main_08_undercroft:cantor')) throw Error('Cannot stage the Cantor quest.');
    A.clear();
    A.level(12, false);
    for (const id of ['scimitar_duskfang', 'whip_drover', 'garb_saltcutter']) {
      rpg.addItem(id);
      rpg.equip(id);
    }
    rpg.heal(rpg.maxHp);
    if (!dungeon.beginCantorMemory()) throw Error('The Cantor chamber is unavailable.');
    const cantor = this.cantor = dungeon.cantor;
    const arena = dungeon.layout.arena;
    const x = arena.x + 2.65;
    const z = arena.z - 4.9;
    const yaw = A.face(x, z, cantor.pos.x, cantor.pos.z);
    A.place(x, z, yaw, arena.y + .06);
    g.cam.snap(yaw, -.08);
    cantor.checkpointPhase = 3;
    this.notes = [];
    this.hits = [];
    this.controls = [];
    let wounds = 0;
    events.on('fx:spawn', ({ kind, x, y, z }) => {
      if (!/^cantor_(erg|marrow|glass|high|silence)$/.test(kind)) return;
      if (this.start === undefined) this.start = g.time.frame;
      this.notes.push({ frame: g.time.frame - this.start, kind, at: [x, y, z] });
    });
    events.on('combat:hit', hit => {
      if (hit.target !== cantor && hit.target !== g.player) return;
      if (hit.target === cantor && hit.amount > 0) wounds++;
      this.hits.push({
        frame: g.time.frame - this.start, target: hit.target === cantor ? 'cantor' : 'courier',
        amount: hit.amount, weak: !!hit.weak, silence: cantor.silent,
      });
    });
    clearReelSetupNotices(g);
    cantor.awaken();
    const ready = await M.freezeWhen(() => this.start !== undefined && cantor.attack === 'crescendo', 360);
    if (!ready) throw Error('The Cantor did not begin the four Voices.');

    let lastControl = '';
    let retreat = false;
    let opened = false;
    g.stage.update.push(dt => {
      const f = g.time.frame - this.start;
      if (f === 601) {
        input.virtualMove(null);
        input.virtualPress('lock', false);
        input.virtualPress('attack', false);
      }
      if (dt <= 0 || f < 1 || f > 600) return;
      const d = Math.hypot(cantor.pos.x - motor.pos.x, cantor.pos.z - motor.pos.z);
      const angle = A.face(motor.pos.x, motor.pos.z, cantor.pos.x, cantor.pos.z) - g.cam.yaw;
      const lock = f === 4;
      let stride = 0;
      let strike = false;
      opened ||= cantor.silent;
      if (opened) {
        if (wounds >= 3 || !cantor.silent) retreat = true;
        if (retreat && d < 6.5) stride = -.82;
        if (!retreat && d > 2.52) stride = .94;
        if (!retreat && d <= 3.15 && f % 9 === 0) strike = true;
      }
      input.virtualMove(-Math.sin(angle) * stride, Math.cos(angle) * stride);
      input.virtualPress('lock', lock);
      input.virtualPress('attack', strike);
      const control = strike ? 'Strike' : stride > 0 ? 'Advance' : stride < 0 ? 'Step back' : lock ? 'Lock' : 'Wait';
      if (control !== lastControl) {
        this.controls.push({ frame: f, control });
        lastControl = control;
      }
    });
  },

  async take(f, M, A) {
    const g = A.g;
    const n = f - (g.time.frame - this.start);
    if (n > 0) await M.step(n);
    const e = this.cantor;
    const position = p => p.toArray();
    const screen = p => position(p.clone().project(g.camera));
    if (f === 600) {
      if (this.notes.map(note => note.kind).join(',') !==
        'cantor_erg,cantor_marrow,cantor_glass,cantor_high,cantor_silence') {
        throw Error('The four live Voices and their withheld fifth did not match the reel.');
      }
      if (!this.hits.some(hit => hit.target === 'cantor' && hit.amount > 0 && hit.silence)) {
        throw Error('The courier did not reach and strike the live opening.');
      }
      if (this.hits.some(hit => hit.target === 'courier' && hit.amount > 0)) {
        throw Error('The courier took a hit during the passage through Silence.');
      }
    }
    return {
      frame: g.time.frame - this.start, state: g.motor.state, health: g.rpg.hp, healthBoss: e.hp,
      phase: e.phase, attack: e.attack, stage: e.stage, chord: e.score.chord, open: e.open,
      player: position(g.motor.pos), boss: position(e.pos), cameraMode: g.cam.mode,
      actorLocked: g.combat.lockTarget?.name, action: g.combat.action?.id,
      wrists: e.score.wrist.map(screen), chest: screen(e.score.chest),
      notes: this.notes, hits: this.hits, controls: this.controls,
    };
  },
}];
