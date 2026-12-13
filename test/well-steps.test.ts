import { beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { groundBelow } from '../src/core/openGround';
import { landing } from '../src/world/dressing/wellSteps';
import { lipPoint, WELL_TREAD } from '../src/world/wellLanding';
import { Routes } from '../src/worldlogic/routes';
import { immersion } from '../src/world/waterLevel';
import { POOL } from '../src/world/zone';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);

it('every cap meets a physical tread and the dry end of the market',()=>{
  const steps=landing({h:(x,z)=>G.terrain.heightAt(x,z)});
  expect(steps.filter(s=>s.elevation<POOL.waterY)).toHaveLength(2);
  for(const [j,step] of steps.entries()){
    if(j)expect(step.elevation-steps[j-1].elevation).toBeLessThan(.246);
    for(const lateral of [-.99,0,.99]){
      const p=lipPoint(step.radius,lateral);
      expect(groundBelow(p.x,step.elevation+.4,p.z,.8)?.y).toBeCloseTo(step.elevation,2);
    }
  }
});

it.each([30,60,120])('walks the landing up and down on both sides without a jump at %i Hz',hz=>{
  for(const side of [-1.16,-.8,0,.81,1.14]) {
    const foot=lipPoint(7.54,side),crest=lipPoint(14.23,side);
    const d=new Duel(foot.x,foot.z,2,[],hz);
    try {
      for(const mark of [crest,foot]){
        d.aim.set(mark.x,G.terrain.heightAt(mark.x,mark.z)+1.4,mark.z);
        d.walk(0,1);
        d.until(()=>Math.hypot(d.motor.pos.x-mark.x,d.motor.pos.z-mark.z)<.44,4.5);
        d.walk(0,0);
        expect(Math.hypot(d.motor.pos.x-mark.x,d.motor.pos.z-mark.z),JSON.stringify(d.motor.pos)).toBeLessThan(.5);
        expect(d.player.alive).toBe(true);
        expect(d.rpg.hp).toBe(d.rpg.maxHp);
      }
    } finally { d.close(); }
  }
},30000);

it.each([[-8.8,23.1],[-10.8,31.5]])('tracks the well to the shallow east treads from the market at %f,%f', (x,z) => {
  const d = new Duel(x,z,2,[],60);
  const routes = new Routes(), p = d.motor.pos;
  const pool = { ...POOL, name:'The Well-Pool', id:'chart-lastwater_pool' };
  const steps: string[] = [];
  try {
    for (let i=0; i<60*10 && Math.hypot(p.x-WELL_TREAD.x,p.z-WELL_TREAD.z)>.17; i++) {
      const route = routes.routeTo(pool)!;
      expect(route.blocked).toBe(false);
      expect(route.final).toMatchObject({ x:POOL.x, z:POOL.z });
      steps.push(route.next.name);
      d.aim.set(route.next.x,p.y+1.55,route.next.z);
      d.walk(0,Math.hypot(p.x-route.next.x,p.z-route.next.z) < 1.2 ? .54 : .96);
      d.frame();
    }
    const depth = immersion(p.x,p.y,p.z,G.terrain);
    expect(steps).toContain('Walk down the well steps');
    expect(Math.hypot(p.x-WELL_TREAD.x,p.z-WELL_TREAD.z),p.toArray().join(',')).toBeLessThan(.18);
    expect(depth).toBeGreaterThan(.065);
    expect(depth).toBeLessThan(.5);
    expect(d.rpg.hp).toBe(d.rpg.maxHp);
  } finally { d.close(); }
},30_000);
