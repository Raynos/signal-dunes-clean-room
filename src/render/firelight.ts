// Local spill from a real burning pile. Static geometry gets a short range
// radial depth field, baked once. A skinned receiver reads exactly the same
// visibility as the stone behind it. No dynamic three lights or new passes.
import * as THREE from 'three';
import type { raycastWorld } from '../core/physics';
import { smoothstep } from '../core/math';

const arc = 80, rows = 23;
const range = 6.8;
const slots = 2;
const points = Array.from({length:slots},()=>new THREE.Vector4(0,-1000,0,0));
const shadowBytes = new Uint8Array(arc*rows*slots);
const masks = new THREE.DataTexture(shadowBytes,arc,rows*slots,THREE.RedFormat);
masks.name = 'Campfire • first obstruction';
masks.wrapS = THREE.RepeatWrapping;
masks.magFilter = masks.minFilter = THREE.LinearFilter;
masks.needsUpdate = true;
export const FIRE_LIGHT = {
  uHearth: {value:points},
  uFireRange: {value:masks},
  uHearthCount: {value:0},
};

export const HEARTH_PARS = /* glsl */ `
uniform vec4 uHearth[${slots}];
uniform sampler2D uFireRange;
uniform int uHearthCount;
vec3 firelight(vec3 p, vec3 n){
  vec3 light = vec3(0.);
  for(int i=0;i<${slots};i++){
    if(i>=uHearthCount) break;
    vec3 d=p-uHearth[i].xyz;
    float r2=dot(d,d);
    if(r2 >= ${range*range})continue;
    float r=sqrt(max(.0001,r2));
    vec3 ray=d/r;
    float row=clamp(asin(clamp(ray.y,-1.,1.))/3.14159265+.5,.5/${rows}.,1.-.5/${rows}.);
    vec2 uv=vec2(atan(ray.z,ray.x+1.e-6)/6.2831853+.5, (float(i)+row)/${slots}.);
    float depth=texture2D(uFireRange,uv).r*${range};
    float bias=.074+.019*r2;
    float vis=1.-smoothstep(depth+bias,depth+bias+.14+.038*r,r);
    float envelope=1.-smoothstep(2.1,${range},r);
    float wrap=clamp((dot(n,-ray)+.27)*.86,0.,1.);
    // A small bounce survives under an arm. Starve the blue channel
    // close to the bed, keep the core itself pale.
    float energy=vis*envelope*(.08+.92*wrap)*uHearth[i].w/(r2+.46);
    light += mix(vec3(1.,.39,.105),vec3(1.,.25,.057),smoothstep(.4,3.6,r))*energy;
  }
  return light;
}
`;

type Centre = {x:number;y:number;z:number};
interface Source { pos: THREE.Vector3; seed:number; depth?:Uint8Array; }

export function bakeEmber(pos:Centre, cast:typeof raycastWorld) {
  const data = new Uint8Array(rows*arc);
  for(let j=0;j<rows;j++) {
    const a=((j+.5)/rows-.5)*Math.PI, c=Math.cos(a), dy=Math.sin(a);
    for(let i=0;i<arc;i++) {
      const b=((i+.5)/arc-.5)*2*Math.PI;
      const ray=cast(pos.x,pos.y,pos.z,c*Math.cos(b),dy,c*Math.sin(b),range);
      data[j*arc+i]=ray.hit ? Math.round(255*ray.t/range) : 255;
    }
  }
  return data;
}

export function burnStrength(t:number,seed:number) {
  return .92+.053*Math.sin(t*7.1+seed)+.043*Math.cos(t*12.7-seed*.53)
    +.036*Math.sin(18.1*t+seed*1.9)*Math.cos(t*3.6);
}

/** Up to two nearby camps. Retain their bakes as the camera moves.
 * A ring of light can only reach as far as its first static blocker. */
export class HearthLight {
  readonly fires:Source[];
  private readonly active:(Source|undefined)[] = [];
  constructor(roots:readonly Centre[],private cast:typeof raycastWorld) {
    this.fires = roots.map(p=>({pos:new THREE.Vector3(p.x,p.y+.54,p.z),seed:p.x*2.3+p.z*7.2}));
    FIRE_LIGHT.uHearthCount.value=0;
  }
  update(eye:THREE.Vector3,t:number) {
    let near:Source|undefined, far:Source|undefined;
    let d0=65*65, d1=d0;
    for(const source of this.fires){
      const d=source.pos.distanceToSquared(eye);
      if(d<d0) {
        far=near; d1=d0;
        near=source; d0=d;
      } else if(d<d1) {far=source; d1=d;}
    }
    FIRE_LIGHT.uHearthCount.value=far?2:near?1:0;
    for(let i=0;i<FIRE_LIGHT.uHearthCount.value;i++){
      const f=(i?far:near)!;
      if(f!==this.active[i]){
        this.active[i]=f;
        f.depth ??= bakeEmber(f.pos,this.cast);
        shadowBytes.set(f.depth,i*arc*rows);
        masks.needsUpdate=true;
      }
      const p=f.pos;
      const fade=1-smoothstep(41,65,Math.sqrt(i?d1:d0));
      points[i].set(p.x,p.y,p.z,2.61*fade*burnStrength(t,f.seed));
    }
  }
}
