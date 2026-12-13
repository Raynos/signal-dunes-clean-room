// Cantor of the Undercroft. The garment hangs from a frame of four
// bell cranks. Each articulated part is modelled in its own bone axes.
// All the bind axes coincide, so the attack score can address them directly.
import { Float32BufferAttribute } from 'three';
import { Geo, R, RigDef, type BeastModel, type V3 } from './beastKit';

const BRASS=0xbe8043, LIP=0xf7ca7c, RUST=0x834938, PATINA=0x3d7874;
const JADE=0x18878a, LIGHT=0xadfff1, CLOTH=0x103445, HEM=0x2c6d73;
const SHADE=0x0f1926, IRON=0x2d2e35, BLACK=0x0a1218, BONE=0xe7cd99;
const PI=Math.PI, TAU=2*PI;

export interface VoiceArm {
  upper:number; fore:number; palm:number; digits:number; loop:number;
}

export class Carillon {
  readonly rig=new RigDef();
  readonly root=this.rig.bone('floor',-1,[0,0,0]);
  private part(label:string) { return this.rig.bone(label,this.root,[0,0,0]); }
  readonly skirt=this.part('brocade');
  readonly coat=this.part('mantle');
  readonly collar=this.part('pipes');
  readonly head=this.part('mask');
  readonly socket=this.part('fifth');
  readonly leaves=Array.from({length:4},(_,i)=>this.part('gate'+i));
  readonly tails=Array.from({length:6},(_,i)=>this.part('sash'+i));
  readonly arms:VoiceArm[]=Array.from({length:4},(_,i)=>({
    upper:this.part('arm'+i), fore:this.part('sleeve'+i), palm:this.part('hand'+i),
    digits:this.part('fingers'+i), loop:this.part('catch'+i),
  }));
  readonly baton=this.part('fork');
}
export const choirRig=new Carillon();

// Glow is an authored mask. A separate voice identifies the living
// surface. The teeth of the ring and the jointed catch switch in time
// with the interaction, without giving every surface an outline.
class Foundry extends Geo {
  readonly voice:number[]=[];
  readonly surface:number[]=[];
  stamp(start:number,finish:number,voice=0) {
    for(let i=start;i<this.glow.length;i++) {
      this.surface[i]=finish;
      this.voice[i]=voice;
    }
  }

  // A fluted casting turned around +Y.
  turn(b:number, rows: number[][], n=16, x=0,z=0, flute=0, glow=0) {
    const start=this.glow.length;
    this.tube(rows.map(([h,w,c,d,t])=>R([x,h,z],w,d??w,c,b,t??glow)),{
      side:[1,0,0],radial:n,cap0:0,cap1:0,
      scale:flute?(_j,a)=>1+flute*Math.cos(n*.5*a):undefined,
    });
    this.stamp(start,1);
  }

  // An open-work ring in the XY plane. The elliptical section has a
  // bright leading edge and a dark recess toward the back of the casting.
  hoop(b:number,x:number,y:number,z:number,rx:number,ry:number,r:number,c:number,n=28,glow=0,voice=0,a0=0,a1=TAU) {
    const start=this.glow.length;
    const closed=a0===0&&a1===TAU;
    const w=6;
    for(let i=0;i<(closed?n:n+1);i++){
      const a=a0+(a1-a0)*i/n, co=Math.cos(a),si=Math.sin(a);
      for(let k=0;k<w;k++) {
        const t=k*TAU/w,dr=r*Math.cos(t);
        this.vert(x+(rx+dr)*co,y+(ry+dr)*si,z+r*Math.sin(t),c,b,.87-.13*Math.sin(t),glow);
      }
    }
    for(let i=0;i<n;i++)for(let k=0;k<w;k++){
      const row=start+i*w, next=closed&&i===n-1?start:row+w;
      const a=row+k, u=row+(k+1)%w, v=next+k, d=next+(k+1)%w;
      this.idx.push(a,v,u,u,v,d);
    }
    this.stamp(start,1,voice);
  }

  link(b:number,line:V3[],w:number,end:number,c:number,n=6,glow=0,voice=0) {
    const start=this.glow.length;
    this.limb(line,w,end,c,b,{radial:n,glow:()=>glow});
    this.stamp(start,1,voice);
  }

