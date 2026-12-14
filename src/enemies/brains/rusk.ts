// The gate's long axis is east/west. The first pass holds the road, the return
// bows towards one shoulder. After the catch, two hoofbeats become heel taps.
import { Vector3 } from 'three';
import { gesture, RUSK_HIGH, RUSK_LOW, RuskPose, toWorld } from '../../combat/duelPose';
import { G } from '../../core/g';
import { GATE_HALF_WIDTH, gateZ, insideGate } from '../../combat/gatePass';
import { clamp } from '../../core/math';
import type { Brain, Enemy } from '../enemy';
import { ctx, fx, fxDir, telegraph, yawTo } from '../util';
import { attack } from './common';
import { dismount, drive, riderBrain, type CamelLike } from './rider';

const STRAIGHT = attack({
  id: 'rusk_pass', windup: 1.35, active: 3.2, recover: 2.32, action: 'charge', recoverAction: 'ride',
  lockAt: 0.32, hold: true, noHit: true, heavy: true,
  kind: 'pierce', mult: 1.24, knockback: 8, pStagger: 1.05, weapon: 'lance',
});
const WIDE = attack({ ...STRAIGHT, id: 'rusk_hook', windup: 1.65 });
const PRESS = attack({
  id: 'rusk_return', windup: 1.22, active: 0.48, recover: 1.84,
  range: 2.35, arc: 1.24, lockAt: 0.47, hitDelay: 0.19, lunge: 5.6, noHit: true,
  tele: { shape: 'line', r: 8.45, w: 2.6 }, action: 'attack2', recoverAction: 'stagger',
  kind: 'pierce', knockback: 5, pStagger: 0.7, weapon: 'lance',
});
const HEEL = attack({
  id: 'rusk_heel', windup: 1.2, active: 0.34, recover: 1.71, range: 2.83, arc: 1.5,
  lockAt: 0.54, hitDelay: 0.11, lunge: 1.35, noHit: true, tele: { shape: 'cone', r: 4.5, arc: 1.5 },
  action: 'attack', recoverAction: 'stagger', kind: 'pierce', mult: 0.94, knockback: 5, pStagger: 0.74,
  weapon: 'lance',
});
const FEINT = attack({
  id: 'rusk_feint', windup: 1.66, active: 0.37, recover: 2.1,
  range: 3.12, arc: 2.68, lockAt: 0.66, hitDelay: 0.12, lunge: 1.24, noHit: true,
  tele: { shape: 'cone', r: 4.34, arc: 2.68 }, action: 'attack3', recoverAction: 'block',
  kind: 'slash', mult: 1.28, knockback: 7, pStagger: 1, heavy: true, weapon: 'lance',
});

interface Captain {
  camel: CamelLike | null;
  saddle: Vector3;
  body: RuskPose;
  tip: Vector3;
  grip: Vector3;
  outside: number;
  stray: CamelLike | null;
  side: number;
  pass: number;
  steps: number;
  fall: number;
  releaseX: number;
  releaseZ: number;
  flight: number;
  rise: number;
  heel: number;
  accented: boolean;
  sx: number; sz: number;
  tx: number; tz: number;
  bend: number;
  openGrace: number;
  returning: boolean;
  dust: number;
  committed: boolean;
  window: number;
  outsideT: number;
  warnCd: number;
  edging: boolean;
  mark: number;
  lane: number;
  approach: number;
  crossing: 'gate' | 'leap' | 'cross' | 'slide' | null;
}
const state = (e: Enemy): Captain => e.bs;
const memory = (e: Enemy) => e.tag === 'memory_rusk';

