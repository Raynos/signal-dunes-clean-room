import { Object3D,Scene,Vector3 } from 'three';
import { expect,it } from 'vitest';
import { G } from '../src/core/g';
import { BladeTrail } from '../src/render/bladeTrail';

function blade(pair:boolean,flash=1) {
  const scene=new Scene(),right=new Object3D(),left=new Object3D();
  const tipR=new Object3D(),tipL=new Object3D();
  scene.add(right,left);
  right.position.set(.47,1.13,-2);
  left.position.set(-.47,1.1,-2);
  tipR.position.z=pair?-.38:-1.12;
  tipL.position.z=-.38;
  right.add(tipR);
  left.add(tipL);
  G.playerRig={handR:right,handL:left,tipR,tipL};
  G.player={alive:true} as any;
  G.ui={settings:{flash}};
  G.paused=false;
  const id=pair?'dag_1':'scim_1';
  const action={id,anim:id,t:pair?.045:.1,dur:pair?.24:.45};
  G.combat={action,stance:'melee',weaponClass:pair?'daggers':'scimitar'} as any;
  const trail=new BladeTrail(scene);
  const tick=()=>{
    trail.update(1/60);
    action.t+=1/60;
    right.rotateY(-.68);
    left.rotateY(.4);
  };
  return {right,left,tipR,tipL,tick,trail,mesh:trail.mesh};
}

it.each([false,true])('a moving edge ends on its own tip, dual %s',dual=>{
  const {tipR,tipL,tick,mesh}=blade(dual);
  tick();
  expect(mesh.visible).toBe(false);
  const a=tipR.getWorldPosition(new Vector3());
  const b=tipL.getWorldPosition(new Vector3());
  tick();
  expect(mesh.visible).toBe(true);
  const pos=mesh.geometry.attributes.position;
  const vertex=new Vector3();
  const hits=(point:Vector3)=>{
    for(let i=0;i<mesh.geometry.drawRange.count;i++){
      const index=mesh.geometry.index!.getX(i);
      if(vertex.fromBufferAttribute(pos,index).distanceTo(point)<.00001)return true;
    }
    return false;
  };
  expect(hits(a)).toBe(true);
  expect(hits(b)).toBe(dual);
  for(let i=0;i<20;i++)tick();
  expect(mesh.visible).toBe(false);
});

it('never draws across a teleport or a menu',()=>{
  const {right,mesh,tick}=blade(false);
  tick();tick();
  expect(mesh.visible).toBe(true);
  right.position.x+=10;
  tick();
  expect(mesh.visible).toBe(false);
  tick();
  expect(mesh.visible).toBe(true);
  G.paused=true;
  tick();
  expect(mesh.visible).toBe(false);
});

it('reduced flash keeps a fainter physical trace',()=>{
  const peak=(flash:number)=>{
    const {tick,mesh}=blade(true,flash);
    tick();tick();
    const color=mesh.geometry.attributes.color;
    let max=0;
    for(let i=0;i<color.count;i++)max=Math.max(max,color.getW(i));
    return max;
  };
  expect(peak(0)).toBeGreaterThan(0);
  expect(peak(0)).toBeLessThan(peak(1)*.5);
});

it('does not submit stationary glints',()=>{
  const {trail,mesh}=blade(false);
  for(let i=0;i<3;i++)trail.update(1/60);
  expect(mesh.visible).toBe(false);
});

it.each([30,60,120])('a spear thrust carries a glint through its exact tip at %d Hz',hz=>{
  const {right,tipR,trail,mesh}=blade(false);
  const action={id:'spear_1',anim:'spear_1',dur:.48,t:.14};
  G.combat={action,stance:'melee',weaponClass:'spear'} as any;
  G.camera={position:new Vector3(5,1,0)} as any;
  const end=new Vector3(),point=new Vector3();
  for(let i=0;i<=hz*.09;i++){
    right.position.z=-2-12*i/hz;
    action.t=.14+i/hz;
    trail.update(1/hz);
    if(!i)continue;
    expect(mesh.visible).toBe(true);
    tipR.getWorldPosition(end);
    const pos=mesh.geometry.attributes.position,color=mesh.geometry.attributes.color;
    let peak=0,width=0;
    for(let j=0;j<mesh.geometry.drawRange.count;j++){
      const index=mesh.geometry.index!.getX(j);
      point.fromBufferAttribute(pos,index);
      expect(point.z).toBeGreaterThanOrEqual(end.z-.0001);
      width=Math.max(width,Math.hypot(point.x-end.x,point.y-end.y));
      if(point.distanceTo(end)<.0001)peak=Math.max(peak,color.getW(index));
    }
    expect(width).toBeCloseTo(.045,4);
    expect(peak).toBeGreaterThan(.8);
  }
});

it('subdivides an overhead chop and keeps a bounded trace through the turn',()=>{
  const {right,trail,mesh}=blade(false);
  const action={id:'maul_1',anim:'maul_1',dur:1.04,t:.4};
  G.combat={action,stance:'melee',weaponClass:'maul'} as any;
  for(let i=0;i<5;i++){
    action.t=.4+i/30;
    right.rotation.x=1.48-.83*i;
    trail.update(1/30);
  }
  const pos=mesh.geometry.attributes.position;
  const point=new Vector3(),next=new Vector3();
  let longest=0;
  for(let j=0;j<mesh.geometry.drawRange.count;j+=3){
    for(let k=0;k<3;k++){
      point.fromBufferAttribute(pos,mesh.geometry.index!.getX(j+k));
      next.fromBufferAttribute(pos,mesh.geometry.index!.getX(j+(k+1)%3));
      longest=Math.max(longest,next.distanceTo(point));
    }
  }
  expect(mesh.visible).toBe(true);
  expect(longest).toBeLessThan(.38);
  expect(mesh.geometry.drawRange.count/3).toBeLessThan(400);
});

it('draws both sides of the duel in one mesh and drops the pennant when the captain recovers',()=>{
  const {trail,tick,tipL,tipR,mesh}=blade(true);
  const saved=G.threats;
  const grip=new Vector3(.36,1.52,0),tip=new Vector3(2.64,1.5,-1.36);
  const captain={id:201,eliteId:'captain_rusk',alive:true,mounted:false,
    atkPh:2,atk:{id:'rusk_feint'},bs:{grip,tip}};
  G.threats={duel:captain};
  const p=new Vector3();
  const seen=(end:Vector3)=>{
    for(let i=0;i<mesh.geometry.drawRange.count;i++){
      const j=mesh.geometry.index!.getX(i);
      if(p.fromBufferAttribute(mesh.geometry.attributes.position,j).distanceTo(end)<.00001)return true;
    }
    return false;
  };
  try{
    tick();
    const a=tipR.getWorldPosition(new Vector3()),b=tipL.getWorldPosition(new Vector3());
    tip.set(1.4,1.5,-2.4);
    tick();
    expect(mesh.visible).toBe(true);
    expect([a,b,tip].map(seen)).toEqual([true,true,true]);
    G.combat={action:null} as any;
    tip.set(-1.64,1.1,-1.69);
    trail.update(1/60);
    expect(mesh.visible).toBe(true);
    expect(seen(tip)).toBe(true);
    captain.atkPh=3;
    trail.update(1/60);
    expect(mesh.visible).toBe(false);
  }finally{G.threats=saved;}
});
