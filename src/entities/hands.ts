// All distances here in mm in the same neutral pose as the portrait.
// The dorsal seam and the cut leather fingers follow the palm's bones.
import { B, type MeshBuilder, type Outfit, r } from './humanoidKit';
import { bead, cord, ink, type Pin } from './tailor';

export function glove(m: MeshBuilder, outfit: Outfit, s: number, hero: boolean) {
  const hand=s>0?B.handR:B.handL, fore=s>0?B.foreR:B.foreL;
  const first=s>0?B.knuckleR:B.knuckleL, second=s>0?B.middleR:B.middleL;
  const last=s>0?B.tipR:B.tipL, thumb=s>0?B.thumbR:B.thumbL;
  const C=outfit.colors, covered=outfit.bracers || outfit.head==='helm';
  const base=covered?C.leather:C.skin, edge=ink(C.leather,0xdb9965,.36);
  const nail=ink(C.skin,0xffbd99,.42);
  const sub=m.sub, radial=m.radialK;
  m.sub=1; m.radialK=1;
  m.finish.set(edge,1).set(nail,3);
  const k=1+(outfit.build-1)*.48;
  m.tube([
    r([s*.225,.909,0],.028*k,.032*k,base,fore,hand,.25),
    r([s*.225,.89,-.001],.027*k,.033*k,base,fore,hand,.8),
    r([s*.228,.872,-.005],.026*k,.039*k,base,hand),
    r([s*.235,.848,-.011],.023*k,.044*k,base,hand,hand,0,2.5),
    r([s*.241,.834,-.012],.019*k,.043*k,base,hand,first,.08,2.8),
    r([s*.245,.824,-.013],.015*k,.042*k,base,hand,first,.23,2.7),
    r([s*.248,.817,-.014],.010*k,.037*k,base,hand,first,.78,3),
  ],{radial:hero?14:9,cap0:0,cap1:.22,shade:(j,a)=>.72+.3*Math.abs(Math.cos(a+.18*j))});
  for(let i=0;i<4;i++){
    const z=[-45,-24,-3,16][i], end=[751,745,750,762][i];
    const d=[9.55,10,9.45,8.4][i]*k, fan=[-2.9,-.8,1,4.1][i];
    const x=249-[.6,0,1,3.5][i];
    const f=(y:number,scale:number,col:number,pin:Pin,dx=0)=>{
      const [a,b,w]=typeof pin==='number'?[pin,pin,0]:pin;
      return r([s*(x+dx)*.001,y*.001,(z+fan*(824-y)/(824-end))*.001],
        d*scale*.001,d*scale*.00096,col,a,b,w,2.26);
    };
    m.tube([
      f(834,1.05,base,hand,-4),f(825,1.14,base,[hand,first,.28]),
      f(815,1.09,base,first),f(809,1.07,covered?edge:base,first),
      f(806,1.08,C.skin,first),f(802,.91,C.skin,first,-.35),
      f(792,.99,C.skin,[first,second,.52]),f(786,.91,C.skin,second,-.1),
      f(hemi(end),.8,C.skin,[second,last,.42],-.3),
      f(end+5,.78,C.skin,last,-1.1),f(end+1,.54,C.skin,last,-1.6)
    ],{radial:hero?8:6,cap0:0,cap1:.45,
      shade:(j,a)=>(j===5||j===7?.81:1)*(.84+.2*Math.cos(a-.31*i)*s)});
    if(hero)bead(m,[s*(x+d*.61),end+8,z+fan*.9],[1.23,5.9,4.65],nail,last,6,4);
    if(hero&&covered)cord(m,[[s*257,852,z+2,.3],[s*260,837,z,1.56],[s*260.5,826,z,1],[s*259.2,819,z,.4]],
      edge,j=>j===3?[hand,first,.5]:hand,5,1);
  }

  // The thumb crosses the folded fingers without being welded to them.
  cord(m,[[s*231,879,-26,13],[s*218,865,-40,17],[s*210,852,-48,15],[s*206,841,-51,12],[s*204,836,-53,12]],
       base,j=>j===0?hand:j===1?[hand,thumb,.46]:thumb,hero?10:7,covered?1:3);
  cord(m,[[s*206,841,-51,12],[s*203,833,-54,11],[s*201,823,-56,10.8],[s*201,814,-57,9],
    [s*202,809,-56,6.6],[s*203,807,-55,.15]],C.skin,thumb,hero?9:6,3);
  if(hero)bead(m,[s*195,816,-63],[3,6.3,3.3],nail,thumb,6,4);
  if(covered) {
    // Punched wrist straps, heel of palm left soft.
    cord(m,[[s*236,884,31,1],[s*250,883,17,4],[s*256,880,-5,5],[s*254,876,-27,4],[s*241,872,-41,2]],
      edge,hand,hero?7:5,1);
    if(hero) {
      bead(m,[s*260,881,-6],[2.6,5.4,5.4],C.metal,hand,8,4);
      cord(m,[[s*252,873,14,.5],[s*256,868,5,1],[s*258,861,-12,1.3],[s*253,854,-33,.6]],
        0xc79253,hand,5,0);
    }
  }
  m.sub=sub; m.radialK=radial;
}

// Shorter little finger, same joint driver. Keep the last ring clear on closure.
function hemi(end:number){ return Math.max(769,end+10); }
