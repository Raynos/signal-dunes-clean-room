import { Vector3 } from 'three';
import { CROWN_RITE, CROWN_CUTS, CROWN_VOICES } from '../boss/crown';
import { VOICE_GLYPH } from './voiceGlyph';
import type { Fault } from './shoulderStone';

// Negative dust values are reserved for the four inlay finishes on
// the released bed. These faces never blend into a dusty stone vertex.
const brass=-1, enamel=-2, edge=-3, dark=-4;
const tau=2*Math.PI;

export function crownWork(f:Fault){
  const ring=(x:number,y:number,angle:number,r:number,h:number,n=16)=>
    Array.from({length:n},(_,j)=>{
      const a=angle+j*tau/n;
      return new Vector3(x+r*Math.sin(a),y+r*Math.cos(a),CROWN_RITE.z+h);
    });
  // Two chased lips enclosing an inlaid channel, under the live thread.
  const track=(r:number,h:number)=>ring(CROWN_RITE.x,CROWN_RITE.y,0,r,h,80);
  let outer=track(1.533,-.023);
  for(const [r,h,metal] of [
    [1.472,.018,brass],[1.422,.024,edge],[1.405,.014,brass],
    [1.359,.025,enamel],[1.344,.023,edge],[1.281,.023,dark],
    [1.259,.028,brass],[1.141,.013,enamel],[1.104,.021,edge],[1.056,-.019,brass],
  ]){
    const inner=track(r,h);
    f.join(outer,inner,metal);
    outer=inner;
  }
  // Each cup has a real shoulder, inset and dark floor. Leave the
  // centre of the fifth open enough to see the approaching Heart.
  for(let i=0;i<5;i++){
    const {x,y,angle:a}=CROWN_CUTS[i];
    const s=Math.sin(a),c=Math.cos(a);
    const cup=(r:number,h:number)=>ring(x,y,a,r,h);
    let lip=cup(.364,-.013);
    for(const [r,h,finish] of [
      [.324,.056,brass],[.301,.063,edge],[.256,.059,enamel],[.236,.084,brass],
      [.211,.094,edge],[.182,.093,brass],[.143,.042,dark],
    ]){
      const next=cup(r,h);
      f.join(lip,next,finish);
      lip=next;
    }
    f.close(lip,false,dark);
    // A five-sided plate ends each branch. Four stamped marks read
    // from the centre out. A split border points to the empty cup.
    const pt=(u:number,v:number,h:number)=>new Vector3(x+c*u+s*v,y-s*u+c*v,CROWN_RITE.z+h);
    const border=(scale:number,h:number)=>[
      [-.22,.183],[.22,.183],[.367,.473],[.306,.846],[0,1.026],[-.306,.846],[-.367,.473],
    ].map(([u,v])=>pt(u*scale,.61+(v-.61)*scale,h));
    const foot=border(1.037,-.017),bead=border(.964,.045),face=border(.887,.031);
    f.join(foot,bead,brass);
    f.join(bead,face,edge);
    f.close(face,false,enamel);
    // The peened heads hold the leaves. Square the corners differently
    // from the rolled edge of the socket.
    for(const sign of [-1,1]){
      const anchor=pt(sign*.258,.529,0);
      const base=ring(anchor.x,anchor.y,a,.034,.03,6);
      const nut=ring(anchor.x,anchor.y,a,.022,.061,6);
      f.join(base,nut,brass);
      f.close(nut,false,edge);
    }
    if(i===4){
      // Two tapering halves, interrupted just before they would join.
      for(const sign of [-1,1]){
        const p=pt(.182*sign,.702,.042);
        f.triangle(pt(.028*sign,.86,.046),pt(.123*sign,.634,.058),p,edge);
        f.triangle(p,pt(.123*sign,.634,.058),pt(.038*sign,.385,.048),brass);
      }
      continue;
    }
    for(const {pts,width} of VOICE_GLYPH[CROWN_VOICES[i]]){
      const w=width*.23;
      for(let j=1;j<pts.length;j++){
        const [u,v]=pts[j-1],[U,V]=pts[j];
        const du=U-u,dv=V-v,len=Math.hypot(du,dv);
        const nx=w*dv/len,ny=-w*du/len;
        const cut=(x:number,y:number,k:number)=>pt(x*.327+k*nx,.612+y*.327+k*ny,k===0?.059:.034);
        for(const k of [-1,1]){
          f.triangle(cut(u,v,0),cut(U,V,0),cut(u,v,k),edge);
          f.triangle(cut(u,v,k),cut(U,V,0),cut(U,V,k),edge);
        }
      }
    }
  }
}
