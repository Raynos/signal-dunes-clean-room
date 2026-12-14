import { Vector3 } from 'three';
import { expect,it } from 'vitest';
import { makeEcho } from '../src/render/creatures/critters';

const up=new Vector3(0,1,0);
const axis=(v:ReturnType<typeof makeEcho>,name:string)=>up.clone()
  .transformDirection(v.bones.find(b=>b.name===name)!.matrixWorld);

it.each([true,false])('the hovering note warns by plane and goes dark on the floor, Discord %s',rare=>{
  const v=makeEcho({rare});
  const at=new Vector3();
  const update=()=>{
    for(let j=0;j<24;j++)v.update(1/60);
    v.root.updateMatrixWorld(true);
    expect(v.point('center',at)).toBe(true);
  };
  try{
    Object.assign(v.pose,{beat:'echo_ring',action:'cast',actionT:.77,opening:.77,altitude:1.4});
    update();
    expect(Math.abs(at.y-(1.4+v.height*.625))).toBeLessThan(.065);
    for(const name of ['ringA','ringB','ringC'])expect(axis(v,name).y).toBeGreaterThan(.98);
    v.pose.beat='echo_pulses';
    update();
    for(const name of ['ringA','ringB','ringC'])expect(axis(v,name).z).toBeGreaterThan(.98);
    expect(v.fx.uGlowCol.value.length()).toBeGreaterThan(1);
    Object.assign(v.pose,{action:'die',dead:1,altitude:0});
    update();
    expect(at.y).toBeLessThan(.18);
    expect(v.fx.uGlowCol.value.length()).toBe(0);
    const q=new Vector3();
    let min=Infinity,max=-Infinity;
    for(let j=0;j<v.mesh.geometry.attributes.position.count;j++){
      v.mesh.getVertexPosition(j,q).applyMatrix4(v.mesh.matrixWorld);
      min=Math.min(min,q.y);max=Math.max(max,q.y);
    }
    expect(min).toBeGreaterThan(-.02);
    expect(max).toBeLessThan(.32);
    expect(v.mesh.geometry.index!.count/3).toBeLessThan(3000);
  }finally{v.dispose();}
});