  bead(b:number,p:V3,x:number,y:number,z:number,c:number,glow=0,voice=0,n=8) {
    const start=this.glow.length;
    this.blob(p,x,y,z,c,b,n,4,{glow:()=>glow});
    this.stamp(start,1,voice);
  }
}

// Closed inner skirt and four separate brocade panels. Follow the same
// pleat over the selvage and the facing. This keeps the gold line attached
// even along the billowing outer edge. Angle zero faces the camera on axis.
function skirt(g:Foundry,b:Carillon) {
  const fabric=(angle:number, h:number, layer:number):V3=>{
    const k=Math.max(0,1-h/2.1), turn=angle+.11*k*k, a=angle-.09;
    const wave=.049*Math.sin(14*a+.7*k)+.035*Math.sin(23*a-2.9*k)+.017*Math.sin(45*a-1.2*k);
    const r=.367+.565*Math.pow(k,1.13)+wave*(.48+.85*k)+layer*(.3+.93*k);
    return [Math.sin(turn)*r,h,-Math.cos(turn)*r*.81+.23*k*k];
  };
  const broad=(start:number,end:number,bottom:(angle:number,u:number)=>number,top:number,layer:number,tint:number,res:number)=>{
    const bands=[0,.01,.023,.029,.057,.069,.08,.19,.34,.52,.68,.79,.88,.96,1];
    const w=res+1, first=g.glow.length;
    for (let j=0;j<bands.length;j++) for (let i=0;i<=res;i++){
      const u=i/res,a=start+(end-start)*u;
      const low=bottom(a,u), h=low+bands[j]*(top-low);
      const p=fabric(a,h,layer);
      const under=i<1||i===res;
      const thread=j===1||j===2||j===5||under;
      const shade=(1-.15*Math.sin(a*23))*(.74+.14*Math.sin(a*14+.7)+.14*Math.sin(a*6+1.4));
      const c=thread?LIP:j===4||j===0?BRASS:j===3?RUST:tint;
      g.vert(...p,c,b.skirt,shade);
      if(i&&j) {
        const p=g.glow.length-1;
        g.idx.push(p-w-1,p-1,p-w,p-w,p-1,p);
      }
    }
    g.stamp(first,0);
  };
  broad(0,TAU,(a)=>.127+.030*Math.sin(a*6)+.025*Math.sin(a*4),2.12,.02,HEM,120);
  broad(.29,TAU-.29,(a,u)=>.154+.22*Math.exp(-Math.min(u,1-u)*18)+.064*Math.sin(3*a)+.019*Math.sin(9*a),2.08,.137,0x1d2642,124);
  for (const s of [-1,1]) {
    const lo=s<0?-2.64:.64, hi=s<0?-.41:2.59;
    broad(lo,hi,(a,u)=>.26+.95*Math.pow(1-Math.sin(u*PI),2)+.12*Math.sin(a*3.5),2.09,.208,CLOTH,40);
    // The two short front stoles move over the long skirt.
    broad(s<0?-.338:-.065,s<0?.038:.321,(_a,u)=>.63+.26*(s<0?u:1-u),2.03,s<0?.237:.277,s<0?0x377f81:0x285e68,13);
    // Braided cord from hip to front, carrying three independently sprung keys.
    const cord:V3[]=[];
    for(let i=0;i<=20;i++) {
      const a=.58+.057*i;
      cord.push(fabric(s*a,1.55-.31*Math.sin(i*PI/20),.252));
    }
    g.link(b.skirt,cord,.013,.013,LIP,5);
    for(let i=0;i<3;i++){
      const key=b.tails[(s<0?0:3)+i], j=1+6*i;
      const ring=.042+.008*(i%2);
      g.hoop(key,0,-ring,0,ring,ring,.012,LIP,12);
      const len=.27+.088*Number(i===0)+.026*Number(s<0);
      g.link(key,[[0,-ring*2,0],[0,-len,0]],.016,.014,BRASS);
      for(let k=0;k<2;k++)g.link(key,[[0,-len+.04*k,0],[s*(k===0?.06:.04),-len+.04*k,0]],.015,.013,LIP,5);
      keySeats.push(cord[j]);
    }
    // Recessed sabatons, toes protruding just beyond the inner hem.
    g.tube([R([s*.3,.18,-.08],.139,.17,IRON,b.root),R([s*.32,.115,-.31],.154,.108,PATINA,b.root),
      R([s*.35,.081,-.50],.118,.081,BRASS,b.root),R([s*.38,.055,-.61],.042,.04,LIP,b.root)],{radial:10,side:[1,0,0]});
    g.link(b.root,[[s*.33,.236,-.28],[s*.35,.168,-.5],[s*.38,.09,-.61]],.023,.012,LIP);
  }
}

