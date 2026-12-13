import { describe,it,expect } from 'vitest';
import * as THREE from 'three';
import { reflectionMatrix,ShoreCopy } from '../src/world/dressing/poolReflection';
import { buildGrove } from '../src/world/dressing/dateGrove';
import { Batch,S } from '../src/world/dressing/kit';
import { POOL } from '../src/world/zone';
import { buildHumanoid,OUTFITS } from '../src/entities/humanoidBody';
import { WELL_RADIUS } from '../src/world/waterLevel';

describe('the reflected bank',()=>{
  it.each([-.4,POOL.waterY,48])('keeps the exact crossing and reverses the ray at elevation %s',y=>{
    const mirrored=reflectionMatrix(y);
    const v=new THREE.Vector3(-8,y+2.7,17),p=new THREE.Vector3(-32,y+6.7,23);
    const below=p.clone().applyMatrix4(mirrored);
    const hit=v.clone().lerp(below,2.7/(6.7+2.7));
    expect(hit.y).toBeCloseTo(y,10);
    expect(hit.clone().applyMatrix4(mirrored).distanceTo(hit)).toBeLessThan(.00001);
    const ray=hit.clone().sub(v).normalize().reflect(new THREE.Vector3(0,1,0));
    expect(ray.distanceTo(p.clone().sub(hit).normalize())).toBeLessThan(.00001);
  });

  it('removes small and distant pieces but keeps the flame without mistaking a dye for a lamp',()=>{
    const group=new THREE.Group(),mat=new THREE.MeshBasicMaterial();
    const batch=new Batch();
    batch.box(4,0,0,.03,.04,.02,{surf:S.GLASS,glow:1.68});
    batch.box(3,0,0,.08,.05,.07,{surf:S.FLY,dye:0xf928b1});
    batch.box(62,0,0,4,8,4,{surf:S.STONE});
    batch.box(-4,-7,0,5,2,5,{surf:S.STONE});
    const mesh=batch.build(mat,'lamp');
    group.add(mesh);
    const copy=new ShoreCopy(0,0,0,10);
    copy.read(group);
    const {geom}=copy.build();
    const p=geom.getAttribute('position'),mark=geom.getAttribute('aMark');
    expect(p.count).toBeGreaterThan(0);
    for(let i=0;i<p.count;i++){
      expect(p.getX(i)).toBeCloseTo(4,1);
      expect(mark.getX(i)).toBeCloseTo(1.68,1);
    }
    geom.dispose();
    mat.dispose();
    mesh.geometry.dispose();
  });

  it('reads the distant silhouette without touching the dense indices and culls it from behind',()=>{
    const {x,z,waterY:y}=POOL;
    const grove=buildGrove([{x:x-11,z,y:y+.22,h:7.5,yaw:.9,lean:.12,seed:101}],'bank');
    const source=grove.geometry.index!,count=source.count;
    const copy=new ShoreCopy(x,z,y,WELL_RADIUS);
    copy.read(grove);
    const {geom,batch}=copy.build(),mark=geom.getAttribute('aMark');
    const lens=new THREE.PerspectiveCamera(55,2,.12,800);
    lens.position.set(x+11,y+2,z);
    const matrix=reflectionMatrix(y);
    const face=(dx:number)=>{
      lens.lookAt(x+11+dx*20,y-3,z);
      lens.updateMatrixWorld();
      batch.select(lens,matrix);
      return batch.count;
    };
    const front=face(-1);
    expect(front).toBeGreaterThan(240);
    expect(front).toBeLessThan(1200);
    expect(face(1)).toEqual(0);
    expect(face(-1)).toEqual(front);
    expect(mark.count).toBeGreaterThan(0);
    expect(grove.geometry.index).toBe(source);
    expect(source.count).toBe(count);
    geom.dispose();
    grove.geometry.dispose();
  });
});

it('follows a real moving skeleton and discards the entire figure on the following empty frame',()=>{
  const lake=new ShoreCopy(0,0,0,10);
  const {geom,figures:fig}=lake.build(900);
  const lens=new THREE.PerspectiveCamera(60,2,.12,100),matrix=reflectionMatrix(0);
  const hero=buildHumanoid(OUTFITS.wanderer,{unique:true,hero:true});
  lens.position.set(0,2,4);
  lens.lookAt(0,0,0);
  lens.updateMatrixWorld();
  const p=geom.getAttribute('position');
  function draw(x:number){
    hero.group.position.set(x,-.8,-1);
    fig!.begin(lens,matrix,0);
    if(fig!.near(hero.group.position,1.64))fig!.include(hero.mesh);
    return fig!.end(0);
  }
  const n=draw(0);
  expect(n).toBeGreaterThan(140);
  expect(n).toBeLessThan(2800);
  const x=p.getX(0);
  expect(draw(1)).toEqual(n);
  expect(p.getX(0)-x).toBeCloseTo(1,4);
  expect(draw(100)).toBe(0);
  expect(fig!.bodies).toBe(0);
  expect(draw(0)).toEqual(n);
  expect(p.getX(0)).toBeCloseTo(x,4);
  hero.dispose();
  geom.dispose();
});
