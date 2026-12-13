import { describe, expect, test } from 'vitest';
import { Matrix4, Scene, Vector3 } from 'three';
import { Events } from '../src/core/events';
import { G } from '../src/core/g';
import { B, BONE_NAMES, OUTFITS, buildHumanoid, heroOutfit, humanoidGeometry } from '../src/entities/humanoidBody';
import { HumanoidAnimator, makeDrive } from '../src/entities/humanoidAnim';
import { PlayerRig } from '../src/entities/playerRig';
import { U } from '../src/render/atmosphere';
import { TerrainMesh } from '../src/world/terrainMesh';

describe('the face and clothing share the moving body', () => {
  test('all five worn tiers, the helmets, wrapped faces and hoods carry finite weights and real eye motion', () => {
    const outfits = [1,2,3,4,5].map(heroOutfit).concat(Object.values(OUTFITS));
    for(const [i,o] of outfits.entries()) {
      const g=humanoidGeometry(o,i<5), a=g.attributes;
      const used=new Set<number>();
      let broken=0, lights=0;
      for(let j=0;j<a.position.count;j++) {
        const s=4*j;
        let sum=0;
        for(let k=0;k<4;k++) {
          const joint=a.skinIndex.array[s+k], weight=a.skinWeight.array[s+k];
          if(joint>=BONE_NAMES.length||weight<0)broken++;
          if(weight>.1)used.add(joint);
          sum+=weight;
        }
        if(!Number.isFinite(sum)||Math.abs(1-sum)>1e-5)broken++;
        if(a.aFin.getX(j)===5) lights++;
      }
      for(const attr of Object.values(a))if(!attr.array.every(Number.isFinite))broken++;
      expect(broken).toBe(0);
      expect(g.index!.array.every(n=>n<a.position.count)).toBe(true);
      expect(lights).toBeGreaterThan(60);
      for(const bone of [B.jaw,B.browL,B.browR,B.lidL,B.lidR,B.irisL,B.irisR])expect(used.has(bone)).toBe(true);
    }
  });

  test('a glance anticipates the turn, the jaw moves in speech and a blink closes then reopens',()=>{
    const body=buildHumanoid(OUTFITS.wanderer,{hero:true}), b=body.bones;
    const anim=new HumanoidAnimator(body), d=makeDrive();
    anim.time=anim.idleSeed=0;
    d.lookYaw=.8;
    anim.update(1/60,d);
    expect(b.irisL.position.x).toBeLessThan(-.0009);
    expect(b.head.rotation.y).toBeLessThan(.08);
    d.action='n_talk';
    let min=1,jaw=0;
    for(let i=1;i<=162;i++){
      d.actionT=i/60;
      anim.update(1/60,d);
      min=Math.min(min,b.lidR.scale.y);
      jaw=Math.max(jaw,-b.jaw.rotation.x);
      expect(b.irisL.position.x).toBe(b.irisR.position.x);
    }
    expect(min).toBeLessThan(.02);
    expect(b.lidR.scale.y).toBeGreaterThan(.86);
    expect(jaw).toBeGreaterThan(.055);
    expect(b.head.rotation.y).toBeGreaterThan(.15);
    body.dispose();
  });

  test.each([30,60,120])('scarves stay behind the face through a turn, roll, sprint and camera jump at %i Hz',hz=>{
    G.scene=new Scene();
    G.events=new Events();
    const wind=U.uWind.value.clone();
    try {
      const rig=new PlayerRig();
      rig.anim.time=rig.anim.idleSeed=0;
      const {bones}=rig.body, inv=new Matrix4(), v=new Vector3();
      let clips=0,maxLength=0;
      for(let i=1;i<=hz*3;i++){
        const t=i/hz, d=rig.drive;
        U.uWind.value.set(Math.cos(t*2),1,Math.sin(t*2),.6);
        rig.group.position.set(t>2?111:0,0,-t*6);
        rig.group.rotation.y=t*Math.PI*1.5;
        d.mode=t<1.34||t>1.78?'ground':'dodge';
        d.speed=t>2.5?0:7;
        d.modeT=t-1.34;
        d.turn=4.7;
        rig.anim.update(1/hz,d);
        (rig as any).dress(1/hz,t,true);
        inv.copy(bones.head.matrixWorld).invert();
        for (const sheet of [rig.scarfA,rig.scarfB]) {
          const p=sheet.mesh.geometry.attributes.position;
          for(let j=0;j<p.count;j++) {
            v.fromBufferAttribute(p,j).applyMatrix4(inv);
            if(Math.abs(v.x)<.09&&v.z<.035&&v.y>-.02&&v.y<.21)clips++;
            maxLength=Math.max(maxLength,v.length());
          }
        }
      }
      expect(clips).toBe(0);
      expect(maxLength).toBeLessThan(1.12);
    } finally { U.uWind.value.copy(wind); }
  });
});

