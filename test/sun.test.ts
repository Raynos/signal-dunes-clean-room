import { expect, test } from 'vitest';
import * as THREE from 'three';
import { directLightChunk, snapLight } from '../src/render/sunDepth';
import { replaceChunk } from '../src/render/air';
import { SleeperRig } from '../src/entities/sleeperRig';

test('shadow centre is quantized along the two directions in the light plane',()=>{
  const sun = new THREE.Vector3(.32,.52,-.7).normalize();
  const right = new THREE.Vector3(0,1,0).cross(sun).normalize();
  const up = sun.clone().cross(right);
  const p = new THREE.Vector3(5.33,-3.1,.61);
  const q = snapLight(p,sun,1/32,new THREE.Vector3());
  for(const axis of [right,up]) {
    const texel = q.dot(axis)*32;
    expect(texel).toBeCloseTo(Math.round(texel));
  }
  expect(q.dot(sun)).toBeCloseTo(p.dot(sun));
});

test('combined direct light is patched at exactly one marker',()=>{
  expect(directLightChunk()).toContain('min(sdVisibility,');
  expect(()=>replaceChunk('abc','xy','')).toThrow();
  expect(()=>replaceChunk('abcabc','bc','')).toThrow();
});

test('the intact summit uses no hidden body triangles or palette updates',()=>{
  const rig = new SleeperRig();
  const [body,shell] = rig.stone;
  rig.update(1/60,0);
  const count = body.mesh.geometry.drawRange.count;
  const rev = body.revision;
  expect(count).toBeLessThan(1600);
  expect(shell.mesh.visible).toBe(true);
  rig.update(1/60,1);
  expect(body.revision).toBe(rev);
  rig.setShellIntact(false);
  rig.update(1/60,1.1);
  expect(body.mesh.geometry.drawRange.count).toBeGreaterThan(count);
  expect(body.revision).toBeGreaterThan(rev);
});
