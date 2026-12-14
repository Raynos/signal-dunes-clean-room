import { Vector3 } from 'three';
import { Geo, type RigDef, type V3, damp, mixc, sstep } from './beastKit';
import { QB, Quad } from './quad';

const seat:V3=[0,.654,-.477];
const throat:V3=[0,.625,-.52];
const left=QB.bagR+1,right=left+1,sac=right+1;

// The pale crescents echo the ribs of the grave. The inside surface
// catches the light when the call opens the fan on the answering side.
export function jawMantle(g:Geo,rig:RigDef) {
  const root=0x55412c,tip=0xffebc1;
  for(const s of [-1,1]){
    const hinge=rig.bone(s<0?'leftRuff':'rightRuff',QB.neck2,[s*.061,seat[1],seat[2]]);
    const q=(x:number,y:number,z:number):V3=>[s*x,y,z];
    for(let j=0;j<7;j++){
      const k=j/6,h=.71-.138*k,w=.23+.116*Math.sin(Math.PI*k);
      const z=-.42+.183*k, high=h+.147-.211*k;
      const path=[q(.061,h,-.47),q(w*.53,h+.073-.1*k,z-.044),q(w*.86,high+.012,z),q(w,high+.057,z+.056)];
      g.limb(path,.037,.005,root,hinge,{col1:tip,pow:1.8,radial:6,flat:true});
      g.limb([path[1],path[2],path[3]],.026,.004,0xd7b578,hinge,{col1:tip,radial:5});
      if(j%2===0)g.shard(q(.095,h,-.423),q(w*.77,high-.02,z),.021,0x2f2827,hinge,{col1:0xa85a26});
    }
    g.sheet(4,13,(i,j)=>{
      const u=i/3,k=j/12,h=.71-.138*k,w=.23+.116*Math.sin(Math.PI*k);
      return {p:q(.058+u*(w*(j%2?.65:.84)-.058),h+u*(.158-.211*k),-.47+u*(.049+.183*k)),
        col:mixc(0x4d1713,0xca5026,u),skin:hinge,glow:.035};
    });
    // Split cheek, lower canine and a dark rim under each eye.
    g.limb([q(.032,.784,-.74),q(.107,.78,-.626),q(.129,.815,-.53),q(.15,.876,-.442)],.02,.012,root,QB.head,
      {col1:tip,radial:6});
    g.limb([q(.046,.704,-.689),q(.061,.733,-.74),q(.069,.792,-.781)],.017,.002,0xcfb981,QB.jaw,{col1:tip,radial:6});
    for(let j=0;j<5;j++){
      const u=j/4;
      g.shard(q(.079,.817-.123*u,-.562),q(.178,.874-.258*u,-.426+.075*u),
        .037,0x513c30,QB.head,{sides:5,col1:j%2?0x211e21:tip});
    }
  }
  const pouch=rig.bone('call',QB.neck2,throat);
  g.blob(throat,.096,.117,.052,0x572417,pouch,10,6);
  for(let j=-2;j<=2;j++){
    const z=-.573+.005*j*j,y=throat[1]+j*.033;
    g.limb([[-.079,y+.034,z+.026],[0,y,z],[.079,y+.034,z+.026]],.012,.011,0xe9722b,pouch,
      {col1:0xffcc5e,glow:()=>.54,radial:5});
  }
}

export class Marrowjaw extends Quad {
  private spread=0;
  private answer=0;
  protected override animate(dt:number) {
    super.animate(dt);
    const p=this.pose;
    const calling=p.beat==='pack_call'&&p.dead<0;
    this.spread=damp(this.spread,calling?sstep(0,.6,p.opening??0):0,calling?13:21,dt);
    this.answer=damp(this.answer,calling?p.side??0:0,15,dt);
    for(const side of [-1,1]) {
      const fan=this.bones[side<0?left:right];
      const show=this.spread*(.58+.42*side*this.answer);
      fan.rotation.y=side*(1.06-show*1.29);
      fan.rotation.z=side*(.14+show*.54);
      fan.scale.setScalar(.81+show*.92);
    }
    this.bones[sac].scale.setScalar(.48+this.spread*(.88+.09*Math.sin(17*this.t)));
  }
  override point(name:string,out:Vector3) {
    if(name!=='throat')return super.point(name,out);
    const bone=this.bones[sac];
    bone.getWorldPosition(out);
    return true;
  }
}