export const keySeats:V3[]=[];

function cuirass(g:Foundry,b:Carillon){
  const ribs=b.coat;
  const silk=g.glow.length;
  g.tube([[-.84,.44,.33],[-.61,.42,.34],[-.38,.385,.33],[-.18,.451,.39],[.12,.58,.441],
    [.41,.613,.418],[.60,.566,.37],[.76,.33,.278],[.82,.239,.211]].map(([h,w,d])=>R([0,h,0],w,d,CLOTH,ribs)),
    {radial:44,scale:(i,a)=>1+.044*Math.sin(9*a+.27*i)+.014*Math.sin(21*a-i*.49),shade:(_i,a)=>.84+.16*Math.cos(a*9)});
  g.stamp(silk,0);
  g.turn(ribs,[[-.69,.46,RUST,.38],[-.65,.472,LIP,.399],[-.62,.44,BRASS,.382],[-.51,.422,IRON,.363],
    [-.476,.447,LIP,.38],[-.445,.42,BRASS,.35]],32,0,0,.024);
  for(const s of [-1,1]){
    for(let j=0;j<4;j++){
      const h=.51-.268*j;
      g.link(ribs,[[s*.08,h+.11,-.426],[s*.31,h,-.36],[s*.47,h+.08,-.24],[s*.52,h+.22,-.112]],.037,.055,j%2?BRASS:IRON,7);
      g.link(ribs,[[s*.06,h+.15,-.42],[s*.32,h+.045,-.364],[s*.48,h+.119,-.24]],.013,.011,LIP,5);
    }
    // Two long tapered folds frame the mask. Each corner is weighted.
    const first=g.glow.length;
    const fold=[[.09,.88,-.149,.132],[.21,.72,-.24,.163],[.342,.57,-.327,.16],
      [.45,.314,-.396,.092],[.49,.11,-.457,.094],[.44,-.11,-.525,.026]];
    g.tube(fold.map(([x,y,z,w])=>R([s*x,y,z],w,.073,SHADE,ribs)),{
      radial:18,side:[1,0,0],scale:(_i,a)=>1+.13*Math.sin(a*6), color:(_i,a,c)=>Math.cos(a)>.88?HEM:c});
    g.stamp(first,0);
    for(const side of [-1,1]){
      g.link(ribs,fold.map(([x,h,z,w])=>[s*(x+w*side*.82),h,z-.047]),.012,.008,LIP,5);
    }
    g.bead(ribs,[s*.44,-.12,-.526],.033,.066,.038,BRASS);
  }
  // Recessed black well. Four overlapping keys retract to expose the living
  // chime. The animated weak centre is local (0,0,0) in the black well.
  const o=b.socket;
  g.bead(o,[0,0,.028],.319,.319,.073,BLACK,0,0,32);
  for(const [r,w,c] of [[.342,.041,IRON],[.301,.034,BRASS],[.269,.022,PATINA],[.241,.014,LIP],[.212,.018,BLACK]]) {
    g.hoop(o,0,0,-.042,r,r,w,c,36);
  }
  g.bead(o,[0,0,-.027],.196,.196,.051,LIGHT,.88,5,24);
  g.hoop(o,0,0,-.063,.226,.226,.014,LIGHT,32,.78,5);
  for(let i=0;i<20;i++){
    const a=i*TAU/20, x=Math.sin(a),y=Math.cos(a);
    g.link(o,[[x*.28,y*.28,-.075],[x*(i%5===0?.406:.336),y*(i%5===0?.406:.336),-.069]],.012,.021,i%5===0?LIP:BRASS,5);
  }
  for(const k of b.leaves) {
    // Each leaf covers a quadrant at rest. The empty circle is black until
    // the four plates move outboard. Chamfer once at the lip.
    const start=g.glow.length;
    for(let i=0;i<=14;i++) {
      const a=-.018+i*(Math.PI/2+.036)/14;
      for(const [r,z,c] of [[.001,-.107,BLACK],[.147,-.094,BLACK],[.211,-.105,IRON],[.218,-.108,BRASS],[.225,-.093,RUST]]){
        g.vert(r*Math.cos(a),r*Math.sin(a),z,c,k);
      }
      if(i)for(let j=0;j<4;j++){
        const a=start+i*5+j;
        g.idx.push(a-5,a,a-4,a,a+1,a-4);
      }
    }
    g.stamp(start,1);
    g.link(k,[[.144,.14,-.111],[.219,.217,-.093]],.016,.024,LIP,6);
  }
}

