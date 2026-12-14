// Hounds (Dust Jackal): a pack that circles the player, spreads round to the flanks and the back,
// and sends one or two in at a time with a committed leaping bite. The Pale Howler (and
// Marrowjaw) howls on aggro: the pack speeds up and two more answer.

import { G } from '../../core/g';
import { segClosest } from '../../core/math';
import type { Combat } from '../../combat/combat';
import { RIBS } from '../huntSites';
import type { Brain, Enemy } from '../enemy';
import { ctx, enemies, fx, rnd } from '../util';
import { attack, disengage, engage, reachOf, spawnNear } from './common';

const LEAP = attack({
  id: 'leap', windup: 0.45, active: 0.38, recover: 0.5, windupAction: 'windup', action: 'leap', range: 0.8,
  arc: 1.8, mult: 1, kind: 'slash', knockback: 3, pStagger: 0.45, lunge: 4.6, hitDelay: 0.1, lockAt: 0.7,
  weapon: 'leap',
});
const POUNCE = attack({
  ...LEAP, id: 'pack_pounce', windup: 1.34, lockAt: 0.42, active: 0.59, recover: 1.32,
  lunge: 6.2, hitDelay: 0.13, mult: 1.22, knockback: 6, tele: { shape: 'line', r: 7.5, w: 2.35 },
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
  side: number;
  callCD: number;
  caller?: Enemy;
  answer?: Enemy;
  answered?: boolean;
  listeners?: Enemy[];
  dispose?: () => void;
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

const inGrave = (x: number, z: number) => Math.abs(x + 206) < 21 && Math.abs(z + 206) < 21;

function divided(e: Enemy) {
  if (!inGrave(e.pos.x, e.pos.z)) return;
  for (const p of RIBS) {
    const q = segClosest(p.x, p.z, e.pos.x, e.pos.z, ctx.px, ctx.pz);
    if (q.d < p.r + e.radius * 0.44) return p;
  }
}

function scatter(e: Enemy) {
  const s = st(e);
  for (const h of s.listeners ?? []) if (h.alive) h.despawn();
  s.listeners = s.answer = undefined;
}

function howl(e: Enemy) {
  const s = st(e);
  s.howled = true;
  // Pick the clear flank once. Going round a rib during the howl can
  // spoil that line without silently handing the lunge to the other dog.
  s.answer=undefined;
  for(const h of s.listeners??[]) {
    if(!h.alive || h.mode!=='combat' || h.atk || h.reactA || divided(h))continue;
    if(!s.answer || st(h).side===s.side)s.answer=h;
  }
  s.answered=false;
  s.callCD = e.isElite ? 9.1 : 14;
  disengage(e);
  e.startBusy('howl', 'taunt', e.isElite ? 2.15 : 1.62);
  e.stop();
  e.facePlayer();
  G.audio?.play('jackal_growl', { x: e.pos.x, y: e.pos.y, z: e.pos.z, pitch: 0.74, vol: 0.84 });
}

function cutShort(e: Enemy) {
  if (e.busy !== 'howl') return false;
  st(e).answer=undefined;
  e.react('down', e.isElite ? 2.7 : 1.65);
  e.exposedT = e.isElite ? 3.35 : 1.7;
  for (const h of st(e).listeners ?? []) {
    if (!h.alive) continue;
    h.react('stagger', 0.7);
    disengage(h);
    st(h).backoff = 2.6;
  }
  fx('sand_puff', e.pos.x, e.groundY, e.pos.z, 0.8);
  return true;
}

export const houndBrain: Brain = {
  init(e) {
    const s: S = { leader: null, leaderT: 0, index: 0, size: 1, howled: false, backoff: 0, side: 1, callCD: 0 };
    e.bs = s;
    e.accel = 26;
    e.turnRate = 9;
    e.maxStepUp = 1.0;
    if (e.isElite || e.rare) {
      const grip = (G.combat as Combat | undefined)?.addAnchor?.({
        id: 'throat_' + e.id, label: 'Silence', pos: e.weak!.center,
        available: () => e.alive && e.busy === 'howl' && e.weak!.active,
        catch: () => cutShort(e),
      });
      s.dispose = () => { grip?.(); scatter(e); };
      if (e.isElite) {
        e.atkSpeed = 1;
        e.weak!.radius = 0.43;
      }
    }
  },

  blocked(e, x, z) {
    return inGrave(x, z) && RIBS.some(p => (x-p.x)**2 + (z-p.z)**2 < (p.r + e.radius * 0.59)**2);
  },

  idle(e, dt) {
    if (e.isElite) {
      const s = st(e);
      if (s.listeners) scatter(e);
      e.stop();
      e.act = 'work';
      e.actT = ((G.time?.now ?? 0) / 3) % 1;
      return;
    }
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
    if (e.isElite) {
      // The pack emerges from opposite sides. A rib between any pair and the
      // player turns the call into a long, interruptible answer.
      scatter(e);
      s.listeners = [];
      s.side = e.tdx < 0 ? -1 : 1;
      s.callCD = 0.5;
      for (const side of [-1,1]) {
        const h: Enemy | undefined = G.spawner?.spawnGroup('jackal',1,e.home.x+side*5.6,e.home.z+2,0,{
          level: e.level, aggro: true, packId: e.packId, summoned: true,
        })?.[0];
        if (!h) continue;
        s.listeners.push(h);
        st(h).caller = e;
        st(h).side = side;
        h.cooldown = side === s.side ? 0.96 : 2.36;
      }
      e.cooldown = 2;
      e.startBusy('alert','alert',0.76);
      return true;
    }
    if (e.rare && !s.howled) {
      howl(e);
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
    if (!e.summoned && !e.isElite) spawnNear('jackal', 2, e.pos.x - e.fwdX * 10, e.pos.z - e.fwdZ * 10, 4, e);
    if (e.isElite) {
      const s=st(e);
      e.cooldown = 0;
      if(s.answer?.alive) {
        e.cooldown=.6;
        for(const h of s.listeners??[])if(h.alive){
          h.cooldown=h===s.answer ? 0 : Math.max(h.cooldown,1.1);
        }
      }
      s.answer=undefined;
      s.side *= -1;
    }
    fx('dust_ring', e.pos.x, e.groundY, e.pos.z, 1);
  },

  fight(e, dt) {
    const s = st(e);
    if ((s.leaderT -= dt) <= 0) refreshPack(e);
    const bone = divided(e);
    if (e.isElite && s.callCD <= 0 && (bone || s.listeners?.some(h => h.alive && divided(h)) || s.callCD <= -3.6)) {
      howl(e);
      return;
    }
    if (bone) {
      // Contour the rib on the chosen side. Never lunge through solid ivory.
      disengage(e);
      const a = Math.atan2(e.pos.x - bone.x, e.pos.z - bone.z) + s.side * 1.18;
      e.moveTo(bone.x + Math.sin(a)*(bone.r+2.1), bone.z + Math.cos(a)*(bone.r+2.1), e.stats.run * 0.63);
      e.facePlayer();
      return;
    }
    if (s.backoff > 0) {
      s.backoff -= dt;
      // Peel away after a bite before circling back in.
      const ax = e.pos.x - ctx.px, az = e.pos.z - ctx.pz;
      const d = Math.hypot(ax, az) || 1;
      e.moveTo(ctx.px + (ax / d) * 7, ctx.pz + (az / d) * 7, e.stats.run * 0.8, 1);
      return;
    }
    if(s.caller?.busy==='howl' && st(s.caller).answer===e) {
      // Gather beside the caller, facing into the opening. Keep a
      // visible separation between the throat and the answering head.
      disengage(e);
      const a=s.caller;
      const dx=e.pos.x-a.pos.x,dz=e.pos.z-a.pos.z;
      const rx=Math.cos(a.yaw),rz=-Math.sin(a.yaw);
      const flank=(dx*rx+dz*rz<0?-1:1)*2.56;
      const x=a.pos.x+a.fwdX*2.6+rx*flank,z=a.pos.z+a.fwdZ*2.6+rz*flank;
      e.moveTo(x,z,e.stats.run*.83,.61);
      e.facePlayer(7);
      return;
    }
    if (s.caller && (s.caller.busy === 'howl' || e.cooldown > 0)) {
      disengage(e);
      e.ring(6.5, e.stats.run * 0.85, 0, ctx.yaw + s.side * 1.85);
      return;
    }
    const close = e.tdist < reachOf(e, SNAP) + 0.2;
    const r = engage(e, 'melee', close ? reachOf(e, SNAP) + 0.3 : 5.2, e.stats.run, dt, 3);
    if (r === 'ready') {
      e.startAttack(e.tdist < 2.6 ? SNAP : e.isElite ? POUNCE : LEAP);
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

  tick(e, dt) {
    const s = st(e);
    if(s.caller) {
      const a=s.caller;
      const listening=a.busy==='howl' && st(a).answer===e && !e.atk && !e.reactA && !divided(e);
      e.pose.beat=listening?'pack_answer':undefined;
      e.pose.opening=listening?Math.min(1,a.busyT/a.busyDur):0;
      if(listening && !st(a).answered && a.busyT>=1.19){
        st(a).answered=true;
        G.audio?.play('jackal_growl',{x:e.pos.x,y:e.pos.y,z:e.pos.z,pitch:1.34,vol:.94});
        fx('sand_puff',e.pos.x+e.fwdX*.28,e.groundY,e.pos.z+e.fwdZ*.28,.67);
      }
    }
    if (!e.isElite && !e.rare) return;
    if (e.mode === 'return' && s.listeners) scatter(e);
    s.callCD -= dt;
    const swelling = e.busy === 'howl';
    e.weakOpen = swelling || e.exposedT > 0 || e.atkPh === 3;
    e.pose.beat = swelling ? 'pack_call' : e.atk?.id;
    const h=s.answer;
    e.pose.side = swelling && h?.alive
      ? Math.sign((h.pos.x-e.pos.x)*Math.cos(e.yaw)-(h.pos.z-e.pos.z)*Math.sin(e.yaw)) : 0;
    e.pose.opening = swelling ? Math.min(1, e.busyT * 2.2) : +e.weakOpen;
    if (swelling) e.facePlayer(3);
  },

  posed(e) {
    if (!e.weak?.active || e.busy !== 'howl') return;
    const w = e.weak.center;
    if (!e.visual?.point('throat', w)) {
      const r = e.radius * 0.79;
      w.set(e.pos.x + e.fwdX*r, e.pos.y + e.height*0.92, e.pos.z + e.fwdZ*r);
    }
  },

  onStagger(e) { return cutShort(e); },
  onWhip(e) { return cutShort(e); },
  onHurt(e, hit, res) {
    if (res.weak || hit.kind === 'whip') cutShort(e);
  },
  modifyHit(e, hit, res) {
    if (e.exposedT > 0) { res.dealt *= 1.46; res.weak = true; }
  },

  onDeath(e) {
    scatter(e);
    fx('blood', e.pos.x, e.groundY + 0.5, e.pos.z, e.isElite ? 1.6 : 0.8);
  },
};
