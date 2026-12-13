// Hounds (Dust Jackal): a pack that circles the player, spreads round to the flanks and the back,
// and sends one or two in at a time with a committed leaping bite. The Pale Howler (and
// Marrowjaw) howls on aggro: the pack speeds up and two more answer.

import type { Brain, Enemy } from '../enemy';
import { ctx, enemies, fx, rnd } from '../util';
import { attack, engage, reachOf, spawnNear } from './common';

const LEAP = attack({
  id: 'leap', windup: 0.45, active: 0.38, recover: 0.5, windupAction: 'windup', action: 'leap', range: 0.8,
  arc: 1.8, mult: 1, kind: 'slash', knockback: 3, pStagger: 0.45, lunge: 4.6, hitDelay: 0.1, lockAt: 0.7,
  weapon: 'leap',
});
const SNAP = attack({
  id: 'snap', windup: 0.4, active: 0.16, recover: 0.45, range: 0.9, arc: 1.6, mult: 0.8, kind: 'slash',
  knockback: 1.5, pStagger: 0.25, lunge: 0.8, weapon: 'snap',
});

interface S {
  leader: Enemy | null;
  leaderT: number;
  index: number;
  size: number;
  howled: boolean;
  backoff: number;
}

function st(e: Enemy): S {
  return e.bs as S;
}

function refreshPack(e: Enemy): void {
  const s = st(e);
  let lead: Enemy | null = null;
  let idx = 0, n = 0;
  for (const o of enemies) {
    if (!o.alive || o.packId !== e.packId || o.archetype !== 'hound') continue;
    if (!lead || o.id < lead.id) lead = o;
    if (o.id < e.id) idx++;
    n++;
  }
  s.leader = lead;
  s.index = idx;
  s.size = Math.max(1, n);
  s.leaderT = 2;
}

export const houndBrain: Brain = {
  init(e) {
    const s: S = { leader: null, leaderT: 0, index: 0, size: 1, howled: false, backoff: 0 };
    e.bs = s;
    e.accel = 26;
    e.turnRate = 9;
    e.maxStepUp = 1.0;
  },

  idle(e, dt) {
    if (e.pointId === 'jk_road_1') {
      e.stop();
      e.act = 'work';
      e.actT = e.sinceAggro % 1;
      return;
    }
    const s = st(e);
    if ((s.leaderT -= dt) <= 0) refreshPack(e);
    const lead = s.leader;
    if (!lead || lead === e) {
      e.wander(14, e.stats.walk * 0.55, 3, 8);
      return;
    }
    // Followers trot after the leader in a loose fan.
    const a = lead.yaw + Math.PI + (s.index - (s.size - 1) / 2) * 0.7;
    const tx = lead.pos.x + Math.sin(a) * 2.6, tz = lead.pos.z + Math.cos(a) * 2.6;
    const dx = tx - e.pos.x, dz = tz - e.pos.z;
    if (dx * dx + dz * dz > 2.5) e.moveTo(tx, tz, Math.min(e.stats.run * 0.6, lead.speedH + 1.5), 1.5);
    else e.stop();
  },

  onAggro(e) {
    const s = st(e);
    if ((e.rare || e.isElite) && !s.howled) {
      s.howled = true;
      e.startBusy('howl', 'taunt', 1.2);
      return true;
    }
    return false;
  },

  busyDone(e, id) {
    if (id !== 'howl') return;
    // The pack is roused: faster turns, harder bites. Two more answer the call.
    for (const o of enemies) {
      if (!o.alive || o.packId !== e.packId) continue;
      const dx = o.pos.x - e.pos.x, dz = o.pos.z - e.pos.z;
      if (dx * dx + dz * dz > 30 * 30) continue;
      o.atkSpeed = Math.max(o.atkSpeed, 1.25);
      o.dmgMult = 1.15;
      o.buffT = 12;
      if (o.mode === 'idle') o.aggro(false);
    }
    if (!e.summoned) spawnNear('jackal', 2, e.pos.x - e.fwdX * 10, e.pos.z - e.fwdZ * 10, 4, e);
    fx('dust_ring', e.pos.x, e.groundY, e.pos.z, 1);
  },

  fight(e, dt) {
    const s = st(e);
    if ((s.leaderT -= dt) <= 0) refreshPack(e);
    if (s.backoff > 0) {
      s.backoff -= dt;
      // Peel away after a bite before circling back in.
      const ax = e.pos.x - ctx.px, az = e.pos.z - ctx.pz;
      const d = Math.hypot(ax, az) || 1;
      e.moveTo(ctx.px + (ax / d) * 7, ctx.pz + (az / d) * 7, e.stats.run * 0.8, 1);
      return;
    }
    const close = e.tdist < reachOf(e, SNAP) + 0.2;
    const r = engage(e, 'melee', close ? reachOf(e, SNAP) + 0.3 : 5.2, e.stats.run, dt, 3);
    if (r === 'ready') {
      e.startAttack(e.tdist < 2.6 ? SNAP : LEAP);
      return;
    }
    if (r === 'wait') {
      // Slots spread from the player's back round both flanks.
      const spread = (s.index - (s.size - 1) / 2) * 0.95;
      const slot = ctx.yaw + spread + Math.sin((e.sinceAggro + e.id) * 0.4) * 0.35;
      e.ring(6.5 + (s.index % 2) * 1.2, e.stats.run * 0.75, 0, slot);
    }
  },

  attackEvent(e, a, ev) {
    if (ev === 'end' || ev === 'interrupt') st(e).backoff = rnd() < 0.7 ? 0.9 : 0;
    if (a === LEAP && ev === 'active') fx('sand_puff', e.pos.x, e.groundY, e.pos.z, 0.5);
  },

  onDeath(e) {
    fx('blood', e.pos.x, e.groundY + 0.5, e.pos.z, e.isElite ? 1.6 : 0.8);
  },
};
