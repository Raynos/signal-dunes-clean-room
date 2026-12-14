// A camel: one Actor with its own little terrain motor. The same motor serves the player in the
// saddle, an enemy rider brain (via `steer`), the herd / pen / caravan AI and the whistle call.
//
// Motor: heading + forward speed on the baked heightfield. Gaits walk / trot / gallop with gait
// specific acceleration, turn rate and stride; a "gather" before the gallop surge, skids on hard
// stops, slows on climbs, leaves the ground where the dune falls away faster than gravity (crest
// launches and bounds down slip faces), a small jump, stamina for the gallop, walls (massif
// footprints, steep rock, static colliders) that deflect the mount. Combat hits can throw the rider.
//
// No meshes here: the body comes from `G.visuals.camel()`; we only write its pose.

import * as THREE from 'three';
import { G } from '../core/g';
import { Listening } from './listening';
import { Hoofbeats } from './hoofbeats';
import { Actor, type HitInfo, type HitResult } from '../entities/actor';
import type { CreatureAction, CreatureVisual } from '../core/contracts';
import type { SurfaceKind } from '../world/height';
import { massifD } from '../world/height';
import { MASSIFS, PLAY_HALF } from '../world/zone';
import { angleDelta, clamp, clamp01, damp, dampAngle, lerp } from '../core/math';
import type { Ball } from '@dimforge/rapier3d-compat';
import { raycastWorld, GROUP, groups } from '../core/physics';

export const CAMEL_TUNING = {
  // --- gaits (m/s) ---------------------------------------------------------------------------
  walkSpeed: 2.4,
  trotSpeed: 7.5,
  /** Preserve road patrol, recall and charge cadence outside the player's saddle. */
  roadTrot: 5.5,
  gallopSpeed: 11.5,
  /** Stick deflection below which the camel walks (above: trot; dash: gallop). */
  walkStick: 0.55,
  deadzone: 0.08,
  accelWalk: 2.6,
  accelTrot: 4.0,
  accelGallop: 5.4,
  /** Gallop start: a short "gather" (weight sinks onto the haunches, little acceleration)... */
  gatherTime: 0.32,
  gatherAccelScale: 0.3,
  /** ...then the surge (acceleration multiplier for `surgeTime`). */
  surgeTime: 0.7,
  surgeAccelScale: 1.7,
  decel: 6.0,
  skidDecel: 15,
  skidMinSpeed: 7,
  skidTime: 0.5,
  // --- turning (rad/s at each gait) -----------------------------------------------------------
  turnStand: 2.6,
  turnWalk: 2.2,
  turnTrot: 1.55,
  turnGallop: 0.95,
  /** How fast the yaw rate reaches the wanted one (1/s): the weight of the body. */
  turnResponse: 5,
  airTurnScale: 0.2,
  /** Velocity heading follows the body heading at this rate (1/s) at a gallop: drift in turns. */
  gallopGrip: 4.5,
  skidGrip: 1.8,
  leanK: 0.034,
  maxBank: 0.32,
  // --- terrain ---------------------------------------------------------------------------------
  /** Uphill grade (rise/run) at which the climb slow-down is full. */
  climbGradeMax: 0.75,
  climbSlow: 0.6,
  /** Loose sand steeper than this cannot be climbed (the camel slithers back). */
  sandMaxGrade: 0.86,
  downhillBonus: 0.18,
  /** Non-sand grade ahead that counts as a wall. */
  wallGrade: 1.4,
  gravity: 24,
  /** Leave the ground when it falls away faster than gravity * this (crest launch). */
  launchSlack: 1.35,
  jumpVel: 7.2,
  jumpMinSpeed: 2.5,
  hardLand: 9,
  // --- stamina (gallop) ------------------------------------------------------------------------
  staminaDrain: 0.11,
  staminaRegen: 0.16,
  staminaResume: 0.3,
  // --- body ------------------------------------------------------------------------------------
  hp: 140,
  radius: 0.85,
  height: 2.3,
  saddleHeight: 2.0,
  saddleForward: -0.15,
  /** Vertical saddle bob amplitude (m) at walk / trot / gallop. */
  bobWalk: 0.035,
  bobTrot: 0.07,
  bobGallop: 0.1,
  strideWalk: 1.7,
  strideTrot: 2.7,
  strideGallop: 4.6,
  // --- rider -----------------------------------------------------------------------------------
  mountRange: 2.2,
  mountTime: 0.5,
  mountArc: 0.9,
  /** Hold jump this long in the saddle to leap off. */
  leapHold: 0.45,
  leapUp: 7.5,
  leapSide: 2.2,
  leapKeep: 0.95,
  /** Wall impact speed (m/s into the wall) that braces the animal. */
  hardImpact: 6.5,
  /** A hit on the camel worth this fraction of its max hp (or stagger >= 1) throws the rider. */
  throwHitFrac: 0.25,
  throwUp: 6,
  throwForce: 7,
  // --- streaming / AI --------------------------------------------------------------------------
  bodyIn: 170,
  bodyOut: 200,
  /** Beyond this from the player, idle AI camels freeze (timers only). */
  freezeDist: 190,
  arriveDist: 3,
};

export type CamelState = 'idle' | 'graze' | 'wander' | 'flee' | 'goto' | 'player' | 'enemy' | 'caravan' | 'dead';
export type CamelRole = 'owned' | 'pen' | 'herd' | 'camp' | 'caravan' | 'enemy' | 'lost' | 'stray';

