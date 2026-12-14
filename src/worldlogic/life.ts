import * as THREE from 'three';
import { G } from '../core/g';
import { BRASK_ANVIL, BRASK_STANCE, FENN_ATTENTION, FENN_BANK } from '../world/townTrades';
import { SmithingContact } from './smithingContact';
import type { Npcs } from './npcs';
import type { Routes } from './routes';
import type { Weather } from './weather';
import { standNear, Walker, type WalkerDef } from './walkers';

const WORKERS: readonly WalkerDef[] = [
  { id: 'bayu', name: 'Bayu', role: 'Well porter', kind: 'drover', seed: 3108, color: 0xbd6647, kit: 'wide sash and shoulder pole', pace: 1.95,
    wardrobe: { trim: 0xc5a166, head: 'wrap', garment: 'sash', gear: 'pole' }, start: { x: -11.8, z: 48 } },
  { id: 'dima', name: 'Dima', role: 'Well porter', kind: 'villager', seed: 7513, color: 0x315766, kit: 'patched indigo mantle', pace: 1.78,
    wardrobe: { trim: 0x9b9b96, head: 'hood', garment: 'shawl', gear: 'patch', carrySide: 'left' }, start: { x: -10.2, z: 48 } },
  { id: 'asha', name: 'Asha', role: 'Jar runner', kind: 'villager', seed: 3458, color: 0xaa793b, kit: 'braided jar sling', pace: 2.28,
    wardrobe: { trim: 0x864639, head: 'turban', garment: 'sash', gear: 'jug' }, start: { x: -10, z: 36 } },
  { id: 'minah', name: 'Minah', role: 'Lamp keeper', kind: 'villager', seed: 5127, color: 0x966c65, kit: 'copper snuffer and apron', pace: 1.48,
    wardrobe: { trim: 0x634646, head: 'turban', garment: 'apron', gear: 'snuffer' }, start: { x: -6, z: 9 } },
  { id: 'seref', name: 'Seref', role: 'Gate guard', kind: 'guard', seed: 4856, color: 0x476f63, kit: 'short spear and teal headwrap', pace: 1.96,
    wardrobe: { trim: 0xa5a47c, head: 'wrap', garment: 'jacket', gear: 'spear' }, start: { x: -3, z: 56 } },
  { id: 'reel', name: 'Nim', role: 'Line runner', kind: 'villager', seed: 1691, color: 0xd0ab60, kit: 'rolled kite line', pace: 2.34,
    wardrobe: { trim: 0x4d6b6b, head: 'wrap', garment: 'jacket', gear: 'reel' }, start: { x: 19, z: 31 } },
];

