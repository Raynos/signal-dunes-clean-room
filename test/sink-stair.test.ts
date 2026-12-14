import { beforeAll,afterEach,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { Story } from '../src/quests/story';
import { Interactables } from '../src/worldlogic/interact';
import { DUNGEON_SITES } from '../src/worldlogic/sites';
import { SINK_MOUTH as m,onSinkScreen,sinkDraw } from '../src/world/sinkMouth';
import { Duel } from './duel';
import { buildWorld } from './world';

const prev=G.story;
beforeAll(buildWorld,120000);
afterEach(()=>{G.story=prev;});

it('admits any approach while on the iron and keeps the facing test on the sand',()=>{
  G.story=new Story();
  const registry=new Interactables();
  const p=DUNGEON_SITES[0];
  registry.add({...p,radius:p.r,enabled:()=>G.story.has('sink_open')});
  const gate=registry.get(p.id)!;
  const y=G.terrain.heightAt(m.x,m.z);
  expect(onSinkScreen(m.x,m.z)).toBe(false);
  expect(registry.score(gate,m.x,y,m.z,-1,0)).toBe(-1);
  G.story.set('sink_open');
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,x=m.x+2.27*Math.sin(a),z=m.z+2.27*Math.cos(a);
    const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);
    expect(registry.score(gate,x,G.terrain.heightAt(x,z),z,dx/d,dz/d)).toBeGreaterThanOrEqual(0);
  }
  expect(registry.score(gate,m.x+3,y,m.z,1,0)).toBe(-1);
  expect(registry.score(gate,m.x+3,y,m.z,-1,0)).toBeGreaterThanOrEqual(0);
});

it.each([30,60,120])('the iron catches a released slide and lets a held slide through at %i Hz',hz=>{
  G.story=new Story();
  G.story.set('sink_open');
  for(const mode of ['release','through','closed']){
    if(mode==='closed')G.story.clear('sink_open');
    const d=new Duel(64,75,14,[],hz);
    try{
      const foot=d.motor.pos;
      d.aim.set(66,0,117);
      d.walk(0,1);
      let peak=0,hard=false,far=0,slid=false;
      for(let t=0;t<3.8*hz;t++){
        if(foot.z>93&&mode!=='through')d.walk(0,0);
        d.frame();
        slid ||= d.motor.state==='slide';
        if(foot.z>93&&foot.z<98&&d.motor.surface==='rock')hard=true;
        far=Math.max(far,foot.z);
        peak=Math.max(peak,d.motor.speed);
      }
      const report=JSON.stringify({mode,hz,far,peak,hard,foot});
      expect(slid,report).toBe(true);
      expect(peak,report).toBeGreaterThan(d.motor.tuning.sprintSpeed*1.4);
      expect(hard,report).toBe(mode!=='closed');
      expect(d.player.alive).toBe(true);
      if(mode==='release'){
        expect(onSinkScreen(foot.x,foot.z),report).toBe(true);
        expect(d.motor.speed,report).toBeLessThan(.15);
      }else expect(far,report).toBeGreaterThan(101);
    }finally{d.close();}
  }
});

it('sheds sand only on the first quake, settles on resume and respects reduced motion',()=>{
  expect(sinkDraw(false,1)).toBe(0);
  expect(sinkDraw(true,0)).toBe(0);
  expect(sinkDraw(true,.31)).toBeGreaterThan(.1);
  expect(sinkDraw(true,.31)).toBeLessThan(sinkDraw(true,.62));
  expect(sinkDraw(true,1.21)).toBe(1);
  expect(sinkDraw(true,Infinity)).toBe(1);
  expect(sinkDraw(true,0,true)).toBe(1);
  expect(sinkDraw(false,Infinity,true)).toBe(0);
});