/** (camel, foot 0..3, strength 0..2, surface, x, y, z). Called on every hoof fall of a camel near the player. */
export type HoofListener = (camel: Camel, foot: number, strength: number, surface: SurfaceKind, x: number, y: number, z: number) => void;
export const CAMEL_HOOF: HoofListener[] = [];

const _v = new THREE.Vector3();
const _n = { x: 0, y: 0, z: 0 };
const shoulder = new THREE.Vector3(), tangent = new THREE.Vector3();
const rotation={x:0,y:0,z:0,w:1};
const RAILS=groups(0xffff,GROUP.STATIC);

export interface CamelOpts {
  x: number;
  z: number;
  yaw?: number;
  seed?: number;
  saddled?: boolean;
  packs?: boolean;
  armoured?: boolean;
  captain?: boolean;
  role?: CamelRole;
  name?: string;
}

export class Camel extends Actor {
  kind = 'camel';
  role: CamelRole;
  /** The role it goes back to when left alone (a pen camel ridden away is a 'stray' for a while). */
  homeRole: CamelRole;
  readonly seed: number;
  readonly saddled: boolean;
  readonly packs: boolean;
  readonly armoured: boolean;
  readonly captain: boolean;
  body: CreatureVisual | null = null;
  /** Tether / herd centre / camp. */
  readonly home = { x: 0, z: 0, yaw: 0 };
  homeR = 0;

  // --- control (written by the rider: player system, enemy brain, AI) --------------------------
  /** World direction (unit x,z), magnitude 0..1, gait 0 stop / 1 walk / 2 trot / 3 gallop. */
  readonly ctl = { x: 0, z: -1, mag: 0, gait: 0, jump: false };
  state: CamelState = 'idle';
  /** Set by caravans: someone else writes pos / yaw / speed; the camel only poses. */
  external = false;

  // --- motor read-outs -------------------------------------------------------------------------
  /** Forward speed, m/s (negative while slithering back down a face). */
  speed = 0;
  /** Heading of the velocity (drifts behind `yaw` in fast turns / skids). */
  moveYaw = 0;
  yawRate = 0;
  grounded = true;
  airTime = 0;
  /** 0..1 gallop stamina. */
  stamina = 1;
  exhausted = false;
  skidding = false;
  /** 0..1 while gathering into a gallop. */
  gather = 0;
  /** Current gait from speed: 0 stand, 1 walk, 2 trot, 3 gallop. */
  gait = 0;
  /** Stride phase 0..1 (one full cycle of all four feet). */
  stride = 0;
  /** Saddle bob (m) this frame. */
  bob = 0;
  bank = 0;
  pitch = 0;
  surface: SurfaceKind = 'sand';
  sitting = false;
  /** The actor riding it (enemy rider), if any. The player is `playerRiding`. */
  rider: Actor | null = null;
  playerRiding = false;
  /** Seconds since the last wall impact, and its speed. */
  sinceImpact = 99;
  lastImpact = 0;

  // --- AI --------------------------------------------------------------------------------------
  readonly target = { x: 0, z: 0 };
  targetGait = 1;
  arriveR = CAMEL_TUNING.arriveDist;
  aiT = 0;
  fleeT = 0;
  readonly fleeFrom = { x: 0, z: 0 };
  /** Seconds the camel has been left alone away from home (strays wander back). */
  strayT = 0;
  /** Display name for prompts ('Patience', 'camel'). */
  displayName = 'camel';
  /** Lost-string interact id (side quest), when role is 'lost'. */
  lostId = '';

  // --- private ----------------------------------------------------------------------------------
  private action: CreatureAction = 'idle';
  private actionT = 0;
  private actionDur = 0;
  private readonly ears = new Listening();
  private skidT = 0;
  private gatherT = 0;
  private surgeT = 0;
  private prevGaitCtl = 0;
  private vy = 0;
  private stuckT = 0;
  private readonly steps = new Hoofbeats();
  private followingGround = false;
  private girth?: Ball;
  private flash = 0;
  private deadT = -1;
  private distToPlayer = 0;
  private frozenDt = 0;

  constructor(o: CamelOpts) {
    super();
    this.faction = 'neutral';
    this.targetable = false;
    this.seed = o.seed ?? ((Math.random() * 1e9) | 0);
    this.saddled = o.saddled ?? true;
    this.packs = o.packs ?? false;
    this.armoured = o.armoured ?? false;
    this.captain = o.captain ?? false;
    this.role = o.role ?? 'herd';
    this.homeRole = this.role;
    this.name = o.name ?? 'Camel';
    this.displayName = o.name ?? 'camel';
    this.radius = CAMEL_TUNING.radius;
    this.height = CAMEL_TUNING.height;
    this.hp = this.maxHp = CAMEL_TUNING.hp;
    this.placeAt(o.x, o.z, o.yaw ?? 0);
    this.home.x = o.x;
    this.home.z = o.z;
    this.home.yaw = this.yaw;
  }

  // --- public API ---------------------------------------------------------------------------------

  /** Teleport to a point on the ground, standing still. */
  placeAt(x: number, z: number, yaw = this.yaw) {
    const lim = PLAY_HALF - 2;
    x = clamp(x, -lim, lim);
    z = clamp(z, -lim, lim);
    this.pos.set(x, G.terrain ? G.terrain.heightAt(x, z) : 0, z);
    this.ears.quiet();
    this.steps.reset();
    this.followingGround = false;
    this.yaw = this.moveYaw = yaw;
    this.speed = 0;
    this.vy = 0;
    this.yawRate = 0;
    this.grounded = true;
    this.vel.set(0, 0, 0);
    this.syncRoot();
  }

