// A separate shoulder piece can turn through the mantle's armhole.
// All the binding follows the same skinned rings as the cloth below it.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { bead, cord, ink, mix, panel, type Pin, type Sample, type V } from './tailor';
import { smoothstep } from '../core/math';

const {sin,cos,PI,abs}=Math;
const tau=PI*2;
export function sleeves(m:MeshBuilder,o:Outfit,s:number,hero:boolean){
  const c=o.colors, k=o.build;
  const ar=s<0?B.armL:B.armR,fo=s<0?B.foreL:B.foreR,hand=s<0?B.handL:B.handR;
  const hi=ink(c.leather,0xbe7747,.42),dark=ink(c.leather,0x190f14,.46);
  const skin=o.bracers;
  const fore=skin?ink(c.leather,0x673e26,.57):c.wraps;
  const blue=hero?ink(c.cloak,0x282441,.35):c.cloak;
  const top=o.mantle?blue:c.tunic;
  const cloth=hero?ink(c.tunic,top,.73):c.tunic;
  const inner=ink(cloth,c.trousers,.43),deep=ink(top,0x0c0e19,.38);
  const gold=ink(c.trim,0xd6b67a,hero?.38:.12);
  const pin=(y:number):Pin=>y>1415?[ar,B.chest,.33*smoothstep(1415,1500,y)]:
    y>1090?[fo,ar,smoothstep(1090,1222,y)]:y<935?[fo,hand,.58*smoothstep(0,41,935-y)]:fo;
  // Cloth pinched in the crook of the arm and sleeved under the guard.
  // The front compresses far more than the back on a tight bend.
  const run=[
    [888,225,27,31,fore], [903,225,33,36,dark], [925,225,36,39,fore],
    [988,223,40,46,fore],[1056,221,48,50,fore],[1095,220,49,51,fore],
    [1112,219,47,48,dark],[1116,218,51,51,inner],[1125,218,54,54,cloth],
    [1134,217,51,52,inner],[1146,216,56,58,cloth],[1155,215,53,55,inner],
    [1161,215,63,65,cloth],[1170,215,63,67,cloth],[1179,215,57,61,inner],
    [1196,214,68,69,cloth],[1209,214,63,67,inner],[1221,213,61,64,cloth],
    [1232,210,64,68,cloth],[1248,210,59,67,inner],[1291,208,60,64,cloth],
    [1338,207,63,68,top],[1398,201,68,74,top],[1430,193,73,79,top],
    [1467,186,61,62,top],[1489,181,34,42,top],[1495,181,0,0,deep],
  ];
  const count=hero?18:12;
  panel(m,count,run.length-1,(u,_,i,j)=>{
    const a=tau*u,[y,x,w,l,col]=run[j],f=cos(a),t=sin(a);
    const bell=smoothstep(1102,1202,y)*(1-smoothstep(1320,1442,y));
    const pleat=sin(5*a+.019*y+.95*sin(3*a))+.68*sin(7*a-.031*y+s);
    const fold=bell*(5.7*cos(2*a+s+y*.028)+6.7*t+3.1*pleat);
    const ripple=bell*3.4*pleat;
    return {p:[s*(x+(w+ripple)*t*k),y+fold,(y>1100&&y<1204?5:0)-(l+ripple)*f*k],
      pin:pin(y),col:!skin&&col===dark?c.wraps:col,finish:skin&&j<7?1:0,
      light:(col===inner?.73:1)*(.83+.13*pleat-.07*f)*(.94+.08*t)};
  },true,s<0);
  if(o.mantle){
    // Overlapping blue raglan cap with a turned hem. Its high point is
    // at the neck and the long tongue protects the outside of the arm.
    const cap=[
      [1280,65,71,deep],[1277,77,82,deep],[1281,80,85,gold],
      [1285,80,85,deep],[1290,79,84,deep],[1301,81,86,top],[1306,82,88,gold],
      [1309,81,87,blue],[1315,81,87,deep],[1321,76,86,blue],
      [1360,79,88,blue],[1410,85,91,top],[1450,85,91,blue],
      [1478,78,83,blue],[1498,64,65,top],[1511,26,34,deep],[1508,0,0,deep],
    ];
    const collar=(a:number,j:number,lift=0):Sample=>{
      const [y,w,l,col]=cap[j],t=sin(a),f=cos(a);
      const edge=1-smoothstep(1325,1505,y),puff=sin(4*a+s+y*.007)+.51*sin(8*a+y*.024);
      const fold=(1.4+edge*3.7)*puff;
      const x=mix(209,174,smoothstep(1358,1512,y));
      const drop=edge*(-45*t+12*f+11*sin(2*a+s)+3.3*fold)+s*5*edge;
      return {p:[s*(x+(w+fold+lift)*k*t),y+drop,3-(l+fold+lift)*f*k],col,
        light:(.92+.14*puff+.07*t)*(j===1||j===8?.66:1),pin:pin(y),finish:0};
    };
    panel(m,hero?24:14,cap.length-1,(u,_,i,j)=>collar(u*tau,j),true,s<0);
    if(hero){
      // Alternating lozenges in the border, tucked below the loose piping.
      panel(m,36,2,(u,_,i,j)=>{
        const a=u*PI*1.16-.19;
        const c0=collar(a,4,1.8), c1=collar(a,6,1.8);
        const t=j===1?.5:j===0?.07:.91;
        return {p:c0.p.map((x,h)=>mix(x,c1.p[h],t)) as V,
          pin:ar,col:(i+j)%2?deep:ink(gold,top,.28),light:j===1?1.02:.58};
      },false,s<0);
    }
  }
  // Wrapped hide folds around the wrist. Both sides use the same fit as
  // the fingers. The bracing arm has one extra crossed strap.
  const band=(y:number,w:number,radius:number,slant:number,tone:number,binding:boolean)=>{
    const x=225-(y-897)*.031;
    const sample=(a:number,v:number,lip:number):V=>[
      s*(x+(radius+lip)*k*sin(a)),
      y+w*v+slant*cos(a+.43*s)+1.3*sin(3*a+s),
      -(radius+lip+3)*k*cos(a)
    ];
    panel(m,hero?18:12,5,(u,_,i,j)=>{
      const lip=[-4,.5,1.5,2,1, -3][j];
      const col=j===0||j===5?ink(tone,dark,.42):j===3?ink(tone,0xeaca90,.15):tone;
      return {p:sample(u*tau,[-.5,-.48,-.37,.32,.46,.5][j],lip),pin:fo,
        col,finish:binding?2:skin?1:0,light:j===0||j===5?.59:.98};
    },true,s<0);
  };
  band(921,29,38,1,skin?hi:inner,false);
  if(hero)band(910,5,40,1,c.metal,true);
  band(956,20,43,8,skin?hi:cloth,false);
  band(1072,31,51,7,skin?hi:inner,false);
  band(1101,14,52,-2,skin?dark:cloth,false);
  if(!hero)return;
  band(1063,5,53,7,c.metal,true);
  if(s<0)band(1014,17,48,42,hi,false);
  for (const side of [-1,1]) {
    const seam:[number,number,number,number][]=[];
    for(let j=0;j<=10;j++) {
      const t=j/10,y=977+76*t,r=44+6*t;
      seam.push([s*(223-2*t+r*.85),y,r*.47*side,1.9]);
    }
    cord(m,seam,hi,fo,5,1);
  }
  for(const [y,w] of [[923,39],[957,44],[1073,52]]){
    const x=s*(225-(y-897)*.031+w*k);
    bead(m,[x,y,-5],[2.3,4.2,4.2],c.metal,fo,7,3);
  }
}
