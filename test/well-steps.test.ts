import { beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { groundBelow } from '../src/core/openGround';
import { landing,lipPoint } from '../src/world/dressing/wellSteps';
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
