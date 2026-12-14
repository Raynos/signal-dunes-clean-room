import * as THREE from 'three';
import { expect,it } from 'vitest';
import { G } from '../src/core/g';
import { U } from '../src/render/atmosphere';
import { buildKiteMigration } from '../src/world/dressing/kiteMigration';

// The first visible frame of Kite Migration on the west descent used
// to stop the entire frame loop, before the hunt even spawned a bird.
it('compiles both the migrating flock and its shadows with the shared fog',()=>{
  const scene=new THREE.Scene();
  const tick=buildKiteMigration(scene);
  const before={happenings:G.happenings,quests:G.quests,terrain:G.terrain};
  let step='approach';
  try{
    Object.assign(G,{
      happenings:{active:{id:'kite_migration',questId:'test',site:{x:-198,z:-197},elapsed:.03}},
      quests:{currentStep:()=>({id:step})},
      terrain:{heightAt:()=>2,normalAt:(_x:number,_z:number,v:THREE.Vector3)=>v.set(0,1,0)},
    });
    const flock=scene.getObjectByName('Migrating carrion kites')!;
    expect(flock.visible).toBe(false);
    tick();
    expect(flock.visible).toBe(true);
    const seen=new Set<THREE.Material>();
    flock.traverse(o=>{
      if(!(o instanceof THREE.InstancedMesh))return;
      expect(o.instanceMatrix.array.every(Number.isFinite)).toBe(true);
      const mat=o.material as THREE.Material;
      if(seen.has(mat))return;
      seen.add(mat);
      const lit=mat instanceof THREE.MeshLambertMaterial;
      const lib=lit?THREE.ShaderLib.lambert:THREE.ShaderLib.basic;
      const shader={vertexShader:lib.vertexShader,fragmentShader:lib.fragmentShader,uniforms:{}} as any;
      mat.onBeforeCompile(shader,{} as THREE.WebGLRenderer);
      expect(shader.uniforms.uSunDir).toBe(U.uSunDir);
      expect(shader.fragmentShader).toContain('#include <fog_fragment>');
      if(!lit)expect(shader.fragmentShader).toBe(lib.fragmentShader);
    });
    expect(seen.size).toBe(2);
    step='swarm';tick();
    expect(flock.visible).toBe(false);
  }finally{Object.assign(G,before);}
});
