// Charger (Horned Strider): grazes when unaware. Engaged it keeps its distance, paws the sand
// (long windup, line decal through you and well past), then commits to a straight CHARGE that
// overruns. Dodge it and it skids to a stop, blown and exposed (stats.exposed: low poise, extra
// damage taken) - the reward window. Up close it tosses its horns. The Ironhorn wheels round and
// comes again before it tires.

import type { Combat } from '../../combat/combat';
import { MARROW_HOLD } from '../director';
import { G } from '../../core/g';
import { SALT_PILLARS } from '../huntSites';
import type { AttackDef, Brain, Enemy } from '../enemy';
import { ctx, fx, inTownKeepOut, rnd, shake, telegraph, yawTo } from '../util';
import { leadMarrowCircuit, attack, engage, reachOf } from './common';

const CHARGE = attack({
  id: 'charge', windup: 1.0, active: 8, recover: 0.8, windupAction: 'windup', action: 'charge', recoverAction: 'idle',
  range: 0, arc: 0, mult: 1, kind: 'crush', knockback: 12, pStagger: 1.5, hold: true, noHit: true, lockAt: 0.45,
  track: 3, heavy: true, weapon: 'charge', swingAtWindup: true,
});
const RECHARGE: AttackDef = { ...CHARGE, id: 'recharge', windup: 0.6, lockAt: 0.3 };
const TOSS = attack({
  id: 'toss', windup: 0.6, active: 0.22, recover: 0.85, action: 'attack', range: 1.6, arc: 1.6, mult: 1.0,
  kind: 'pierce', knockback: 7, pStagger: 0.8, tele: { shape: 'cone', r: 3.4, arc: 1.6 }, lockAt: 0.35,
  heavy: true, weapon: 'horns',
});

interface S {
  len: number;
  trav: number;
  hitDist: number;
  charges: number;
  dustT: number;
  side: number;
  snapped: boolean;
  struck: boolean;
  braced: boolean;
}

function st(e: Enemy): S {
  return e.bs as S;
}

