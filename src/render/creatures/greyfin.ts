// The buried twin only disturbs the surface. Greyfin carries a pair of
// horn-coloured shoulder combs, worn flat at the tips by the salt shelf.
// Bind the red web between the two jaws so opening the bite exposes it.
import { Geo, R, type Skin, type V3, mixc } from './beastKit';

type Bones = {head:number;jaw:number;front:number;body:number};
export function greyfin(g:Geo,b:Bones) {
  const horn=0xdab586, ivory=0xffe7bc, keel=0x282631, dorsal=0x354957;
  const lip=0x742523;
  g.tube([
    R([0,.51,-1.57],.082,.052,keel,b.head),
    R([0,.58,-1.36],.236,.091,dorsal,b.head),
    R([0,.703,-1.07],.329,.072,0x465165,b.head),
    R([0,.755,-.82],.391,.06,dorsal,[b.head,b.front,.21]),
    R([0,.803,-.65],.252,.052,keel,b.front),
  ],{radial:10,flat:true,cap0:.3,cap1:.52});
  g.limb([[0,.562,-1.531],[0,.666,-1.309],[0,.788,-1.027],[0,.85,-.73]],.023,.009,
    horn,b.head,{radial:5,col1:ivory});
  // Dark upper palate and the pad behind the lower teeth.
  g.blob([0,.287,-1.207],.262,.052,.279,0x401d27,b.head,12,5);
  g.blob([0,.379,-1.184],.196,.043,.224,0xb53524,b.jaw,12,5);
  for(const s of [-1,1]) {
    const point=(x:number,y:number,z:number):V3=>[s*x,y,z];
    g.limb([point(.035,.375,-1.52),point(.16,.34,-1.39),point(.279,.321,-1.217),point(.343,.365,-.972)],
      .045,.062,keel,b.head,{radial:7});
    g.limb([point(.006,.357,-1.489),point(.136,.341,-1.388),point(.254,.319,-1.217),point(.315,.353,-.963)],
      .032,.041,lip,b.jaw,{radial:6});
    // A real hinge. The rear corner stays with the cheek.
    g.sheet(7,7,(i,j)=>{
      const u=i/6,v=j/6,skin:Skin=[b.head,b.jaw,u];
      return {p:point(.319-.054*v-.026*Math.sin(v*Math.PI),.35+.055*(u-.5),-.98-.26*v),
        col:mixc(0x46141d,0xc23b21,(j%2?.43:.81)*v),skin,glow:.08};
    });
    for(let i=0;i<8;i++) {
      const t=i/7,x=.036+.26*Math.sin(t*1.37),z=-1.494+.37*t**1.46;
      const l=i===2?.167:i%2?.088:.114;
      g.shard(point(x,.367,z),point(x*.94,.362-l,z+.024),.034,horn,b.head,
        {sides:5,belly:.22,col1:ivory});
      g.shard(point(x*.925,.323,z+.025),point(x*.9,.32+l*.65,z+.012),.026,horn,b.jaw,
        {sides:4,belly:.12,col1:ivory});
    }
    // Recess the amber eye between a chipped brow and a dark cheek stripe.
    g.blob(point(.354,.567,-1.067),.067,.092,.122,keel,b.head,9,5);
    g.blob(point(.401,.57,-1.081),.038,.046,.056,0xffb13e,b.head,8,4,{glow:()=>.36});
    g.blob(point(.428,.571,-1.094),.017,.038,.011,0x181016,b.head,5,4);
    g.limb([point(.184,.544,-1.408),point(.32,.622,-1.21),point(.406,.64,-1.05),point(.48,.709,-.779)],
      .043,.061,dorsal,b.head,{radial:6,flat:true,col1:horn});
    g.shard(point(.29,.632,-1.12),point(.544,.743,-.686),.071,dorsal,b.head,{col1:ivory,sides:6});
    for(let i=0;i<4;i++){
      const z=-.889+i*.129,x=.412+i*.025,d=.041*Math.sin(i*1.25);
      g.limb([point(x-.101,.737,z),point(x+.021,.584,z+.043),point(x+.027,.47,z+.049),point(x-.027,.269,z-.01)],
        .033,.016,0x162133,b.front,{radial:5});
      g.shard(point(x-.041,.52,z),point(x+.16+d,.538+d,z+.351),.101,dorsal,b.front,
        {sides:6,col1:horn,flatX:.68,belly:.26});
    }
    for(let i=0;i<5;i++){
      const t=i/4,x=.303-.066*t,z=-.573+.84*t;
      const root=point(x,.714,z),tip=point(.585+.09*(1-t),1.066+.114*Math.sin(t*Math.PI),z+.437);
      const joint=i<2?b.front:b.body;
      g.shard(root,tip,.073,keel,joint,{flatX:.6,sides:6,col1:horn});
      g.shard(point(x+.17,.89,z+.216),tip,.039,horn,joint,{col1:ivory,sides:5});
    }
    g.sheet(3,11,(i,j)=>{
      const t=j/10,u=i/2,h=.36+.111*Math.sin(Math.PI*t)-(j%2?.092:0);
      return {p:point(.3+.327*u-.06*t,.697+u*h,-.574+.84*t+.41*u),
        col:mixc(keel,0xc45531,u),skin:[b.front,b.body,t]};
    });
  }
}
