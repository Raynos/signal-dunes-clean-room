// Aim assist for first-person aiming (ranged in hand). Strongest on touch, mild on gamepad, off
// on mouse. Four parts, all tunable in AIM_ASSIST:
//  (a) friction   - look sensitivity drops while the reticle is over a target's assist cone
//  (b) magnetism  - when the player or the target moves, the view follows a fraction of the
//                   target's angular motion (rotational assist) plus a gentle centring pull.
//                   Scaled down by look input magnitude and zeroed when the thumb pushes the
//                   other way, so a deliberate swipe always wins
//  (c) ADS snap   - entering aim-down-sights eases the view onto the nearest target within a
//                   few degrees over ~0.12 s
//  (d) bullet magnetism - a wider hit test (pad) for hitscan rays and projectiles, and (touch /
//                   gamepad) a ballistic lift so a centred bow shot lands on the target
//
// It writes G.cam.yaw / G.cam.pitch (the camera rig integrates look on top) and owns
// G.input.lookScale while a ranged weapon is drawn (friction x ADS sensitivity).
//
// Look input: the camera rig consumes look input, so it should report it here each frame via
// noteLook(dyaw, dpitch, dt) (G.combat.noteLook forwards). Without that, the look rate is
// estimated from camera yaw/pitch changes that the assist did not make itself.

import * as THREE from 'three';
import { G } from '../core/g';
import type { Actor } from '../entities/actor';
import { angleDelta, clamp01, damp, smoothstep } from '../core/math';
import { canFocus } from './util';
import { raycastWorld } from '../core/physics';

const DEG = Math.PI / 180;

export interface AimAssistProfile {
  /** Look scale at the centre of a target (1 = no friction). */
  friction: number;
  /** Half-angle where friction starts (deg). */
  frictionConeDeg: number;
  /** Fraction of the target's relative angular motion the view follows (0..1). */
  magnet: number;
  /** Centring pull while tracking: rad/s per rad of error, only while something moves. */
  magnetCentre: number;
  magnetConeDeg: number;
  /** ADS snap cone (deg) and ease time (s). 0 cone disables. */
  adsSnapConeDeg: number;
  adsSnapTime: number;
  /** Extra radius (m) added to bodies for hitscan / projectile hit tests. */
  bulletPad: number;
  /** 0..1: how much of the arrow drop to compensate when a target is under the reticle. */
  ballistic: number;
}

export const AIM_ASSIST = {
  touch: {
    friction: 0.45, frictionConeDeg: 5.5, magnet: 0.6, magnetCentre: 2.2, magnetConeDeg: 5,
    adsSnapConeDeg: 6, adsSnapTime: 0.12, bulletPad: 0.22, ballistic: 1,
  } as AimAssistProfile,
  gamepad: {
    friction: 0.62, frictionConeDeg: 4, magnet: 0.35, magnetCentre: 1.2, magnetConeDeg: 3.5,
    adsSnapConeDeg: 4.5, adsSnapTime: 0.12, bulletPad: 0.1, ballistic: 0.6,
  } as AimAssistProfile,
  kbm: {
    friction: 1, frictionConeDeg: 0, magnet: 0, magnetCentre: 0, magnetConeDeg: 0,
    adsSnapConeDeg: 0, adsSnapTime: 0.12, bulletPad: 0, ballistic: 0,
  } as AimAssistProfile,
  /** Max distance a target can be assisted at. */
  maxRange: 90,
  /** Friction ease speed (1/s). */
  frictionLambda: 14,
  /** Look rate (rad/s) below which input is noise, and above which magnetism is fully off. */
  lookDead: 0.04,
  lookCancel: 0.9,
  /** Cone widens near the target: use at least atan(assistRadius / dist). */
  assistRadius: 0.9,
  /** Max cone (deg) whatever the distance (close range would otherwise be huge). */
  maxConeDeg: 12,
  /** Master switch and strength multiplier (settings menu). */
  enabled: true,
  strength: 1,
};

const _dir = new THREE.Vector3();
const _tp = new THREE.Vector3();
const _o = new THREE.Vector3();

const yawOf = (x: number, z: number) => Math.atan2(-x, -z);

export class AimAssist {
  /** Current target under assist, if any. */
  target: Actor | null = null;
  /** Angular error (rad) to the target this frame. */
  error = 0;
  /** Current friction factor (1 = none). */
  friction = 1;
  /** Measured look input (rad/s) this frame. */
  lookRate = 0;
  /** Last applied magnetism/snap yaw & pitch (rad), for tests and debug. */
  appliedYaw = 0;
  appliedPitch = 0;

  private lookYaw = 0;
  private lookPitch = 0;
  private lookNoted = false;
  private prevCamYaw = NaN;
  private prevCamPitch = NaN;
  private prevTarget: Actor | null = null;
  private prevTYaw = 0;
  private prevTPitch = 0;
  private snapT = -1;
  private snapDur = 0.12;
  private snapYaw = 0;
  private snapPitch = 0;
  private snapDoneYaw = 0;
  private snapDonePitch = 0;

