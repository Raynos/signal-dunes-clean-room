import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { gripBloom } from '../src/render/shoulderStone';
import { CameraRig } from '../src/entities/cameraRig';
import { Cantor, CANTOR_TUNING } from '../src/boss/cantor';
import { CantorPose, toWorld } from '../src/combat/duelPose';
import { UNDERCROFT_LAYOUT } from '../src/dungeon/layout';
import { Undercroft } from '../src/dungeon/dungeon';
import { SLEEPER } from '../src/world/zone';
import { Events } from '../src/core/events';
import { PlayerMotor } from '../src/entities/playerMotor';
import { addStaticBox, initPhysics, QUERY_WORLD } from '../src/core/physics';
import { angleDelta } from '../src/core/math';

beforeAll(async()=>{
  await initPhysics();
  addStaticBox(0,-1,0,120,1,120);
  addStaticBox(40,4,2.5,3,6,.2);
  addStaticBox(45,4,0,.2,6,6);
  G.physics.step();
});
function stage(aspect:number,x=0) {
  G.events = new Events();
  G.time = {now:0,real:0,frame:0,dt:0,rawDt:0,scale:1};
  G.paused = false;
  G.motor = new PlayerMotor();
  G.motor.pos.set(x,.01,0);
  G.camera = new THREE.PerspectiveCamera(55,aspect,.12,6000);
  const look = {yaw:0,pitch:0};
  G.input = {device:'kbm',consumeLook:()=>look} as any;
  const target = {id:11,alive:true,remove:false,targetable:true,pos:new THREE.Vector3(0,.01,-10),
    radius:1.8, aimPoint(out:THREE.Vector3) { return out.copy(this.pos).add(new THREE.Vector3(0,1.42,0)); }};
  const combat = {lockTarget:target as typeof target|null, aimingLash:false};
  G.combat = combat as any;
  G.ui = {settings:{shake:1}};
  const rig = new CameraRig();
  G.cam = rig;
  return {rig,target,combat,look};
}

test.each([.46,1.6,2.16])('locked crossing and return at aspect %f',aspect=>{
  const {rig,target} = stage(aspect);
  const hero = new THREE.Vector3(0,1.12,0);
  let heroOutside = 0, lost = 0, longest = 0, step = 0, last = 0, worst = 0;
  for (let i=0;i<300;i++) {
    const p = Math.max(0,Math.min(1,(i-60)/65));
    const q = Math.max(0,Math.min(1,(i-175)/65));
    target.pos.set(1.8*Math.sin((p+q)*Math.PI),.01,-10+19*(p-q));
    rig.update(1/60);
    const aim = target.aimPoint(new THREE.Vector3()).project(G.camera);
    const body = hero.clone().project(G.camera);
    if (aim.z>1 || Math.abs(aim.x)>1 || Math.abs(aim.y)>1) { step++; lost++; } else step=0;
    longest = Math.max(step,longest);
    if (body.z>1 || Math.abs(body.x)>.95 || Math.abs(body.y)>.95) heroOutside++;
    worst=Math.max(worst, Math.abs(angleDelta(last,rig.yaw)));
    last=rig.yaw;
  }
  if (process.env.LENS_TRACE) console.log({aspect,lost,longest,heroOutside,worst});
  expect(heroOutside).toBe(0);
  expect(longest).toBeLessThanOrEqual(5);
  expect(worst).toBeLessThan(.12);
});

test('manual look, held lash and first person retain pointing control',()=>{
  const {rig,combat,target,look} = stage(1.6);
  for(let i=0;i<50;i++) rig.update(1/60);
  look.yaw = .22; look.pitch = -.09;
  const y = rig.yaw, p = rig.pitch;
  rig.update(1/60);
  expect(rig.yaw-y).toBeCloseTo(.22);
  expect(rig.pitch-p).toBeCloseTo(-.09);
  look.yaw = look.pitch = 0;
  target.pos.x+=6;
  combat.aimingLash = true;
  for(let i=0;i<100;i++) rig.update(1/60);
  expect(rig.yaw-y).toBeCloseTo(.22);
  expect(G.camera.getWorldDirection(new THREE.Vector3()).dot(rig.aimDir)).toBeCloseTo(1);
  combat.aimingLash = false;
  rig.setMode('first');
  for(let i=0;i<100;i++) rig.update(1/60);
  expect(rig.yaw-y).toBeCloseTo(.22);
});

