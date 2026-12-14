// The Hall sentries are the portable version of a keeper's bell tower.
// One skin. The raised copper work is part of the silhouette. The fan of
// overlapping leaves turns about the same vertical axis as the block test.
import { Matrix4, Vector3, type Bone } from 'three';
import { VOICE_GLYPH } from '../voiceGlyph';
import type { CreaturePose } from '../../core/contracts';
import { Geo, Limb, R, damp, hash, lerp, mixc, ramp, type BeastModel, type RigDef, type V3 } from './beastKit';

type Body=Record<'root'|'hips'|'chest'|'head'|'alU'|'arU'|'alL'|'arL'|'llU'|'lrU'|'llL'|'lrL',number>;
const TAU=2*Math.PI;
const IRON=0x21303b, BLACK=0x0e1625, OAK=0x55302a, COPPER=0xa25531;
const SLATE=0x245466, GREEN=0x368884, SILT=0x976f54, GLASS=0xaeebe4;
const Y=1.65;
const HAND:V3=[-1.02,.73,-.055], GRIP:V3=[-.381,Y+.036,-.732];
const L=[-1,1] as const;
const POLE=new Vector3(-.82,-.62,.75);
const PIVOT:V3=[0,Y,0];

export function vaultWarden(g:Geo,rig:RigDef,b:Body,gold:boolean){
  const brass=gold?0xf8b93e:0xd48b48, light=gold?0xffe3a1:0xffcf77;
  const ink=gold?0x1c2849:0x13404c, sea=gold?0x496793:GREEN;
  const hot=gold?0xffe09e:GLASS;
  const hub=rig.bone('ward',b.root,PIVOT);
  const heart=rig.bone('glassHeart',b.chest,[0,2.15,-.51]);
  const points:BeastModel['points']={
    weak:[heart,[0,0,-.046]], guard:[hub,[0,0,-1.183]], grip:[hub,[GRIP[0],GRIP[1]-Y,GRIP[2]]],
    handL:[b.alL,[0,HAND[1]-1.6,HAND[2]]],
  };
  // Profile in one piece, then mark the ridges with a brighter alloy.
  // Rows are height, width, depth, metal, then optional offset and heat.
  type Cut=[number,number,number,number,number?,number?];
  const turn=(joint:number,x:number,z:number,rows:Cut[],edges=12,box=2.94)=>{
    const base=g.glow.length;
    g.tube(rows.map(([y,w,d,c,dz=0,k=0])=>R([x,y,z+dz],w,d,c,joint,k,box)),
      {radial:edges,side:[1,0,0],cap0:.06,cap1:.045,
        shade:(i,a)=>.888+.11*Math.sin(a*3)+.145*hash(base+i*6+a),
        color:(i,a,c)=>c===brass&&Math.cos(5*a+i)>.92?mixc(c,sea,.28):null});
  };
  const thread=(j:number,c:number,w:number,points:V3[],k=0)=>{
    g.tube(points.map(p=>R(p,w,w,c,j,k)),{radial:5,cap0:.22,cap1:.22});
  };
  const nail=(j:number,p:V3,r:number,c=light,k=0)=>{
    g.shard([p[0],p[1],p[2]+r*.37],[p[0],p[1],p[2]-r*.78],r,c,j,
      {sides:6,belly:.42,col1:c,glowTip:k});
  };
  // Annular escutcheon. The inner lip is raised so it catches grazing light.
  const coin=(j:number,x:number,y:number,z:number,r:number)=>{
    g.tube([[.041,.89,COPPER],[0,1,light],[-.033,.96,brass],[-.049,.81,ink],
      [-.063,.67,sea],[-.078,.61,light],[-.081,.51,BLACK]].map(([off,k,c])=>
      R([x,y,z+off*r*3],k*r,k*r,c,j)),{radial:16,side:[1,0,0],cap0:0,cap1:.02});
    for(let i=0;i<8;i++){
      const a=i*TAU/8,d=r*.78;
      nail(j,[x+Math.cos(a)*d,y+Math.sin(a)*d,z-.185*r],r*.062,brass,i%2?.11:.015);
    }
  };

  turn(b.hips,0,0,[[1.02,.395,.241,IRON],[1.19,.511,.341,ink],[1.23,.533,.351,brass],
    [1.28,.54,.354,light],[1.4,.475,.322,OAK],[1.44,.471,.305,brass],
    [1.5,.39,.292,IRON],[1.84,.34,.264,BLACK]],14);
  for(let i=0;i<3;i++){
    const y=1.46+i*.112,w=.405+i*.028;
    turn(b.hips,0,0,[[y,w,.302,IRON],[y+.066,w+.015,.325,SLATE],[y+.09,w,.313,brass]],10);
  }
  // Pleated lames have a high waist and a deep point between the knees.
  for(let j=0;j<11;j++){
    const a=j*TAU/11, s=Math.sin(a),c=-Math.cos(a);
    const p=(r:number,y:number,u=0):V3=>[r*s+u*c,y,c*r*.81-u*s];
    const end=.716+Math.abs(s)*.252+(j%2)*.068;
    g.tube([R(p(.64,end),.041,.025,brass,b.hips),R(p(.65,end+.092),.162,.034,light,b.hips),
      R(p(.64,end+.127),.168,.037,ink,b.hips),R(p(.508,1.203),.176,.043,SLATE,b.hips),
      R(p(.484,1.267),.152,.041,IRON,b.hips)],{side:[c,0,-s],radial:6});
    thread(b.hips,brass,.014,[p(.572,1.197,-.066),p(.678,end+.16),p(.572,1.197,.066)]);
  }
  turn(b.chest,0,0,[[1.672,.408,.285,IRON],[1.762,.502,.312,brass],[1.811,.531,.357,light],
    [1.852,.55,.371,ink],[2.138,.749,.409,sea],[2.371,.769,.451,ink],
    [2.459,.761,.436,brass],[2.492,.687,.42,light],[2.589,.538,.37,IRON],
    [2.636,.42,.317,brass],[2.704,.329,.273,BLACK]],16);
  coin(b.chest,0,2.15,-.46,.31);
  turn(heart,0,-.549,[[1.977,.018,.014,light,0,.26],[2.113,.119,.06,sea,0,.069],
    [2.169,.135,.075,hot,0,.76],[2.269,.063,.042,ink,0,.143],[2.315,.013,.01,light,0,.43]],8,2.07);
  // Mantle of small pipes continues over the shoulders to the back.
  for(const s of L){
    const p=(x:number,y:number,z:number):V3=>[s*x,y,z];
    for(let i=0;i<3;i++){
      const t=i*.095;
      thread(b.chest,i===1?sea:brass,.035,[p(.16,1.863+t*.32,-.379),p(.397,1.97+t*.57,-.415),
        p(.642,2.18+t,-.36),p(.682,2.299+t,-.314)],i===1?.06:0);
      const x=.214+i*.133, h=2.83-i*.104,z=.381-i*.046;
      turn(b.chest,x*s,z,[[1.878+i*.06,.057,.051,IRON],[2.38,.071,.067,COPPER],
        [h-.12,.069,.067,brass],[h-.061,.087,.079,light],[h,.076,.072,ink]],7,2);
    }
    g.shard(p(.695,2.454,-.29),p(.18,2.315,-.451),.143,ink,b.chest,
      {sides:5,belly:.25,col1:brass,flatX:.75});
    thread(b.chest,light,.029,[p(.67,2.49,-.302),p(.44,2.455,-.432),p(.185,2.357,-.486)]);
    nail(b.chest,p(.546,2.392,-.443),.038);
  }
  // Helmet of narrow lengths of hammered copper. A split visor sits
  // back from the overhanging arch and the point of the mask.
  turn(b.head,0,-.109,[[2.59,.142,.142,IRON],[2.73,.293,.241,ink],[2.86,.326,.31,BLACK],
    [2.986,.332,.326,IRON],[3.023,.373,.331,light],[3.094,.32,.294,brass],
    [3.216,.24,.222,sea],[3.267,.192,.183,brass],[3.31,.117,.13,light],[3.406,.042,.095,ink]],14,2.45);
  for(const s of L){
    const p=(x:number,y:number,z:number):V3=>[s*x,y,z];
    g.shard(p(.264,2.951,-.364),p(.025,2.879,-.458),.05,hot,b.head,{sides:4,belly:.57,glow:.41,glowTip:.94});
    thread(b.head,light,.027,[p(.013,2.968,-.492),p(.212,3.027,-.429),p(.354,3.016,-.261)]);
    g.shard(p(.253,2.888,-.334),p(.103,2.564,-.451),.092,brass,b.head,
      {sides:5,belly:.24,col1:light,flatX:.81});
    thread(b.head,sea,.037,[p(.297,2.983,-.216),p(.313,2.78,-.255),p(.181,2.585,-.28)]);
    nail(b.head,p(.263,3.067,-.345),.036,light,.09);
    for(let i=0;i<(gold?4:2);i++){
      const x=.23+.103*i,y=3.44-.071*i+(gold?.094:0);
      const a=p(.225,2.817+i*.026,.067),e=p(x+.125,y,.187);
      g.shard(a,e,.104,i%2?ink:brass,b.head,{sides:5,belly:.58,col1:light,glowTip:.036});
      thread(b.head,light,.015,[p(.26,3.119,.016),p(x+.104,y-.056,.117)]);
    }
  }
  turn(b.head,0,-.465,[[2.563,.018,.014,light,-.078],[2.874,.071,.052,COPPER,-.035],
    [3.049,.107,.055,brass],[3.12,.046,.044,light,.019],[3.353,.017,.022,brass,.227]],7);
  nail(b.head,[0,3.051,-.525],.052,sea,.39);

  for(const s of L){
    const upper=s<0?b.alU:b.arU,lower=s<0?b.alL:b.arL;
    const thigh=s<0?b.llU:b.lrU,shin=s<0?b.llL:b.lrL;
    const p=(x:number,y:number,z:number):V3=>[s*x,y,z];
    turn(thigh,.4*s,0,[[.62,.194,.186,COPPER],[.732,.217,.207,IRON],
      [.797,.239,.215,brass],[1.079,.261,.24,ink],[1.25,.236,.221,BLACK]],9);
    turn(shin,.427*s,0,[[.14,.17,.172,BLACK],[.22,.193,.182,brass],
      [.25,.199,.205,light],[.327,.208,.198,ink],[.59,.244,.251,sea,-.035],
      [.637,.233,.227,brass,-.035],[.715,.18,.187,IRON,-.03]],10);
    coin(shin,s*.433,.678,-.254,.156);
    g.shard(p(.427,.573,-.239),p(.423,.254,-.212),.091,brass,shin,
      {sides:5,belly:.32,col1:light});
    turn(shin,s*.434,-.116,[[.005,.237,.35,BLACK],[.039,.254,.366,SILT],[.083,.255,.367,brass],
      [.124,.24,.349,IRON],[.201,.201,.291,SLATE,.063],[.244,.175,.186,ink,.112]],10,4);
    for(let i=0;i<3;i++){
      const x=.434+.123*(i-1);
      g.shard(p(x,.136,-.301),p(x,.046,-.535),.083,ink,shin,{sides:4,belly:.48,col1:brass});
    }

    turn(upper,.974*s,0,[[1.52,.134,.128,IRON],[1.684,.189,.191,brass],
      [1.763,.191,.202,ink],[1.936,.177,.177,IRON],[2.094,.212,.195,brass],
      [2.441,.166,.159,BLACK]],9);
    for(let i=0;i<3;i++){
      const h=2.343+i*.14, w=.4-i*.017;
      turn(upper,s*(1.04-.064*i),0,[[h-.206,w-.04,.352,IRON],[h-.134,w,.417,light],
        [h-.084,w,.405,brass],[h+.03,w-.056,.372,i===2?sea:ink],[h+.176,.074,.131,brass]],11,2.64);
    }
    for(let j=-1;j<=1;j++){
      const h=2.685-Math.abs(j)*.114;
      g.shard(p(.832,h,.06+j*.21),p(1.45-.098*Math.abs(j),h+.18,j*.23),.147,ink,upper,
        {sides:6,belly:.45,col1:light,glowTip:.048});
    }
    coin(upper,s*1.024,2.392,-.391,.182);
    for(const mark of VOICE_GLYPH[s<0?'marrow':'glass'])
      thread(upper,light,.009,mark.pts.map(([x,y])=>p(1.024+x*.122,2.392+y*.122,-.44)),.09);
    turn(lower,1.02*s,-.032,[[.757,.131,.141,BLACK],[.828,.182,.176,COPPER],
      [.944,.222,.216,brass],[1.06,.234,.239,ink],[1.361,.21,.19,SLATE],
      [1.404,.205,.195,light],[1.507,.184,.169,IRON],[1.6,.169,.168,brass]],10);
    for(const side of L)thread(lower,brass,.021,[p(1.02+.095*side,1.413,-.21),p(1.02+.113*side,1.01,-.24)]);
    turn(lower,s*1.02,-.052,[[.56,.127,.135,IRON],[.634,.206,.165,brass],
      [.761,.213,.19,ink],[.839,.159,.132,COPPER]],9);
    for(let k=0;k<4;k++)g.shard(p(1.02+(k-1.5)*.094,.774,-.172),p(1.02+(k-1.5)*.081,.532,-.106),
      .086,k%2?COPPER:brass,lower,{sides:5,belly:.43,col1:IRON});
  }
  // One solid mallet, broad in profile. The fork of light on its face
  // is readable above the helmet before the hand comes down.
  turn(b.arL,1.02,-.029,[[.243,.117,.118,IRON],[.326,.207,.203,brass],
    [.366,.211,.207,light],[.398,.158,.146,ink],[.738,.112,.121,OAK],
    [.857,.111,.126,brass],[.891,.075,.076,COPPER]],9);
  turn(b.arL,1.02,-.29,[[.314,.112,.152,brass],[.49,.237,.174,SLATE],[.54,.241,.18,light],
    [1.162,.171,.147,ink],[1.293,.157,.152,brass],[1.533,.018,.055,light]],8,3.6);
  for(const s of L)thread(b.arL,hot,.022,[[1.02,.6,-.476],[1.02+.086*s,.772,-.451],
    [1.02+.051*s,1.167,-.437]],.36);

  // Five leaves stacked on a common spindle. Each one is a curved,
  // bevelled sheet with a raised rim and its own chased enamel face.
  // The profiles also cover the inward face visible on the flank.
  for(let j=-2;j<=2;j++){
    const joint=rig.bone('leaf'+j,hub,PIVOT);
    const rank=Math.abs(j),radius=1.17-.05*rank;
    const mid=-j*.465;
    const top=Y+.897-rank*.145,base=Y-.902+rank*.111;
    const plate=(u:number,v:number,offset=0):V3=>{
      const k=Math.abs(v*2-1);
      const a=mid+u*.247*(1-.24*k**5),r=radius+offset+.051*(1-u*u);
      return [Math.sin(a)*r,lerp(base,top,v)+(.5-u*u)*(v-.48)*.204,-Math.cos(a)*r];
    };
    const rows=[0,.024,.059,.108,.19,.47,.79,.88,.938,.973,1];
    g.sheet(rows.length,9,(i,c)=>{
      const u=c*.25-1,edge=c===0||c===8;
      const rim=edge||i===1||i===9;
      const enamel=!rim&&i>=3&&i<=7;
      return {p:plate(u,rows[i],rim?.016:0),skin:joint,col:rim?light:enamel?(c===4?sea:ink):brass,
        shade:.68+.41*hash(i*61+c+j*7),glow:rim?.012:0};
    });
    g.sheet(5,5,(i,c)=>({p:plate(1-.5*c,i*.25,-.036),skin:joint,col:i%2?COPPER:IRON}));
    for(const u of L){
      const seam=rows.map(k=>plate(u,k,-.003));
      thread(joint,brass,.034,seam);
      thread(joint,light,.019,[plate(.04*u,.08,.042),plate(.64*u,.285,.042),
        plate(.674*u,.756,.042),plate(.02*u,.926,.042)]);
      for(const v of [.07,.93])thread(joint,brass,.027,[plate(u,v),plate(0,v,.021)]);
    }
    // The four surviving signs close around an empty setting. Their
    // order is the one seen when facing the guard from the entry.
    const mark=['high','glass','','marrow','erg'][j+2];
    for(const sign of L){
      g.shard(plate(0,.5+sign*.142,.041),plate(0,.5+sign*.294,.049),.048,sea,joint,
        {sides:4,belly:.29,col1:hot,glowTip:.24});
      thread(joint,brass,.012,[plate(0,.5+sign*.151,.043),
        plate(.44,.5+sign*.072,.044),plate(.51,.5,.044)]);
      thread(joint,brass,.012,[plate(0,.5+sign*.151,.043),
        plate(-.44,.5+sign*.072,.044),plate(-.51,.5,.044)]);
    }
    if(!rank)coin(joint,0,Y,-1.286,.217);
    else for(const line of VOICE_GLYPH[mark]){
      thread(joint,light,line.width*.115+.004,
        line.pts.map(([x,y])=>plate(-x*.496,.5+y*.097,.049)),gold?.125:.068);
    }
  }
  thread(hub,COPPER,.062,[[-.38,Y-.26,-1.07],[-.38,Y-.18,-.738],[-.38,Y+.25,-.738],[-.38,Y+.33,-1.072]]);
  thread(hub,IRON,.032,[[-.42,Y+.176,-1.054],[.214,Y+.166,-1.116]]);
  return {mat:{kind:'metal',glow:gold?[8.3,4.28,.92]:[.41,6.44,6.12],
    glowBase:.72,glowPower:1.69,doubleSide:true,detail:4.8,detailAmt:.34,dustY:.327} as BeastModel['mat'],points};
}

