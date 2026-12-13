import * as THREE from 'three';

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