  /** Give the camel to a rider actor (enemy brains), or null when the rider is pulled off. */
  setRider(a: Actor | null) {
    if (a === this.rider) return;
    this.rider = a;
    if (a) {
      this.state = 'enemy';
      this.role = 'enemy';
      this.sitting = false;
    } else if (this.alive && this.state === 'enemy') {
      // Riderless: bolt, then stay out in the sand as a stray anyone can take.
      this.role = 'stray';
      this.state = 'idle'; // release enemy control before asking the herd AI to flee
      this.flee(this.pos.x + Math.sin(this.yaw) * 5, this.pos.z + Math.cos(this.yaw) * 5, 5);
    }
  }

  /** Drive it (rider brains): world direction, gait 0..3 (or 'walk' | 'trot' | 'gallop'). */
  steer(dirX: number, dirZ: number, gait: number | 'stop' | 'walk' | 'trot' | 'gallop') {
    const g = typeof gait === 'number' ? gait : gait === 'stop' ? 0 : gait === 'walk' ? 1 : gait === 'trot' ? 2 : 3;
    const l = Math.hypot(dirX, dirZ);
    if (l > 1e-4) {
      this.ctl.x = dirX / l;
      this.ctl.z = dirZ / l;
      this.ctl.mag = Math.min(1, l > 1 ? 1 : Math.max(l, g > 0 ? 1 : 0));
    } else {
      this.ctl.mag = 0;
    }
    this.ctl.gait = g;
  }

  /** Small jump (needs some speed). */
  jump() {
    this.ctl.jump = true;
  }

  goto(x: number, z: number, gait: number, arrive = CAMEL_TUNING.arriveDist) {
    this.target.x = x;
    this.target.z = z;
    this.targetGait = gait;
    this.arriveR = arrive;
    this.state = 'goto';
    this.sitting = false;
    this.stuckT = 0;
  }

  flee(fromX: number, fromZ: number, seconds: number) {
    if (this.state === 'player' || this.state === 'enemy' || this.state === 'caravan' || !this.alive) return;
    this.fleeFrom.x = fromX;
    this.fleeFrom.z = fromZ;
    this.fleeT = seconds;
    this.state = 'flee';
    if (this.sitting) this.playAction('getup', 0.7);
    this.sitting = false;
  }

  /** Stand (or sit) still. */
  stay(sit = false) {
    if (this.state === 'player' || this.state === 'enemy' || this.state === 'caravan' || !this.alive) return;
    this.state = 'idle';
    this.ctl.mag = 0;
    if (sit && !this.sitting) this.playAction('sit', 1.0);
    this.sitting = sit;
  }

  /** Where the rider's feet go: on the saddle, following lean and bob. */
  saddlePoint(out: THREE.Vector3): THREE.Vector3 {
    const T = CAMEL_TUNING;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const h = (this.sitting ? T.saddleHeight * 0.45 : T.saddleHeight) + this.bob;
    // bank > 0 leans left: the saddle swings left by h*sin(bank). Left = (-cos, 0, sin).
    const side = Math.sin(this.bank) * h;
    const fwd = T.saddleForward + Math.sin(this.pitch) * 0.2;
    return out.set(
      this.pos.x - s * fwd - c * side,
      this.pos.y + h * Math.cos(this.bank),
      this.pos.z - c * fwd + s * side,
    );
  }

  playAction(a: CreatureAction, dur: number) {
    this.action = a;
    this.actionT = 0;
    this.actionDur = dur;
  }

  get currentAction(): CreatureAction {
    return this.action;
  }

  /** Create / drop the render body depending on distance (call with the distance to the player). */
  streamBody(dist: number) {
    if (!this.body && dist < CAMEL_TUNING.bodyIn && G.visuals && typeof G.visuals.camel === 'function') {
      try {
        this.body = G.visuals.camel({ seed: this.seed, saddled: this.saddled, packs: this.packs, armoured: this.armoured, captain:this.captain });
        this.root.add(this.body.root);
        this.body.root.position.set(0, 0, 0);
        this.body.root.rotation.set(0, 0, 0);
      } catch (err) {
        console.warn('[camel] visuals.camel failed', err);
        this.body = null;
      }
    } else if (this.body && dist > CAMEL_TUNING.bodyOut && !this.playerRiding) {
      this.dropBody();
    }
  }

  private dropBody() {
    if (!this.body) return;
    this.root.remove(this.body.root);
    this.body.dispose();
    this.body = null;
  }

  override dispose(): void {
    this.dropBody();
  }

  // --- damage ----------------------------------------------------------------------------------------

  protected override resolveDamage(hit: HitInfo): HitResult {
    // The player's own camel never dies: it collapses and gets up again.
    if (this.role === 'owned') return { dealt: Math.min(hit.amount, Math.max(0, this.hp - 1)), killed: false };
    return { dealt: hit.amount, killed: false };
  }

