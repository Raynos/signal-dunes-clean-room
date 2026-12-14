// Player motor: movement + physics for the player capsule. No visuals, no combat rules.
//
// A kinematic capsule moved by Rapier's KinematicCharacterController. The motor keeps its own
// capsule-centre position, sub-steps at <= 1/60 s, and runs a small state machine:
//   ground  analog walk/run/sprint, slope-aware on loose sand, snap-to-ground, auto-step
//   air     asymmetric gravity, coyote time, jump buffer, variable jump height, air control
//   dodge   eased roll with i-frames, then optional sprint
//   slide   the dune surf: 3D tangent velocity, gravity along the slope, friction + drag,
//           carving, tuck/brake, launches off crests when the ground falls away
//   grapple whip pull along an arc, then a pop up onto the ledge
//   stagger / dead / external
//
// Queries only see colliders after the first `world.step()` (Rapier 0.21 updates its BVH in
// step), so the lead must step once after building the terrain before the first update.

import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { G } from '../core/g';
import type { MoveState, PlayerMotorApi } from '../core/contracts';
import type { GameEvents } from '../core/events';
import type { SurfaceKind } from '../world/height';
import { GROUPS_PLAYER, QUERY_WORLD, raycastWorld } from '../core/physics';
import { NO_PROGRESS, NoProgressWatch } from '../core/unstuck';
import { onSinkScreen } from '../world/sinkMouth';
import { PLAY_HALF } from '../world/zone';
import {
  HERO, UNDER_LAND, bodyPenetrated, embeddedAt, findOpenGround, groundBelow, inUndercroft, isOpenGround, landAt, meshAround,
  reachFrom, type Spot,
} from '../core/openGround';
import { respawnSpot } from './unstuck';
import { angleDelta, clamp, clamp01, lerp } from '../core/math';
import { wakeSample, type WakeField } from '../combat/wakes';
import { pullOverSinger } from '../mounts/singerLeap';
import { PLAYER_MOTOR_TUNING, type PlayerMotorTuning } from './playerMotorTuning';

/** Tip a bank jump away from rising sand. Redirect some of the approach
 * speed into lift, keeping kinetic energy and horizontal heading intact.
 * The floor may rise faster than the boot even at the top of a fast jump. */
export function turnFromBank(velocity: THREE.Vector3, grade: number) {
  if (grade <= 0) return;
  const run = Math.hypot(velocity.x, velocity.z);
  if (run < 3) return;
  const speed = velocity.length();
  const pitch = Math.atan2(velocity.y, run);
  // Seek 5.4 m/s normal to the slope. Retain forward travel on cliffs.
  const target = Math.atan(grade) + Math.asin(Math.min(1, 5.4 / speed));
  if (pitch >= target) return;
  const next = Math.min(target, pitch + .22, pitch + (Math.PI / 2 - pitch) * .36);
  const ratio = Math.cos(next) * speed / run;
  velocity.set(velocity.x * ratio, speed * Math.sin(next), velocity.z * ratio);
}

const CAP_R = HERO.radius;
const CAP_HH = HERO.halfHeight; // capsule segment half-height: total height 2 * (0.51 + 0.38) = 1.78
const OFFSET = HERO.skin; // character-controller skin
/** Capsule centre to feet. */
const FEET = CAP_HH + CAP_R + OFFSET;
/** Bottom-sphere centre to ground on flat ground. */
const REST = CAP_R + OFFSET;
const PROBE_LEN = 2.5;
const CONTACT_TOL = 0.06;
const DEG = Math.PI / 180;
const MAX_COLL = 16;

const _mv = { x: 0, y: 0, z: 0 };
const _moved = { x: 0, y: 0, z: 0 };
const _vPre = new THREE.Vector3();
const _tmp = new THREE.Vector3();

export type RescueKind = 'fell' | 'bounds' | 'buried' | 'wedged' | 'trapped' | 'nan';

/** The knee and chest balls of the buried test (both in a solid = buried; balls see the heightfield). */
const BODY_R = CAP_R - 0.1;
const KNEE_UP = CAP_R + 0.08;
const CHEST_UP = 1.4;
/** A spot becomes the last safe spot once the hero has walked this far off it (a trap is never left). */
const SAFE_LEAVE = 0.5;

const yawOf = (dx: number, dz: number) => Math.atan2(-dx, -dz);
const turnToward = (a: number, b: number, maxStep: number) => {
  const d = angleDelta(a, b);
  return Math.abs(d) <= maxStep ? b : a + Math.sign(d) * maxStep;
};

export class PlayerMotor implements PlayerMotorApi {
  readonly pos = new THREE.Vector3();
  readonly vel = new THREE.Vector3();
  yaw = 0;
  readonly groundNormal = new THREE.Vector3(0, 1, 0);
  readonly intent = { x: 0, z: 0 };
  moveScale = 1;
  strafe = false;
  aimYaw = 0;
  tuning: PlayerMotorTuning = { ...PLAYER_MOTOR_TUNING };

  // Extra read-outs for visuals / camera (beyond the contract).
  /** True during a sprint-reversal skid. */
  skidding = false;
  /** Impact (m/s into the surface) of the most recent landing, and seconds since it. */
  landImpact = 0;
  sinceLand = 99;
  /** True while the slide was entered automatically (steep loose sand). */
  slideAuto = false;
  /** 0..1 tuck / brake amounts while sliding. */
  tuck = 0;
  brake = 0;
  /** Last grounded, standable, dry position that was open ground (core/openGround.ts) and that the
   *  hero walked off (or was put on by a teleport): where we go back to if we fall out of the world.
   *  Never recorded while buried, wedged, going nowhere or in water. Valid only while `safeOk`. */
  readonly lastSafe = new THREE.Vector3();
  /** lastSafe holds a spot since the last teleport (else there is none). */
  safeOk = false;
  /** The safety net's rescues so far, and the last one's reason (tests, telemetry). */
  rescues = 0;
  lastRescue: RescueKind | null = null;

  readonly body: RAPIER.RigidBody;
  readonly collider: RAPIER.Collider;
  private cc: RAPIER.KinematicCharacterController;

  private _state: MoveState = 'air';
  private _stateTime = 0;
  private _grounded = false;
  private _airTime = 0;
  private _sprinting = false;
  private _invulnerable = false;
  private _carve = 0;
  private _surface: SurfaceKind = 'sand';

  /** Capsule centre (authoritative internally; `pos` is derived each update). */
  private readonly center = new THREE.Vector3();
  private readonly lastOut = new THREE.Vector3();
  private conversationStep?: { x: number; z: number; speaker: THREE.Vector3; elapsed: number };

  // input snapshot (per frame)
  private im = 0; // stick magnitude 0..1
  private idx = 0; // unit world intent direction
  private idz = -1;
  private jumpHeld = false;
  private slideHeld = false;
  private dashHeld = false;
  private dashHoldTime = 0;

  // timers / flags
  private jumpBuf = 0;
  private dashBuf = 0;
  private dodgeCd = 0;
  private noSnapT = 0;
  private skidT = 0;
  private blockedT = 0;
  private slideSpent = false;
  private sprintLatch = false;
  private jumped = false; // left the ground on purpose (no coyote)
  private jumpCutDone = false;
  private launched = false;
  private microPending = false; // launched, launch not announced yet
  private launchSpeed = 0;
  private slideVisual = false;
  private airCap = 0;
  private safeT = 0;
  private buriedT = 0;
  private wedgedT = 0;
  /** Seconds with the feet ball in a solid prop. */
  private sunkT = 0;
  /** Going nowhere while pushed (core/unstuck.ts): frees a trap no geometric test sees. */
  private readonly watch = new NoProgressWatch();
  private jumpNow = false;
  /** Open ground stood on: becomes lastSafe once the hero walks SAFE_LEAVE m off it. */
  private readonly pending = new THREE.Vector3();
  private pendingOk = false;
  private readonly prevCenter = new THREE.Vector3();
  private stepDist = 0;
  private foot: 0 | 1 = 0;

  // dodge
  private dodgeT = 0;
  private dodgeX = 0;
  private dodgeZ = -1;
  private dodgeV0 = 0;

  // stagger
  private staggerT = 0;

  // lunge
  private lungeX = 0;
  private lungeZ = 0;
  private lungeDist = 0;
  private lungeDur = 0;
  private lungeT = 0;

  // grapple
  private readonly gTarget = new THREE.Vector3();
  private gLanding = false;
  private lowering=0;
  private climbExtension=0;
  private spring=false;
  private fromSinger=false;
  private movingGrip: THREE.Vector3 | null = null;
  private gTangent = 0;
  private gSpeed = 30;
  private gPopUp = 1.6;
  private gBest = Infinity;
  private gStuck = 0;
  /** Mantle over the lip: 0 = not mantling, else progress 0..1 from gFrom to the target. */
  private gMantle = 0;
  private gFrom = new THREE.Vector3();
  private gDirX = 0;
  private gDirZ = 0;

  // ground probe
  private readonly bank = wakeSample();
  private wakeLaunch = 0;
  /** Remains live for the flight and the first landing strike. */
  private boostedUntil=0;
  get fromWake() { return this.boostedUntil>(G.time?.now??0); }
  /** One hop on a caught crest, including the brief lift after the lip lets go. */
  get canHopWake() {
    return this.wakeClock>0 && (this._state==='slide' ||
      (this._state==='air' && this.launched && !this.jumped && this._airTime<this.tuning.wakeHopGrace));
  }
  private wakeClock = 0;
  private gHit = false;
  get ridingWake() { return this.bank.id !== 0 && this._grounded; }
  private gDist = 0;
  private gRest = 0;
  private gContact = false;
  private gLoose = false;
  private gStandable = false;
  /** Contact comes from the controller only (capsule on an edge the centre ray misses). */
  private gFallback = false;
  private readonly gN = new THREE.Vector3(0, 1, 0);

