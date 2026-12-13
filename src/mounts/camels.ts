// G.camels: every camel in the zone, and the player's relationship with them.
//
// Owns: the pen at Lastwater (Patience + Hask's string), wild herds, camp tethers, Imra's lost
// string (side quest), the mount / dismount / thrown flow, riding input, the whistle.
// Camels are Actors (G.actors updates them); call `G.camels.update(dt)` BEFORE `G.actors.update`
// so the saddle input lands in the same frame.

import * as THREE from 'three';
import { G } from '../core/g';
import { Camel, CAMEL_HOOF, CAMEL_TUNING, massifAt, type CamelOpts } from './camel';
import { CAMEL_HERDS, CAMP_CAMELS, LOST_CAMELS, PEN, ROAD_CAMPS } from './data';
import { haptic } from '../core/input';
import { angleDelta, clamp, clamp01, dampAngle, easeInOutCubic, hashString } from '../core/math';
import { PLAY_HALF } from '../world/zone';
import { findOpenGround, groundNear, isOpenGround, onTerrain, reachFrom, type Spot } from '../core/openGround';
import { raycastWorld } from '../core/physics';

export const CAMELS_TUNING = {
  /** Hold interact this long with nothing in reach to whistle for your camel. */
  whistleHold: 0.45,
  /** A distant camel answers from a reachable offscreen approach behind the player. */
  callTeleportDist: 60,
  callSpawnDist: 62,
  callArrive: 3.2,
  callReplanTime: 3.5,
  /** Herds bolt when you come this close at a sprint / in a fight. */
  herdSpookDist: 9,
  herdSpookSpeed: 6.8,
  herdHitSpook: 24,
  /** Left-alone camels go home (unseen) after this long, when you are this far away. */
  strayTime: 30,
  strayHideDist: 90,
  /** A hit on the player worth this fraction of their max hp throws them from the saddle. */
  throwPlayerHitFrac: 0.22,
  fovGallop: 6,
  fovLeap: 4,
  shakeThrow: 0.6,
  shakeHardLand: 0.3,
  /** Camera roll per radian of camel lean (CameraRig.roll). */
  camRollK: 0.3,
};

type Phase = 'none' | 'mounting' | 'riding';
interface Recall {
  turns: Spot[];
  index: number;
  request: Spot;
  arrival: number;
  refresh: number;
  stalled: number;
}
interface RecallAttempt {
  result: Generator<void, { origin: Spot; turns: Spot[] } | null>;
  camel: Camel;
  player: Spot;
  distant: boolean;
  signal: boolean;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _vel = new THREE.Vector3();

/**
 * Where a rider steps down (docs/SAVES.md: every teleport goes through open ground): 1.5 m to the
 * camel's left, else her right, when that is open ground reachable from her (no rock, wall or
 * shell between); else the nearest such ground round her; null if there is none.
 */
export function stepOffSpot(c: { pos: THREE.Vector3; yaw: number }): Spot | null {
  const from = { x: c.pos.x, y: c.pos.y, z: c.pos.z };
  const reach = reachFrom(from);
  // Open both on the ground and at the height the rider is put (2 cm up).
  const ok = (s: Spot) => isOpenGround(s.x, s.y, s.z) && isOpenGround(s.x, s.y + 0.02, s.z) && reach(s);
  for (const side of [1, -1]) {
    const lx = c.pos.x - Math.cos(c.yaw) * 1.5 * side;
    const lz = c.pos.z + Math.sin(c.yaw) * 1.5 * side;
    if (massifAt(lx, lz, 0.4)) continue;
    const gy = groundNear(lx, lz, c.pos.y);
    if (gy !== null && ok({ x: lx, y: gy, z: lz })) return { x: lx, y: gy + 0.02, z: lz };
  }
  return findOpenGround(from.x, from.y, from.z, 8, 1.2, ok);
}

export class Camels {
  readonly list: Camel[] = [];
  /** Hoof-fall listeners for every camel near the player: (camel, foot, strength, surface, x, y, z). */
  readonly onHoof = CAMEL_HOOF;
  /** Called when the player whistles (audio: the whistle; UI: a toast). Arg: the camel answering, or null. */
  readonly onWhistle: ((c: Camel | null) => void)[] = [];
  readonly tuning = CAMEL_TUNING;
  readonly systemTuning = CAMELS_TUNING;
  /** The camel the player is on (or hopping onto). */
  mounted: Camel | null = null;
  phase: Phase = 'none';
  /** Patience. */
  owned: Camel | null = null;
  /** The camel answering a whistle, while it runs to you. */
  called: Camel | null = null;

  /** Imra holds this string at the last hand-off. It never replaces Patience. */
  storyLead: Camel | null = null;
  private hopT = 0;
  private readonly hopFrom = new THREE.Vector3();
  private hopFromYaw = 0;
  private prompt: string | null = null;
  private whistled = false;
  private recall: Recall | null = null;
  private recallAttempt: RecallAttempt | null = null;
  private time = 0;
  private slowT = 0;
  private readonly herds: { def: (typeof CAMEL_HERDS)[number]; camels: Camel[]; spookT: number }[] = [];
  private readonly lost = new Map<string, Camel>();
  private readonly offs: (() => void)[] = [];
  private spawned = false;

