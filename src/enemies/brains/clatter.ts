// Old Clatter. The claw that stays buried at the end of the rake is a grip.
// The bank it ploughs on the next pass leads to the same shoulder.
import { Vector3 } from 'three';
import { G } from '../../core/g';
import { smoothstep } from '../../core/math';
import type { Combat } from '../../combat/combat';
import type { Wake } from '../../combat/wakes';
import type { HitZone } from '../../entities/actor';
import type { AttackDef, Brain, Enemy } from '../enemy';
import { ctx, fx, fxDir, warnCut } from '../util';
import { attack } from './common';

const RAKE = attack({
  id: 'shell_rake', windup: 1.22, lockAt: 0.53, active: 0.37, recover: 1.92, action: 'attack2', recoverAction: 'block',
  tele: { shape: 'cone', r: 4.2, arc: 2.78 }, arc: 2.78, range: 2.4, noHit: true,
  knockback: 5.2, mult: 0.94, pStagger: 0.7, weapon: 'claw',
});
const LENGTH = 13, WIDTH = 3.15;
const CUT = attack({
  id: 'shell_cut', windup: 1.32, lockAt: 0.38, active: 0.87, recover: 2.16,
  windupAction: 'burrow', action: 'charge', recoverAction: 'emerge',
  noHit: true, hold: true, track: 3.6,
  knockback: 7.8, pStagger: 1, mult: 1.18, heavy: true, kind: 'blunt', weapon: 'pounce',
});
const BUCKLE = attack({
  id: 'shell_buckle', windup: 1.48, lockAt: 0.26, active: 0.43, recover: 2.18, action: 'slam', recoverAction: 'down',
  circle: { r: 3.85, off: 0 }, tele: { shape: 'circle', r: 3.85 }, noHit: true,
  knockback: 8, pStagger: 0.95, mult: 1.1, heavy: true, kind: 'crush', weapon: 'slam',
});

interface Shell {
  side: number;
  broken: number;
  hits: number[];
  fractured: number;
  last: AttackDef | null;
  taps: number;
  claw: Vector3;
  landing: Vector3;
  other: HitZone;
  wake: Wake | null;
  hit: boolean;
  hooked: boolean;
  ringDir: number;
  dispose?(): void;
}

function shell(e: Enemy): Shell { return e.bs; }
const bit = (side: number) => side > 0 ? 2 : 1;
const panel = (side: number) => side > 0 ? 'plate_r' : 'plate_l';
const pinned = (e: Enemy) => e.alive && e.atk === RAKE && e.atkPh === 3;

function local(e: Enemy, out: Vector3, x: number, y: number, z: number) {
  const c = Math.cos(e.yaw), s = Math.sin(e.yaw);
  out.set(e.pos.x + x * c + z * s, e.pos.y + y, e.pos.z - x * s + z * c);
}

function seam(e: Enemy, z: HitZone, side: number, open: boolean) {
  z.active = open && e.targetable;
  z.id = panel(side);
  z.radius = 0.77;
  if (!e.visual?.point(z.id, z.center)) local(e, z.center, side * 1.25, 1.58, 0.25);
}

function shed(e: Enemy, side: number, brokenByPlayer: boolean) {
  const s = shell(e);
  if (s.broken & bit(side)) return;
  s.broken |= bit(side);
  s.ringDir = -side;
  const p = s.side === side ? e.weak!.center : s.other.center;
  const dx = side * Math.cos(e.yaw), dz = -side * Math.sin(e.yaw);
  fxDir('chitin', p.x, p.y, p.z, dx, 1, dz, 1.9);
  G.audio?.play('clatter_shell_break', { x: p.x, y: p.y, z: p.z });
  if (brokenByPlayer) {
    s.side = side;
    e.react('down', 2.18);
    e.kbX = -dx * 2;
    e.kbZ = -dz * 2;
  }
}

// Keep the lunge in the bowl, even if the player is baiting it over the lip.
function runout(e: Enemy, yaw: number) {
  const dx = e.pos.x - e.home.x, dz = e.pos.z - e.home.z;
  const along = -Math.sin(yaw) * dx - Math.cos(yaw) * dz;
  return Math.min(LENGTH, Math.sqrt(Math.max(0, 18.4 ** 2 - dx * dx - dz * dz + along * along)) - along);
}

function tap(e: Enemy) {
  const s = shell(e), p = s.claw;
  s.taps++;
  G.audio?.play('hit_chitin', { x: p.x, y: p.y, z: p.z, pitch: s.taps === 1 ? 0.77 : 1.06, vol: 0.74 });
  fx('sand_puff', p.x, G.terrain?.heightAt(p.x, p.z) ?? e.pos.y, p.z, 0.45);
}

