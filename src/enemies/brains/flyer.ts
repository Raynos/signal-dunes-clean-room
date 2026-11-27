// Flyers: Dune Ray (rides the crest wind low, quick swoops) and Carrion Kite (circles high,
// slower, heavier dives). Unaware they circle their roost; engaged they orbit you, hover to lock
// on (ground line decal), then commit to a straight dive through where you stood and out the far
// side, climbing back slowly (punish window). Whip or poise break brings them down to the sand.

import type { AttackDef, Brain, Enemy } from '../enemy';
import { addHazard } from '../hazards';
import { tryToken } from '../tokens';
import { ctx, fx, rnd, telegraph, yawTo } from '../util';
import { attack } from './common';

const SWOOP_RAY = attack({
  id: 'swoop', windup: 0.75, active: 9, recover: 1.1, windupAction: 'hover', action: 'swoop', recoverAction: 'hover',
  range: 0, arc: 0, mult: 1, kind: 'slash', knockback: 6, pStagger: 0.8, hold: true, noHit: true, lockAt: 0.45,
  track: 3, heavy: true, weapon: 'swoop',
});
const SWOOP_KITE = attack({
  ...SWOOP_RAY, id: 'dive', windup: 0.95, recover: 1.4, lockAt: 0.5, mult: 1.1, knockback: 7, weapon: 'dive',
});

interface S {
  baseAlt: number;
  alt: number;
  ang: number;
  dir: number;
  orbitR: number;
  // dive
  sx: number; sz: number; len: number; trav: number; startAlt: number; hitDist: number; wakeT: number;
  grounded: number;
}

function st(e: Enemy): S {
  return e.bs as S;
}

const isKite = (e: Enemy) => e.baseId === 'kite';

function swoopOf(e: Enemy): AttackDef {
  return isKite(e) ? SWOOP_KITE : SWOOP_RAY;
}

/** Fly a circle round (cx, cz). */
function orbit(e: Enemy, cx: number, cz: number, r: number, speed: number, dt: number): void {
  const s = st(e);
  s.ang = Math.atan2(e.pos.x - cx, e.pos.z - cz) + (s.dir * speed * dt) / r + s.dir * 0.25;
  e.moveTo(cx + Math.sin(s.ang) * r, cz + Math.cos(s.ang) * r, speed, 0.1);
}

function bringDown(e: Enemy, downFor: number): void {
  const s = st(e);
  e.interruptAttack();
  s.grounded = downFor;
  s.alt = 0;
  e.react('down', downFor);
  fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1);
}

