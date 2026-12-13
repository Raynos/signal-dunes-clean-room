import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { SPAWN_POINTS } from '../src/enemies/spawnTable';
import { validSpawn } from '../src/enemies/util';
import { Duel } from './duel';
import { buildWorld } from './world';

const points=[[-128,116],[-126,125],[-128,133],[-130.7,141.9],[-138,150],[-149,162],[-164,179],[-174,194]];
beforeAll(async()=>{await buildWorld()},90_000);

it('keeps the optional nests on valid ground including the guaranteed rare',()=>{
  for(const id of ['sk_erg_2','jk_erg_1','jk_erg_2','ray_razor','ray_erg_2','bur_erg_2','bur_erg_4']) {
    const p=SPAWN_POINTS.find(s=>s.id===id)!;
    expect(validSpawn(p.x,p.z,{sand:p.enemy==='burrower',flyer:p.enemy==='duneray'}),id).toBe(true);
    if(id==='sk_erg_2')expect(p.rare).toBe(true);
  }
});

it.each([5,55,159,162,275,551,817])('takes the high road without waking the nests, seed %i',seed=>{
  const d=new Duel(-128,116,3,[],30,seed);
  d.spawner.suppressed=false;
  const set=new Set<string>();
  G.events.on('actor:aggro',e=>set.add(e.actor.packId));
  try{
    d.motor.teleport(-156,G.terrain.heightAt(-156,78)+.1,78);
    d.frame(93);
    d.motor.teleport(-128,G.terrain.heightAt(-128,116)+.1,116);
    for(const [x,z] of points){
      d.aim.set(x,21,z);
      d.walk(0,1);
      d.until(()=>Math.hypot(d.motor.pos.x-x,d.motor.pos.z-z)<1.3 || !d.player.alive,8);
      if(!d.player.alive)break;
    }
    expect(d.received).toBe(0);
    expect(Array.from(set)).toEqual([]);
  }finally{d.close();}
},30000);