type Stop = readonly [x: number, z: number, task: string, pause: number, faceX?: number, faceZ?: number];
const PAIR: readonly Stop[] = [
  [-11, 48, 'unload_skin', 4, -14, 50], [-9, 38, 'carry_skin', 1], [-11, 33, 'carry_skin', 0.4],
  [-14, 28, 'pour_well', 5, -22, 20], [-12, 33, 'stack_empty', 2, -13, 30],
];
const UPPER_PAIR: readonly Stop[] = [[-8, 36, 'sort_buckets', 4], [-10, 29, 'fetch_rags', 4], [-13, 29, 'mend_skin', 5], [-12, 38, 'shade_break', 5]];
const BAYU_WARDEN: Stop = [-6.8, 8.1, 'meet_warden', 5, -4, 4];
const BAYU_NETTLE: Stop = [-26, 5, 'show_workshop', 5, -24, 2];
const DIMA_DELIVERY: Stop = [-13, 30, 'deliver_water', 3, -22, 20];
const RUNS: Record<string, readonly Stop[]> = {
  asha: [[-14, 30, 'fill_jug', 3, -22, 20], [-5, 33, 'carry_jug', 2], [-4, 20, 'set_jug', 3], [-9, 10, 'offer_water', 5]],
  minah: [[-7.2, 13, 'polish_lamp', 3, -6.2, 0.6], [-9, 22, 'trim_lamp', 4, -8.6, 26.4], [-4, 42, 'trim_lamp', 5, -0.4, 47.2]],
  seref: [[-2, 55, 'wave_string', 3, 2, 72], [-5, 47, 'check_trace', 4, -14, 50], [-3, 37, 'take_count', 4], [-1, 51, 'guard_gate', 4, 3, 65]],
  reel: [[18, 35, 'reel_kite', 4, 27, 39], [15, 28, 'carry_kite', 2], [11.2, 23, 'show_glyph', 4, 8, 22], [18, 27, 'splice_kite', 3]],
};
const NIGHT_RUNS: Record<string, readonly Stop[]> = {
  asha: [[-8.4, 26.1, 'fill_jug', 5, -12, 26], [-4.3, 14.4, 'offer_water', 4], [-3.2, 8.4, 'set_jug', 6]],
  minah: [[-7.2, 13, 'trim_lamp', 5, -6.2, 0.6], [-8.4, 26.1, 'trim_lamp', 5], [-3.9, 41.2, 'trim_lamp', 6], [-2.8, 49, 'trim_lamp', 4]],
  seref: [[-1, 51.5, 'guard_gate', 10, 1.5, 68], [-6.8, 44.8, 'take_count', 6], [-2.7, 55.2, 'guard_gate', 8, -4, 70]],
  reel: [[16, 29.5, 'splice_kite', 12, 23.4, 34], [10.7, 22.3, 'rest', 14, 7.2, 22]],
};
const EVACUATE: Record<string, Stop> = {
  bayu: [-10, 50, 'load_evacuation', 3], dima: [-12, 49, 'tie_evacuation', 3], asha: [-9, 48, 'carry_water_evacuation', 3],
  minah: [-4, 49, 'signal_evacuation', 3], seref: [-2, 55, 'wave_string', 3], reel: [-7, 47, 'carry_message', 3],
};
const CAST: Record<string, { task: string; stop?: Stop; night?: Stop; evacuation?: Stop; returnRoad?: Stop }> = {
  nettle: { task: 'braid_lash', night: [-24.8, 3.5, 'test_knot', 5], evacuation: [-15, 48, 'tie_evacuation', 5] },
  fenn: { task: 'pour_cups', stop: [FENN_BANK.x, FENN_BANK.z, 'fill_jug', 6, -22, 20], evacuation: [-11, 48, 'pour_evacuation', 4] },
  hask: { task: 'brush_camel', stop: [19.9, 5.4, 'brush_camel', 8, 22, 5], evacuation: [-14, 51, 'calm_camel', 6] },
  rahe: { task: 'check_names', evacuation: [-3, 49, 'count_evacuation', 5] },
  brask: {
    task: 'hold_flank',
    stop: [BRASK_STANCE.x, BRASK_STANCE.z, 'tend_forge', 5, BRASK_ANVIL.x, BRASK_ANVIL.z],
    evacuation: [-5, 45, 'hold_flank', 5],
  },
  onnoway: { task: 'copy_wall', evacuation: [-7, 46, 'carry_ledger', 5] },
  jun: { task: 'sort_salt' }, imra: {
    task: 'mend_trace', evacuation: [-16, 51, 'lead_evacuation', 5],
    returnRoad: [-11.25, 51.45, 'lead_home_string', 5, -10.7, 54.5],
  },
};

interface WorkCycle { actor: Walker; index: number; assigned: boolean; retry: number; taskAgo: number; stop: Stop | null }

export class LastwaterLife {
  readonly people: readonly Walker[];
  /** World position of the skin, after both workers have taken hold. Named hands are exposed to presentation. */
  readonly delivery = { pos: new THREE.Vector3(), left: new THREE.Vector3(), right: new THREE.Vector3(), state: 'receiving', progress: 0, visible: false };
  readonly recoveredKite = { pos: new THREE.Vector3(), yaw: 0, visible: false };
  readonly nightLamp = { pos: new THREE.Vector3(), yaw: 0, visible: false, lit: false };
  readonly opening = { bayuTarget: new THREE.Vector3(), raheTarget: new THREE.Vector3(), directing: false, counting: false };
  private readonly workers: WorkCycle[];
  private readonly smith = new SmithingContact();
  private readonly castIndex = new Map<string, number>();
  private readonly stops = new Map<string, THREE.Vector3>();
  private tick = 0;
  private elapsed = 0;
  private workShift = '';
  private pairIndex = 0;
  private pairPause = 0;
  private pairSetup = false;
  private countUntil = 0;
  private guide: Stop | null = null;
  private reelUntil = 0;
  private evacuation = false;
  private castCursor = 0;

