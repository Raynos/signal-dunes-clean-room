// The camera: third-person orbit that becomes first person when a ranged weapon comes up.
// Framing is tuned separately for portrait and landscape; everything eases, nothing cuts.

import * as THREE from 'three';
import { SingerView } from './singerView';
import { CameraArm } from './cameraArm';
import { DuelFrame } from './duelFrame';
import { LowMelee } from './lowMelee';
import { DialogueLens } from '../ui/dialogueLens';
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
  framePortrait: 0.27,
  frameLandscape: 0.16,
  shoulderPortrait: 0.44,
  shoulderLandscape: 0.55,
  pivotHeight: 1.42,
  pitchMin: -1.15,
  pitchMax: 1.38,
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
  distCamel: 6.48,
  distCamelPortrait: 5.68,
  eyeMount: 1.01,
};

/** A sideways stick sets a direction of travel in the view it started in.
 * A blocked forward step can also slide sideways against masonry. */
export function groundTravelFollow(move: { x: number; y: number }, travelAngle: number): number {
  if (move.y < .18) return 0;
  const stickAngle = Math.atan2(Math.abs(move.x), move.y);
  return (1 - smoothstep(.10, .28, stickAngle)) * (1 - smoothstep(.22, .62, Math.abs(travelAngle)));
}

/** Tip only as far as the fall line in the travel direction. A flat
 * traverse across a steep face still needs to see the horizon. */
export function sandRunPitch(pitch:number,velocity:THREE.Vector3,dt:number,reduced:boolean) {
  const speed=Math.hypot(velocity.x,velocity.z);
  const fall=Math.atan2(-velocity.y,Math.max(2,speed));
  const down=smoothstep(.09,.71,fall)*smoothstep(2.4,5.8,speed);
  const aim=-.2-(reduced?.39:.59)*down;
  const rate=aim<pitch ? lerp(1.2,4.6,down) : 1.86;
  const limit=(reduced?.99:1.75)*dt;
  return pitch+clamp(damp(pitch,aim,rate,dt)-pitch,-limit,limit);
}

const _f = new THREE.Vector3();
const _r = new THREE.Vector3();
const _p = new THREE.Vector3();
const _eye = new THREE.Vector3();
const _piv = new THREE.Vector3();
const _anchor = new THREE.Vector3();

export class CameraRig implements CameraRigApi {
  mode: CameraMode = 'third';
  yaw = 0;
  pitch = -0.1;
  fpBlend = 0;
  readonly aimOrigin = new THREE.Vector3();
  readonly aimDir = new THREE.Vector3(0, 0, -1);
  readonly dialogue = new DialogueLens();
  /** Override the follow distance / pivot height (mounts, the Singer, boss framing). null = default. */
  follow: { dist: number; height: number; yaw?: number; tow?: number } | null = null;
  /** Cinematic shot: when `active`, the camera eases to it and ignores input. */
  readonly cine = { active: false, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 50, blend: 0 };
  /** Extra roll (radians) requested by mounts. */
  roll = 0;