  profile(): AimAssistProfile {
    const d = G.input?.device ?? 'kbm';
    return AIM_ASSIST[d] ?? AIM_ASSIST.kbm;
  }

  /** Hit-test padding for the current device (bullet magnetism). */
  private get strength() {
    return AIM_ASSIST.strength * clamp01((G.input as any)?.aimAssist ?? 1);
  }

  get pad(): number {
    return AIM_ASSIST.enabled ? this.profile().bulletPad * this.strength : 0;
  }

  /** Report the look input the camera consumed this frame (radians, same sign as InputApi). */
  noteLook(dyaw: number, dpitch: number, dt: number) {
    const rate = dt > 0 ? Math.hypot(dyaw, dpitch) / dt : 0;
    this.lookYaw = dyaw;
    this.lookPitch = dpitch;
    this.lookRate = rate;
    this.lookNoted = true;
  }

  /** Begin an ADS snap toward the current best target (call when ADS turns on). */
  startAdsSnap() {
    const p = this.profile();
    if (!AIM_ASSIST.enabled || this.strength <= 0 || p.adsSnapConeDeg <= 0) return;
    const cam = G.cam;
    if (!cam) return;
    const t = this.findTarget(p.adsSnapConeDeg * DEG);
    if (!t) return;
    this.targetAngles(t);
    this.snapYaw = angleDelta(cam.yaw, this.tYaw) * this.strength;
    this.snapPitch = (this.tPitch - cam.pitch) * this.strength;
    this.snapT = 0;
    this.snapDur = Math.max(0.01, p.adsSnapTime);
    this.snapDoneYaw = this.snapDonePitch = 0;
  }

  private tYaw = 0;
  private tPitch = 0;
  private targetAngles(a: Actor) {
    const cam = G.cam!;
    a.aimPoint(_tp);
    _tp.sub(cam.aimOrigin);
    this.tYaw = yawOf(_tp.x, _tp.z);
    this.tPitch = Math.atan2(_tp.y, Math.hypot(_tp.x, _tp.z));
  }

  /**
   * Best assist target near the reticle within `cone` (or the device's widest cone).
   * Hostile, alive, targetable, with line of sight.
   */
  findTarget(cone?: number): Actor | null {
    const cam = G.cam;
    const actors = G.actors;
    if (!cam || !actors) return null;
    const p = this.profile();
    const c = cone ?? Math.max(p.frictionConeDeg, p.magnetConeDeg) * DEG;
    if (c <= 0) return null;
    const r = actors.inCone(cam.aimOrigin, cam.aimDir, AIM_ASSIST.maxRange, Math.min(AIM_ASSIST.maxConeDeg * DEG, c * 3),
      (a) => a.faction === 'hostile' && canFocus(a));
    if (!r) return null;
    // Distance-aware cone: a fixed world radius near the target, never wider than maxConeDeg.
    const allowed = Math.min(AIM_ASSIST.maxConeDeg * DEG, Math.max(c, Math.atan2(AIM_ASSIST.assistRadius, r.dist)));
    if (r.angle > allowed) return null;
    if (!this.los(r.actor)) return null;
    return r.actor;
  }

  private los(a: Actor): boolean {
    if (!G.physics || !G.cam) return true;
    try {
      a.aimPoint(_tp);
      _o.copy(G.cam.aimOrigin);
      _dir.copy(_tp).sub(_o);
      const d = _dir.length();
      if (d < 0.5) return true;
      _dir.divideScalar(d);
      const h = raycastWorld(_o.x, _o.y, _o.z, _dir.x, _dir.y, _dir.z, d - 0.3);
      return !h.hit;
    } catch {
      return true;
    }
  }

