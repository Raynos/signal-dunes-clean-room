// Humanoid melee (Hollow Banner Raider, Bonepicker, and a Banner Lancer pulled off his camel).
// Patrols roads / scavenges when unaware. Engaged: strafes at the edge of reach, blocks your
// swings (heavy hits break the guard), and attacks in short combos that end in a telegraphed
// heavy. The Banner Duelist parries and ripostes; the Bonepicker Elder throws bone javelins and
// rallies the others.

import { G } from '../../core/g';
import { ROADS } from '../../world/zone';
import type { AttackDef, Brain, Enemy } from '../enemy';
import { fireAt } from '../shots';
import { tryToken } from '../tokens';
import { ctx, enemies, fx, rnd, rndRange, telegraph, yawTo } from '../util';
import { angleDelta, segClosest } from '../../core/math';
import { leadMarrowCircuit, attack, engage, reachOf } from './common';

const CUT1 = attack({
  id: 'cut1', windup: 0.45, active: 0.18, recover: 0.3, range: 1.4, arc: 1.7, mult: 0.9, kind: 'slash',
  knockback: 2, pStagger: 0.35, lunge: 0.9, combo: 0, weapon: 'blade',
});
const CUT2 = attack({
  id: 'cut2', windup: 0.35, active: 0.18, recover: 0.35, action: 'attack2', range: 1.4, arc: 1.9, mult: 0.9,
  kind: 'slash', knockback: 2, pStagger: 0.35, lunge: 0.7, combo: 1, weapon: 'blade',
});
const HEAVY = attack({
  id: 'heavy', windup: 0.65, active: 0.24, recover: 0.95, action: 'attack3', range: 1.8, arc: 1.4, mult: 1.45,
  kind: 'slash', knockback: 6, pStagger: 1.0, lunge: 1.2, tele: { shape: 'cone', r: 3.4, arc: 1.4 }, lockAt: 0.4,
  heavy: true, combo: 2, weapon: 'blade',
});
const RIPOSTE = attack({
  id: 'riposte', windup: 0.3, active: 0.16, recover: 0.5, action: 'attack2', range: 1.5, arc: 1.6, mult: 1.2,
  kind: 'pierce', knockback: 3, pStagger: 0.6, lunge: 0.8, weapon: 'blade',
});
const JAVELIN = attack({
  id: 'javelin', windup: 0.7, active: 0.15, recover: 0.6, windupAction: 'aim', action: 'shoot', token: 'ranged',
  range: 0, arc: 0, mult: 1.1, kind: 'pierce', knockback: 3, pStagger: 0.5, noHit: true, lockAt: 0.8, track: 4,
  heavy: true, weapon: 'bone_javelin',
});

interface S {
  ax: number; az: number; bx: number; bz: number;
  patrol: boolean;
  leg: number;
  blockT: number;
  blockCd: number;
  combo: number;
  comboLen: number;
  rallied: boolean;
  workT: number;
}

function st(e: Enemy): S {
  return e.bs as S;
}

const isRaiderLike = (e: Enemy) => e.baseId === 'raider' || e.baseId === 'rider' || e.baseId === 'marksman';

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
  if (best > 30) return;
  const L = rndRange(14, 22);
  s.ax = bx + ex * L; s.az = bz + ez * L;
  s.bx = bx - ex * L; s.bz = bz - ez * L;
  // Stay on the marked bends. Extending the general road tangent put
  // these foot patrols directly under the Pulpit windlass or inside
  // Rusk's turn. Keep them independent of the quest and event groups.
  if(e.pointId==='rai_rw_1') {
    s.ax=144-L*.18;s.az=-10+L*.13;
    s.bx=126-L*.22;s.bz=3+L*.13;
  } else if(e.pointId==='rai_narrows') {
    s.ax=119;s.az=7.14;
    s.bx=104;s.bz=16;
  } else if(e.pointId==='rai_gate') {
    s.ax=212;s.az=-2.69;
    s.bx=222+L*.47;s.bz=-3+L*.05;
  }
  s.patrol = true;
}

