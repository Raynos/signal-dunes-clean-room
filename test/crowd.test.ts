import { describe,expect,test } from 'vitest';
import { PerspectiveCamera, Scene } from 'three';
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
