// Crawlers: Sand Skitterer (sleeps under loose sand, erupts to ambush), Glassling (skittering
// glass, splits when Prism), Torspawn (curled rock that gets up; slams; Heartstone explodes).

import { G } from '../../core/g';
import type { Wake } from '../../combat/wakes';
import type { AttackDef, Brain, Enemy } from '../enemy';
import { inView, WRECK } from '../director';
import { addHazard } from '../hazards';
import { ctx, fx, rnd, telegraph, warnCut } from '../util';
import { wreckTravel } from '../wreck';
import { attack, disengage, engage, looseSand, reachOf, spawnNear } from './common';

const BITE = attack({
  id: 'bite', windup: 0.45, active: 0.18, recover: 0.55, range: 0.9, arc: 1.6, mult: 1, kind: 'slash',
  knockback: 2, pStagger: 0.3, lunge: 1.0, weapon: 'bite',
});
const POUNCE = attack({
  id: 'pounce', windup: 0.5, active: 0.45, recover: 0.75, action: 'leap', range: 0.8, arc: 2.2, mult: 1.15,
  kind: 'slash', knockback: 4, pStagger: 0.6, lunge: 5.0, hitDelay: 0.2, weapon: 'pounce', lockAt: 0.6,
});
// The first clear run at the wreck teaches the same line the player
// will meet in the Erg. There is room to jump, sidestep or interrupt.
const AXLE = attack({
  id: 'axle_cut', windup: 1.01, lockAt: .38, active: .57, action: 'leap', recover: 1.14,
  noHit: true, mult: 1, kind: 'slash', knockback: 2, pStagger: .3, weapon: 'pounce',
});
const RUN = 5.5;

function openingLine(e: Enemy, range: number) {
  const x=ctx.px-e.pos.x, z=ctx.pz-e.pos.z, d=Math.hypot(x,z);
  return d>3.55 && d<=range && Math.abs(e.pos.y-ctx.py)<1.35 && inView(e) &&
    wreckTravel(e.pos.x,e.pos.z,ctx.px,ctx.pz,e.radius)>=1-.32/d;
}
/** Burst out of the sand under / beside the player. */
const AMBUSH = attack({
  id: 'ambush', windup: 0.55, active: 0.3, recover: 0.6, windupAction: 'burrow', action: 'emerge', range: 0,
  arc: 0, circle: { r: 1.5, off: 0 }, tele: { shape: 'circle', r: 1.5 }, lockAt: 0.05, mult: 1.1, kind: 'slash',
  knockback: 5, pStagger: 0.7, weapon: 'emerge', heavy: true,
});
/** Gilded Skitterer: a fan of kicked sand. */
const SANDKICK = attack({
  id: 'sandkick', windup: 0.5, active: 0.2, recover: 0.5, action: 'attack2', range: 3.4, arc: 1.0, mult: 0.45,
  kind: 'blunt', knockback: 1, pStagger: 0.25, tele: { shape: 'cone', r: 4, arc: 1.0 }, lockAt: 0.3, weapon: 'kick',
});
const HEADBUTT = attack({
  id: 'headbutt', windup: 0.5, active: 0.2, recover: 0.6, range: 1.0, arc: 1.4, mult: 1, kind: 'blunt',
  knockback: 4, pStagger: 0.5, lunge: 1.2, weapon: 'headbutt',
});
const ROCKSLAM = attack({
  id: 'rockslam', windup: 0.7, active: 0.2, recover: 0.85, action: 'slam', range: 0, arc: 0,
  circle: { r: 2.1, off: 0.9 }, tele: { shape: 'circle', r: 2.1, off: 0.9 }, mult: 1.25, kind: 'crush',
  knockback: 6, pStagger: 0.9, heavy: true, weapon: 'slam',
});

interface S {
  under: boolean;
  sleeper: boolean;
  waitT: number;
  emergeRate: number;
  cut?: Wake | null;
  tried?: boolean;
  touched?: boolean;
}

function st(e: Enemy): S {
  return e.bs as S;
}

const isSkitter = (e: Enemy) => e.baseId === 'skitter';
const isTor = (e: Enemy) => e.baseId === 'torspawn';

function surface(e: Enemy, dur = 0.5): void {
  const s = st(e);
  if (!s.under) return;
  s.under = false;
  s.emergeRate = 1 / dur;
  e.startBusy('emerge', 'emerge', dur);
  fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 0.8);
}

function goUnder(e: Enemy): void {
  const s = st(e);
  if (s.under || !looseSand(e.pos.x, e.pos.z)) return;
  s.under = true;
  s.emergeRate = 1 / 0.5;
  e.startBusy('burrow', 'burrow', 0.6);
  fx('sand_puff', e.pos.x, e.groundY, e.pos.z, 0.8);
}

