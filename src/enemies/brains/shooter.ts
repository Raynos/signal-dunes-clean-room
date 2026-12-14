// Shooter (Hollow Banner Marksman): keeps range, needs a clear line, aims for a long readable beat
// (aim pose, glint, telegraph line), locks a moment before the shot (dodge window) and fires a
// real projectile. Backs off when you close in; clubs you with the stock if you get on top of
// him. The Deadeye hits harder and relocates after every shot.

import * as THREE from 'three';
import { G } from '../../core/g';
import { raycastWorld } from '../../core/physics';
import type { Brain, Enemy } from '../enemy';
import { SHADES, onShadeRug, shadeEntry } from '../../world/trestles';
import { fireAt } from '../shots';
import { tryToken } from '../tokens';
import { ctx, fx, rnd, rndRange, telegraph } from '../util';
import { attack, engage, reachOf } from './common';

const AIMSHOT = attack({
  id: 'aimshot', windup: 1.25, active: 0.12, recover: 0.9, windupAction: 'aim', action: 'shoot', recoverAction: 'idle',
  token: 'ranged', range: 0, arc: 0, mult: 1, kind: 'bullet', knockback: 3, pStagger: 0.5, noHit: true,
  lockAt: 0.62, track: 2.5, heavy: true, weapon: 'banner_jezail',
});
const GLINT = attack({
  ...AIMSHOT, id:'deadeye_glint', windup:2.14, active:0.17, recover:2.34,
  recoverAction:'block', lockAt:0.64, mult:1.35,
});
const BASH = attack({
  id: 'bash', windup: 0.45, active: 0.16, recover: 0.6, range: 1.2, arc: 1.5, mult: 0.7, kind: 'blunt',
  knockback: 6, pStagger: 0.7, lunge: 0.6, weapon: 'stock',
});

/** Muzzle speed m/s. Fast but not hitscan: a dodge after the lock still works. */
export const SHOT_SPEED = 80;

interface S {
  los: boolean;
  losT: number;
  rx: number;
  rz: number;
  relocT: number;
  shots: number;
  postT: number;
  lockY?: number;
  covered?: boolean;
  shelter?: typeof SHADES[number];
  behind?: boolean;
  side?: number;
}

function st(e: Enemy): S {
  return e.bs as S;
}

function muzzle(e: Enemy, out: { x: number; y: number; z: number }): void {
  const v = e.visual;
  if (v && v.point('muzzle', _m)) {
    out.x = _m.x; out.y = _m.y; out.z = _m.z;
    return;
  }
  out.x = e.pos.x + e.fwdX * 0.7;
  out.y = e.pos.y + e.height * 0.82;
  out.z = e.pos.z + e.fwdZ * 0.7;
}

const _m = new THREE.Vector3();
const _o = { x: 0, y: 0, z: 0 };

function checkLos(e: Enemy): boolean {
  if (!G.physics) return true;
  const ox = e.pos.x, oy = e.pos.y + e.height * 0.85, oz = e.pos.z;
  const tx = ctx.px, ty = ctx.py + ctx.pHeight * 0.6, tz = ctx.pz;
  const dx = tx - ox, dy = ty - oy, dz = tz - oz;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1) return true;
  const h = raycastWorld(ox, oy, oz, dx / d, dy / d, dz / d, d - 0.6);
  return !h.hit;
}

// Test the same rotated roof that casts the shadow, below the boards only.
export function inShade(x:number,y:number,z:number) {
  for (const p of SHADES) {
    if (!onShadeRug(p,x,z)) continue;
    if (y + 0.45 < G.terrain.heightAt(p.x,p.z) + p.h) return p;
  }
}

function pickRelocation(e: Enemy, s: S): void {
  if (e.isElite) {
    s.side = -(s.side ?? 1);
    s.rx = e.home.x + s.side * 5.5;
    s.rz = e.home.z + 1.45;
    s.relocT = 2.55;
    return;
  }
  const side = rnd() < 0.5 ? -1 : 1;
  const a = Math.atan2(e.pos.x - ctx.px, e.pos.z - ctx.pz) + side * rndRange(0.35, 0.7);
  const d = Math.min(26, Math.max(16, e.tdist));
  s.rx = ctx.px + Math.sin(a) * d;
  s.rz = ctx.pz + Math.cos(a) * d;
  s.relocT = 3.5;
}