  constructor(private readonly routes: Routes, private readonly npcs: Npcs, private readonly weather: Weather) {
    this.people = WORKERS.map((d) => new Walker(d));
    this.workers = this.people.map((actor) => ({ actor, index: 0, assigned: false, retry: 0, taskAgo: 0, stop: null }));
    G.events?.on('story:cue', ({ id }) => {
      if (id === 'rahe_counts') this.countUntil = this.elapsed + 4;
      if (id === 'brask_kite_glyph' && this.elapsed >= this.reelUntil) this.reelKite();
    });
    G.events?.on('quest:progress', ({ id, objective, have, need }) => {
      if (id === 'main_02_lastwater' && objective === 1 && need === 2 && have >= need &&
        G.quests?.currentStep(id)?.id === 'practice') this.reelKite();
    });
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.tick += dt;
    this.openingTargets();
    if (dt > 0) this.smith.update(this.npcs.get('brask'));
    if (this.tick < 0.25) return;
    const step = this.tick;
    this.tick = 0;
    const evac = !!G.story?.has('lastwater_evacuating');
    if (evac !== this.evacuation) {
      this.evacuation = evac;
      for (const w of this.workers) { w.assigned = false; }
      this.castIndex.clear();
      this.pairSetup = false;
    }
    if (this.weather.shift !== this.workShift) {
      this.workShift = this.weather.shift;
      this.pairSetup = false;
    }
    this.pair(step);
    for (let i = 2; i < this.workers.length; i++) this.solo(this.workers[i], step);
    this.carryRecoveredKite();
    this.carryNightLamp();
    this.directResident();
    if (!G.actors) for (const w of this.people) w.update(step);
  }

  private openingTargets(): void {
    const nettle = this.npcs.get('nettle'), rahe = this.npcs.get('rahe');
    const scene = this.opening;
    const bayu = this.people[0];
    scene.directing = !!nettle && this.guide === BAYU_NETTLE && !bayu.path.moving && bayu.gesture === 'show_workshop';
    if (scene.directing && nettle) scene.bayuTarget.copy(nettle.pos).setY(nettle.pos.y + nettle.height * 0.66);
    scene.counting = !!rahe && this.elapsed < this.countUntil && !this.evacuation;
    if (scene.counting && rahe) {
      const s = Math.sin(rahe.yaw), c = Math.cos(rahe.yaw);
      scene.raheTarget.set(rahe.pos.x - 0.34 * s + 0.16 * c, rahe.pos.y + 1.14, rahe.pos.z - 0.34 * c - 0.16 * s);
    }
  }

  private reelKite(): void {
    const reel = this.workers[5];
    reel.actor.path.stop();
    reel.index = 1;
    reel.assigned = false;
    reel.retry = 0;
    this.reelUntil = this.elapsed + 35;
  }

  private carryRecoveredKite(): void {
    const runner = this.people[5];
    const kit = this.recoveredKite;
    kit.visible = !this.evacuation && this.elapsed < this.reelUntil;
    if (!kit.visible) return;
    if (runner.path.moving) { runner.task = 'carry_kite'; runner.gesture = 'carry_kite'; }
  }

  private carryNightLamp(): void {
    const keeper = this.people[3];
    const lamp = this.nightLamp;
    lamp.lit = this.workShift === 'night' || (this.evacuation && this.weather.night > 0.24);
    lamp.visible = lamp.lit || keeper.task === 'polish_lamp' || keeper.task === 'trim_lamp';
    if (lamp.lit && keeper.path.moving) keeper.gesture = this.evacuation ? 'signal_evacuation' : 'carry_lamp';
  }

  private target(stop: Stop, shift = 0): THREE.Vector3 {
    const x = stop[0] + shift, z = stop[1];
    const key = `${x},${z}`;
    let p = this.stops.get(key);
    if (!p) { p = standNear(x, z, 3.7); this.stops.set(key, p); }
    return p;
  }

  private send(w: WorkCycle, stop: Stop, offset = 0): void {
    const next = this.target(stop, offset);
    w.stop = stop;
    w.taskAgo = 0;
    w.actor.task = 'moving';
    w.actor.gesture = '';
    w.actor.facing = null;
    w.actor.stance = 'idle';
    w.assigned = w.actor.path.start(w.actor, next, this.routes);
    if (!w.assigned && w.actor.pos.distanceTo(next) <= 3) w.assigned = true;
    if (!w.assigned) w.retry = 2;
  }

  private perform(w: WorkCycle, stop: Stop, dt: number): void {
    w.taskAgo += dt;
    w.actor.task = stop[2];
    w.actor.gesture = stop[2];
    w.actor.facing = stop[4] === undefined ? null : { x: stop[4], z: stop[5]! };
    w.actor.stance = 'work';
    w.actor.progress = Math.min(1, w.taskAgo / Math.max(0.5, stop[3]));
  }

