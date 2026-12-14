import {beforeAll,expect,it} from 'vitest';
import {PerspectiveCamera, Vector3 as V} from 'three';
import {G} from '../src/core/g';
import {CameraArm} from '../src/entities/cameraArm';
import {buildWorld} from './world';
import {addStaticBox,QUERY_WORLD} from '../src/core/physics';

beforeAll(buildWorld);

// The skitter runs round the second cart while the courier holds ground.
// Rotate through the angle that used to pull the lens from 7.7 m to 1.1 m.
for(const hz of [30,60,120])it.each([.46,1.6,2.17])('follows the low lock over the axle at aspect %f, '+hz+' Hz',aspect=>{
  const arm=new CameraArm(),portrait=aspect<1;
  G.camera=new PerspectiveCamera(portrait?81:57,aspect,.12,600);
  const origin=new V(7.38459,-.12078,217.5383),anchor=origin.clone();
  anchor.y+=portrait?.48:.21;
  const right=new V(),forward=new V(),out=new V(),last=new V(),lens=new G.RAPIER.Ball(.22);
  let shortest=10,worst=0;
  for(let i=0;i<=2*hz;i++){
    const t=i/(2*hz),yaw=-.86-1.93*t,pitch=-.67+.19*t,cp=Math.cos(pitch);
    right.set(Math.cos(yaw),0,-Math.sin(yaw));
    forward.set(-Math.sin(yaw)*cp,Math.sin(pitch),-Math.cos(yaw)*cp);
    arm.solve(origin,anchor,forward,right,portrait?.44:.55,portrait?7.43:6.6,1/hz,out,0,1);
    arm.validate(out);
    shortest=Math.min(shortest,arm.reach);
    if(i)worst=Math.max(worst,out.distanceTo(last)*hz);
    last.copy(out);
    expect(G.physics.intersectionWithShape(out,G.camera.quaternion,lens,undefined,QUERY_WORLD)).toBeNull();
  }
  expect(shortest).toBeGreaterThan(6);
  expect(worst).toBeLessThan(9);
});

it('a ceiling above the hood still blocks the entire low orbit',()=>{
  addStaticBox(0,101,0,8,.7,8);
  G.physics.step();
  const start=new V(0,100,0),out=new V(),arm=new CameraArm();
  G.camera=new PerspectiveCamera(81,.46,.12,600);
  arm.solve(start,start,new V(0,-.5,-.866),new V(1,0,0),.44,7.43,1/60,out,0,1);
  arm.validate(out);
  expect(out.y).toBeLessThan(100.08);
  expect(arm.reach).toBeLessThan(.25);
});