function crown(g:Foundry,b:Carillon) {
  const o=b.collar;
  // Hollow mouths along a vaulted rack. The centre gap lets light pass
  // through the suspension eye, even in silhouette.
  for(const s of [-1,1]){
    const rail:V3[]=[];
    for(let i=0;i<11;i++) {
      const u=i/10,x=s*(.064+i*.068), h=.7-.51*u**1.66, y=-.034-.14*u*u;
      const z=.168+.18*(1-u*u);
      rail.push([x,y,z]);
      g.turn(o,[[y,.036,RUST],[y+.041,.037,LIP],[y+.056,.028,IRON],[h-.042,.028,BRASS],
        [h-.038,.035,LIP],[h,.035,BRASS],[h+.006,.026,BLACK]],9,x,z);
    }
    g.link(o,rail,.045,.026,LIP,8);
    g.link(o,rail.map(([x,y,z])=>[x,y+.071,z]),.022,.021,BRASS,7);
    for(let i=4;i<=10;i+=2) {
      const [x,y,z]=rail[i];
      g.link(o,[[x,y,z],[x,y-.178,z]],.008,.009,LIP);
      g.hoop(o,x,y-.215,z,.027,.046,.009,LIP,10);
    }
  }
  g.hoop(o,0,.205,.099,.425,.325,.045,IRON,26,0,0,0,PI);
  g.hoop(o,0,.21,.051,.392,.31,.017,LIP,26,0,0,0,PI);
  g.hoop(o,0,.655,.056,.059,.059,.017,BRASS,20);
  g.turn(o,[[.487,.031,BRASS],[.588,.021,LIP],[.65,.018,BLACK],[.86,.014,LIP],[.894,.032,BRASS]],9,0,.14);
}

function mask(g:Foundry,b:Carillon) {
  const o=b.head;
  g.tube([[-.44,.17,.14],[-.26,.242,.20],[.04,.256,.262],[.225,.227,.19],[.298,.131,.128],
    [.336,.038,.061]].map(([y,w,d])=>R([0,y,.027],w,d,SHADE,o)),{radial:22,shade:(_i,a)=>.75+.22*Math.sin(8*a)});
  // The two halves of the mask meet at a knife edge. Carve the hollow
  // sockets into the cheek, thin around the temples, longer at the jaw.
  const ivory=g.glow.length;
  const rows=[[.29,.03,-.15],[.217,.154,-.203],[.153,.186,-.224],[.064,.203,-.243],[.018,.186,-.242],
    [-.057,.146,-.242],[-.129,.112,-.23],[-.209,.069,-.241],[-.329,.036,-.278],[-.365,.008,-.285]];
  for(const s of [-1,1]){
    for(let j=0;j<rows.length;j++) for(let i=0;i<=12;i++){
      const [h,w,z]=rows[j],u=i/12;
      const cheek=Math.sin(PI*u)*Math.exp(-(((h+.018)/.073)**2));
      const edge=Math.abs(u-.5);
      const dark=cheek>.33;
      const p=g.vert(s*w*u,h+.052*u,z+.119*u*u+.048*cheek-(1-u)**5*.071,
        dark?BLACK:edge>.479?LIP:BONE,o,dark?.49:1-.49*u*u);
      if(i&&j)g.idx.push(p-14,p-1,p,p,p-13,p-14);
    }
  }
  g.stamp(ivory,2);
  for(const s of [-1,1]){
    // Eye like a thin cut in a shell, with the lid worn brighter
    // where it would move against the enamel.
    const eye:V3[]=[[s*.038,.009,-.243],[s*.077,.039,-.229],[s*.119,.056,-.204],[s*.151,.063,-.177]];
    g.tube(eye.map((p,i)=>R(p,[.003,.021,.017,.002][i],.016,LIGHT,o,1.44)),{side:[0,1,0],radial:7});
    g.link(o,eye.map(([x,h,z])=>[x,h+.027,z+.002]),.012,.007,BRASS,5);
    g.link(o,[[0,.222,-.235],[s*.182,.221,-.135],[s*.241,.104,.023],[s*.29,-.071,.055]],.041,.018,BRASS);
    g.link(o,[[s*.205,.16,-.11],[s*.224,-.048,-.059],[s*.257,-.34,-.11]],.009,.013,LIP);
    for(let i=0;i<3;i++)g.hoop(o,s*(.224+i*.011),-.071-i*.12,-.089,.019,.03,.008,LIP,9);
    g.bead(o,[s*.259,-.392,-.12],.019,.085,.019,BRASS);
    g.link(o,[[s*.165,.127,-.149],[s*.067,.122,-.239],[0,.055,-.303]],.009,.006,LIP,5);
    g.link(o,[[s*.14,.011,-.157],[s*.078,-.071,-.211],[s*.041,-.185,-.241],[0,-.349,-.342]],.009,.004,RUST,5);
  }
  g.link(o,[[0,.328,-.18],[0,.209,-.255],[0,.048,-.316],[0,-.119,-.309],[0,-.35,-.347]],.012,.005,BRASS,6);
  g.hoop(o,0,.259,-.236,.051,.066,.017,LIP,18);
  g.bead(o,[0,.259,-.239],.042,.057,.03,JADE,.15);
}

