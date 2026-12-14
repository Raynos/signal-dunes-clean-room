import { beforeAll, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { Collectibles } from '../src/quests/collectibles';
import { Story } from '../src/quests/story';
import { Interactables } from '../src/worldlogic/interact';
import { EYE } from '../src/enemies/huntSites';

vi.mock('../src/rpg/save',async (original)=>({...await original<typeof import('../src/rpg/save')>(),requestSave:vi.fn()}));
import { requestSave } from '../src/rpg/save';
import { G } from '../src/core/g';
import { isOpenGround } from '../src/core/openGround';
import { COLLECTIBLES } from '../src/quests/content/collectibles';
import { fieldFinds, findFooting } from '../src/worldlogic/finds';
import { buildWorld } from './world';

beforeAll(buildWorld,120000);

it('resolves every non-vista item against the actual collision world',()=>{
  const ids=[];
  for(const d of COLLECTIBLES){
    if(d.kind==='vista')continue;
    const p=findFooting(d);
    if(process.env.FIND_TRACE) console.log('spot',d.id,p?[p.x,p.y,p.z,Math.hypot(d.x-p.x,d.z-p.z),p.y-G.terrain.heightAt(p.x,p.z)].map(x=>+x.toFixed(2)):'missing');
    if(!p||!isOpenGround(p.x,p.y,p.z))ids.push(d.id);
    if(d.id==='shard_11') expect(p!.y).toBeCloseTo(G.terrain.heightAt(EYE.x,EYE.z)+EYE.h,1);
    if(d.id==='tablet_12') expect(p!.y).toBeCloseTo(-68,1);
  }
  expect(ids).toEqual([]);
});

it('lets the courier recover all 72 in the field, while trials and a restored book pay nothing',()=>{
  G.story=new Story();
  const pos=new Vector3();
  G.motor={pos,yaw:0,state:'ground'} as typeof G.motor;
  const picked:string[]=[];
  G.events.on('world:collect',p=>picked.push(p.id));
  const book=new Collectibles();
  const hands=new Interactables();
  const approach=fieldFinds(book,hands);
  expect(hands.list).toHaveLength(32);
  const sites=book.list().filter(d=>d.kind!=='vista').map(d=>({d,p:findFooting(d)!}));
  expect(sites).toHaveLength(72);
  for(const {d,p} of sites){
    pos.copy(p);
    const inside=d.id==='tablet_12';
    G.dungeon={inside} as typeof G.dungeon;
    G.trials={current:{id:'rusk'}};
    approach(1/60);
    expect(hands.pick(),d.id).toBeNull();
    expect(book.isFound(d.id),d.id).toBe(false);
    G.trials=null;
    if(inside){
      G.dungeon.inside=false;
      approach(1/60);
      expect(hands.pick()).toBeNull();
      G.dungeon.inside=true;
    }
    approach(1/60);
    if(d.kind!=='shard'){
      expect(hands.pick()?.id,d.id).toBe(d.id);
      expect(hands.useNearby(d.id)).toBe(true);
      expect(hands.useNearby(d.id)).toBe(false);
    }
    approach(1/60);
    expect(book.isFound(d.id),d.id).toBe(true);
    expect(G.scene.getObjectByName(d.id)?.visible,d.id).toBe(false);
  }
  const restored=new Collectibles();
  restored.deserialize(JSON.parse(JSON.stringify(book.serialize())));
  const again=new Interactables();
  const revisit=fieldFinds(restored,again);
  for(const {d,p} of sites){
    pos.copy(p);
    G.dungeon!.inside=d.id==='tablet_12';
    revisit(1/60);
    expect(again.pick(),d.id).toBeNull();
    expect(restored.isFound(d.id)).toBe(true);
  }
  expect(picked).toHaveLength(72);
  expect(new Set(picked).size).toBe(72);
  expect(requestSave).toHaveBeenCalledTimes(72);
  expect(restored.voices().map(v=>v.learned)).toEqual([true,true,true,true,false]);
  G.story.set('sleeper_defeated');
  expect(restored.voices().every(v=>v.learned)).toBe(true);
  expect(restored.playVoices()).toBe(true);
  restored.dispose();book.dispose();
});
