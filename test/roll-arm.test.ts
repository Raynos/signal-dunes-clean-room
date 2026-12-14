import { beforeAll, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 as V } from 'three';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics, QUERY_WORLD } from '../src/core/physics';
import { CameraArm, rollLead } from '../src/entities/cameraArm';
import { PLAYER_MOTOR_TUNING as T } from '../src/entities/playerMotorTuning';

const {dodgeEndSpeed:end,dodgeEase:power,dodgeTime:duration}=T;
const start=end+(T.dodgeDist/duration-end)*(1+power);
const speed=(t:number)=>end+(start-end)*(1-t/duration)**power;

it('integrates the eased roll and stops predicting at the next choice of heading',()=>{
  const lead=(t:number,ahead:number)=>speed(t)*rollLead(speed(t),duration-t,ahead,end,power);
  expect(lead(0,1)).toBeCloseTo(T.dodgeDist,6);
  for(const s of [.07,.16,.38])expect(lead(0,s)+lead(s,.5)).toBeCloseTo(T.dodgeDist,6);
  expect(lead(duration,.1)).toBe(0);
  expect(rollLead(0,.1,.1,end,power)).toBe(0);
});

beforeAll(async()=>{
  await initPhysics();
  addStaticBox(0,2,1.03,20,8,.12,.16);
  G.physics.step();
});

// A lateral roll while the lock swings around the outside of the turn.
// The hero stops a stride inside the wall and the camera crosses the corner.
it.each([30,60,120])('eases the moving pivot into the wall at %i Hz',hz=>{
  const arm=new CameraArm(), vel=new V(),origin=new V(-2.32,1.42,-4.17);
  G.camera=new PerspectiveCamera(76,.46,.12,600);
  const motor={state:'dodge',vel,stateTime:0,tuning:T};
  G.motor=motor as any;
  const forward=new V(),right=new V(),out=new V(),prev=new V(),anchor=new V();
  const lens=new G.RAPIER.Ball(.19);
  let worst=0,shortest=10;
  for(let i=0;i<=hz*.41;i++){
    const t=i/hz;
    motor.stateTime=t;
    vel.set(.48,0,.87727).multiplyScalar(speed(t));
    if(i)origin.addScaledVector(vel,speed(t-.5/hz)/speed(t)/hz);
    // Accelerate into the lock for 80 ms, staying below its 6.8 rad/s cap.
    const a=6.1*(t<.08?t*t/.16:t-.04)-.45;
    forward.set(-Math.cos(a),-.42,-Math.sin(a)).normalize();
    right.set(Math.sin(a),0,-Math.cos(a));
    anchor.copy(origin);anchor.y+=.48;
    arm.solve(origin,anchor,forward,right,.44,6.9,1/hz,out);
    arm.validate(out);
    if(i)worst=Math.max(worst,prev.distanceTo(out)*hz);
    shortest=Math.min(shortest,arm.reach);
    expect(G.physics.intersectionWithShape(out,G.camera.quaternion,lens,undefined,QUERY_WORLD)).toBeNull();
    prev.copy(out);
  }
  if(process.env.LENS_TRACE)console.log({hz,worst,shortest});
  expect(shortest).toBeLessThan(1.9);
  expect(worst).toBeLessThan(55);
});