test.each([.46,1.6,2.16])('Singer aims from the rider and waits for the player to release at aspect %f',aspect=>{
  const {rig,combat,look}=stage(aspect);
  combat.lockTarget=null;
  G.motor.pos.set(0,8,0);
  G.motor.setExternal(true);
  rig.setMode('mount');
  rig.follow={dist:12.8,height:1.82,yaw:1.9,tow:1};
  for(let i=0;i<110;i++)rig.update(1/60);
  expect(rig.yaw).toBeCloseTo(1.9,2);
  const feet=G.motor.pos.clone().project(G.camera);
  expect(Math.abs(feet.y)).toBeLessThan(.84);
  rig.follow={dist:21,height:3.25,yaw:-.4,tow:0};
  rig.setMode('first');
  look.yaw=-.45;look.pitch=.29;
  rig.update(1/60);
  const yaw=rig.yaw, pitch=rig.pitch;
  look.yaw=look.pitch=0;
  for(let i=0;i<130;i++)rig.update(1/60);
  expect(rig.yaw).toBeCloseTo(yaw,5);
  expect(rig.pitch).toBeCloseTo(pitch,5);
  expect(G.camera.position.y-G.motor.pos.y).toBeCloseTo(1.63,2);
  rig.setMode('mount');
  for(let i=0;i<240;i++)rig.update(1/60);
  expect(rig.yaw).toBeCloseTo(-.4,2);
});

test('keep a visible fin in frame while its body cannot be damaged',()=>{
  const {rig,target} = stage(.46);
  Object.assign(target,{targetable:false,trackable:true});
  target.pos.x = 9;
  for(let i=0;i<90;i++) rig.update(1/60);
  expect(Math.abs(target.aimPoint(new THREE.Vector3()).project(G.camera).x)).toBeLessThan(.8);
});

test('sweep a physical lens around two walls in all mounts and on foot',()=>{
  const {rig,combat,look} = stage(1.9,40);
  combat.lockTarget = null;
  const lens = new G.RAPIER.Ball(.16);
  let contacts=0;
  for (const mode of ['third','first','mount','singer'] as const) {
    rig.setMode(mode==='singer'?'mount':mode);
    rig.follow = mode==='singer' ? {dist:27,height:3.8} : null;
    for(let i=0;i<360;i++) {
      look.yaw = Math.PI/180;
      look.pitch = .013*Math.cos(i/44);
      rig.update(1/60);
      if (G.physics.intersectionWithShape(G.camera.position,G.camera.quaternion,lens,undefined,QUERY_WORLD)) contacts++;
    }
  }
  expect(contacts).toBe(0);
});

test.each([.46,1.6,2.16])('a rising look to the loose rib survives ground compression at aspect %f',aspect=>{
  const {rig,combat}=stage(aspect);
  combat.lockTarget=null;
  combat.aimingLash=true;
  const lens=new G.RAPIER.Ball(.19);
  for(const [d,h] of [[14,27],[6,27],[10,29],[21,24]]) {
    const angle=Math.atan2(h-1.42,d);
    rig.snap(0,angle);
    for(let i=0;i<40;i++)rig.update(1/60);
    const grip=new THREE.Vector3(0,h,-d).project(G.camera);
    expect(Math.abs(grip.y)).toBeLessThan(.14);
    expect(Math.abs(grip.x)).toBeLessThan(.19);
    expect(G.camera.rotation.x).toBeCloseTo(angle,3);
    expect(rig.aimDir.y).toBeCloseTo(Math.sin(angle),3);
    expect(G.physics.intersectionWithShape(G.camera.position,G.camera.quaternion,lens,undefined,QUERY_WORLD)).toBeNull();
  }
});

