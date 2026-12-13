// Heavy wool hangs over the shoulder, stitched to a narrow leather facing.
// The rider, stirrups and lashings all share the body's moving saddle frame.
import { R, hash, lerp, mixc, shadec, type Skin, type V3 } from './beastKit';
import type { MountSkin, TackPalette } from './bridle';
import { QB, spineSkin, type QuadSpec } from './quad';

const TWINE=0xb98b51, FLAX=0xe3c797, THREAD=0xe5ba65;
const COPPER=0xbd7b36, GOLD=0xe5ae50, NAVY=0x192f46;
const TAU=Math.PI*2;
type Profile=(z:number)=>[number,number,number];

export function travellingRug(g:MountSkin, body:QuadSpec, prof:Profile, T:TackPalette, war:boolean, packs:boolean) {
  const field=war?0x762121:mixc(T.field,0xab4320,.32);
  const selvedge=war?0x362126:NAVY;
  const dye=war?[0xab2721,0x862021,0xc28136]:[T.cushion,0xb34121,THREAD,NAVY];
  const cols=17, rows=29;
  for(const side of [-1,1]) {
    const anchor=(u:number,v:number)=>{
      const z=lerp(-.607,.689,u);
      const weights=spineSkin(body,z);
      const [y,w,h]=prof(z);
      const edge=Math.abs(2*u-1)**3;
      const hem=1.056+(war?-.068:packs?.09:0)+edge*.072+.015*Math.sin(23*u+side)+.008*Math.sin(39*u);
      const crest=y+h+.098+.092*Math.sin(Math.PI*u);
      const arc=Math.min(1,(1-v)*1.84)*Math.PI*.5;
      const roll=Math.cos(arc);
      const fall=Math.min(1,v/.457);
      const ribs=.013*Math.sin(u*46+v*4+side)+.006*Math.cos(u*71+v*2);
      const width=w+.027+.012*edge+(.063+.024*edge)*(1-fall)+ribs*(1-v);
      const x=side*Math.sin(arc)*width;
      const yy=lerp(hem,y+.137,fall)+roll*(crest-y-.137);
      const p:V3=[x,yy,z+.013*Math.sin(v*11+u*4)*(1-v)];
      return {p,skin:weights};
    };
    g.use('rug').textile(rows,cols,(i,j)=>{
      const u=i/(rows-1),v=j/(cols-1);
      const q=anchor(u,v);
      return {...q,col:field,shade:.81+.19*hash(i*3.712+j*.717)+.09*Math.sin(46*u+v*4+side)};
    });
    // Both faces of the turned hem share the edge. The knots come through
    // the facing rather than starting below the cloth.
    g.fine(()=>{
      g.use('weave').sheet(rows,4,(i,j)=>{
        const u=i/(rows-1),{p,skin}=anchor(u,0);
        p[0]+=side*[.011,.008,-.011,-.015][j];
        p[1]+=[.024,-.003,-.007,.026][j];
        return {p,col:j===1?THREAD:selvedge,skin};
      });
      for(const edge of [0,1]){
        const list=Array.from({length:cols},(_,i)=>anchor(edge,i/(cols-1)));
        g.use('weave').limb(list.map(t=>t.p),.009,.005,FLAX,i=>list[i].skin,{radial:5});
      }
      for(let i=0;i<14;i++){
        const u=(i+.5)/14;
        const {p:[x,y,z],skin}=anchor(u,0);
        const h=.082+.019*hash(i*3.52)+.019*(i%3===0?1:0);
        const x1=x+side*(.012+.015*hash(i*17.7)),z1=z+.021*hash(i+2);
        const col=dye[(i+(side>0?1:0))%dye.length];
        g.use('weave').limb([[x,y+.019,z],[x1,y-.021,z1]],.006,.009,TWINE,skin,{radial:5});
        g.tube([
          R([x1,y-.017,z1],.012,.012,selvedge,skin),
          R([x1,y-.038,z1],.018,.019,THREAD,skin),
          R([x1+side*.006,y-h+.024,z1+.01],.027,.028,col,skin),
          R([x1+side*.011,y-h,z1+.012],.021,.022,col,skin),
        ],{radial:7,cap1:.23,disp:(r,a)=>[0,r===3?.018*(hash(a+i)-.5):0,0]});
      }
    });
  }
}

