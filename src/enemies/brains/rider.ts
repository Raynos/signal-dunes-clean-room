// Rider (Banner Lancer): a raider mounted on a camel. Rides a real G.camels Camel (setRider +
// steer) when the mount system is up, else moves itself. Harasses on the move: circles wide at a
// trot, then lowers the lance (windup + line decal) and gallops a committed pass through you.
// The whip pulls him off (`onWhipPull`): he falls 'down', gets up and fights on foot with the
// humanoid brain; the camel bolts and becomes a neutral stray anyone can take. A poise break
// also unseats a normal lancer ("shot off"); the Gilded Lancer can only be whipped off.

import * as THREE from 'three';
import { G } from '../../core/g';
import type { Actor } from '../../entities/actor';
import type { Brain, Enemy } from '../enemy';
import { tryToken } from '../tokens';
import { ctx, fx, inTownKeepOut, rnd, rndRange, telegraph, yawTo } from '../util';
import { segClosest } from '../../core/math';
import { ROADS } from '../../world/zone';
import { attack } from './common';
import { humanoidBrain } from './humanoid';

const LANCE = attack({
  id: 'lance', windup: 0.75, active: 6, recover: 0.8, windupAction: 'windup', action: 'charge', recoverAction: 'ride',
  range: 0, arc: 0, mult: 1, kind: 'pierce', knockback: 9, pStagger: 1.2, hold: true, noHit: true, lockAt: 0.55,
  track: 3, heavy: true, weapon: 'lance',
});

/** Body while mounted: camel + rider. */
const MOUNTED_R = 1.0, MOUNTED_H = 3.4;

export interface CamelLike extends Actor {
  placeAt?(x: number, z: number, yaw?: number): void;
  playerRiding?: boolean;
  setRider(a: Actor | null): void;
  steer(dirX: number, dirZ: number, gait: number | 'stop' | 'walk' | 'trot' | 'gallop'): void;
  saddlePoint(out: THREE.Vector3): THREE.Vector3;
}

interface S {
  camel: CamelLike | null;
  saddle: THREE.Vector3;
  ang: number;
  dir: number;
  // patrol
  ax: number; az: number; bx: number; bz: number; leg: number; patrol: boolean;
  // charge
  len: number; trav: number; sx: number; sz: number; committed: boolean;
  dispose?: () => void;
}

function st(e: Enemy): S {
  return e.bs as S;
}

function speedOfGait(g: number): number {
  return g >= 3 ? 11.5 : g === 2 ? 5.5 : g === 1 ? 2.4 : 0;
}

/** Translate the brain's desired velocity into camel steering (or our own movement). */
export function drive(e: Enemy, gait: number): void {
  const s = st(e);
  if (!s.camel) {
    // No mount system: move ourselves at the gait speed.
    const l = Math.hypot(e.wantX, e.wantZ);
    if (l > 0.05) {
      const v = Math.min(l, gait >= 3 ? e.stats.charge?.speed ?? 12 : speedOfGait(gait) || l);
      e.wantX = (e.wantX / l) * v;
      e.wantZ = (e.wantZ / l) * v;
    }
    return;
  }
  const l = Math.hypot(e.wantX, e.wantZ);
  if (l < 0.05 || gait === 0) s.camel.steer(0, 0, 'stop');
  else s.camel.steer(e.wantX / l, e.wantZ / l, gait);
}

export function dismount(e: Enemy, dirX: number, dirZ: number, onSand = true): void {
  const s = st(e);
  if (!e.mounted) return;
  e.mounted = false;
  e.externalMove = false;
  e.rootOverride = null;
  if (s.camel) {
    try {
      s.camel.setRider(null);
    } catch { /* ignore */ }
    s.camel = null;
  }
  e.radius = 0.45;
  e.height = 1.85;
  if (e.weak) e.weak.radius = 0.2;
  e.interruptAttack();
  e.kbX += dirX * 4;
  e.kbZ += dirZ * 4;
  if (onSand) fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1.2);
}

function unseat(e: Enemy, dirX: number, dirZ: number) {
  dismount(e, dirX, dirZ);
  // On foot from here on.
  e.brain = humanoidBrain;
  humanoidBrain.init(e);
  e.react('down', e.isElite ? 1.1 : 1.6);
}

