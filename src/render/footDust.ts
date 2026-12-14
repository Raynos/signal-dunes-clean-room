import type { SurfaceKind } from '../world/height';
import type { Fx } from './fx';

// The same alternating foot presses a mark into the track map.
export const soleSide=(foot:0|1)=>foot===0 ? -.108 : .108;
export const CHIP=2, SCUFF=5;

const dry:Record<SurfaceKind,[number,number,number,number]>={
  // Linear colour of the soil in suspension and fraction shaken loose.
  sand:[.71,.44,.23,1], ash:[.37,.29,.245,.94],
  soil:[.46,.255,.129,.6], road:[.58,.363,.215,.48],
  salt:[.64,.6,.57,.24], scree:[.36,.218,.145,.26],
  rock:[0,0,0,0], water:[0,0,0,0],
};

/** A kick from the trailing edge. Fine dust lifts, drifts and comes
 * apart. The heavier grains follow the heel for a fraction of a step.
 * dx,dz give the direction of actual travel, even on a backward roll. */
export function kickDust(dust:Pick<Fx['dust'],'add'>,surface:SurfaceKind,x:number,y:number,z:number,
  dx:number,dz:number,effort:number,side:number,roll:boolean,reduced:boolean,rand=Math.random) {
  const [r,g,b,load]=dry[surface];
  if(!load)return;
  const push=(roll?1.63:1)*(.43+effort*.71);
  const layers=reduced?1:roll?6:effort>.44&&load>.38?3:2;
  const veil=(.104+.222*load)*(.61+.39*effort)*(roll?.76:1)*(reduced?.55:1);
  for(let j=0;j<layers;j++){
    const spread=(rand()-.5)*(roll?.44:.094);
    const heel=.01+rand()*(roll?.21:.095);
    const back=(.5+1.24*rand())*push, out=(side*.13+rand()-.5)*(roll?2.33:1.09);
    const width=(.112+rand()*.073)*(.8+.2*load)*(roll?1.44:1);
    dust.add(x-dx*heel-dz*spread,y+.035+rand()*.04,z-dz*heel+dx*spread,
      -dx*back-dz*out,(.41+rand()*.53)*push,-dz*back+dx*out,
      (.43+rand()*.31)*(.86+.29*load),width,width*(2.7+rand()*1.72),
      r,g,b,veil*(.71+.49*rand()),SCUFF,.41,2.87);
  }
  if(reduced)return;
  const count=roll?14:Math.round(1+effort*(2.1+3.8*load));
  for(let j=0;j<count;j++){
    const spread=(rand()-.5)*(roll?.4:.087);
    const back=(.62+rand()*2.04)*push, out=(rand()-.5+side*.16)*push*1.22;
    const sun=.56+rand()*1.21;
    const height=(.61+rand()*1.11)*push;
    dust.add(x-dz*spread,y+.037,z+dx*spread,-dx*back-dz*out,height,-dz*back+dx*out,
      .08+height*.095,.012+.013*rand(),.005,r*sun,g*sun,b*sun,.83,CHIP,19,.76,.044);
  }
}