test.each([[.46,30],[1.6,60],[2.16,120]])('an uphill pull opens onto its landing at aspect %f and %i Hz', (aspect,hz)=>{
  const {rig,combat}=stage(aspect);
  combat.lockTarget=null;
  const motor=G.motor;
  const goal=new THREE.Vector3(0,27,-14), dt=1/hz;
  const angle=Math.atan2(goal.y-1.42,-goal.z);
  rig.snap(0,angle);
  rig.update(dt);
  const projected=new THREE.Vector3(0,1.65,0).project(G.camera);
  expect(projected.x).toBeLessThan(-.42);
  expect(projected.x).toBeGreaterThan(-1.21);
  expect(motor.startGrapple(goal)).toBe(true);
  const lens=new G.RAPIER.Ball(.19);
  let worst=0, contacts=0;
  for(let i=1;i<=2*hz;i++){
    const u=Math.min(1,i/hz);
    motor.pos.copy(goal).multiplyScalar(u);
    if(i===hz)motor.cancelGrapple();
    const before=rig.pitch;
    rig.update(dt);
    worst=Math.max(worst,Math.abs(before-rig.pitch)*hz);
    if(u<.55)expect(rig.pitch).toBeCloseTo(angle);
    if(G.physics.intersectionWithShape(G.camera.position,G.camera.quaternion,lens,undefined,QUERY_WORLD))contacts++;
  }
  expect(contacts).toBe(0);
  expect(worst).toBeLessThan(2.51);
  expect(rig.yaw).toBe(0);
  expect(rig.pitch).toBeCloseTo(-.27,2);
  const foot=motor.pos.clone().project(G.camera);
  expect(Math.abs(foot.y)).toBeLessThan(.94);
});

test.each(['look','jump','second lash','first person'] as const)('cede a steep pull to %s',kind=>{
  const {rig,combat,look}=stage(.46);
  combat.lockTarget=null;
  const m=G.motor;
  rig.snap(0,1);
  const dt=1/60;
  rig.update(dt);
  const start=1;
  m.startGrapple(new THREE.Vector3(0,24,-15));
  m.pos.set(0,19,-12);
  if(kind==='look')look.pitch=.08;
  if(kind==='jump')m.cancelGrapple();
  if(kind==='second lash')combat.aimingLash=true;
  if(kind==='first person')rig.setMode('first');
  rig.update(dt);
  combat.aimingLash=false;
  look.pitch=0;
  m.pos.y=24;
  m.cancelGrapple();
  for(let i=0;i<60;i++)rig.update(dt);
  expect(rig.pitch).toBeCloseTo(start+(kind==='look'?.08:0),4);
});

test.each([.46,1.6,2.16])('the supply rope faces the wake once during the fade at aspect %f',aspect=>{
  const {rig,combat,look}=stage(aspect);
  combat.lockTarget=null;
  const prior=G.quests, terrain=G.terrain;
  G.terrain={heightAt:()=>-44} as typeof G.terrain;
  const dungeon=new Undercroft();
  // A level platform at the xz of the played exit. The proof/supply reel
  // separately checks the live grade, fade, HUD and ten-second wait.
  const rim={x:46.62,y:.02,z:100.66,yaw:-1.31};
  dungeon.surface=()=>rim;
  let step='climb_out';
  G.quests={currentStep:(id:string)=>id==='main_09_mountain_walks'?{id:step}:undefined} as any;
  try {
    const update=(dt:number)=>(dungeon as any).updateTransition(dt);
    rig.snap(Math.PI/2,-.11);
    dungeon.inside=true;
    expect(dungeon.exit()).toBe(true);
    update(.45);
    expect(rig.yaw).toBeCloseTo(Math.PI/2);
    update(.06);
    rig.update(1/60);
    const summit=new THREE.Vector3(SLEEPER.x,SLEEPER.peakY,SLEEPER.z).project(G.camera);
    expect(Math.abs(summit.x)).toBeLessThan(.36);
    expect(Math.abs(summit.y)).toBeLessThan(.78);
    expect(summit.z).toBeLessThan(1);
    expect(rig.cine.active).toBe(false);
    const yaw=rig.yaw,pitch=rig.pitch;
    look.yaw=.52;look.pitch=-.26;
    rig.update(1/60);
    look.yaw=look.pitch=0;
    for(let i=0;i<90;i++){update(1/60);rig.update(1/60);}
    expect(rig.yaw-yaw).toBeCloseTo(.52);
    expect(rig.pitch-pitch).toBeCloseTo(-.26);
    step='call';
    dungeon.inside=true;
    expect(dungeon.exit()).toBe(true);
    update(.51);
    expect(rig.yaw-yaw).toBeCloseTo(.52);
    expect(G.motor.yaw).toBeCloseTo(rim.yaw);
  } finally { G.quests=prior; G.terrain=terrain; }
});