export const crawlerBrain: Brain = {
  init(e) {
    const s: S = { under: false, sleeper: false, waitT: 0, emergeRate: 2 };
    e.bs = s;
    e.accel = 30;
    e.turnRate = 9;
    e.maxStepUp = 1.0;
    if (isSkitter(e)) {
      s.sleeper = e.tag !== WRECK && (rnd() < 0.75 || e.isElite);
      if (s.sleeper && looseSand(e.pos.x, e.pos.z)) {
        s.under = true;
        e.buried = 1;
        e.targetable = false;
      }
      e.ambushMul = 0.75;
    }
    if (isTor(e)) e.accel = 14;
  },

  idle(e, dt) {
    const s = st(e);
    if (e.tag === WRECK) {
      e.stop();
      e.act = 'work';
      e.actT = (e.sinceAggro * 0.8 + e.id * 0.29) % 1;
      return;
    }
    if (isTor(e)) {
      e.act = 'sit';
      e.stop();
      return;
    }
    if (s.under) {
      e.stop();
      return;
    }
    e.wander(isSkitter(e) ? 6 : 9, e.stats.walk * 0.6, 2, 6);
    // Sleepers that surfaced (after a fight) dig back in once home.
    if (s.sleeper && e.speedH < 0.1 && rnd() < dt * 0.2) goUnder(e);
  },

  onAggro(e) {
    const s = st(e);
    if (isTor(e)) {
      e.startBusy('alert', 'getup', 0.8);
      fx('stone_chips', e.pos.x, e.groundY + 0.4, e.pos.z, 0.8);
      return true;
    }
    if (e.tag===WRECK && G.wakes) {
      // Give the skitter with a clear run the first turn. Leave the nearby
      // ones braced at the axle while the others look for a way round.
      const close = Math.hypot(ctx.px-e.pos.x,ctx.pz-e.pos.z) < 3.55;
      e.startBusy('alert','alert',openingLine(e,8.3) ? .46 : close ? .74 : 1.02);
      return true;
    }
    // Buried skitters skip the alert: the first you see of them is the sand bursting.
    return s.under;
  },

  fight(e, dt) {
    const s = st(e);
    const run = e.stats.run;
    if (s.under) {
      const r = engage(e, 'melee', 2.0, run * 1.1, dt, 4);
      if (r === 'ready') {
        e.startAttack(AMBUSH);
        return;
      }
      if (r === 'wait') {
        e.ring(4.5, run * 0.8, 0.4);
        s.waitT += dt;
        if (s.waitT > 1.4 || e.blockedT > 0) {
          s.waitT = 0;
          surface(e);
        }
      } else if (e.blockedT > 0) {
        s.waitT += dt;
        if (s.waitT > 0.5) {
          s.waitT = 0;
          disengage(e);
          surface(e);
        }
      } else s.waitT = 0;
      return;
    }
    const tor = isTor(e);
    const main = tor ? HEADBUTT : BITE;
    // Walk round the cart before signalling a bite. A pounce needs room
    // for the whole body. The jaws alone can reach a player beside the rail.
    const reach = reachOf(e, main);
    const clear = e.tag !== WRECK ||
      wreckTravel(e.pos.x,e.pos.z,ctx.px,ctx.pz,e.tdist > reach ? e.radius : .23) === 1;
    if (e.tag === WRECK && !s.tried && G.wakes && e.canAttack() &&
        openingLine(e,RUN) && e.startAttack(AXLE)) return;
    if (e.tag !== WRECK && !tor && !e.token && e.canAttack() && e.tdist > 3.5 && e.tdist < 7 && rnd() < dt * 0.8) {
      if (e.startAttack(POUNCE)) return;
    }
    const r = engage(e, 'melee', clear ? reach : -1, run, dt);
    if (r === 'ready') {
      let a: AttackDef = main;
      if (tor && rnd() < 0.45) a = ROCKSLAM;
      else if (e.rare && isSkitter(e) && rnd() < 0.35) a = SANDKICK;
      e.startAttack(a);
      s.waitT = 0;
      return;
    }
    if (r === 'wait') {
      e.ring(3.2 + (e.id % 3) * 0.6, e.stats.walk, 0.5);
      s.waitT += dt;
      // Skitters get bored circling and dig in to come up somewhere else.
      if (e.tag !== WRECK && isSkitter(e) && s.waitT > 3.5 && rnd() < dt && looseSand(e.pos.x, e.pos.z)) {
        s.waitT = 0;
        goUnder(e);
      }
    }
  },

  attackEvent(e, a, ev) {
    const s = st(e);
    if (a === AXLE) {
      if (ev === 'commit') {
        const x = e.pos.x, z = e.pos.z;
        const span = wreckTravel(x,z,x-Math.sin(e.atkYaw)*RUN,z-Math.cos(e.atkYaw)*RUN,e.radius);
        s.touched = false;
        s.cut = G.wakes.prepare({
          source:e.id, kind:'shallow', x, z, yaw:e.atkYaw, length:RUN*span, speed:RUN/a.active,
          width:1.32, height:.38, linger:1.9, onContact(){ s.touched=true; },
        });
        warnCut(s.cut ?? null,e.windupDur(a)-e.atkT);
      } else if (ev === 'active') {
        s.tried = true;
        s.cut = G.wakes.launch(s.cut ?? null);
        e.ghost = true;
        fx('sand_puff',e.pos.x,e.groundY,e.pos.z,.71);
      } else if (ev === 'interrupt' || ev === 'recover') {
        if (ev === 'interrupt' && s.cut) G.events.emit('fx:cutInterrupted',{id:s.cut.id});
        s.cut?.dispose();
        s.cut = null;
        e.vel.x = e.vel.z = 0;
      }
      return;
    }
    if (a === AMBUSH && ev === 'active') {
      s.under = false;
      s.emergeRate = 1 / 0.25;
      fx('sand_burst', e.pos.x, e.groundY, e.pos.z, 1.1);
    }
    if (a === SANDKICK && ev === 'active') {
      fx('sand_burst', e.pos.x + e.fwdX * 2, e.groundY + 0.6, e.pos.z + e.fwdZ * 2, 0.7, e.yaw);
    }
    if (a === ROCKSLAM && ev === 'active') fx('stone_chips', e.atkX, e.groundY, e.atkZ, 1);
    if (a === POUNCE && ev === 'active') {
      fx('sand_puff', e.pos.x, e.groundY, e.pos.z, 0.6);
      if (isSkitter(e)) G.wakes?.cut({
        source: e.id, kind: 'shallow', x: e.pos.x, z: e.pos.z, yaw: e.atkYaw,
        length: a.lunge!, speed: a.lunge! * e.atkSpeed / a.active, width: 1.5, height: 0.24, linger: 1.6,
      });
    }
  },

  attackTick(e, a, phase, dt) {
    if (a !== AXLE || phase !== 2) return;
    const s=st(e), w=s.cut;
    if (!w) { e.endActive(); return; }
    if (s.touched) {
      s.touched=false;
      if (wreckTravel(e.pos.x,e.pos.z,ctx.px,ctx.pz,.14)===1)
        e.hitPlayer(a.mult,a.kind,a.knockback,a.pStagger,w.dx,w.dz);
    }
    const speed=(w.tip-w.previous)/dt;
    e.moveDir(e.atkYaw,speed);
    e.vel.x=e.wantX;
    e.vel.z=e.wantZ;
    if(w.tip>=w.length) e.endActive();
  },

  tick(e, dt) {
    const s = st(e);
    if (e.tag===WRECK) e.pose.beat=e.atk?.id;
    const target = s.under ? 1 : 0;
    const rate = s.emergeRate * dt;
    e.buried = e.buried < target ? Math.min(target, e.buried + rate) : Math.max(target, e.buried - rate);
    e.targetable = e.buried < 0.5;
    // Belly is only open when it rears up or is flipped.
    const act = e.act;
    e.weakOpen = act === 'leap' || act === 'stagger' || act === 'down' || act === 'emerge' || act === 'getup';
  },

  onStagger(e) {
    // A buried skitter that gets hit (ground pound, explosion) is thrown out of the sand.
    const s = st(e);
    if (s.under) {
      s.under = false;
      s.emergeRate = 4;
    }
    return false;
  },

  onWhip(e, puller) {
    const s = st(e);
    if (s.under) {
      s.under = false;
      s.emergeRate = 5;
    }
    void puller;
    return false;
  },

  onDeath(e) {
    const kind = e.baseId === 'glassling' ? 'glass_shards' : isTor(e) ? 'stone_chips' : 'chitin';
    fx(kind, e.pos.x, e.groundY + e.height * 0.5, e.pos.z, e.isElite ? 2 : 1);
    // Prism Glassling: splits into two smaller ones.
    if (e.baseId === 'glassling' && e.rare && !e.summoned) {
      spawnNear('glassling', 2, e.pos.x, e.pos.z, 1.5, e, 0.7);
    }
    // Heartstone Torspawn: shrapnel burst after a beat.
    if (isTor(e) && e.rare) {
      telegraph('circle', e.pos.x, e.pos.z, 3.6, 0.9);
      addHazard({ shape: 'circle', x: e.pos.x, z: e.pos.z, r: 3.6, delay: 0.9, life: 0, src: e, mult: 1.3, kind: 'crush', knockback: 9, stagger: 1.1, fxKind: 'explosion' });
    }
  },
};