  constructor() {
    if (G.terrain) this.spawnAll();
    const ev = G.events;
    if (ev) {
      this.offs.push(ev.on('combat:hit', (p) => this.onHit(p)));
      this.offs.push(ev.on('player:died', () => { if (this.phase !== 'none') this.dismount('step'); }));
      this.offs.push(ev.on('player:respawn', () => { if (this.phase !== 'none') this.dismount('step'); }));
      this.offs.push(ev.on('story:cue', (p) => {
        if (p.id === 'camels_home') this.sendLostHome();
        else if (p.id === 'epilogue_old_salt'||p.id === 'old_salt_reunion') this.offerLead(true);
        else if (p.id === 'epilogue_borrowed_camel') this.offerLead(false);
        else if (p.id === 'epilogue') this.offerLead(!!G.story?.has?.('caravans_return'));
      }));
    }
  }

  /** True while the player is in (or hopping into) a saddle. Combat stays live from the saddle. */
  get riding(): boolean {
    return this.phase !== 'none';
  }

  /** Visual transfer onto the cushion. During the jump the motor carries the arc. */
  get saddleProgress(): number {
    return this.phase==='riding' ? 1 : this.phase==='mounting' ? clamp01(this.hopT/CAMEL_TUNING.mountTime) : 0;
  }

  /** Is the player allowed camels yet (Hask's quest step or a purchase)? */
  get unlocked(): boolean {
    const s = G.story;
    if (!s || typeof s.has !== 'function') return true;
    return s.has('unlock:camel') || s.has('has_camel');
  }

  // --- spawning ------------------------------------------------------------------------------------

  /** Add a camel (enemy riders, scripts). It is registered with G.actors. */
  spawn(o: CamelOpts): Camel {
    const c = new Camel(o);
    this.list.push(c);
    G.actors?.add(c);
    return c;
  }

  private spawnAll() {
    if (this.spawned) return;
    this.spawned = true;
    // Hask's pen: slot 0 is Patience.
    PEN.slots.forEach(([x, z, yaw], i) => {
      const c = this.spawn({ x, z, yaw, seed: 7001 + i, saddled: true, role: i === 0 ? 'owned' : 'pen', name: i === 0 ? 'Patience' : 'Camel' });
      if (i === 0) this.owned = c;
      c.homeR = 0;
      c.stay(i % 2 === 1);
    });
    for (const h of CAMEL_HERDS) {
      const camels: Camel[] = [];
      for (let i = 0; i < h.n; i++) {
        const seed = hashString(h.id) + i * 977;
        const a = (i / h.n) * Math.PI * 2 + 0.4;
        const r = h.r * 0.45;
        const c = this.spawn({ x: h.x + Math.cos(a) * r, z: h.z + Math.sin(a) * r, yaw: a, seed, saddled: false, role: 'herd' });
        c.home.x = h.x;
        c.home.z = h.z;
        c.homeR = h.r;
        c.state = 'graze';
        c.aiT = 2 + i * 3;
        camels.push(c);
      }
      this.herds.push({ def: h, camels, spookT: 0 });
    }
    for (const cp of ROAD_CAMPS) {
      const c = this.spawn({ x: cp.x + 3, z: cp.z + 2, yaw: cp.camelYaw, seed: hashString(cp.id), saddled: true, role: 'camp' });
      c.stay(true);
    }
    for (const cp of CAMP_CAMELS) {
      const c = this.spawn({ x: cp.x, z: cp.z, yaw: cp.yaw, seed: hashString(cp.id), saddled: true, role: 'camp' });
      c.stay(false);
    }
  }

  // --- frame ---------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    if (!this.spawned && G.terrain) this.spawnAll();
    this.time += dt;
    const m = G.motor;

    if (this.phase === 'mounting') this.updateHop(dt);
    else if (this.phase === 'riding') this.updateRidingInput(dt);
    else if (m) this.updateOnFoot(dt);

