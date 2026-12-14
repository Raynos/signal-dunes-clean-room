// Tops of the exposed beds are a fracture surface, not the vertical
// section seen in the distant cliffs. Each parting has a chipped lip
// and a dark deep run. Use the same map for the cut and its inner light.
import { clamp01, mulberry32, smoothstep } from '../core/math';
import { field,survey } from './relief';

export function faultStone(n=512){
  const relief=new Float32Array(n*n),pigment=new Float32Array(n*n);
  const warp=field(5,7,157),chips=field(61,83,64),powder=field(216,168,671);
  const stain=field(24,7,459),bed=field(8,7,77),oxide=field(102,54,17);
  const k=13,rnd=mulberry32(771452);
  const centres=Array.from({length:k*k},()=>({
    x:.08+.84*rnd(),y:.11+.78*rnd(),h:rnd()-.5,tone:rnd()-.5,
  }));
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=(i+.5)/n,v=(j+.5)/n,p=j*n+i;
    const w=warp(u,v),b=bed(v,u),c=chips(u,v),q=powder(u,v),s=stain(u,v),o=oxide(u,v);
    const x=u*k+.37*w+.086*s+.025*c+.013*q;
    const y=v*k+.31*b-.13*w+.037*c+.029*o;
    const column=Math.floor(x),row=Math.floor(y);
    let a=100,z=100,nearest=0;
    for(let iy=row-1;iy<=row+1;iy++)for(let ix=column-1;ix<=column+1;ix++){
      const index=(iy+k)%k*k+(ix+k)%k;
      const site=centres[index],dx=x-ix-site.x,dy=y-iy-site.y;
      const d=dx*dx+dy*dy;
      if(d<a){z=a;a=d;nearest=index;}
      else if(d<z)z=d;
    }
    const f=centres[nearest];
    const width=(Math.sqrt(z)-Math.sqrt(a))*.5;
    const fissure=1-smoothstep(.002,.034+.016*(b+1),width);
    const cut=1-smoothstep(.017,.123+.084*c,width);
    const lip=smoothstep(.01,.07,width)*(1-smoothstep(.07,.14,width));
    const salt=smoothstep(.29,.77,s*.39+q*.21+o*.65+.28*c);
    const vein=Math.abs(Math.sin((v*41+u*22+.97*w+.19*c+.08*o)*Math.PI));
    const part=1-smoothstep(.026,.23,vein);
    const lamina=part*smoothstep(-.31,.49,b+s*.45);
    relief[p]=n/512*(2.1*f.h+1.61*b+1.53*w+.42*s+.59*c+.31*o+.17*q-
      3.62*fissure-1.39*cut-.53*lamina-.78*salt);
    pigment[p]=clamp01(.536+.23*f.tone+.063*c+.052*o+.057*q+.1*b+.093*w+
      .096*lip-.272*fissure-.136*cut-.128*lamina-.093*salt);
  }
  return survey('Uzur • shattered shale',n,relief,pigment,1.17);
}
let map:ReturnType<typeof faultStone>|undefined;
export function releasedShale(){ return map??=faultStone(); }