function mount(e: Enemy) {
  e.yaw = Math.PI / 2;
  e.altitude = 0;
  e.rootOverride = null;
  e.pose.unseat = undefined;
  riderBrain.init(e);
  const s = state(e);
  s.body = new RuskPose();
  s.tip = new Vector3();
  s.grip = new Vector3();
  s.outside = 1;
  e.lashSocket = new Vector3();
  s.window = s.lane = s.approach = s.mark = 0;
  s.outsideT = s.warnCd = 0;
  s.edging = false;
  s.crossing = null;
  s.stray = null;
  s.side = 1;
  s.steps = s.fall = s.rise = s.pass = s.heel = s.openGrace = s.dust = 0;
  s.returning = s.committed = false;
  e.saddleOpen = false;
  e.atkSpeed = 1;
  e.critChance = 0;
  e.aggroR = 16;
  e.leashR = 22;
  if (e.weak) e.weak.radius = 0.32;
}

function unhorse(e: Enemy, dx: number, dz: number, lash: boolean) {
  if (!e.mounted) return;
  const s = state(e);
  s.stray = s.camel;
  fx('rusk_fall',e.pos.x,e.pos.y+1.84,e.pos.z,1);
  // Riding shoulders are 1.04 m lower in local space than standing
  // shoulders. Carry the tack's offset and velocity through the release.
  if(s.camel) {
    e.pos.x=s.saddle.x;
    e.pos.z=s.saddle.z;
    e.groundY=G.terrain.heightAt(e.pos.x,e.pos.z);
  }
  s.rise = s.camel ? Math.max(.32, s.saddle.y - e.groundY - 1.04) : .96;
  s.flight = (1.8+Math.sqrt(1.8**2+52*s.rise))/26;
  e.pose.unseat={lean:s.body.lean,pressure:-s.body.bow/.44};
  const vx=e.vel.x,vz=e.vel.z;
  const high = lash && s.window>0;
  if(high)s.crossing='gate';
  s.fall = 0.001;
  s.releaseX=e.pos.x;
  s.releaseZ=e.pos.z;
  dismount(e, dx, dz, false);
  if (memory(e) && s.stray) s.stray.remove = true;
  e.saddleOpen = false;
  e.altitude = s.rise;
  e.pos.y=e.groundY+s.rise;
  e.kbX+=vx*.46;
  e.kbZ+=vz*.46;
  e.rootOverride = e.pos;
  e.vel.set(0, 0, 0);
  e.turnRate = 6;
  e.accel = 24;
  e.react('down', high ? 2.72 : 1.8);
  if(high)fx('rusk_break',e.pos.x,e.pos.y+.58,e.pos.z,.94);
  e.pose.beat = 'rusk_return';
  if (lash && !memory(e)) G.story?.set('rusk_unseated');
}

function steer(e: Enemy, dx: number, dz: number, gait: number) {
  const s = state(e);
  const len = Math.hypot(dx, dz) || 1;
  const yaw = yawTo(dx, dz);
  e.face(yaw, 3.4);
  e.moveDir(yaw, gait === 3 ? 11.5 : gait === 2 ? 5.5 : gait === 1 ? 2.4 : 0);
  if (!gait && s.camel) s.camel.steer(dx / len, dz / len, 0);
  else drive(e, gait);
}

function reset(e: Enemy) {
  const s = state(e);
  if (!e.mounted) {
    // A dismounted stray the player took is theirs to keep.
    if (s.stray && !s.stray.playerRiding && (s.stray as any).role === 'stray') s.stray.remove = true;
    mount(e);
  }
  const rider = state(e);
  rider.pass = 0;
  rider.returning = false;
  rider.camel?.placeAt?.(e.home.x, e.home.z, Math.PI / 2);
  e.pos.x = e.home.x;
  e.pos.z = e.home.z;
  e.yaw = Math.PI / 2;
  e.snapGround();
}

function pathZ(s: Captain, k: number) {
  return gateZ(s.sz,s,k);
}

