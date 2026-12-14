// Flyers: Dune Ray (rides the crest wind low, quick swoops) and Carrion Kite (circles high,
// slower, heavier dives). Unaware they circle their roost; engaged they orbit you, hover to lock
// on (ground line decal), then commit to a straight dive through where you stood and out the far
// side, climbing back slowly (punish window). Whip or poise break brings them down to the sand.

import { G } from '../../core/g';
import { clamp, clamp01, smoothstep } from '../../core/math';
import { EYE } from '../huntSites';
import type { AttackDef, Brain, Enemy } from '../enemy';
import { addHazard, type Hazard } from '../hazards';
import { tryToken } from '../tokens';
import { ctx, fx, rnd, telegraph, yawTo } from '../util';
import { leadMarrowCircuit, attack } from './common';

const SWOOP_RAY = attack({
  id: 'swoop', windup: 0.75, active: 9, recover: 1.1, windupAction: 'hover', action: 'swoop', recoverAction: 'hover',
  range: 0, arc: 0, mult: 1, kind: 'slash', knockback: 6, pStagger: 0.8, hold: true, noHit: true, lockAt: 0.45,
  track: 3, heavy: true, weapon: 'swoop',
});
const SWOOP_KITE = attack({
  ...SWOOP_RAY, id: 'dive', windup: 0.95, recover: 1.4, lockAt: 0.5, mult: 1.1, knockback: 7, weapon: 'dive',
});

const STOOP = attack({
  ...SWOOP_KITE, id: 'stoop', windup: 1.85, recover: 2.75,
  recoverAction: 'down', lockAt: 0.36, mult: 1.35,
});
const PLUNGE = attack({ ...STOOP, id: 'dive', windup: 1.35, lockAt: 0.53, mult: 1.08 });
export interface DiveCast { x: number; z: number; yaw: number; span: number; spread: number; alpha: number }

interface S {
  cast: DiveCast;
  exit:number;
  edge:number;
  scar?: Hazard;
  perched: boolean;
  passes: number;
  endAlt: number;
  reset: boolean;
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
  if (e.isElite) return st(e).passes % 2 ? PLUNGE : STOOP;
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
  s.cast.alpha = 0;
  s.alt = 0;
  e.react('down', downFor);
  fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1);
}

function perch(e: Enemy) {
  const s = st(e);
  s.perched = true;
  s.passes = 0;
  s.grounded = 0;
  s.reset = false;
  e.vel.set(0, 0, 0);
  e.pos.x = EYE.x;
  e.pos.z = EYE.z;
  e.yaw = Math.PI;
  e.snapGround();
  e.altitude = s.alt = EYE.h + 0.12;
}

function shadow(e: Enemy) {
  const s = st(e);
  const c = s.cast;
  const read = e.atkPh === 1 && e.actT >= (e.atk?.lockAt ?? 1), diving = e.atkPh === 2;
  if (!read && !diving) { c.alpha = 0; return; }
  const aim = read ? s.hitDist : Math.max(s.trav, s.hitDist);
  const near = diving ? Math.min(1, s.trav / Math.max(1, s.hitDist)) : 0;
  c.x = s.sx - Math.sin(e.atkYaw) * aim;
  c.z = s.sz - Math.cos(e.atkYaw) * aim;
  c.yaw = e.atkYaw;
  c.span = (e.isElite ? 2.52 : 1.82) * (1 - 0.34 * near);
  c.spread = clamp01(near * 0.8 + e.actT * 0.25);
  c.alpha = (read ? clamp01((e.actT - e.atk!.lockAt!) * 7) : 1) * (0.68 + near * 0.17);
}

