// Three splintered bronze rings of a bell, each still keeping a different
// time. At rest the teeth miss each other by a few millimetres. The outer
// rail of a Discord carries a second, backward set.
import { Geo, R, type V3, type Ring } from './beastKit';

export const NOTE_Y=1;
export const EB={root:0,core:1,ringA:2,ringB:3,ringC:4,top:5,bot:6};
const TAU=Math.PI*2, Y=NOTE_Y;
const LIP=0xffd689, CAST=0xce8b49, BRASS=0xf2b86a, CHAR=0x392335;
const at=(a:number,r:number,y=0):V3=>[Math.cos(a)*r,Y+y,Math.sin(a)*r];

export function echoShell(g:Geo,discord:boolean){
  const enamel=discord?0x6f274c:0x145564, lens=discord?0xe0628a:0x45bfc4;
  const ice=discord?0xffc7cf:0xcefff1;
  // The sound crystal has a dark edge, changing facets, a hot band and
  // two empty ends. The cage above and below rotates against the crystal.
  g.tube([
    R([0,Y-.25,0],.012,.012,ice,EB.core,.92),
    R([0,Y-.14,0],.103,.103,enamel,EB.core,.044),
    R([0,Y-.05,0],.137,.137,lens,EB.core,.72),
    R([0,Y+.04,0],.138,.138,ice,EB.core,1.17),
    R([0,Y+.12,0],.104,.104,enamel,EB.core,.085),
    R([0,Y+.23,0],.013,.013,ice,EB.core,.65),
  ],{
    radial:8,flat:true,
    glow:(i,a)=>[.65,.008,.41,.51,.013,.65][i]*(.58+.42*Math.cos(3*a+i*1.7)),
    color:(i,a,c)=>i>0&&i<5&&Math.sin(3*a+i)>.38?enamel:c,
  });
  // A narrow retaining strap with four points cut into the lower lip.
  g.tube([
    R([0,Y-.026,0],.149,.149,LIP,EB.core),
    R([0,Y-.014,0],.162,.162,CAST,EB.core),
    R([0,Y+.005,0],.158,.158,CHAR,EB.core),
    R([0,Y+.014,0],.15,.15,LIP,EB.core),
  ],{radial:16,cap0:-1,cap1:-1,
    disp:(i,a)=>[0,i===0?-.043*Math.max(0,Math.cos(4*a)):0,0],
    glow:(i,a)=>i===2&&Math.sin(4*a)>.97?.95:0});
  for(let j=0;j<4;j++){
    const a=j*TAU/4;
    g.shard(at(a,.144,-.051),at(a,.156,.085),.027,CHAR,EB.core,{sides:4,belly:.43,col1:BRASS,glowTip:.26});
  }
  for(const sign of [-1,1]){
    const joint=sign<0?EB.bot:EB.top;
    const ring=(d:number,r:number,c:number,k=0)=>R([0,Y+d*sign,0],r,r,c,joint,k);
    g.tube([ring(.288,.117,LIP),ring(.315,.13,CAST),ring(.366,.086,enamel),ring(.405,.065,BRASS),
      ring(.428,.09,LIP),ring(.448,.081,CHAR),ring(.486,.037,CAST)],
      {radial:9,cap0:0,cap1:0,shade:(_,a)=>.84+.16*Math.sin(4*a)});
    for(let j=0;j<3;j++){
      const a=j*TAU/3;
      g.shard(at(a,.105,.316*sign),at(a+.28,.134,.143*sign),.033,CAST,joint,
        {sides:4,belly:.16,col1:LIP,glowTip:.17});
    }
    const h=sign<0?.738:.638;
    g.shard([0,Y+.45*sign,0],[0,Y+h*sign,0],.071,enamel,joint,
      {sides:5,belly:.34,col1:LIP,glowTip:.48});
  }

  function arc(bone:number,r:number,w:number,a:number,span:number,teeth:number){
    const n=Math.ceil(span*7);
    const band:Ring[]=[];
    for(let j=0;j<=n;j++){
      const k=Math.min(1,.5+Math.min(j,n-j)*.29);
      band.push(R(at(a+span*j/n,r),w*k*1.26,w*k,
        j===1||j===n-1?LIP:CAST,bone,0,3.8));
    }
    g.tube(band,{
      radial:8,side:[0,1,0],cap0:.1,cap1:.1,
      color:(i,angle,c)=>Math.abs(Math.cos(angle))>.91?enamel:i%3===0?c:BRASS,
      glow:(i,angle)=>i===0||i===n?.87:Math.sin(angle)<-.95?.18:Math.cos(angle)>.96?.064:0,
    });
    // Stop each broken end with a raised pin, leaving the hole legible.
    for(const k of [0,1]){
      const b=a+(k?span-.07:.07);
      g.shard(at(b,r,-.063),at(b,r,.063),.044,CHAR,bone,{sides:6,belly:.52,col1:LIP,glowTip:.6});
    }
    for(let i=0;i<teeth;i++){
      const b=a+span*(i+.7)/(teeth+.4);
      const point=r+(discord?.112:.062)+(i%3===0?.029:0);
      g.shard(at(b,r+.009),at(b+(discord?-.074:.041),point),w*1.23,
        i%2?enamel:CAST,bone,{sides:4,belly:.22,col1:LIP,glowTip:i%3===0?.38:.09});
    }
  }
  arc(EB.ringA,.294,.029,.17,2.52,0);
  arc(EB.ringA,.294,.029,3.32,2.57,0);
  for(let i=0;i<3;i++)arc(EB.ringB,.448,.028,i*TAU/3+.35,1.67,discord?3:1);
  arc(EB.ringC,.598,.031,.5,2.91,discord?9:4);
  arc(EB.ringC,.598,.031,3.94,2.22,discord?7:3);
}
