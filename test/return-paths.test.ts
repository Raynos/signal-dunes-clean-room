import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { POI } from '../src/world/zone';
import { Routes, type RoutePin } from '../src/worldlogic/routes';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);

// Keep a bearing for a thumb stroke. Both traces came from the same
// portrait playthrough. No steering against the marker or jumping across it.
function follow(x:number,z:number,y:number|undefined,hz:number,goal:RoutePin,
  seconds:number,finished:(x:number,z:number)=>boolean){
  const previous={...G};
  const d=new Duel(x,z,6,[],hz,22,y);
  const route=new Routes(), p=d.motor.pos;
  const log:string[]=[];
  let blocked=0, slides=0;
  try{
    d.frame(2);
    while(G.time.now<seconds && !finished(p.x,p.z)){
      const path=route.routeTo(goal)!;
      const q=path.next;
      if(path.blocked)blocked++;
      log.push([p.x.toFixed(1),p.z.toFixed(1),d.motor.state,'to',q.x.toFixed(1),q.z.toFixed(1)].join(' '));
      const near=Math.hypot(q.x-p.x,q.z-p.z)<4.5;
      d.aim.set(q.x,p.y+1.55,q.z);
      d.walk(0,near ? .64 : 1);
      d.frame(Math.round(hz*(near ? .24 : .41)));
      if(d.motor.state==='slide')slides++;
    }
    if(process.env.DUEL_TRACE)console.log(x,z,hz,G.time.now,slides,blocked,log.join(' / '));
    expect(finished(p.x,p.z),log.slice(-6).join(' / ')).toBe(true);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
    return {blocked,slides,seconds:G.time.now};
  }finally{d.close();Object.assign(G,previous);}
}
const per={ x:-16,z:-6,near:2.65,name:'Speak with Per Onnoway' };
for(const [x,z] of [[-134.6,84.8],[-151.8,69.1],[-153.5,64.1],[-154.6,60.1],[-159.5,47.7],[-163,64],[-157.08,75.1]]){
  it.each([30,60])(`rejoins the Bone Road from ${x},${z} without pushing back up the slip face at %i Hz`,hz=>{
    const run=follow(x,z,undefined,hz,per,22,(px,pz)=>px>-113 && pz<28);
    expect(run.slides).toBeLessThanOrEqual(6);
    expect(run.blocked).toBe(0);
  },20_000);
}

const cradle={ ...POI.singers_cradle,near:24,name:'Go to Singer’s Cradle' };
for(const [x,z,y] of [[-128.99,-115.87,-2.36],[-130,-117.1,-2.37],[-125.7,-118.4,-2.37]]){
  it.each([30,60])(`leaves the high Marrow collar at ${x},${z} for the Cradle at %i Hz`,hz=>{
    const run=follow(x,z,y,hz,cradle,15,(_px,pz)=>pz>-98);
    expect(run.blocked).toBe(0);
  },20_000);
}

for(const [x,z,y] of [[-121.9,-127.2,-6.83],[-120.9,-129.7,undefined],[-122,-120,undefined]] as const){
  it.each([30,60])(`leaves the lantern stair at ${x},${z} by the broad side of Marrow at %i Hz`,hz=>{
    const run=follow(x,z,y,hz,cradle,20,(px,pz)=>pz>-98 && px<-131);
    expect(run.slides).toBeLessThan(4);
    expect(run.blocked).toBe(0);
  },20_000);
}