  protected override onDamaged(hit: HitInfo, res: HitResult): void {
    this.flash = 1;
    const T = CAMEL_TUNING;
    const big = res.dealt >= this.maxHp * T.throwHitFrac || (hit.stagger ?? 0) >= 1 || (hit.knockback ?? 0) >= 9;
    if (big) this.playAction('stagger', 0.6);
    else if (this.action === 'idle') this.playAction('hit', 0.3);
    if (this.playerRiding && big) {
      G.camels?.throwRider?.(this, hit.dirX ?? Math.sin(this.yaw), hit.dirZ ?? Math.cos(this.yaw), T.throwForce);
    }
    if (this.role === 'owned' && this.hp <= 1 && !this.playerRiding) {
      this.playAction('down', 2.5);
      this.hp = this.maxHp * 0.5;
    }
    if (!this.playerRiding && this.state !== 'enemy' && this.state !== 'caravan') {
      const ax = hit.attacker ? hit.attacker.pos.x : this.pos.x - (hit.dirX ?? 0);
      const az = hit.attacker ? hit.attacker.pos.z : this.pos.z - (hit.dirZ ?? 0);
      this.flee(ax, az, this.role === 'owned' ? 2.5 : 6);
    }
  }

  protected override onKilled(_hit: HitInfo): void {
    if (this.playerRiding) G.camels?.throwRider?.(this, Math.sin(this.yaw), Math.cos(this.yaw), CAMEL_TUNING.throwForce);
    if (this.rider) {
      const r = this.rider;
      this.rider = null;
      (r as any).onMountLost?.(this);
    }
    this.state = 'dead';
    this.deadT = 0;
    this.speed = 0;
    this.playAction('die', 1.6);
  }

  // --- frame ---------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    const mp = G.motor?.pos;
    this.distToPlayer = mp ? Math.hypot(mp.x - this.pos.x, mp.z - this.pos.z) : 0;
    this.streamBody(this.distToPlayer);

    if (!this.alive) {
      this.deadT += dt;
      // Carcasses linger, then go (unless someone is close enough to watch).
      if (this.deadT > 40 && this.distToPlayer > 60) this.remove = true;
      this.poseOut(dt);
      return;
    }

    // Far idle camels freeze (timers only): the herd / pen will look the same when you get back.
    const frozen = this.distToPlayer > CAMEL_TUNING.freezeDist && !this.playerRiding && this.state !== 'enemy'
      && this.state !== 'goto' && !this.external;
    if (frozen) {
      this.frozenDt += dt;
      if (this.frozenDt < 0.5) return;
      dt = this.frozenDt;
      this.frozenDt = 0;
      this.think(dt);
      return;
    }
    this.frozenDt = 0;