// Solve the elbow *after* the chest blend. A shoulder pose interpolated
// after this step would let go when the player changes flank quickly.
export class WardenArm {
  private readonly joint:Bone;
  private readonly leaves:Bone[];
  private readonly core:Bone;
  private readonly arm:Limb;
  private readonly handle=new Vector3();
  private readonly toChest=new Matrix4();
  private ready?:number;
  constructor(private readonly bones:Bone[],private readonly b:Body){
    const find=(name:string)=>bones.find(bone=>bone.name===name)!;
    this.joint=find('ward');
    this.core=find('glassHeart');
    this.leaves=[-2,-1,0,1,2].map(i=>find('leaf'+i));
    this.arm=new Limb(bones[b.alU],bones[b.alL],null,[-.9,2.45,0],[-1.02,1.6,0],HAND);
  }
  pose(p:CreaturePose,dt:number){
    const hub=this.joint,b=this.b;
    const done=p.dead>=0, down=done||p.action==='down';
    const target=+(!down&&p.beat==='ward_guard'&&!p.opening);
    const ready=this.ready=damp(this.ready??target,target,target?34:48,dt);
    const shove=p.action==='charge'&&!down?1:0;
    const open=!!p.opening||down;
    const lift=p.action==='windup'&&!down?Math.sin(p.actionT*Math.PI*.61):0;
    const yaw=lerp(open?.63:.38,p.side??0,ready);
    hub.position.set(lerp(open?-.74:-.657,0,ready)-.141*shove*Math.sin(yaw),lerp(down?.853:open?1.062:1.411,Y+.124*lift,ready),
      lerp(open?.168:.245,0,ready)-.141*shove*Math.cos(yaw));
    hub.rotation.set(0,yaw,(1-ready)*(open?.389:.141),'YXZ');
    for(let j=0;j<this.leaves.length;j++){
      const leaf=this.leaves[j];
      leaf.rotation.set(0,-(j-2)*.377*(1-ready),0);
      leaf.position.y=.048*(j-2)*(1-ready);
    }
    this.core.position.z-=.09*(1-ready);
    this.core.scale.setScalar(1-.39*ready);
    this.bones[b.root].updateMatrixWorld(true);
    this.toChest.copy(this.bones[b.chest].matrixWorld).invert();
    this.handle.set(GRIP[0],GRIP[1]-Y,GRIP[2]).applyMatrix4(hub.matrixWorld).applyMatrix4(this.toChest);
    this.arm.solve(this.handle,POLE);
    this.arm.up.updateMatrixWorld(true);
  }
}
