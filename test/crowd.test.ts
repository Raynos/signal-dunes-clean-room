import { describe,expect,test } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
import { buildHumanoid, OUTFITS } from '../src/entities/humanoidBody';
import { Clatter } from '../src/render/creatures/clatter';
import { crowdDetail,reducedSkin } from '../src/render/crowd';

describe('distant skin',()=>{
  test('coarsens the existing skin without touching the bind samples or collapsing across moving joints',()=>{
    const actor=new Clatter();
    try {
      const g=actor.mesh.geometry;
      const reduced=reducedSkin(g,.123);
      expect(reduced.index!.count).toBeLessThan(.48*g.index!.count);
      expect(reduced.attributes.skinIndex).toBe(g.attributes.skinIndex);
      expect(reduced.attributes.skinWeight).toBe(g.attributes.skinWeight);
      expect(reduced.attributes.valve).toBe(g.attributes.valve);
      const a=reduced.index!.array;
      let valid=true;
      for(let i=0;i<a.length;i+=3){
        if(a[i]===a[i+1]||a[i]===a[i+2]||a[i+1]===a[i+2])valid=false;
      }
      expect(valid).toBe(true);
    }finally{actor.dispose();}
  });
  test('a distant porter can lose subpixel seams without cutting the lead or a face in dialogue',()=>{
    const porter=buildHumanoid(OUTFITS.villager),hero=buildHumanoid(OUTFITS.wanderer,{hero:true});
    const scene=new Scene(), camera=new PerspectiveCamera(60,1,.1,400);
    scene.add(porter.group,hero.group);
    const source=porter.mesh.geometry, player=hero.mesh.geometry;
    const move=(z:number)=>{
      camera.position.z=z;
      crowdDetail(scene,camera,600);
      return porter.mesh.geometry;
    };
    try{
      expect(move(9.99)).toBe(source);
      const mid=move(11);
      expect(mid.index!.count).toBeLessThan(source.index!.count*.7);
      expect(mid.attributes.skinIndex).toBe(source.attributes.skinIndex);
      expect(mid.attributes.aFin).toBe(source.attributes.aFin);
      expect(move(9.9)).toBe(mid);
      expect(move(8.31)).toBe(source);
      const street=move(18.5);
      expect(street.index!.count).toBeLessThan(mid.index!.count);
      expect(hero.mesh.geometry).toBe(player);
      expect(move(1)).toBe(source);
    }finally{porter.dispose();hero.dispose();}
  });
  test('the lens restores original geometry and respects a new outfit',()=>{
    const scene=new Scene(), cam=new PerspectiveCamera(60,1,.1,2000);
    const subject=new Clatter();
    scene.add(subject.root);
    try {
      const mesh=subject.mesh, original=mesh.geometry;
      cam.position.z=154;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).not.toBe(original);
      const far=mesh.geometry;
      cam.position.z=34;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).not.toBe(far);
      cam.position.z=8;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(original);
      const replacement=original.clone();
      cam.position.z=154;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(far);
      mesh.geometry=replacement;
      crowdDetail(scene,cam,520);
      cam.position.z=0;
      crowdDetail(scene,cam,520);
      expect(mesh.geometry).toBe(replacement);
      replacement.dispose();
    }finally{subject.dispose();}
  });
});