export const clatterBrain: Brain = {
  init(e) {
    e.radius = 1.8;
    e.height = 2.4;
    e.maxStepUp = 1.75;
    e.accel = 30;
    e.atkSpeed = 1;
    e.critChance = 0;
    const s: Shell = e.bs = {
      side: 1, broken: 0, hits: [0, 0, 0], fractured: 0, last: null, taps: 0, claw: new Vector3(),
      landing: new Vector3(), other: { ...e.weak!, active: false, center: new Vector3() },
      wake: null, hit: false, hooked: false, ringDir: 1,
    };
    e.zones.push(s.other);
    const combat = G.combat as Combat | undefined;
    const hook = () => {
      s.hooked = true;
      // The weight of a swinging player holds the joint down until they reach the shoulder.
      e.recoverOverride = Math.max(e.atkT + 1.2, e.atk!.recover);
      return false;
    };
    const a = combat?.addAnchor?.({
      id: 'claw_' + e.id, label: 'Caught claw', pos: s.claw, landing: s.landing, popUp: 0.55, radius: 1,
      available: () => pinned(e) && !s.hooked, catch: hook,
    });
    const b = combat?.addAnchor?.({
      id: 'plate_' + e.id, label: 'Shell seam', jointOf: e, pos: e.weak!.center, landing: s.landing, popUp: 0.65,
      available: () => e.alive && !s.hooked && e.atk === CUT && e.atkPh === 3,
      canThrow: () => ctx.pAir > 0.32,
      catch: hook,
    });
    s.dispose = () => { a?.(); b?.(); };
  },

  idle(e) {
    const s = shell(e);
    if (s.last) {
      s.broken = 0;
      s.hits.fill(0);
      s.last = null;
      s.side = 1;
    }
    e.stop();
    e.act = 'sit';
  },

  fight(e) {
    const s = shell(e);
    const far = e.tdist > 5.1;
    // Leave room to rise after crossing a stationary target. At a short
    // runout it must close or rake before committing to a buried lunge.
    const canCut = G.terrain?.surfaceAt(e.pos.x, e.pos.z) === 'sand' &&
      runout(e, e.tyaw) > Math.max(7, e.tdist + 3.85);
    e.facePlayer(4.8);
    if (e.canAttack() && Math.cos(e.tyaw - e.yaw) > 0.79) {
      let a = RAKE;
      if (canCut && (s.last === RAKE || far || !s.last)) a = CUT;
      else if (!far && s.last === CUT) a = BUCKLE;
      if (e.tdist < (a === CUT ? 11.8 : 4.25) && e.startAttack(a)) return;
    }
    if (e.tdist > 4.1) e.moveTo(ctx.px, ctx.pz, e.stats.run * 1.1, 3.1);
    else e.ring(3.25, 3.6, 0.65);
  },

  attackEvent(e, a, ev) {
    const s = shell(e);
    if (ev === 'windup') {
      s.hit = s.hooked = false;
      s.taps = 0;
      if (a === RAKE) s.side = s.broken === 1 ? 1 : s.broken === 2 ? -1 : -s.side;
      s.last = a;
    }
    if (ev === 'commit' && a === CUT) {
      s.wake = G.wakes?.prepare({
        source: e.id, kind: 'shell', x: e.pos.x, z: e.pos.z, yaw: e.atkYaw, length: runout(e, e.atkYaw),
        width: WIDTH, height: 1.1, speed: LENGTH / CUT.active,
        onContact() { s.hit = true; },
      }) ?? null;
      warnCut(s.wake, e.windupDur(a) - e.atkT);
    }
    if (ev === 'active' && a === CUT) {
      e.ghost = true;
      s.wake = G.wakes?.launch(s.wake) ?? null;
    }
    if (ev === 'recover' && a === RAKE) {
      const p = s.claw;
      fx('sand_burst', p.x, p.y, p.z, 1.05);
      G.wakes?.cut({
        source: e.id, kind: 'shallow', x: p.x - e.fwdX * 1.4, z: p.z - e.fwdZ * 1.4, yaw: e.atkYaw,
        length: 3.4, width: 1.7, height: 0.46, speed: 11, linger: 2,
      });
    }
    if (ev === 'end') e.cooldown = 0.3;
    if (ev === 'interrupt' || ev === 'recover') {
      if (ev === 'interrupt' && s.wake) G.events?.emit('fx:cutInterrupted', { id: s.wake.id });
      s.wake?.dispose();
      s.wake = null;
      e.buried = 0;
      e.vel.x = e.vel.z = 0;
    }
  },

  attackTick(e, a, phase, dt) {
    const s = shell(e);
    if (phase === 1 && a === RAKE && (s.taps === 0 && e.actT >= 0.16 || s.taps === 1 && e.actT >= 0.55)) tap(e);
    if (phase === 1 && a === CUT) e.buried = e.actT * .32 + .17*smoothstep(.65,1,e.actT);
    if (phase !== 2) return;
    if (a === CUT) {
      const w = s.wake;
      if (s.hit) {
        s.hit = false;
        e.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ);
      }
      if (!w || w.tip >= w.length || e.blockedT > 0 || e.atkT > a.active + 0.1) {
        // Never leave an attacking crest running past an obstacle or a stopped body.
        e.endActive();
        return;
      }
      // Dive under the leading ridge, then break the surface along the
      // last two metres. The recover grip is on the exposed plate again.
      e.buried = .49 + .51*smoothstep(0,2.4,w.tip) - .78*(1-smoothstep(0,2.17,w.length-w.tip));
      e.moveDir(e.atkYaw, (w.tip - w.previous) / dt);
      e.vel.x = e.wantX;
      e.vel.z = e.wantZ;
    } else if (!e.atkHit && e.atkT >= (a === RAKE ? 0.115 : 0.19)) {
      e.atkHit = true;
      if (a === RAKE) {
        if (ctx.pAir < 0.61) e.meleeCheck(a);
      } else {
        e.meleeCheck(a);
        shed(e, s.side, false);
        fx('sand_burst', e.pos.x, e.pos.y, e.pos.z, 1.7);
      }
    }
  },

  tick(e) {
    const s = shell(e);
    const recovering = e.atkPh === 3 || !!e.reactA;
    const raised = e.atk === BUCKLE && e.atkPh === 1 && e.actT > 0.3;
    // Keep the ridge in the camera, but don't let the player hit the
    // submerged body through a metre of sand.
    e.trackable = e.buried > .5 && e.inCombat;
    e.targetable = e.alive && e.buried <= .5;
    e.pose.beat = e.reactA ? 'shell_break' : e.atk?.id;
    e.pose.side = s.side;
    e.pose.broken = s.broken;
    e.pose.opening = recovering || raised ? 1 : (s.broken & bit(s.side)) ? 0.68 : 0;
    e.weakOpen = e.pose.opening > 0;
  },

  posed(e) {
    const s = shell(e);
    seam(e, e.weak!, s.side, e.weakOpen);
    seam(e, s.other, -s.side, !!(s.broken & bit(-s.side)));
    if (!e.visual?.point(s.side > 0 ? 'claw_r' : 'claw_l', s.claw)) local(e, s.claw, s.side * 1.45, 0.55, -2.1);
    local(e, s.landing, s.side * 2.04, 1.15, 0.36);
  },

  modifyHit(e, hit, res) {
    const s = shell(e);
    s.fractured = 0;
    const p = hit.attacker?.pos;
    const lateral = p ? (p.x - e.pos.x) * Math.cos(e.yaw) - (p.z - e.pos.z) * Math.sin(e.yaw) : 0;
    const above = !!p && p.y > e.pos.y + 0.85;
    const plate = hit.zone === 'plate_r' || hit.zone === 'plate_l';
    const side = plate ? hit.zone === 'plate_r' ? 1 : -1 : Math.abs(lateral) > 0.78 ? Math.sign(lateral) : s.side;
    const throughShell = plate && p && lateral * side < -0.25;
    if (throughShell) {
      res.dealt /= e.weakMult;
      res.weak = false;
    }
    const open = side === s.side ? e.weakOpen : !!(s.broken & bit(side));
    const close = p && Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < 4.8 && hit.kind !== 'arrow' && hit.kind !== 'bullet';
    if (open && !throughShell && (plate || close && (above || Math.abs(lateral) > 0.78))) {
      res.weak = true;
      // Ranged damage has already used the physical zone's multiplier.
      if (!plate) res.dealt *= e.weakMult;
      const index = bit(side);
      if (!(s.broken & index)) {
        s.hits[index] += above && close || s.hooked ? 3 : 1;
        if (s.hits[index] >= 3) s.fractured = side;
      }
    } else if (e.atkPh !== 3 && !e.reactA) {
      res.dealt *= 0.32;
      res.blocked = true;
      res.weak = false;
    }
  },

  onHurt(e) {
    const s = shell(e);
    if (s.fractured) shed(e, s.fractured, true);
  },
  onStagger: () => true,
  onDeath(e) {
    shell(e).dispose?.();
    fx('chitin', e.pos.x, e.pos.y + 1.35, e.pos.z, 2.4);
  },
};
