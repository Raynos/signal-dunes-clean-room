import type { Bone } from 'three';
import type { CreaturePose } from '../../core/contracts';
import { Geo, R, RigDef, type V3 } from './beastKit';

// Three small copies of the Listeners on the creature's back. Each vane
// rises on its own call and folds away on the corresponding reply.
const slate=0x282128, bronze=0xa86d36, bone=0xdaae78, teal=0x34716d, ember=0xed6f2a;
const first=18;
export const HEART=first+6;
const offsets=[-.165,0,.165];

export function heartstone(g:Geo,rig:RigDef,body:number){
  for(const [i,x] of offsets.entries()){
    const side=i-1;
    const root=rig.bone('vane'+i,body,[x,.434,.043]);
    const eye=rig.bone('bell'+i,root,[x,.884,.019]);
    // Narrow at the hinge, with a tilted mask over the two halves.
    const p=(dx:number,y:number,z:number):V3=>[x+dx,y,z+side*.014];
    g.tube([
      R(p(0,.421,.057),.068,.116,slate,root),
      R(p(0,.475,.052),.079,.13,teal,root),
      R(p(0,.521,.066),.066,.117,bronze,root),
      R(p(0,.753,.082),.082,.093,teal,root),
      R(p(0,.803,.091),.084,.087,bone,root),
      R(p(0,.891,.094),.065,.079,slate,root),
      R(p(-.028,.977,.118),.06,.059,bronze,root),
    ],{radial:8,cap0:.1,cap1:.17,side:[1,0,0]});
    for(const sign of [-1,1]){
      g.limb([p(sign*.066,.542,-.031),p(sign*.037,.678,-.024),p(sign*.067,.796,.012)],
        .01,.014,bone,root,{radial:5,col1:bronze});
      g.shard(p(sign*.051,.873,.059),p(sign*.108,.955,.147),.039,slate,root,{sides:5,col1:bone});
    }
    g.blob(p(0,.853,.009),.07,.044,.03,slate,root,8,5);
    g.blob(p(0,.854,-.014),.058,.021,.02,ember,eye,7,5,{glow:()=>.82});
    for(let j=0;j<=i;j++){
      const a=.731-.051*j;
      g.shard(p(-.03,a,-.032),p(.046,a+.019,-.035),.012,bone,eye,{sides:5,glowTip:.8});
    }
    g.shard(p(.012,.772,.021),p(-.018,.668,-.042),.022,bronze,root,{sides:5,col1:bone});
  }
  // Faceted red heart rises between the plates, just behind the head.
  const core=rig.bone('heart',body,[0,.584,-.116]);
  g.rock([0,.584,-.116],.148,.148,.152,276,ember,core,{radial:12,stacks:7,glow:.185,col1:bone});
  // One end stays in the carapace as the heart rises. The outer
  // end follows the core even while its scale returns into the rock.
  for(const s of [-1,1])g.tube([
    R([s*.111,.381,-.035],.048,.051,slate,body),
    R([s*.092,.482,-.089],.036,.042,bronze,[body,core,.42]),
    R([s*.069,.504,-.099],.038,.037,teal,core),
  ],{radial:7,cap0:-1,cap1:-1});
  for(let i=0;i<10;i++){
    const a=.62832*i,c=Math.cos(a),s=Math.sin(a);
    g.limb([[.077*c,.584+.077*s,-.237],[.148*c,.584+.148*s,-.131],[.102*c,.584+.102*s,-.04]],
      .012,.017,i%2?bronze:slate,core,{radial:5});
  }
}

export function poseHeartstone(b:Bone[],p:CreaturePose){
  const live=p.dead<0;
  const open=live&&!!p.opening;
  for(let i=0;i<3;i++){
    const raised=live&&(p.called??0)>i;
    const sent=live&&(p.replied??0)>i;
    const side=i-1;
    const plate=b[first+2*i];
    const fold=sent ? (side ? .47 : 1.33) : raised ? -.095 : .93;
    const splay=sent ? 1.29 : raised ? .39 : .281;
    plate.rotation.set(fold,side*.093,-side*splay,'YXZ');
    if(raised&&!sent)plate.position.y+=.074;
    b[first+2*i+1].scale.setScalar(raised&&!sent?1:.001);
  }
  b[HEART].position.y+=open ? .152 : -.104;
  b[HEART].position.z+=open?-.156:.073;
  b[HEART].scale.setScalar(open?1:.001);
}