  // character controller results
  private ccGrounded = false;
  private collN = new THREE.Vector3();
  private collBestNy = -1;
  private coll: RAPIER.CharacterCollision | null = null;
  private readonly collNs = new Float32Array(MAX_COLL * 3);
  private collCount = 0;

  // displacement extras for the current sub-step
  private exX = 0;
  private exZ = 0;

  private readonly ball: RAPIER.Ball;
  private readonly identityRot = { x: 0, y: 0, z: 0, w: 1 };

  constructor() {
    const R = G.RAPIER;
    const world = G.physics;
    this.body = world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, FEET, 0));
    this.collider = world.createCollider(
      R.ColliderDesc.capsule(CAP_HH, CAP_R).setCollisionGroups(GROUPS_PLAYER).setFriction(0),
      this.body,
    );
    const cc = world.createCharacterController(OFFSET);
    cc.setUp({ x: 0, y: 1, z: 0 });
    cc.setSlideEnabled(true);
    cc.setMaxSlopeClimbAngle(this.tuning.maxWalkSlopeDeg * DEG);
    cc.setMinSlopeSlideAngle(this.tuning.maxWalkSlopeDeg * DEG);
    cc.enableAutostep(this.tuning.stepHeight, 0.2, false);
    cc.disableSnapToGround(); // we snap ourselves so slides can launch off crests
    cc.setApplyImpulsesToDynamicBodies(false);
    this.cc = cc;
    this.ball = new R.Ball(BODY_R);
    this.center.set(0, FEET, 0);
    this.writeOut();
  }

  // --- contract read-outs ----------------------------------------------------------------------

  get state(): MoveState { return this._state; }
  get grounded() { return this._grounded; }
  get surface(): SurfaceKind { return this._surface; }
  get speed() { return Math.hypot(this.vel.x, this.vel.z); }
  get airTime() { return this._airTime; }
  /** A successful release keeps the destination through this one jump. */
  get lashDestination(): Readonly<THREE.Vector3> | null {
    return this._state === 'grapple' || this.gLanding ? this.gTarget : null;
  }
  get stateTime() { return this._stateTime; }
  get sprinting() { return this._sprinting; }
  get invulnerable() { return this._invulnerable; }
  /** Signed turn rate while sliding, rad/s. Positive = carving left (yaw increasing). */
  get carve() { return this._carve; }

  // --- main update -----------------------------------------------------------------------------

  update(dt: number, camYaw: number): void {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);

    // Someone wrote `pos` directly (cutscene, debug): treat it as a teleport of the body.
    if (this._state !== 'external' && this.pos.distanceToSquared(this.lastOut) > 1e-8) {
      this.center.set(this.pos.x, this.pos.y + FEET, this.pos.z);
      this.syncBody();
    }

    if (this._state === 'external') {
      this.center.set(this.pos.x, this.pos.y + FEET, this.pos.z);
      this.syncBody();
      this._grounded = false;
      this._stateTime += dt;
      this.groundNormal.set(0, 1, 0);
      this.lastOut.copy(this.pos);
      return;
    }

    if(this._state!=='dead' && (G.uzur?.state==='heart' || G.uzur?.state==='collapse')){
      // The hand is in the socket, or the camera is outside watching the
      // mountain fall. Don't let stale movement walk the player off camera.
      this.vel.set(0,0,0);
      this._stateTime+=dt;
      return;
    }
    this.readInput(camYaw);

    // Outside the play area (a teleport, a shove past the storm wall): back before moving, since
    // the controller's edge clamp would otherwise pin us to the edge wherever we landed.
    if (Math.abs(this.center.x) > PLAY_HALF + 1 || Math.abs(this.center.z) > PLAY_HALF + 1) this.rescue('bounds');

    const n = Math.max(1, Math.ceil(dt / this.tuning.maxSubstep - 1e-6));
    const h = dt / n;
    for (let i = 0; i < n; i++) this.sim(h);

    this.sinceLand += dt;
    if (!Number.isFinite(this.center.x + this.center.y + this.center.z + this.vel.x + this.vel.y + this.vel.z)) {
      // Never let a NaN escape into the rest of the game.
      this.rescue('nan');
    } else this.safetyNet(dt);
    this.writeOut();
  }

  private readInput(camYaw: number) {
    const inp = G.input;
    const T = this.tuning;
    const live = this._state !== 'dead' && !!inp;
    let mx = live ? inp.move.x : 0;
    let my = live ? inp.move.y : 0;
    let m = Math.hypot(mx, my);
    if (m > 1) { mx /= m; my /= m; m = 1; }
    // Camera-relative: forward = (-sin, -cos), right = (cos, -sin).
    const s = Math.sin(camYaw), c = Math.cos(camYaw);
    const wx = c * mx - s * my;
    const wz = -s * mx - c * my;
    if (m > T.deadzone) {
      this.im = m;
      this.idx = wx / m;
      this.idz = wz / m;
      this.intent.x = wx;
      this.intent.z = wz;
    } else {
      this.im = 0;
      this.intent.x = 0;
      this.intent.z = 0;
    }
    if (!live) {
      this.jumpHeld = this.slideHeld = this.dashHeld = false;
      this.dashHoldTime = 0;
      return;
    }
    if (inp.pressed('jump')) this.jumpBuf = T.jumpBuffer;
    if (inp.pressed('dash')) this.dashBuf = T.dashBuffer;
    this.jumpHeld = inp.held('jump');
    this.slideHeld = inp.held('slide');
    if (!this.slideHeld) this.slideSpent = false;
    this.dashHeld = inp.held('dash');
    this.dashHoldTime = inp.holdTime('dash');
  }

  private sim(h: number) {
    this.wakeClock -= h;
    this._stateTime += h;
    this.jumpBuf -= h;
    this.dashBuf -= h;
    this.dodgeCd -= h;
    this.noSnapT -= h;
    if (this._grounded) this._airTime = 0;
    else this._airTime += h;

    this.actions();

    switch (this._state) {
      case 'ground': this.simGround(h); break;
      case 'air': this.simAir(h); break;
      case 'slide': this.simSlide(h); break;
      case 'dodge': this.simDodge(h); break;
      case 'grapple': this.simGrapple(h); break;
      case 'stagger':
      case 'dead': this.simLimp(h); break;
      default: break;
    }
  }

  // --- state changes -----------------------------------------------------------------------------

  private setState(s: MoveState) {
    if (s === this._state) return;
    const prev = this._state;
    this._state = s;
    if (s !== 'air') this.gLanding = false;
    this._stateTime = 0;
    if (prev === 'dodge') this._invulnerable = false;
    if (s !== 'ground') {
      this.conversationStep = undefined;
      this.skidT = 0;
      this.skidding = false;
    }
    if (s !== 'slide') { this._carve = 0; this.tuck = 0; this.brake = 0; }
    if (s !== 'ground' && s !== 'dodge') this._sprinting = false;
    this.updateSlideVisual();
  }

  private updateSlideVisual() {
    const want = this._state === 'slide' || (this._state === 'air' && this.microPending);
    if (want !== this.slideVisual) {
      this.slideVisual = want;
      this.emit('player:slide', { active: want });
    }
  }

  private emit<K extends keyof GameEvents>(type: K, payload: GameEvents[K]) {
    G.events?.emit(type, payload);
  }

  private coyoteOk() {
    return this._state === 'air' && !this.jumped && this._airTime < this.tuning.coyoteTime;
  }

  /** Combat can defer a dodge until contact ends without forging another input edge. */
  dodge() {
    if (this._state === 'dead' || this._state === 'external') return false;
    this.dashBuf = this.tuning.dashBuffer;
    return true;
  }

  private actions() {
    const T = this.tuning;
    const s = this._state;
    if (s === 'grapple' && this.jumpBuf > 0 && this._stateTime > 0.06) {
      // Let go before the lip. Preserve transverse velocity, limit radial escape speed.
      this.jumpBuf = 0;
      this.vel.x = this.gDirX * 5 + this.gDirZ * this.gTangent;
      this.vel.z = this.gDirZ * 5 - this.gDirX * this.gTangent;
      this.vel.y = Math.max(5, Math.min(11, this.vel.y));
      this.jumpCutDone = true;
      this.noSnapT = 0.16;
      this.endGrapple();
      return;
    }
    if (s === 'ground' || this.coyoteOk() || (s === 'air' && this.canHopWake)) {
      if (this.jumpBuf > 0) {
        if (this.launched) this.slideHop();
        else this.doJump();
        return;
      }
      if (this.dashBuf > 0 && this.dodgeCd <= 0 && !this.launched) { this.startDodge(); return; }
    }
    if (s === 'ground') {
      const slopeDeg = Math.acos(clamp(this.gN.y, -1, 1)) / DEG;
      const sp = this.speed;
      if (this.slideHeld && !this.slideSpent && (this.bank.rideable || slopeDeg > T.slideEnterSlopeDeg || sp > T.slideEnterSpeed)) this.startSlide(false);
      else if (this.gLoose && !this.bank.id && slopeDeg > T.autoSlideDeg) this.startSlide(true);
    } else if (s === 'slide') {
      if (this.jumpBuf > 0) this.slideHop();
    }
  }

  private doJump() {
    const T = this.tuning;
    this.jumpBuf = 0;
    this.vel.y = Math.sqrt(2 * T.gravityUp * T.jumpHeight);
    this.jumpNow = true; // the watch sees only jumps that really started, never a refused press
    this.airCap = this.speed;
    this.jumped = true;
    this.jumpCutDone = false;
    this.launched = false;
    this.microPending = false;
    this.noSnapT = 0.1;
    this._grounded = false;
    this.setState('air');
    this.emit('player:jump', {});
  }

  /** Jump out of a slide (or just after a launch): keep the surf velocity, add a pop up. */
  private slideHop() {
    const T = this.tuning;
    this.jumpBuf = 0;
    if (this.microPending) this.announceLaunch();
    this.vel.y = Math.max(this.vel.y, -2) + T.slideHopUp;
    if (this.wakeClock > 0) {
      this.vel.y += this.wakeLaunch;
      this.wakeClock = 0;
      const v = this.vel, { x, z } = this.pos;
      const stride = 1.8, ahead = stride / Math.max(1, this.speed);
      const rise = G.terrain.heightAt(x + v.x * ahead, z + v.z * ahead) - G.terrain.heightAt(x, z);
      turnFromBank(v, rise / stride);
    }
    this.jumpNow = true;
    this.airCap = this.speed;
    this.jumped = true;
    this.jumpCutDone = true; // no variable height on a hop
    this.launched = true; // keeps slide-landing behaviour + velocity-facing
    this.noSnapT = 0.1;
    this._grounded = false;
    this.setState('air');
    this.emit('player:jump', {});
  }

  private startDodge() {
    const T = this.tuning;
    this.dashBuf = 0;
    if (this.im > T.deadzone) { this.dodgeX = this.idx; this.dodgeZ = this.idz; }
    else { this.dodgeX = -Math.sin(this.yaw); this.dodgeZ = -Math.cos(this.yaw); }
    const k = T.dodgeEase;
    this.dodgeV0 = T.dodgeEndSpeed + (T.dodgeDist / T.dodgeTime - T.dodgeEndSpeed) * (k + 1);
    this.dodgeT = 0;
    this.sprintLatch = false;
    this.jumped = true;
    this.setState('dodge');
    this.emit('player:dodge', { dirX: this.dodgeX, dirZ: this.dodgeZ });
  }

  private startSlide(auto: boolean) {
    const T = this.tuning;
    const n = this.gN;
    const v = this.vel;
    // Lift the ground velocity onto the slope tangent.
    v.y = -(n.x * v.x + n.z * v.z) / Math.max(n.y, 0.2);
    let sp = v.length();
    if (sp < T.slideEnterMinSpeed) {
      let dx: number, dy: number, dz: number;
      if (sp > 0.5) { dx = v.x / sp; dy = v.y / sp; dz = v.z / sp; }
      else {
        // Downhill if there is a slope, else facing.
        _tmp.set(0, -1, 0).addScaledVector(n, n.y); // = -(up - n*n.y): downhill tangent
        if (_tmp.lengthSq() > 1e-4) { _tmp.normalize(); dx = _tmp.x; dy = _tmp.y; dz = _tmp.z; }
        else { dx = -Math.sin(this.yaw); dy = 0; dz = -Math.cos(this.yaw); }
      }
      sp = T.slideEnterMinSpeed;
      v.set(dx * sp, dy * sp, dz * sp);
    }
    this.slideAuto = auto && !this.slideHeld;
    this.setState('slide');
  }

  private launch() {
    this.launched = true;
    this.jumped = false; // a jump within coyote time of a launch is a hop
    this.microPending = true;
    this.launchSpeed = this.vel.length();
    this.airCap = this.speed;
    this._grounded = false;
    this.setState('air');
  }

  private announceLaunch() {
    this.microPending = false;
    this.emit('player:launch', { speed: this.launchSpeed });
    this.updateSlideVisual();
  }

  // --- ground ------------------------------------------------------------------------------------

  private simGround(h: number) {
    if (this.stepForConversation(h)) return;
    const T = this.tuning;
    const m = this.im;
    const dx = this.idx, dz = this.idz;

    if (!this.dashHeld || m < 0.25 || this.strafe) this.sprintLatch = false;
    else if (this.dashHoldTime >= T.sprintHoldTime) this.sprintLatch = true;
    this._sprinting = this.sprintLatch;

    let ts = 0;
    if (m > T.deadzone) {
      if (this._sprinting) ts = T.sprintSpeed;
      else if (m <= T.walkStick) ts = T.walkSpeed * (0.35 + 0.65 * clamp01((m - T.deadzone) / (T.walkStick - T.deadzone)));
      else ts = lerp(T.walkSpeed, T.runSpeed, clamp01((m - T.walkStick) / (T.runStick - T.walkStick)));
      ts *= this.moveScale * this.slopeFactor(dx, dz);
      if (this._surface === 'water') ts *= T.waterScale;
      if (this.strafe) {
        const f = dx * -Math.sin(this.aimYaw) + dz * -Math.cos(this.aimYaw);
        ts *= f >= 0 ? lerp(T.strafeSide, 1, f) : lerp(T.strafeSide, T.strafeBack, -f);
      }
    }

    const v = this.vel;
    const sp = Math.hypot(v.x, v.z);
    if (this.skidT <= 0 && m > 0.5 && sp > T.skidMinSpeed && !this.strafe &&
        (v.x * dx + v.z * dz) / sp < Math.cos(T.skidAngle)) {
      this.skidT = T.skidTime;
    }
    this.skidding = this.skidT > 0;
    if (this.skidT > 0) {
      this.skidT -= h;
      const ns = Math.max(0, sp - T.skidDecel * h);
      if (sp > 1e-4) { v.x *= ns / sp; v.z *= ns / sp; }
      if (ns < 1.5) this.skidT = 0;
    } else if (sp > T.sprintSpeed + 0.5) {
      // Carried momentum (off a surf, a knockback): re-aim slowly, bleed gently.
      let hx = v.x / sp, hz = v.z / sp;
      if (m > T.deadzone) {
        const a = turnToward(yawOf(hx, hz), yawOf(dx, dz), T.overspeedTurn * h);
        hx = -Math.sin(a); hz = -Math.cos(a);
      }
      // Let go over the iron and the sole catches on the grate. Hold
      // the stick or surf through to keep the velocity of the bank.
      const stop=m<=T.deadzone && !this.slideHeld && onSinkScreen(this.pos.x,this.pos.z);
      const bleed=stop?T.skidDecel:T.overspeedDecel*(m>T.deadzone?1:1.6);
      const ns = Math.max(ts, sp-bleed*h);
      v.x = hx * ns; v.z = hz * ns;
    } else {
      const tx = dx * ts, tz = dz * ts;
      const ex = tx - v.x, ez = tz - v.z;
      const el = Math.hypot(ex, ez);
      const step = (ts > 0.05 ? T.accel : T.decel) * h;
      if (el <= step) { v.x = tx; v.z = tz; }
      else { v.x += (ex / el) * step; v.z += (ez / el) * step; }
    }

    // Facing.
    if (this.strafe) this.yaw = turnToward(this.yaw, this.aimYaw, T.turnRate * h);
    else if (m > T.deadzone) {
      const rate = this.skidT > 0 ? T.turnRate * 1.3 : this._sprinting ? T.sprintTurnRate : T.turnRate;
      this.yaw = turnToward(this.yaw, yawOf(dx, dz), rate * h);
    }

    this.extras(h, true);
    this.moveAlongGround(v.x * h + this.exX, v.z * h + this.exZ, h);
    if (this._state !== 'ground') return;
    this.footsteps();

    if (this._grounded && this.gStandable && this._surface !== 'water') {
      this.safeT -= h;
      if (this.safeT <= 0 && !this.suspect) {
        this.safeT = 0.3;
        this.markSafe();
      }
    }
  }

  /** Loose sand gives underfoot going uphill and helps a little going down. */
  private slopeFactor(dx: number, dz: number): number {
    if (!this.gLoose) return 1;
    const T = this.tuning;
    const n = this.gN;
    const rise = -(n.x * dx + n.z * dz) / Math.max(n.y, 0.2); // + = uphill
    const f = clamp(Math.atan(rise) / (T.sandRefSlopeDeg * DEG), -1, 1);
    return f > 0 ? 1 - (1 - T.sandUphillMin) * f : 1 - T.sandDownhillBonus * f;
  }

  /**
   * Move a grounded body by a horizontal displacement following the ground plane, then snap
   * down. Leaves the ground (state 'air') if nothing standable is within snap distance.
   */
  private moveAlongGround(dx: number, dz: number, h: number, recoverFromWall = true) {
    const n = this.gN;
    const dy = -(n.x * dx + n.z * dz) / Math.max(n.y, 0.35) - 0.01;
    const y0 = this.center.y;
    this.moveCC(dx, dy, dz);
    // Only kill velocity into a wall once we've been stuck on it for a moment: the first
    // pushes are what lets the controller auto-step up kerbs and rocks.
    const want = Math.hypot(dx, dz);
    if (want > 1e-4 && Math.hypot(_moved.x, _moved.z) < 0.3 * want) this.blockedT += h;
    else this.blockedT = 0;
    if (recoverFromWall && this.blockedT > 0.12) this.wallFix();
    if (!this.settle(this.tuning.snapDist)) {
      this.vel.y = Math.min((this.center.y - y0) / h, 2);
      this.toAirFromGround();
      return;
    }
    // Informational on the ground (auto-step pops would otherwise read as huge spikes).
    this.vel.y = clamp((this.center.y - y0) / h, -20, 4);
    this._grounded = true;
  }

  private toAirFromGround() {
    this._grounded = false;
    this.jumped = false;
    this.launched = false;
    this.airCap = this.speed;
    if (this._state === 'ground' || this._state === 'dodge') this.setState('air');
  }

  /** Probe; if the ground is just below, snap onto it. Returns whether we're in contact. */
  private settle(snapDist: number): boolean {
    this.probe();
    if (this.gContact && this.gStandable) return true;
    if (this.noSnapT <= 0 && this.gHit && this.gStandable && this.gDist <= snapDist + this.gRest) {
      this.moveCC(0, -(this.gDist - this.gRest) - 0.01, 0);
      this.probe();
      return this.gContact && this.gStandable;
    }
    return false;
  }

  private footsteps() {
    const T = this.tuning;
    const sp = this.speed;
    if (sp < 0.6) { this.stepDist = Math.min(this.stepDist, 0.4); return; }
    this.stepDist += Math.hypot(_moved.x, _moved.z);
    const stride = sp <= T.walkSpeed ? T.strideWalk
      : sp <= T.runSpeed ? lerp(T.strideWalk, T.strideRun, (sp - T.walkSpeed) / (T.runSpeed - T.walkSpeed))
      : lerp(T.strideRun, T.strideSprint, clamp01((sp - T.runSpeed) / (T.sprintSpeed - T.runSpeed)));
    if (this.stepDist >= stride) {
      this.stepDist -= stride;
      if (this.stepDist > stride) this.stepDist = 0;
      this.foot = this.foot === 0 ? 1 : 0;
      this.emit('player:footstep', {
        foot: this.foot, surface: this._surface, speed: sp,
        x: this.center.x, y: this.center.y - FEET - (this.gHit ? this.gDist : 0), z: this.center.z,
      });
    }
  }

  // --- air ---------------------------------------------------------------------------------------

  private simAir(h: number) {
    const T = this.tuning;
    const v = this.vel;
    if (this.microPending && this._airTime >= T.microAirTime) this.announceLaunch();

    if (this.jumped && !this.jumpCutDone && !this.jumpHeld && v.y > 0) {
      v.y *= T.jumpCut;
      this.jumpCutDone = true;
    }
    // Average of old/new vertical speed: exact for constant gravity, so the jump apex does not
    // depend on the step size.
    const vy0 = v.y;
    v.y = Math.max(v.y - (v.y > 0 ? T.gravityUp : T.gravityDown) * h, -T.maxFall);
    const dy = 0.5 * (vy0 + v.y) * h;

    const m = this.im;
    if (m > T.deadzone) {
      const cap = Math.max(this.airCap, T.runSpeed * this.moveScale);
      const before = Math.hypot(v.x, v.z);
      v.x += this.idx * T.airAccel * m * h;
      v.z += this.idz * T.airAccel * m * h;
      const after = Math.hypot(v.x, v.z);
      const lim = Math.max(cap, before);
      if (after > lim && after > before) { v.x *= lim / after; v.z *= lim / after; }
    }

    if (this.strafe) this.yaw = turnToward(this.yaw, this.aimYaw, T.turnRate * h);
    else if (this.launched && this.speed > 3) this.yaw = turnToward(this.yaw, yawOf(v.x, v.z), T.slideYawRate * h);
    else if (m > T.deadzone) this.yaw = turnToward(this.yaw, yawOf(this.idx, this.idz), T.turnRate * 0.6 * h);

    this.extras(h, true);
    _vPre.copy(v);
    this.moveCC(v.x * h + this.exX, dy, v.z * h + this.exZ);
    this.velFix3D(false);
    this.probe();
    if (this.gContact && this.gStandable && this.approaching()) this.land();
  }

  /** Pre-move velocity is coming down onto (or skimming along) the ground just probed. */
  private approaching(): boolean {
    const vn = _vPre.dot(this.gN);
    // An edge contact (normal unknown) only counts once we are coming down.
    return vn <= 0.5 && (!this.gFallback || _vPre.y <= 0.5);
  }

  private land() {
    const T = this.tuning;
    const n = this.gN;
    const vn = _vPre.dot(n);
    const impact = Math.max(0, -vn);
    const vtx = _vPre.x - n.x * vn, vty = _vPre.y - n.y * vn, vtz = _vPre.z - n.z * vn;
    const vt = Math.hypot(vtx, vty, vtz);
    const slopeDeg = Math.acos(clamp(n.y, -1, 1)) / DEG;
    const micro = this.microPending;
    const slideOk =
      (this.slideHeld && (this.bank.rideable || slopeDeg > T.slideEnterSlopeDeg || vt > T.slideEnterSpeed)) ||
      (this.gLoose && !this.bank.id && slopeDeg > T.autoSlideDeg) ||
      (micro && vt > T.launchMinSpeed * 0.5);

    this._grounded = true;
    this.jumped = false;
    this.launched = false;
    this.microPending = false;

    if (slideOk) {
      // A blip off a bump keeps all its speed; a real landing keeps only the tangential part.
      const s = micro && vt > 1e-3 ? _vPre.length() / vt : 1;
      this.vel.set(vtx * s, vty * s, vtz * s);
      this.slideAuto = !this.slideHeld && this.gLoose && !this.bank.id && slopeDeg > T.autoSlideDeg;
      this.setState('slide');
      if (micro) return;
    } else {
      let keep = 1;
      if (impact > T.hardLandImpact) keep = T.hardLandKeep;
      this.vel.set(_vPre.x * keep, 0, _vPre.z * keep);
      this.setState('ground');
    }
    // Landing observers need this contact, not the previous frame in mid-air.
    this.writeOut();
    this.landImpact = impact;
    this.sinceLand = 0;
    this.emit('player:land', { impact, surface: this._surface });
  }

  // --- slide -------------------------------------------------------------------------------------

  private simSlide(h: number) {
    const T = this.tuning;
    const v = this.vel;
    if (this.slideHeld && this.bank.rideable) {
      const b = this.bank;
      const gain = (G.wakes as WakeField)?.catch(b, v.x, v.z, this.intent.x, this.intent.z);
      if (gain > 0) {
        v.x += b.dx * gain;
        v.z += b.dz * gain;
        this.wakeLaunch = Math.min(5.5, gain * 0.85);
        this.wakeClock = 0.62;
        this.boostedUntil=(G.time?.now??0)+1.82;
        this.emit('player:wakeCatch', { gain });
        this.emit('fx:spawn', { kind: 'sand_puff', x: this.pos.x, y: this.pos.y, z: this.pos.z, scale: 0.86 });
      }
    }
    const n = this.gN;
    const g = T.slideGravity;

    this.reproject();

    // Gravity along the slope: g * (n * n.y - up), magnitude g*sin(slope).
    v.x += g * n.y * n.x * h;
    v.y += g * (n.y * n.y - 1) * h;
    v.z += g * n.y * n.z * h;

    // Steering from the camera-relative stick, measured against the slide heading.
    let sp = v.length();
    const hs = Math.hypot(v.x, v.z);
    let hx: number, hz: number;
    if (hs > 0.3) { hx = v.x / hs; hz = v.z / hs; }
    else { hx = -Math.sin(this.yaw); hz = -Math.cos(this.yaw); }
    const ix = this.intent.x, iz = this.intent.z;
    const lateral = ix * hz - iz * hx; // left of heading = (hz, -hx)
    const along = ix * hx + iz * hz;
    const steer = clamp(lateral / T.carveStick, -1, 1);
    const rate = lerp(T.carveRateLow, T.carveRateHigh, clamp01(sp / T.carveTopSpeed));
    const w = sp > 0.5 ? rate * steer : 0;
    this._carve = w;
    if (w !== 0) {
      // Rotate v about the ground normal (keeps it tangent).
      const a = w * h, c = Math.cos(a), s = Math.sin(a);
      const cx = n.y * v.z - n.z * v.y, cy = n.z * v.x - n.x * v.z, cz = n.x * v.y - n.y * v.x;
      v.set(v.x * c + cx * s, v.y * c + cy * s, v.z * c + cz * s);
    }
    this.tuck = clamp01((along - 0.3) / 0.5);
    this.brake = clamp01((-along - 0.3) / 0.5);

    const mu = this.surfaceMu() + this.brake * T.brakeMu;
    // Drag sets the downhill terminal speed; riding up a face it is relaxed so momentum carries
    // you up the next dune's back (gravity along the motion: <0 = climbing).
    const climb = sp > 1e-3 ? -(n.y * (n.x * v.x + n.z * v.z) + (n.y * n.y - 1) * v.y) / sp : 0;
    const carry = 1 - T.uphillCarry * clamp01(climb / 0.26);
    const drag = (T.dragLin * sp + T.dragQuad * sp * sp) * (1 - (1 - T.tuckDrag) * this.tuck) * carry;
    const dec = mu * g * Math.max(n.y, 0) + drag + T.carveBleed * Math.abs(w) * sp;
    const ns = Math.max(0, sp - dec * h);
    if (sp > 1e-6) v.multiplyScalar(ns / sp);
    sp = ns;

    if (hs > 0.5 && !this.strafe) this.yaw = turnToward(this.yaw, yawOf(v.x, v.z), T.slideYawRate * h);
    else if (this.strafe) this.yaw = turnToward(this.yaw, this.aimYaw, T.turnRate * h);

    this.extras(h, false);
    _vPre.copy(v);
    this.moveCC(v.x * h + this.exX - n.x * 0.005, v.y * h - n.y * 0.005, v.z * h + this.exZ - n.z * 0.005);
    this.velFix3D(true);
    this.probe();

    if (this.gContact) {
      if (this.stickOrLaunch(h)) return;
    } else {
      // The ground dropped away under a straight-line move: launch if it fell further than
      // gravity would have pulled us down this step.
      const gap = this.gHit ? this.gDist - this.gRest : Infinity;
      if (sp >= T.launchMinSpeed && gap > 0.5 * h * h * T.launchAccel) {
        this.launch();
        return;
      }
      if (this.noSnapT <= 0 && this.gHit && gap <= T.slideSnapDist) {
        this.moveCC(0, -gap - 0.01, 0);
        this.probe();
        if (this.gContact && this.stickOrLaunch(h)) return;
      }
      if (!this.gContact) {
        this.launched = true; // slid off a lip slowly: still lands into a slide if eligible
        this.jumped = true;
        this.airCap = this.speed;
        this._grounded = false;
        this.setState('air');
        return;
      }
    }
    this._grounded = true;

    const slopeDeg = Math.acos(clamp(this.gN.y, -1, 1)) / DEG;
    const autoHold = this.slideAuto && this.gLoose &&
      (slopeDeg > T.autoSlideDeg - T.autoSlideHystDeg || this._stateTime < T.autoSlideMinTime);
    // With just enough speed to tuck, hard ground can stand the courier
    // up halfway into the stride. Finish it under drag. Release, braking
    // and an actual stop still win, and nothing here adds velocity.
    const settling = this.slideHeld && !this.slideAuto && this.tuck > .5 &&
      this._stateTime < T.slideSettleTime && sp > .5;
    const stalled = sp < T.slideExitSpeed && slopeDeg < T.slideExitSlopeDeg && !settling;
    if ((!this.slideHeld && !autoHold) || stalled) {
      // A slide that ran out of speed needs a fresh press (no slide-run-slide loop on flats).
      if (stalled) this.slideSpent = true;
      this.vel.y = 0;
      this.setState('ground');
    }
  }

  /**
   * The ground under us has a new normal. If it turns away from our velocity (a crest) faster
   * than gravity can bend the path (v^2 * curvature > launchAccel * cos), we fly; otherwise
   * follow the surface. Returns true if we launched.
   */
  private stickOrLaunch(h: number): boolean {
    const T = this.tuning;
    if (this.gFallback) return false; // edge contact: the normal is a guess, keep our velocity
    const vn = this.vel.dot(this.gN);
    if (vn > T.launchAccel * Math.max(this.gN.y, 0.2) * h && this.vel.length() >= T.launchMinSpeed) {
      this.launch();
      return true;
    }
    this.reproject();
    return false;
  }

  /** Make the velocity tangent to the ground, keeping its magnitude for gentle normal changes. */
  private reproject() {
    if (this.gFallback) return; // edge contact: no trustworthy normal, keep the velocity
    const v = this.vel, n = this.gN;
    const sp = v.length();
    if (sp < 1e-6) return;
    const vn = v.dot(n);
    v.addScaledVector(n, -vn);
    const l = v.length();
    // Only rescale for small corrections (curvature); a real impact loses its normal part.
    if (l > 1e-6 && Math.abs(vn) < 0.5 * sp) v.multiplyScalar(sp / l);
  }

  private surfaceMu(): number {
    const T = this.tuning;
    switch (this._surface) {
      case 'sand': return T.muSand;
      case 'ash': return T.muAsh;
      case 'salt': return T.muSalt;
      case 'water': return T.muWater;
      default: return T.muHard;
    }
  }

  // --- dodge -------------------------------------------------------------------------------------

  private simDodge(h: number) {
    const T = this.tuning;
    const u = clamp01((this.dodgeT + h * 0.5) / T.dodgeTime);
    const vm = T.dodgeEndSpeed + (this.dodgeV0 - T.dodgeEndSpeed) * Math.pow(1 - u, T.dodgeEase);
    this.vel.x = this.dodgeX * vm;
    this.vel.z = this.dodgeZ * vm;
    this._invulnerable = this.dodgeT >= T.iframeStart && this.dodgeT <= T.iframeEnd;
    this.yaw = turnToward(this.yaw, this.strafe ? this.aimYaw : yawOf(this.dodgeX, this.dodgeZ), T.dodgeTurnRate * h);

    this.extras(h, false);
    this.moveAlongGround(this.vel.x * h + this.exX, this.vel.z * h + this.exZ, h);
    this.dodgeT += h;
    if (this._state !== 'dodge') return; // rolled off a ledge

    if (this.dodgeT >= T.dodgeTime) {
      this.dodgeCd = T.dodgeCooldown;
      this._invulnerable = false;
      if (this.dashHeld && this.im > 0.25 && !this.strafe) this.sprintLatch = true;
      const keep = this.im > T.deadzone ? 1 : 0.4;
      this.vel.x = this.dodgeX * T.dodgeEndSpeed * keep;
      this.vel.z = this.dodgeZ * T.dodgeEndSpeed * keep;
      this.setState('ground');
    }
  }

  // --- grapple -----------------------------------------------------------------------------------

  startGrapple(target: THREE.Vector3, opts?: { speed?: number; popUp?: number; follow?: boolean }): boolean {
    if (this._state === 'dead' || this._state === 'external') return false;
    if (!Number.isFinite(target.x + target.y + target.z)) return false;
    this.gTarget.copy(target);
    this.movingGrip = opts?.follow ? target : null;
    this.lowering=0;
    this.climbExtension=0;
    this.spring=G.uzur?.shoulder?.transfer?.landing===target && this.grounded && target.y<this.pos.y+.5;
    this.fromSinger=!!this.movingGrip && !this.grounded && G.singer?.mode==='boss' &&
      G.uzur?.shoulder?.transfer?.landing===target;
    this.gSpeed = opts?.speed ?? this.tuning.grappleSpeed;
    this.gPopUp = opts?.popUp ?? this.tuning.grapplePopUp;
    this.gBest = Infinity;
    this.gStuck = 0;
    this.gMantle = 0;
    const dx = target.x - this.center.x, dz = target.z - this.center.z;
    const dl = Math.hypot(dx, dz);
    this.gDirX = dl > 1e-3 ? dx / dl : -Math.sin(this.yaw);
    this.gDirZ = dl > 1e-3 ? dz / dl : -Math.cos(this.yaw);
    this.gTangent = clamp(this.vel.x * this.gDirZ - this.vel.z * this.gDirX, -14, 14);
    this.jumpBuf = 0;
    this.microPending = false;
    this.launched = false;
    this.jumped = true;
    this._grounded = false;
    this.setState('grapple');
    this.emit('player:grapple', { phase: 'pull', x: target.x, y: target.y, z: target.z });
    return true;
  }

  cancelGrapple(): void {
    if (this._state !== 'grapple') return;
    this.vel.multiplyScalar(0.35);
    this.endGrapple();
  }

  private endGrapple() {
    this.movingGrip = null;
    this.airCap = this.speed;
    this.setState('air');
    const t = this.gTarget;
    this.emit('player:grapple', { phase: 'release', x: t.x, y: t.y, z: t.z });
  }

  private simGrapple(h: number) {
    const T = this.tuning;
    const t = this.gTarget;
    if(this.movingGrip) {
      // During a roar the elbow can rise another 20 m after the grip
      // catches. Budget that extra travel at the normal pull speed.
      // An actual obstruction still trips the usual stuck check.
      if(G.uzur?.shoulder?.transfer?.landing===this.movingGrip) {
        const rise=Math.max(0,this.movingGrip.y-t.y);
        this.climbExtension=Math.min(.85,this.climbExtension+rise/this.gSpeed);
      }
      t.copy(this.movingGrip);
    }
    const fx = this.center.x, fy = this.center.y - FEET, fz = this.center.z;
    const dx = t.x - fx, dy = t.y - fy, dz = t.z - fz;
    const dist = Math.hypot(dx, dy, dz);
    if (this.lowering > 0) {
      const stand=G.uzur?.shoulder?.lowering?.(this.movingGrip,true);
      if(!stand){this.endGrapple();return;}
      this.lowering=Math.min(1,this.lowering+h/.21);
      const t=this.lowering;
      this.center.copy(this.gFrom).applyMatrix4(G.uzur.shoulder.matrix).lerp(stand,t);
      this.center.y+=FEET*t+Math.sin(t*Math.PI)*.22;
      this.vel.set(0,0,0);
      this.syncBody();
      if(t>=1) {
        this.endGrapple();
        this.plantFeet(stand,G.uzur.shoulder.normal,this.yaw);
        // Relative arrival speed of the last short arc, in metres per second.
        this.landImpact=.22*Math.PI/.21;
        this.sinceLand=0;
        this.emit('player:land',{impact:this.landImpact,surface:this._surface});
      }
      return;
    }
    if (this.gMantle > 0) {
      // Caught under the lip: haul straight over it (no collision), up first and then in.
      this.gMantle = Math.min(1, this.gMantle + h / 0.28);
      const k = this.gMantle, up = Math.min(1, k * 1.6), inn = k * k;
      this.center.set(
        this.gFrom.x + (t.x - this.gFrom.x) * inn,
        this.gFrom.y + (t.y + 0.25 + FEET - this.gFrom.y) * (1 - (1 - up) * (1 - up)),
        this.gFrom.z + (t.z - this.gFrom.z) * inn,
      );
      this.vel.set(0, 0, 0);
      this.syncBody();
      if (k >= 1) this.grapplePop();
      return;
    }
    if (dist <= T.grappleArrive) { this.grapplePop(); return; }

    // Aim a little above the target, proportional to the remaining distance: a slight arc.
    let ay = dy + Math.min(dist, 25) * T.grappleArc;
    // A downhill cast first pushes off the perch. Pulling downwards from
    // the first tick can pin the capsule to the slab it is trying to leave.
    if(this.spring && this._stateTime<.32){
      const launch=Math.hypot(dx,dz)*.21;
      ay+=Math.max(0,launch-ay)*clamp01((.32-this._stateTime)/.12);
    }
    if(this.fromSinger && G.singer)ay=pullOverSinger(G.singer,fx,fy,fz,dx,ay,dz);
    const al = Math.hypot(dx, ay, dz);
    const ease = 0.2 + 0.8 * clamp01(this._stateTime / T.grappleEaseIn);
    const s = this.gSpeed * ease;
    const steer = this.intent.x * this.gDirZ - this.intent.z * this.gDirX;
    this.gTangent = clamp(this.gTangent * Math.exp(-h * 1.6) + steer * h * 18, -14, 14);
    const side = this.gTangent * clamp01((dist - 0.5) / 3);
    this.vel.set((dx / al) * s + this.gDirZ * side, (ay / al) * s, (dz / al) * s - this.gDirX * side);
    const hd = Math.hypot(dx, dz);
    if (hd > 0.3) this.yaw = turnToward(this.yaw, yawOf(dx, dz), T.turnRate * 1.5 * h);

    this.moveCC(this.vel.x * h, this.vel.y * h, this.vel.z * h);
    this.probe();

    // During the first roar the shoulder can gain on the courier.
    // Measure her own advance against this tick's anchor as well. A
    // blocked capsule or a slide parallel to the lip still times out.
    const climbing = this.movingGrip && G.uzur?.shoulder?.transfer?.landing === this.movingGrip &&
      (this.center.x-fx)*dx+(this.center.y-FEET-fy)*dy+(this.center.z-fz)*dz > .21*s*h*dist;
    if (dist < this.gBest - 0.05 || climbing) { this.gBest = dist; this.gStuck = 0; }
    else this.gStuck += h;
    if (this.gStuck > T.grappleStuckTime) {
      // Stuck means rock is in the way (usually the underside of the lip): a pop would only hit it again.
      if (dist <= T.grappleMantleReach) { this.gMantle = 0.0001; this.gFrom.copy(this.center); }
      else { this.vel.multiplyScalar(0.25); this.endGrapple(); }
      return;
    }
    if (this._stateTime > T.grappleMaxTime+this.climbExtension) { this.vel.multiplyScalar(0.25); this.endGrapple(); }
  }

  private grapplePop() {
    if(this.movingGrip && G.uzur?.shoulder?.lowering?.(this.movingGrip,false)){
      this.lowering=.0001;
      this.gFrom.copy(this.center).applyMatrix4(G.uzur.shoulder.inverse);
      this.vel.set(0,0,0);
      return;
    }
    const T = this.tuning;
    const rise = Math.max(0.3, this.gTarget.y + this.gPopUp - (this.center.y - FEET));
    this.vel.set(this.gDirX * T.grappleForward, Math.sqrt(2 * T.gravityUp * rise), this.gDirZ * T.grappleForward);
    this.jumped = true;
    this.jumpCutDone = true;
    this.noSnapT = 0.15;
    this.gLanding = true;
    this.endGrapple();
  }

  // --- stagger / dead ----------------------------------------------------------------------------

  private simLimp(h: number) {
    const T = this.tuning;
    const v = this.vel;
    if (this._grounded && this.noSnapT <= 0) {
      const sp = Math.hypot(v.x, v.z);
      const ns = Math.max(0, sp - T.staggerFriction * h);
      if (sp > 1e-6) { v.x *= ns / sp; v.z *= ns / sp; }
      const y0 = this.center.y;
      const n = this.gN;
      this.moveCC(v.x * h, -(n.x * v.x + n.z * v.z) * h / Math.max(n.y, 0.35) - 0.01, v.z * h);
      this.wallFix();
      this._grounded = this.settle(this.tuning.snapDist);
      v.y = this._grounded ? (this.center.y - y0) / h : Math.min((this.center.y - y0) / h, 2);
    } else {
      const vy0 = v.y;
      v.y = Math.max(v.y - (v.y > 0 ? T.gravityUp : T.gravityDown) * h, -T.maxFall);
      _vPre.copy(v);
      this.moveCC(v.x * h, 0.5 * (vy0 + v.y) * h, v.z * h);
      this.velFix3D(false);
      this.probe();
      if (this.gContact && this.gStandable && this.approaching()) {
        this._grounded = true;
        v.y = 0;
      } else this._grounded = false;
    }
    if (this._state === 'stagger') {
      this.staggerT -= h;
      if (this.staggerT <= 0) {
        this.jumped = true;
        this.setState(this._grounded ? 'ground' : 'air');
      }
    }
  }

  // --- shared movement helpers -------------------------------------------------------------------

  /** Lunge displacement and the soft zone boundary for this sub-step (into exX/exZ; may edit vel). */
  private extras(h: number, lunge: boolean) {
    const T = this.tuning;
    this.exX = 0;
    this.exZ = 0;
    if (this.lungeT < this.lungeDur) {
      const e0 = 1 - (1 - this.lungeT / this.lungeDur) ** 2;
      this.lungeT = Math.min(this.lungeDur, this.lungeT + h);
      const e1 = 1 - (1 - this.lungeT / this.lungeDur) ** 2;
      if (lunge) {
        this.exX += this.lungeX * this.lungeDist * (e1 - e0);
        this.exZ += this.lungeZ * this.lungeDist * (e1 - e0);
      }
    }
    // Keep the tangent of the step, including a spin's lunge, and let
    // the capsule sweep resolve the resulting movement against the arena.
    const body = G.dungeon?.cantor, radius = body?.solidRadius;
    if (radius) this.separate(body.pos, radius, h);
    // Soft boundary: outward velocity fades out and a gentle push in ramps up over the last metres.
    const inner = PLAY_HALF - T.boundaryRamp;
    const v = this.vel;
    for (let axis = 0; axis < 2; axis++) {
      const p = axis === 0 ? this.center.x : this.center.z;
      const over = Math.abs(p) - inner;
      if (over <= 0) continue;
      const k = clamp01(over / T.boundaryRamp);
      const sgn = Math.sign(p);
      const out = (axis === 0 ? v.x : v.z) * sgn;
      const damp = k >= 1 ? 0 : Math.exp(-30 * k * k * h);
      const push = -sgn * k * k * T.boundaryPush * h;
      if (axis === 0) {
        if (out > 0) v.x = sgn * out * damp;
        this.exX += push;
      } else {
        if (out > 0) v.z = sgn * out * damp;
        this.exZ += push;
      }
    }
  }

  private separate(p: THREE.Vector3, radius: number, h: number) {
    const x = this.center.x - p.x, z = this.center.z - p.z;
    const d = Math.hypot(x,z);
    if (d > radius + CAP_R + 1 || Math.abs(this.center.y - FEET - p.y) > 2.3) return;
    const nx = d > .001 ? x/d : Math.sin(this.yaw);
    const nz = d > .001 ? z/d : Math.cos(this.yaw);
    const v = this.vel;
    const radial = v.x*nx + v.z*nz;
    const projected = radial*h + this.exX*nx + this.exZ*nz;
    // A crossing or moving body can leave both feet inside the boundary.
    // Ease out at running pace. Never teleport or cancel a retreat.
    const amount = Math.min(6*h, radius + CAP_R - d) - projected;
    if (amount <= 0) return;
    const brake = Math.min(Math.max(0, -radial), amount/h);
    v.x += brake*nx;
    v.z += brake*nz;
    this.exX += (amount - brake*h)*nx;
    this.exZ += (amount - brake*h)*nz;
  }

  /** Move the capsule through the character controller and track the result. */
  private moveCC(dx: number, dy: number, dz: number) {
    _mv.x = dx; _mv.y = dy; _mv.z = dz;
    const cc = this.cc;
    cc.computeColliderMovement(this.collider, _mv, undefined, QUERY_WORLD);
    const m = cc.computedMovement();
    _moved.x = m.x; _moved.y = m.y; _moved.z = m.z;
    this.center.x += m.x;
    this.center.y += m.y;
    this.center.z += m.z;
    // Hard stop at the zone edge (the soft push normally keeps us well inside).
    const lim = PLAY_HALF;
    if (this.center.x > lim) this.center.x = lim; else if (this.center.x < -lim) this.center.x = -lim;
    if (this.center.z > lim) this.center.z = lim; else if (this.center.z < -lim) this.center.z = -lim;
    this.ccGrounded = cc.computedGrounded();
    const count = Math.min(cc.numComputedCollisions(), MAX_COLL);
    this.collCount = 0;
    this.collBestNy = -1;
    for (let i = 0; i < count; i++) {
      const c = cc.computedCollision(i, this.coll ?? undefined);
      if (!c) continue;
      this.coll = c;
      const n = c.normal1;
      const k = this.collCount++ * 3;
      this.collNs[k] = n.x; this.collNs[k + 1] = n.y; this.collNs[k + 2] = n.z;
      if (n.y > this.collBestNy) { this.collBestNy = n.y; this.collN.set(n.x, n.y, n.z); }
    }
    this.syncBody();
  }

  /** Grounded movement: kill the horizontal velocity going into walls (not into the floor). */
  private wallFix() {
    const wallNy = Math.cos(this.tuning.maxWalkSlopeDeg * DEG);
    const v = this.vel;
    const N = this.collNs;
    for (let i = 0; i < this.collCount; i++) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      if (ny >= wallNy) continue;
      const hl = Math.hypot(nx, nz);
      if (hl < 1e-4) continue;
      const ux = nx / hl, uz = nz / hl;
      const d = v.x * ux + v.z * uz;
      if (d < 0) { v.x -= ux * d; v.z -= uz * d; }
    }
  }

  /**
   * Airborne / sliding: remove the velocity going into whatever we hit. While sliding, ground
   * contacts are skipped: the per-triangle contact normals are noisy (they inject outward
   * velocity that reads as a launch) and `reproject` already follows the smooth ground.
   */
  private velFix3D(sliding: boolean) {
    const v = this.vel;
    const N = this.collNs;
    const wallNy = Math.cos(this.tuning.maxWalkSlopeDeg * DEG);
    for (let i = 0; i < this.collCount; i++) {
      const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      if (sliding && ny >= wallNy) continue;
      const d = v.x * nx + v.y * ny + v.z * nz;
      if (d >= 0) continue;
      v.x -= nx * d; v.y -= ny * d; v.z -= nz * d;
    }
  }

  /** Downward probe from the bottom sphere: ground distance, normal, surface. */
  private probe() {
    const T = this.tuning;
    const ox = this.center.x, oy = this.center.y - CAP_HH, oz = this.center.z;
    let hit = raycastWorld(ox, oy, oz, 0, -1, 0, REST + PROBE_LEN);
    // Rapier 0.21 heightfield bug: a vertical ray a hair below a grid line in z misses the
    // terrain entirely. Retry once, nudged a couple of millimetres.
    if (!hit.hit) hit = raycastWorld(ox + 0.0021, oy, oz + 0.0013, 0, -1, 0, REST + PROBE_LEN);
    const terrain = G.terrain;
    const standNy = Math.cos(T.maxWalkSlopeDeg * DEG);
    this.gFallback = false;
    if (hit.hit) {
      this.gHit = true;
      this.gDist = hit.t - REST;
      const th = terrain.heightAt(ox, oz);
      if (hit.surface === 'heightfield' && Math.abs(hit.y - th) < 0.35) {
        // On the terrain: use the smooth analytic normal, not the heightfield facet.
        terrain.normalAt(ox, oz, this.gN, 0.6);
        this._surface = onSinkScreen(ox,oz)?'rock':terrain.surfaceAt(ox, oz);
        this.gLoose = this._surface === 'sand' || this._surface === 'ash';
      } else {
        this.gN.set(hit.nx, hit.ny, hit.nz);
        if (this.gN.y < 0) this.gN.negate();
        // A ledge or road can carry the local deposit. Keep its friction
        // and sound while reading the actual supporting triangle. Only a
        // loose dune can start a slide without the player's input.
        this._surface = hit.surface === 'sand' ? 'sand' :
          Math.abs(hit.y - th) < .35 ? terrain.surfaceAt(ox, oz) : 'rock';
        this.gLoose = false;
      }
      const ny = Math.max(this.gN.y, 0.2);
      this.gRest = REST * (1 / ny - 1);
      this.gContact = this.gDist <= this.gRest + CONTACT_TOL;
    } else {
      this.gHit = false;
      this.gDist = PROBE_LEN;
      this.gRest = 0;
      this.gContact = false;
      this.gLoose = false;
      this.gN.set(0, 1, 0);
    }
    // Capsule resting on an edge the centre ray misses: trust the controller.
    if (!this.gContact && this.ccGrounded) {
      if (this.collBestNy >= standNy) {
        // Edge contact normals are tilted toward the edge; treat the edge as level ground and
        // never as a sand face (it would trigger auto-slides on kerbs).
        this.gContact = true;
        this.gFallback = true;
        this.gN.set(0, 1, 0);
        this.gDist = 0;
        this.gRest = 0;
        this.gLoose = false;
        if (!this.gHit) this._surface = 'rock';
      }
    }
    this.bank.id = 0;
    this.bank.rideable = false;
    if (G.wakes?.list.length && this.gHit && this._state !== 'grapple') this.probeWake(ox, oz);
    this.gStandable = this.gN.y >= standNy || this.gLoose;
  }

  private probeWake(x: number, z: number) {
    const field = G.wakes as WakeField;
    const b = field.sample(x, z, this.bank);
    if (!b.id) return;
    const ground = G.terrain.heightAt(x, z);
    const current = this.center.y - FEET;
    const target = ground + b.height;
    if (current - this.gDist > ground + 0.32 || current < ground - 0.4 || target < current - this.gDist) {
      b.id = 0;
      b.rideable = false;
      return;
    }
    // Let the existing capsule sweep reject a ceiling before accepting the support.
    if (target > current) {
      const dx = _moved.x, dy = _moved.y, dz = _moved.z;
      this.moveCC(0, target - current, 0);
      _moved.x = dx; _moved.y = dy; _moved.z = dz;
      if (target - (this.center.y - FEET) > 0.055) {
        b.id = 0;
        b.rideable = false;
        return;
      }
    }
    this.gDist = this.center.y - FEET - target;
    this.gRest = 0;
    this.gContact = this.gDist <= CONTACT_TOL;
    this.gLoose = true;
    this._surface = 'sand';
    field.normalAt(x, z, this.gN);
  }

  private syncBody() {
    this.body.setTranslation(this.center, false);
    G.physics.propagateModifiedBodyPositionsToColliders();
  }

  private writeOut() {
    const c = this.center;
    let y = c.y - FEET;
    // On a slope the capsule's sphere rests uphill of its centre line: put the feet on the ground.
    if (this._grounded && this.gHit && this.gDist > 0 && this.gDist < 0.6) y -= this.gDist;
    this.pos.set(c.x, y, c.z);
    this.lastOut.copy(this.pos);
    if (this._grounded) this.groundNormal.copy(this.gN);
    else this.groundNormal.set(0, 1, 0);
  }

  /**
   * The safety net, every frame (docs/SAVES.md). Each stuck state ends in rescue():
   *   fell     below the kill floor, or more than buriedDepth under the terrain
   *   bounds   outside the play area (a teleport, a shove past the storm wall)
   *   buried   for buriedTime: under the terrain by UNDER_LAND (the collider's own height), or the
   *            knee and chest balls both in a solid (balls see the heightfield, a capsule never does),
   *            or inside a closed mesh (its winding and ray parity: Rapier sees only a trimesh's
   *            skin), or, going nowhere, a prop 6 cm into the body or the feet ball
   *   wedged   not grounded, in the air or a slide, and not moving for wedgedTime (a crease, a
   *            V-notch between rocks)
   *   trapped  the no-progress watch: pushed NO_PROGRESS.hold s going nowhere, and pushed two ways
   *            far apart, or in a prop. A push into a wall, or a jump at one, never is.
   */
  private safetyNet(dt: number) {
    const T = this.tuning;
    const c = this.center;
    const fx = c.x, fy = c.y - FEET, fz = c.z;
    const moved = c.distanceTo(this.prevCenter);
    this.prevCenter.copy(c);
    if (fy < T.killY) { this.rescue('fell'); return; }
    const st = this._state;
    const free = st === 'ground' || st === 'air' || st === 'slide' || st === 'stagger' || st === 'dodge';
    const feet = { x: fx, y: fy, z: fz };
    this.watch.step(dt, feet, free, this.intent.x, this.intent.z, this.jumpNow, st === 'air' && this.vel.y <= 0);
    this.jumpNow = false;
    const depth = inUndercroft(fx, fy, fz) ? 0 : landAt(fx, fz) - fy;
    const buried = depth > UNDER_LAND || this.bodyIn(fx, fy, fz) || meshAround(fx, fy + 0.9, fz) !== null;
    this.buriedT = buried ? this.buriedT + dt : 0;
    if (this.buriedT > T.buriedTime) { this.rescue(depth > T.buriedDepth ? 'fell' : 'buried'); return; }
    // In a prop, the chest maybe clear (the feet in a step, a slab grown round the body), going nowhere.
    this.sunkT = bodyPenetrated(fx, c.y, fz) ? this.sunkT + dt : 0;
    if (this.sunkT > T.buriedTime && this.watch.still >= T.buriedTime) { this.rescue('buried'); return; }
    const loose = (st === 'air' || st === 'slide') && !this._grounded;
    if (loose && moved < T.wedgedSpeed * dt) this.wedgedT += dt;
    else this.wedgedT = 0;
    if (this.wedgedT > T.wedgedTime) { this.rescue('wedged'); return; }
    if (this.watch.held >= NO_PROGRESS.hold && this.watch.trapped(this.sunkT > 0)) this.rescue('trapped');
  }

  /** The knee and chest balls both overlap the world (terrain included): no room in the body. */
  private bodyIn(x: number, y: number, z: number): boolean {
    const W = G.physics, R = this.identityRot;
    return W.intersectionWithShape({ x, y: y + KNEE_UP, z }, R, this.ball, undefined, QUERY_WORLD) !== null &&
      W.intersectionWithShape({ x, y: y + CHEST_UP, z }, R, this.ball, undefined, QUERY_WORLD) !== null;
  }

  /** Going nowhere, buried or the feet in a solid: this spot is not kept as safe. */
  get suspect(): boolean { return this.watch.suspect || this.buriedT > 0 || this.sunkT > 0; }

  /** The last safe spot, or null (none since the last teleport). */
  get safeSpot(): Spot | null { return this.safeOk ? { x: this.lastSafe.x, y: this.lastSafe.y, z: this.lastSafe.z } : null; }

  /** On open ground: the spot stood on last time becomes the safe spot once the hero walks off it. */
  private markSafe() {
    if (this.bank.id || G.uzur?.onBoard) return;
    const fx = this.center.x, fy = this.center.y - FEET, fz = this.center.z;
    const q = this.pending;
    if (this.pendingOk && Math.hypot(fx - q.x, fz - q.z) > SAFE_LEAVE) {
      this.lastSafe.copy(q);
      this.safeOk = true;
      this.pendingOk = false;
    }
    if (isOpenGround(fx, fy, fz)) { q.set(fx, fy, fz); this.pendingOk = true; }
  }

  /** Put the hero on open ground it can reach: the nearest (buried / wedged / trapped), else the last
   *  safe spot, else the designed respawn (always for a NaN). */
  private rescue(kind: RescueKind) {
    const c = this.center;
    const from = { x: c.x, y: c.y - FEET, z: c.z };
    let s: Spot | null = null;
    let yaw: number | undefined;
    if (kind === 'buried' || kind === 'wedged' || kind === 'trapped') {
      // A trap the open-ground check cannot see reads as open: step at least a body-width away.
      s = findOpenGround(from.x, from.y, from.z, 10, kind === 'trapped' ? 1.5 : 0, reachFrom(from));
      // Wedged in the air off steep faces: the open ground stood on last, even if not walked off yet.
      const q = this.pending;
      if (!s && kind === 'wedged' && this.pendingOk && isOpenGround(q.x, q.y, q.z)) s = { x: q.x, y: q.y, z: q.z };
    }
    const ls = this.lastSafe;
    if (!s && kind !== 'nan' && this.safeOk && Math.hypot(ls.x - from.x, ls.y - from.y, ls.z - from.z) > 0.5 &&
      isOpenGround(ls.x, ls.y, ls.z)) s = { x: ls.x, y: ls.y, z: ls.z };
    if(!s && G.uzur?.active && kind!=='nan') {
      // A moving wall can cover both the boot position and the last safe
      // step. Get clear of the footprint on the same flank before considering
      // the global rest point. Require an actual walkable landing.
      const u=G.uzur;
      const dist=Math.hypot(from.x-u.root.x,from.z-u.root.z);
      if(dist<174) {
        const edge=u.safeEdge(from.x,from.z,Math.max(88,Math.min(143,dist+31)));
        s=findOpenGround(edge.x,landAt(edge.x,edge.z),edge.z,17);
        if(s)yaw=Math.atan2(s.x-u.root.x,s.z-u.root.z);
      }
    }
    if (!s) {
      const r = respawnSpot();
      s = r;
      yaw = r.yaw;
    }
    this.rescues++;
    this.lastRescue = kind;
    this.teleport(s.x, s.y + 0.02, s.z, yaw);
  }

  // --- public commands ---------------------------------------------------------------------------

  /**
   * Put the hero here. Every teleport goes through open ground (docs/SAVES.md): a spot in a solid or
   * under the land moves to the nearest open ground reachable from it. The last safe spot becomes
   * this spot if it is open ground, else there is none.
   */
  teleport(x: number, y: number, z: number, yaw?: number): void {
    G.wakes?.clear?.();
    this.boostedUntil=0;
    G.uzur?.shoulder?.detach?.();
    this.wakeClock = 0;
    this.bank.id = 0;
    this.bank.rideable = false;
    this.movingGrip = null;
    this.gLanding = false;
    const s = this.settled(x, y, z);
    this.place(s.x, s.y, s.z, yaw);
    this.safeOk = isOpenGround(s.x, s.y, s.z);
    if (this.safeOk) this.lastSafe.set(s.x, s.y, s.z);
  }

  /** Put the body here as it is, with no open-ground check: what a solid growing round the hero or a
   *  shove does (the last safe spot stays). Tests and tools; the game teleports. */
  placeUnchecked(x: number, y: number, z: number): void {
    this.place(x, y, z);
  }

  /** (x, y, z) if a body there is not held in a solid, else the nearest open ground it can reach. */
  private settled(x: number, y: number, z: number): Spot {
    if (!Number.isFinite(x + y + z) || !embeddedAt(x, y, z)) return { x, y, z };
    const from = { x, y, z };
    return findOpenGround(x, y, z, 10, 0, reachFrom(from)) ?? findOpenGround(x, y, z, 20) ?? from;
  }

  private place(x: number, y: number, z: number, yaw?: number): void {
    this.cancelConversationStep();
    this.center.set(x, y + FEET, z);
    this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.yaw = yaw;
    this.syncBody();
    this.ccGrounded = false;
    this.collCount = 0;
    this.collBestNy = -1;
    this.pendingOk = false;
    this.watch.reset({ x, y, z });
    this.sunkT = 0;
    this.jumpBuf = this.dashBuf = 0;
    this.lungeDur = this.lungeT = 0;
    this.launched = this.microPending = false;
    this.jumped = true;
    this.buriedT = 0;
    this.wedgedT = 0;
    this.prevCenter.copy(this.center);
    this._airTime = 0;
    this.probe();
    this._grounded = this.gContact && this.gStandable;
    if (this._state !== 'dead' && this._state !== 'external') {
      this.setState(this._grounded ? 'ground' : 'air');
    }
    this._stateTime = 0;
    this.writeOut();
  }

  /** Make space only when the two actors already overlap. Let the same
   * capsule that walks there reject a wall, and keep to the same footing. */
  makeConversationSpace(speaker: THREE.Vector3): boolean {
    this.cancelConversationStep();
    const { pos, cc, collider } = this;
    if (!this._grounded || this._state !== 'ground' || Math.abs(pos.y - speaker.y) > .34) return false;
    const dx = pos.x - speaker.x, dz = pos.z - speaker.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= .55) return false;
    const away = distance > .03 ? Math.atan2(dx, dz) : this.yaw;
    for (const turn of [0, .62, -.62, 1.22, -1.22, 1.55, -1.55]) {
      const x = Math.sin(away + turn), z = Math.cos(away + turn);
      const along = dx * x + dz * z;
      const reach = Math.sqrt(.93 ** 2 - distance ** 2 + along ** 2) - along;
      const toX = pos.x + x * reach, toZ = pos.z + z * reach;
      const floor = groundBelow(toX, pos.y + .23, toZ, .46);
      const middle = groundBelow(pos.x + x * reach * .5, pos.y + .23, pos.z + z * reach * .5, .46);
      if (!floor || !middle || floor.ny < .83 || middle.ny < .83 || !isOpenGround(toX, floor.y, toZ)) continue;
      cc.computeColliderMovement(collider, { x:toX - pos.x, y:Math.max(0, floor.y - pos.y), z:toZ - pos.z }, undefined, QUERY_WORLD);
      const swept = cc.computedMovement();
      if (Math.hypot(swept.x - (toX - pos.x), swept.z - (toZ - pos.z)) > .055) continue;
      this.conversationStep = { x:toX, z:toZ, speaker, elapsed:0 };
      this.vel.set(0, 0, 0);
      this.jumpBuf = this.dashBuf = this.lungeDur = this.lungeT = 0;
      this.sprintLatch = this._sprinting = false;
      return true;
    }
    return false;
  }

  cancelConversationStep(): void {
    if (!this.conversationStep) return;
    this.conversationStep = undefined;
    this.vel.x = this.vel.z = 0;
  }

  private stepForConversation(h: number): boolean {
    const step = this.conversationStep;
    if (!step) return false;
    const dx = step.x - this.center.x, dz = step.z - this.center.z;
    const d = Math.hypot(dx, dz);
    if (!G.dialog?.isOpen || !this._grounded || d < .015 || step.elapsed > .85) {
      this.cancelConversationStep();
      return false;
    }
    step.elapsed += h;
    const pace = Math.min(1.8, .6 + step.elapsed * 5.5, .52 + d * 4.7);
    const fraction = Math.min(1, pace * h / d);
    const x0 = this.center.x, z0 = this.center.z;
    this.moveAlongGround(dx * fraction, dz * fraction, h, false);
    this.vel.x = (this.center.x - x0) / h;
    this.vel.z = (this.center.z - z0) / h;
    this.yaw = turnToward(this.yaw, Math.atan2(this.center.x - step.speaker.x,this.center.z - step.speaker.z), 7 * h);
    if (!this._grounded || this.blockedT > .10) this.cancelConversationStep();
    else this.footsteps();
    return true;
  }

  /** The supporting bone moved after the controller and physics step. Keep
   * the capsule, public feet and IK normal in the same frame. */
  carryByRock(feet: THREE.Vector3, normal: THREE.Vector3) {
    this.center.copy(feet);
    this.gRest=REST*(1/Math.max(0.5,normal.y)-1);
    this.center.y += FEET + this.gRest + 0.002;
    this.syncBody();
    this.pos.copy(feet);
    this.lastOut.copy(feet);
    this._surface='rock';
    this.gLoose=false;
    this.groundNormal.copy(normal);
    this.gN.copy(normal);
    this.gDist = 0;
  }

  plantFeet(feet:THREE.Vector3,normal:THREE.Vector3,yaw:number) {
    this.carryByRock(feet,normal);
    this._grounded=true;
    this.yaw=yaw;
    this.vel.set(0,0,0);
    this.setState('ground');
  }

  impulse(x: number, y: number, z: number): void {
    this.vel.x += x;
    this.vel.y += y;
    this.vel.z += z;
    if (y > 2 && this._state !== 'external' && this._state !== 'grapple') {
      this.noSnapT = 0.12;
      this._grounded = false;
      this.jumped = true;
      this.jumpCutDone = true;
      this.launched = false;
      this.airCap = this.speed;
      if (this._state === 'ground' || this._state === 'slide' || this._state === 'dodge') this.setState('air');
    }
  }

  lunge(yaw: number, distance: number, duration: number): void {
    this.lungeX = -Math.sin(yaw);
    this.lungeZ = -Math.cos(yaw);
    this.lungeDist = distance;
    this.lungeDur = Math.max(duration, 1e-3);
    this.lungeT = 0;
  }

  stagger(dirX: number, dirZ: number, force: number, duration: number): void {
    if (this._state === 'dead' || this._state === 'external') return;
    if (this._state === 'grapple') this.endGrapple();
    const l = Math.hypot(dirX, dirZ);
    if (l > 1e-4) {
      this.vel.x = (dirX / l) * force;
      this.vel.z = (dirZ / l) * force;
    }
    this.microPending = false;
    this.launched = false;
    this.staggerT = duration;
    this.setState('stagger');
  }

  setExternal(on: boolean): void {
    if (on) {
      if (this._state === 'external') return;
      if (this._state === 'grapple') this.endGrapple();
      this.microPending = false;
      this.setState('external');
      this._grounded = false;
      this.writeOut();
    } else if (this._state === 'external') {
      // Off a mount or out of a scripted move: through open ground, like a teleport.
      const s = this.settled(this.pos.x, this.pos.y, this.pos.z);
      if (s.x !== this.pos.x || s.y !== this.pos.y || s.z !== this.pos.z) this.vel.set(0, 0, 0);
      this.pos.set(s.x, s.y, s.z);
      this.center.set(s.x, s.y + FEET, s.z);
      this.syncBody();
      this.safeOk = isOpenGround(s.x, s.y, s.z);
      if (this.safeOk) this.lastSafe.set(s.x, s.y, s.z);
      this.pendingOk = false;
      this.watch.reset(s);
      this.buriedT = this.sunkT = this.wedgedT = 0;
      this.prevCenter.copy(this.center);
      this.ccGrounded = false;
      this.collCount = 0;
      this.collBestNy = -1;
      this.jumped = true;
      // The mount has committed its launch. Releasing the hold after
      // take-off mustn't apply a leftover short-jump cut from on foot.
      this.jumpCutDone = true;
      this.launched = false;
      this.airCap = this.speed;
      this.probe();
      this._grounded = this.gContact && this.gStandable && this.vel.y <= 0.5;
      this.setState(this._grounded ? 'ground' : 'air');
      this.lastOut.copy(this.pos);
    }
  }

  setDead(dead: boolean): void {
    if (dead) {
      if (this._state === 'dead') return;
      if (this._state === 'grapple') this.endGrapple();
      this.microPending = false;
      this.launched = false;
      this._sprinting = false;
      this.setState('dead');
    } else if (this._state === 'dead') {
      this.jumped = true;
      this.setState(this._grounded ? 'ground' : 'air');
    }
  }

  /** Remove the body/collider/controller from the physics world. */
  dispose(): void {
    G.physics.removeCharacterController(this.cc);
    G.physics.removeRigidBody(this.body);
  }
}