function setupPatrol(e: Enemy, s: S): void {
  let best = 1e9, bx = 0, bz = 0, ex = 0, ez = 0;
  for (const r of ROADS) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i], [cx, cz] = r.pts[i + 1];
      const c = segClosest(e.home.x, e.home.z, ax, az, cx, cz);
      if (c.d < best) {
        best = c.d;
        const l = Math.hypot(cx - ax, cz - az) || 1;
        bx = c.x; bz = c.z; ex = (cx - ax) / l; ez = (cz - az) / l;
      }
    }
  }
  const L = 28;
  if (best < 40) {
    s.ax = bx + ex * L; s.az = bz + ez * L; s.bx = bx - ex * L; s.bz = bz - ez * L;
  } else {
    const a = rnd() * Math.PI;
    s.ax = e.home.x + Math.sin(a) * 20; s.az = e.home.z + Math.cos(a) * 20;
    s.bx = e.home.x - Math.sin(a) * 20; s.bz = e.home.z - Math.cos(a) * 20;
  }
  // The two western lances patrol adjacent bends with their turn on
  // paved ground. Extending a 28 m tangent toward the windlass put both
  // within a charge of someone arriving from the mountain. Keep the
  // eastern riders beyond the captain's turning circle as well.
  if(e.pointId==='rdr_rw_3'){
    s.ax=108;s.az=13.64;
    s.bx=78;s.bz=14.76;
  } else if(e.pointId==='rdr_rd_1'){
    s.ax=125;s.az=3.59;
    s.bx=103;s.bz=15.95;
  } else if(e.pointId==='rdr_rw_2'){
    s.ax=244;s.az=-.64;
    s.bx=222;s.bz=-3;
  }
  s.patrol = true;
}