export const chargerBrain: Brain = {
  blocked(e, x, z) {
    return Math.abs(x-118) < 14 && Math.abs(z-84)<12
      && SALT_PILLARS.some(p => (x-p.x)**2+(z-p.z)**2 < (p.r*0.95 + e.radius*0.7)**2);
  },

  init(e) {
    e.bs = { len: 0, trav: 0, hitDist: 0, charges: 0, dustT: 0, side: 1, snapped:false, struck:false, braced:false } as S;
    e.accel = 10;
    e.turnRate = 3;
    e.maxStepUp = 0.89;
    if (e.isElite) {
      e.aggroR = 14;
      e.atkSpeed = 1;
      e.accel = 18;
      e.weak!.radius = 0.69;
    }
  },

  idle(e) {
    if (e.isElite) {
      e.stop();
      e.act = 'work';
      e.actT = ((G.time?.now ?? 0) / 5) % 1;
      st(e).snapped = st(e).struck = false;
      return;
    }
    // Grazing: slow drifts with long pauses, head down.
    e.wander(10, e.stats.walk * 0.4, 4, 10);
  },

  onAggro(e) {
    e.startBusy('alert', 'taunt', 0.8);
    e.facePlayer(4);
    return true;
  },

  fight(e, dt) {
    const tr = e.stats.charge?.triggerRange ?? 18;
    const d = e.tdist;
    if (d < reachOf(e, TOSS) + 1.2) {
      const r = engage(e, 'melee', reachOf(e, TOSS) + 0.4, e.stats.run, dt, 2);
      if (r === 'ready' && e.startAttack(TOSS)) return;
    } else if (e.canAttack() && d > 6 && d < tr) {
      st(e).charges = 0;
      if (e.startAttack(CHARGE)) return;
    }
    // Keep a charging distance: back off if crowded, close if far.
    if (d < 8) {
      const ax = e.pos.x - ctx.px, az = e.pos.z - ctx.pz;
      const l = Math.hypot(ax, az) || 1;
      e.moveTo(ctx.px + (ax / l) * 12, ctx.pz + (az / l) * 12, e.stats.walk * 1.2, 1);
      e.facePlayer(3);
    } else if (d > tr - 2) {
      // Reach the hold before the next wave arrives. The charge keeps its usual windup and speed.
      e.moveTo(ctx.px, ctx.pz, e.stats.run * (e.tag === MARROW_HOLD ? 1 : .7), 1);
    } else {
      e.ring(12, e.stats.walk, 0.25);
      if (rnd() < dt * 0.15) e.startBusy('taunt', 'taunt', 0.8);
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a === CHARGE || a === RECHARGE) {
      if (ev === 'windup') {
        s.struck = s.braced = false;
        e.vel.multiplyScalar(0.25);
        fx('sand_puff', e.pos.x + e.fwdX, e.groundY, e.pos.z + e.fwdZ, 0.7);
      }
      if (ev === 'commit') {
        leadMarrowCircuit(e, e.windupDur(a) - e.atkT, e.stats.charge?.speed ?? 13);
        const dx = e.atkX - e.pos.x, dz = e.atkZ - e.pos.z;
        s.hitDist = Math.hypot(dx, dz);
        s.len = s.hitDist + (e.isElite ? 6.2 : 10);
        s.trav = 0;
        e.atkYaw = yawTo(dx, dz);
        e.yaw = e.atkYaw;
        telegraph('line', e.pos.x, e.pos.z, s.len, Math.max(0.3, e.windupDur(a) - e.atkT), e.atkYaw, { w: 2.6 });
      }
      if (ev === 'active') {
        e.ghost = true;
        s.charges++;
      }
      if (ev === 'recover') {
        e.ghost = false;
        if (s.struck || s.braced) {
          e.recoverOverride = e.exposedT = s.struck ? 4.2 : 1.95;
          e.poiseMeter = 0;
          return;
        }
        const again = (e.rare || e.isElite) && s.charges < 2 && !e.atkHit;
        if (again) e.recoverOverride = 0.5;
        else if (!e.atkHit && e.stats.exposed) {
          // Overran: blown and exposed.
          e.recoverOverride = e.stats.exposed.seconds;
          e.exposedT = e.stats.exposed.seconds;
          e.poiseMeter = 0;
        }
      }
      if (ev === 'end') {
        if (!s.struck && !s.braced && (e.rare || e.isElite) && s.charges < 2 && e.tdist > 5) {
          // Ironhorn: wheel round and come again.
          e.startAttack(RECHARGE);
        }
      }
      if (ev === 'interrupt') e.ghost = false;
    }
  },

  attackTick(e, a, phase, dt) {
    const s = st(e);
    if (a !== CHARGE && a !== RECHARGE) return;
    if (phase === 2) {
      const spd = e.stats.charge?.speed ?? 13;
      // Ramp to full speed over the first 0.3 s.
      const v = spd * Math.min(1, 0.45 + e.atkT * 2);
      e.moveDir(e.atkYaw, v);
      s.trav += e.speedH * dt;
      s.dustT -= dt;
      if (s.dustT <= 0) {
        s.dustT = 0.15;
        fx('sand_puff', e.pos.x, e.groundY, e.pos.z, 0.8);
      }
      if (e.isElite) for (const p of SALT_PILLARS) {
        const x = p.x - e.pos.x, z = p.z - e.pos.z;
        const along = x*e.fwdX + z*e.fwdZ;
        const across = z*e.fwdX - x*e.fwdZ;
        if (along < 0 || along > e.radius + p.r + 0.82 + dt*v || Math.abs(across) > p.r+e.radius*0.93) continue;
        s.struck = true;
        if (!s.snapped) {
          s.side = across < 0 ? -1 : 1;
          s.snapped = true;
          fx('stone_chips', p.x, e.groundY+2.3, p.z, 1.52);
        }
        fx('glass_shards', p.x, e.groundY+2.1, p.z, 1.14);
        G.audio?.play('glass_tinkle', { x:p.x, y:e.groundY+2.1, z:p.z, pitch:0.59, vol:0.88 });
        shake(0.74,p.x,e.groundY,p.z,0.35);
        e.vel.set(0,0,0);
        e.stop();
        e.kbX = -2.5 * e.fwdX; e.kbZ = -2.5 * e.fwdZ;
        e.endActive();
        return;
      }
      if (!e.atkHit) {
        const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
        const fwd = dx * e.fwdX + dz * e.fwdZ;
        const side = Math.abs(dx * -e.fwdZ + dz * e.fwdX);
        if (fwd>e.radius+.78 && fwd<e.radius+2.64 && side<1.04 && Math.abs(e.tdy)<1.74 &&
            (G.combat as Combat | undefined)?.tryBrace?.(e)) {
          s.braced = true;
          e.stop();
          e.vel.set(0,0,0);
          e.endActive();
          fx('dust_ring',e.pos.x,e.groundY,e.pos.z,1.47);
          return;
        }
        if (fwd > -0.3 && fwd < e.radius + 1.2 && side < e.radius + ctx.pRadius + 0.2 && Math.abs(e.tdy) < 2.2) {
          const m = (e.stats.charge?.damage ?? e.stats.damage * 1.8) / Math.max(1, e.stats.damage);
          // Throw the player off to the side of the horns.
          const sgn = dx * -e.fwdZ + dz * e.fwdX >= 0 ? 1 : -1;
          e.atkHit = true;
          if (e.hitPlayer(m, 'crush', a.knockback, a.pStagger, e.fwdX - e.fwdZ * sgn * 0.6, e.fwdZ + e.fwdX * sgn * 0.6)) {
            shake(0.6, ctx.px, ctx.py, ctx.pz, 0.3);
          }
        }
      }
      const ahead = inTownKeepOut(e.pos.x + e.fwdX * 3, e.pos.z + e.fwdZ * 3, 1);
      if (s.trav >= s.len || e.blockedT > 0 || ahead || e.atkT > 4) {
        if (e.isElite) e.vel.multiplyScalar(0.36);
        if (e.blockedT > 0) fx('dust_ring', e.pos.x, e.groundY, e.pos.z, 1.2);
        e.endActive();
      }
      return;
    }
    if (phase === 3 && e.exposedT > 0) {
      // Skid, then stand blown.
      e.act = 'stagger';
      e.actT = Math.min(1, e.atkT / Math.max(0.1, e.stats.exposed?.seconds ?? 2));
    }
  },

  tick(e) {
    if (!e.isElite) return;
    const s = st(e);
    e.pose.beat = e.atk === CHARGE || e.atk === RECHARGE ? 'horn_charge' : e.atk?.id;
    e.pose.side = s.side;
    e.pose.broken = s.snapped ? (s.side < 0 ? 1 : 2) : 0;
    e.weakOpen = e.exposedT > 0 || (s.snapped && e.atkPh !== 2);
    e.pose.opening = +e.weakOpen;
    if (s.struck && e.atkPh === 3) {
      e.act = 'down';
      e.actT = Math.min(1, e.atkT / 0.74);
    }
  },

  posed(e) {
    if (!e.isElite || !e.weak?.active) return;
    const w = e.weak.center, side = st(e).side;
    if (e.visual?.point(side < 0 ? 'flank_l' : 'flank_r',w)) return;
    w.set(e.pos.x - side*e.fwdZ*e.radius, e.pos.y + e.height*(st(e).struck ? 0.38 : 0.58),
      e.pos.z + side*e.fwdX*e.radius);
  },

  modifyHit(e, hit, res) {
    if (!e.isElite || !hit.attacker) return;
    const x = hit.attacker.pos.x - e.pos.x, z = hit.attacker.pos.z - e.pos.z;
    const side = (z*e.fwdX - x*e.fwdZ) / Math.max(0.01, Math.hypot(x,z));
    if (e.weakOpen && st(e).snapped && (res.weak || side*st(e).side > 0.25)) {
      if (!res.weak) res.dealt *= 1.52;
      res.weak = true;
    } else if (!e.weakOpen && !res.weak) res.dealt *= 0.58;
  },
  onStagger(e) { return e.isElite && !!e.atk; },

  onDeath(e) {
    fx('blood', e.pos.x, e.pos.y + 1.3, e.pos.z, e.isElite ? 2 : 1.4);
    fx('dust_ring', e.pos.x, e.groundY, e.pos.z, 1.2);
  },
};
