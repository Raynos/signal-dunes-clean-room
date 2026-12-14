// The fulgurite is one skin. Two hinged sets of basalt ribs carry the
// weight of the arms. Lightning gathers between the two prongs of a fist.
// When the load falls, the opposite set of ribs slides off its crystal.
import { Float32BufferAttribute } from 'three';
import { mantle, stoneClaw } from './stormLimbs';
import { stoneAnkle } from './stoneFeet';
import { splitCrown } from './stormCrown';
import { Geo, RigDef, R, mixc, hash, type V3, type Skin, type BeastModel } from './beastKit';

type Bind = Record<'hips'|'chest'|'head'|'alU'|'arU'|'alL'|'arL'|'llU'|'lrU'|'llL'|'lrL',number>;
type Cut = 'elite'|'rare'|'base';
const COLORS={
  base:  { basalt:0x493937, cut:0x9e7351, dark:0x191a21, frost:0xf1d398, glass:0xeca449, core:0xffedb2 },
  rare:  { basalt:0x254156, cut:0x5785a0, dark:0x0b1b2b, frost:0xcbedf1, glass:0x72cbfc, core:0xd0f9ff },
  elite: { basalt:0x3f3449, cut:0x906c80, dark:0x160f23, frost:0xf1b5c9, glass:0xe076bc, core:0xffd6f4 },
};

// Preserve the six edges and the growth direction when a facet splits
// into hard normals. Parts of the arm travel far from their bind position.
export class StormSkin extends Geo {
  private columns:number[]=[];
  private parts:number[]=[];
  circuit(bone:number, part:number) { this.parts[bone]=part; }

  column(start:number, cap:number, crystal:boolean) {
    const rows=[0,.26,cap-.042,cap,1];
    for(let i=0;i<32;i++){
      const j=(start+i)*3, angle=i*Math.PI/3;
      this.columns[j]=i<30 ? Math.cos(angle) : 0;
      this.columns[j+1]=i<30 ? Math.sin(angle) : 0;
      // Negative values mark the broken outer rock around the glass.
      const h=rows[Math.floor(i/6)] ?? (i===30 ? 0 : 1);
      this.columns[j+2]=(crystal ? 1 : -1)*(1+h);
    }
  }
  protected override copyVertex(v:number){
    const i=this.pos.length;
    super.copyVertex(v);
    if(this.columns[v*3]===undefined)return;
    for(let k=0;k<3;k++) this.columns[i+k]=this.columns[v*3+k];
  }
  override build(){
    const g=super.build(), n=this.glow.length;
    const data=new Float32Array(n*4);
    for(let i=0;i<n;i++){
      for(let j=0;j<3;j++)data[4*i+j]=this.columns[i*3+j]??0;
      data[4*i+3]=this.parts[this.si[i*4]]??0;
    }
    g.setAttribute('mineral',new Float32BufferAttribute(data,4));
    return g;
  }
}

