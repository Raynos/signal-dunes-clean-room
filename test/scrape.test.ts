import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { Area, S } from '../src/world/dressing/kit';
import { droversPack, PANNIER, SPILLED } from '../src/world/dressing/scrape';
import { scrapeTrail } from '../src/render/scrapeTrail';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);

test('the broken pack sits on the slope clear of the approach and the fallen jug rests on its shoulder', () => {
  const area=new Area('study',719);
  droversPack(area);
  const mat=new THREE.MeshBasicMaterial();
  const mesh=area.props.build(mat);
  const geo=mesh.geometry,p=geo.getAttribute('position'),surface=geo.getAttribute('aSurf');
  let touches=0, lowest=Infinity, bottom=Infinity, top=-Infinity;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i);
    const height=p.getY(i)-G.terrain.heightAt(x,z);
    expect(Number.isFinite(height)).toBe(true);
    if(surface.getX(i)===S.CERAMIC && Math.hypot(x-SPILLED.x,z-SPILLED.z)<1) {
      lowest=Math.min(lowest,height);
      if(Math.abs(height)<.075)touches++;
    }
    if(Math.hypot(x-PANNIER.x,z-PANNIER.z)<.96) {
      bottom=Math.min(bottom,height);
      top=Math.max(top,height);
    }
    // The traveller runs from (-195,131) to (-222,128).
    if(height>.12)expect(Math.abs(z-(128+(x+222)/9))).toBeGreaterThan(.74);
  }
  expect(geo.index!.count/3).toBeLessThan(13000);
  expect(touches).toBeGreaterThan(5);
  expect(lowest).toBeCloseTo(-.051,2);
  expect(bottom).toBeLessThan(.02);
  expect(top).toBeGreaterThan(.7);
  expect(area.props.xf).toBeNull();
  geo.dispose();
  mat.dispose();
});

test('the scavenger crosses loose sand, buries itself and leaves one trail per approach',()=>{
  const compare=(hz:number)=>{
    const d=new Duel(-207,130);
    try {
      const lines:number[][]=[],prints:number[][]=[];
      const stage=new THREE.Group();
      const run=scrapeTrail(stage,{
        stamp:(...args)=>{prints.push(args);},
        line:(...args)=>{lines.push(args);},
      });
      const dt=1/hz;
      run(dt);
      expect(stage.children).toHaveLength(0);
      const e=d.spawn({id:'old_clatter',pointId:'elite:old_clatter',x:-222,z:128});
      const count=G.actors.list.length;
      run(0);
      expect(stage.children).toHaveLength(0);
      run(dt);
      const animal=stage.children[0];
      const first=animal.position.clone();
      const n=new THREE.Vector3();
      for(let i=0;i<hz*2;i++){
        run(dt);
        if(!animal.visible)break;
        const {x,y,z}=animal.position;
        expect(G.terrain.isLooseSand(x,z)).toBe(true);
        expect(y-G.terrain.heightAt(x,z)).toBeCloseTo(-.008,5);
        G.terrain.normalAt(x,z,n,.23);
        expect(n.dot(new THREE.Vector3(0,1,0).applyQuaternion(animal.quaternion))).toBeCloseTo(1,5);
      }
      expect(animal.position.z-first.z).toBeGreaterThan(4.4);
      expect(animal.visible).toBe(false);
      expect(G.actors.list).toHaveLength(count);
      expect(e.mode).toBe('idle');
      expect(prints.length).toBeGreaterThan(20);
      expect(lines.length).toBeGreaterThan(100);
      for(const [x,z] of [...lines,...prints])expect(G.terrain.isLooseSand(x,z)).toBe(true);
      const total=lines.length;
      for(let i=0;i<60;i++)run(dt);
      expect(lines.length).toBe(total);
      d.motor.pos.x=-148;
      run(dt);
      d.motor.pos.x=-207;
      run(dt);
      expect(animal.visible).toBe(true);
      expect(lines.length).toBe(2*total);
      e.alive=false;
      run(dt);
      expect(animal.visible).toBe(false);
      return prints;
    } finally {d.close();}
  };
  expect(compare(30)).toEqual(compare(120));
});
