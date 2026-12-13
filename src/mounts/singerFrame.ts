import * as THREE from 'three';

import { smoothstep } from '../core/math';
import type { Singer } from './singer';
import type { SingerSegment } from '../core/contracts';
export const footHeight = .95;

const right = new THREE.Vector3(), up = new THREE.Vector3(), aft = new THREE.Vector3();

/**
 * A right-handed frame for skin, feet and tow. Local -Z is forward. The
 * line from the feet through the back is normal to the spine, even on a
 * steep breach. The horizontal projection is well-defined because the
 * head always advances, with a fallback for the initial trail.
 */
export function singerFrame(s:SingerSegment, bank:number, out:THREE.Matrix4) {
  aft.copy(s.dir).negate();
  if(aft.lengthSq()<1e-10) aft.set(0,0,1);
  aft.normalize();
  right.set(aft.z,0,-aft.x);
  if(right.lengthSq()<1e-10) right.set(1,0,0);
  right.normalize();
  up.crossVectors(aft,right);
  right.multiplyScalar(Math.cos(bank)).addScaledVector(up,Math.sin(bank));
  up.crossVectors(aft,right);
  return out.makeBasis(right,up,aft).setPosition(s.pos);
}

const frame=new THREE.Matrix4();

export function singerFooting(s:SingerSegment, bank:number, out:THREE.Vector3) {
  return out.set(0,s.radius*footHeight,0).applyMatrix4(singerFrame(s,bank,frame));
}

/** Dorsal comb in the moving plate's coordinates. Sampling the same
 * quadratic profile keeps the orbit clear of the tapering trailing tines. */
export function singerCrest(i:number,side:number,seat:number,r:number,interval:number) {
  const h=(.31+.52*smoothstep(seat,seat+6,i))*(.9+.17*Math.sin(i*.93+.65*side));
  const a=.315+.051*Math.sin(Math.PI*i/5), x=side*r*Math.sin(a);
  const k=r*h;
  return {
    rootAt:new THREE.Vector3(x,r*.882,-.393*interval),
    third:new THREE.Vector3(x+side*k*.145,r*.961+k*.56,-.22*interval),
    tip:new THREE.Vector3(x+side*k*.75,r*.953+k,k*.65+.31),
    ledge:new THREE.Vector3(x+side*r*.15,r*.906,.51*interval),
  };
}

export function singerComb(s:Pick<Singer,'tuning'|'segments'>) {
  const t=s.tuning;
  return s.segments.map(({radius},i)=>[-1,1].map(side=>{
    const {rootAt,third,tip}=singerCrest(i,side,t.riderSeg,radius,t.length/(t.segments-1));
    return [.49,.79,1].map(u=>rootAt.clone().multiplyScalar((1-u)**2)
      .addScaledVector(third,2*u*(1-u)).addScaledVector(tip,u*u));
  }).flat());
}

// Upper tangent to a sphere cut by a vertical plane. Camera and
// boots follow the same spine, with different reach and clearance.
export function topOfSection(x:number,y:number,z:number,sx:number,sz:number,radius:number,reach:number) {
  const along=x*sx+z*sz,lateral=x*sz-z*sx;
  const cut=radius*radius-lateral*lateral;
  if(cut<=0||along<=0)return -1.5;
  const r=Math.sqrt(cut),d=Math.sqrt(along*along+y*y);
  if(d-r>reach)return -1.5;
  return Math.atan2(y,along)+Math.asin(Math.min(1,r/d));
}
