// Two different kinds of conductor. The Tyrant routes the strike down its lit arm.
// The Listeners send their response across the arena from a fixed direction.
import { Vector3 } from 'three';
import { G } from '../../core/g';
import { clamp, segClosest } from '../../core/math';
import { listenerSeat, listenerVoice } from '../../world/listenerSeats';
import type { Brain, Enemy } from '../enemy';
import { ctx, fx, fxBeam, shake, telegraph, yawTo } from '../util';
import { attack } from './common';

const FORK = attack({
  id:'prism_charge', windup:1.86, active:0.54, recover:3.2, windupAction:'windup',
  action:'slam', recoverAction:'stagger', noHit:true, lockAt:0.41, track:2.6,
  kind:'shock', mult:1.06, knockback:7, pStagger:1, heavy:true, weapon:'slam',
});
const PULSE = attack({
  id:'listener_pulse', windup:2.36, active:1.8, recover:3.48, windupAction:'windup',
  action:'slam', recoverAction:'down', noHit:true, lockAt:0.22, track:2.6,
  kind:'crush', mult:1.16, knockback:5.4, pStagger:0.8, heavy:true, weapon:'slam',
});

type Knot = { x:number; y:number; z:number; fallen?:boolean };
interface StoneState {
  side:number;
  hand: Vector3;
  origin: Vector3;
  joint: Vector3;
  tip: Vector3;
  index:number;
  order:number[];
  posts:Knot[];
  stage:number;
  next:number;
  glow:number;
  fired:number;
  forked:boolean;
}
const state = (e: Enemy):StoneState => e.bs;
const isHeart = (e: Enemy)=>e.eliteId==='heartstone';

// Same centre, angular spacing, offset and fallen seat as world/dressing/setpieces.
export function listeners(): Knot[] {
  return Array.from({length:7}, (_,i)=>{
    const {x,z,fallen}=listenerSeat(i);
    return {x,z,y:G.terrain.heightAt(x,z),fallen};
  });
}

function line(a:Knot, b:Knot, w:number, t:number) {
  telegraph('line',a.x,a.z,Math.hypot(b.x-a.x,b.z-a.z),t,yawTo(b.x-a.x,b.z-a.z),{w});
}
function beam(a:Knot,b:Knot,source:'palm'|'ground'|'echo'='ground') {
  fxBeam(source==='echo'?'echo_cord':'prism_arc',a.x,a.y,a.z,b.x,b.y+0.18,b.z,source==='palm'?a:undefined);
}
function along(a:Knot,b:Knot,w:number) {
  return segClosest(ctx.px,ctx.pz,a.x,a.z,b.x,b.z).d < w/2+ctx.pRadius;
}
function strike(e:Enemy) {
  if (e.atkHit) return;
  e.atkHit = true;
  const a=e.atk!;
  e.hitPlayer(a.mult,a.kind,a.knockback,a.pStagger);
}

function light(e:Enemy) {
  const s = state(e);
  const x=-Math.sin(e.atkYaw),z=-Math.cos(e.atkYaw);
  // The thread runs out of the selected arm, through the committed target,
  // then forward and OUT on that side. The other flank is always clear.
  // The fist follows through, but the marked ground path is a promise.
  s.origin.copy(s.hand);
  const d=clamp(e.tdist,2.35,13);
  s.joint.set(e.pos.x+x*d,e.pos.y,e.pos.z+z*d);
  s.joint.y=G.terrain.heightAt(s.joint.x,s.joint.z);
  e.castFocus=s.joint;
  s.tip.set(s.joint.x+x*3.8-z*s.side*4.1,e.pos.y,s.joint.z+z*3.8+x*s.side*4.1);
  s.tip.y=G.terrain.heightAt(s.tip.x,s.tip.z);
  const dur=e.windupDur(e.atk!)-e.atkT;
  telegraph('circle',s.joint.x,s.joint.z,2.13,dur);
  line(s.origin,s.joint,2.54,dur);
  line(s.joint,s.tip,2.72,dur+0.31);
  beam(s.hand,s.joint,'palm');
}

