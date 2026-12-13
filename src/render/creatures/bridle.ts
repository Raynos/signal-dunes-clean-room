import { Uint8BufferAttribute } from 'three';
import { Geo, R, hash, lerp, type RigDef, type Skin, type V3 } from './beastKit';
import { QB } from './quad';

const SURFACES = { coat:0, leather:1, weave:2, brass:3, glass:4 };
type Surface=keyof typeof SURFACES;

/** One binding and one pose. Seams remain separate all the way down
 * to the last visible index so a strap doesn't melt into the coat. */
export class MountSkin extends Geo {
  private finishes:number[]=[];
  private material:Surface='coat';

  use(material:Surface) {
    this.material=material;
    return this;
  }

  override vert(x:number,y:number,z:number,col:number,skin:Skin,shade=1,glow=0){
    this.finishes.push(SURFACES[this.material]);
    return super.vert(x,y,z,col,skin,shade,glow);
  }

  protected override copyVertex(v:number){
    this.finishes.push(this.finishes[v]);
    super.copyVertex(v);
  }

  override build(){
    const result=super.build();
    if(result.attributes.position.count!==this.finishes.length)
      throw Error('MountSkin needs a finish for every vertex, including faceted pieces');
    result.setAttribute('finish',new Uint8BufferAttribute(this.finishes,1));
    result.userData.tailored=true;
    return result;
  }
}

const ox=.117, oy=3.32, oz=.665, span=1.09;
const GOLD=0xe4ad5b, BRONZE=0x89502c, BLOOD=0x922627, OXIDE=0x482126, JADE=0x16424a;
export const folds=6;

/** The hole in the cloth really is empty. Each column joins a point on
 * the perimeter to the diamond along a ray from its centre. */
export function hollowBanner(g:MountSkin,rig:RigDef){
  const post=(t:number):V3=>[ox,2.01+t*1.76,.51+t*.189];
  const grip=post(0),top=post(1);
  g.use('leather').limb([grip,post(.55),top],.027,.017,0x663326,QB.body,{radial:9,col1:0x2e1617});
  for(const t of [.061,.076,.1,.478,.55,.575,.913,.948,.963]){
    const w=t<.4?.034:.026;
    g.use('brass').limb([post(t),post(t+.014)],w,w,t===.55?BRONZE:GOLD,QB.body,{radial:8,cap0:0,cap1:0});
  }
  g.limb([[ox,1.94,.42],post(.12),[ox,1.97,.71]],.021,.019,BRONZE,QB.body,{radial:6});
  g.blob(top,.04,.058,.04,GOLD,QB.body,8,5);
  g.shard(top,[ox,3.91,.711],.032,GOLD,QB.body,{sides:7,col1:0xffdc83});

  let parent:number=QB.body;
  const start=rig.names.length;
  for(let j=0;j<folds;j++)
    parent=rig.bone('Red Gate · cloth '+(j+1),parent,[ox,oy,oz+span*j/folds]);
  function bind(u:number):Skin {
    const f=Math.max(0,Math.min(folds-1,u*folds)),i=Math.floor(f);
    return [start+i,start+Math.min(i+1,folds-1),f-i];
  }
  function at(u:number,v:number):V3 {
    const fold=Math.sin(u*9.+v*2.3)*.037+Math.sin(u*18-v*3.1)*.012;
    const split=Math.max(0,1-Math.abs(v-.52)*2.07);
    const tail=u**5*split*.255;
    return [ox+(fold+.049*u)*Math.min(1,u*4),
      oy+(.5-v)*(.643+.073*u)-.089*u+.046*Math.sin(u*5+v)*u,
      oz+.071*(.5-v)+span*(u-tail)];
  }
  // Dark inner binding, narrow gold saw-tooth, field, double welt.
  const stops=[0,.047,.057,.106,.12,.163,.177,.22,.32,.45,.56,.68,.78,.842,.89,.913,.938,.954,.987,1];
  const colors=[OXIDE,OXIDE,GOLD,GOLD,OXIDE,OXIDE,BLOOD,BLOOD,BLOOD,BLOOD,BLOOD,BLOOD,BLOOD,BLOOD,OXIDE,GOLD,GOLD,OXIDE,OXIDE,0xb44929];
  const n=14;
  const centre=.402,cy=.496;
  g.use('weave').sheet(stops.length,n*4+1,(i,j)=>{
    const f=j/n;
    const x=f<=1?f:f<=2?1:f<=3?3-f:0;
    const y=f<=1?0:f<=2?f-1:f<=3?1:4-f;
    const a=x-centre,b=y-cy, r=1/(Math.abs(a)/.137+Math.abs(b)/.224);
    let t=stops[i],col=colors[i];
    if(i===6 && j%2===0){ t+=.093; col=GOLD; }
    if(i===13 && j%2===0){t-=.046;col=0xcd6340;}
    const d=lerp(r,1,t);
    const u=centre+d*a,v=cy+d*b;
    const p=at(u,v);
    if(i===stops.length-1&&j>n&&j<2*n)p[2]+=(hash(j*11.5)-.74)*.068;
    return {p,col,skin:bind(u),shade:.82+.18*hash(i*91+j)+.15*Math.sin(u*12.5+v*3.1)};
  });
  for(const i of [0,.17,.74,.89]){
    const y=1.31-i*.643;
    g.use('leather').limb([post((y-.032)/1.76),post((y+.031)/1.76)],.031,.031,OXIDE,QB.body,{radial:7});
    g.use('brass').blob(at(.014,i),.013,.02,.019,GOLD,start,6,4);
  }
  for(const v of [.018,.04,.94,.985]){
    const l=.135+hash(v*196)*.2;
    const [x,y,z]=at(.985,v);
    g.use('weave').limb([[x,y,z],[x+.061,y-.035,z+l*.49],[x+.045,y-.09-l*.12,z+l]],.018,.002,v>.9?BLOOD:GOLD,parent,
      {side:[1,0,0],radial:4,squash:.32});
  }
}
