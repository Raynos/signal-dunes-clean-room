import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { isOpenGround } from '../src/core/openGround';
import { COLLECTIBLES } from '../src/quests/content/collectibles';
import { findFooting } from '../src/worldlogic/finds';
import { buildWorld } from './world';

beforeAll(buildWorld,120000);

it('resolves every non-vista item against the actual collision world',()=>{
  const ids=[];
  for(const d of COLLECTIBLES){
    if(d.kind==='vista')continue;
    const p=findFooting(d);
    if(process.env.FIND_TRACE) console.log('spot',d.id,p?[p.x,p.y,p.z,Math.hypot(d.x-p.x,d.z-p.z),p.y-G.terrain.heightAt(p.x,p.z)].map(x=>+x.toFixed(2)):'missing');
    if(!p||!isOpenGround(p.x,p.y,p.z))ids.push(d.id);
  }
  expect(ids).toEqual([]);
});