function arms(g:Foundry,b:Carillon) {
  for (let i=0;i<4;i++){
    const {upper,fore,palm,digits,loop}=b.arms[i];
    const high=i<2, s=i%2?1:-1;
    const u=high?1:.866;
    // Lengths expressed in fractions along +Y. The elbow and hand are
    // spherical bearings, so an off-axis sweep never opens a hollow sleeve.
    g.bead(upper,[0,0,0],.241*u,.22*u,.231*u,BRASS,0,0,12);
    g.turn(upper,[[0,.183,RUST],[.06,.247,IRON],[.13,.239,LIP],[.15,.244,BRASS],[.234,.276,SHADE],
      [.339,.295,CLOTH],[.357,.305,BRASS],[.383,.286,LIP],[.40,.22,IRON],[.472,.191,CLOTH],
      [.642,.15,SHADE],[.727,.147,BRASS],[.76,.157,LIP],[.84,.124,PATINA],[.995,.12,IRON]],16,0,0,.056);
    // A pointed tip of the outer mantle over the elbow.
    g.tube([R([0,.12,-.086],.199,.135,IRON,upper),R([0,.34,-.173],.241,.099,BRASS,upper),
      R([0,.38,-.172],.21,.108,LIP,upper),R([0,.425,-.193],.176,.094,CLOTH,upper),
      R([0,.68,-.211],.022,.039,BRASS,upper)],{radial:12,side:[1,0,0]});
    for(const x of [-1,1]) {
      g.link(upper,[[.2*x,.34,-.247],[.163*x,.456,-.251],[0,.68,-.237]],.018,.011,LIP,5);
    }
    g.bead(fore,[0,0,0],.155,.148,.157,BRASS);
    g.turn(fore,[[.046,.107,RUST],[.13,.122,IRON],[.18,.16,BRASS],[.21,.16,LIP],[.25,.153,RUST],
      [.31,.148,IRON],[.37,.199,SHADE],[.4,.209,BRASS],[.415,.214,LIP],[.439,.203,PATINA],[.467,.19,CLOTH],
      [.768,.108,SHADE],[.798,.113,BRASS],[.828,.126,LIP],[.858,.116,BRASS],[.872,.109,RUST],
      [.893,.116,LIP],[.915,.116,IRON],[.943,.104,BRASS],[1,.083,RUST]],14,0,0,.044);
    for(let j=0;j<6;j++){
      const a=j*TAU/6,x=Math.cos(a),z=Math.sin(a);
      g.link(fore,[[.2*x,.425,.2*z],[.147*x,.633,.147*z],[.109*x,.788,.109*z]],.017,.007,LIP,5);
    }
    // A filigree chevron on the forward face of the bracer.
    for (const sign of [-1,1]) {
      g.link(fore,[[sign*.18,.418,-.123],[sign*.11,.51,-.145],[0,.645,-.149]],.012,.013,BRASS,5);
    }

    // A catch big enough for a moving rope, suspended from the bearing.
    g.hoop(loop,0,0,0,.138,.166,.036,BRASS,18,0,i+1);
    g.hoop(loop,0,0,-.026,.136,.163,.016,LIGHT,18,.34,i+1);
    for(const q of [-1,1])g.link(loop,[[.083*q,-.2,.076],[.088*q,-.12,0]],.031,.024,BRASS);

    const hold=i===3;
    g.bead(palm,[0,0,0],.108,.105,.116,IRON);
    g.turn(palm,[[0,.094,BRASS,.091],[.06,.124,LIP,.086],[.104,.128,BRASS,.079],[.171,.133,IRON,.062]],12);
    g.bead(palm,[0,.095,-.078],.055,.071,.033,PATINA,.14,i+1);
    for(let j=0;j<4;j++){
      const start=.058*(j-1.5);
      const d=[.148,.172,.146,.121][j], spread=hold?0:start*.57;
      const tip:V3=[start+spread,d*.53,hold?-.079:-.03];
      g.bead(digits,[start,0,0],.035,.041,.038,BRASS,.011,i+1,6);
      g.link(digits,[[start,0,0],tip],.033,.024,LIP);
      g.bead(digits,tip,.028,.029,.031,RUST);
      g.link(digits,[tip,[start+spread*1.52,hold?d*.14:d*.94,hold?-.14:-.065],
        [start+spread*1.79,hold?-d*.25:d*1.24,hold?-.16:-.121]],.027,.012,LIP);
    }
    g.link(palm,[[s*.088,.056,0],[s*.156,.1,-.048],[s*(hold?.115:.197),.17,-.104],
      [s*(hold?.053:.224),.191,-.124]],.049,.021,LIP);
  }
}

