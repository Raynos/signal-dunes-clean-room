import { expect,it } from 'vitest';
import { Mesh,MeshStandardMaterial,SkinnedMesh,Vector3 } from 'three';
import { clearPassage,crossing,registerPasser } from '../src/render/passing';
import { makeCamel } from '../src/render/creatures/camel';
import { makeHumanEnemy,makeHumanKind,makeNpc,type HumanVisual } from '../src/render/humans';

const feet=new Vector3(),eye=new Vector3(0,1.8,5),centre=new Vector3(0,0,2.5);
it('tests only the finite eye-to-courier segment, including vertical separation',()=>{
  expect(crossing(eye,feet,0,1.5,2,.54)).toBe(1);
  expect(crossing(eye,feet,.69,1.5,2,.54)).toBeGreaterThan(0);
  for(const p of [[0,1,-1],[0,1.8,6.1],[1.6,1.5,4],[0,3.6,2],[0,-1,3]]){
    expect(crossing(eye,feet,p[0],p[1],p[2],.54)).toBe(0);
  }
  expect(crossing(feet.clone().setY(1.22),feet,0,1.1,0,.54)).toBe(0);
});
it('eases across nine ticks, clears for dialogue and allows an immediate new approach',()=>{
  const skin=(makeNpc('imra') as HumanVisual);
  try{
    let a=0;
    for(let i=0;i<9;i++) {
      const k=clearPassage(skin.body.mesh,centre,eye,feet,1/60)!;
      expect(k).toBeGreaterThan(a);
      expect(k-a).toBeLessThanOrEqual(.112);
      a=k;
    }
    expect(a).toBeGreaterThan(.91);
    expect(clearPassage(skin.body.mesh,new Vector3(3,0,2.5),eye,feet,.15)).toBe(0);
    expect(clearPassage(skin.body.mesh,centre,eye,feet,.1)).toBeGreaterThan(.5);
    clearPassage(skin.body.mesh,centre,eye,undefined,.016);
    expect(clearPassage(skin.body.mesh,centre,eye,feet,.015)).toBeCloseTo(.1);
  }finally{skin.dispose();}
});
it('includes the lead drover, guard and goods but never a hostile, saddle or captain',()=>{
  const allies=['drover','guard'].map(k=>makeHumanKind(k,8) as HumanVisual);
  const hostile=makeHumanEnemy('rider') as HumanVisual;
  const train=makeCamel({packs:true}),saddle=makeCamel({saddled:true}),banner=makeCamel({packs:true,armoured:true,captain:true});
  try{
    for(const body of [train.mesh,...allies.map(a=>a.body.mesh)])expect(clearPassage(body,centre,eye,feet,.15)).toBeGreaterThan(.9);
    for(const body of [saddle.mesh,banner.mesh,hostile.body.mesh])expect(clearPassage(body,centre,eye,feet,.15)).toBeUndefined();
  }finally{for(const v of [...allies,train,saddle,banner,hostile])v.dispose();}
});
it('keeps the mask local when a trip through the gate ends and the props are shared',()=>{
  const skin=new SkinnedMesh(undefined,new MeshStandardMaterial()),mat=new MeshStandardMaterial();
  const bag=new Mesh(undefined,mat),cord=new Mesh(undefined,mat),stall=new Mesh(undefined,mat);
  skin.add(bag,cord);
  registerPasser(skin);
  expect(bag.material).toBe(cord.material);
  expect(bag.material).not.toBe(stall.material);
  expect(bag.material.customProgramCacheKey()).toContain(':passer');
  expect(stall.material.customProgramCacheKey()).not.toContain(':passer');
  let disposed=0;
  bag.material.addEventListener('dispose',()=>disposed++);
  mat.addEventListener('dispose',()=>disposed+=10);
  skin.material.dispose();
  expect(disposed).toBe(1);
  mat.dispose();
});
