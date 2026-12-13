// The linen and the split riding coat. Measurements in millimetres.
// Each skirt is cut around *one* thigh and can open all the way to the belt.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { ink, mix, panel, type Pin, type Sample } from './tailor';
import { smoothstep } from '../core/math';

const {sin,cos,abs,max,PI}=Math;

export function bodyPin(y:number):Pin {
  if(y<=966)return B.hips;
  if(y<1070)return [B.hips,B.spine,(y-966)/104];
  if(y<1250)return [B.spine,B.chest,(y-1070)/180];
  return B.chest;
}

export function coat(m:MeshBuilder,o:Outfit,hero:boolean) {
  const c=o.colors,k=o.build,ar=o.armour;
  const keeper=ar?.kind==='jack' && o.pauldron==='both';
  const linen=hero?ink(c.tunic,0x755c48,.23):c.tunic;
  const dye=ar?.col ?? linen;
  const brown=ink(c.leather,0xa05f31,.22);
  const trim=hero&&!keeper?ink(c.metal,0x956039,.33):c.trim;
  const hem=hero?ink(c.cloak,c.trousers,.32):ink(c.tunic,c.cloak,.38);
  // Curvature and tension concentrate at the belt and the last rib.
  const sections=[
    [818,94,63,4], [846,146,95,6], [907,163,110,6], [944,161,113,9],
    [977,154,108,6],[1017,146,103,4],[1045,144,106,3],[1056,151,114,1],
    [1064,146,108,1],[1080,153,110,1],[1091,146,107,0],[1116,141,104,-2],
    [1169,147,108,-4],[1212,151,112,-7],[1268,166,124,-10],
    [1321,175,129,-15],[1364,179,122,-13],[1408,178,114,-4],
    [1442,165,101,1],[1468,133,88,2],[1490,81,74,2],[1505,38,38,0],
  ];
  const metal=ar?.kind==='scale';
  panel(m,hero?36:18,sections.length-1,(u,_,i,j):Sample=>{
    const [h,w,l,z]=sections[j],a=u*2*PI;
    const t=sin(a),f=cos(a),tight=smoothstep(1043,1110,h)*(1-smoothstep(1370,1440,h));
    const fold=sin(7*a+h*.017+1.2*cos(2*a))+.43*cos(13*a-h*.011);
    const grip=1+max(0,1-abs(1054-h)/62)*2;
    const kilt=h<955, garment=h>=1045&&ar;
    const rib=(garment?6:1)+fold*(metal?1:3.1);
    const welt=garment&&ar?.kind==='jack'?.5+.43*sin(12*a+h*.04)*sin(12*a-h*.04):0;
    let col=kilt?c.trousers:garment?dye:linen;
    if(hero&&!garment&&!kilt)col=ink(linen,hem,.82+.09*cos(a+h*.008));
    if(hero&&garment&&ar?.kind==='ribs')col=brown;
    const depth=(l+rib+welt*4+3*sin(a*5-.53))*k;
    const y=h+grip*.98*fold+3*sin(3*a)+tight*(9*t+7*fold);
    const shadow=(.94+.09*fold-.31*welt)*(h===1064||h===1091?.56:h===1056?1.07:.94);
    return {p:[t*(w+rib)*k,y,z-f*depth],pin:bodyPin(h),col,light:shadow,
      finish:garment?(metal?2:ar.kind==='ribs'?1:0):0};
  },true);
  if(!o.skirt)return;
  for(const s of [-1,1]) {
    const th=s<0?B.thighL:B.thighR, shin=s<0?B.shinL:B.shinR;
    const n=hero||o.captain?24:14, rows=hero||o.captain?12:8;
    const low=hero?max(440,938-o.skirt*1000):920-o.skirt*1000;
    const outer=hero?ink(c.cloak,ar?.col??c.trousers,keeper?.71:.17):c.tunic;
    const darker=ink(outer,0x0e1018,.31);
    const lining=ink(outer,c.trousers,.53);
    // The spiral side seam moves to the rear at the hem. Do not join
    // the centre back across the legs on the long stride or crouch.
    const cut=(u:number,v:number,lift=0):Sample=>{
      const line=sin(u*PI), bend=v*v, flank=smoothstep(.42,.89,u);
      const lower=low + (hero ? (s>0?35:-23)+80*max(0,1-u*4)-43*line+37*flank : -32*line);
      const y=mix(982,lower,v)+bend*(12*sin(u*15+s)+5*cos(32*u+v));
      const a=mix(-.14,hero?1.90:PI+.06,u);
      const b=mix(-1.26+v*(hero?.37:.1)+.093*s,hero?2.78:4.24,u);
      const open=smoothstep(.01,.52,v), leg=smoothstep(0,.42,v);
      const f=sin(17*u+.24*s+.52*v)+.47*cos(34*u-.84*v+.81*s);
      const crease=(2+3.5*v+3.5*open)*f;
      const tuck=hero?16*(1-cos(v*PI)):27*v;
      const x=mix(166*k*sin(a),98+(96*k+tuck+crease)*sin(b),open);
      const z=mix(5-(124*k+crease*.61)*cos(a),6-(109*k+crease+tuck*.38)*cos(b),open);
      const norm=mix(a,b,open);
      const bias=.82+.14*f+.05*cos(41*u)-.13*flank;
      const visible=hero&&u>.44;
      const cloth=visible?outer:hero?ink(outer,dye,ar?.kind==='jack'?.67:.24):ink(linen,dye,.34);
      const pin:Pin=y<454 ? [th,shin,.7*smoothstep(0,240,454-y)] : [B.hips,th,leg];
      const overlap=s<0?-5*(1-flank):0;
      return {p:[s*(x+sin(norm)*lift),y,z+overlap-cos(norm)*lift],pin,
        col:ink(cloth,visible?darker:hem,.24*flank+.09*bend),finish:0,light:bias*(.72+.29*smoothstep(0,.24,v))};
    };
    panel(m,n,rows,(u,v)=>cut(u,v),false,s>0);
    // The liner must read from under the knee during a vault. Reusing
    // all the border samples avoids meeting the outside along a chord.
    panel(m,n,rows,(u,v)=>({...cut(u,v,-2),col:lining,light:.52}),false,s<0);
    if(o.captain){
      // Overlapping red folds ride with the knee, leaving the inner seam
      // open in the saddle. The short gold bars stop at the vent.
      panel(m,24,9,(u,v,i,j)=>{
        const q=cut(.031+.933*u,.79+v*.18,4.5);
        q.col=[hem,c.cloak,trim,c.cloak,hem,darker,c.cloak,trim,hem,darker][j];
        q.light=(q.light??1)*(.84+.17*cos(29*u));
        return q;
      },false,s>0);
      const selvedge=[0,.071,.09,.135,.146,.24,.5,.76,.854,.865,.91,.929,1];
      panel(m,12,12,(_,v,i)=>{
        const q=cut(.18+.135*selvedge[i]+.036*v,.13+.727*v,5);
        q.col=[darker,c.cloak,trim,trim,c.cloak,hem,c.tunic,hem,c.cloak,trim,trim,c.cloak,darker][i];
        return q;
      },false,s>0);
      for(let k=0;k<3;k++){
        panel(m,4,3,(u,v,i,j)=>{
          const t=.54+k*.097+.023*v;
          const q=cut(.221+.053*u+.036*t,t,7.1);
          q.col=j===0||j===3?hem:i===0||i===4?c.cloak:trim;
          q.light=1.09;
          return q;
        },false,s>0);
      }
    }
    for(const bottom of [false,true]) {
      const cuts=bottom?n:rows;
      const bands=hero?[0,.006,.014,.019,.041,.049,.054]:[0,.018,.038];
      panel(m,cuts,bands.length-1,(u,_,i,j)=>{
        const step=bands[j]*(bottom?.83:1);
        const a=bottom?cut(u,1-step,j?2:-1):cut(step,u,j?2:-1);
        const gold=j===2||j===5;
        return {...a,col:gold?trim:hem,light:gold?1.18:j===0?.32:.72};
      },false,s<0);
    }
  }
  if(!hero)return;
  // The overlapping front edge is free below the waist. It falls across
  // the join at rest and swings clear of the opposite knee on a climb.
  const cutFront=(u:number,v:number,h=0):Sample=>{
    const fall=1-v, slope=fall*fall, wave=sin(u*12+fall*.84);
    const edge=smoothstep(0,.84,fall);
    const x=mix(-107,-164,edge)+u*mix(182,138,edge)+sin(PI*fall)*8;
    const dy=fall*(188+95*(1-u)+6*wave)+31*slope*sin(PI*u);
    const z=-146+15*slope+.0017*(x+edge*88)**2+wave*(2+6*fall)-h;
    const col=ink(hem,keeper?dye:c.cloak,.56);
    return {p:[x,952-dy,z],pin:[B.hips,B.thighL,smoothstep(.02,.6,fall)],col,finish:0,
      light:(.85+.16*wave)*(.53+.47*smoothstep(0,.24,fall))};
  };
  panel(m,16,12,(u,v)=>cutFront(u,v));
  panel(m,16,12,(u,v)=>({...cutFront(u,v,-2),col:hem,light:.51}),false,true);
  for(const side of [-1,0,1]){
    panel(m,side?12:16,7,(u,v,i,j)=>{
      const l=[0,.003,.009,.014,.023,.028,.038,.043][j];
      const t=l*(side?1.58:1),h=[-1,1,2,2.5,1.7,2,2,1][j];
      const q=side?cutFront(side<0?t:1-t,u,h):cutFront(u,t,h);
      q.col=[brown,hem,trim,trim,hem,hem,trim,hem][j];
      if(j===3)q.light=1.34;
      return q;
    },false,side===-1);
  }
}
