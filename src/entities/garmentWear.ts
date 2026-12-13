// Consequences of crossing the desert, in the garment's own frame.
import * as THREE from 'three';
import { clamp, damp, mulberry32, smoothstep } from '../core/math';
import { field, survey } from '../render/relief';
import type { SurfaceKind } from '../world/height';

export class GarmentWear {
  // x pigment load, y dampness, z high water mark, w current depth
  readonly state=new THREE.Vector4(.13,0,0,0);
  cross(dt:number,speed:number,surface:SurfaceKind,grounded:boolean,slide:boolean,depth:number) {
    const a=this.state, distance=grounded?speed*dt:0;
    a.w=depth;
    if(depth>.002) {
      a.y=damp(a.y,1,15,dt);
      a.z=Math.max(depth+.026,a.z-dt*.013);
      a.x=damp(a.x,0,1.2+6*smoothstep(.02,.4,depth),dt);
    } else {
      a.y=damp(a.y,0,.065,dt);
      a.z=Math.max(0,a.z-.008*dt);
      if(a.y<.024){ a.y=0; a.z=0; }
      const sand=surface==='ash'||surface==='sand';
      const pickup=sand?(slide?.042:.012):surface==='salt'?.009:.002;
      a.x+=(1-a.x)*(1-Math.exp(-pickup*distance*(1-.86*a.y)));
    }
  }
}

let hide:THREE.DataTexture;
/** Dry hide between seam and stitch. Warped cellular grain and directionally
 * stretched checks move with the folded surface. Both are mip filtered. */
export function hideGrain(){
  if(hide)return hide;
  const n=256, cells=28, rng=mulberry32(411);
  const pts=Array.from({length:cells*cells},()=>[.08+.84*rng(),.08+.84*rng()]);
  const heights=new Float32Array(n*n), dye=new Float32Array(n*n);
  const vein=field(5,12,235), scar=field(5,64,821), warp=field(18,14,632);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=i/n,y=j/n,dx=warp(x,y),dy=warp(y+1.7,x+.24);
    const u=(x+.01*dx)*cells, v=(y+.009*dy)*cells;
    const a=Math.floor(u),b=Math.floor(v);
    let f=100,g=100;
    for(let l=b-1;l<=b+1;l++)for(let k=a-1;k<=a+1;k++){
      const [r,t]=pts[((l+cells)%cells)*cells+(k+cells)%cells];
      const d=(k+r-u)**2+(l+t-v)**2;
      if(d<f){g=f; f=d;}else if(d<g)g=d;
    }
    const crack=1-smoothstep(.016,.21,Math.sqrt(g)-Math.sqrt(f));
    const fibres=scar(x,y+x+.019*dx), cloudy=vein(x,y);
    const score=smoothstep(.45,.81,fibres);
    const rough=rng()-.5;
    heights[j*n+i]=-.56*crack-.86*score+.38*rough+.31*cloudy-.33*f;
    dye[j*n+i]=clamp(.48+.26*cloudy+.20*fibres+.22*rough+.32*score-.16*crack,0,1);
  }
  return hide=survey('Salt-cured leather',n,heights,dye,1.55);
}