function commit(e: Enemy, wide: boolean) {
  const s = state(e);
  s.committed = true;
  s.mark = 0;
  s.sx = e.pos.x; s.sz = e.pos.z;
  const side = s.sx < e.home.x - 3 ? 1 : s.sx > e.home.x + 3 ? -1 : Math.sign(ctx.px - e.home.x) || -1;
  s.tx = e.home.x + side * 13.5;
  s.tz = e.home.z + (wide ? 0 : clamp(ctx.pz - e.home.z, -0.42, 0.42));
  s.bend = wide ? s.side * 2.48 : 0;
  const dx=s.tx-s.sx, dz=s.tz-s.sz;
  const focus=wide?.25:1;
  e.atkYaw=yawTo(dx*focus, pathZ(s,focus)-s.sz);
  telegraph('line',s.sx,s.sz,Math.hypot(dx,dz),e.windupDur(e.atk!)-e.atkT,e.atkYaw,{
    w:GATE_HALF_WIDTH*2, pass:{tx:s.tx,tz:s.tz,bend:s.bend},
  });
}

// Wind stirs the shoulder he has already chosen. The moving streak
// ends at the outside apex before the actual charge begins.
function turnDust(e:Enemy) {
  const s=state(e);
  const k=clamp((e.actT-.32)/.56,0,1);
  const dir=Math.sign(s.tx-s.sx);
  while(s.mark<12 && s.mark/12<=k){
    const at=.05+.53*s.mark++/11;
    const x=s.sx+(s.tx-s.sx)*at;
    const z=pathZ(s,at)+1.14*s.side;
    const yaw=yawTo(dir,.62*s.side);
    fx('rusk_skid',x,G.terrain.heightAt(x,z),z,.6,yaw);
  }
}

function pass(e: Enemy, dt: number) {
  const s = state(e);
  const k = clamp((e.pos.x - s.sx) / (s.tx - s.sx), 0, 1);
  e.actT = k;
  // Lead farther through the turn as the camel gathers speed. Look
  // through the exit, so the lead does not collapse before the hind legs
  // have cleared the outside of the bend.
  const lead=4.3+(s.bend ? 8.65*clamp(k*4,0,1) : 0);
  const aim=Math.min(s.bend?1.12:1, k+lead/Math.abs(s.tx-s.sx));
  const x = s.sx + (s.tx - s.sx) * aim, z = pathZ(s, aim);
  const left = Math.abs(e.pos.x - s.tx);
  steer(e, x - e.pos.x, z - e.pos.z, left < 5.5 ? 2 : 3);
  if ((s.dust -= dt) <= 0 && e.speedH > 2.3) {
    s.dust = 0.085;
    fx('sand_puff', e.pos.x - e.fwdX * 0.8, e.pos.y, e.pos.z - e.fwdZ * 0.8, 0.72, e.yaw);
  }
  const fwd = e.tdx * e.fwdX + e.tdz * e.fwdZ;
  const across = Math.abs(e.tdx * -e.fwdZ + e.tdz * e.fwdX);
  if (!e.atkHit && fwd > -0.6 && fwd < 3.15 && across < GATE_HALF_WIDTH + ctx.pRadius &&
      Math.abs(e.tdy) < 2.3 && insideGate(s.sx,s.sz,s,ctx.px,ctx.pz,ctx.pRadius)) {
    e.atkHit = true;
    const a = e.atk!;
    e.hitPlayer(a.mult, a.kind, a.knockback, a.pStagger, e.fwdX, e.fwdZ);
  }
  if (k >= 1 || left < 2.3 || e.atkT > 4.5 || (Math.abs(e.pos.z - e.home.z) > 5.1 && left < 7)) {
    steer(e, -e.fwdX, -e.fwdZ, 0);
    e.endActive();
  }
}