function stirrup(g:MountSkin,s:number,leather:number){
  const skin=QB.body;
  // Sole of the travelling boot sits 70 mm below the ankle target.
  const z=-.19;
  const path:V3[]=[
    [s*.183,1.93,-.217],[s*.283,1.824,-.251],
    [s*.345,1.693,-.217],[s*.366,1.567,z],[s*.377,1.536,z],
  ];
  g.use('leather').limb(path,.029,.019,leather,skin,{radial:7,side:[0,0,1],squash:.38});
  const iron:V3[]=[[s*.377,1.556,z],[s*.337,1.508,z],[s*.332,1.414,z],
    [s*.352,1.381,z],[s*.46,1.381,z],[s*.48,1.393,z],[s*.484,1.442,z],
    [s*.472,1.496,z],[s*.425,1.545,z],[s*.377,1.556,z]];
  g.use('brass').limb(iron,.012,.012,COPPER,skin,{radial:6,side:[0,0,1],squash:.75});
  g.fine(()=>{
    g.limb([[s*.331,1.381,z],[s*.405,1.379,z],[s*.48,1.381,z]],.04,.04,GOLD,skin,
      {radial:8,squash:.31,side:[0,0,1]});
  });
}

function pannier(g:MountSkin,s:number,leather:number,war:boolean) {
  const bone=s<0?QB.bagL:QB.bagR;
  const umber=war?0x44231f:0x6b3823, edge=war?0x742622:0x9d592b;
  const z=.335;
  // A separate folded lid rolls over the mouth. Ends of both straps
  // return to the rail above the swinging bag.
  g.use('leather').tube([
    R([s*.402,1.659,z],.071,.184,leather,bone,0,4),
    R([s*.431,1.612,z],.105,.212,umber,bone,0,5),
    R([s*.453,1.471,z+.012],.117,.221,umber,bone,0,5),
    R([s*.447,1.287,z+.02],.119,.217,umber,bone,0,5),
    R([s*.435,1.217,z+.014],.108,.21,edge,bone,0,5),
    R([s*.413,1.18,z+.016],.083,.173,leather,bone,0,4),
  ],{radial:16,side:[1,0,0],cap0:.14,cap1:.19,
    disp:(i,a)=>[s*.004*Math.sin(7*a+i),.009*Math.cos(3*a+i),.003*Math.cos(i*2+a)]});
  const path=[[.348,1.64],[.393,1.684],[.473,1.691],[.532,1.649],
    [.568,1.581],[.584,1.482],[.59,1.414]];
  const flap=(r:number,u:number):V3=>{
    const [x,y]=path[r];
    const end=u**6;
    return [s*(x-.042*end+.005*Math.cos(9*u+r)), y+.019*u*u-.038*(1-end)*((r/6)**4)-.022*end,
      z+.217*u+.009*r/6];
  };
  g.use('leather').sheet(7,15,(i,j)=>({
    p:flap(i,j/7-1),col:i===6?leather:edge,skin:bone,shade:.83+.15*hash(i*31.3+j*7.3),
  }));
  for(const t of [-1,1]){
    const at=z+.13*t;
    const toss:Skin=[QB.body,bone,.46];
    g.use('leather').limb([[s*.184,1.984,at-.04],[s*.254,1.926,at],
      [s*.329,1.786,at],[s*.367,1.65,at]],.024,.023,leather,
      j=>j===0?QB.body:j===3?bone:toss,{radial:6,side:[0,0,1],squash:.3});
    g.fine(()=>{
      const lane=path.map((_,i)=>{
        const p=flap(i,.61*t);
        p[0]+=s*.011;
        p[1]+=.009;
        return p;
      });
      lane.push([s*.595,1.355,at+.012],[s*.579,1.307,at+.016]);
      g.use('leather').limb(lane,.023,.016,leather,bone,{radial:7,side:[0,0,1],squash:.34});
      const band:V3[]=[];
      for(let i=0;i<=12;i++)band.push([s*.607,1.388+.029*Math.cos(i*TAU/12),at+.011+.031*Math.sin(i*TAU/12)]);
      g.use('brass').limb(band,.005,.005,GOLD,bone,{radial:5,side:[1,0,0]});
      g.blob([s*.603,1.47,at+.009],.009,.012,.012,COPPER,bone,7,4);
      // Return piping goes across the bag under the turned hem.
      const seam:V3[]=[];
      for(let i=0;i<11;i++){
        const angle=i*Math.PI/10;
        seam.push([s*(.45+.116*Math.cos(angle)),1.427+.217*Math.sin(angle),
          z+t*(.197+.02*Math.cos(angle*2))]);
      }
      g.use('leather').limb(seam,.008,.007,leather,bone,{radial:5});
    });
  }
  g.fine(()=>{
    const welt=Array.from({length:21},(_,i)=>flap(6,i/10-1));
    g.use('weave').limb(welt,.005,.005,TWINE,bone,{radial:5});
    for(let i=0;i<21;i++){
      const k=i/10-1;
      const [x,y,w]=flap(6,k);
      g.use('weave').limb([[x+s*.004,y+.017,w-.005],[x+s*.005,y+.017,w+.005]],.0025,.0025,
        FLAX,bone,{radial:4});
    }
    g.use('brass').blob([s*.6,1.504,z+.013],.011,.045,.046,COPPER,bone,12,6);
    g.use('leather').blob([s*.611,1.504,z+.013],.005,.034,.035,leather,bone,10,4);
    g.use('brass').blob([s*.617,1.504,z+.013],.004,.017,.016,GOLD,bone,8,5);
  });
}

