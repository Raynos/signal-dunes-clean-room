import { beforeAll, expect, test } from 'vitest';
import { G } from '../src/core/g';
import { raycastWorld } from '../src/core/physics';
import { WRECK } from '../src/enemies/director';
import { wreckTravel } from '../src/enemies/wreck';
import { WRECK_WAGON_LAYOUT, WRECK_WATER_CART } from '../src/world/wreckOpening';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

const hulls = WRECK_WAGON_LAYOUT.map(w => {
  const x = WRECK_WATER_CART.x+w.dx, z = WRECK_WATER_CART.z+w.dz;
  const s = Math.sin(w.yaw), c = Math.cos(w.yaw);
  return {
    x, z, name:w.load,
    point:(u:number,v:number)=>({x:x+u*c+v*s,z:z+v*c-u*s}),
    edge:(p:{x:number,z:number})=>{
      const u = (p.x-x)*c-(p.z-z)*s, v = (p.z-z)*c+(p.x-x)*s;
      return Math.hypot(Math.max(0,Math.abs(u)-.85),Math.max(0,Math.abs(v)-1.4));
    },
  };
});

test.each(hulls)('the $name wagon stops a skitter along the same line as the courier', w=>{
  for (const [u,v] of [[1,0],[0,1],[-1,0],[0,-1],[.6,.8],[-.8,.6]]) {
    const p = w.point(3*u,3*v);
    const ray = raycastWorld(p.x,G.terrain.heightAt(w.x,w.z)+.93,p.z,(w.x-p.x)/3,0,(w.z-p.z)/3,3);
    expect(ray.hit).toBe(true);
    const t = wreckTravel(p.x,p.z,w.x,w.z,0);
    expect(t*3).toBeCloseTo(ray.t,3);
    const q = w.point(-u*3,-v*3);
    expect(wreckTravel(p.x,p.z,q.x,q.z,.55)).toBeLessThan(t/2);
  }
});

test('a player can duck behind the corner after commitment and the bite misses',()=>{
  const w=hulls[1], p=w.point(.19,1.89), a=w.point(1.47,.73);
  const d=new Duel(p.x,p.z,1,[]);
  try {
    const e=d.spawn({id:'skitter',tag:WRECK,...a});
    e.atkYaw=Math.atan2(a.x-p.x,a.z-p.z);
    const bite={id:'bite',windup:.45,active:.18,recover:.55,range:.9,arc:1.6,mult:1,
      kind:'slash' as const,knockback:2,pStagger:.3};
    expect(e.pos.distanceTo(d.motor.pos)).toBeLessThan(bite.range+e.radius+d.player.radius);
    expect(e.meleeCheck(bite)).toBe(false);
    expect(d.received).toBe(0);
    const aim=w.point(1.41,2.14);
    e.pos.x=aim.x; e.pos.z=aim.z;
    e.atkYaw=Math.atan2(aim.x-p.x,aim.z-p.z);
    expect(e.meleeCheck(bite)).toBe(true);
    expect(d.received).toBeGreaterThan(0);
  } finally { d.close(); }
});

test.each([30,60,120])('at %i Hz the opening pack takes turns and leaves room around every axle', hz=>{
  const trials=[];
  for (const [x,z] of [[7.38,217.54],[5.1,218.8],[3,216.4],[8.8,218.7],[12.9,207],[15.94,209.3]]) {
    const d=new Duel(x,z,1,[],hz,hz+Math.floor(x*10));
    try {
      const pack = d.spawner.spawnGroup('skitter',4,9,208,9,{level:1,tag:WRECK});
      expect(pack.length).toBe(4);
      for (const e of pack) e.aggro(false);
      let space=Infinity, count=0, first=Infinity, tell=0, pre=0;
      for(let i=0;i<hz*7;i++){
        d.frame();
        count=Math.max(count,G.threats.count);
        for (const e of pack) {
          for (const w of hulls) space=Math.min(space,w.edge(e.pos)-e.radius);
          if (e.atkPh===1 && !d.received) tell+=d.dt;
        }
        if (!pre && d.received) first=G.time.now;
        pre=d.received;
      }
      trials.push({x,z,space,count,tell,first,received:d.received});
    } finally { d.close(); }
  }
  if(process.env.WRECK_TRIALS) console.log('TRIALS',hz,JSON.stringify(trials));
  for(const t of trials){
    expect(t.space,JSON.stringify(t)).toBeGreaterThan(-1e-6);
    expect(t.count).toBe(1);
    expect(t.tell).toBeGreaterThanOrEqual(.58);
    expect(t.first,JSON.stringify(t)).toBeLessThan(4.8);
  }
});

