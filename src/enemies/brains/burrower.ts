// Finbacks cut loose ground. Both the charge and a real, rideable shoulder stop at
// the same rock. Greyfin's empty twin ripple travels over it, throwing dust alone.
import { G } from '../../core/g';
import type { Wake } from '../../combat/wakes';
import type { Brain, Enemy } from '../enemy';
import { ctx, fx, fxDir, rnd, warnCut } from '../util';
import { attack, looseSand } from './common';

const RUSH = attack({
  id: 'fin_charge', windup: 1.05, active: 0.92, recover: 2.05, windupAction: 'burrow',
  action: 'charge', recoverAction: 'emerge', lockAt: 0.35, noHit: true, hold: true,
  mult: 1, kind: 'slash', knockback: 6, pStagger: 0.85, heavy: true, weapon: 'breach',
});
const GREY = attack({
  ...RUSH, id: 'fin_fork', windup: 1.62, lockAt: 0.26, recover: 2.6, mult: 1.08,
});
const DOUBLE = attack({
  ...RUSH, id: 'fin_return', windup: 1.1, lockAt: 0.38, mult: 0.92, recover: 2.5, track: 7,
});

const CRUISE = 0.76;
interface Fin {
  under: boolean;
  ang: number;
  dir: number;
  turn: boolean;
  charge: Wake | null;
  length: number;
  contact: boolean;
  changed: boolean;
  circuit: number;
  cycle: number;
  dust: number;
}
function fin(e: Enemy): Fin { return e.bs; }

function dive(e: Enemy) {
  const s = fin(e);
  if (s.under) return;
  if (!looseSand(e.pos.x, e.pos.z)) {
    // A blow can shove the body ashore. Crawl back before diving.
    e.moveTo(e.home.x, e.home.z, e.stats.walk, 0.5);
    return;
  }
  s.under = true;
  s.turn = false;
  s.circuit = 0;
  s.dir *= -1;
  e.startBusy('burrow', 'burrow', 0.66);
  fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 0.9);
}

function echo(e: Enemy, bend: number) {
  const s = fin(e);
  G.wakes?.cut({
    source: e.id, kind: 'echo', x: e.pos.x, z: e.pos.z, yaw: e.atkYaw, length: s.length,
    width: e.isElite ? 2.3 : 1.55, height: e.isElite ? 0.44 : 0.27,
    speed: 13, bend, linger: 1.24,
  });
}

function beached(e: Enemy) {
  const s = fin(e);
  s.turn = true;
  const x = e.pos.x + e.fwdX * 0.8, z = e.pos.z + e.fwdZ * 0.8;
  fxDir('stone_chips', x, e.pos.y + 0.5, z, -e.fwdX, 1, -e.fwdZ, 0.82);
  G.audio?.play('rock_break', { x, y: e.pos.y, z, vol: 0.75, pitch: 0.76 });
  e.endActive();
}

