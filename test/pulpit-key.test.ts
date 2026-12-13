import { expect, it } from 'vitest';
import { Mesh, Vector3 } from 'three';
import { gesture } from '../src/combat/duelPose';
import { keyRing } from '../src/entities/roadBelt';
import { HumanVisual, makeHumanEnemy } from '../src/render/humans';

it('keeps the loose casting attached to the skinned leather through both sides of every attack',()=>{
  const captain=makeHumanEnemy('captain_rusk',{elite:true}) as HumanVisual;
  const key=captain.root.getObjectByName('Pulpit Key') as Mesh;
  const {mesh,outfit}=captain.body;
  const target=new Vector3().fromArray(keyRing(outfit.build).at).multiplyScalar(.001);
  const point=new Vector3(), pin=new Vector3();
  const pos=mesh.geometry.getAttribute('position');
  let vertex=-1;
  for(let i=0;i<pos.count;i++)if(point.fromBufferAttribute(pos,i).distanceTo(target)<1e-6)vertex=i;
  try {
    expect(vertex).toBeGreaterThan(-1);
    captain.root.position.set(190,5,-2);
    captain.root.rotation.y=Math.PI/2;
    const p=captain.pose;
    let worst=0, count=0;
    for(const attack of ['pass','hook','return','feint','heel']){
      const mounted=attack==='pass'||attack==='hook';
      for(const side of [-1,1])for(const phase of [1,2,3])for(const t of [0,.25,.5,.75,1]){
        Object.assign(p,{beat:'rusk_'+attack,mounted,side,action:mounted?'ride':phase===1?'windup':'attack2',actionT:t});
        gesture(p,phase,t);
        captain.update(1/60);
        captain.root.updateMatrixWorld(true);
        mesh.getVertexPosition(vertex,point).applyMatrix4(mesh.matrixWorld);
        key.getWorldPosition(pin);
        worst=Math.max(worst,pin.distanceTo(point));
        if(key.visible)count++;
      }
    }
    expect(count).toBe(150);
    expect(worst).toBeLessThan(.0001);
    expect(key.geometry.index!.count/3).toBeLessThan(2300);
  } finally { captain.dispose(); }
});

it('leaves the belt on a knockdown and loses the key only on defeat',()=>{
  const captain=makeHumanEnemy('captain_rusk') as HumanVisual;
  const other=makeHumanEnemy('rider_gilded') as HumanVisual;
  const key=captain.root.getObjectByName('Pulpit Key') as Mesh;
  let disposed=0;
  key.geometry.addEventListener('dispose',()=>disposed++);
  try {
    expect(other.root.getObjectByName(key.name)).toBeUndefined();
    for(const dead of [-1,0,.3,1.6,3.8,-1]){
      Object.assign(captain.pose,{action:'down',dead});
      captain.update(1/60);
      expect(key.visible).toBe(dead<0);
    }
  } finally {captain.dispose();other.dispose();}
  expect(disposed).toBe(1);
  expect(key.parent).toBeNull();
});