function ground(e:Enemy) {
  const s=state(e);
  beam(s.hand,s.joint,'palm');
  beam({x:s.joint.x,y:s.joint.y+12,z:s.joint.z},s.joint);
  fx('shock',s.joint.x,s.joint.y,s.joint.z,1.2);
  fx('glass_shards',s.joint.x,s.joint.y,s.joint.z,0.86);
  G.audio?.play('golem_slam',{x:s.joint.x,y:s.joint.y,z:s.joint.z,vol:0.84});
  shake(0.38,s.joint.x,s.joint.y,s.joint.z,0.24);
  if(ctx.pAir<2.1 && (along(s.origin,s.joint,2.54) || Math.hypot(ctx.px-s.joint.x,ctx.pz-s.joint.z)<2.13+ctx.pRadius)) strike(e);
  fxBeam('prism_fuse',s.joint.x,s.joint.y,s.joint.z,s.origin.x,s.origin.y,s.origin.z);
}

function breathe(e:Enemy,dt:number) {
  const s=state(e);
  // Three seats answer along the crescent. The fallen Listener is silent.
  // Foot dust and one engraved line remain while the next one is selected.
  const dur=e.windupDur(PULSE);
  if (s.stage>=s.order.length || e.atkT < dur*(0.22+s.stage*0.17)) return;
  const i=s.order[s.stage++];
  const {eye,cup}=listenerVoice(i,s.posts[i].y);
  fx('dust_ring',cup.x,G.terrain.heightAt(cup.x,cup.z),cup.z,1.25);
  fx('stone_chips',cup.x,cup.y,cup.z,.67);
  G.audio?.play('hit_stone',{...cup,vol:0.82,pitch:0.7+s.stage*0.17});
  const when = dur-e.atkT+(s.stage-1)*0.68;
  line(s.posts[i],s.tip,2.5,Math.max(when,dt));
  beam(eye,cup,'echo');
  fx('listener_eye',eye.x,eye.y,eye.z,s.stage);
}

function echo(e:Enemy) {
  const s=state(e);
  if(s.fired>=s.order.length || e.atkT < s.fired*0.68) return;
  const i=s.order[s.fired++];
  const p=s.posts[i];
  const {cup}=listenerVoice(i,p.y);
  // Keep the original line through the seat. The ringing cup projects
  // onto that line just beyond its base, regardless of approach angle.
  const dx=s.tip.x-p.x,dz=s.tip.z-p.z;
  const t=Math.min(.8,2.58/Math.max(.01,Math.hypot(dx,dz)));
  const x=p.x+dx*t,z=p.z+dz*t;
  const toe={x,y:G.terrain.heightAt(x,z)+.19,z};
  beam(cup,toe,'echo');
  beam(toe,s.tip,'echo');
  fx('listener_eye',cup.x,cup.y,cup.z,s.fired);
  for(let j=0;j<=7;j++){
    const t=j/7,x=p.x+(s.tip.x-p.x)*t,z=p.z+(s.tip.z-p.z)*t;
    fx('sand_puff',x,G.terrain.heightAt(x,z),z,0.7+0.4*t);
  }
  fx('shock',s.tip.x,s.tip.y,s.tip.z,0.64);
  shake(0.26,s.tip.x,s.tip.y,s.tip.z,0.18);
  G.audio?.play('rock_break',{...cup,vol:0.6,pitch:0.8+s.fired*0.11});
  if(ctx.pAir<1.06 && along(p,s.tip,2.5)) strike(e);
}