export function buildChoir():BeastModel {
  const g=new Foundry(), b=choirRig;
  keySeats.length=0;
  skirt(g,b);
  cuirass(g,b);
  crown(g,b);
  mask(g,b);
  arms(g,b);
  const t=b.baton;
  g.turn(t,[[-.74,.051,LIP],[-.71,.055,BRASS],[-.644,.036,RUST],[-.52,.023,IRON],[-.21,.023,IRON],
    [-.187,.037,LIP],[.18,.034,RUST],[.20,.042,LIP],[.232,.033,BRASS],[.245,.027,IRON],[1.48,.022,IRON],
    [1.50,.031,BRASS],[1.596,.042,LIP],[1.63,.024,RUST],[1.71,.022,LIP]],12);
  for(let i=0;i<3;i++){
    const r=.232-.061*i;
    g.hoop(t,0,2.1-r-i*.068,0,r,r,.013,LIP,24);
  }
  g.link(t,[[0,1.62,0],[0,1.856,0]],.044,.018,BRASS);
  g.bead(t,[0,1.865,0],.052,.061,.052,LIGHT,.69);
  const geometry=g.build();
  const count=geometry.getAttribute('position').count;
  const finish=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    finish[i*2]=g.surface[i]??0;
    finish[i*2+1]=g.voice[i]??0;
  }
  geometry.setAttribute('aBell',new Float32BufferAttribute(finish,2));
  geometry.name='Cantor • four voices';
  return {geometry,rig:b.rig,mat:{kind:'metal',dustY:0,glow:[.38,2.29,2.25],glowBase:.3,
    glowPower:.77,detail:1.1,detailAmt:.39,doubleSide:true},
    radius:1.25,height:4.3,points:{
      weak:[b.socket,[0,0,0]],chest:[b.socket,[0,0,0]],center:[b.coat,[0,0,0]],head:[b.head,[0,0,-.117]],
      baton:[b.baton,[0,2.1,0]],
      ...Object.fromEntries(b.arms.map((a,i)=>['wrist'+i,[a.palm,[0,0,0]]])),
    }};
}