  private cam: THREE.PerspectiveCamera;
  private pivot = new THREE.Vector3();
  private dist = 5;
  private shoulderSide = 1;
  private arm = new CameraArm();
  private singerView = new SingerView();
  private duel = new DuelFrame();
  private low = new LowMelee();
  private slideRest?: number;
  get boom() { return this.arm.reach; }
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
  private saddleSettle = 0;
  private speedK = 0;
  private rollS = 0;
  private started = false;
  private fpTarget = 0;
  private landingY = -Infinity;
  private crestSpeed = 0;
  private crestTime = 0;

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
    G.events.on('player:grapple', ({phase,y}) => {
      if (phase === 'pull') {
        this.landingY = this.pitch > .48 && y-G.motor.pos.y > 4 ? y : -Infinity;
        this.crestSpeed = this.crestTime = 0;
      } else if (phase === 'release' && Number.isFinite(this.landingY)) {
        // An early jump or an interrupted pull should preserve the aim.
        this.landingY = Math.abs(G.motor.pos.y-y)<1.8 ? y : -Infinity;
      } else if (phase === 'throw') this.landingY = -Infinity;
    });
  }

  /** Seconds left on a scripted shot (boss:cine). */
  private shotT = 0;

  /**
   * A scripted shot: look from a point at a point for a while, then hand the camera back. The
   * asker picks the spot from a plan view, so lift it clear of any rock it landed in and of
   * anything standing between it and the subject.
   */
  playShot(e: { id?: string; dur: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; fov?: number }) {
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
    if(e.id==='cantor_awakens') {
      // All four hands need to fit during the answer. Back up inside
      // the surveyed gap between the two metronomes. Let the original
      // horizontal framing take over again on a wider canvas.
      const aspect=this.cam.aspect;
      const arm=1+.21*(1-smoothstep(.4,1,aspect));
      c.pos.x=e.tx-dx*arm;
      c.pos.z=e.tz-dz*arm;
      const half=Math.atan2(2.55,Math.max(.1,aspect*(Math.hypot(dx,dz)*arm-.6)));
      c.fov=clamp(half*360/Math.PI,c.fov,89);
    }
    c.active = true;
    this.shotT = Math.max(0.5, e.dur);
  }

  setMode(mode: CameraMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.saddleSettle = 0;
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
    this.landingY = -Infinity;
    this.slideRest = undefined;
    this.arm.reset();
    this.duel.reset();
    this.low.reset();
    this.singerView.reset();
    this.saddleSettle = 0;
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

    const settings = G.ui?.settings;
    const reduced = !!settings?.reduceMotion;
    const followLock = !G.paused && !cine.active && this.mode === 'third' && !this.follow && !this.adsOn;
    // On a short left-handed layout the action arc occupies the usual
    // courier side. Mirror the view through the same swept orbit.
    const mirror = input.device === 'touch' && settings?.lefty && G.ui?.layout === 'landscape' && G.ui.w <= 760 &&
      this.mode === 'third' && !this.follow && !G.camels?.riding && !G.singer?.hasPlayer && !G.uzur?.onBoard;
    const side = mirror ? -.45 : 1;
    this.shoulderSide = this.started ? damp(this.shoulderSide, side, 11, dt) : side;
    this.duel.update(this,dt,followLock,Math.abs(look.yaw)+Math.abs(look.pitch),reduced,this.shoulderSide);
    this.low.update(this,dt,followLock,Math.abs(look.yaw)+Math.abs(look.pitch),reduced);
    if (Number.isFinite(this.landingY)) {
      // Roll over the lip on a high cast. Preserve the heading and yield
      // immediately to a new look, lock, cast or first-person aim.
      const pulling = m.state === 'grapple';
      if (!pulling) this.crestTime += dt;
      const moving=pulling ? G.uzur?.shoulder?.transfer?.landing : undefined;
      // A final adjustment to the throw can arrive on the latch tick.
      // It is still applied above. Cancel on deliberate steering, but
      // don't abandon the landing for a small correction at takeoff.
      const takeoff=moving && m.stateTime<.12 && Math.hypot(look.pitch,look.yaw)<.045;
      if (!followLock || (this.sinceLook === 0 && !takeoff) || this.crestTime > .86 ||
          (G.combat as {aimingLash?:boolean})?.aimingLash || (!pulling && G.combat?.lockTarget)) {
        this.landingY = -Infinity;
      } else {
        // During the roar the arm rises another twenty metres. Turn over
        // its actual moving edge, not a point left behind in mid-air.
        const height = (moving?.y ?? this.landingY)-m.pos.y;
        const approach = 1-smoothstep(0,moving ? 15 : 10,height);
        const rate = Math.min(reduced ? 1.55 : 2.45, (this.pitch+.27)*7);
        this.crestSpeed = damp(this.crestSpeed,rate*approach,16,dt);
        this.pitch = Math.max(-.27,this.pitch-this.crestSpeed*dt);
      }
    }
    const speed = m.speed;
    const sliding = m.state === 'slide';
    const surfView=this.sinceLook>.35 && this.mode==='third' && !cine.active && !m.strafe &&
      !this.follow && !this.adsOn && !G.combat?.lockTarget && !(G.combat as {aimingLash?:boolean})?.aimingLash;
    if (!surfView || m.state==='grapple') this.slideRest=undefined;
    else if (this.slideRest!==undefined && !sliding && m.grounded) {
      // Bring the first choice of view back on flat ground. Hold through a
      // brief hop over the lip. The next thumb or mouse move takes priority.
      this.pitch=damp(this.pitch,this.slideRest,reduced?2.2:3.5,dt);
      if(Math.abs(this.pitch-this.slideRest)<.004)this.slideRest=undefined;
    }
    // Pull around the outside of the animal, then look ahead from
    // the same shoulder. A deliberate look or a raised bow wins.
    const tow=this.follow?.tow??0;
    const settle=this.sinceLook>lerp(.8,.18,tow)&&!cine.active&&!this.adsOn&&this.mode!=='first'&&fp<.04;
    const catchPoint=G.singer?.cradleShoulder;
    if (catchPoint && settle && followLock && surfView && m.grounded && speed<.3 && Math.hypot(input.move.x,input.move.y)<.1) {
      // Show the arriving hook plate as it rounds the trough. A look,
      // a step or a raised bow releases the approach immediately.
      const dx=catchPoint.x-m.pos.x, dz=catchPoint.z-m.pos.z;
      const range=Math.hypot(dx,dz);
      if (range>2 && range<37 && dz<10) {
        const turn=clamp(angleDelta(this.yaw,Math.atan2(-dx,-dz))*2.7,-1.64,1.64);
        this.yaw+=turn*dt*(reduced ? .58 : 1)*smoothstep(37,27,range);
        this.pitch=damp(this.pitch,clamp(Math.atan2(catchPoint.y-m.pos.y-3,range+5),-.29,.06),reduced?1.2:2.5,dt);
      }
    }
    if (this.follow && settle) {
      // Ease into auto-level after a manual look or a new mount. When
      // the nose drops away, follow the slope before the rear scales
      // crest behind us. The collision test still has the final say.
      const riding = G.singer?.riding;
      this.saddleSettle = riding ? Math.min(1,this.saddleSettle+dt) : 0;
      const drop = riding ? smoothstep(3.8,7.6,m.pos.y-G.singer.headPos.y) : 0;
      const approach = riding ? smoothstep(.17,.91,this.saddleSettle) : 1;
      const goal = lerp(-.14-.53*drop,-.255,tow);
      this.pitch=damp(this.pitch,goal,lerp(1.8,5,Math.max(tow,drop))*approach,dt);
    } else this.saddleSettle = 0;
    // ...and swing in behind where it is heading, on every device: left alone, the boom ends up
    // across the body and the creature fills the screen.
    const folYaw = this.follow ? this.follow.yaw : undefined;
    if (folYaw !== undefined && settle) this.yaw+=angleDelta(this.yaw,folYaw)*(1-Math.exp(-lerp(1.85,reduced?3.3:6.1,tow)*dt));
    // Lazy follow: with thumbs busy, the camera drifts behind the direction of travel.
    if (folYaw === undefined && this.mode !== 'first' && !m.strafe && !cine.active && !G.combat?.lockTarget && speed > 1.2) {
      const device = input.device;
      const want = sliding ? T.followSlide : device === 'kbm' ? 0 : T.followLazy;
      if (want > 0 && this.sinceLook > (sliding ? 0.35 : T.followDelay)) {
        const vy = Math.atan2(-m.vel.x, -m.vel.z);
        const dy = angleDelta(this.yaw, vy);
        const weight = sliding || this.mode === 'mount' || G.camels?.riding ? 1 : m.grounded ? groundTravelFollow(input.move, dy) : 0;
        if (Math.abs(dy) < 2.5) this.yaw += dy * (1 - Math.exp(-want * weight * dt)) * smoothstep(1.2, 4, speed);
        if (sliding && surfView) {
          this.slideRest ??= clamp(this.pitch,-.38,-.1);
          this.pitch = sandRunPitch(this.pitch,m.vel,dt,reduced);
        }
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
    const shake = reduced ? 0 : (settings?.shake ?? 1);
    const sh = this.trauma * this.trauma * shake;
    const tn = G.time.real * 27;
    const shP = noise2(tn, 1.3, 91) * sh * 0.045;
    const shY = noise2(tn, 7.7, 92) * sh * 0.045;
    const shR = noise2(tn, 13.1, 93) * sh * 0.07;

    const yaw = this.yaw + this.low.yaw + this.duel.orbit*(1-e) + this.kickY + shY;
    const requested = clamp(this.pitch + this.low.pitch + this.kickP + shP, -1.5, 1.5);
    const crossing = m.state==='grapple' && G.singer?.mode==='boss' ? G.uzur?.shoulder?.transfer?.landing : undefined;
    const pitch = this.singerView.pitch(requested,yaw,m.pos,G.singer,this.dist,dt,crossing);
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    _f.set(-Math.sin(yaw) * cp, sp, -Math.cos(yaw) * cp);
    _r.set(Math.cos(yaw), 0, -Math.sin(yaw));

    // ---- pivot: follows the feet, heavily smoothed in y so steps and bumps do not jitter ----
    const fol = this.follow;
    // The motor climbs to the camel's saddle. Counter only the change
    // in reference level, so feet, the road and a rider all fit the frame.
    const camel=G.camels?.riding&&!fol;
    const seated=camel?smoothstep(.08,.9,G.camels.saddleProgress??1):0;
    const baseH = fol ? fol.height : camel ? lerp(T.pivotHeight,.013,seated) : T.pivotHeight + (this.mode === 'mount' ? .53 : 0);
    const starting = !this.started;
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
    const mounted = camel||this.mode === 'mount';
    const walk=lerp(T.distPortrait,T.distLandscape,land);
    const distance=camel?lerp(T.distCamelPortrait,T.distCamel,land):mounted?T.distMount:walk;
    // In a steep descent, trade some of the view of the tail for
    // a closer read of the rider, the head and the landing ground.
    const crest = G.singer?.riding ? smoothstep(.58,1.05,-pitch) : 0;
    const want = fol ? lerp(fol.dist,Math.min(fol.dist,7.65),crest) : distance * (1 + this.speedK * 0.22);
    this.dist = starting ? want : damp(this.dist, want + this.duel.extra, 6, dt);
    const fovBase = lerp(T.fovPortrait, T.fovLandscape, land);
    const frame = lerp(lerp(T.framePortrait,T.frameLandscape,land),lerp(.178,.116,land),seated) * (1-this.duel.weight*.65);
    // Raise the orbit point so the hero sits below centre and the world ahead fills the screen.
    const lift = this.dist * Math.tan((fovBase * Math.PI) / 360) * frame * Math.max(0.25, Math.cos(pitch));
    const overhead = mounted ? 0 : smoothstep(.32,.78,sp);
    // Leave the centre of the comb open to the horizon. As the view
    // turns steeply downward, come back over the saddle for clearance.
    const saddleSide = (1-tow)*(1-crest)*(1-e)*lerp(.86,1.08,land);
    const shoulder = fol ? saddleSide : (mounted ? 1 : this.shoulderSide) *
      (lerp(T.shoulderPortrait, T.shoulderLandscape, land) + overhead*lerp(.13,.33,land));
    _anchor.copy(this.pivot);
    _anchor.y += lift;
    const room = this.duel.shareTurn(_anchor,_r,shoulder,look.yaw,dt,reduced);
    const rise = this.arm.solve(_piv,_anchor,_f,_r,shoulder,this.dist+room,dt,_p,settle?tow:0,
      !mounted && !fol && !this.adsOn && !(G.combat as {aimingLash?:boolean})?.aimingLash ? this.duel.weight*(1-e) : 0);
    // When the ground forces the orbit shorter, keep looking up at the
    // selected handhold. The sightline, aim ray and pick cone stay together.
    if (rise > .001) _f.applyAxisAngle(_r,-rise*(1-e)*(1-smoothstep(-.13,.07,pitch)));

    // ---- first person eye ----
    _eye.set(m.pos.x + _f.x * 0.1, this.pivot.y - (fol||camel?baseH:T.pivotHeight) + lerp(T.eyeHeight,T.eyeMount,seated), m.pos.z + _f.z * 0.1);
    _p.lerp(_eye, e);
    // Keep the arm over the Singer until it reaches the first-person eye.
    // The aim can rise to meet its target during the handoff.
    if(e>0 && requested>pitch)_f.applyAxisAngle(_r,(requested-pitch)*e);

    // ---- fov ----
    let fov = lerp(fovBase + this.speedK * T.speedFov * (reduced ? .2 : 1) + this.duel.weight*5, lerp(T.fovFpPortrait, T.fovFpLandscape, land), e);
    fov = lerp(fov, this.adsFov, this.adsT * e) + this.punchFov*shake;
    this.duel.compose(_p,_f,fov,dt);

    // ---- roll: lean with the carve ----
    this.rollS = damp(this.rollS, (sliding ? clamp(-m.carve * 0.035, -0.09, 0.09) : 0) + this.roll, 5, dt);

    if (cine.blend > 0.001) {
      const c = cine.blend * cine.blend * (3 - 2 * cine.blend);
      _p.lerp(cine.pos, c);
      this.arm.validate(_p);
      cam.position.copy(_p);
      // look direction blends toward the shot's look-at
      _eye.copy(cine.look).sub(cam.position).normalize();
      _f.lerp(_eye, c).normalize();
      fov = lerp(fov, cine.fov, c);
    } else {
      fov = this.dialogue.apply(dt, _p, _f, fov, Math.abs(look.yaw) + Math.abs(look.pitch) > .004, reduced);
      this.arm.validate(_p);
      cam.position.copy(_p);
    }
    const yawOut = Math.atan2(-_f.x, -_f.z);
    const pitchOut = Math.asin(clamp(_f.y, -1, 1));
    cam.rotation.set(pitchOut, yawOut, (reduced ? 0 : this.rollS) + shR, 'YXZ');
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();

    // Aim ray: from the lens, along the unshaken view.
    const ay = yawOut - shY, ap = clamp(pitchOut - shP, -1.5, 1.5);
    this.aimDir.set(-Math.sin(ay) * Math.cos(ap), Math.sin(ap), -Math.cos(ay) * Math.cos(ap));
    this.aimOrigin.copy(cam.position);
  }
}