function bedroll(g:MountSkin, T:TackPalette, leather:number, war:boolean) {
  const core=QB.body, z=.618;
  const yarn=war?0x4d2824:mixc(T.field,0x973623,.47);
  const center=(x:number)=>1.997-.026*(x/.362)**2;
  const radius=(x:number)=>.113-.016*Math.exp(-((Math.abs(x)-.231)**2)/.00059);
  const rings=Array.from({length:27},(_,i)=>{
    const x=(i/26-.5)*.704,r=radius(x);
    return R([x,center(x),z],r,r*.952,i===0||i===26?shadec(yarn,.38):yarn,core);
  });
  g.use('carpet').tube(rings,{radial:18,side:[0,0,1],cap0:.018,cap1:.018});
  for(const s of [-1,1]){
    // The spiral end is recessed under an uneven rolled lip.
    g.fine(()=>{
      const turns:V3[]=[];
      for(let i=0;i<=48;i++){
        const t=i/48, a=TAU*t*3.5;
        const r=.011+.09*t;
        turns.push([s*(.354+.003*Math.sin(a*.63)),center(.35)+.93*r*Math.sin(a),z+r*Math.cos(a)]);
      }
      g.use('weave').limb(turns,.008,.013,T.tassel,core,{radial:5,side:[1,0,0],col1:yarn});
    });
    {
      const x=.229;
      const cord:V3[]=[];
      const anchorY=center(x);
      for(let i=0;i<=19;i++){
        const a=i*TAU/19;
        cord.push([s*x,anchorY+.101*Math.sin(a),z+.106*Math.cos(a)]);
      }
      g.use('leather').limb(cord,.022,.022,leather,core,{radial:6,squash:.39,side:[1,0,0]});
      g.fine(()=>{
        g.use('brass').limb([[s*(x-.024),anchorY,z+.112],[s*(x+.024),anchorY,z+.112]],.01,.01,COPPER,core,{radial:6});
        g.use('leather').limb([[s*x,anchorY-.011,z+.112],[s*x,anchorY-.072,z+.102],[s*x,anchorY-.143,z+.116]],
          .018,.014,leather,core,{radial:6,squash:.31,side:[1,0,0]});
      });
      g.use('leather').limb([[s*x,anchorY-.09,z+.045],[s*.203,1.85,.55],[s*.163,1.867,.406],[s*.116,2.132,.47]],
        .029,.024,leather,core,{radial:6,squash:.43,side:[1,0,0]});
    }
  }
}

export function travelKit(g:MountSkin,T:TackPalette,leather:number,war:boolean) {
  for(const side of [-1,1]) {
    stirrup(g,side,leather);
    pannier(g,side,leather,war);
  }
  bedroll(g,T,leather,war);
}