export function stormglass(g:StormSkin, rig:RigDef, b:Bind, v:Cut) {
  const c=COLORS[v], crown=v==='elite', storm=v==='rare';
  const points:BeastModel['points']={};
  // Broken six-sided columns with a light fracture just below the cap.
  // Each fresh face is slightly transparent in colour over a dark root.
  let seed=0;
  const splinter=(a:V3,p:V3,r:number,bone:Skin,heat=0,flat=1)=>{
    const n=++seed, start=g.glow.length;
    const along=(k:number):V3=>[a[0]+k*(p[0]-a[0]),a[1]+k*(p[1]-a[1]),a[2]+k*(p[2]-a[2])];
    const cap=.71+hash(n*32.72)*.19;
    const face=heat ? mixc(c.cut,c.glass,.42) : mixc(c.basalt,c.cut,.38+hash(n*7.13)*.46);
    g.tube([
      R(a,r*.69,r*flat*.62,c.dark,bone),
      R(along(.26),r,r*flat,c.basalt,bone,heat*.02,2.58),
      R(along(cap-.042),r*.83,r*flat*.76,face,bone,heat*.12),
      R(along(cap),r*.78,r*flat*.72,heat?c.frost:c.cut,bone,heat*.26),
      R(p,r*.19,r*flat*.24,heat?c.core:face,bone,heat)
    ],{radial:6,flat:true,cap0:.12,cap1:.24,
      shade:(k,t)=>.76+.23*Math.sin(t+1.3*n)+.1*hash(n*2.38+k),
      disp:(k,t)=>[r*.091*Math.cos(2*t+n),r*.07*Math.sin(t+n),r*.061*Math.cos(3*t+n*.32+k*.1)]});
    g.column(start,cap,heat>0);
  };

  // The spine is a continuous staggered stack. Leave a dark recess in
  // the front of the arch for the unbroken crystal to shine through.
  g.tube([
    R([0,1.03,.06],.33,.31,c.dark,b.hips),
    R([0,1.3,0],.58,.42,c.basalt,b.hips,0,3),
    R([0,1.47,.05],.48,.36,c.cut,b.hips),
    R([0,1.61,.07],.39,.28,c.dark,[b.hips,b.chest,.51]),
    R([0,1.84,.04],.54,.39,c.basalt,b.chest),
    R([0,2.16,.12],.74,.5,c.dark,b.chest,0,2.7),
    R([0,2.52,.09],.89,.48,c.basalt,b.chest,0,2.7),
    R([0,2.69,.15],.52,.32,c.cut,b.chest)
  ],{side:[1,0,0],radial:11,flat:true,cap1:.16});
  for(let j=0;j<5;j++){
    const y=1.38+j*.266;
    splinter([0,y-.28,.23],[0,y+.18,.65+j*.036],.155,j?b.chest:b.hips,.057);
  }
  const heart=rig.bone('stoneHeart',b.chest,[0,2.14,-.46]);
  g.circuit(heart,1);
  g.circuit(b.head,4);
  points.weak=[heart,[0,0,-.08]];
  g.tube([
    R([0,1.83,-.48],.034,.052,c.glass,heart,.12),
    R([0,2.11,-.53],.215,.17,c.core,heart,.88),
    R([0,2.24,-.52],.177,.136,c.glass,heart,.47),
    R([0,2.42,-.5],.026,.026,c.frost,heart,.28)
  ],{radial:6,side:[1,0,0],flat:true,cap1:.16});
  g.rock([0,2.74,-.194],.285,.261,.301,13,c.dark,b.head,{radial:9,col1:c.basalt,jitter:.12});
  // A single split visor cut under a hood. The crown has a broken tine.
  if(crown)splitCrown(g,b.head,splinter);
  else splinter([0,3.04,-.19],[0,2.76,-.56],.116,b.head,.06,.71);
  for (const side of [-1,1]){
    const left=side<0,tag=left?'l':'r';
    const arm=left?b.alU:b.arU,fist=left?b.alL:b.arL;
    const thigh=left?b.llU:b.lrU,knee=left?b.llL:b.lrL;
    const at=(x:number,y:number,z:number):V3=>[side*x,y,z];
    const rib=rig.bone('shutter_'+tag,b.chest,at(.643,2.28,-.22));
    const fault=rig.bone('fault_'+tag,b.chest,at(.57,2.18,-.378));
    g.circuit(fault,2);
    g.circuit(arm,3);
    g.circuit(fist,3);
    g.circuit(rib,5);
    // Both sides stay inside the existing collision body while at rest.
    // The exposed facet and its target are carried by the same joint.
    points['branch_'+tag]=[fault,at(.056,0,-.041)];
    points['lip_'+tag]=[rib,at(-.57,-.12,-.46)];
    points['conductor_'+tag]=[fist,at(.078,-.55,-.439)];
    splinter(at(.45,1.88,-.24),at(.735,2.414,-.519),.174,fault,.93);
    g.rock(at(.625,2.16,-.414),.168,.168,.15,79+side,c.core,fault,{radial:7,glow:1.55});
    // A dark geode rim and inward pointing teeth keep the open target
    // legible even with bloom disabled. Its socket travels with it.
    for(let j=0;j<9;j++){
      const a=j*Math.PI*2/9,x=Math.cos(a),y=Math.sin(a);
      g.shard(at(.584+.305*x,2.16+.318*y,-.274),at(.638+.17*x,2.16+.174*y,-.485),
        .092,c.dark,fault,{sides:5,col1:c.frost,glowTip:.06});
    }
    // Slabs meet in an uneven chevron over the sternum, like the lip
    // of a cooling flow. Each ridge continues onto the outer shoulder.
    for(let j=0;j<4;j++){
      const h=1.87+j*.202;
      const x=.49+.26*Math.sin(.34+j*.653);
      const tip=j===1 ? .048 : j===2 ? .064 : .142;
      const z=j===0?-.62:j===3?-.639:-.727;
      splinter(at(x,h+.237,-.16),at(tip,h-.036,z),.168+j*.015,rib,0,.66);
      splinter(at(x+.012,h+.16,-.31),at(tip+.036,h-.078,z-.023),.049,rib,.068,.65);
    }
    for(let j=0;j<3;j++){
      splinter(at(.03,1.46+j*.125,-.3),at(.62+j*.043,1.19+j*.183,-.18),
        .093,j===2?b.chest:b.hips,j===2 ? .052 : 0,.71);
    }
    // Repeated, unequal forks grow out of compact mineral fans, across
    // the shoulder towards the back. Negative space separates their tips.
    const cap:Skin=[b.chest,arm,.37];
    g.rock(at(.888,2.525,.028),.467,.397,.442,17+side,c.basalt,cap,{radial:9,col1:c.dark});
    for(let j=0;j<6;j++){
      const f=j/5, wave=Math.sin(f*Math.PI),length=(storm?1.09:crown?1:.78);
      const end=at(.77+length*(.37+.47*wave+.17*f),2.66+length*(.68-.42*f+.11*wave)+.051*side,.88-1.11*f);
      const root=at(.57+.297*f,2.35,.45-.65*f);
      splinter(root,end,.158+.048*wave,cap,crown && (j===0||j===3||j===5)?0:.049+.034*wave,.96);
      if(j===1||j===4) splinter(at(.93+.2*wave,2.78,.67-f),
        [end[0]+side*.19,end[1]+.123,end[2]+.103],.063,cap,.24);
    }
    splinter(at(.35,2.37,.31),at(.58,3.21,.94),.172,b.chest,.09);
    if(!crown){
      splinter(at(.13,2.83,-.296),at(.387,2.896,-.472),.123,b.head,0,.66);
      splinter(at(.029,2.725,-.487),at(.24,2.795,-.449),.031,b.head,.98);
      splinter(at(.18,2.72,-.38),at(.09,2.535,-.54),.076,b.head);
      const height=(storm ? .55 : .38)*(left ? .82 : 1);
      splinter(at(.06,2.86,-.093),at(.445,2.94+height,.18),.147,b.head,.161);
      if(storm){
        splinter(at(.234,3.023,-.012),at(.691,3.21+height*.247,.041),.094,b.head,.19);
        splinter(at(.12,2.93,0),at(.15,3.35+height*.25,.029),.062,b.head,.21);
      }
    }

    // The palm is a fork. The discharge starts in the small hot gap
    // between its prongs, including the whole upswing of the loaded arm.
    g.rock(at(.98,2.021,.02),.27,.428,.28,21+side,c.dark,arm,{radial:7});
    splinter(at(.79,2.33,-.004),at(1.174,1.649,-.129),.206,arm);
    g.rock(at(1.02,1.596,0),.21,.181,.21,97+side,c.cut,fist,{radial:7,glow:.026});
    g.rock(at(1.036,1.06,-.09),.372,.576,.42,25+side,c.dark,fist,{radial:8,stacks:5,col1:c.basalt});
    if(crown){
      mantle(g,side,cap,arm,knee,splinter);
      stoneClaw(g,rig,side,fist,splinter);
    }else{
      for(let j=0;j<5;j++){
        const a=(j-2)*.73, x=Math.cos(a),z=Math.sin(a);
        splinter(at(1.02+.19*x,.801,-.072+.247*z),
          at(1.17+.408*x,1.632+.18*x,-.059+.458*z),.155,fist,j%2 ? .068 : .014);
      }
      for(let j=0;j<3;j++){
        const x=.818+j*.203;
        splinter(at(x,1.035,-.177),at(x+.054,.397+(j===1?0:.092),-.284),.149,fist,.035);
      }
    }
    splinter(at(.84,1.35,-.28),at(1.038,1.046,-.463),.063,fist,.24);
    splinter(at(1.354,1.329,-.188),at(1.134,1.079,-.461),.065,fist,.24);
    g.rock(at(1.098,1.05,-.439),.061,.069,.061,43+side,c.core,fist,{radial:6,glow:.92});

    // Wide feet taper into the heel. Splits continue through the shin.
    const foot=rig.bone('foot_'+tag,knee,stoneAnkle(side));
    g.rock(at(.41,1,.01),.264,.398,.276,33+side,c.basalt,thigh,{radial:7,col1:c.dark});
    splinter(at(.343,1.245,-.104),at(.531,.784,-.239),.182,thigh);
    g.rock(at(.42,.66,-.04),.169,.16,.167,42+side,c.cut,knee,{radial:6,glow:.031});
    g.rock(at(.43,.429,.004),.259,.286,.214,37+side,c.dark,knee,{radial:7,jitter:.15});
    for(let j=0;j<3;j++){
      const x=.246+j*.186;
      splinter(at(x,.31,-.138),at(x+.036,.628+(j===1 ? .178 : .032),-.267),.115,knee,j===1 ? .067 : 0);
      splinter(at(x,.21,-.194),at(x+.015,.08,-.541+(j===1?0:.073)),.122,foot,0,.81);
    }
    // A worn flat sole and bevel. The shin is cut back behind it. An
    // ellipsoid pivots on its lowest vertex and sinks as the knee bends.
    g.tube([
      R(at(.43,0,-.065),.253,.299,c.dark,foot,0,3.13),
      R(at(.43,.042,-.065),.321,.362,c.basalt,foot,0,3.17),
      R(at(.43,.134,-.065),.348,.387,c.dark,foot,0,3),
      R(at(.43,.251,-.065),.245,.26,c.basalt,foot),
      R(at(.43,.327,-.065),.196,.173,c.dark,foot)
    ],{side:[1,0,0],radial:9,cap0:0,cap1:.18,flat:true,
      disp:(j,t)=>[.019*Math.sin(t*2+side),j?.014*Math.cos(3*t+j):0,.021*Math.sin(3*t+side)]});
  }
  const mat:BeastModel['mat']={kind:'basalt', detail:2.74, detailAmt:.31, dustY:.21, glow:storm?[1.6,6,9]:crown?[7.55,1.7,4.7]:[7.4,3.8,1.21],
    glowBase:.49,glowPower:.76};
  return {mat,points};
}
