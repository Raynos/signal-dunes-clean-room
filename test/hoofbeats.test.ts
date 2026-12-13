import {it, expect} from 'vitest';
import { Vector3 } from 'three';
import { CAMEL_TUNING } from '../src/mounts/camel';
import { Hoofbeats } from '../src/mounts/hoofbeats';
import { makeCamel } from '../src/render/creatures/camel';

function run(speed:number, hz:number, slope:number, rate:number, pose=true) {
  const v=makeCamel({seed:7001});
  const soles=['fore left','fore right','hind left','hind right'].map(name=>v.bones.find(b=>b.name===name)!);
  const c={pos:v.root.position,yaw:0,yawRate:rate,moveYaw:0,speed,external:false};
  const steps=new Hoofbeats();
  const floor={heightAt:(x:number,z:number)=>slope*(z*.84+x*.53)+.046*Math.cos(x*1.4)*Math.sin(z+.71)};
  const last=soles.map(()=>new Vector3());
  const old=soles.map(()=>false);
  const at=new Vector3();
  let miss=0, slide=0, shift=0, above=0, below=0, frames=0, contact=0, jump=0;
  const lands=[0,0,0,0];
  try {
    for(let i=0;i<5*hz;i++) {
      const {pos}=c;
      c.yaw+=rate/hz;
      c.moveYaw=c.yaw-.095*rate;
      v.root.rotation.y=c.yaw;
      pos.x-=speed*Math.sin(c.moveYaw)/hz;
      pos.z-=speed*Math.cos(c.moveYaw)/hz;
      pos.y=floor.heightAt(pos.x,pos.z);
      steps.advance(1/hz,c,floor,v.radius,CAMEL_TUNING);
      const s=Math.sin(c.yaw),k=Math.cos(c.yaw);
      v.pose.speed=speed;
      v.pose.pitch=Math.atan((floor.heightAt(pos.x-s,pos.z-k)-floor.heightAt(pos.x+s,pos.z+k))*.5);
      v.pose.bank=rate*.17;
      v.pose.steps=pose?steps:undefined;
      v.update(1/hz);
      v.root.updateMatrixWorld(true);
      for(let f=0;f<4;f++){
        const p=steps.pads[f];
        soles[f].localToWorld(at.set(0,-.069,0));
        if(i>hz) {
          if(p.landed) lands[f]++;
          if(p.contact){
            contact++;
            const dy=at.y-floor.heightAt(at.x,at.z);
            above=Math.max(above,dy);
            below=Math.min(below,dy);
            const distance=Math.hypot(at.x-p.wx,at.y-p.wy,at.z-p.wz);
            miss=Math.max(miss,distance);
            if(old[f]) {
              const travel=last[f].distanceTo(at);
              slide+=travel;
              shift=Math.max(shift,travel);
              frames++;
            }
          }
          jump=Math.max(jump,at.distanceTo(last[f]));
        }
        last[f].copy(at);
        old[f]=p.contact;
      }
    }
    const result={speed,hz,slope,rate,miss,above,below,slide:slide*hz/frames/speed,shift,frames,contact,lands,jump};
    if(process.env.HOOF_TRACE)console.log(JSON.stringify(result));
    return result;
  }finally{v.dispose();}
}
it.each([30,60,120])('holds four pads on the ground as the saddle turns at %i Hz',hz=>{
  for(const [s,g,a] of [[2.4,.23,1.13],[7.5,.39,.78],[11.5,.34,.51],[11.5,.0,0],[7.5,.0,0],[2.4,.0,0]]) {
    const r=run(s,hz,g,a);
    expect(r.lands.every(n=>n>=4)).toBe(true);
    expect(r.frames).toBeGreaterThan(hz);
    expect(r.slide).toBeLessThan(.03);
    expect(r.miss).toBeLessThan(.025);
    expect(r.above).toBeLessThan(.02);
    expect(r.below).toBeGreaterThan(-.02);
  }
});