test.each(hulls)('a lone pursuer can round both ends and both sides of the $name wagon', w=>{
  for(const [u,v] of [[2.35,0],[0,-2.9],[-2.4,.5],[.22,2.8]]) {
    const p=w.point(u,v);
    const d=new Duel(p.x,p.z,1,[],30);
    try {
      const e=d.spawn({id:'skitter',tag:WRECK,level:1,...w.point(-u,-v)});
      e.scripted=true;
      e.aggro(false);
      let space=Infinity;
      for(let i=0;i<150 && !d.received;i++){
        d.frame();
        space=Math.min(space,w.edge(e.pos)-e.radius);
      }
      expect(space).toBeGreaterThanOrEqual(-1e-6);
      expect(d.received,JSON.stringify({u,v,p,feet:d.motor.pos,at:e.pos})).toBeGreaterThan(0);
    } finally { d.close(); }
  }
});

test.each([30,60,120])('the two clicks leave time to clear the same cut at %i Hz', hz=>{
  for(const response of ['stand','jump','step','interrupt']) {
    const d=new Duel(10.4,217.3,1,[],hz);
    try {
      const e=d.spawner.spawnGroup('skitter',4,9,208,9,{level:1,tag:WRECK})[2];
      const marks:{yaw:number,length:number,span:number,id:number}[]=[];
      let cancelled=0, touched=0;
      G.events.on('fx:telegraph',t=>{
        if (t.wake) marks.push({yaw:t.yaw!,length:t.r,span:t.dur,id:t.wake});
      });
      G.events.on('fx:cutInterrupted',({id})=>{ if(id===marks[0]?.id) cancelled++; });
      G.events.on('combat:hit',({target})=>{ if(target===d.player) touched++; });
      d.until(()=>!!marks.length,3);
      const mark=marks[0];
      expect(e.atk?.id).toBe('axle_cut');
      expect(mark.span).toBeGreaterThan(.57);
      expect(mark.length).toBeGreaterThan(5.5);
      expect(G.wakes.list).toHaveLength(0);
      if(response==='interrupt'){
        e.react('down',1.3);
        expect(cancelled).toBe(1);
        d.frame(Math.round(.66*hz));
        expect(G.wakes.list.some(w=>w.id===mark.id)).toBe(false);
        expect(touched).toBe(0);
        continue;
      }
      if(response==='step') d.walk(1,0);
      d.until(()=>G.wakes.list.some(w=>w.id===mark.id),1);
      const cut=G.wakes.list.find(w=>w.id===mark.id)!;
      expect(cut.cut.yaw).toBe(mark.yaw);
      expect(cut.cut.kind).toBe('shallow');
      expect(cut.length+.84).toBeCloseTo(mark.length,5);
      d.walk(0,0);
      let gap=0;
      for(let i=0;i<hz*.86;i++){
        d.hold('jump',response==='jump'&&i/hz>=.15&&i/hz<.42);
        d.frame();
        if (e.atkPh!==2)continue;
        gap=Math.max(gap,Math.hypot(e.pos.x-cut.cut.x-cut.tip*cut.dx,e.pos.z-cut.cut.z-cut.tip*cut.dz));
      }
      expect(touched,response).toBe(response==='stand'?1:0);
      expect(gap).toBeLessThan(.14);
      expect(cut.tip).toBe(cut.length);
      expect(e.atkPh).toBe(3);
    } finally { d.close(); }
  }
});
