import { afterAll,beforeAll,expect,it } from 'vitest';
import { Mesh, Scene } from 'three';
import { G } from '../src/core/g';
import { initPhysics,addStaticBox } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { viewArrow,flightArrow } from '../src/render/viewmodel';
import { Duel,ERG_KIT } from './duel';

beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(65,-69,150,55,1,55);
  G.physics.step();
});
afterAll(()=>G.physics.free());

it('carries the same paint and silhouette out of the hand in one flight draw',()=>{
  const held=viewArrow(),{geometry}=flightArrow();
  const f=geometry.attributes;
  let i=0,delta=0;
  held.traverse(part=>{
    if(!(part instanceof Mesh))return;
    const a=part.geometry.attributes;
    for(let j=0;j<a.position.count;j++,i++){
      for(const k of ['position','normal','color'])for(let axis=0;axis<3;axis++){
        const move=axis===2 && k==='position'?.404:0;
        delta=Math.max(delta,Math.abs(a[k].array[j*3+axis]+move-f[k].array[i*3+axis]));
      }
    }
  });
  expect(delta).toBeLessThan(1e-6);
  expect(i).toBe(f.position.count);
  expect(i).toBeGreaterThan(120);
  expect(geometry.groups.length).toBe(0);
});

it.each([30,60,120])('only the timed release sings at %i Hz and emits no ring round the eye',hz=>{
  const d=new Duel(65,147,10,ERG_KIT,hz,22,-68);
  try{
    const names:string[]=[],effects:string[]=[];
    G.events.on('fx:projectile',e=>names.push(e.kind));
    G.events.on('fx:spawn',e=>effects.push(e.kind));
    d.aim.set(65,-64,133);
    d.combat.setStance('ranged',true);
    d.frame(12);
    expect(d.combat.ammo).toBe(-1);
    for(const phase of ['partial','on','late']){
      d.hold('attack',true);
      d.until(()=>d.combat.charge>=(phase==='partial'?.36:1),1.25);
      if(phase==='late')d.frame(Math.round(.31*hz));
      d.hold('attack',false);d.frame(Math.round(.51*hz));
    }
    expect(names).toEqual(['arrow','sung_arrow','arrow']);
    expect(effects).not.toContain('signal');
  }finally{d.close();}
});