export const flyerBrain: Brain = {
  init(e) {
    const kite = isKite(e);
    const base = kite ? 11 : 6.5;
    const s: S = {
      baseAlt: base, alt: base, ang: rnd() * Math.PI * 2, dir: rnd() < 0.5 ? 1 : -1, orbitR: kite ? 15 : 12,
      sx: 0, sz: 0, len: 0, trav: 0, startAlt: base, hitDist: 0, wakeT: 0, grounded: 0,
    };
    e.bs = s;
    e.flyer = true;
    e.altitude = base;
    e.accel = kite ? 10 : 14;
    e.turnRate = 4;
  },

  idle(e, dt) {
    const s = st(e);
    s.alt = s.baseAlt;
    orbit(e, e.home.x, e.home.z, isKite(e) ? 14 : 10, e.stats.walk * (isKite(e) ? 0.8 : 1), dt);
  },

  onAggro(e) {
    // A cry and a wheel overhead (no ground alert pose).
    e.startBusy('alert', 'hover', 0.4);
    return true;
  },

  fight(e, dt) {
    const s = st(e);
    s.alt = s.baseAlt;
    orbit(e, ctx.px, ctx.pz, s.orbitR, e.stats.walk * 1.3, dt);
    if (e.canAttack() && e.tdist < s.orbitR + 8 && e.tdist > 5) {
      if (tryToken(e, 'melee')) e.startAttack(swoopOf(e));
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (ev === 'commit') {
      // Lock the dive line: from here, through the player's position, and well past.
      const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
      const d = Math.hypot(dx, dz);
      e.atkYaw = yawTo(dx, dz);
      e.yaw = e.atkYaw;
      s.sx = e.pos.x;
      s.sz = e.pos.z;
      s.hitDist = d;
      s.len = d + (isKite(e) ? 10 : 9);
      s.trav = 0;
      s.startAlt = e.altitude;
      const remain = Math.max(0.3, e.windupDur(a) - e.atkT);
      telegraph('line', s.sx, s.sz, s.len, remain, e.atkYaw, { w: 2.6 });
    }
    if (ev === 'active') {
      e.ghost = true;
      fx('sand_puff', e.pos.x, e.groundY + e.altitude, e.pos.z, 0.6);
      // Stormwing: the dive leaves a line of static behind it.
      if (e.rare && isKite(e)) {
        telegraph('line', s.sx, s.sz, s.len, 0.6, e.atkYaw, { w: 1.6 });
        addHazard({ shape: 'line', x: s.sx, z: s.sz, r: s.len, w: 1.6, yaw: e.atkYaw, delay: 0.6, life: 2, src: e, mult: 0.5, kind: 'shock', knockback: 1, stagger: 0.4, fxKind: 'shock' });
      }
    }
    if (ev === 'recover' || ev === 'interrupt') e.ghost = false;
  },

  attackTick(e, a, phase, dt) {
    const s = st(e);
    if (phase === 1) {
      // Hover and rise a little: the tell.
      s.alt = s.baseAlt + 1;
      return;
    }
    if (phase === 2) {
      const speed = e.stats.run * (isKite(e) ? 0.95 : 1);
      e.moveDir(e.atkYaw, speed);
      e.vel.x = e.wantX;
      e.vel.z = e.wantZ;
      s.trav += speed * dt;
      // Altitude: down to chest height at the locked point, then climb out.
      const k = s.trav / Math.max(1, s.hitDist);
      const low = 0.7;
      if (k < 1) e.altitude = low + (s.startAlt - low) * (1 - k) * (1 - k);
      else e.altitude = low + (s.trav - s.hitDist) * 0.35;
      s.alt = e.altitude;
      e.pitch = k < 1 ? -0.45 : 0.3;
      // Contact: body passes through the player.
      if (!e.atkHit) {
        const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
        const dy = (ctx.py + ctx.pHeight * 0.5) - (e.groundY + e.altitude);
        const reach = e.radius * 0.7 + ctx.pRadius + 0.3;
        if (dx * dx + dz * dz < reach * reach && Math.abs(dy) < 1.4) {
          if (e.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ)) e.atkHit = true;
        }
      }
      // Sunback ray: a wake of blinding sand.
      if (e.rare && !isKite(e)) {
        s.wakeT -= dt;
        if (s.wakeT <= 0) {
          s.wakeT = 0.12;
          fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 0.6);
        }
      }
      if (s.trav >= s.len || e.blockedT > 0) e.endActive();
      return;
    }
    // Recovery: climbing back, still low enough to hit.
    e.pitch *= 0.9;
    s.alt = s.baseAlt;
  },

  tick(e, dt) {
    const s = st(e);
    if (s.grounded > 0) {
      s.grounded -= dt;
      e.altitude = Math.max(0, e.altitude - 18 * dt);
      if (s.grounded <= 0) s.alt = s.baseAlt;
      return;
    }
    if (e.atk && e.atkPh === 2) return;
    const climb = e.altitude < s.alt ? 2.6 : 4;
    e.altitude += Math.max(-climb * dt, Math.min(climb * dt, s.alt - e.altitude));
    if (e.reactA === 'getup') e.altitude = Math.max(0, e.altitude);
    if (!e.atk) e.pitch *= 0.92;
  },

  onStagger(e) {
    // Shot down: drop to the sand.
    if (e.altitude > 1.5) {
      bringDown(e, e.isElite ? 1.4 : 2.0);
      return true;
    }
    return false;
  },

  onWhip(e, puller) {
    // Whipped out of the sky: yanked down in front of the player.
    bringDown(e, e.isElite ? 1.6 : 2.4);
    if (!e.isElite) e.yankToward(puller);
    e.reactA = 'down';
    e.reactT = 0;
    e.reactDur = e.isElite ? 1.6 : 2.4;
    return true;
  },

  onDeath(e) {
    fx('blood', e.pos.x, e.pos.y, e.pos.z, e.isElite ? 1.6 : 1);
  },
};