export const stonesBrain:Brain={
  init(e) {
    const heart=isHeart(e);
    e.bs = {
      side:-1, hand:new Vector3(), origin:new Vector3(), joint:new Vector3(),tip:new Vector3(), index:0, order:[],
      posts:heart?listeners():[],stage:0,next:0,glow:0,fired:0,forked:false,
    } satisfies StoneState;
    e.atkSpeed=1;
    e.maxStepUp=0.85;
    e.accel=11;
    e.weak!.radius=heart?0.47:0.72;
    e.critChance=0;
  },

  blocked(e,x,z) {
    return isHeart(e) && state(e).posts.some(p=>(p.x-x)**2+(p.z-z)**2<5.6);
  },

  idle(e) {
    state(e).index=0;
    e.stop();
    e.act='idle';
    e.glow=0.03;
  },
  onAggro(e) {
    e.startBusy('alert','taunt',0.7);
    e.facePlayer(4);
    return true;
  },
  fight(e) {
    e.facePlayer(4);
    if (e.canAttack() && e.tdist<14.8 && e.facingPlayer(1.12)) {
      if(e.startAttack(isHeart(e)?PULSE:FORK))return;
    }
    if(e.tdist>5)e.moveTo(ctx.px,ctx.pz,e.stats.run*0.79,3.8);
    else e.ring(3.7,e.stats.walk,0.38);
  },

  attackEvent(e,a,ev) {
    const s=state(e);
    if(ev==='recover'||ev==='interrupt'||ev==='end'||ev==='windup')e.castFocus=undefined;
    if(ev==='windup') {
      s.index++;
      s.side*=-1;
      s.stage=s.fired=0;
      s.forked=false;
      s.next=0;
      if(a===PULSE) {
        const order=s.index%3===1?[0,1,2]:s.index%3===2?[6,4,3]:[2,3,4];
        s.order=order;
      }
      G.audio?.play(a===PULSE?'torspawn_grind':'golem_groan',{x:e.pos.x,y:e.pos.y,z:e.pos.z,vol:0.8});
    }
    if(ev==='commit') {
      if(a===PULSE) {
        s.tip.set(ctx.px,G.terrain.heightAt(ctx.px,ctx.pz),ctx.pz);
      } else light(e);
    }
    if(ev==='active' && a===FORK) ground(e);
    if(ev==='end')e.cooldown=1.25;
  },
  attackTick(e,a,phase,dt) {
    const s=state(e);
    if(phase===1) {
      if(a===PULSE)breathe(e,dt);
      else if((s.next-=dt)<=0) {
        s.next=0.21;
        fx('spark',s.hand.x,s.hand.y,s.hand.z,0.36+e.actT*0.33);
        if(e.actT>0.45)beam(s.hand,s.joint,'palm');
      }
    } else if(phase===2) {
      if(a===PULSE)echo(e);
      else if(!s.forked && e.atkT>=0.31) {
        s.forked=true;
        beam(s.joint,s.tip);
        fx('shock',s.tip.x,s.tip.y,s.tip.z,0.79);
        if(ctx.pAir<1.22 && along(s.joint,s.tip,2.72))strike(e);
        fxBeam('prism_fork',s.joint.x,s.joint.y,s.joint.z,s.tip.x,s.tip.y,s.tip.z);
      }
    }
  },
  tick(e) {
    const s=state(e);
    e.weakOpen=e.atkPh===3;
    e.glow=e.weakOpen ? 1 : e.atkPh ? 0.65 : 0.1;
    e.pose.beat=e.atk?.id;
    e.pose.side=s.side;
    e.pose.opening=+e.weakOpen;
    if(isHeart(e)){
      e.pose.called=e.atk===PULSE?s.stage:0;
      e.pose.replied=e.atk===PULSE?s.fired:0;
    }
  },
  posed(e) {
    const s=state(e);
    if(isHeart(e))return;
    const side=s.side;
    if(!e.visual?.point(side>0?'conductor_r':'conductor_l',s.hand)) {
      s.hand.set(e.pos.x-e.fwdZ*side*e.radius, e.pos.y+e.height*0.77,e.pos.z+e.fwdX*side*e.radius);
    }
    const w=e.weak;
    if(w?.active && !e.visual?.point(side<0?'branch_r':'branch_l',w.center)){
      w.center.set(e.pos.x+e.fwdZ*side*e.radius,e.pos.y+e.height*0.46,e.pos.z-e.fwdX*side*e.radius);
    }
  },
  modifyHit(e,hit,res) {
    if(!e.weakOpen) {
      res.dealt*=0.42;
      res.blocked=true;
      return;
    }
    const a=hit.attacker;
    if(isHeart(e)){
      res.weak=true;
      res.dealt*=1.25;
    } else if (!res.weak && a) {
      const dx=a.pos.x-e.pos.x,dz=a.pos.z-e.pos.z;
      const lit=(-e.fwdZ*dx+e.fwdX*dz)*state(e).side;
      if(lit < -0.23*Math.hypot(dx,dz)){res.dealt*=1.67;res.weak=true;}
      else if(lit>0){res.dealt*=0.5;res.blocked=true;}
    }
  },
  onStagger(e){return !!e.atk;},
  onDeath(e) {
    fx(isHeart(e)?'stone_chips':'glass_shards',e.pos.x,e.pos.y+e.height*0.5,e.pos.z,2.5);
    fx('signal',e.pos.x,e.pos.y+e.height*0.5,e.pos.z,1.38);
  },
};
