import { it, expect } from 'vitest';
import { Vector3 } from 'three';
import { Listening } from '../src/mounts/listening';
import { makeCamel } from '../src/render/creatures/camel';
import { QB } from '../src/render/creatures/quad';

function mover(x = -10, z = 5, id = 1) {
  return { id, alive:true, remove:false, kind:'enemy', pos:new Vector3(x,0,z),
    vel:new Vector3(2,0,0), buried:.76 };
}

const origin = new Vector3();
it.each([30,60,120])('turns the close ear first and settles through the second beat at %i Hz',hz=>{
  const ears = new Listening();
  const a = mover(), far = mover(17,2,2);
  const v = makeCamel({seed:7001});
  try {
    let first = 0, second = 0, neutral = 0;
    for(let i=0;i<hz;i++) {
      v.pose.listening = ears.update(1/hz,origin,0,[far,a]);
      v.update(1/hz);
      const turn = v.bones[QB.earL].rotation.y;
      expect(v.bones[QB.earR].rotation.y).toBe(0);
      if (i/hz<.2) first = Math.max(first,turn);
      else if(i/hz<.52) second = Math.max(second,turn);
      else neutral = Math.max(neutral,Math.abs(turn));
    }
    expect(first).toBeGreaterThan(.72);
    expect(second).toBeGreaterThan(.43);
    expect(second).toBeLessThan(first*.73);
    expect(neutral).toBe(0);
    ears.quiet();
    for(let i=0;i<Math.round(hz*.12);i++){
      v.pose.listening = ears.update(1/hz,origin,Math.PI,[a]);
      v.update(1/hz);
    }
    expect(v.bones[QB.earR].rotation.y).toBeLessThan(-.54);
    expect(v.bones[QB.earL].rotation.y).toBe(0);
  } finally { v.dispose(); }
});
it('ignores stationary ambushes, removed enemies, dust, open air and distant movement',()=>{
  const ears = new Listening();
  const sources = [{...mover(), alive:false}, {...mover(), vel:new Vector3()},
    {...mover(), buried:.42}, {...mover(), remove:true}, {...mover(),kind:'echo'}, mover(28)];
  for(let i=0;i<180;i++)expect(ears.update(1/60,origin,0,sources)).toBe(0);
});
it('hears the submerged Singer before it breaks through the sand',()=>{
  const ears = new Listening();
  const singer = {...mover(35,0), kind:'singer', headPos:new Vector3(35,-3,0), surfaced:0};
  let peak = 0;
  for(let i=0;i<10;i++)peak = Math.max(peak,ears.update(1/60,origin,0,[singer]));
  expect(peak).toBeGreaterThan(.69);
  singer.surfaced=.52;
  ears.quiet();
  for(let i=0;i<32;i++)expect(ears.update(1/60,origin,0,[singer])).toBe(0);
});
