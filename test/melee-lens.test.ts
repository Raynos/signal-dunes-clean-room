import * as THREE from 'three';
import { beforeAll,afterEach, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { CameraRig } from '../src/entities/cameraRig';
import { PlayerMotor } from '../src/entities/playerMotor';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { Events } from '../src/core/events';

beforeAll(async()=>{
  await initPhysics();
  addStaticBox(0,-1,0,28,1,28);
  G.physics.step();
});
afterEach(()=>(G.motor as PlayerMotor).dispose());

function view(aspect:number,hz:number,locked=false,reduced=false){
  G.events=new Events();
  G.time={now:0,real:0,frame:0,dt:1/hz,rawDt:1/hz,scale:1};
  G.paused=false;
  const motor=G.motor=new PlayerMotor();
  motor.plantFeet(new THREE.Vector3(0,.01,0),new THREE.Vector3(0,1,0),0);
  G.camera=new THREE.PerspectiveCamera(55,aspect,.12,6000);
  const look={yaw:0,pitch:0};
  G.input={device:'kbm',consumeLook:()=>look} as any;
  const target={id:7,alive:true,remove:false,targetable:true,kind:'enemy',pos:new THREE.Vector3(0,.01,-6),
    radius:.55,height:.7, aimPoint(out:THREE.Vector3){return out.copy(this.pos).add(new THREE.Vector3(0,this.height*.55,0));}};
  const combat={stance:'melee',inCombat:true,softTarget:target,lockTarget:locked?target:null,aimingLash:false};
  G.combat=combat as any;
  G.ui={settings:{shake:0,reduceMotion:reduced}};
  const rig=G.cam=new CameraRig();
  rig.snap(0,-.14);
  const step=()=>{
    G.time.now+=1/hz;G.time.real+=1/hz;G.time.frame++;
    rig.update(1/hz);
  };
  return {rig,combat,target,look,step};
}

// Sample a capsule around the head, torso and shins in the camera's
// centre-to-body sightline. A tiny foe hidden by the courier's hip can
// still project perfectly near the middle of the screen.
function separation(p:THREE.Vector3) {
  const camera=G.camera.position,ray=p.clone().sub(camera).normalize(),a=new THREE.Vector3();
  let min=Infinity;
  for(let h=.29;h<1.66;h+=.03){
    a.copy(G.motor.pos);
    a.y+=h;
    a.sub(camera);
    a.addScaledVector(ray,-a.dot(ray));
    min=Math.min(min,a.length());
  }
  return min;
}

for(const hz of [30,60,120])for(const locked of [false,true])it.each([.46,1.60,2.16])('sees the skitter over the blade at aspect %f, lock '+locked+' at '+hz+' Hz',aspect=>{
  const {rig,target,step}=view(aspect,hz,locked);
  const contact=new THREE.Vector3(),body=new THREE.Vector3();
  let closest=Infinity,edge=0,rate=0,prior:THREE.Quaternion|undefined;
  for(let i=0;i<2*hz;i++){
    target.pos.z=-Math.max(1.29,6-i/hz*7);
    step();
    const rot=G.camera.quaternion;
    if(prior)rate=Math.max(rate,rot.angleTo(prior)*hz);
    prior=rot.clone();
    if(i/hz<.68)continue;
    target.aimPoint(contact);
    closest=Math.min(closest,separation(contact));
    contact.project(G.camera);
    body.set(0,1.12,0).project(G.camera);
    edge=Math.max(edge,Math.abs(body.x),Math.abs(body.y),Math.abs(contact.x),Math.abs(contact.y));
  }
  if(process.env.DUEL_TRACE)console.log({locked,aspect,closest,edge,rate});
  expect(closest).toBeGreaterThan(.36);
  expect(edge).toBeLessThan(.8);
  expect(rate).toBeLessThan(3.9);
  if(!locked){
    expect(rig.yaw).toBeCloseTo(0);
    expect(rig.pitch).toBeCloseTo(-.14);
  }
});

it.each([false,true])('keeps manual aim through a finishing cut, reduced %s',reduced=>{
  const {target,rig,step,look}=view(.46,60,false,reduced);
  target.pos.z=-1.35;
  let maxRate=0;
  for(let i=0;i<60;i++) {
    const before=G.camera.quaternion.clone();
    step();
    if(i)maxRate=Math.max(maxRate,before.angleTo(G.camera.quaternion)*60);
  }
  expect(maxRate).toBeLessThan(reduced?2.4:3.4);
  const dir=()=>G.camera.getWorldDirection(new THREE.Vector3());
  const from=dir();
  target.alive=false;
  look.yaw=.067;
  look.pitch=.035;
  step();
  const to=dir();
  expect(Math.atan2(-to.x,-to.z)-Math.atan2(-from.x,-from.z)).toBeCloseTo(.067,4);
  expect(Math.asin(to.y)-Math.asin(from.y)).toBeCloseTo(.035,4);
  look.pitch=look.yaw=0;
  for(let i=0;i<90;i++)step();
  expect(Math.asin(dir().y)).toBeCloseTo(rig.pitch,4);
  expect(Math.atan2(-dir().x,-dir().z)).toBeCloseTo(rig.yaw,4);
});

it.each(['tall','behind','cast','bow','mount','look'])('keeps the third-person horizon for %s',reason=>{
  const {target,rig,combat,step,look}=view(1.6,60);
  target.pos.z=-1.28;
  if(reason==='tall')target.height=1.81;
  if(reason==='behind')target.pos.z=1.28;
  if(reason==='cast')combat.aimingLash=true;
  if(reason==='bow')combat.stance='ranged';
  if(reason==='mount')rig.mode='mount';
  if(reason==='look')look.yaw=.001;
  for(let i=0;i<60;i++)step();
  const dir=G.camera.getWorldDirection(new THREE.Vector3());
  expect(Math.asin(dir.y)).toBeCloseTo(rig.pitch,4);
  expect(Math.atan2(-dir.x,-dir.z)).toBeCloseTo(rig.yaw,4);
});

for (const hz of [30,60,120]) for (const sign of [-1,1]) it.each([.46,1.6,2.17])(
  'shares a full hand-steered turn at aspect %f, direction '+sign+' at '+hz+' Hz', aspect=>{
    const {target,rig,combat,look,step}=view(aspect,hz,true,sign<0);
    combat.stance = sign<0 ? 'none' : 'melee';
    target.pos.z = -1.5;
    for (let i=0;i<hz;i++) step();
    const heading = rig.yaw, pitch = rig.pitch;
    look.yaw = sign*2*Math.PI/(4*hz);
    let edge=0, speed=0;
    const eye = G.camera.position.clone();
    for (let i=0;i<4*hz;i++) {
      target.pos.z = -1.5 - 3.75 * (1 - Math.exp(-i/hz));
      step();
      for (const p of [target.pos.clone().setY(.31),new THREE.Vector3(0,1.55,0)]) {
        p.project(G.camera);
        edge=Math.max(edge,Math.abs(p.x),Math.abs(p.y));
      }
      speed=Math.max(speed,eye.distanceTo(G.camera.position)*hz);
      eye.copy(G.camera.position);
    }
    expect(rig.yaw-heading).toBeCloseTo(sign*Math.PI*2,5);
    expect(rig.pitch).toBeCloseTo(pitch,5);
    expect(edge).toBeLessThan(.96);
    expect(speed).toBeLessThan(16);
  });