    this.think(dt);
    if (!this.external) this.step(dt);
    else this.externalStride(dt);
    this.ctl.jump = false;
    this.sinceImpact += dt;
    this.poseOut(dt);
    if (this.playerRiding) G.camels?.writeRider?.(this);
  }

  /** AI: fills `ctl` for the states that drive themselves. */
  private think(dt: number) {
    const T = CAMEL_TUNING;
    this.aiT -= dt;
    switch (this.state) {
      case 'idle':
      case 'graze': {
        this.ctl.mag = 0;
        if (this.role === 'herd' && this.aiT <= 0) {
          // Pick a new grazing spot inside the herd circle.
          const a = rand(this) * Math.PI * 2;
          const r = Math.sqrt(rand(this)) * this.homeR;
          this.goto(this.home.x + Math.cos(a) * r, this.home.z + Math.sin(a) * r, 1, 1.5);
          this.aiT = 8 + rand(this) * 10;
        } else if (this.state === 'idle' && this.aiT <= 0 && !this.sitting && (this.role === 'pen' || this.role === 'camp' || this.role === 'owned')) {
          // Tethered camels fold down for a rest now and then.
          if (rand(this) < 0.5) this.stay(true);
          this.aiT = 10 + rand(this) * 20;
        }
        break;
      }
      case 'goto': {
        const dx = this.target.x - this.pos.x;
        const dz = this.target.z - this.pos.z;
        const d = Math.hypot(dx, dz);
        if (d < this.arriveR) {
          this.ctl.mag = 0;
          if (Math.abs(this.speed) < 0.3) {
            this.state = this.role === 'herd' ? 'graze' : 'idle';
            this.aiT = this.role === 'herd' ? 6 + rand(this) * 10 : 8;
            if (this.role === 'herd') this.playAction('work', this.aiT);
          }
          break;
        }
        // Slow to a walk for the last few metres.
        const gait = d < 6 ? Math.min(this.targetGait, 1) : d < 16 ? Math.min(this.targetGait, 2) : this.targetGait;
        this.ctl.x = dx / d;
        this.ctl.z = dz / d;
        this.ctl.mag = 1;
        this.ctl.gait = gait;
        this.avoid();
        if (Math.abs(this.speed) < 0.4 && this.targetGait > 0) this.stuckT += dt;
        else this.stuckT = 0;
        break;
      }
      case 'flee': {
        this.fleeT -= dt;
        let dx = this.pos.x - this.fleeFrom.x;
        let dz = this.pos.z - this.fleeFrom.z;
        const d = Math.hypot(dx, dz) || 1;
        dx /= d;
        dz /= d;
        // Bend away from home-leash so herds do not scatter across the whole zone.
        if (this.homeR > 0) {
          const hx = this.home.x - this.pos.x;
          const hz = this.home.z - this.pos.z;
          const hd = Math.hypot(hx, hz);
          if (hd > this.homeR * 3) {
            dx += (hx / hd) * 0.8;
            dz += (hz / hd) * 0.8;
          }
        }
        this.ctl.x = dx;
        this.ctl.z = dz;
        const l = Math.hypot(dx, dz) || 1;
        this.ctl.x /= l;
        this.ctl.z /= l;
        this.ctl.mag = 1;
        this.ctl.gait = this.fleeT > 2 ? 3 : 2;
        this.avoid();
        if (this.fleeT <= 0) {
          this.state = 'idle';
          this.aiT = 2 + rand(this) * 3;
          this.ctl.mag = 0;
        }
        break;
      }
      default:
        break; // player / enemy write ctl themselves; caravan is external
    }
    void T;
  }

  /** Bend `ctl` away from walls / massifs ahead (cheap whisker probes). */
  private avoid() {
    const lookD = 4 + Math.abs(this.speed) * 0.9;
    const x = this.pos.x, z = this.pos.z;
    const cx = this.ctl.x, cz = this.ctl.z;
    if (!this.blockedProbe(x + cx * lookD, z + cz * lookD)) return;
    // Try rotating the wish direction both ways.
    for (let k = 1; k <= 4; k++) {
      const a = k * 0.45;
      for (let sgn = -1; sgn <= 1; sgn += 2) {
        const ca = Math.cos(a * sgn), sa = Math.sin(a * sgn);
        const rx = cx * ca - cz * sa;
        const rz = cx * sa + cz * ca;
        if (!this.blockedProbe(x + rx * lookD, z + rz * lookD)) {
          this.ctl.x = rx;
          this.ctl.z = rz;
          return;
        }
      }
    }
  }

  private blockedProbe(x: number, z: number): boolean {
    const lim = PLAY_HALF - 3;
    if (x < -lim || x > lim || z < -lim || z > lim) return true;
    if (massifAt(x, z, this.radius + 1.5)) return true;
    const t = G.terrain;
    if (!t) return false;
    const g = (t.heightAt(x, z) - this.pos.y) / Math.max(1, Math.hypot(x - this.pos.x, z - this.pos.z));
    return g > CAMEL_TUNING.sandMaxGrade;
  }

  /** The motor. */
  step(dt: number) {
    const T = CAMEL_TUNING;
    const trot=this.playerRiding?T.trotSpeed:T.roadTrot;
    const ter = G.terrain;
    const c = this.ctl;

    // --- wanted gait ---
    let gait = c.mag > T.deadzone ? c.gait : 0;
    const busy = this.action === 'getup' || this.action === 'sit' || this.action === 'down' || this.action === 'stagger';
    if (busy && this.actionT < this.actionDur) gait = 0;
    if (this.sitting && gait > 0) {
      this.sitting = false;
      this.playAction('getup', 0.8);
      gait = 0;
    }
    if (gait === 3 && this.exhausted) gait = 2;

    // gather -> surge when a gallop is asked for from below a trot
    if (gait === 3 && this.prevGaitCtl < 3 && this.speed < trot + 1 && this.grounded) {
      this.gatherT = T.gatherTime;
      this.surgeT = 0;
      if (this.playerRiding) G.camels?.onGallopStart?.(this);
    }
    this.prevGaitCtl = gait;

    // --- stamina ---
    const galloping = gait === 3 && this.speed > trot;
    if (galloping) {
      this.stamina -= T.staminaDrain * dt;
      if (this.stamina <= 0) {
        this.stamina = 0;
        this.exhausted = true;
      }
    } else {
      this.stamina = Math.min(1, this.stamina + T.staminaRegen * (gait <= 1 ? 1.5 : 1) * dt);
      if (this.exhausted && this.stamina >= T.staminaResume) this.exhausted = false;
    }

    // --- turning ---
    const sp = Math.abs(this.speed);
    let err = 0;
    if (c.mag > T.deadzone) err = angleDelta(this.yaw, Math.atan2(-c.x, -c.z));
    let maxTurn: number;
    if (sp <= T.walkSpeed) maxTurn = lerp(T.turnStand, T.turnWalk, sp / T.walkSpeed);
    else if (sp <= trot) maxTurn = lerp(T.turnWalk, T.turnTrot, (sp - T.walkSpeed) / (trot - T.walkSpeed));
    else maxTurn = lerp(T.turnTrot, T.turnGallop, clamp01((sp - trot) / (T.gallopSpeed - trot)));
    if (!this.grounded) maxTurn *= T.airTurnScale;
    if (busy) maxTurn *= 0.3;
    const wantRate = clamp(err * 3, -maxTurn, maxTurn);
    this.yawRate = damp(this.yawRate, wantRate, T.turnResponse, dt);
    this.yaw += this.yawRate * dt;
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    else if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    // --- target speed ---
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    const fx = -sy, fz = -cy;
    let target = gait === 0 ? 0 : gait === 1 ? T.walkSpeed * clamp(c.mag / T.walkStick, 0.45, 1)
      : gait === 2 ? trot : T.gallopSpeed;
    if (this.role === 'owned' && G.story?.has?.('camel_saddle_racing')) target *= 1.08;
    const ae = Math.abs(err);
    if (ae > 1.1) target *= clamp(1.55 - ae * 0.45, 0.2, 1); // too far round: slow and pivot

    const x = this.pos.x, z = this.pos.z;
    let grade = 0;
    if (ter) {
      grade = (ter.heightAt(x + fx * 1.6, z + fz * 1.6) - ter.heightAt(x - fx * 1.6, z - fz * 1.6)) / 3.2;
      this.surface = sp > 0.2 || this.surface === undefined ? ter.surfaceAt(x, z) : this.surface;
    }
    const loose = this.surface === 'sand' || this.surface === 'ash';
    let slither = false;
    if (grade > 0) {
      target *= 1 - T.climbSlow * clamp01(grade / T.climbGradeMax);
      if (loose && grade > T.sandMaxGrade && this.grounded) slither = true;
    } else {
      target *= 1 + T.downhillBonus * clamp01(-grade / 0.6);
    }

    // --- speed ---
    if (this.grounded) {
      if (slither) {
        this.speed = Math.max(-2, this.speed - T.skidDecel * dt);
      } else if (target > this.speed) {
        let a = gait >= 3 ? T.accelGallop : gait === 2 ? T.accelTrot : T.accelWalk;
        if (this.gatherT > 0) a *= T.gatherAccelScale;
        else if (this.surgeT > 0) a *= T.surgeAccelScale;
        // Accelerating out of a backward slither is quick.
        if (this.speed < 0) a = Math.max(a, 6);
        this.speed = Math.min(target, this.speed + a * dt);
      } else {
        this.speed = Math.max(target, this.speed - (this.skidT > 0 ? T.skidDecel : T.decel) * dt);
      }
    }
    // gather timers
    if (this.gatherT > 0) {
      this.gatherT -= dt;
      if (this.gatherT <= 0) this.surgeT = T.surgeTime;
    } else if (this.surgeT > 0) this.surgeT -= dt;
    this.gather = this.gatherT > 0 ? 1 - this.gatherT / T.gatherTime : 0;

    // skid: hard stop (or hard reversal) from speed
    if (this.grounded && this.skidT <= 0 && this.speed > T.skidMinSpeed && (target < this.speed * 0.45)) {
      this.skidT = T.skidTime;
      if (this.distToPlayer < 80) G.camels?.onSkid?.(this);
    }
    if (this.skidT > 0) this.skidT -= dt;
    this.skidding = this.skidT > 0 && this.speed > 2;

    // velocity heading drifts behind the body at speed
    const grip = this.skidding ? T.skidGrip : lerp(16, T.gallopGrip, clamp01((sp - trot) / (T.gallopSpeed - trot)));
    this.moveYaw = this.grounded ? dampAngle(this.moveYaw, this.yaw, grip, dt) : this.moveYaw;
    let vx = -Math.sin(this.moveYaw) * this.speed;
    let vz = -Math.cos(this.moveYaw) * this.speed;
    if (slither && ter) {
      // slide straight down the face
      const gx = (ter.heightAt(x + 0.8, z) - ter.heightAt(x - 0.8, z)) / 1.6;
      const gz = (ter.heightAt(x, z + 0.8) - ter.heightAt(x, z - 0.8)) / 1.6;
      vx -= gx * 2.5;
      vz -= gz * 2.5;
    }

    let nx = x + vx * dt;
    let nz = z + vz * dt;

    // --- walls ---
    if (Math.abs(this.speed) > 0.05 && this.wallHit(x, z, nx, nz, vx, vz, dt)) {
      // Into-wall component removed; slide along the wall normal stored in _n.
      const into = -(vx * _n.x + vz * _n.z);
      if (into > 0) {
        vx += _n.x * into;
        vz += _n.z * into;
      }
      const impact = Math.max(0, into);
      if (this.playerRiding && into>0) {
        // Keep the tangent that survived contact. A grazing brush with a
        // rail used to divide forward speed on every frame of overlap.
        this.speed = Math.sign(this.speed)*Math.hypot(vx,vz);
        if(this.speed>.1)this.moveYaw=Math.atan2(-vx,-vz);
      } else if(into>0) {
        this.speed *= clamp(1 - impact / (Math.abs(this.speed) + 1e-3), 0.05, 1) * 0.6;
      }
      nx = x + vx * dt + _n.x * 0.02;
      nz = z + vz * dt + _n.z * 0.02;
      if (this.wallHitQuick(nx, nz)) {
        nx = x;
        nz = z;
      }
      if (impact > 2 && this.sinceImpact > 0.4) {
        this.sinceImpact = 0;
        this.lastImpact = impact;
        const stagger=!this.playerRiding && impact>T.hardImpact;
        this.playAction(stagger?'stagger':'hit',stagger?.7:.3);
        G.camels?.onImpact?.(this, impact, _n.x, _n.z);
      }
    }
    const lim = PLAY_HALF - 1;
    if (nx < -lim || nx > lim || nz < -lim || nz > lim) {
      nx = clamp(nx, -lim, lim);
      nz = clamp(nz, -lim, lim);
      this.speed *= 0.9;
    }

    // --- vertical ---
    const gy = ter ? ter.heightAt(nx, nz) : 0;
    let y = this.pos.y;
    if (this.grounded) {
      const followVy = clamp((gy - this.pos.y) / dt, -40, 40);
      if (c.jump && sp >= T.jumpMinSpeed && !busy) {
        this.vy = T.jumpVel + Math.max(0, followVy * 0.4);
        this.grounded = false;
        this.airTime = 0;
        this.playAction('leap', 0.9);
        if (this.playerRiding) G.camels?.onCamelJump?.(this);
      } else if (followVy < this.vy - T.gravity * T.launchSlack * dt && sp > trot * 0.7) {
        // The ground fell away faster than we can fall: leave it (crest launch / bound).
        this.grounded = false;
        this.airTime = 0;
      } else {
        this.vy = followVy;
        y = gy;
      }
    }
    if (!this.grounded) {
      this.vy -= T.gravity * dt;
      y += this.vy * dt;
      this.airTime += dt;
      if (y <= gy) {
        const groundVy = (gy - (ter ? ter.heightAt(x, z) : gy)) / dt;
        const impact = Math.max(0, groundVy - this.vy);
        y = gy;
        this.grounded = true;
        this.vy = groundVy;
        if (impact > T.hardLand) this.speed *= 0.85;
        G.camels?.onLand?.(this, impact);
      }
    }
    this.pos.set(nx, y, nz);
    this.vel.set(vx, this.grounded ? this.vy : this.vy, vz);
    this.strideTick(dt);
    if (!Number.isFinite(this.pos.x + this.pos.y + this.pos.z + this.speed + this.yaw)) {
      // Never let a NaN out: back home.
      this.placeAt(this.home.x, this.home.z, this.home.yaw);
    }
  }

  /** Caravans write pos/yaw/speed; keep the stride going so hooves still fall. */
  private externalStride(dt: number) {
    this.grounded = true;
    this.strideTick(dt);
  }

  private strideTick(dt: number) {
    const T = CAMEL_TUNING;
    const trot=this.playerRiding?T.trotSpeed:T.roadTrot;
    const sp = Math.abs(this.speed);
    this.gait = sp < 0.25 ? 0 : sp < (T.walkSpeed + trot) * 0.5 ? 1 : sp < (trot + T.gallopSpeed) * 0.5 ? 2 : 3;
    const len = this.gait <= 1 ? T.strideWalk : this.gait === 2 ? T.strideTrot : T.strideGallop;
    this.followingGround = this.grounded && !this.sitting && !!G.terrain && this.distToPlayer < 70;
    if (this.followingGround) {
      this.steps.advance(dt,this,G.terrain,this.body?.radius ?? 1,T);
      this.stride=this.steps.phase;
    } else {
      this.steps.reset();
      if (this.grounded && sp > .1) this.stride = (this.stride + sp*dt/len)%1;
    }
    const amp = this.gait <= 1 ? T.bobWalk : this.gait === 2 ? T.bobTrot : T.bobGallop;
    this.bob = this.grounded ? Math.sin(this.stride * Math.PI * 4) * amp * clamp01(sp / 1.5) : 0;
    if (!this.followingGround) return;
    for (let f = 0; f < 4; f++) {
      const pad = this.steps.pads[f];
      if (!pad.landed) continue;
      const {wx:x,wy:y,wz:z}=pad;
      const surface = G.terrain.surfaceAt(x,z);
      const strength = this.gait === 3 ? 1.4 : this.gait === 2 ? 1 : sp<.1?.32:.6;
      for (let i = 0; i < CAMEL_HOOF.length; i++) CAMEL_HOOF[i](this,f,strength,surface,x,y,z);
      if (this.distToPlayer < 23) G.events?.emit('camel:step', {
        x,y,z,surface,foot:f,yaw:pad.heading,strength,skid:this.skidding,
      });
    }
  }

  /** Full wall test for the move x,z -> nx,nz. Writes the wall normal into _n. */
  private wallHit(x: number, z: number, nx: number, nz: number, vx: number, vz: number, dt: number): boolean {
    const T = CAMEL_TUNING;
    // Massif cliffs.
    const m = massifAt(nx, nz, this.radius + 0.3);
    if (m) {
      // Use the local face of the eroded cliff. A radial normal can
      // point along a gully, leaving the slide inside the same wall.
      const dx = massifD(m, nx + .08, nz) - massifD(m, nx - .08, nz);
      const dz = massifD(m, nx, nz + .08) - massifD(m, nx, nz - .08);
      const l = Math.hypot(dx, dz) || 1;
      _n.x = dx / l;
      _n.z = dz / l;
      return true;
    }
    const ter = G.terrain;
    const sp = Math.hypot(vx, vz);
    if (ter && sp > 0.1) {
      // Steep non-sand ground straight ahead is a wall too.
      const ux = vx / sp, uz = vz / sp;
      const ahead = this.radius + 0.6;
      const ax = nx + ux * ahead, az = nz + uz * ahead;
      const rise = ter.heightAt(ax, az) - ter.heightAt(nx, nz);
      if (rise / ahead > T.wallGrade && !ter.isLooseSand(ax, az)) {
        _n.x = -ux;
        _n.z = -uz;
        return true;
      }
    }
    // Static colliders (ruins, buildings, rock meshes): only for camels that matter.
    const mounted = this.playerRiding || this.state === 'enemy';
    if (G.physics && (mounted || this.state === 'goto') && sp > (mounted ? .05 : .5) && this.distToPlayer < 120) {
      const ux = vx / sp, uz = vz / sp;
      if (mounted && G.RAPIER) {
        // A centre ray only sees the gate head-on. Carry both bags around
        // the corner. Leave the heightfield to the grade/crest motor.
        this.girth??=new G.RAPIER.Ball(.56);
        shoulder.set(x,this.pos.y+1.15,z);
        tangent.set(ux,0,uz);
        const hit=G.physics.castShape(shoulder,rotation,tangent,this.girth,.018,sp*dt+.61,false,undefined,RAILS);
        if(!hit)return false;
        const n=hit.normal1,l=Math.hypot(n.x,n.z);
        if(l<.65||n.x*ux+n.z*uz>=-.0001)return false;
        _n.x=n.x/l;
        _n.z=n.z/l;
        return true;
      }
      const reach = sp * dt + this.radius + 0.35;
      const h = raycastWorld(x, this.pos.y + 1.15, z, ux, 0, uz, reach);
      if (h.hit && h.ny < 0.55) {
        const l = Math.hypot(h.nx, h.nz) || 1;
        _n.x = h.nx / l;
        _n.z = h.nz / l;
        return true;
      }
    }
    return false;
  }

  private wallHitQuick(x: number, z: number): boolean {
    return massifAt(x, z, this.radius + 0.3) !== null;
  }

  private poseOut(dt: number) {
    const T = CAMEL_TUNING;
    this.actionT += dt;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 4);
    // body lean / pitch
    const sp = Math.abs(this.speed);
    const bankT = this.grounded ? clamp(this.yawRate * sp * T.leanK * 3, -T.maxBank, T.maxBank) : this.bank * 0.98;
    this.bank = damp(this.bank, bankT, 8, dt);
    let pitchT = 0;
    const ter = G.terrain;
    if (ter && this.grounded) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
      pitchT = Math.atan((ter.heightAt(this.pos.x - s * 1.4, this.pos.z - c * 1.4) - ter.heightAt(this.pos.x + s * 1.4, this.pos.z + c * 1.4)) / 2.8);
    } else if (!this.grounded) {
      pitchT = clamp(this.vy * 0.03, -0.35, 0.3);
    }
    if (this.gatherT > 0) pitchT -= 0.12; // haunches down, nose low
    if (this.surgeT > 0) pitchT += 0.06;
    // Stretch the neck down first. Sit back on the haunches once the forefeet have braced.
    const skidAge = T.skidTime - this.skidT;
    if (this.skidding) pitchT += .15 * clamp01((skidAge-.068)/.15);
    this.pitch = damp(this.pitch, pitchT, 10, dt);

    this.syncRoot();
    const b = this.body;
    if (!b) return;
    const p = b.pose;
    p.speed = sp;
    p.strafe = 0;
    let act: CreatureAction = 'idle';
    let at = 0;
    if (!this.alive) {
      act = 'die';
      at = 1;
    } else if (this.actionT < this.actionDur && this.action !== 'idle') {
      act = this.action;
      at = clamp01(this.actionT / this.actionDur);
    } else if (!this.grounded) {
      act = 'leap';
      at = clamp01(this.airTime / 0.9);
    } else if (this.sitting) {
      act = 'sit';
      at = 1;
    } else if (this.state === 'graze' && sp < 0.3) {
      act = 'work';
      at = (this.actionT % 4) / 4;
    } else if (this.state === 'flee' && this.fleeT > 4.5) {
      act = 'alert';
      at = 1;
    }
    p.action = act;
    p.actionT = at;
    p.steps = this.followingGround && this.alive && (act==='idle' || act==='alert' || act==='work') ? this.steps : undefined;
    p.buried = 0;
    p.altitude = 0;
    p.bank = this.bank;
    p.pitch = this.pitch;
    p.aimYaw = clamp(this.yawRate * 0.35, -0.6, 0.6);
    p.aimPitch = this.gatherT > 0 ? -0.2 : 0;
    p.brake = this.skidding ? clamp01(skidAge/.061)*clamp01((.47-skidAge)/.255) : 0;
    if (this.playerRiding && this.grounded && this.alive && G.actors?.list) {
      p.listening = this.ears.update(dt, this.pos, this.yaw, G.actors.list);
    } else {
      this.ears.quiet();
      p.listening = 0;
    }
    if (this.flash > p.flash) p.flash = this.flash;
    p.telegraph = 0;
    p.dead = this.alive ? -1 : this.deadT;
    p.power = this.skidding ? 1 : this.gallopPower();
    p.mounted = this.playerRiding || !!this.rider;
    if (this.distToPlayer < CAMEL_TUNING.bodyOut) b.update(dt);
  }

  private gallopPower(): number {
    const trot=this.playerRiding?CAMEL_TUNING.trotSpeed:CAMEL_TUNING.roadTrot;
    return clamp01((Math.abs(this.speed) - trot) / (CAMEL_TUNING.gallopSpeed - trot));
  }

  syncRoot() {
    this.root.position.copy(this.pos);
    this.root.rotation.set(0, this.yaw, 0);
  }

  /** Horizontal velocity of the body (m/s), for dismount leaps. */
  velocity(out: THREE.Vector3): THREE.Vector3 {
    return out.set(-Math.sin(this.moveYaw) * this.speed, this.grounded ? 0 : this.vy, -Math.cos(this.moveYaw) * this.speed);
  }
}

/** Deterministic per-camel random stream. */
function rand(c: Camel): number {
  const s = ((c as any)._rs = (((c as any)._rs ?? c.seed) + 0x6d2b79f5) >>> 0);
  let t = s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** The massif whose cliff footprint (grown by `pad` metres) contains x,z, or null. */
export function massifAt(x: number, z: number, pad: number) {
  for (let i = 0; i < MASSIFS.length; i++) {
    const m = MASSIFS[i];
    const reach = Math.max(m.rx, m.rz) * 1.25 + pad;
    const dx = x - m.x, dz = z - m.z;
    if (dx > reach || dx < -reach || dz > reach || dz < -reach) continue;
    if (massifD(m, x, z) < 1 + pad / Math.min(m.rx, m.rz)) return m;
  }
  return null;
}

void _v;