  private guideStop(): Stop | null {
    const visit = G.quests?.currentStep('main_02_lastwater')?.id;
    if (visit === 'nettle') return BAYU_NETTLE;
    if (visit === 'warden') return BAYU_WARDEN;
    const bayu = this.workers[0];
    if ((visit === 'load' || visit === 'rock') && this.guide === BAYU_NETTLE &&
      (bayu.actor.path.moving || (bayu.assigned && bayu.taskAgo < 1.5))) return BAYU_NETTLE;
    // Bayu walks in from his delivery while the courier is still on the Salt Road.
    const arrival = G.quests?.currentStep('main_01_dead_air')?.id;
    return arrival === 'first_sight' || arrival === 'last_well' ? BAYU_WARDEN : null;
  }

  private pair(dt: number): void {
    const pair = this.workers.slice(0, 2);
    const guide = this.evacuation ? null : this.guideStop();
    if (guide !== this.guide) { this.guide = guide; this.pairSetup = false; }
    const show = !this.evacuation && this.workShift === 'morning' && !guide;
    const loop = show ? PAIR : UPPER_PAIR;
    const stop = loop[this.pairIndex % loop.length];
    if (!this.pairSetup) {
      this.pairPause = 0;
      this.pairSetup = true;
      pair.forEach((w, i) => {
        const work = this.evacuation ? EVACUATE[w.actor.def.id] : guide ? (i === 0 ? guide : DIMA_DELIVERY) : stop;
        this.send(w, work, show ? (i * 2 - 1) * 0.78 : 0);
        w.actor.speed = guide && i === 0 ? 2.9 : show ? 1.55 : 1.95;
      });
    }
    const moving = pair.some((w) => w.actor.path.moving);
    if (guide) {
      for (const w of pair) {
        if (!w.stop) continue;
        if (w.actor.path.moving) w.actor.task = w.stop[2];
        else if (w.assigned) this.perform(w, w.stop, dt);
        else if ((w.retry -= dt) <= 0) this.send(w, w.stop);
      }
    } else if (!moving) {
      this.pairPause += dt;
      for (const w of pair) if (w.stop) this.perform(w, w.stop, dt);
      if (this.pairPause >= stop[3] && !this.evacuation) {
        this.pairSetup = false;
        this.pairIndex++;
      }
    } else if (show) {
      for (const w of pair) {
        w.actor.task = 'carry_skin';
        w.actor.gesture = 'carry_skin';
      }
    }
    const [a, b] = this.people;
    const d = this.delivery;
    d.state = moving ? 'carrying' : stop[2] === 'pour_well' ? 'pouring' : stop[2] === 'stack_empty' ? 'stacking' : 'receiving';
    d.progress = stop[3] > 0 ? Math.min(1, this.pairPause / stop[3]) : 0;
    d.visible = show && a.pos.distanceTo(b.pos) < 3.4;
  }

  /** Sample actual current hand transforms after the workers have been posed. */
  sampleWorkProps(): void {
    const d = this.delivery;
    if (d.visible) {
      const [a, b] = this.people;
      if (!a.body?.point('hand_r', d.left)) d.left.copy(a.pos).setY(a.pos.y + 0.86);
      if (!b.body?.point('hand_l', d.right)) d.right.copy(b.pos).setY(b.pos.y + 0.86);
      d.pos.copy(d.left).lerp(d.right, 0.5);
      d.pos.y -= 0.3;
    }
    const lamp = this.nightLamp;
    if (lamp.visible) {
      const keeper = this.people[3];
      lamp.yaw = keeper.yaw;
      if (!keeper.body?.point('hand_r', lamp.pos)) lamp.pos.set(keeper.pos.x + 0.3, keeper.pos.y + 1.06, keeper.pos.z + 0.2);
    }
    const kit = this.recoveredKite;
    if (kit.visible) {
      const runner = this.people[5];
      kit.yaw = runner.yaw;
      if (!runner.body?.point('hand_r', kit.pos)) kit.pos.set(runner.pos.x + 0.3, runner.pos.y + 0.72, runner.pos.z + 0.2);
    }
  }

  private solo(w: WorkCycle, dt: number): void {
    if (w.actor.path.moving) return;
    if (w.retry > 0) { w.retry -= dt; return; }
    const loop = (this.workShift === 'night' && !(w.actor.def.id === 'reel' && this.elapsed < this.reelUntil) ? NIGHT_RUNS : RUNS)[w.actor.def.id];
    const stop = this.evacuation ? EVACUATE[w.actor.def.id] : loop[w.index % loop.length];
    if (!w.assigned) { this.send(w, stop); return; }
    this.perform(w, stop, dt);
    if (!this.evacuation && w.taskAgo >= stop[3]) { w.assigned = false; w.index++; }
  }

