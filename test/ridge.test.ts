import { beforeAll,expect,test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { spotProblem } from '../src/core/openGround';
import { raycastWorld } from '../src/core/physics';
import { SPAWN_POINTS } from '../src/enemies/spawnTable';
import { SLEEPER } from '../src/world/zone';
import { SleeperRig } from '../src/entities/sleeperRig';
import { buildSandstone } from '../src/render/sandstone';
import { field,survey } from '../src/render/relief';

beforeAll(buildWorld,30000);

test('the caravan skyline and the physical mountain use the same triangles, and wake releases them',()=>{
  const rig=new SleeperRig();
  const ridge=G.ridge;
  rig.ground=ridge;
  try {
    for(let i=0;i<41;i++) {
      const x=ridge.x+Math.sin(i*2.38)*(i*.68)+.029;
      const z=ridge.z+Math.cos(i*2.38)*(i*.68)-.019;
      const h=ridge.surface(x,z);
      const hit=raycastWorld(x,245,z,0,-1,0,300);
      expect(hit.hit).toBe(true);
      expect(hit.y).toBeCloseTo(h,2);
    }
    expect(spotProblem(ridge.x,ridge.y,ridge.z)).toBe('solid');
    rig.setShellIntact(false);
    G.physics.step();
    const x=ridge.x+.039,z=ridge.z+.013;
    expect(ridge.solid).toBe(false);
    expect(ridge.surface(x,z)).toBe(-Infinity);
    expect(raycastWorld(x,245,z,0,-1,0,300).y).toBeLessThan(ridge.y+4);
  }finally{
    rig.setShellIntact(true);
    G.physics.step();
  }
  expect(ridge.solid).toBe(true);
});

test('the Listeners, survey line and nine groups have clear ground under the dormant shoulder',()=>{
  const places=[[62,-148],[84,-130],[65,-130],[64,-182],[66,-190],[78,-138],[90,-236],[58,-214],[92,-96],[48,-176],[100,-214],[92,-150],[90,-120],[170,-90]];
  const ring=SPAWN_POINTS.filter(p=>Math.hypot(p.x-SLEEPER.x,p.z-SLEEPER.z)<115);
  expect(ring.length).toBeGreaterThanOrEqual(9);
  for(const p of ring) places.push([p.x,p.z]);
  const blocked:string[]=[];
  for(const [cx,cz] of places) {
    for(let i=0;i<17;i++) {
      const r=i?2:0, x=cx+r*Math.sin(i*.393), z=cz+r*Math.cos(i*.393);
      if(G.ridge.surface(x,z)>G.terrain.heightAt(x,z)-.15)blocked.push(cx+','+cz);
    }
  }
  expect([...new Set(blocked)]).toEqual([]);
});

test('tileable relief contains no directional light, no colour conversion and no exposed seam',()=>{
  const n=32;
  const flat=survey('plane',n,new Float32Array(n*n).fill(.13),new Float32Array(n*n).fill(.4));
  expect([...flat.image.data.slice(0,4)]).toEqual([128,128,255,102]);
  const f=field(7,13,810);
  for(const x of [-3.419,.17,.81,.374])expect(f(x,.337)).toBeCloseTo(f(x+1,-.663),6);
  const g=buildSandstone(128);
  expect(g.colorSpace).toBe('');
  for(let i=0;i<4;i++){
    const values=g.image.data.filter((_,j)=>j%4===i);
    expect(Math.max(...values)-Math.min(...values)).toBeGreaterThan(85);
  }
});