test('keeps distant quartz legible but lets the next grip show past the old one',()=>{
  expect(gripBloom(30,38)).toBe(1);
  expect(gripBloom(2.75,7.5)).toBe(0);
  expect(gripBloom(6.2,1.4)).toBe(0);
  expect(gripBloom(7,8)).toBeGreaterThan(.12);
  expect(gripBloom(7,8)).toBeLessThan(.48);
});

test.each([[.46,30],[1.6,60],[2.16,120]])('a fast turn beside an arch does not bury the view in the hood (%f, %i Hz)', async(aspect,hz)=>{
  const {hoodCoverage}=await import('../src/entities/nearHood');
  const {rig,combat,look}=stage(aspect,40);
  const m=G.motor;
  combat.lockTarget=null;
  m.pos.z=1.945;
  const lens=new G.RAPIER.Ball(.19);
  rig.snap(-Math.PI,-.14);
  const eye=new THREE.Vector3();
  let gap=0,contacts=0, open=0, faded=0;
  const dt=1/hz;
  for(let i=0;i<=2*hz;i++){
    look.yaw=i>0?Math.PI*dt:0;
    rig.update(dt);
    const p=G.camera.position;
    if(i)gap=Math.max(gap,eye.distanceTo(p));
    eye.copy(p);
    const k=hoodCoverage(p,m.pos,G.camera.rotation.x);
    if(k===0)faded++;
    if(k===1)open++;
    if(rig.boom<.45)expect(k).toBe(0);
    if(G.physics.intersectionWithShape(p,G.camera.quaternion,lens,undefined,QUERY_WORLD))contacts++;
  }
  if(process.env.LENS_TRACE)console.log({aspect,hz,gap,open,faded});
  expect(contacts).toBe(0);
  expect(faded).toBeGreaterThan(0);
  expect(open).toBeGreaterThan(0);
  expect(gap*hz).toBeLessThan(42);
  expect(hoodCoverage(new THREE.Vector3(.72,1.01,0),new THREE.Vector3(),1.28)).toBe(1);
});

test.each([.41,402/874,.62,.81,1,1.6,2.16])('keep the answering hands in the chamber at aspect %f',aspect=>{
  const {rig,combat}=stage(aspect);
  combat.lockTarget=null;
  const {points,arena}=UNDERCROFT_LAYOUT;
  const old=G.dungeon;
  const c=new Cantor(arena), s=new CantorPose();
  const q=points.cantor, v=new THREE.Vector3();
  c.pos.set(q.x,q.y,q.z);
  c.yaw=q.yaw;
  G.motor.pos.set(63,q.y,159);
  G.dungeon={inside:true,cantor:c};
  rig.snap(Math.PI,-.09);
  rig.update(1/60);
  let max=0, min=Infinity, right=-1, left=1;
  try {
    c.awaken();
    for(let i=1;i<CANTOR_TUNING.awakenTime*60;i++){
      c.update(1/60);
      rig.update(1/60);
      const eye=G.camera.position;
      for(const p of arena.pillars)min=Math.min(min,Math.hypot(p.x-eye.x,p.z-eye.z));
      if(i<42)continue;
      s.solve(c.pose);
      for(const p of [...s.wrist,s.tip,s.chest]){
        toWorld(v,p,c.pos,c.yaw).project(G.camera);
        max=Math.max(max,Math.abs(v.x),Math.abs(v.y));
        left=Math.min(left,v.x);
        right=Math.max(right,v.x);
      }
    }
    if(process.env.LENS_TRACE)console.log({aspect,min,max,left,right});
    expect(min).toBeGreaterThan(1.3+.22);
    expect(max).toBeLessThan(.88);
    if(aspect<.7)expect(right-left).toBeGreaterThan(1.1);
  } finally {
    c.dispose();
    G.dungeon=old;
  }
});