export const flyerBrain: Brain = {
  init(e) {
    const kite = isKite(e);
    const base = kite ? 11 : 6.5;
    const s: S = {
      edge:1, exit:1, cast: { x: 0, z: 0, yaw: 0, span: 0, spread: 0, alpha: 0 }, perched: false, passes: 0, endAlt: 0, reset: false,
      baseAlt: base, alt: base, ang: rnd() * Math.PI * 2, dir: rnd() < 0.5 ? 1 : -1, orbitR: kite ? 15 : 12,
      sx: 0, sz: 0, len: 0, trav: 0, startAlt: base, hitDist: 0, wakeT: 0, grounded: 0,
    };
    e.bs = s;
    e.flyer = true;
    e.altitude = base;
    e.accel = kite ? 10 : 14;
    e.turnRate = 4;
    if (e.isElite) {
      e.atkSpeed = 1;
      e.aggroR = 14;
      e.home.x = EYE.x;
      e.home.z = EYE.z;
      s.orbitR = 10.5;
      e.weak!.radius = 0.66;
      perch(e);
    }
  },

  idle(e, dt) {
    const s = st(e);
    if (e.isElite) {
      if (!s.perched || s.reset) perch(e);
      e.stop();
      e.act = 'idle';
      return;
    }
    s.alt = s.baseAlt;
    orbit(e, e.home.x, e.home.z, isKite(e) ? 14 : 10, e.stats.walk * (isKite(e) ? 0.8 : 1), dt);
  },

  onAggro(e) {
    const s = st(e);
    if (e.isElite) {
      s.perched = false;
      // Leave the lash socket clear before choosing the landing. A
      // courier coming from behind sees the launch through the other face.
      s.exit=ctx.pz<EYE.z?-1:1;
      s.edge=ctx.px<EYE.x?1:-1;
      s.alt = EYE.h + 1.68;
      e.startBusy('alert','hover',0.66);
      e.facePlayer();
      return true;
    }
    // A cry and a wheel overhead (no ground alert pose).
    e.startBusy('alert', 'hover', 0.4);
    return true;
  },

  fight(e, dt) {
    const s = st(e);
    s.alt = s.baseAlt;
    if (e.isElite && s.passes === 0) {
      e.facePlayer(4);
      if (e.canAttack()) e.startAttack(STOOP);
      return;
    }
    const x = e.isElite ? e.home.x * 0.66 + ctx.px * 0.34 : ctx.px;
    const z = e.isElite ? e.home.z * 0.66 + ctx.pz * 0.34 : ctx.pz;
    orbit(e, x, z, s.orbitR, e.stats.walk * 1.3, dt);
    if (e.canAttack() && e.tdist < s.orbitR + 8 && e.tdist > 5) {
      if (tryToken(e, 'melee')) e.startAttack(swoopOf(e));
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (ev === 'commit') {
      leadMarrowCircuit(e, e.windupDur(a) - e.atkT, e.stats.run * .95);
      const dx = e.atkX - e.pos.x, dz = e.atkZ - e.pos.z;
      const d = Math.hypot(dx, dz);
      e.atkYaw = yawTo(dx, dz);
      e.yaw = e.atkYaw;
      s.sx = e.pos.x;
      s.sz = e.pos.z;
      s.hitDist = Math.max(0.3,d);
      s.endAlt = clamp01(ctx.pAir / 5.6) * Math.min(5.6, Math.max(0, ctx.py-G.terrain.heightAt(ctx.px,ctx.pz)));
      s.len = s.hitDist + (e.isElite ? 4 : isKite(e) ? 10 : 9);
      s.trav = 0;
      s.startAlt = e.altitude;
      const remain = Math.max(0.3, e.windupDur(a) - e.atkT);
      telegraph('line', s.sx, s.sz, s.len, remain, e.atkYaw, { w: e.isElite ? 1.24 : 1.56 });
    }
    if (ev === 'active') {
      s.passes++;
      e.ghost = true;
      fx('sand_puff', e.pos.x, e.groundY + e.altitude, e.pos.z, 0.6);
      // Stormwing: the dive leaves a line of static behind it.
      if (e.rare && isKite(e)) {
        telegraph('line', s.sx, s.sz, s.len, 0.6, e.atkYaw, { w: 1.6 });
        s.scar = addHazard({ shape: 'line', x: s.sx, z: s.sz, r: 0, jumpable: true, w: 1.6, yaw: e.atkYaw, delay: 0.6, life: 2, src: e, mult: 0.5, kind: 'shock', knockback: 1, stagger: 0.4, fxKind: 'spark' });
      }
    }
    if (ev === 'recover' || ev === 'interrupt') {
      s.scar = undefined;
      e.ghost = false;
      if (e.isElite) {
        e.vel.multiplyScalar(0.1);
        s.dir *= -1;
        s.alt = 0;
        fx('sand_burst', e.pos.x,e.groundY,e.pos.z,1.4);
      }
    }
    if (ev === 'end' && e.isElite) e.cooldown = 1.2;
  },

  attackTick(e, a, phase, dt) {
    const s = st(e);
    if (phase === 1) {
      // Hover and rise a little: the tell.
      s.alt = e.isElite && !s.passes ? EYE.h + 1.68 : s.baseAlt + 1;
      return;
    }
    if (phase === 2) {
      const speed = e.stats.run * (isKite(e) ? 0.95 : 1);
      e.moveDir(e.atkYaw, speed);
      e.vel.x = e.wantX;
      e.vel.z = e.wantZ;
      s.trav += speed * dt;
      // Static is left by the talons. A stagger stops laying new charge.
      if (s.scar) s.scar.r = Math.min(s.len,s.trav);
      // Altitude: down to chest height at the locked point, then climb out.
      const k = s.trav / Math.max(1, s.hitDist);
      const low = 0.7;
      if (e.isElite) {
        const u = clamp01(k);
        const through = Math.abs(e.pos.x - EYE.x) < 3 && Math.abs(e.pos.z - EYE.z) < 1.45;
        const above = through ? EYE.h + 0.28 : 0;
        const start = s.startAlt - low;
        const y = k <= 1 ? low + start * (1 - u*u*(3-2*u)) + s.endAlt*u
          : low + s.endAlt * clamp01((s.len-s.trav) / 4);
        e.altitude = Math.max(above,y);
      } else if (k < 1) e.altitude = low + (s.startAlt - low) * (1 - k) * (1 - k);
      else e.altitude = low + (s.trav - s.hitDist) * 0.35;
      s.alt = e.altitude;
      e.pitch = k < 1 ? -0.45 : 0.3;
      // Contact: body passes through the player.
      // Folded talons until the downstroke. A climber escaping through the
      // socket passes over the back before the ground attack starts.
      if (!e.atkHit && k >= 0.6) {
        const dx = ctx.px - e.pos.x, dz = ctx.pz - e.pos.z;
        const dy = (ctx.py + ctx.pHeight * 0.5) - (e.groundY + e.altitude);
        const reach = e.radius * 0.7 + ctx.pRadius + 0.3;
        if (dx * dx + dz * dz < reach * reach && Math.abs(dy) < 1.4) {
          e.atkHit = true;
          e.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ);
        }
      }
      // A Sunback displaces a strip of sand that can take a sliding landing.
      if (e.rare && !isKite(e) && s.wakeT===0) {
        G.wakes?.cut({ source:e.id, kind:'shallow', x:s.sx, z:s.sz, yaw:e.atkYaw,
          length:s.len, speed, width:2.2, height:0.62, linger:2.1 });
      }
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
    s.alt = e.isElite ? 0 : s.baseAlt;
  },

  tick(e, dt) {
    const s = st(e);
    shadow(e);
    e.pose.beat = e.atk?.id;
    e.pose.side = s.dir;
    e.pose.opening = +(e.atkPh === 3 || s.grounded > 0);
    if (e.isElite) {
      if(e.mode==='combat' && e.busy==='alert' && !s.passes) {
        // Travel along the short axis under the brow. Finish the move
        // before the line is marked so nothing retargets during a swing.
        const reach=2.78*smoothstep(.04,.65,e.busyT);
        e.vel.z=e.wantZ=clamp((EYE.z+s.exit*reach-e.pos.z)/dt,-7.1,7.1);
      }
      // Bank off the rope axis after passing the lip. Settle before
      // locking the descent even on a low-rate simulation.
      if(e.mode==='combat' && !s.passes && !e.reactA && e.busy!=='alert' &&
         e.atk===STOOP && e.atkPh===1 && e.actT < .34) {
        const lateral=3.22*smoothstep(0,.31,e.actT);
        e.vel.x=e.wantX=clamp((EYE.x+s.edge*lateral-e.pos.x)/dt,-8.6,8.6);
      }
      const folded=1-smoothstep(.91,2.6,Math.abs(e.pos.z-EYE.z));
      const nearEye=1-smoothstep(1.74,4,Math.abs(e.pos.x-EYE.x));
      // Match the first possible hit on the downstroke. Retract on
      // recovery, including after an early stagger.
      const progress=s.trav/Math.max(.3,s.hitDist);
      e.pose.flight={
        fold:folded*nearEye,
        reach:e.atkPh===2?smoothstep(.39,.6,progress):0,
        poised:e.atkPh===1 ? smoothstep(0,.16,e.actT-(e.atk?.lockAt??1)) : 0,
      };
      if (e.mode === 'return') { s.reset = true; s.alt = 9; }
      e.weakOpen = !!e.pose.opening;
    }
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
    if (e.isElite && !e.weakOpen) return true;
    // Shot down: drop to the sand.
    if (e.altitude > 1.5) {
      bringDown(e, e.isElite ? 1.4 : 2.0);
      return true;
    }
    return false;
  },

  onWhip(e, puller) {
    if (e.isElite && (e.atkPh !== 2 || e.altitude > 3.2)) return false;
    // Whipped out of the sky: yanked down in front of the player.
    bringDown(e, e.isElite ? 1.6 : 2.4);
    if (!e.isElite) e.yankToward(puller);
    e.reactA = 'down';
    e.reactT = 0;
    e.reactDur = e.isElite ? 1.6 : 2.4;
    return true;
  },

  modifyHit(e, hit, res) {
    if (!e.isElite) return;
    if (e.pose.opening && (hit.attacker?.pos.y ?? 0) > e.groundY + 1.7) {
      res.weak = true;
      res.dealt *= 1.5;
    } else if (!e.pose.opening) res.dealt *= 0.58;
  },

  onDeath(e) {
    fx('blood', e.pos.x, e.pos.y, e.pos.z, e.isElite ? 1.6 : 1);
  },
};