describe('the fifth note',()=>{
  test('grasp closes all three articulations independently and the support hand releases',()=>{
    const h=buildHumanoid(OUTFITS.wanderer,{hero:true}), b=h.bones;
    const a=new HumanoidAnimator(h),d=makeDrive();
    for(const [equipment,L,R] of [['maul',1,1],['bow',1,0],['scimitar',0,1],[null,0,0]] as const) {
      d.weapon=equipment;
      for(let i=0;i<45;i++)a.update(1/60,d);
      for (const [k,m,end,s,t] of [[b.knuckleL,b.middleL,b.tipL,1,L],[b.knuckleR,b.middleR,b.tipR,-1,R]] as const) {
        const motion=s*(k.rotation.z+m.rotation.z+end.rotation.z);
        if(t)expect(motion).toBeGreaterThan(2.9);
        else expect(motion).toBeLessThan(.74);
      }
    }
    h.dispose();
  });

  test.each([30,60,120])('moving crown carries sole, knee, Heart and hand at %i Hz',hz=>{
    G.scene=new Scene();G.events=new Events();
    const rig=new PlayerRig(), body=rig.body, b=body.bones;
    const v=new Vector3(), ground=new Vector3(), up=new Vector3(), socket=new Vector3();
    const actor=G.motor={pos:ground,vel:new Vector3(),yaw:0,speed:0,state:'ground',stateTime:0,grounded:true,groundNormal:up,carve:0} as any;
    const u=G.uzur={state:'heart',stateT:0,ritual:{feet:ground,palm:socket,yaw:0},onBoard:true,supportNormal:up};
    const inv=new Matrix4(), basis=new Matrix4(), spin=new Matrix4();
    const a=body.mesh.geometry.attributes;
    const soles:number[][]=[[],[]];
    for(let i=0;i<a.position.count;i++){
      if(a.position.getY(i)>.11)continue;
      if(a.skinIndex.getX(i)===B.footL)soles[0].push(i);
      if(a.skinIndex.getX(i)===B.footR)soles[1].push(i);
    }
    let drift=0, knee=0, finite=true, high=-1, hem=2, maxBoot=[0,0], minBoot=[1,1];
    for(let frame=0;frame<=4*hz;frame++){
      const t=u.stateT=frame/hz;
      G.time={now:t} as any;
      const yaw=u.ritual.yaw=actor.yaw=2.5*Math.sin(t);
      ground.set(38+Math.cos(2*t),76+6*Math.sin(t*2.3),-124+Math.sin(t));
      basis.makeRotationY(yaw).multiply(spin.makeRotationX(-.19*Math.sin(t*4.1)));
      up.set(0,1,0).applyMatrix4(basis);
      socket.set(.23,.32,-.62).applyMatrix4(basis).add(ground);
      rig.update(1/hz);
      if(t<1.26)continue;
      const tip=rig.group.getObjectByName('Fifth Voice • Heart')!;
      drift=Math.max(drift,rig.handR.getWorldPosition(v).distanceTo(socket),tip.getWorldPosition(v).distanceTo(socket));
      knee=Math.max(knee,Math.abs(b.shinR.getWorldPosition(v).sub(ground).dot(up)-.074));
      inv.copy(rig.group.matrixWorld).invert();
      if(frame%3===0) {
        for(let side=0;side<2;side++){
          let height=2;
          for(const i of soles[side]) {
            body.mesh.applyBoneTransform(i,v.fromBufferAttribute(a.position,i));
            height=Math.min(height,v.y);
          }
          minBoot[side]=Math.min(minBoot[side],height);
          maxBoot[side]=Math.max(maxBoot[side],height);
        }
        for(const cloth of [rig.scarfA,rig.scarfB,rig.cloak]){
          const p=cloth.mesh.geometry.attributes.position;
          const anchor=v.fromBufferAttribute(p,0).applyMatrix4(inv).y;
          for(let i=0;i<p.count;i++) {
            const y=v.fromBufferAttribute(p,i).applyMatrix4(inv).y;
            hem=Math.min(hem,y);
            if(cloth!==rig.cloak)high=Math.max(high,y-anchor);
          }
        }
        for(const part of Object.values(b))if(!part.matrixWorld.elements.every(Number.isFinite))finite=false;
      }
    }
    expect(finite).toBe(true);
    expect(drift).toBeLessThan(.001);
    expect(knee).toBeLessThan(.012);
    expect.soft(Math.min(...minBoot)).toBeGreaterThan(-.009);
    expect.soft(Math.max(...maxBoot)).toBeLessThan(.01);
    expect.soft(hem).toBeGreaterThan(-.006);
    expect(high).toBeLessThan(.16);
    body.dispose();
    delete G.uzur;
  });
});

