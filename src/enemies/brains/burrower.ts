// Burrower (Finback): lives under loose sand. Its fin cuts a moving ridge as it circles; it closes
// on anyone standing on sand, stops (the sand bulges: ground decal), breaches with a bite, and
// lies exposed on the surface for a long beat before diving again. Stand on rock and it can only
// circle. The Gilt Finback lunges a second time.

import type { Brain, Enemy } from '../enemy';
import { ctx, fx, rnd } from '../util';
import { attack, disengage, engage, looseSand } from './common';

const BREACH = attack({
  id: 'breach', windup: 0.65, active: 0.35, recover: 1.5, windupAction: 'burrow', action: 'emerge',
  recoverAction: 'idle', range: 0, arc: 0, circle: { r: 2.4, off: 1.2 }, tele: { shape: 'circle', r: 2.4, off: 1.2 },
  lockAt: 0.08, mult: 1, kind: 'slash', knockback: 7, pStagger: 1.0, heavy: true, weapon: 'breach',
});
const LUNGE2 = attack({
  id: 'lunge2', windup: 0.5, active: 0.3, recover: 1.4, action: 'attack2', recoverAction: 'idle', range: 1.6,
  arc: 1.4, mult: 0.9, kind: 'slash', knockback: 5, pStagger: 0.7, lunge: 3.5, tele: { shape: 'line', r: 5, w: 2.4 },
  lockAt: 0.3, heavy: true, weapon: 'lunge',
});

/** Fin depth while cruising: the ridge shows, the body does not. */
const CRUISE = 0.82;

interface S {
  under: boolean;
  ang: number;
  dir: number;
  secondDone: boolean;
}

function st(e: Enemy): S {
  return e.bs as S;
}

function dive(e: Enemy): void {
  const s = st(e);
  if (s.under) return;
  if (!looseSand(e.pos.x, e.pos.z)) return;
  s.under = true;
  e.startBusy('burrow', 'burrow', 0.7);
  fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 0.9);
}

export const burrowerBrain: Brain = {
  init(e) {
    const s: S = { under: true, ang: rnd() * Math.PI * 2, dir: rnd() < 0.5 ? 1 : -1, secondDone: false };
    e.bs = s;
    e.buried = CRUISE;
    e.targetable = false;
    e.accel = 14;
    e.turnRate = 3.5;
    e.maxStepUp = 1.2;
    e.ambushMul = 1;
  },

  idle(e, dt) {
    const s = st(e);
    if (!s.under) {
      dive(e);
      return;
    }
    // Lazy circles round home.
    const r = 7 + (e.id % 4);
    s.ang += (s.dir * e.stats.walk * dt) / r;
    const tx = e.home.x + Math.sin(s.ang) * r, tz = e.home.z + Math.cos(s.ang) * r;
    e.moveTo(tx, tz, e.stats.walk, 0.5);
    if (e.blockedT > 0) s.dir = -s.dir;
  },

  onAggro() {
    return true; // no alert beat: the fin just turns toward you
  },

  fight(e, dt) {
    const s = st(e);
    if (!s.under) {
      dive(e);
      return;
    }
    const onSand = looseSand(ctx.px, ctx.pz) && ctx.pAir < 1.5;
    if (!onSand) {
      // You are on rock / road / salt: circle and wait, menacingly.
      disengage(e);
      const r = 8;
      s.ang = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + s.dir * 0.35;
      e.moveTo(ctx.px + Math.sin(s.ang) * r, ctx.pz + Math.cos(s.ang) * r, e.stats.walk * 1.4, 1);
      if (e.blockedT > 0) s.dir = -s.dir;
      return;
    }
    const res = engage(e, 'melee', 3.0, e.stats.run, dt, 5);
    if (res === 'ready') {
      e.startAttack(BREACH);
      return;
    }
    if (res === 'wait') {
      const r = 9;
      s.ang = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + s.dir * 0.3;
      e.moveTo(ctx.px + Math.sin(s.ang) * r, ctx.pz + Math.cos(s.ang) * r, e.stats.walk * 1.6, 1);
      if (e.blockedT > 0) s.dir = -s.dir;
    } else if (e.blockedT > 0) {
      s.dir = -s.dir;
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a === BREACH) {
      if (ev === 'windup') s.secondDone = false;
      if (ev === 'active') {
        s.under = false;
        fx('sand_burst', e.pos.x + e.fwdX * 1.2, e.groundY, e.pos.z + e.fwdZ * 1.2, 1.6);
      }
      if (ev === 'recover' && (e.rare || e.isElite) && !s.secondDone) e.recoverOverride = 0.15;
      if (ev === 'end' && (e.rare || e.isElite) && !s.secondDone) {
        s.secondDone = true;
        e.startAttack(LUNGE2);
        return;
      }
    }
    if (a === LUNGE2 && ev === 'active') fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1);
    if ((ev === 'end' && !e.atk) || ev === 'interrupt') {
      // Dive straight back under after the punish window.
      if (!s.under && e.alive && ev === 'end') dive(e);
    }
  },

  tick(e, dt) {
    const s = st(e);
    const inBreach = e.atk === BREACH && e.atkPh >= 2;
    const target = s.under && !inBreach ? (e.busy === 'burrow' ? 1 : CRUISE) : 0;
    const rate = (target < e.buried ? 4 : 1.6) * dt;
    e.buried = e.buried < target ? Math.min(target, e.buried + rate) : Math.max(target, e.buried - rate);
    e.targetable = e.buried < 0.5;
    e.weakOpen = !s.under || inBreach;
    // The fin can only travel through loose sand; surfaced it crawls slowly.
    e.maxStepUp = s.under ? 1.2 : 0.6;
  },

  onWhip(e) {
    // Too heavy to yank: the whip just stings it while it is surfaced.
    if (st(e).under) return true;
    return false;
  },

  onDeath(e) {
    fx('chitin', e.pos.x, e.groundY + 0.6, e.pos.z, e.isElite ? 2 : 1.3);
    fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1.2);
  },
};