  /**
   * Per frame while a ranged weapon is in hand (first person). `adsLookScale` is the ADS
   * sensitivity multiplier (zoomFov / baseFov blended by ADS amount); the result is written to
   * G.input.lookScale. Call `release()` when the ranged weapon is put away.
   */
  update(dt: number, adsLookScale: number) {
    const cam = G.cam;
    const inp = G.input;
    this.appliedYaw = this.appliedPitch = 0;
    if (!cam) {
      if (inp) inp.lookScale = adsLookScale;
      return;
    }
    const p = this.profile();
    const on = AIM_ASSIST.enabled && this.strength > 0 && p.frictionConeDeg + p.magnetConeDeg + p.adsSnapConeDeg > 0;

    // Look rate: reported by the camera, else inferred from camera motion we did not cause.
    if (!this.lookNoted && Number.isFinite(this.prevCamYaw) && dt > 0) {
      const dy = angleDelta(this.prevCamYaw, cam.yaw);
      const dp = cam.pitch - this.prevCamPitch;
      this.lookYaw = dy;
      this.lookPitch = dp;
      this.lookRate = Math.hypot(dy, dp) / dt;
    }
    this.lookNoted = false;

    const tgt = on ? this.findTarget() : null;
    this.target = tgt;
    let fr = 1;
    if (tgt) {
      this.targetAngles(tgt);
      const ey = angleDelta(cam.yaw, this.tYaw);
      const ep = this.tPitch - cam.pitch;
      this.error = Math.hypot(ey, ep);
      const dist = tgt.pos.distanceTo(cam.aimOrigin);
      const cone = Math.min(AIM_ASSIST.maxConeDeg * DEG, Math.max(p.frictionConeDeg * DEG, Math.atan2(AIM_ASSIST.assistRadius, dist)));
      if (cone > 0 && this.error < cone) {
        const close = 1 - this.error / cone;
        fr = 1 - (1 - p.friction) * this.strength * smoothstep(0, 0.6, close);
      }

      // Magnetism: follow the target's angular motion (relative to the eye), never against the thumb.
      const sameTarget = tgt === this.prevTarget;
      const k = 1 - smoothstep(AIM_ASSIST.lookDead, AIM_ASSIST.lookCancel, this.lookRate);
      if (sameTarget && p.magnet > 0 && k > 0 && dt > 0) {
        const mcone = Math.min(AIM_ASSIST.maxConeDeg * DEG, Math.max(p.magnetConeDeg * DEG, Math.atan2(AIM_ASSIST.assistRadius, dist)));
        if (this.error < mcone) {
          const dTy = angleDelta(this.prevTYaw, this.tYaw);
          const dTp = this.tPitch - this.prevTPitch;
          const moving = Math.min(1, Math.hypot(dTy, dTp) / dt / 0.05);
          let ay = dTy * p.magnet;
          let ap = dTp * p.magnet;
          // Centring only while something moves (a static scene never drags the view).
          const c = Math.min(1, p.magnetCentre * dt) * moving * (1 - this.error / mcone);
          ay += ey * c;
          ap += ep * c;
          const s = k * this.strength;
          ay *= s;
          ap *= s;
          // Never fight the thumb: drop any component that opposes the look input this frame.
          if (this.lookRate > AIM_ASSIST.lookDead) {
            if (ay * this.lookYaw < 0) ay = 0;
            if (ap * this.lookPitch < 0) ap = 0;
          }
          this.applyView(ay, ap);
        }
      }
      this.prevTYaw = this.tYaw;
      this.prevTPitch = this.tPitch;
    } else {
      this.error = 0;
    }
    this.prevTarget = tgt;

    // ADS snap: eased over snapDur; a deliberate look cancels the remainder.
    if (this.snapT >= 0) {
      if (this.lookRate > AIM_ASSIST.lookCancel * 0.5) this.snapT = -1;
      else {
        this.snapT = Math.min(this.snapDur, this.snapT + dt);
        const u = this.snapT / this.snapDur;
        const e = 1 - (1 - u) * (1 - u) * (1 - u);
        const wy = this.snapYaw * e - this.snapDoneYaw;
        const wp = this.snapPitch * e - this.snapDonePitch;
        this.snapDoneYaw += wy;
        this.snapDonePitch += wp;
        this.applyView(wy, wp);
        if (u >= 1) this.snapT = -1;
      }
    }

    this.friction = on ? damp(this.friction, fr, AIM_ASSIST.frictionLambda, dt) : 1;
    if (inp) inp.lookScale = adsLookScale * this.friction;
    this.prevCamYaw = cam.yaw;
    this.prevCamPitch = cam.pitch;
  }

  private applyView(dy: number, dp: number) {
    const cam = G.cam;
    if (!cam || (dy === 0 && dp === 0)) return;
    cam.yaw += dy;
    cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch + dp));
    this.appliedYaw += dy;
    this.appliedPitch += dp;
  }

  /** Put the view back to normal (ranged weapon away). */
  release() {
    this.target = null;
    this.prevTarget = null;
    this.snapT = -1;
    this.friction = 1;
    this.prevCamYaw = NaN;
    if (G.input) G.input.lookScale = 1;
  }

  /**
   * Ballistic lift (radians of extra pitch) so a projectile launched at `speed` with `gravity`
   * from `origin` along the current aim lands on the assisted target. 0 when no target / off.
   */
  ballisticLift(origin: THREE.Vector3, speed: number, gravity: number): number {
    const p = this.profile();
    if (!AIM_ASSIST.enabled || p.ballistic <= 0 || gravity <= 0 || !G.cam) return 0;
    const t = this.target ?? this.findTarget();
    if (!t) return 0;
    t.aimPoint(_tp);
    const dx = _tp.x - origin.x, dz = _tp.z - origin.z;
    const x = Math.hypot(dx, dz);
    const y = _tp.y - origin.y;
    const v2 = speed * speed;
    const disc = v2 * v2 - gravity * (gravity * x * x + 2 * y * v2);
    if (disc < 0 || x < 1) return 0;
    const need = Math.atan2(v2 - Math.sqrt(disc), gravity * x);
    const straight = Math.atan2(y, x);
    return clamp01(p.ballistic * this.strength) * Math.max(0, need - straight);
  }
}
