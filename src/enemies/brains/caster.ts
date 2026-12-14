// Caster (Echo): a floating construct of sound in the Undercroft. Keeps a middle distance and
// alternates two tells: a volley of three slow PULSES (projectiles; 'cast' + glow) and a RING of
// sound that expands from it along the floor (circle decal; jump it or be outside it). The
// Discord's ring reverses, then expands again.

import { G } from '../../core/g';
import type { Brain, Enemy } from '../enemy';
import { addHazard } from '../hazards';
import { fireAt } from '../shots';
import { tryToken } from '../tokens';
import { ctx, fx, rnd, rndRange, telegraph } from '../util';
import { attack } from './common';

const PULSES = attack({
  id: 'pulses', windup: 0.7, active: 0.6, recover: 0.6, windupAction: 'cast', action: 'shoot', recoverAction: 'hover',
  token: 'ranged', range: 0, arc: 0, mult: 0.5, kind: 'shock', knockback: 2, pStagger: 0.3, noHit: true, track: 3,
  lockAt: 0.9, weapon: 'echo_pulse',
});
const REACH = 7.5, BAND = .7;
const RING = attack({
  id: 'ring', windup: 0.85, active: 1.0, recover: 0.8, windupAction: 'cast', action: 'cast', recoverAction: 'hover',
  token: 'ranged', range: 0, arc: 0, mult: 1.0, kind: 'shock', knockback: 6, pStagger: 0.8, noHit: true,
  lockAt: 0.05, heavy: true, weapon: 'echo_ring',
});

interface S {
  fired: number;
  bob: number;
  side: number;
  cx: number; cz: number; floor?: number;
}

export const casterBrain: Brain = {
  init(e) {
    e.bs = { cx:0, cz:0, fired: 0, bob: rnd() * 6, side: rnd() < 0.5 ? 1 : -1 } as S;
    e.altitude = 1.3;
    e.accel = 6;
    e.turnRate = 3;
    e.power = 0.4;
  },

  idle(e) {
    e.wander(3, e.stats.walk * 0.4, 2, 5);
  },

  fight(e, dt) {
    const s = e.bs as S;
    const d = e.tdist;
    if (e.canAttack() && d < e.stats.attackRange && tryToken(e, 'ranged')) {
      if (e.startAttack(d < 6 || rnd() < 0.35 ? RING : PULSES)) return;
    }
    // Hold 9..16 m, sliding sideways.
    const want = d < 9 ? 12 : d > 16 ? 12 : d;
    const ax = e.pos.x - ctx.px, az = e.pos.z - ctx.pz;
    const l = Math.hypot(ax, az) || 1;
    const ang = Math.atan2(ax, az) + s.side * 0.25;
    e.moveTo(ctx.px + Math.sin(ang) * want, ctx.pz + Math.cos(ang) * want, e.stats.walk, 1.5);
    e.facePlayer(3);
    if (e.blockedT > 0 && rnd() < dt * 3) s.side = -s.side;
    void l;
  },

  attackEvent(e, a, ev) {
    const s = e.bs as S;
    if (a === PULSES && ev === 'active') s.fired = 0;
    if (a === RING && ev === 'commit') {
      // The note sticks to this floor, even if a whip moves the caster.
      s.cx=e.pos.x;
      s.cz=e.pos.z;
      s.floor=e.groundMode==='ray'?e.groundY:undefined;
      telegraph('circle',s.cx,s.cz,REACH+BAND,e.windupDur(a)-e.atkT,undefined,
        {sound:{reverse:e.rare,floor:s.floor}});
    }
    if (a === RING && ev === 'active') {
      addHazard({ shape: 'ring', x: s.cx, z: s.cz, floor:s.floor, r: REACH, w: BAND, delay: 0, life: e.rare ? 1.6 : 0.9, src: e, mult: a.mult, kind: 'shock', knockback: 6, stagger: 0.8, fxKind: 'spark', reverse: e.rare, jumpable: true });
      G.events?.emit('combat:shoot', { attacker: e, weapon: 'echo_ring' });
    }
  },

  attackTick(e, a, phase, dt) {
    const s = e.bs as S;
    e.glow = phase === 1 ? e.actT : 0.4;
    if (a === PULSES && phase === 2) {
      // Three pulses at 0, 0.2, 0.4 s, each aimed fresh (slow enough to strafe).
      const due = Math.floor(e.atkT / 0.2) + 1;
      while (s.fired < Math.min(3, due)) {
        s.fired++;
        const sx = e.pos.x + e.fwdX * 0.6, sy = e.pos.y + e.height * 0.6, sz = e.pos.z + e.fwdZ * 0.6;
        fireAt(e, sx, sy, sz, ctx.px + rndRange(-0.6, 0.6), ctx.py + 1.0, ctx.pz + rndRange(-0.6, 0.6), {
          kind: 'echo_pulse', speed: 15, gravity: 0, mult: a.mult, dmgKind: 'shock', knockback: 2, stagger: 0.3, radius: 0.3, life: 2.5,
        });
        G.events?.emit('combat:shoot', { attacker: e, weapon: 'echo_pulse' });
        fx('signal', sx, sy, sz, 0.5);
      }
    }
    void dt;
  },

  tick(e, dt) {
    const s = e.bs as S;
    // Both attacks wind up with 'cast'. The body has to tell them apart
    // before the ring reaches the floor or the three pulses leave.
    e.pose.beat = e.atk===RING?'echo_ring':e.atk===PULSES?'echo_pulses':undefined;
    e.pose.opening = e.atkPh===1 ? e.actT : e.atkPh===2 ? 1 : 0;
    e.pose.side = e.rare ? -1 : 1;
    s.bob += dt;
    e.altitude = 1.3 + Math.sin(s.bob * 1.7) * 0.15;
    if (!e.atk) e.glow = e.mode === 'combat' ? 0.35 : 0.15;
  },

  onWhip(e, puller) {
    // Light: yanked, and the hum breaks for a beat.
    e.yankToward(puller);
    return true;
  },

  onDeath(e) {
    // Death cancels the attack. Keep the last note at the broken core
    // so it cannot be mistaken for a new floor wave.
    const {x,y,z}=e.pos;
    const centre=y+e.height*.6;
    G.events?.emit('fx:spawn',{kind:'echo_break',x,y:centre,z,color:e.rare?0xff779f:0x66f2ff});
    fx('glass_shards',x,centre,z,.85);
  },
};