export const riderBrain: Brain = {
  init(e) {
    const s: S = {
      camel: null, saddle: new THREE.Vector3(), ang: 0, dir: rnd() < 0.5 ? 1 : -1,
      ax: 0, az: 0, bx: 0, bz: 0, leg: 0, patrol: false, len: 0, trav: 0, sx: 0, sz: 0, committed: false,
    };
    e.bs = s;
    e.mounted = true;
    e.radius = MOUNTED_R;
    e.height = MOUNTED_H;
    e.accel = 7;
    e.turnRate = 2.2;
    const cams = G.camels;
    if (cams && typeof cams.spawn === 'function') {
      try {
        const c = cams.spawn({ x: e.pos.x, z: e.pos.z, yaw: e.yaw, seed: e.id * 7919,
          saddled: true, armoured: e.rare || e.isElite, captain:e.eliteId==='captain_rusk', role: 'enemy' }) as CamelLike;
        c.setRider(e);
        s.camel = c;
        e.externalMove = true;
        e.rootOverride = s.saddle;
        s.dispose = () => {
          // Streamed out / despawned while mounted: the camel goes with him.
          if (s.camel) {
            s.camel.setRider(null);
            s.camel.remove = true;
            s.camel = null;
          }
        };
      } catch (err) {
        console.warn('[enemies] rider camel failed', err);
      }
    }
    setupPatrol(e, s);
  },

  idle(e) {
    const s = st(e);
    const tx = s.leg ? s.bx : s.ax, tz = s.leg ? s.bz : s.az;
    const d = e.moveTo(tx, tz, 2.4, 3);
    if (d < 3.5 || e.blockedT > 0 || inTownKeepOut(tx, tz, 4)) s.leg ^= 1;
    e.act = 'ride';
    drive(e, 1);
  },

  fight(e, dt) {
    const s = st(e);
    const tr = e.stats.charge?.triggerRange ?? 25;
    if (e.canAttack() && e.tdist > 7 && e.tdist < tr && tryToken(e, 'melee')) {
      e.startAttack(LANCE);
      return;
    }
    // Harass: wide circles at a trot.
    const r = 13;
    s.ang = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + s.dir * 0.45;
    let tx = ctx.px + Math.sin(s.ang) * r, tz = ctx.pz + Math.cos(s.ang) * r;
    if (inTownKeepOut(tx, tz, 3)) {
      s.dir = -s.dir;
      tx = e.home.x; tz = e.home.z;
    }
    e.moveTo(tx, tz, 5.5, 2);
    e.act = 'ride';
    drive(e, e.tdist > 22 ? 3 : 2);
    if (e.blockedT > 0 && rnd() < dt * 2) s.dir = -s.dir;
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a !== LANCE) return;
    if (ev === 'windup') s.committed = false;
    if (ev === 'commit') {
      s.committed = true;
      const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
      const d = Math.hypot(dx, dz);
      e.atkYaw = yawTo(dx, dz);
      s.len = Math.min(34, d + 9);
      s.trav = 0;
      s.sx = e.pos.x;
      s.sz = e.pos.z;
      telegraph('line', e.pos.x, e.pos.z, s.len, Math.max(0.3, e.windupDur(a) - e.atkT), e.atkYaw, { w: 2.4 });
    }
    if (ev === 'active') e.ghost = true;
    if (ev === 'recover' || ev === 'interrupt') e.ghost = false;
  },

  attackTick(e, a, phase, dt) {
    const s = st(e);
    if (phase === 1) {
      // Turn the camel to face down the line while the lance comes down.
      const yaw = s.committed ? e.atkYaw : e.tyaw;
      e.wantX = -Math.sin(yaw) * 1.5;
      e.wantZ = -Math.cos(yaw) * 1.5;
      if (!s.camel) e.face(yaw, 4);
      drive(e, 1);
      if (!s.camel) e.stop();
      return;
    }
    if (phase === 2) {
      const spd = e.stats.charge?.speed ?? 12;
      e.moveDir(e.atkYaw, spd);
      drive(e, 3);
      const moved = s.camel ? Math.hypot(e.pos.x - s.sx, e.pos.z - s.sz) : (s.trav += spd * dt);
      // Lance contact: anything just ahead of the camel's chest.
      if (!e.atkHit) {
        const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
        const fwd = dx * e.fwdX + dz * e.fwdZ;
        const side = Math.abs(dx * -e.fwdZ + dz * e.fwdX);
        if (fwd > -0.5 && fwd < 3.0 && side < 1.3 + ctx.pRadius && Math.abs(e.tdy) < 2.5) {
          const m = (e.stats.charge?.damage ?? e.stats.damage * 1.5) / Math.max(1, e.stats.damage);
          e.atkHit = true;
          e.hitPlayer(m, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ);
        }
      }
      const ahead = inTownKeepOut(e.pos.x + e.fwdX * 4, e.pos.z + e.fwdZ * 4, 2);
      if (moved >= s.len || ahead || (e.blockedT > 0 && !s.camel) || e.atkT > 5) e.endActive();
      return;
    }
    // Recovery: ride on through, slowing to a trot.
    e.moveDir(e.yaw, 5.5);
    drive(e, 2);
    e.act = 'ride';
  },

  tick(e) {
    const s = st(e);
    const c = s.camel;
    if (!c) return;
    if (!c.alive || c.remove) {
      e.brain.onMountLost?.(e);
      return;
    }
    if (e.reactA || e.busy) c.steer(0, 0, 'stop');
    // The shared retreat sets wantX/Z. A mounted enemy needs to give
    // that direction to its camel or it keeps its last combat gait.
    else if (e.mode === 'return' && e.brain === riderBrain) drive(e, 2);
    e.pos.copy(c.pos);
    e.groundY = c.pos.y;
    e.yaw = c.yaw;
    e.vel.copy(c.vel);
    c.saddlePoint(s.saddle);
    if (e.act === 'idle') e.act = 'ride';
  },

  onWhip(e, puller) {
    if (!e.mounted) return false;
    const dx = puller.pos.x - e.pos.x, dz = puller.pos.z - e.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    unseat(e, dx / l, dz / l);
    return true;
  },

  onStagger(e) {
    if (!e.mounted) return false;
    if (e.rare || e.isElite) return false; // armoured camel: whip only
    const l = Math.hypot(e.tdx, e.tdz) || 1;
    unseat(e, -e.tdx / l, -e.tdz / l);
    return true;
  },

  onMountLost(e) {
    // The camel died (or vanished) under him.
    const s = st(e);
    if (!e.mounted) return;
    s.camel = null;
    unseat(e, rndRange(-1, 1), rndRange(-1, 1));
  },

  onDeath(e) {
    const s = st(e);
    if (s.camel) {
      try {
        s.camel.setRider(null);
      } catch { /* ignore */ }
      s.camel = null;
    }
    e.externalMove = false;
    e.rootOverride = null;
    e.mounted = false;
    fx('blood', e.pos.x, e.pos.y + 2, e.pos.z, 1);
  },
};