// A missed lunge, recoil or dismount is never a retreat. The player has
// to leave the Red Gate deliberately. Keep an inward arc clear for re-entry.
function leftArena(e:Enemy,dt:number) {
  const s=state(e);
  const x=e.home.x-ctx.px,z=e.home.z-ctx.pz;
  const d=Math.hypot(x,z);
  s.warnCd=Math.max(0,s.warnCd-dt);
  if(d<20){s.edging=false;s.warnCd=0;}
  const outside=d>27;
  if((outside && s.outsideT===0 && s.warnCd<=0) || (!s.edging && d>22)) {
    const way=Math.abs(x)>Math.abs(z)?x<0?'west':'east':z<0?'north':'south';
    const text=outside?'Rusk leaves in 4s. Turn '+way+' for the Gate.':'Red Gate edge · turn '+way+' to stay in the duel.';
    G.events?.emit('ui:toast',{kind:'warn',text});
    s.edging=true;
    if(outside)s.warnCd=3.45;
  }
  s.outsideT=outside?s.outsideT+dt:0;
  return s.outsideT>=4.4;
}

export const ruskBrain: Brain = {
  leftArena,
  init: mount,
  idle(e) {
    if (state(e).returning || state(e).pass || !e.mounted) reset(e);
    e.act = e.mounted ? 'ride' : 'idle';
    if (e.mounted) steer(e, -1, 0, 0);
  },
  onAggro(e) {
    const s = state(e);
    if (s.returning) reset(e);
    state(e).edging=false;
    state(e).outsideT=state(e).warnCd=0;
    return true;
  },
  fight(e) {
    const s = state(e);
    if (e.mounted) {
      const dir = e.pos.x < e.home.x - 3 ? 1 : e.pos.x > e.home.x + 3 ? -1 : Math.sign(e.tdx) || -1;
      steer(e, dir, 0, 0);
      if (e.canAttack() && e.fwdX * dir > 0.9) e.startAttack(s.pass % 2 ? WIDE : STRAIGHT);
      e.act = 'ride';
      return;
    }
    e.facePlayer(5);
    if(Math.hypot(e.pos.x-e.home.x,e.pos.z-e.home.z)>19.2){
      e.moveTo(e.home.x,e.home.z,5.3,16);
      return;
    }
    if (e.canAttack() && e.tdist < 8 && Math.cos(e.tyaw - e.yaw) > 0.66) {
      const close = s.steps % 2 ? HEEL : FEINT;
      if (e.startAttack(e.tdist < 4.1 ? close : PRESS)) return;
    }
    if (e.tdist > 3.5) e.moveTo(ctx.px, ctx.pz, 6.2, 2.9);
    else e.ring(2.6, 3.4, 0.4);
  },
  attackEvent(e, a, ev) {
    const s = state(e);
    if (ev === 'windup') {
      s.heel = 0;
      s.accented=false;
      s.crossing = null;
      s.committed = false;
      if (e.mounted) {
        if (a === WIDE) s.side = ctx.pz >= e.home.z ? 1 : -1;
        s.outside = s.side * (Math.sign(e.fwdX) || 1);
        s.pass++;
      } else { s.side *= -1; s.steps++; }
    }
    if (ev === 'commit') {
      if(e.mounted)commit(e,a===WIDE);
      else {
        s.lane=e.tdx*-e.fwdZ+e.tdz*e.fwdX;
        s.approach=e.tdx*e.fwdX+e.tdz*e.fwdZ;
      }
    }
    if (ev === 'active' && e.mounted) e.ghost = true;
    if (ev === 'end') e.cooldown = 0.3;
    if (ev === 'recover') {
      if(!e.mounted && s.crossing) {
        e.recoverOverride=a.recover+.76;
        // Scuff from the forward boot as the next stride catches him.
        const x=e.pos.x+.43*e.fwdX+.29*e.fwdZ,z=e.pos.z+.43*e.fwdZ-.29*e.fwdX;
        fxDir('rusk_spent',x,e.groundY,z,e.fwdX,0,e.fwdZ);
      }
      fx('sand_puff', e.pos.x, e.pos.y, e.pos.z, e.mounted ? 1.3 : 0.58);
    }
  },
  attackTick(e, a, phase, dt) {
    const s = state(e);
    if (e.mounted) {
      if (phase === 1) {
        const yaw = s.committed ? e.atkYaw : e.yaw;
        if(a===WIDE && s.committed)turnDust(e);
        steer(e, -Math.sin(yaw), -Math.cos(yaw), 0);
      } else if (phase === 2) pass(e, dt);
      else {
        const x = e.home.x - e.pos.x, z = e.home.z - e.pos.z;
        steer(e, x, z, 0);
      }
      return;
    }
    if (phase === 1) {
      if ((s.heel === 0 && e.atkT >= 0.22) || (s.heel === 1 && e.atkT >= 0.61)) {
        s.heel++;
        G.audio?.play('camel_step', { x: e.pos.x, y: e.pos.y, z: e.pos.z, vol: 0.6, pitch: 1.24 });
        fx('sand_puff', e.pos.x + 0.35 * e.fwdX, e.pos.y, e.pos.z + 0.35 * e.fwdZ, 0.38);
      }
      if (a === FEINT && e.actT > 0.27 && e.actT < 0.59) {
        const recoil = Math.sin((e.actT - 0.27) / 0.32 * Math.PI * 2);
        e.moveDir(e.tyaw, recoil * 2.8);
      }
    } else if (phase === 2 && !e.atkHit && e.atkT >= a.hitDelay!) {
      if (a === PRESS && e.atkT + dt < a.active && e.tdist > 3) return;
      e.atkHit = true;
      // Play under the crosscut, over the low thrust, or cross the lane
      // he committed to. Retreat and a normal dodge still work.
      const forward=e.tdx*e.fwdX+e.tdz*e.fwdZ;
      const across=e.tdx*-e.fwdZ+e.tdz*e.fwdX;
      const close=e.tdist<a.range+e.radius+ctx.pRadius && forward>.1;
      if(a===HEEL && ctx.pAir>.84 && e.tdy>.68) {
        if(close && e.facingPlayer(a.arc))s.crossing='leap';
        return;
      }
      if(a===FEINT && G.motor?.state==='slide' && e.tdy<.4) {
        if(close && e.facingPlayer(a.arc))s.crossing='slide';
        return;
      }
      if(a===PRESS && Math.abs(across)>1.3+ctx.pRadius) {
        if(Math.abs(across)<3.65 && Math.abs(s.lane)<1.31 && s.approach>3.4 &&
            forward>-.96 && forward<3.2 && Math.abs(e.tdy)<1.56)s.crossing='cross';
        return;
      }
      e.meleeCheck(a);
    }
  },
  tick(e, dt) {
    const s = state(e);
    if (e.mode === 'return') {
      s.returning = true;
      if (e.mounted) steer(e, e.home.x - e.pos.x, e.home.z - e.pos.z, e.returnT < 4 ? 2 : 1);
    }
    if (e.mounted) riderBrain.tick?.(e, dt);
    if (s.fall > 0) {
      s.fall += dt;
      e.altitude = Math.max(0, s.rise + 1.8 * s.fall - 13 * s.fall * s.fall);
      if (e.altitude === 0) {
        e.rootOverride = null;
        // The last pull and the pass both carried him. Scatter
        // from the actual landing along that combined displacement.
        const dx=e.pos.x-s.releaseX,dz=e.pos.z-s.releaseZ;
        const run=Math.hypot(dx,dz);
        const speed=Math.min(1.18,Math.max(.68,(26*s.fall-1.8)/8));
        s.fall = 0;
        fxDir('rusk_land', e.pos.x, e.groundY, e.pos.z,
          run>.01?dx/run:e.fwdX,0,run>.01?dz/run:e.fwdZ,speed);
        G.audio?.play('hit_armor', { x: e.pos.x, y: e.pos.y, z: e.pos.z, pitch: 0.72, vol: 0.83 });
      }
    }
    if(e.pose.unseat){
      // Both pulls hit the sand at actionT=.35. The better angle adds
      // time on the ground. It must not slow the fall or the recovery.
      if(e.reactA==='down') {
        e.act='down';
        e.actT=e.reactT<s.flight ? .35*e.reactT/s.flight :
          .35+.65*clamp((e.reactT-s.flight)/(e.reactDur-s.flight),0,1);
      } else if(e.act!=='getup' && e.act!=='down') e.pose.unseat=undefined;
    }
    const passing = e.mounted && e.atkPh === 2;
    const level = Math.abs(e.tdy) < 2.4;
    const past = passing && (e.tdx * e.fwdX + e.tdz * e.fwdZ < 0.9 || !level);
    const high=passing && ctx.pAir>2.16 && e.tdy>1.76 && e.tdx*e.fwdX+e.tdz*e.fwdZ>1;
    s.window=high ? .36 : Math.max(0,s.window-dt);
    e.saddleOpen = e.mounted && (past || high || e.atkPh === 3);
    s.openGrace = e.saddleOpen ? 0.31 : Math.max(0, s.openGrace - dt);
    e.pose.beat = e.atk?.id ?? (e.mounted ? undefined : 'rusk_return');
    e.pose.side = e.mounted ? s.outside : s.side;
    const a=e.atk;
    const duration=!a?1:e.atkPh===1?e.windupDur(a):e.atkPh===2?a.active:
      Number.isNaN(e.recoverOverride)?a.recover:e.recoverOverride;
    gesture(e.pose,e.atkPh,e.atkPh===2 && e.mounted ? (e.atkT>0?e.actT:0) : e.atkT/duration);
    e.pose.overreach = e.atkPh === 3 && !e.mounted && !!s.crossing;
    e.pose.opening = e.mounted ? +e.saddleOpen : +(e.atkPh === 3 || !!e.reactA);
    e.weakOpen = !!e.pose.opening;
  },
  posed(e) {
    const s=state(e), pose=s.body.solve(e.pose);
    toWorld(s.tip,pose.tip,e.root.position,e.yaw);
    toWorld(s.grip,pose.grip,e.root.position,e.yaw);
    // Two footsteps, then the real accent at the hand or heel. Use
    // the moving joints from this frame, including on a short tick.
    if(e.atkPh===1 && !e.mounted && s.heel===2 && !s.accented) {
      if(e.atk===FEINT && e.actT>=RUSK_HIGH) {
        s.accented=true;
        fxDir('rusk_snap',s.grip.x,s.grip.y,s.grip.z,-e.fwdZ,0,e.fwdX);
      } else if(e.atk===HEEL && e.actT>=RUSK_LOW) {
        s.accented=true;
        fxDir('rusk_stamp',e.pos.x+.29*(e.fwdX+e.fwdZ),e.groundY,e.pos.z+.29*(e.fwdZ-e.fwdX),
          e.fwdX,0,e.fwdZ);
      }
    }
    if(e.mounted || s.fall>0) {
      toWorld(e.lashSocket!,pose.shoulderR,e.root.position,e.yaw);
    }else e.lashSocket=undefined;
    if(e.weak?.active)toWorld(e.weak.center,pose.weak,e.root.position,e.yaw);
  },
  onWhip(e, p) {
    if (!e.mounted || state(e).openGrace <= 0) return false;
    const x = p.pos.x - e.pos.x, z = p.pos.z - e.pos.z;
    const d = Math.max(0.1, Math.hypot(x, z));
    unhorse(e, x / d, z / d, true);
    return true;
  },
  onMountLost(e) { unhorse(e, e.fwdX, e.fwdZ, false); },
  modifyHit(e, hit, res) {
    if(!e.mounted && e.pose.opening && state(e).crossing)res.dealt*=1.32;
    if (!e.pose.opening && !(e.mounted && hit.attacker && hit.attacker.pos.y > e.pos.y + 2.1)) {
      res.dealt *= e.mounted ? 0.34 : 0.57;
      res.blocked = true;
    }
  },
  onStagger() { return true; },
  onDeath(e, hit) {
    const s = state(e);
    if (memory(e) && s.camel) s.camel.remove = true;
    riderBrain.onDeath?.(e, hit);
  },
};