export const humanoidBrain: Brain = {
  init(e) {
    const s: S = {
      ax: 0, az: 0, bx: 0, bz: 0, patrol: false, leg: 0, blockT: 0, blockCd: 0, combo: 0, comboLen: 2,
      rallied: false, workT: rndRange(3, 9),
    };
    e.bs = s;
    e.accel = 16;
    e.turnRate = 7;
    if (isRaiderLike(e)) setupPatrol(e, s);
  },

  idle(e, dt) {
    const s = st(e);
    if (s.patrol) {
      const tx = s.leg ? s.bx : s.ax, tz = s.leg ? s.bz : s.az;
      const d = e.moveTo(tx, tz, e.stats.walk * 0.5, 1.5);
      if (d < 1.6 || e.blockedT > 0) s.leg ^= 1;
      return;
    }
    // Scavenging: crouch and dig for a while, then wander a little.
    s.workT -= dt;
    if (s.workT > 0) {
      e.stop();
      e.act = 'work';
      e.actT = (s.workT * 0.5) % 1;
      return;
    }
    e.wander(8, e.stats.walk * 0.5, 1, 2);
    if (e.speedH < 0.05 && rnd() < dt * 0.5) s.workT = rndRange(4, 9);
  },

  onAggro(e) {
    const s = st(e);
    if (e.baseId === 'bonepicker' && (e.rare || e.isElite) && !s.rallied) {
      s.rallied = true;
      e.startBusy('rally', 'taunt', 1.0);
      return true;
    }
    return false;
  },

  busyDone(e, id) {
    if (id !== 'rally') return;
    for (const o of enemies) {
      if (!o.alive || o === e) continue;
      const dx = o.pos.x - e.pos.x, dz = o.pos.z - e.pos.z;
      if (dx * dx + dz * dz > 18 * 18) continue;
      o.atkSpeed = Math.max(o.atkSpeed, 1.2);
      o.buffT = 10;
      if (o.mode === 'idle') o.aggro(false);
    }
  },

  fight(e, dt) {
    const s = st(e);
    s.blockCd -= dt;
    // Guard up against your swing.
    if (s.blockT > 0) {
      s.blockT -= dt;
      e.act = 'block';
      e.actT = 0.5;
      e.facePlayer(10);
      e.stop();
      return;
    }
    if (ctx.attacking && e.tdist < 3.6 && s.blockCd <= 0 && !e.token && facingUs(e)) {
      const chance = e.baseId === 'raider' ? (e.rare ? 0.75 : 0.45) : 0.25;
      s.blockCd = 1.2;
      if (rnd() < chance) {
        s.blockT = rndRange(0.7, 1.1);
        return;
      }
    }
    // Elder: javelins from range.
    const elder = e.baseId === 'bonepicker' && (e.rare || e.isElite);
    if (elder && e.canAttack() && e.tdist > 7 && e.tdist < 22 && tryToken(e, 'ranged')) {
      e.startAttack(JAVELIN);
      return;
    }
    const r = engage(e, 'melee', reachOf(e, CUT1) + 0.3, e.stats.run, dt);
    if (r === 'ready') {
      s.combo = 0;
      s.comboLen = e.rare && e.baseId === 'raider' ? 3 : e.baseId === 'bonepicker' ? 2 : rnd() < 0.5 ? 2 : 3;
      e.startAttack(CUT1);
      return;
    }
    if (r === 'wait') {
      e.ring(4.2 + (e.id % 3) * 0.5, e.stats.walk * 0.8, 0.3);
      if (rnd() < dt * 0.08 && e.tdist < 8) e.startBusy('taunt', 'taunt', 1.1);
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a === JAVELIN && ev === 'commit' && leadMarrowCircuit(e, e.windupDur(a) - e.atkT, 26)) {
      const dx = e.atkX - e.pos.x, dz = e.atkZ - e.pos.z;
      e.atkYaw = yawTo(dx, dz);
      const d = Math.hypot(dx, dz);
      telegraph('line', e.pos.x, e.pos.z, d, e.windupDur(a) - e.atkT + d / 26, e.atkYaw, { w: 1.2 });
    }
    if (a === JAVELIN && ev === 'active') {
      fireAt(e, e.pos.x + e.fwdX * 0.4, e.pos.y + e.height * 0.85, e.pos.z + e.fwdZ * 0.4,
        e.atkX, ctx.py + ctx.pHeight * 0.6, e.atkZ, { kind: 'javelin', speed: 26, gravity: 9.8, mult: a.mult, dmgKind: 'pierce', knockback: 3, stagger: 0.5 });
      G_shoot(e, 'bone_javelin');
      return;
    }
    if (ev !== 'end') return;
    // Combo chain while you are still in reach.
    if (a === CUT1 || a === CUT2) {
      s.combo++;
      if (s.combo < s.comboLen && e.tdist < reachOf(e, CUT1) + 1.6) {
        e.startAttack(s.combo >= 2 || (s.combo === 1 && s.comboLen === 2 && rnd() < 0.5) ? HEAVY : CUT2);
      }
    }
  },

  modifyHit(e, hit, res) {
    const s = st(e);
    if (s.blockT <= 0) return;
    const a = hit.attacker;
    if (!a) return;
    const from = Math.atan2(-(a.pos.x - e.pos.x), -(a.pos.z - e.pos.z));
    if (Math.abs(angleDelta(e.yaw, from)) > 1.2) return; // hit from the side / behind
    if ((hit.stagger ?? 0.3) >= 1.0) {
      // Guard broken by a heavy.
      s.blockT = 0;
      e.poiseMeter = e.stats.poise;
      return;
    }
    res.dealt *= 0.2;
    res.blocked = true;
    fx('spark', e.pos.x + e.fwdX * 0.5, e.pos.y + 1.3, e.pos.z + e.fwdZ * 0.5, 0.8);
    // Duelist: parry and riposte.
    if (e.rare && e.baseId === 'raider') {
      s.blockT = 0;
      if (tryToken(e, 'melee')) {
        e.tokenCool = 0;
        e.startAttack(RIPOSTE);
      }
    }
  },

  onDeath(e) {
    fx('blood', e.pos.x, e.pos.y + 1.1, e.pos.z, 1);
  },
};

function facingUs(e: Enemy): boolean {
  // Player yaw vs direction from player to us.
  const toUs = Math.atan2(-(e.pos.x - ctx.px), -(e.pos.z - ctx.pz));
  return Math.abs(angleDelta(ctx.yaw, toUs)) < 0.9;
}

function G_shoot(e: Enemy, weapon: string): void {
  G.events?.emit('combat:shoot', { attacker: e, weapon });
}

export const HUMANOID_ATTACKS: Record<string, AttackDef> = { CUT1, CUT2, HEAVY, RIPOSTE, JAVELIN };
