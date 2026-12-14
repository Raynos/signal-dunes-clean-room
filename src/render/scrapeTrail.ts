// One small scavenger in the wake of the much larger one. This is a
// visual cue. It cannot take a lock, a hit or a slot from the encounter.
import { Quaternion, Vector3, type Object3D } from 'three';
import { G } from '../core/g';
import { angleDelta, clamp01, smoothstep } from '../core/math';
import { enemies } from '../enemies/util';
import { SPILLED } from '../world/dressing/scrape';
import { makeCrawler } from './creatures/critters';
import type { Tracks } from './tracks';

const x0=SPILLED.x-.94, z0=SPILLED.z-1.05;
type Impressions=Pick<Tracks,'line'|'stamp'>;
const up=new Vector3(0,1,0);

// The heel of the near claw drags a wavering furrow, tapering at
// each end. Alternating pairs of toe marks bracket the groove.
function furrow(i:number) {
  const t=i/32;
  return {x:x0-10.36*t,z:z0+.84-1.55*Math.sin(t*3.52)+.18*t};
}

function plough(tracks:Impressions,first:number) {
  let {x,z}=furrow(first);
  for(let i=first+1;i<=first+8;i++){
    const {x:u,z:v}=furrow(i);
    const pressure=(.8+.17*Math.sin(i*.43+.1))*smoothstep(0,5,i)*smoothstep(33,29,i);
    tracks.line(x,z,u,v,.13+.27*pressure,pressure);
    tracks.line(x,z-.43,u,v-.43,.076,.93*pressure);
    tracks.line(x,z+.38,u,v+.38,.052,.81*pressure);
    if(i%3===0){
      const side=(i%2?1:-1);
      const r=v+side*(1.11+.17*Math.sin(i));
      tracks.line(u+.43,r+.12*side,u-.33,r-.05*side,.16,.96);
      tracks.stamp(u-.31,r-.05*side,.21,.92);
      tracks.line(u+.38,r+.32*side,u-.17,r+.15*side,.092,.78);
    }
    x=u;
    z=v;
  }
}

// A short startle, a dash across the bank, then a dive under the sand.
// Position and facing use the same quadratic curve on every frame rate.
export function flee(t:number) {
  const f=clamp01((t-.17)/1.24);
  const s=smoothstep(0,.16,f);
  const u=f*s;
  const dx=-5.4+2.2*u, dz=2.17+4.76*u;
  const yaw=Math.atan2(-dx,-dz);
  const turn=smoothstep(0,.23,t);
  const buried=smoothstep(1.105,1.47,t);
  return {
    x:x0+u*(-5.4+1.1*u),z:z0+u*(2.17+2.38*u),
    yaw:yaw+angleDelta(yaw,.55)*(1-turn),
    speed:s*Math.hypot(dx,dz)/1.24*(1-buried), buried,
  };
}

export function scrapeTrail(parent:Object3D,tracks:Impressions) {
  const n=new Vector3(), q=new Quaternion();
  let animal:ReturnType<typeof makeCrawler>|undefined;
  let age=0, nextPrint=.22, marked=0, gone=false;
  return (dt:number)=>{
    if(dt<=0)return;
    const p=G.motor.pos;
    const d2=(p.x-x0)**2+(p.z-z0)**2;
    if(d2>38**2) {
      if(animal)animal.root.visible=false;
      age=0;
      nextPrint=.22;
      marked=0;
      gone=false;
      return;
    }
    if(gone || (d2>29**2 && !animal?.root.visible))return;
    const shell=enemies.find(e=>e.pointId==='elite:old_clatter'&&e.alive&&!e.remove);
    if(!shell || G.dungeon?.inside) {
      if(animal)animal.root.visible=false;
      return;
    }
    // Each quarter fits in the moving tile even at its full 9 m offset.
    // Stamp only once per visit so wind can still fill the old tracks.
    if(marked!==15)for(let k=0;k<4;k++){
      if(marked&(1<<k))continue;
      const c=furrow(k*8+4);
      if((c.x-p.x)**2+(c.z-p.z)**2<13.8**2) {
        plough(tracks,k*8);
        marked|=1<<k;
      }
    }
    if(!animal){
      animal=makeCrawler('skitter',{scale:.63,seed:527});
      animal.root.name='Scavenger at the pannier';
      parent.add(animal.root);
    }
    if(age>0 || d2<8.6**2 || shell.mode==='combat')age+=dt;
    if(age>=1.48){
      animal.root.visible=false;
      gone=true;
      return;
    }
    const {root,pose}=animal;
    root.visible=true;
    const {x,z,yaw,speed,buried}=flee(age);
    const y=G.terrain.heightAt(x,z);
    root.position.set(x,y-.008,z);
    G.terrain.normalAt(x,z,n,.23);
    root.quaternion.setFromUnitVectors(up,n).multiply(q.setFromAxisAngle(up,yaw));
    pose.action=buried>0?'burrow':age>0&&age<.16?'alert':'idle';
    pose.buried=pose.actionT=buried;
    pose.speed=speed;
    animal.update(dt);
    // Leave the same short track even if the game drops an animation frame.
    while(age>=nextPrint&&nextPrint<1.39){
      const foot=flee(nextPrint), side=Math.round((nextPrint-.22)/.09)%2?-.19:.19;
      const a=foot.x+side*Math.cos(foot.yaw), b=foot.z-side*Math.sin(foot.yaw);
      tracks.stamp(a,b,.083+.12*foot.buried,.81);
      if(!G.ui?.settings?.reduceMotion)G.fx?.puffs(a,G.terrain.heightAt(a,b)+.043,b,
        foot.buried>0?5:1,.73,.14+.11*foot.buried,.48,.48);
      nextPrint+=.09;
    }
  };
}
