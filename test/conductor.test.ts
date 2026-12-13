import { test, expect } from 'vitest';
import * as THREE from 'three';
import { Conductor } from '../src/render/creatures/conductor';
import { choirRig } from '../src/render/creatures/carillon';
import { CantorPose, gesture, toWorld } from '../src/combat/duelPose';

test('the live Cantor shows the four wrists, baton and weak aperture at the positions that resolve combat',()=>{
  const v=new Conductor();
  const score=new CantorPose();
  const root=new THREE.Group();
  root.position.set(-24,3.5,172);
  root.add(v.root);
  const seen=new THREE.Vector3(), goal=new THREE.Vector3();
  let worst=0, mismatches=0;
  function check(point:string,local:THREE.Vector3) {
    if(!v.point(point,seen)) mismatches++;
    toWorld(goal,local,root.position,root.rotation.y);
    worst=Math.max(worst,seen.distanceTo(goal));
  }
  for(const beat of ['hymn_ring','choir_beam','baton_sweep','quad_slash','tempo_step','crescendo','cantor_silence']) {
    for(const side of [-1,1]) for(const phase of [1,2,3]) for(let k=0;k<=40;k++) {
      root.rotation.y=side*(2.95+k/66);
      const p=v.pose;
      p.beat=beat;
      p.side=side;
      p.opening=+(beat==='cantor_silence');
      gesture(p,phase,k/40);
      score.solve(p);
      v.update(1/60);
      for(let i=0;i<4;i++)check('wrist'+i,score.wrist[i]);
      check('baton',score.tip);
      check('chest',score.chest);
      if(beat==='choir_beam' && v.song.value.y!==score.anchor+1) mismatches++;
      if(v.song.value.x!==p.opening)mismatches++;
    }
  }
  expect(mismatches).toBe(0);
  expect(worst).toBeLessThan(1e-5);
  v.dispose();
});

test('the mask, four independent hands and sliding keys share one finite skinned surface',()=>{
  const v=new Conductor();
  const g=v.mesh.geometry;
  const count=g.attributes.position.count;
  expect(g.groups.length).toBe(0);
  expect(g.index!.count).toBeGreaterThan(10000);
  for(const attr of Object.values(g.attributes)) {
    expect(attr.count).toBe(count);
    expect(attr.array.every(Number.isFinite)).toBe(true);
  }
  const attached=new Set(g.attributes.skinIndex.array);
  for(const {palm,digits,loop} of choirRig.arms) {
    expect(attached.has(palm)).toBe(true);
    expect(attached.has(digits)).toBe(true);
    expect(attached.has(loop)).toBe(true);
  }
  v.pose.beat='cantor_silence';
  v.pose.gesture='active';
  v.pose.progress=1;
  v.pose.opening=1;
  v.update(1/30);
  const hub=v.bones[choirRig.socket].position;
  expect(hub.y).toBeCloseTo(1.56);
  for(const plate of choirRig.leaves)expect(v.bones[plate].position.distanceTo(hub)).toBeGreaterThan(.26);
  v.dispose();
});
