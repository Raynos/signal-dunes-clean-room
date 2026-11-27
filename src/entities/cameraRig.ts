// The camera: third-person orbit that becomes first person when a ranged weapon comes up.
// Framing is tuned separately for portrait and landscape; everything eases, nothing cuts.

import * as THREE from 'three';
import { G } from '../core/g';
import type { CameraRigApi, CameraMode } from '../core/contracts';
import { groundYBelow, raycastWorld } from '../core/physics';
import { clamp, clamp01, lerp, damp, angleDelta, smoothstep, noise2 } from '../core/math';

export const CAM_TUNING = {
  // third person
  distPortrait: 5.4,
  distLandscape: 4.6,
  fovPortrait: 76,
  fovLandscape: 52,
  /** How far below screen centre the hero sits, as a fraction of the half-height. */
  framePortrait: 0.34,
  frameLandscape: 0.16,
  shoulderPortrait: 0.18,
  shoulderLandscape: 0.55,
  pivotHeight: 1.42,
  pitchMin: -1.15,
  pitchMax: 1.05,
  // first person
  eyeHeight: 1.63,
  fovFpPortrait: 84,
  fovFpLandscape: 64,
  fpBlendTime: 0.34,
  // feel
  followLazy: 1.3,
  followDelay: 0.8,
  followSlide: 3.2,
  speedFov: 13,
  boomOut: 5,
  // mounts
  distMount: 7.6,
  distSinger: 27,
};

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _p = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _piv = new THREE.Vector3();

export class CameraRig implements CameraRigApi {
  mode: CameraMode = 'third';
  yaw = 0;
  pitch = -0.1;
  fpBlend = 0;
  readonly aimOrigin = new THREE.Vector3();
  readonly aimDir = new THREE.Vector3(0, 0, -1);
  /** Override the follow distance / pivot height (mounts, the Singer, boss framing). null = default. */
  follow: { dist: number; height: number; yaw?: number } | null = null;
  /** Cinematic shot: when `active`, the camera eases to it and ignores input. */
  readonly cine = { active: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, blend: 0 };
  /** Extra roll (radians) requested by mounts. */
  roll = 0;

  private cam: THREE.PerspectiveCamera;
  private pivot = new THREE.Vector3();
  private dist = 5;
  private boom = 5;
  private adsT = 0;
  private adsOn = false;
  private adsFov = 40;
  private trauma = 0;
  private kickP = 0;
  private kickY = 0;
  private kickVP = 0;
  private kickVY = 0;
  private punchFov = 0;
  private sinceLook = 9;
  private speedK = 0;
  private rollS = 0;
  private started = false;
  private fpTarget = 0;

  constructor() {
    this.cam = G.camera;
    G.events.on('camera:shake', (e) => {
      let a = e.amount;
      if (e.x !== undefined && e.z !== undefined) {
        const d = Math.hypot(e.x - this.pivot.x, (e.y ?? this.pivot.y) - this.pivot.y, e.z - this.pivot.z);
        a *= 1 / (1 + (d / 14) * (d / 14));
      }
      this.shake(a, e.duration);
    });
    G.events.on('boss:cine', (e) => this.playShot(e));
  }

  /** Seconds left on a scripted shot (boss:cine). */
  private shotT = 0;

  /**
   * A scripted shot: look from a point at a point for a while, then hand the camera back. The
   * asker picks the spot from a plan view, so lift it clear of any rock it landed in and of
   * anything standing between it and the subject.
   */
  playShot(e: { dur: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; fov?: number }) {
    const c = this.cine;
    // (under the dunes the room is the room: there is nothing above to climb out to)
    const open = !G.dungeon?.inside;
    let y = open ? Math.max(e.y, groundYBelow(e.x, e.z, e.y + 400) + 4) : e.y;
    const dx = e.tx - e.x, dz = e.tz - e.z;
    for (let i = 0; open && i < 5; i++) {
      const dy = e.ty - y;
      const l = Math.hypot(dx, dy, dz) || 1;
      // the far third is the subject itself (it is rock too)
      if (!raycastWorld(e.x, y, e.z, dx / l, dy / l, dz / l, l * 0.66).hit) break;
      y += 22;
    }
    c.pos.set(e.x, y, e.z);
    c.look.set(e.tx, e.ty, e.tz);
    c.fov = e.fov ?? 50;
    c.active = true;
    this.shotT = Math.max(0.5, e.dur);
  }