export const shooterBrain: Brain = {
  init(e) {
    const s: S = { los: true, losT: 0, rx: 0, rz: 0, relocT: 0, shots: 0, postT: rnd() * 6 };
    e.bs = s;
    e.accel = 14;
    e.turnRate = 6;
    if (e.isElite) {
      e.atkSpeed=1;
      e.critChance=0;
      e.aggroR=16.5;
      e.yaw=Math.PI;
      e.weak!.radius=0.29;
    }
  },

  idle(e, dt) {
    // On watch: stand the post, sweep the view now and then.
    const s = st(e);
    e.moveTo(e.home.x, e.home.z, e.stats.walk * 0.5, 1);
    if(e.isElite){
      s.shots=s.relocT=0;
      s.side=1;
      s.behind=false;
      e.face(Math.PI + Math.sin(s.postT+=dt*0.6)*0.48,1.3);
      return;
    }
    s.postT -= dt;
    if (s.postT <= 0) {
      s.postT = rndRange(3, 7);
      e.bs.lookYaw = rnd() * Math.PI * 2;
    }
    if (e.bs.lookYaw !== undefined && e.speedH < 0.2) e.face(e.bs.lookYaw, 0.8);
  },

  fight(e, dt) {
    const s = st(e);
    s.losT -= dt;
    if (s.losT <= 0) {
      s.losT = 0.4;
      s.los = checkLos(e);
    }
    const d = e.tdist;
    // In your face: club, or back off.
    if (d < reachOf(e, BASH) + 0.6) {
      const r = engage(e, 'melee', reachOf(e, BASH) + 0.3, e.stats.run, dt, 1.5);
      if (r === 'ready' && e.startAttack(BASH)) return;
    }
    if (s.relocT > 0) {
      s.relocT -= dt;
      const left = e.moveTo(s.rx, s.rz, e.stats.run, 1);
      if (left < 1.5 || e.blockedT > 0) s.relocT = 0;
      return;
    }
    if (e.isElite) {
      e.facePlayer(4);
      // At shade an obscured first attempt is followed by a close approach.
      // The target can leave under the eaves while Vane is changing sides.
      if (!s.los || (s.behind && inShade(ctx.px,ctx.py,ctx.pz))) {
        if (d>2.2) e.moveTo(ctx.px,ctx.pz,e.stats.run*0.86);
        return;
      }
      if (e.canAttack() && e.facingPlayer(1.4)) e.startAttack(GLINT);
      return;
    }
    if (d < 9) {
      // Back-pedal while facing you.
      const ax = e.pos.x - ctx.px, az = e.pos.z - ctx.pz;
      const l = Math.hypot(ax, az) || 1;
      e.moveTo(e.pos.x + (ax / l) * 4, e.pos.z + (az / l) * 4, e.stats.walk, 0.5);
      e.facePlayer(6);
      if (e.blockedT > 0) pickRelocation(e, s);
      return;
    }
    if (!s.los) {
      pickRelocation(e, s);
      return;
    }
    if (d > e.stats.attackRange) {
      e.moveTo(ctx.px, ctx.pz, e.stats.run, 1);
      return;
    }
    e.facePlayer(4);
    e.stop();
    if (e.canAttack() && tryToken(e, 'ranged')) e.startAttack(AIMSHOT);
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a !== AIMSHOT && a !== GLINT) return;
    if (ev === 'windup') fx('glint', e.pos.x, e.pos.y + e.height * 0.85, e.pos.z, a===GLINT?1.72:1);
    if (ev === 'commit') {
      // Locked: the line shows where the round is going.
      muzzle(e, _o);
      const len = Math.hypot(e.atkX - _o.x, e.atkZ - _o.z) + 6;
      const remain = Math.max(0.2, e.windupDur(a) - e.atkT);
      const roof=a===GLINT?inShade(ctx.px,ctx.py,ctx.pz):undefined;
      const stop=roof?shadeEntry(roof,e.pos.x,e.pos.z,ctx.px,ctx.pz):len;
      if(stop>.25)telegraph('line', e.pos.x, e.pos.z, stop, remain, e.yaw, { w: 0.6 });
      s.lockY = ctx.py + ctx.pHeight * 0.6;
      s.covered = !!roof;
      s.shelter = roof;
      if (a===GLINT) {
        fx('glint', _o.x,_o.y,_o.z,2.5);
        G.audio?.play('hit_armor',{x:_o.x,y:_o.y,z:_o.z,vol:0.5,pitch:1.7});
      }
    }
    if (ev === 'active') {
      muzzle(e, _o);
      if (a===GLINT) {
        s.behind = s.covered || !!inShade(ctx.px,ctx.py,ctx.pz) || !checkLos(e);
        if(s.behind) {
          // Lose the trace. The delayed second glint can still be beaten by
          // arriving under the roof before release, even after lock.
          e.act='block';
          const roof=s.shelter??inShade(ctx.px,ctx.py,ctx.pz);
          if(roof) {
            const {x,z,yaw,h}=roof, floor=G.terrain.heightAt(x,z);
            fx('shade_chime',x,floor+.16,z);
            const at={x:x+1.32*Math.sin(yaw),y:floor+h-.69,z:z+1.32*Math.cos(yaw)};
            G.audio?.play('glass_tinkle',{...at,pitch:1.31,vol:.6});
            G.ui?.hud?.caption?.('The shade bells ring',at,'signal');
          }
          fx('sand_puff',e.pos.x,e.groundY,e.pos.z,0.57);
          return;
        }
      }
      const deadeye = e.rare || e.isElite;
      fireAt(e, _o.x, _o.y, _o.z, e.atkX, s.lockY ?? ctx.py + 1.1, e.atkZ, {
        kind: 'bullet', speed: SHOT_SPEED, gravity: 0, mult: deadeye ? 1.5 : 1, dmgKind: 'bullet', knockback: 3,
        stagger: 0.5, radius: 0.1, life: 1.2,
      });
      fx('muzzle', _o.x, _o.y, _o.z, 1, e.yaw);
      G.events?.emit('combat:shoot', { attacker: e, weapon: 'banner_jezail' });
      s.shots++;
    }
    if (ev === 'end' && (e.rare || e.isElite)) pickRelocation(e, s);
  },

  tick(e) {
    if (!e.isElite) return;
    e.weakOpen = e.atkPh===3 || st(e).relocT>0;
    e.pose.beat = e.atk?.id;
    e.pose.side = st(e).side;
    e.pose.opening = +e.weakOpen;
  },

  onDeath(e) {
    fx('blood', e.pos.x, e.pos.y + 1.1, e.pos.z, 1);
  },
};