  private directResident(): void {
    const work = Object.entries(CAST);
    const [id, job] = work[this.castCursor++ % work.length];
    const npc = this.npcs.get(id);
    if (!npc || G.dialog?.npcId === id || npc.reaction.startsWith('receive_') || (id === 'imra' && !G.story?.has('imra_at_lastwater'))) return;
    const previous = this.castIndex.get(id) ?? -1;
    const returning = job.returnRoad && G.story?.has('sleeper_defeated');
    const workStop = job.stop && (id !== 'brask' || G.story?.has('met_onnoway'));
    const index = this.evacuation ? 3 : returning ? 4 : this.weather.shift === 'night' && job.night ? 2 : workStop && Math.floor((this.elapsed + (id === 'fenn' ? 6 : 21)) / 19) % 2 ? 1 : 0;
    const dest = index === 4 ? job.returnRoad : index === 3 ? job.evacuation : index === 2 ? job.night : index === 1 ? job.stop : undefined;
    const atForge = id === 'brask' && index === 1 && !npc.path.moving &&
      Math.hypot(npc.pos.x - BRASK_STANCE.x, npc.pos.z - BRASK_STANCE.z) < .38;
    if (id === 'brask') npc.workTarget = atForge ? BRASK_ANVIL : null;
    if (id === 'fenn') {
      const atCounter = index === 0 && !npc.path.moving && npc.pos.distanceToSquared(npc.home) < .68 ** 2;
      const atBank = index === 1 && !npc.path.moving && Math.hypot(npc.pos.x - FENN_BANK.x, npc.pos.z - FENN_BANK.z) < 1.05;
      npc.workTarget = atCounter ? FENN_ATTENTION : atBank ? { x: -22, z: 20 } : null;
    }
    if (id === 'nettle') {
      const atBench = index === 0 && npc.pos.distanceToSquared(npc.home) < .68 ** 2;
      const atRack = index === 2 && Math.hypot(npc.pos.x + 24.8, npc.pos.z - 3.5) < 1;
      npc.workTarget = npc.path.moving ? null : atBench ? { x: -22.6, z: .2 } : atRack ? { x: -23.6, z: 4.9 } : null;
    }
    const waitingForAnvil = id === 'brask' && index === 1 && !atForge;
    npc.task = id === 'rahe' && this.elapsed < this.countUntil ? 'scratch_name'
      : waitingForAnvil ? job.task : dest?.[2] ?? job.task;
    if (previous === index || npc.path.moving) return;
    const destination = dest ? this.target(dest) : npc.home;
    if (npc.pos.distanceTo(destination) > 1 && !npc.path.start(npc, destination, this.routes)) return;
    this.castIndex.set(id, index);
  }

  reset(): void {
    this.elapsed = 0;
    this.tick = 0;
    this.pairIndex = 0;
    this.pairSetup = false;
    this.pairPause = 0;
    this.guide = null;
    this.reelUntil = 0;
    this.recoveredKite.visible = false;
    this.nightLamp.visible = this.nightLamp.lit = false;
    this.opening.directing = false;
    this.opening.counting = false;
    this.countUntil = 0;
    this.smith.reset();
    for (const id of ['brask', 'fenn']) {
      const npc = this.npcs.get(id);
      if (npc) npc.workTarget = null;
    }
    this.evacuation = false;
    this.castIndex.clear();
    const visit = G.quests?.currentStep('main_02_lastwater')?.id;
    const waiting = (visit === 'warden' || visit === 'nettle') && !G.story?.has('lastwater_evacuating');
    const bayu = this.workers[0];
    for (const w of this.workers) {
      w.actor.reset(w === bayu && waiting ? this.target(BAYU_WARDEN) : undefined);
      w.index = 0;
      w.assigned = false;
      w.retry = 0;
    }
    // Continue reconstructs the authored meeting stop before the screen opens.
    // A live handover still sends the same worker along the normal footpath.
    if (waiting) {
      this.perform(bayu, BAYU_WARDEN, 0);
      const at = bayu.actor.pos, toward = bayu.actor.facing!;
      bayu.actor.yaw = Math.atan2(at.x - toward.x, at.z - toward.z);
      bayu.actor.root.rotation.y = bayu.actor.yaw;
    }
  }
}