test('a turning sole carries heel and toe contact onto a moving surface',()=>{
  const courier=buildHumanoid(OUTFITS.wanderer,{hero:true});
  const {group,bones}=courier;
  const rig={group,body:courier};
  const sample=()=>TerrainMesh.prototype.contact(rig);
  try {
    group.position.set(-123.3,85.1,-14.3);
    group.rotation.set(.14,.76,.05);
    bones.footL.rotation.x=-.52;
    group.updateMatrixWorld(true);
    sample();
    for(const [joint,heel,toe] of [
      [bones.footL,U.uLeftHeel,U.uLeftToe],
      [bones.footR,U.uRightHeel,U.uRightToe],
    ] as const){
      const h=joint.worldToLocal(heel.value.clone()), t=joint.worldToLocal(toe.value.clone());
      expect(h.distanceTo(new Vector3(0,-.075,.028))).toBeLessThan(1e-6);
      expect(t.distanceTo(new Vector3(0,-.071,-.155))).toBeLessThan(1e-6);
    }
    expect(Math.abs(U.uLeftHeel.value.y-U.uLeftToe.value.y)).toBeGreaterThan(.04);
  } finally {
    group.visible=false;
    sample();
    courier.dispose();
  }
  for(const u of [U.uLeftHeel,U.uRightHeel,U.uLeftToe,U.uRightToe])expect(u.value.y).toBeLessThan(-900);
});

test.each([30,60,120])('hauls the right fist past the elbow and reaches with the free hand at %i Hz',hz=>{
  const body=buildHumanoid(OUTFITS.wanderer,{hero:true}), b=body.bones;
  const anim=new HumanoidAnimator(body), d=makeDrive();
  d.mode='grapple';d.lashGrip=new Vector3(.19,16,-6);
  const right=new Vector3(), left=new Vector3(), last=new Vector3();
  function tick(){
    d.modeT+=1/hz;
    anim.update(1/hz,d);
    b.handR.getWorldPosition(right);
    b.handL.getWorldPosition(left);
  }
  for(let i=0;i<hz;i++)tick();
  const high=right.y;
  let speed=0;
  for(let i=1;i<=hz;i++){
    last.copy(right);
    const t=Math.min(1,i/hz*2.4);
    d.lashGrip.set(-.22,3.25-2.87*t,-1+3*t);
    tick();
    speed=Math.max(speed,right.distanceTo(last)*hz);
  }
  expect(high-right.y).toBeGreaterThan(.45);
  expect(left.z).toBeLessThan(right.z-.24);
  expect(speed).toBeLessThan(7);
  body.dispose();
});
