// Brutes: Fulgurite Golem (Glass Flats) and Vault Warden (the Undercroft). Slow, heavy, hard to
// stagger. Two big tells: an overhead SLAM (circle decal ahead, long windup, shockwave, then a
// long recovery with the core glowing and exposed) and a wide SWEEP (cone decal). Wardens add a
// short shield RUSH. Stormheart golems call lightning on the slam; Gilded Wardens block anything
// from the front.

import type { Brain, Enemy } from '../enemy';
import { addHazard } from '../hazards';
import { ctx, fx, rnd, rndRange, shake, telegraph } from '../util';
import { angleDelta } from '../../core/math';
import { attack, engage, reachOf } from './common';

const SLAM = attack({
  id: 'slam', windup: 1.0, active: 0.25, recover: 1.5, action: 'slam', range: 0, arc: 0,
  circle: { r: 3.2, off: 1.9 }, tele: { shape: 'circle', r: 3.2, off: 1.9 }, lockAt: 0.3, mult: 1.0,
  kind: 'crush', knockback: 9, pStagger: 1.3, heavy: true, weapon: 'slam',
});
const SWEEP = attack({
  id: 'sweep', windup: 0.7, active: 0.3, recover: 0.95, action: 'attack', range: 2.6, arc: 2.4, mult: 0.75,
  kind: 'blunt', knockback: 6, pStagger: 0.8, tele: { shape: 'cone', r: 3.9, arc: 2.4 }, lockAt: 0.35,
  heavy: true, weapon: 'sweep',
});
const RUSH = attack({
  id: 'rush', windup: 0.75, active: 0.6, recover: 1.1, action: 'charge', range: 1.2, arc: 1.4, mult: 0.9,
  kind: 'blunt', knockback: 8, pStagger: 1.1, lunge: 7, tele: { shape: 'line', r: 8, w: 2.4 }, lockAt: 0.4,
  heavy: true, weapon: 'rush',
});

interface S {
  coreR: number;
  guard: number;
}

const isWarden = (e: Enemy) => e.baseId === 'warden';

export const bruteBrain: Brain = {
  init(e) {
    e.bs = { guard:0, coreR: e.weak ? e.weak.radius : 0.4 } as S;
    e.accel = 8;
    e.turnRate = 2.4;
    e.maxStepUp = 0.6;
    e.power = 0.25;
  },

  idle(e) {
    if (isWarden(e)) {
      // On duty: return to post and stand.
      e.moveTo(e.home.x, e.home.z, e.stats.walk * 0.6, 1);
      return;
    }
    e.wander(6, e.stats.walk * 0.5, 4, 10);
  },

  onAggro(e) {
    e.startBusy('alert', 'taunt', 0.9);
    fx(isWarden(e) ? 'spark' : 'signal', e.pos.x, e.pos.y + e.height * 0.7, e.pos.z, 1);
    return true;
  },

  fight(e, dt) {
    e.glow = 0.3;
    if (isWarden(e) && e.canAttack() && e.tdist > 5 && e.tdist < 9 && rnd() < dt * 0.7) {
      if (e.startAttack(RUSH)) return;
    }
    const r = engage(e, 'melee', reachOf(e, SWEEP) + 0.8, e.stats.run, dt, 5);
    if (r === 'ready') {
      e.startAttack(rnd() < 0.55 ? SLAM : SWEEP);
      return;
    }
    if (r === 'wait') e.ring(6, e.stats.walk, 0.2);
  },

  attackEvent(e, a, ev) {
    const s = e.bs as S;
    if (a === SLAM && ev === 'active') {
      const cx = e.pos.x + e.fwdX * 1.9, cz = e.pos.z + e.fwdZ * 1.9;
      fx('shock', cx, e.groundY, cz, 1.6);
      fx('dust_ring', cx, e.groundY, cz, 1.4);
      shake(0.5, cx, e.groundY, cz, 0.35);
      // Stormheart: lightning answers the slam around the player.
      if (e.rare && e.baseId === 'golem') {
        for (let i = 0; i < 2; i++) {
          const ang = rnd() * Math.PI * 2, d = rndRange(1.5, 4);
          const x = ctx.px + Math.sin(ang) * d, z = ctx.pz + Math.cos(ang) * d;
          telegraph('circle', x, z, 2.0, 0.9);
          addHazard({ shape: 'circle', x, z, r: 2.0, delay: 0.9, life: 0, src: e, mult: 0.7, kind: 'shock', knockback: 3, stagger: 0.6, fxKind: 'shock' });
        }
      }
    }
    if (a === RUSH && ev === 'active') e.ghost = true;
    if (ev === 'recover') {
      e.ghost = false;
      // Recovery after a slam: the core flares and is easier to hit.
      if (a === SLAM && e.weak) e.weak.radius = s.coreR * 1.8;
    }
    if (ev === 'end' || ev === 'interrupt') {
      e.ghost = false;
      if (e.weak) e.weak.radius = s.coreR;
    }
  },

  tick(e,dt) {
    if (isWarden(e) && e.rare) {
      // Turn the articulated shield slower than the body. Hips and shield
      // can point in different directions during an attack commitment.
      const s=e.bs as S;
      const off=Math.max(-0.64,Math.min(0.64,angleDelta(e.yaw,e.tyaw)));
      if (!e.atk || e.atkPh===1) s.guard += (off-s.guard)*Math.min(1,dt*4.8);
      const open=!!e.reactA || (e.atkPh===3 && e.atk!==SWEEP);
      e.pose.beat = open ? 'ward_lower' : 'ward_guard';
      e.pose.side = s.guard;
      e.pose.opening = +open;
      e.weakOpen = open;
    }
    // Core glow: bright while recovering from a slam.
    const rec = e.atk === SLAM && e.atkPh === 3;
    if (e.baseId === 'golem') e.pose.opening = +rec;
    e.glow = rec ? 1 : e.mode === 'combat' ? 0.3 : 0.1;
  },

  modifyHit(e, hit, res) {
    // Gilded Warden: the shield faces you. Hit it from behind (or in the core).
    if (!(isWarden(e) && e.rare) || e.pose.opening) return;
    const a = hit.attacker;
    if (!a) return;
    const from = Math.atan2(-(a.pos.x - e.pos.x), -(a.pos.z - e.pos.z));
    if (Math.abs(angleDelta(e.yaw+(e.bs as S).guard, from)) < 1.2) {
      res.weak = false;
      res.dealt *= 0.15;
      res.blocked = true;
      fx('spark', e.pos.x + e.fwdX, e.pos.y + 1.5, e.pos.z + e.fwdZ, 1);
    }
  },

  onDeath(e) {
    fx(e.baseId === 'golem' ? 'glass_shards' : 'stone_chips', e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, e.isElite ? 2.4 : 1.8);
    if (e.baseId === 'golem') fx('signal', e.pos.x, e.pos.y + e.height * 0.5, e.pos.z, 1.2);
  },
};