test.each([.46,1.6,2.16])('keeps the feet in frame through a mounted draw and return at aspect %f',aspect=>{
  const {rig,combat}=stage(aspect);
  const old=G.camels;
  combat.lockTarget=null;
  try {
    G.camels={riding:true,saddleProgress:1};
    G.motor.setExternal(true);
    G.motor.pos.set(0,2,0);
    rig.snap(0,-.12);
    for(const mode of ['mount','first','mount'] as const) {
      rig.setMode(mode);
      for(let i=0;i<80;i++)rig.update(1/60);
      const cam=G.camera;
      if(mode==='first') {
        expect(cam.position.y).toBeCloseTo(3.01,2);
        expect(cam.position.distanceTo(rig.aimOrigin)).toBeLessThan(.001);
        continue;
      }
      const head=new THREE.Vector3(0,2.93,0).project(cam);
      const feet=new THREE.Vector3(0,0,.65).project(cam);
      expect(feet.y).toBeGreaterThan(-.93);
      expect(feet.y).toBeLessThan(-.49);
      expect(head.y).toBeGreaterThan(-.07);
      expect(head.y).toBeLessThan(.25);
    }
  }finally{G.camels=old;}
});

test.each([[.41,30],[402/874,60],[.59,120],[1.92,60]])('holds the marked glass and the moving caster on a sidestep at aspect %f and %i Hz',(aspect,hz)=>{
  for(const sign of [-1,1]){
    const {rig,target,look}=stage(aspect);
    const hand=new THREE.Vector3(),torso=new THREE.Vector3(),mark=new THREE.Vector3(0,.12,0);
    const caster=Object.assign(target,{castFocus:undefined as THREE.Vector3|undefined});
    caster.pos.set(0,.01,-7);
    rig.snap(0,-.1);
    const dt=1/hz;
    let ground=0,body=0,player=0;
    for(let j=-hz;j<=hz*1.3;j++){
      const u=Math.min(1,Math.max(0,j*dt-.07)),a=u*.87;
      if(j===0)caster.castFocus=mark;
      G.motor.pos.set(sign*Math.sin(a)*7,.01,Math.cos(a)*7-7);
      rig.update(dt);
      if(j<hz*.6)continue;
      ground=Math.max(ground,Math.abs(hand.copy(mark).project(G.camera).x));
      body=Math.max(body,Math.abs(caster.aimPoint(torso).project(G.camera).x));
      player=Math.max(player,Math.abs(hand.copy(G.motor.pos).setY(1.12).project(G.camera).x));
    }
    if(process.env.LENS_TRACE)console.log({aspect,sign,ground,body,player});
    expect(ground).toBeLessThan(.92);
    expect(body).toBeLessThan(.68);
    expect(player).toBeLessThan(.72);
    const yaw=rig.yaw;
    look.yaw=.16*sign;
    rig.update(dt);
    expect(rig.yaw-yaw).toBeCloseTo(.16*sign,5);
    const aim=G.camera.getWorldDirection(hand);
    expect(angleDelta(Math.atan2(-aim.x,-aim.z),rig.yaw)).toBeCloseTo(0,5);
    (G.motor as PlayerMotor).dispose();
  }
});

