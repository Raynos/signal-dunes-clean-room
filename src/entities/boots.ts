// Sand boots. Work in millimetres from the ankle centre. Both feet have
// an inside arch and an asymmetric last, with a rolled toe for kneeling.
import { B, type MeshBuilder, type Outfit, r } from './humanoidKit';
import { bead, cord, ink, mix, panel, type Pin, type Sample } from './tailor';

const last=[
  [-9,-216],[16,-211],[39,-188],[50,-152],[54,-116],[49,-83],
  [47,-50],[48,-16],[46,20],[40,53],[29,69],[15,74],
  [0,76],[-18,72],[-34,62],[-44,44],[-45,22],[-42,-10],
  [-40,-43],[-46,-82],[-52,-115],[-52,-154],[-47,-184],[-34,-207],
];
const TAU=2*Math.PI;

export function boots(m: MeshBuilder, o:Outfit, s:number, hero:boolean) {
  const C=o.colors, sh=s<0?B.shinL:B.shinR, ft=s<0?B.footL:B.footR, th=s<0?B.thighL:B.thighR;
  const x=s*100, k=o.build, flipped=s<0, tall=hero||o.bracers;
  const edge=ink(C.leather,0xce8752,.42), top=ink(edge,0x1f1112,.39), seam=ink(edge,0xe3a467,.42);
  const sole=ink(C.leather,0x1e1113,.5), dark=ink(top,0x140c18,.32);
  const rad=m.radialK, sub=m.sub;
  m.sub=m.radialK=1;
  // Knee bag tucks into the cuff. Stagger the compressed folds.
  const t=C.trousers;
  m.tube([
    r([x*.00094,.912,.003],.078*k,.09*k,t,B.hips,th,.57),
    r([x*.00094,.838,.002],.079*k,.089*k,t,th),
    r([x*.00097,.735,0],.073*k,.083*k,t,th),
    r([x*.00099,.57,0],.063*k,.071*k,t,th,sh,.1),
    r([x*.001,.506,-.006],.062*k,.07*k,t,th,sh,.29),
    r([x*.001,.472,-.01],.061*k,.067*k,t,th,sh,.5),
    r([x*.001,.449,-.008],.066*k,.068*k,t,th,sh,.6),
    r([x*.001,.441,-.005],.059*k,.061*k,t,th,sh,.69),
    r([x*.001,.424,-.002],.069*k,.069*k,t,th,sh,.84),
    r([x*.001,.403,0],.066*k,.065*k,t,th,sh,.9),
    r([x*.001,.363,.006],.053*k,.061*k,t,sh),
  ],{radial:hero?18:10,cap0:.26,cap1:0,
    disp:(j,a)=>[0, .009*Math.sin(a*2.2+j*.81)*Math.min(1,j*.25),0],
    scale:(j,a)=>.983+.042*Math.sin(6*a+.63*j+.27*Math.sin(a*3)),
    shade:(j,a)=>(j===7?.58:j===9?.63:.92)*(.88+.13*Math.cos(5*a-1.4*j))});

  // The sole, welt and whole upper share an outline. At the throat the
  // sections gradually take the shape of an ankle, leaving room for the heel.
  const sections=hero?last.length:12;
  const rows=[0,1,2,3,4,5,6,7,8,9,10,11,12];
  if(!hero)rows.splice(2,3);
  const lastStart=panel(m,sections,rows.length-1,(u,_,i,j):Sample=>{
    const a=u*TAU, [lx,lz]=last[i*(hero?1:2)], h=rows[j];
    const tip=Math.max(0,(-lz-156)/60), heel=Math.max(0,(lz-42)/36);
    const arch=Math.exp(-(((lz+34)/43)**2))*(lx<0?11:5);
    const floor=arch+tip*tip*14+heel*heel*3;
    const height=[0,1,9,11.5,14,18,23,39,52,67,83,102,127][h];
    const narrow=[.942,.97,.987,1,1.01,.992,.971,.95,.868,.715,.48,.19,0][h];
    const ax=((h<9?49:45)+2*Math.sin(4*a+h))*Math.sin(a);
    const az=5-52*Math.cos(a);
    const xx=mix(ax,lx,narrow), zz=mix(az,lz,narrow);
    const upper=h>=6?Math.max(0,-Math.cos(a)):0;
    const pinch=h>=8?(h-8)/4:0;
    const y=height+floor*Math.max(0,1-h*.095)+upper*8
      +pinch*(7*Math.sin(a-.8)-12*Math.cos(a))+(h===10?-6:0)*Math.cos(2*a)
      -tip*13*Math.max(0,1-Math.abs(h-8)*.33);
    const col=[sole,sole,sole,edge,seam,sole,C.leather,top,top,edge,top,dark,C.leather][h];
    const scuff=tip+.24*Math.sin(a*7+h*2);
    const pin:Pin=h<9?ft:[ft,sh,(h-8)*.18];
    return {p:[x+s*xx*k,y,zz],pin,finish:1,
      col:h>6?ink(col,0xa56b40,.12+scuff*.25):col,
      light:(h===5?.48:h===2?.65:1)*(.87+.12*Math.sin(a*3))};
  },true,flipped);
  // Close the bottom separately to keep sole normals sharp.
  panel(m,sections,1,(u,v,i)=>{
    const [lx,lz]=last[i*(hero?1:2)];
    const tip=Math.max(0,(-lz-156)/60), heel=Math.max(0,(lz-42)/36);
    const floor=Math.exp(-(((lz+34)/43)**2))*(lx<0?11:5)+tip*tip*14+heel*heel*3;
    const ax=(49+2*Math.sin(4*u*TAU))*Math.sin(u*TAU),az=5-52*Math.cos(u*TAU);
    return {p:[x+s*v*mix(ax,lx,.942)*k,mix(5,floor,v),mix(-59,mix(az,lz,.942),v)],pin:ft,col:sole,light:.55,finish:1};
  },true,flipped);

  const height=tall?(s>0?390:374):326;
  // Crease the leather more at the ankles and leave a folded opening.
  const run=[
    [89,46,55],[117,52,58],[126,56,61],[133,51,59],[145,55,61],[156,50,58],
    [181,52,59],[187,56,62],[197,53,60],[216,54,61],
    [height-72,64,72],[height-26,68,74],[height+5,69,74],[height+15,72,75],
    [height+20,62,68],[height-25,56,59],
  ];
  const ankle=(a:number,y:number,rx:number,rz:number,flair:number):[number,number,number]=>{
    const f=flair*(1.85*Math.sin(5*a+y*.026)+.9*Math.sin(9*a-y*.037));
    return [x+s*(rx+f)*k*Math.cos(a),y+flair*(7*Math.cos(a+s*.47)+4*Math.sin(2*a+y*.056)),
      9+(rz+f)*k*Math.sin(a)];
  };
  panel(m,hero?18:10,run.length-1,(u,_,i,j)=>{
    const a=u*TAU, [y,rx,rz]=run[j];
    const col=j>=14?sole:j===13?edge:j<9||tall?top:C.wraps;
    const pin:Pin=j<2?[ft,sh,.43+.4*j]:sh;
    return {p:ankle(a,y,rx,rz,1), pin, col:ink(col,C.leather,.14*Math.cos(2*a)+.17),
      light:([3,5,8,12,15].includes(j)?.54:.95)*(.93+.13*Math.cos(a*4+.31*j)),finish:j<9||tall?1:0};
  },true,flipped);
  const strip=(cy:number,rx:number,rz:number,w:number,tilt:number,tone:number,leather:boolean)=>{
    panel(m,hero?20:12,4,(u,_,i,j)=>{
      const a=u*TAU;
      const extra=[-3,1,1.6,1,-2][j];
      const y=cy+[-.5,-.39,0,.39,.5][j]*w+tilt*Math.sin(a+s*.63);
      return {p:ankle(a,y,rx+extra,rz+extra,.55),pin:sh,
        col:j===3?ink(tone,seam,.29):tone,finish:leather?1:0,
        light:[.42,.72,1,1.04,.53][j]*(.95+.09*Math.sin(a*7))};
    },true,flipped);
  };
  strip(height-11,73,77,38,3,C.leather,true);
  strip(149,56,63,20,-13,edge,true);
  if(hero){
    // A length of faded cloth tucked under the boot straps, a repaired
    // left calf and a diagonal fastening with brass work on the outside.
    const cloth=ink(C.wraps,0x593529,.38);
    strip(height-55,70,76,43,-10,cloth,false);
    strip(height-85,66,73,33,15,ink(cloth,C.wraps,.3),false);
    strip(height-61,71,77,14,33,C.leather,true);
    strip(224,58,65,18,-20,top,true);
    if(s<0)strip(261,63,70,24,-14,cloth,false);
    for (const y of [153,height-7]) {
      const radius=y===153?57:74;
      const cx=x+s*radius*k;
      cord(m,[[cx,y-13,-8,1.6],[cx+s*3,y-12,13,2.1],[cx+s*3,y+7,14,2.2],[cx,y+9,-7,1.9],[cx,y-13,-8,1.7]],
        C.metal,sh,5,2);
      bead(m,[cx+s*2,y-3,2],[3,3,4],C.metal,sh,6,4);
    }
    // Trace the actual upper. A cord drawn through guessed points can
    // float above one size of boot and disappear inside the next.
    type Knot=[number,number,number,number];
    function at(i:number,j:number,dx:number,dy:number,dz:number,r:number):Knot {
      const row=Math.floor(j), f=j-row;
      const a=3*(lastStart+((i+sections)%sections)+row*sections);
      const p=(id:number)=>mix(m.pos[a+id],m.pos[a+id+3*sections],f)*1000;
      return [p(0)+s*dx,p(1)+dy,p(2)+dz,r];
    }
    for(let n=0;n<4;n++) {
      const row=9.1+n*.6, path:Knot[]=[];
      for(let j=-3;j<=3;j++) {
        const q=row+.036*j-.06*j*j;
        path.push(at(j,q,.48*j,2.1-.16*j*j,-.94,Math.abs(j)===3?1:2.36));
      }
      cord(m,path,n===3?edge:dark,j=>[ft,sh,Math.max(0,(row+.036*(j-3)-.06*(j-3)**2-8)*.18)],6,1);
    }
    const welt:Knot[]=[];
    for(let j=-4;j<=4;j++)welt.push(at(j,7,.39*j,.2,-1,Math.abs(j)===4?.35:1.24));
    cord(m,welt,seam,ft,5,1);
    const heel:Knot[]=[];
    for(let j=5;j<=11;j++)heel.push(at(12,j,0,0,1,2.7));
    cord(m,heel,edge,j=>j<4?ft:[ft,sh,(j-3)*.18],6,1);
  }
  m.sub=sub;m.radialK=rad;
}
