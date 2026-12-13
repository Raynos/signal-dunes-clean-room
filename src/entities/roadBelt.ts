// A folded waist cloth, two straps and a well-used dispatch satchel.
// Coordinates in mm, in the same frame as the tunic and back cloth.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { bead, cord, ink, mix, panel, type Pin, type Sample, type V } from './tailor';
import { bodyPin } from './travellingCoat';

const {cos,sin,PI,abs,max}=Math;
const tau=2*PI;
type Knot=[number,number,number,number];

function belt(k:number,a:number,h:number,depth:number):V{
  const crease=1.4*sin(5*a+.025*h)+.78*cos(13*a-.08*h);
  const radius=(1032-h)*.066+depth+crease, y=h+6*sin(a-.47)+4*sin(2*a+.6);
  const shape=1+.046*sin(2*a)**2;
  return [k*(162+radius)*sin(a)*shape,y,5-k*(121+radius)*cos(a)*shape];
}

const tabAngle=.53, tabHem=987;
/** The key hangs on the last row of leather, which bends with the sash. */
export function keyRing(k:number){
  const pin=bodyPin(tabHem);
  return {at:belt(k,tabAngle,tabHem,26),spine:typeof pin==='number'?0:pin[2]};
}

export function roadBelt(m:MeshBuilder,o:Outfit,hero:boolean){
  const c=o.colors, k=o.build, leather=ink(c.leather,0x8f4925,.26);
  const grain=ink(c.leather,0xa06035,.43), deep=ink(c.leather,0x210e0b,.35);
  const piping=ink(grain,0xcf9560,.56), thread=ink(piping,0xffecb3,.29);
  const metal=c.metal;
  const n=hero?40:20;
  // The upper edge pinches the waist. The lower wrap disappears into
  // the pouch and returns in a slack diagonal under the opposite hip.
  const sample=(a:number,h:number,depth:number)=>belt(k,a,h,depth);
  const sash=hero?ink(c.cloak,c.scarf,.28):c.scarf;
  const weave=ink(sash,0xe7ba72,.26);
  const folds=[[919,-5,deep],[934,2,sash],[944,6,weave],[951,4,sash],[961,7,sash],
    [982,7,weave],[989,2,sash],[1001,6,sash],[1032,6,sash],[1057,5,weave],[1066,-4,deep]];
  panel(m,n,folds.length-1,(u,_,i,j)=>{
    const a=u*tau,[h,d,col]=folds[j], t=h+sin(2*a+j*.63)*7+7*cos(a-.23);
    return {p:sample(a,t,d),pin:bodyPin(t),col,finish:0,light:(.78+.20*sin(a*6+j))*(j===3?.74:1)};
  },true);
  function strap(v:number,back:boolean){
    const w=back?28:48,mid=back?959:1014;
    panel(m,n,7,(u,_,i,j)=>{
      const a=u*tau, f=cos(a),t=sin(a), tilt=back?(-33*t+34*f-.56*abs(f)*25):8*cos(a+.6);
      const h=mid+tilt+[-.5,-.49,-.42,-.35,.35,.42,.5,.51][j]*w;
      const lip=[-8,-2,.6,0,0,.9,-1,-7][j];
      return {p:sample(a,h,lip+v),pin:bodyPin(h),col:[deep,deep,piping,grain,leather,grain,deep,deep][j],
        light:(j===0||j===7?.61:1)*(.88+.11*sin(a*5+j)),finish:1};
    },true);
  }
  strap(12,false);
  if(hero)strap(19,true);

  if(o.captain) {
    const rows=[[tabHem,26],[992,29],[1001,22],[1026,20],[1044,18],[1052,3]];
    panel(m,8,rows.length-1,(u,_,i,j)=>{
      const [h,d]=rows[j];
      return {p:sample(tabAngle+(u-.5)*.135,h,d-.17*(i-4)**2),pin:bodyPin(h),
        col:i===1||i===7?piping:j===0?deep:grain,finish:1,light:j===1?1:.83};
    });
    for (const s of [-1,1]) {
      const a=tabAngle+.032*s;
      cord(m,[[...sample(a,1026,15),3.4],[...sample(a,1026,21),3.8],[...sample(a,1026,24),.3]],metal,bodyPin(1026),7,6);
    }
  }

  // Short retainers compressed over the main strap.
  for(const a of (hero?[-2.63,-2.24,-1.66,-1.01,-.65,.42,1.13,1.8,2.71]:[-1.22,.79,2.4])) {
    const centre=1014+8*cos(a+.6);
    panel(m,4,4,(u,_,i,j)=>{
      const h=centre+[-36,-26,0,26,36][j];
      const p=sample(a+(u-.5)*.13,h,17-(i===0||i===4?4:0)-(j===0||j===4?10:0));
      return {p,pin:bodyPin(h),col:i===1?piping:leather,finish:1,light:j===0?.43:.91};
    });
    if(hero)bead(m,sample(a,centre+13,18),[3.4,3.4,3.4],metal,B.hips,6,3);
  }
  // Rounded rectangular frame and a tongue. A hollow buckle reads
  // against the darker under-strap even from the ordinary camera.
  const corners=[[-32,-12],[-28,-20],[-19,-23],[22,-23],[30,-19],[33,-12],
    [33,12],[28,21],[21,23],[-24,23],[-31,18],[-33,12],[-32,-12]];
  const buckle:Knot[]=corners.map(([x,y])=>[x-18,1020+y,-143*k+x*.071,4]);
  cord(m,buckle,metal,j=>bodyPin(1020+corners[j][1]),hero?7:4,2);
  if(!hero)return;
  cord(m,[[-18,997,-144*k,3.5],[-18,1043,-144*k,3.5]],metal,[B.hips,B.spine,.5],6,2);
  cord(m,[[-22,1019,-145*k,3],[-7,1020,-149*k,3],[17,1021,-145*k,1]],metal,[B.hips,B.spine,.5],6,2);
  for(let i=0;i<4;i++)bead(m,sample(.18+.106*i,1020,13),[3,3.3,3.3],deep,B.hips,6,3);

  // A canted case and its folded side gussets. Set splayed about the
  // wearer's left hip, so the right hand is free while the owner runs.
  function satchel(cx:number,cy:number,cz:number,yaw:number,size:number,tilt:number,big:boolean) {
    const ca=cos(yaw),sa=sin(yaw),pin=B.hips,ct=cos(tilt),st=sin(tilt);
    const place=(x:number,y:number,z:number):V=>{
      const p=x*ct-y*st,q=x*st+y*ct;
      return [cx+size*(p*ca+z*sa),cy+size*q,cz+size*(z*ca-p*sa)];
    };
    const strip=(pts:number[][],r:number,col:number,f=1,sides=5)=>{
      cord(m,pts.map(([x,y,z])=>[...place(x,y,z),size*r] as Knot),col,pin,sides,f);
    };
    const body=[[-82,4,6],[-79,58,25],[-71,72,33],[-58,77,34],
      [7,78,36],[41,76,39],[54,71,35],[64,63,25],[59,0,0]];
    panel(m,big?20:14,body.length-1,(u,_,i,j)=>{
      const [y,w,l]=body[j],t=sin(u*tau),f=cos(u*tau);
      const b=(abs(t)**5+abs(f)**5)**(-1/5);
      const nick=abs(t)**6*5*sin(4*u*tau+.04*y);
      const col=j<2||j===7?deep:j===2?piping:grain;
      return {p:place(t*b*(w+nick),y+(1.4*cos(4*tau*u)),4-f*b*l),pin,col,
        light:(.91+.13*cos(u*tau*7+j))*(.97-.38*abs(t)**4),finish:1};
    },true);
    const flap=(u:number,v:number,h=0):V=>{
      const x=(u-.5)*148*(.92+.08*sin(PI*v));
      const y=mix(-19+22*(abs(x)/74)**3,59,v)-4*cos(u*tau);
      return place(x,y,48+4*cos(x*.027)+h-15*v**6);
    };
    panel(m,14,5,(u,v,i,j)=>({p:flap(u,v),pin,col:j===0?deep:j===5?grain:leather,finish:1,
      light:.85+.19*cos(15*u+v)}),false,true);
    for(const row of [0,.11]) {
      const welt:Array<Knot>=[];
      for(let i=0;i<=14;i++)welt.push([...flap(i/14,row,.5),size*(row?1:2.8)]);
      cord(m,welt,row?thread:piping,pin,4,1);
    }
    for(const side of [-1,1]){
      strip([[side*55,-69,30],[side*69,-58,33],[side*74,-6,35],[side*75,36,33],[side*64,56,31]],
        2.5,piping);
      if(big){
        strip([[side*46,43,18],[side*47,67,13],[side*48,86,1],[side*46,97,-14]],7,grain);
        strip([[side*32,74,6],[side*36,82,2],[side*60,82,1],[side*62,64,3],[side*39,63,8],[side*32,74,6]],2.4,metal,2);
        bead(m,place(side*62,17,47),[3.6,3.6,3.6],metal,pin,6,3);
      }
    }
    panel(m,4,5,(u,v,i,j)=>({p:place((u-.5)*26*(.72+.28*v),-58+v*63,
      [39,46,57,56,55,53][j]+(i===0||i===4?-1:1)),pin,col:i===1?piping:grain,finish:1}),false,true);
    bead(m,place(0,-5,57),[9*size,9*size,8*size],metal,pin,8,4);
    strip([[-11,-31,56],[-10,-21,56],[13,-21,56],[12,-31,56],[-11,-31,56]],2.3,metal,2);
  }
  satchel(-101,916,171,-.34,.89,-.16,true);
  satchel(127,933,-105,2.4,.56,.06,false);
}