export const burrowerBrain: Brain = {
  init(e) {
    const s: Fin = {
      under: true, ang: rnd() * Math.PI * 2, dir: rnd() < 0.5 ? 1 : -1,
      turn: false, charge: null, length: 0, contact: false, changed: false, circuit: 0, cycle: 0, dust: 0,
    };
    e.bs = s;
    e.buried = CRUISE;
    e.targetable = false;
    e.accel = 22;
    e.turnRate = 4.5;
    e.maxStepUp = 1.3;
    e.ambushMul = 1;
    if (e.isElite) {
      e.atkSpeed = 1;
      e.critChance = 0;
      e.radius = 1.55;
      e.height = 2.4;
      if (e.weak) e.weak.radius = 0.79;
    }
  },

  idle(e, dt) {
    const s = fin(e);
    if (!s.under) { dive(e); return; }
    const r = e.isElite ? 4.5 : 7 + (e.id % 4);
    s.ang += s.dir * e.stats.walk * dt / r;
    e.moveTo(e.home.x + Math.sin(s.ang) * r, e.home.z + Math.cos(s.ang) * r, e.stats.walk, 0.5);
    if (e.blockedT > 0) s.dir = -s.dir;
  },
  onAggro() { return true; },

  fight(e, dt) {
    const s = fin(e);
    if (!s.under) { dive(e); return; }
    s.circuit += dt;
    const reach = e.isElite ? 14.5 : 10.5;
    const arrive = s.cycle === 0 || s.circuit > 0.96 || e.blockedT > 0;
    if (e.tdist <= reach && arrive && e.canAttack()) {
      e.facePlayer(5);
      if (Math.cos(e.tyaw - e.yaw) > 0.73 && e.startAttack(e.isElite ? GREY : RUSH)) return;
      e.stop();
    } else if (e.tdist > reach) {
      e.moveTo(ctx.px, ctx.pz, e.stats.run, 0.5);
    } else {
      const r = e.isElite ? 9 : 7;
      s.ang = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + s.dir * 0.72;
      const x = ctx.px + Math.sin(s.ang) * r, z = ctx.pz + Math.cos(s.ang) * r;
      if (Math.hypot(x - e.home.x, z - e.home.z) < e.leashR - 1) e.moveTo(x, z, e.stats.run, 0.7);
      else e.moveTo(e.home.x, e.home.z, e.stats.run, 0.5);
    }
  },

  attackEvent(e, a, ev) {
    const s = fin(e);
    if (ev === 'windup') {
      s.contact = s.turn = s.changed = false;
      s.cycle++;
    }
    if (ev === 'commit') {
      const room = e.leashR - 1.3;
      const x = e.pos.x - e.home.x, z = e.pos.z - e.home.z;
      const along = x * e.fwdX + z * e.fwdZ;
      const limit = Math.sqrt(Math.max(0, room * room - x * x - z * z + along * along)) - along;
      s.length = Math.max(1, Math.min(limit, Math.max(7, e.tdist + 3.8), e.isElite ? 19 : 14));
      if (a === GREY) echo(e, s.dir * Math.min(3.5, s.length * 0.25));
      if (e.rare && a === DOUBLE) {
        echo(e, -1.85);
        echo(e, 1.85);
      }
      s.charge = G.wakes?.prepare({
        source: e.id, kind: 'fin', x: e.pos.x, z: e.pos.z, yaw: e.atkYaw, length: s.length,
        width: e.isElite ? 3.1 : 2.55, height: e.isElite ? 1.12 : 0.78,
        speed: e.isElite ? 17.5 : 14.8, linger: e.isElite ? 3.4 : 2.5,
        onContact: () => { s.contact = true; },
      }) ?? null;
      warnCut(s.charge, e.windupDur(a) - e.atkT);
    }
    if (ev === 'active') {
      e.ghost = true;
      s.charge = G.wakes?.launch(s.charge) ?? null;
      fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 0.95);
    }
    if (ev === 'recover' || ev === 'interrupt') {
      if (ev === 'interrupt' && s.charge) G.events?.emit('fx:cutInterrupted', { id: s.charge.id });
      s.charge?.dispose();
      s.charge = null;
      s.under = false;
      e.vel.set(0, 0, 0);
      if (s.turn) e.recoverOverride = e.isElite ? 4.25 : 2.8;
      else if (e.rare && a === RUSH) e.recoverOverride = 0.6;
      fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1.35);
    }
    if (ev === 'end') {
      if (e.rare && a === RUSH && !s.turn) {
        s.under = true;
        if (e.startAttack(DOUBLE)) return;
        s.under = false;
      }
      dive(e);
      e.cooldown = 0.65;
    }
  },

  attackTick(e, a, phase, dt) {
    const s = fin(e);
    if (phase === 1 && e.actT > 0.65 && !s.changed) {
      s.changed = true;
      // The real charge has a solid dorsal fin. Its noise starts only after the echo.
      G.audio?.play('burrower_rumble', { x: e.pos.x, y: e.pos.y, z: e.pos.z, pitch: 1.22, vol: 0.83 });
    }
    if (phase === 2) {
      const w = s.charge;
      if (s.contact) {
        s.contact = false;
        e.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ);
      }
      if (!w || e.blockedT > 0) { beached(e); return; }
      if (w.tip >= w.length || e.atkT > 1.5) {
        if (w.clipped) beached(e);
        else e.endActive();
        return;
      }
      e.actT = w.tip / w.length;
      e.moveDir(e.atkYaw, (w.tip - w.previous) / dt);
      e.vel.x = e.wantX;
      e.vel.z = e.wantZ;
    }
    if (phase === 3) {
      e.act = e.atkT < 0.4 ? 'emerge' : s.turn ? 'down' : 'stagger';
      e.actT = Math.min(1, e.atkT / 0.4);
      if (s.turn) e.face(e.atkYaw + s.dir * 0.98, 2.5);
    }
  },

  tick(e, dt) {
    const s = fin(e);
    const t = s.under ? (e.busy === 'burrow' ? 1 : e.atkPh === 2 ? 0.55 : CRUISE) : 0;
    const rate = (t < e.buried ? 4 : 1.6) * dt;
    e.buried = e.buried < t ? Math.min(t, e.buried + rate) : Math.max(t, e.buried - rate);
    e.trackable = s.under && e.inCombat;
    e.targetable = e.buried < 0.5;
    e.weakOpen = !s.under;
    e.pose.beat = s.turn ? 'fin_turn' : e.atkPh === 2 ? 'fin_charge' : 'fin_dive';
    e.pose.side = s.dir;
    e.pose.opening = e.targetable && !s.under ? 1 : 0;
    e.maxStepUp = s.under ? 1.9 : 0.85;
    if (s.under && e.speedH > 1 && (s.dust -= dt) <= 0) {
      s.dust = e.inCombat ? 0.11 : 0.38;
      fx('sand_puff', e.pos.x, e.pos.y + 0.1, e.pos.z, e.isElite ? 0.73 : 0.38);
    }
  },
  posed(e) {
    if (e.weak?.active) {
      if (e.visual?.point('maw', e.weak.center)) return;
      e.weak.center.set(e.pos.x + e.fwdX * e.radius, e.pos.y + 0.55 * e.height, e.pos.z + e.fwdZ * e.radius);
    }
  },
  modifyHit(e, hit, res) {
    const s = fin(e);
    const p = hit.attacker?.pos;
    if (s.turn && !res.weak && p && hit.kind !== 'arrow' && hit.kind !== 'bullet' &&
        p.distanceTo(e.weak!.center) < 3.4) {
      res.weak = true;
      res.dealt *= e.weakMult;
    }
  },
  onStagger(e) { return !!e.atk; },
  onWhip(e) { return fin(e).under; },
  onDeath(e) {
    fx('chitin', e.pos.x, e.groundY + 0.6, e.pos.z, e.isElite ? 2 : 1.3);
    fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1.2);
  },
};
