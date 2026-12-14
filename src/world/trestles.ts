// The open floor under a stage is playable. Only the lens must avoid
// threading between the two diagonal braces at each end of the deck.
import type { Vector3 } from 'three';
import { smoothstep } from '../core/math';

export const GATES = [
  { x: 181, z: -7.35, yaw: 3.1, h: 3.7 },
  { x: 200, z: 3.14, yaw: -0.12, h: 3.2 },
];

export const postSpacing = { halfWidth:1.63, halfDepth:.92 };

type End = { x:number; z:number; c:number; s:number; low:number; high:number };
const runs=new WeakMap<object,End[]>();

export function registerTrestles(world:object,x:number,y:number,z:number,yaw:number,h:number) {
  let ends=runs.get(world);
  if(!ends)runs.set(world,ends=[]);
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(const side of [-postSpacing.halfWidth,postSpacing.halfWidth]){
    ends.push({x:x+c*side,z:z-s*side,c,s,low:y-1.3,high:y+h});
  }
}

/** Intersect the orbit with a braced end in its own frame. Approach
 * gently near an edge, let the pivot walk through, and yield to the
 * real posts and roof when either is closer. delta is a unit vector. */
export function trestleReach(world:object,pivot:Vector3,delta:Vector3,reach:number) {
  const ends=runs.get(world);
  if(!ends)return reach;
  for(const t of ends){
    const x=pivot.x-t.x,z=pivot.z-t.z;
    if(Math.abs(x)>reach+2.6||Math.abs(z)>reach+2.6)continue;
    const across=t.c*delta.x-t.s*delta.z;
    const from=t.c*x-t.s*z;
    if(from*across>=0||Math.abs(from)<.36)continue;
    const hit=-from/across;
    const safe=Math.max(.36,hit-.39/Math.abs(across));
    if(safe>=reach)continue;
    const along=Math.abs(t.s*(x+hit*delta.x)+t.c*(z+hit*delta.z));
    const y=pivot.y+hit*delta.y;
    const edge=1-smoothstep(.44,1.59,along-postSpacing.halfDepth);
    const level=1-smoothstep(0,.5,Math.max(t.low-y,y-t.high));
    const weight=edge*level*smoothstep(.42,1.98,Math.abs(from));
    reach-=(reach-safe)*weight;
  }
  return reach;
}