  setMode(mode: CameraMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.fpTarget = mode === 'first' ? 1 : 0;
    G.events.emit('camera:mode', { mode });
  }
  shake(amount: number, _duration?: number) {
    this.trauma = Math.min(1, Math.max(this.trauma, amount));
  }
  kick(pitch: number, yaw = 0) {
    this.kickVP += pitch * 28;
    this.kickVY += (yaw || (Math.random() - 0.5) * pitch * 0.5) * 28;
  }
  punch(fov: number) {
    this.punchFov += fov;
  }
  setAds(on: boolean, zoomFov?: number) {
    this.adsOn = on;
    if (zoomFov) this.adsFov = zoomFov;
  }
  /** Face the camera along a yaw immediately (spawn, respawn, cutscene exit). */
  snap(yaw: number, pitch = -0.1) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.started = false;
  }

  update(dt: number) {
    const T = CAM_TUNING;
    const cam = this.cam;
    const m = G.motor;
    const input = G.input;
    const aspect = cam.aspect;
    const land = smoothstep(0.8, 1.35, aspect); // 0 portrait .. 1 landscape

    // ---- look ----
    const look = input.consumeLook();
    // Aim assist needs to know what the player themselves asked for this frame.
    (G.combat as any)?.noteLook?.(look.yaw, look.pitch, dt);
    const cine = this.cine;
    if (this.shotT > 0) {
      this.shotT -= dt;
      if (this.shotT <= 0) cine.active = false;
    }
    cine.blend = damp(cine.blend, cine.active ? 1 : 0, 3.5, dt);
    if (!cine.active) {
      this.yaw += look.yaw;
      this.pitch += look.pitch;
    }
    const fp = this.fpBlend;
    const pMin = lerp(T.pitchMin, -1.45, fp), pMax = lerp(T.pitchMax, 1.45, fp);
    this.pitch = clamp(this.pitch, pMin, pMax);
    this.sinceLook = Math.abs(look.yaw) + Math.abs(look.pitch) > 1e-4 ? 0 : this.sinceLook + dt;

    const speed = m.speed;
    const sliding = m.state === 'slide';
    // Long boom (the Singer): with thumbs busy, settle high and look down the length of the thing.
    if (this.follow && this.sinceLook > 0.8) this.pitch = damp(this.pitch, -0.44, 1.4, dt);
    // ...and swing in behind where it is heading, on every device: left alone, the boom ends up
    // across the body and the creature fills the screen.
    const folYaw = this.follow ? this.follow.yaw : undefined;
    if (folYaw !== undefined && this.sinceLook > 0.8) this.yaw += angleDelta(this.yaw, folYaw) * (1 - Math.exp(-1.5 * dt));
    // Lazy follow: with thumbs busy, the camera drifts behind the direction of travel.
    if (folYaw === undefined && this.mode !== 'first' && !m.strafe && !cine.active && speed > 1.2) {
      const device = input.device;
      const want = sliding ? T.followSlide : device === 'kbm' ? 0 : T.followLazy;
      if (want > 0 && this.sinceLook > (sliding ? 0.35 : T.followDelay)) {
        const vy = Math.atan2(-m.vel.x, -m.vel.z);
        const dy = angleDelta(this.yaw, vy);
        if (Math.abs(dy) < 2.5) this.yaw += dy * (1 - Math.exp(-want * dt)) * smoothstep(1.2, 4, speed);
        if (sliding) this.pitch = damp(this.pitch, -0.2, 1.2, dt);
      }
    }

    // ---- blends ----
    const fpStep = dt / T.fpBlendTime;
    this.fpBlend = clamp01(this.fpBlend + Math.sign(this.fpTarget - this.fpBlend) * Math.min(fpStep, Math.abs(this.fpTarget - this.fpBlend)));
    const e = this.fpBlend * this.fpBlend * (3 - 2 * this.fpBlend);
    this.adsT = damp(this.adsT, this.adsOn ? 1 : 0, 16, dt);
    this.speedK = damp(this.speedK, smoothstep(6.5, 26, speed) + (m.sprinting ? 0.18 : 0), 4, dt);

    // ---- recoil spring + shake ----
    this.kickVP += (-170 * this.kickP - 20 * this.kickVP) * dt;
    this.kickVY += (-170 * this.kickY - 20 * this.kickVY) * dt;
    this.kickP += this.kickVP * dt;
    this.kickY += this.kickVY * dt;
    this.punchFov = damp(this.punchFov, 0, 7, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const sh = this.trauma * this.trauma;
    const tn = G.time.real * 27;
    const shP = noise2(tn, 1.3, 91) * sh * 0.045;
    const shY = noise2(tn, 7.7, 92) * sh * 0.045;
    const shR = noise2(tn, 13.1, 93) * sh * 0.07;

    const yaw = this.yaw + this.kickY + shY;
    const pitch = clamp(this.pitch + this.kickP + shP, -1.5, 1.5);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    _f.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp);
    _r.set(Math.cos(yaw), 0, -Math.sin(yaw));

    // ---- pivot: follows the feet, heavily smoothed in y so steps and bumps do not jitter ----
    const fol = this.follow;
    const baseH = fol ? fol.height : T.pivotHeight;
    _piv.set(m.pos.x, m.pos.y + baseH, m.pos.z);
    if (!this.started) {
      this.pivot.copy(_piv);
      this.started = true;
    }
    this.pivot.x = damp(this.pivot.x, _piv.x, 28, dt);
    this.pivot.z = damp(this.pivot.z, _piv.z, 28, dt);
    const dyv = _piv.y - this.pivot.y;
    this.pivot.y = Math.abs(dyv) > 4 ? _piv.y : damp(this.pivot.y, _piv.y, m.grounded ? 11 : 16, dt);

    // ---- third-person boom ----
    const mounted = this.mode === 'mount';
    const want = fol ? fol.dist : (mounted ? T.distMount : lerp(T.distPortrait, T.distLandscape, land)) * (1 + this.speedK * 0.22);
    this.dist = damp(this.dist, want, 4, dt);
    const fovBase = lerp(T.fovPortrait, T.fovLandscape, land);
    const frame = lerp(T.framePortrait, T.frameLandscape, land);
    // Raise the orbit point so the hero sits below centre and the world ahead fills the screen.
    const lift = this.dist * Math.tan((fovBase * Math.PI) / 360) * frame * Math.max(0.25, Math.cos(pitch));
    const shoulder = lerp(T.shoulderPortrait, T.shoulderLandscape, land) * (fol ? 0 : 1);
    const ox = this.pivot.x + _r.x * shoulder, oy = this.pivot.y + lift, oz = this.pivot.z + _r.z * shoulder;
    // Collision: pull in instantly, ease back out.
    let free = this.dist;
    // A long follow boom (the Singer) rides over the dunes instead of being pulled in by them:
    // the ground clamp below lifts the camera where a crest gets in the way.
    const hit = fol ? null : raycastWorld(ox, oy, oz, -_f.x, -_f.y, -_f.z, this.dist + 0.4);
    if (hit && hit.hit) free = Math.max(0.5, hit.t - 0.35);
    this.boom = free < this.boom ? free : Math.min(free, this.boom + T.boomOut * dt);
    _p.set(ox - _f.x * this.boom, oy - _f.y * this.boom, oz - _f.z * this.boom);
    const gy = G.terrain.heightAt(_p.x, _p.z) + (fol ? 2.5 : 0.35);
    if (_p.y < gy && m.pos.y > gy - 6) _p.y = gy; // not when the player is underground (the Undercroft)

    // ---- first person eye ----
    _eye.set(m.pos.x + _f.x * 0.1, this.pivot.y - T.pivotHeight + T.eyeHeight, m.pos.z + _f.z * 0.1);
    _p.lerp(_eye, e);

    // ---- fov ----
    let fov = lerp(fovBase + this.speedK * T.speedFov, lerp(T.fovFpPortrait, T.fovFpLandscape, land), e);
    fov = lerp(fov, this.adsFov, this.adsT * e) + this.punchFov;

    // ---- roll: lean with the carve ----
    this.rollS = damp(this.rollS, (sliding ? clamp(-m.carve * 0.035, -0.09, 0.09) : 0) + this.roll, 5, dt);

    if (cine.blend > 0.001) {
      const c = cine.blend * cine.blend * (3 - 2 * cine.blend);
      _p.lerp(cine.pos, c);
      cam.position.copy(_p);
      // look direction blends toward the shot's look-at
      _eye.copy(cine.look).sub(cam.position).normalize();
      _f.lerp(_eye, c).normalize();
      fov = lerp(fov, cine.fov, c);
    } else {
      cam.position.copy(_p);
    }
    const yawOut = Math.atan2(-_f.x, -_f.z);
    const pitchOut = Math.asin(clamp(_f.y, -1, 1));
    cam.rotation.set(pitchOut, yawOut, this.rollS + shR, 'YXZ');
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // Aim ray: from the lens, along the unshaken view.
    const ay = this.yaw + this.kickY, ap = clamp(this.pitch + this.kickP, -1.5, 1.5);
    this.aimDir.set(-Math.sin(ay) * Math.cos(ap), Math.sin(ap), -Math.cos(ay) * Math.cos(ap));
    this.aimOrigin.copy(cam.position);
  }
}
