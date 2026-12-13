import { expect, it } from 'vitest';
import { Group, Mesh, Vector3 } from 'three';
import { castTower, resonator, roadVoice } from '../src/render/resonator';
import { ERG_ACCESS, SPIRE_ACCESSES } from '../src/world/spireAccess';
import { SPIRE_IDS } from '../src/world/zone';
import { MAT_ID } from '../src/render/undercroftStone';
import { VOICE_COLOR } from '../src/dungeon/signals';

it('gives each road one physical bell mark and a lit channel through the crown',()=>{
  expect(Object.keys(roadVoice)).toEqual([...SPIRE_IDS]);
  const kinds=new Set<number>();
  for(const voice of Object.values(roadVoice)){
    expect(VOICE_COLOR[voice]).toBeTruthy();
    const {body,far,rings,rotor}=castTower(voice);
    expect(rings).toHaveLength(3);
    expect(far%3).toBe(0);
    expect(far).toBeLessThan(body.index!.count/2);
    kinds.add(body.index!.count);
    for(const part of [body,rotor,...rings]){
      const index=part.index!;
      const positions=part.getAttribute('position');
      const normals=part.getAttribute('normal');
      const materials=part.getAttribute('aMat');
      const shades=part.getAttribute('aShade');
      expect(positions.count).toBe(materials.count);
      expect(positions.count).toBe(normals.count);
      expect(positions.count).toBe(shades.count);
      expect(Array.from(materials.array)).toContain(MAT_ID.signal_glass);
      expect(index.count%3).toBe(0);
      expect(index.array.every(n=>n<positions.count)).toBe(true);
      expect(positions.array.every(Number.isFinite)).toBe(true);
      expect(normals.array.every(Number.isFinite)).toBe(true);
      expect(shades.array.every(Number.isFinite)).toBe(true);
      part.computeBoundingSphere();
      expect(part.boundingSphere?.radius).toBeLessThan(25);
    }
  }
  expect(kinds.size).toBe(4);
});

it.each([ERG_ACCESS,...SPIRE_ACCESSES])('turns the key once, climbs through the bearings and leaves the road lit at $centre.name',access=>{
  const root=new Group();
  const set=resonator(root,access,59);
  const body=root.children[0] as Mesh;
  const far=new Vector3(400,2,400);
  const eye=new Vector3(access.keyLanding.x,61,access.keyLanding.z);
  set(false,1/60,0,eye,false);
  root.updateMatrixWorld(true);
  const key=body.children.find(n=>n.name.endsWith('four teeth'))!;
  const ring=body.children.find(n=>n.name.endsWith('resonator 0'))!;
  const beam=body.children.find(n=>n.name.endsWith('column of sound')) as Mesh;
  const lock=key.getWorldPosition(new Vector3());
  expect(Math.hypot(lock.x-access.socket.x,lock.z-access.socket.z)).toBeLessThan(.55);
  expect(key.visible && !beam.visible).toBe(true);
  const high=body.geometry.drawRange.count;
  const tilt=ring.rotation.x;
  const before=key.rotation.z;
  set(true,1/60,.02,eye,false);
  expect(key.rotation.z).toBeCloseTo(before,4);
  for(let i=1;i<=41;i++)set(true,1/60,i/60,eye,false);
  expect(key.rotation.z).toBeLessThan(-1.45);
  expect(beam.visible).toBe(false);
  for(let i=42;i<=200;i++)set(true,1/60,i/60,eye,false);
  expect(Math.abs(ring.rotation.x)).toBeLessThan(Math.abs(tilt));
  expect(key.rotation.z).toBeCloseTo(-Math.PI/2,4);
  expect(beam.visible).toBe(true);
  beam.geometry.computeBoundingBox();
  expect(beam.geometry.boundingBox!.max.y+beam.position.y+body.position.y).toBeLessThan(250);
  set(true,1/60,4,far,true);
  expect(key.visible).toBe(false);
  expect(body.geometry.drawRange.count).toBeLessThan(high);
  set(false,1/60,5,eye,true);
  expect(beam.visible).toBe(false);
  expect(key.rotation.z).toBeCloseTo(before,3);
  const reload=new Group();
  resonator(reload,access,59)(true,.001,0,eye,true);
  expect(reload.children[0].children.find(n=>n.name.endsWith('column of sound'))?.visible).toBe(true);
});
