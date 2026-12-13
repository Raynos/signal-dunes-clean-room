// A long prop gives the two wrists a shared constraint. Work in the
// shoulder frame of the posed torso so the same solution works on a bank.
import { Vector3, Quaternion } from 'three';
import { clamp, smoothstep } from '../core/math';
import { ARM_LOWER, ARM_UPPER, type HumanoidBody } from './humanoidBody';
import { C_DR, C_HR, C_UR, C_G2, SHOULDER_X } from './humanoidClips';

const normal=new Vector3(),origin=new Vector3();
const dir=new Vector3(),edge=new Vector3(),across=new Vector3(),side=new Vector3();
const right=new Vector3(SHOULDER_X,0,0),left=new Vector3();
const target=new Vector3(),p=new Vector3(),v=new Vector3();
const q=new Quaternion();
const limit=Math.hypot(ARM_UPPER,.02)+Math.hypot(ARM_LOWER,.01)-.007;

// In the frame of one wrist the other shoulder is translated by the
// hand separation. Project into the intersection of the two reach spheres.
// Up to three short passes catch the inner radius at a folded elbow.
function reachable(gap:number) {
  left.set(-SHOULDER_X,0,0).addScaledVector(dir,-gap);
  p.copy(target);
  for(let k=0;k<3;k++){
    let moved=false;
    for(let j=0;j<2;j++) {
      const c=j?left:right;
      v.subVectors(p,c);
      const len=v.length();
      if(len>=.131 && len<=limit)continue;
      if(len<.0001)v.set(0,0,-1);
      p.copy(c).add(v.setLength(clamp(len,.131,limit)));
      moved=true;
    }
    if(!moved)return;
  }
}

// b.armR is parented to the chest. Find the floor's normal and distance
// from the mid-shoulder origin without a second whole-skeleton traversal.
function height(b:HumanoidBody['bones'],ground:Vector3,offset:number) {
  origin.copy(b.root.position);
  q.copy(b.root.quaternion);
  origin.add(v.copy(b.hips.position).applyQuaternion(q));
  q.multiply(b.hips.quaternion);
  origin.add(v.copy(b.spine.position).applyQuaternion(q));
  q.multiply(b.spine.quaternion);
  origin.add(v.copy(b.chest.position).applyQuaternion(q));
  q.multiply(b.chest.quaternion);
  origin.add(v.set(0,b.armR.position.y,0).applyQuaternion(q));
  normal.copy(ground).applyQuaternion(q.invert());
  return origin.dot(ground)-offset*ground.y;
}

function orthogonal() {
  edge.addScaledVector(dir,-edge.dot(dir));
  if(edge.lengthSq()<.0004){
    edge.set(0,-1,0);
    if(Math.abs(dir.y)>.96)edge.set(0,0,-1);
    edge.addScaledVector(dir,-edge.dot(dir));
  }
  edge.normalize();
}

// On a downhill slope the surface falls away from the actor. Follow it
// only for a deliberate plant. Leave free swings and the recoil alone.
function plant(clip:string|null,t:number) {
  switch(clip) {
    case 'maul_1': return smoothstep(.997,1.31,t)*(1-smoothstep(2.23,2.644,t));
    case 'maul_heavy': return smoothstep(.866,1,t)*(1-smoothstep(2.26,2.62,t));
    case 'maul_slam': return smoothstep(1.55,1.7,t)*(1-smoothstep(2.29,2.694,t));
    case 'spear_vault': return t<1?
      smoothstep(.294,.494,t)*(1-smoothstep(.52,.86,t)):
      smoothstep(1.792,1.985,t)*(1-smoothstep(2.19,2.566,t));
    default:return 0;
  }
}

export function pairHands(V:Float32Array,b:HumanoidBody['bones'],maul:boolean,ground:Vector3|undefined,offset:number,clip:string|null,t:number) {
  const gap=V[C_G2]=maul?Math.max(-.37,V[C_G2]):Math.max(.124,V[C_G2]);
  dir.fromArray(V,C_DR);
  if(dir.lengthSq()<1e-4)dir.set(0,0,-1);
  dir.normalize();
  target.fromArray(V,C_HR);
  edge.fromArray(V,C_UR);
  orthogonal();
  reachable(gap);
  if(ground) {
    // Lift only the arc that would cross the walkable plane. Rotate about
    // the wrist, re-solve both elbows, and keep the full silhouette above
    // the surface including the outer corners. A vault can be airborne.
    const shoulder=height(b,ground,offset);
    const reach=maul?1.1:1.734;
    const dot=dir.dot(normal);
    across.copy(dir).addScaledVector(normal,-dot);
    if(across.lengthSq()<.0001)across.set(0,0,-1).addScaledVector(normal,normal.z);
    across.normalize();
    const plantK=plant(clip,t);
    let clearance=0;
    for(let i=0;i<6;i++) {
      const rise=dir.dot(normal);
      const roll=edge.dot(normal);
      const bank=Math.abs(side.crossVectors(dir,edge).dot(normal));
      const wrist=shoulder+p.dot(normal)+.075*roll+.02*rise;
      const drop=maul?Math.max(.104*Math.abs(roll)+.09*bank,.15*rise+.265*roll):.004;
      const limit=(.003+drop-wrist)/reach;
      if(i===0){
        if(!plantK && rise>=limit)break;
        clearance=Math.max(0,rise-limit)*(1-plantK);
      }
      const y=clamp(limit+clearance,-.992,.98);
      if(Math.abs(y-rise)<.0002)break;
      dir.copy(across).multiplyScalar(Math.sqrt(1-y*y)).addScaledVector(normal,y);
      orthogonal();
      reachable(gap);
    }
  }
  p.toArray(V,C_HR);
  dir.toArray(V,C_DR);
  edge.toArray(V,C_UR);
}