    this.updateHerds(dt);
    this.updateCalled(dt);
    this.advanceCall();
    this.slowT += dt;
    if (this.slowT >= 0.5) {
      this.updateStrays(this.slowT);
      this.updateLost();
      if (!G.trials?.current) {
        const s=G.story;
        if (s?.has?.('game_complete') || (s?.has?.('sleeper_defeated') && !s.has('lastwater_evacuating'))) {
          this.offerLead(s.has('caravans_return'));
        } else if(this.storyLead) this.removeLead();
      }
      this.slowT = 0;
    }
    // Headless / pre-actor-manager boot: drive the camels ourselves.
    if (!G.actors) for (let i = 0; i < this.list.length; i++) this.list[i].update(dt);
    // Forget removed camels.
    for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].remove) this.list.splice(i, 1);
  }

  private updateOnFoot(dt: number) {
    const inp = G.input;
    const best = this.target;
    const motorOk = G.motor.state !== 'dead' && G.motor.state !== 'external' && G.motor.state !== 'grapple';
    const world = G.interact;
    // World logic uses this same live target for the prompt and has first use of the input.
    if (!world) this.setPrompt(best && motorOk ? this.promptFor(best) : null);
    if (world && (!world.active || world.nearest)) return;
    if (!inp || G.paused || !motorOk) return;
    if (best && inp.pressed('interact')) {
      inp.consume('interact');
      if (best.role === 'lost') this.findLost(best);
      else this.startMount(best);
      return;
    }
    // Whistle: hold interact with nothing in reach.
    if (inp.held('interact')) {
      if (!this.whistled && !best && inp.holdTime('interact') >= CAMELS_TUNING.whistleHold && !G.singer?.callerUsableHere?.()) {
        this.whistled = true;
        this.callMount();
      }
    } else this.whistled = false;
    void dt;
  }

  // --- mounting ----------------------------------------------------------------------------------

  canRide(c: Camel): boolean {
    if (!c.alive || c.rider || c.playerRiding) return false;
    if (c.role === 'caravan' || c.role === 'enemy' || c.role === 'lost' || c.state === 'caravan' || c.state === 'enemy') return false;
    if (c.state === 'flee' && c.role !== 'owned') return false;
    return this.unlocked;
  }

  /** The quest owns the retry flag and interactions. Settle both bodies and the lens before
   * announcing the ride, so the clock and camera never see the journey back to the pen. */
  restartRace(): boolean {
    const m = G.motor, c = this.owned;
    if (!c?.alive || !m || !this.unlocked || c.rider || this.phase === 'mounting' ||
        m.state === 'dead' || m.state === 'grapple' || (m.state === 'external' && !this.riding)) return false;
    const [x, z] = PEN.slots[0];
    const spot = findOpenGround(x, G.terrain.heightAt(x, z), z, 5, 0, onTerrain);
    if (!spot) return false;
    if (this.riding) this.dismount('none');
    if (!this.startMount(c)) return false;
    const yaw = Math.atan2(spot.x + 84, spot.z - 62); // Dry Sister
    c.sitting = c.exhausted = false;
    c.stamina = 1;
    c.bank = c.pitch = c.bob = 0;
    c.placeAt(spot.x, spot.z, yaw);
    this.hopFrom.copy(c.saddlePoint(_a));
    this.hopFromYaw = yaw;
    this.updateHop(CAMEL_TUNING.mountTime);
    this.writeRider(c);
    G.cam?.snap?.(yaw, -0.12);
    return true;
  }

  /** Begin the hop into the saddle (0.5 s). */
  startMount(c: Camel): boolean {
    const m = G.motor;
    if (!m || this.phase !== 'none' || !this.canRide(c)) return false;
    G.singer?.releasePlayer?.('camel');
    this.mounted = c;
    this.phase = 'mounting';
    this.hopT = 0;
    this.hopFrom.copy(m.pos);
    this.hopFromYaw = m.yaw;
    m.setExternal(true);
    m.vel.set(0, 0, 0);
    c.state = 'player';
    c.ctl.mag = 0;
    c.ctl.gait = 0;
    if (this.called === c || this.recallAttempt?.camel === c) this.stopRecall();
    if (c.role !== 'owned') c.role = 'stray';
    c.strayT = 0;
    this.setPrompt(null);
    G.cam?.setMode(G.combat?.stance==='ranged'?'first':'mount');
    return true;
  }

  private updateHop(dt: number) {
    const c = this.mounted!;
    const m = G.motor;
    if (!c || !c.alive || !m) {
      this.phase = 'none';
      this.mounted = null;
      m?.setExternal(false);
      return;
    }
    this.hopT += dt;
    const t = clamp01(this.hopT / CAMEL_TUNING.mountTime);
    const e = easeInOutCubic(t);
    c.saddlePoint(_a);
    m.pos.lerpVectors(this.hopFrom, _a, e);
    m.pos.y += Math.sin(t * Math.PI) * CAMEL_TUNING.mountArc;
    m.yaw = this.hopFromYaw + angleDelta(this.hopFromYaw, c.yaw) * e;
    if (t >= 1) {
      this.phase = 'riding';
      c.playerRiding = true;
      c.stamina = Math.max(c.stamina, 0.25);
      G.events?.emit('mount:on', { kind: 'camel', id: c.id });
      if (c.sitting) {
        c.sitting = false;
        c.playAction('getup', 0.8);
      }
    }
  }

  /** Called by the ridden camel after it moved: put the rider in the saddle. */
  writeRider(c: Camel) {
    const m = G.motor;
    if (!m || c !== this.mounted || this.phase !== 'riding') return;
    c.saddlePoint(m.pos);
    m.yaw = c.yaw;
    c.velocity(_vel);
    m.vel.copy(_vel);
    const cam = G.cam as any;
    if (cam && 'roll' in cam) cam.roll = c.bank * CAMELS_TUNING.camRollK;
  }

  private updateRidingInput(dt: number) {
    const c = this.mounted;
    const m = G.motor;
    if (!c || !m) return;
    if (!c.alive) {
      this.dismount('thrown', Math.sin(c.yaw), Math.cos(c.yaw), CAMEL_TUNING.throwForce);
      return;
    }
    if (m.state !== 'external') {
      // Someone else took the motor (cutscene, death): we are off.
      this.dismount('none');
      return;
    }
    const inp = G.input;
    if (!inp || G.paused || !inp.gameplayEnabled) {
      c.ctl.mag = 0;
      return;
    }
    let mx = inp.move.x, my = inp.move.y;
    let mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; mag = 1; }
    const camYaw = G.cam ? G.cam.yaw : m.yaw;
    const s = Math.sin(camYaw), co = Math.cos(camYaw);
    const wx = co * mx - s * my;
    const wz = -s * mx - co * my;
    if (mag > CAMEL_TUNING.deadzone) {
      c.ctl.x = wx / mag;
      c.ctl.z = wz / mag;
    }
    c.ctl.mag = mag;
    c.ctl.gait = mag <= CAMEL_TUNING.deadzone ? 0 : inp.held('dash') ? 3 : mag < CAMEL_TUNING.walkStick ? 1 : 2;

    if (inp.pressed('interact')) {
      inp.consume('interact');
      this.dismount(Math.abs(c.speed) > CAMEL_TUNING.trotSpeed ? 'leap' : 'step');
      return;
    }
    if (inp.pressed('jump')) {
      if (c.grounded && Math.abs(c.speed) >= CAMEL_TUNING.jumpMinSpeed) c.jump();
      else if (c.grounded) {
        inp.consume('jump');
        this.dismount('leap');
        return;
      }
    }
    if (inp.held('jump') && inp.holdTime('jump') >= CAMEL_TUNING.leapHold) {
      this.dismount('leap');
      return;
    }
    void dt;
  }

  /**
   * Get off. 'step' = climb down beside it, 'leap' = jump off with its velocity, 'thrown' = flung
   * (dir / force), 'none' = just release (the motor was taken by something else).
   */
  dismount(mode: 'step' | 'leap' | 'thrown' | 'none' = 'step', dirX = 0, dirZ = 0, force = 0): void {
    const c = this.mounted;
    const m = G.motor;
    const wasRiding = this.phase === 'riding';
    this.phase = 'none';
    this.mounted = null;
    if (c) {
      c.playerRiding = false;
      if (c.alive && c.state === 'player') {
        c.state = 'idle';
        c.ctl.mag = 0;
        c.aiT = 6;
      }
      c.strayT = 0;
    }
    if (m && mode !== 'none' && m.state === 'external') {
      if (c) c.saddlePoint(_a);
      else _a.copy(m.pos);
      if (c) c.velocity(_vel);
      else _vel.set(0, 0, 0);
      if (mode === 'step' && c) {
        // Down on the left side (or the right if the left is rock), on open ground the hero can
        // reach from the camel; else the nearest such ground round her; else the saddle (the
        // motor's settle and safety net take it from there).
        const spot = stepOffSpot(c);
        if (spot) m.pos.set(spot.x, spot.y, spot.z);
        else m.pos.copy(_a);
        m.vel.set(_vel.x * 0.3, 0, _vel.z * 0.3);
      } else if (mode === 'leap') {
        const T = CAMEL_TUNING;
        m.pos.copy(_a);
        // A little up and to the left, carrying the camel's speed.
        const lx = -Math.cos(c ? c.yaw : m.yaw), lz = Math.sin(c ? c.yaw : m.yaw);
        m.vel.set(_vel.x * T.leapKeep + lx * T.leapSide, T.leapUp + Math.max(0, _vel.y * 0.5), _vel.z * T.leapKeep + lz * T.leapSide);
        if (Math.hypot(_vel.x, _vel.z) > T.trotSpeed) G.cam?.punch(CAMELS_TUNING.fovLeap);
      } else if (mode === 'thrown') {
        const T = CAMEL_TUNING;
        m.pos.copy(_a);
        m.pos.y += 0.3;
        m.vel.set(_vel.x * 0.5, T.throwUp, _vel.z * 0.5);
      }
      m.setExternal(false);
      if (mode === 'thrown') {
        const l = Math.hypot(dirX, dirZ) || 1;
        m.stagger(dirX / l, dirZ / l, force + Math.hypot(_vel.x, _vel.z) * 0.4, 0.8);
        G.cam?.shake(CAMELS_TUNING.shakeThrow, 0.5);
        haptic('heavy');
      }
    } else if (m && m.state === 'external' && mode === 'none') {
      m.setExternal(false);
    }
    this.setPrompt(null);
    G.cam?.setMode(G.combat?.stance==='ranged'?'first':'third');
    const cam = G.cam as any;
    if (cam && 'roll' in cam) cam.roll = 0;
    if (c && (wasRiding || mode !== 'none')) {
      G.events?.emit('mount:off', mode === 'thrown' ? { kind: 'camel', id: c.id, thrown: true } : { kind: 'camel', id: c.id });
    }
  }

  /** Fling the rider off (hard hits, walls at speed, lancer charges). */
  throwRider(c?: Camel | null, dirX?: number, dirZ?: number, force = CAMEL_TUNING.throwForce): void {
    const cc = c ?? this.mounted;
    if (!cc || cc !== this.mounted || this.phase === 'none') return;
    this.dismount('thrown', dirX ?? Math.sin(cc.yaw), dirZ ?? Math.cos(cc.yaw), force);
  }

  // --- feel hooks called by the camel --------------------------------------------------------------

  onGallopStart(c: Camel) {
    if (c !== this.mounted) return;
    G.cam?.punch(CAMELS_TUNING.fovGallop);
    haptic('light');
  }

  onSkid(c: Camel) {
    G.events?.emit('fx:spawn', { kind: 'sand_puff', x: c.pos.x, y: c.pos.y + 0.2, z: c.pos.z, yaw: c.yaw, scale: 1.2 });
  }

  onCamelJump(c: Camel) {
    G.events?.emit('fx:spawn', { kind: 'sand_puff', x: c.pos.x, y: c.pos.y + 0.1, z: c.pos.z, scale: 0.8 });
  }

  onLand(c: Camel, impact: number) {
    if (impact < 4) return;
    G.events?.emit('fx:spawn', { kind: impact > CAMEL_TUNING.hardLand ? 'dust_ring' : 'sand_puff', x: c.pos.x, y: c.pos.y + 0.1, z: c.pos.z, scale: clamp(impact / 10, 0.5, 1.6) });
    if (c === this.mounted && impact > CAMEL_TUNING.hardLand) {
      G.cam?.shake(CAMELS_TUNING.shakeHardLand, 0.25);
      haptic('medium');
    }
  }

  onImpact(c: Camel, impact: number, nx: number, nz: number) {
    G.events?.emit('fx:spawn', { kind: 'stone_chips', x: c.pos.x - nx * c.radius, y: c.pos.y + 1.2, z: c.pos.z - nz * c.radius, dx: nx, dy: 0, dz: nz });
    if (c !== this.mounted) return;
    if (impact > CAMEL_TUNING.throwImpact) this.throwRider(c, -Math.sin(c.yaw), -Math.cos(c.yaw), impact);
    else G.cam?.shake(0.2, 0.2);
  }

  private onHit(p: { target: { id: number; kind: string }; amount: number; x: number; z: number; attacker: { id: number } | null }) {
    // Herds spook at nearby fights.
    for (const h of this.herds) {
      if (Math.hypot(p.x - h.def.x, p.z - h.def.z) < CAMELS_TUNING.herdHitSpook + h.def.r) this.spookHerd(h, p.x, p.z);
    }
    // A hard hit on the player throws them out of the saddle.
    if (this.phase !== 'riding' || !this.mounted) return;
    const pl = G.player;
    const isPlayer = (pl && p.target.id === pl.id) || p.target.kind === 'player';
    if (!isPlayer) return;
    const maxHp = Number(pl?.maxHp ?? G.rpg?.maxHp ?? 100) || 100;
    if (p.amount >= maxHp * CAMELS_TUNING.throwPlayerHitFrac) {
      const c = this.mounted;
      let dx = c.pos.x - p.x, dz = c.pos.z - p.z;
      if (p.attacker) {
        const a = G.actors?.get(p.attacker.id);
        if (a) { dx = c.pos.x - a.pos.x; dz = c.pos.z - a.pos.z; }
      }
      this.throwRider(c, dx, dz, CAMEL_TUNING.throwForce);
    }
  }

  // --- the whistle ----------------------------------------------------------------------------------

  /** Ask Patience to come. A busy approach can take a few frames to plan. */
  callMount(): boolean {
    const m = G.motor;
    const c = this.owned;
    if (!m || this.phase !== 'none' || !c?.alive || !this.unlocked || G.dungeon?.inside) {
      for (const f of this.onWhistle) f(null);
      return false;
    }
    const pos = m.pos;
    const distant = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) > CAMELS_TUNING.callTeleportDist;
    const yaw = G.cam?.yaw ?? m.yaw;
    this.planRecall(c, pos, yaw, distant, true);
    return this.advanceCall();
  }

  private openGround(x: number, z: number): boolean {
    const lim = PLAY_HALF - 6;
    if (Math.abs(x) > lim || Math.abs(z) > lim) return false;
    if (massifAt(x, z, 3)) return false;
    const t = G.terrain;
    if (!t) return true;
    if (t.slopeAt(x, z) > 0.55) return false;
    const s = t.surfaceAt(x, z);
    return s !== 'water' && s !== 'rock';
  }

  private callGround(x: number, z: number): Spot | null {
    if (!this.openGround(x,z)) return null;
    const y = G.terrain?.heightAt(x,z) ?? 0;
    if (G.physics) {
      if (!isOpenGround(x,y,z)) return null;
      const radius = CAMEL_TUNING.radius + 0.27;
      for (const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
        const hit = raycastWorld(x,y+1.15,z,dx,0,dz,radius);
        if (hit.hit && hit.ny < 0.55) return null;
      }
      if (raycastWorld(x,y+1.22,z,0,1,0,1.39).hit) return null;
    }
    return {x,y,z};
  }

  private *callOrigins(player: Spot, yaw: number): Iterable<Spot> {
    for (const run of [CAMELS_TUNING.callSpawnDist, 43, 26, 13]) {
      for (const side of [0,0.50,-0.50,1.0,-1.0,1.48,-1.48]) {
        const a = yaw + side;
        const ground = this.callGround(player.x + Math.sin(a)*run, player.z + Math.cos(a)*run);
        if (ground) yield ground;
      }
    }
  }

  private *planCall(origins: Iterable<Spot>, player: Spot, yaw: number): RecallAttempt['result'] {
    const goals: Spot[] = [];
    const near = this.callGround(player.x, player.z);
    if (near && Math.abs(near.y - player.y) < 2) goals.push(near);
    // Whistling while wading or behind a low door uses the nearest dry land.
    for (const distance of [4.5,7.5,11.5]) {
      if (goals.length >= 4) break;
      for (const off of [0,1,-1,2,-2,3,-3,4]) {
        const a = yaw + off * Math.PI / 4;
        const stop = this.callGround(player.x + Math.sin(a)*distance,player.z + Math.cos(a)*distance);
        if (stop && Math.abs(stop.y-player.y) < 3.1) goals.push(stop);
        if (goals.length >= 4) break;
      }
    }
    if (!goals.length) return null;
    const searchFrom: Spot[] = [];
    let checked = 0;
    for (const origin of origins) {
      const direct = goals.find(goal=>!G.routes || G.routes.rideLine(origin,goal));
      if (direct) return { origin, turns:[direct] };
      if (searchFrom.length < 3) searchFrom.push(origin);
      if (++checked % 4 === 0) yield;
    }
    for (const goal of goals) {
      for (const origin of searchFrom) {
        yield;
        const turns = yield* G.routes.recallPath(origin, goal);
        if (turns?.length) return { origin, turns };
      }
    }
    return null;
  }

  private planRecall(camel: Camel, pos: Spot, yaw: number, distant: boolean, signal: boolean): void {
    const player = { x:pos.x, y:pos.y, z:pos.z };
    const origins = distant ? this.callOrigins(player,yaw) : [camel.pos.clone()];
    this.recallAttempt = { result:this.planCall(origins,player,yaw), camel, player, distant, signal };
  }

  private advanceCall(): boolean {
    const attempt = this.recallAttempt;
    if (!attempt) return false;
    const { camel:c, player, distant, signal } = attempt;
    const pos = G.motor?.pos;
    if (!pos || G.player?.alive === false || !c.alive || this.phase !== 'none' || G.singer?.riding ||
      G.dungeon?.inside || G.trials?.current || Math.hypot(pos.x - player.x, pos.z - player.z) > 11) {
      this.recallAttempt = null;
      return false;
    }
    const answer = attempt.result.next();
    if (!answer.done) return true;
    this.recallAttempt = null;
    const route = answer.value;
    if (!route) {
      if (signal) for (const f of this.onWhistle) f(null);
      return false;
    }
    if (signal) {
      c.sitting = false;
      c.role = 'owned';
      c.stamina = Math.max(c.stamina, 0.8);
      c.exhausted = false;
    }
    if (distant) {
      const first = route.turns[0];
      const start = route.origin;
      c.placeAt(start.x,start.z,Math.atan2(start.x-first.x,start.z-first.z));
    }
    this.called = c;
    this.followCall(c,route.turns,player);
    if (signal) for (const f of this.onWhistle) f(c);
    return true;
  }

  private followCall(c: Camel, turns: Spot[], player: Spot): void {
    const end = turns[turns.length-1];
    // Stop at the dry meeting point itself when there is a bank, doorway or ledge
    // beside the rider. The ordinary three-metre stop could still be in the water.
    const arrival = Math.hypot(end.x-player.x,end.z-player.z) > 2.2 ? 0.9 : CAMELS_TUNING.callArrive;
    this.recall = { turns, index:0, request:{ x:player.x, y:player.y, z:player.z }, arrival, refresh:0.9, stalled:0 };
    this.callTurn(c, this.recall);
  }

  private callTurn(c: Camel, plan: Recall): void {
    const pole = plan.turns[plan.index], final = plan.index === plan.turns.length - 1;
    c.goto(pole.x, pole.z, final ? 3 : 2, final ? plan.arrival : 0.95);
  }

  private stopRecall(): void { this.called = this.recall = this.recallAttempt = null; }

  private updateCalled(dt: number) {
    const c = this.called;
    const m = G.motor;
    const plan = this.recall;
    if (!c || !m || !plan) return;
    if (!c.alive || c.playerRiding || (c.state !== 'goto' && c.state !== 'idle')) {
      this.stopRecall();
      return;
    }
    plan.refresh = Math.max(0,plan.refresh-dt);
    plan.stalled = Math.abs(c.speed) < .62 ? plan.stalled+dt : 0;
    const moved = Math.hypot(m.pos.x-plan.request.x,m.pos.z-plan.request.z) > 4.6;
    if (!this.recallAttempt && plan.refresh === 0 && (moved || plan.stalled > CAMELS_TUNING.callReplanTime)) {
      this.planRecall(c,m.pos,G.cam?.yaw ?? m.yaw,false,false);
      plan.refresh = 1.5;
    }
    const destination = plan.turns[plan.index];
    const gap = Math.hypot(c.pos.x-destination.x,c.pos.z-destination.z);
    if (plan.index + 1 < plan.turns.length && gap < 1.25) {
      plan.index++;
      this.callTurn(c,plan);
    } else if (plan.index === plan.turns.length - 1 && gap < plan.arrival + 0.24 && Math.abs(c.speed) < 0.52) {
      c.stay(false);
      this.stopRecall();
    }
  }

  // --- herds / strays / lost string ------------------------------------------------------------------

  private spookHerd(h: { camels: Camel[]; spookT: number }, x: number, z: number) {
    if (h.spookT > 0) return;
    h.spookT = 7;
    for (const c of h.camels) if (c.alive && !c.playerRiding && c.role === 'herd') c.flee(x, z, 5 + Math.random() * 3);
  }

  private updateHerds(dt: number) {
    const m = G.motor;
    for (const h of this.herds) {
      if (h.spookT > 0) h.spookT -= dt;
      if (!m || this.phase !== 'none') continue;
      const dx = m.pos.x - h.def.x, dz = m.pos.z - h.def.z;
      if (dx * dx + dz * dz > (h.def.r + 20) ** 2) continue;
      const threat = m.speed > CAMELS_TUNING.herdSpookSpeed || !!G.combat?.inCombat;
      if (!threat) continue;
      for (const c of h.camels) {
        if (!c.alive || c.role !== 'herd') continue;
        if (Math.hypot(c.pos.x - m.pos.x, c.pos.z - m.pos.z) < CAMELS_TUNING.herdSpookDist) {
          this.spookHerd(h, m.pos.x, m.pos.z);
          break;
        }
      }
    }
  }

  private updateStrays(dt: number) {
    const m = G.motor;
    for (const c of this.list) {
      if (!c.alive || c.playerRiding || c.role !== 'stray' || c.state === 'enemy') continue;
      c.strayT += dt;
      if (c.strayT < CAMELS_TUNING.strayTime) continue;
      const far = !m || Math.hypot(c.pos.x - m.pos.x, c.pos.z - m.pos.z) > CAMELS_TUNING.strayHideDist;
      const homeFar = !m || Math.hypot(c.home.x - m.pos.x, c.home.z - m.pos.z) > CAMELS_TUNING.strayHideDist * 0.6;
      if (!far || !homeFar) continue;
      if (c.homeRole === 'enemy' || c.homeRole === 'lost') {
        // A riderless raider camel (or a found stray) wanders off for good.
        c.remove = true;
        continue;
      }
      c.role = c.homeRole;
      c.placeAt(c.home.x, c.home.z, c.home.yaw);
      c.stay(c.role === 'pen' || c.role === 'camp');
      c.strayT = 0;
    }
  }

  private lostQuestActive(): boolean {
    const q = G.quests;
    return !!q && typeof q.status === 'function' && q.status('side_lost_string') === 'active';
  }

  private updateLost() {
    const active = this.lostQuestActive();
    for (const l of LOST_CAMELS) {
      const found = !!G.story?.has?.(`mounts_found:${l.id}`);
      const c = this.lost.get(l.id);
      if (active && !found && !c) {
        const nc = this.spawn({ x: l.x, z: l.z, yaw: hashString(l.id) % 6, seed: hashString(l.id), saddled: false, packs: false, role: 'lost', name: l.name });
        nc.lostId = l.id;
        nc.home.x = l.x;
        nc.home.z = l.z;
        nc.homeR = 6;
        nc.state = 'graze';
        this.lost.set(l.id, nc);
      } else if (c && (!active || found) && c.role === 'lost') {
        // Quest gone: quietly drop the camel when nobody is looking.
        const m = G.motor;
        if (!m || Math.hypot(c.pos.x - m.pos.x, c.pos.z - m.pos.z) > 80) {
          c.remove = true;
          this.lost.delete(l.id);
        }
      }
    }
  }

  private findLost(c: Camel) {
    const id = c.lostId;
    if (!id) return;
    G.story?.set?.(`mounts_found:${id}`, true);
    G.events?.emit('world:interact', { id, kind: 'camel' });
    // It knows its way home now: a stray that goes back when unobserved.
    c.role = 'stray';
    c.homeRole = 'lost';
    c.state = 'idle';
    c.lostId = '';
    c.playAction('alert', 1);
    this.lost.delete(id);
  }

  getLeadHalter(out:THREE.Vector3):boolean {
    const c=this.storyLead;
    if(!c?.alive || c.remove) return false;
    if(!c.body?.point('halter',out)) {
      out.copy(c.pos);
      out.x-=1.52*Math.sin(c.yaw);
      out.y+=2.13;
      out.z-=1.52*Math.cos(c.yaw);
    }
    return true;
  }

  private removeLead() {
    if(this.storyLead) {
      this.storyLead.remove=true;
      if(!G.actors)this.storyLead.dispose();
      this.storyLead=null;
    }
  }

  private offerLead(found:boolean) {
    const seed=hashString(found?'lost_camel_oldsalt':'hask_gate_loan');
    if(this.storyLead?.seed===seed&&this.storyLead.alive&&!this.storyLead.remove)return;
    // Reconcile a found stray still resident in the world, including a find
    // finished after the credits. Never take a living mount from under a rider.
    if(found) {
      for(const c of this.list) if(c.seed===seed&&!c.remove) {
        if (c===this.mounted || c.playerRiding) return;
        c.remove=true;
      }
      this.lost.delete('lost_camel_oldsalt');
    }
    this.removeLead();
    const x=-10.7,z=54.5,yaw=Math.atan2(x+11.25,z-51.45);
    const lead=this.storyLead=this.spawn({x,z,yaw,seed,role:'caravan',packs:true,
      saddled:false,name:found?'Old Salt':'Hask’s loan'});
    lead.external=true;
    lead.state='caravan';
    lead.playAction('alert',.85);
  }

  private sendLostHome() {
    for (const c of this.list) if (c.homeRole === 'lost') c.strayT = CAMELS_TUNING.strayTime;
  }

  // --- prompt ----------------------------------------------------------------------------------------

  private setPrompt(text: string | null) {
    if (text === this.prompt) return;
    const had = this.prompt !== null;
    this.prompt = text;
    if (text) G.events?.emit('ui:prompt', { text, action: 'interact' });
    else if (had) G.events?.emit('ui:prompt', { text: null });
  }

  promptFor(c: Camel): string {
    return c.role === 'lost' ? `Calm ${c.displayName}` : `Ride ${c.role === 'owned' ? c.displayName : 'camel'}`;
  }

  /** Live on-foot candidate for both the shared prompt and the mount action. */
  get target(): Camel | null {
    const mp = G.motor?.pos;
    if (!mp || this.phase !== 'none') return null;
    let best: Camel | null = null, bestD = Infinity;
    for (const c of this.list) {
      if (!c.alive || c.remove || Math.abs(c.pos.y - mp.y) > 3) continue;
      if (!(this.canRide(c) || (c.role === 'lost' && c.lostId))) continue;
      const d = Math.hypot(c.pos.x - mp.x, c.pos.z - mp.z);
      if (d > CAMEL_TUNING.mountRange + c.radius || d >= bestD) continue;
      bestD = d;
      best = c;
    }
    return best;
  }

  // --- save ------------------------------------------------------------------------------------------

  /** Where Patience stands, or null (she goes home on load) when that is not open ground. */
  saveState(): { x: number; z: number; yaw: number } | null {
    const c = this.owned;
    if (!c) return null;
    if (!Number.isFinite(c.pos.x + c.pos.z + c.yaw)) return null;
    if (G.physics && !isOpenGround(c.pos.x, G.terrain ? G.terrain.heightAt(c.pos.x, c.pos.z) : c.pos.y, c.pos.z)) return null;
    return { x: +c.pos.x.toFixed(2), z: +c.pos.z.toFixed(2), yaw: +c.yaw.toFixed(3) };
  }

  /**
   * Put Patience back where the save left her. `sameWorld` false (the world changed since the save):
   * she stays at her pen. Otherwise the spot must be open ground on the terrain (the nearest such
   * spot within 10 m), else the pen.
   */
  loadState(d: { x?: number; z?: number; yaw?: number } | null | undefined, sameWorld = true) {
    this.stopRecall();
    const c = this.owned;
    if (!c || !d || typeof d.x !== 'number' || typeof d.z !== 'number' || !Number.isFinite(d.x + d.z)) return;
    if (!sameWorld) return;
    const lim = PLAY_HALF - 2;
    let x = clamp(d.x, -lim, lim), z = clamp(d.z, -lim, lim);
    if (G.physics && G.terrain) {
      const s = findOpenGround(x, G.terrain.heightAt(x, z), z, 10, 0, onTerrain);
      if (!s) return;
      x = s.x; z = s.z;
    }
    if (this.phase !== 'none') this.dismount('none');
    c.placeAt(x, z, typeof d.yaw === 'number' && Number.isFinite(d.yaw) ? d.yaw : c.yaw);
    c.stay(false);
  }

  resetState() {
    this.stopRecall();
    this.removeLead();
    const c = this.owned;
    if (!c) return;
    if (this.phase !== 'none') this.dismount('none');
    c.placeAt(c.home.x, c.home.z, c.home.yaw);
    c.stay(false);
  }

  dispose() {
    this.stopRecall();
    this.removeLead();
    for (const f of this.offs) f();
    this.offs.length = 0;
  }
}

void _b;
void dampAngle;