test.each([.46,1.6,2.16])('keeps two distinct shoulders in a close gate exchange at aspect %f',aspect=>{
  const {target,combat,rig}=stage(aspect);
  Object.assign(combat,{stance:'melee'});
  Object.assign(target,{eliteId:'captain_rusk',mounted:true,radius:.49});
  target.pos.set(0,.01,-1.81);
  G.motor.strafe=true;
  rig.snap(0,-.22);
  const frame=()=>{
    for(let k=0;k<90;k++)rig.update(1/60);
    const left=new THREE.Vector3(0,1.26,0).project(G.camera);
    const right=target.aimPoint(new THREE.Vector3()).project(G.camera);
    const hood=new THREE.Vector3(0,1.75,0).project(G.camera);
    const sole=new THREE.Vector3(0,0,0).project(G.camera);
    return {span:Math.abs(right.x-left.x),size:hood.y-sole.y,
      edge:Math.max(Math.abs(right.x),Math.abs(left.x),Math.abs(hood.y),Math.abs(sole.y)),yaw:rig.yaw};
  };
  const before=frame();
  Object.assign(target,{mounted:false});
  const onFoot=frame();
  if(process.env.LENS_TRACE)console.log('Separation',aspect,before,onFoot);
  expect(onFoot.span).toBeGreaterThan(before.span*1.45);
  expect(onFoot.size).toBeGreaterThan(before.size*1.28);
  expect(onFoot.edge).toBeLessThan(.85);
  expect(onFoot.yaw).toBeCloseTo(before.yaw,3);
  combat.aimingLash=true;
  const aim=frame();
  expect(aim.yaw).toBeCloseTo(onFoot.yaw,3);
  expect(aim.size).toBeLessThan(onFoot.size*.8);
});

for (const hz of [30,60,120]) test.each([.46,1.6,2.16])(
  'carries the lock framing into a lash, across a pull and back at aspect %f, '+hz+' Hz',aspect=>{
    const {rig,combat,target,look}=stage(aspect);
    const dt=1/hz;
    for(let i=0;i<hz;i++)rig.update(dt);
    // Tap on a crossing target as the camera is panning. The lens used to
    // shed its entire composition correction in this single input sample.
    target.pos.set(-3,.01,-1);
    rig.update(dt);
    const direction=()=>G.camera.getWorldDirection(new THREE.Vector3());
    const seen=direction();
    const prior=target.aimPoint(new THREE.Vector3()).project(G.camera);
    combat.aimingLash=true;
    rig.update(dt);
    expect(direction().angleTo(seen)).toBeLessThan(.001);
    const tapped=target.aimPoint(new THREE.Vector3()).project(G.camera);
    expect(Math.abs(tapped.x-prior.x)).toBeLessThan(.045);
    // Holding should preserve a deliberate correction, even as the
    // target changes direction. The sight and the cast stay together.
    look.yaw=.034;
    look.pitch=.016;
    rig.update(dt);
    const aimed=direction();
    expect(angleDelta(Math.atan2(-seen.x,-seen.z),Math.atan2(-aimed.x,-aimed.z))).toBeCloseTo(.034,4);
    expect(Math.asin(aimed.y)-Math.asin(seen.y)).toBeCloseTo(.016,4);
    look.yaw=look.pitch=0;
    target.pos.x=1;
    for(let i=0;i<hz/3;i++)rig.update(dt);
    expect(direction().angleTo(aimed)).toBeLessThan(.001);
    expect(direction().dot(rig.aimDir)).toBeCloseTo(1,5);
    combat.aimingLash=false;
    // A fine correction can arrive on the release tick itself.
    look.yaw=.006;
    rig.update(dt);
    const released=direction();
    expect(angleDelta(Math.atan2(-aimed.x,-aimed.z),Math.atan2(-released.x,-released.z))).toBeCloseTo(.006,4);
    look.yaw=0;
    expect(G.motor.startGrapple(target.pos)).toBe(true);
    for(let i=0;i<hz/5;i++)rig.update(dt);
    expect(direction().angleTo(released)).toBeLessThan(.001);
    G.motor.cancelGrapple();
    for(let i=0;i<hz;i++){
      const from=direction();
      rig.update(dt);
      expect(direction().angleTo(from)*hz).toBeLessThan(7);
    }
    expect(Math.abs(target.aimPoint(new THREE.Vector3()).project(G.camera).x)).toBeLessThan(.7);
    (G.motor as PlayerMotor).dispose();
  });
