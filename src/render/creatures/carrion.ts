import { Geo, mixc, type RigDef, type Skin, type V3 } from './beastKit';

// The arm stays inside the socket on takeoff. Once there is room, long
// notched primaries open over the russet membrane. The last pale band
// carries the silhouette of the committed stroke against the shaded bone.
export function carrion(g:Geo, rig:RigDef, wing:(x:number)=>Skin) {
  const root=1,head=2, bone=0xe8cca2, dusk=0x2e1722;
  for(const side of [-1,1]) {
    const q=(x:number,y:number,z:number):V3=>[x*side,y,z];
    const leg=rig.bone(side<0?'leftFoot':'rightFoot',root,q(.092,.214,.081));
    const wrist=rig.bone(side<0?'leftClaw':'rightClaw',leg,q(.139,.119,.202));
    g.limb([q(.082,.233,.041),q(.117,.178,.168),q(.139,.119,.202)],.058,.033,0x522318,leg,
      {col1:0xe09c49,radial:7});
    g.limb([q(.139,.119,.202),q(.148,.076,.099),q(.16,.069,.007)],.034,.026,0x996639,wrist,
      {col1:0xe5a74b,radial:6});
    for(let i=-1;i<=1;i++){
      g.limb([q(.159,.071,.009),q(.166+i*.046,.058,-.069),q(.164+i*.066,.061,-.123)],
        .021,.014,0xc58840,wrist,{radial:5,col1:0x593525});
      g.limb([q(.164+i*.066,.061,-.123),q(.16+i*.067,.037,-.165),q(.159+i*.062,-.009,-.131)],
        .018,.002,0x36242b,wrist,{col1:bone,radial:5});
    }
    // Layered primary and secondary feathers over and under the finger bones.
    // Pointed notches vary across the span. All are part of one skinned draw.
    for(let f=0;f<17;f++){
      const u=f/16,x=.22+1.57*u;
      const z=-.16-.043*Math.sin(u*3.42)+.202*u**4;
      const span=.135+.28*u**2, length=.693-.147*u+.131*Math.sin(u*3.14)-(f%2?.053:0);
      const joint=wing(x*side);
      for(const face of [-1,1])g.sheet(8,5,(i,j)=>{
        const t=i/7,w=(j-2)/2;
        const width=Math.sin(Math.pow(t,.75)*Math.PI)*.097+.018*(1-t);
        const edge=t*length-.023*w*w*t-(i===5 && j===(f%2?0:4)?.054:0);
        const color=i<2?dusk:i===4?mixc(0xb96c37,bone,.4+.42*u):i===5?0x672e21:i===7?0x171924:0x51232b;
        return {p:q(x+span*t*t+width*w,.334+face*(.026+.023*(1-w*w))+.029*Math.sin(t*Math.PI)-.072*t**3,z+edge-.088*w*u*(1-t)),
          col:mixc(color,0xbd6533,j===2?.2:.035),skin:joint,shade:.77+.21*(1-Math.abs(w))};
      });
      g.limb([q(x,.33,z),q(x+.056,.395,z+.118),q(x+span*.38,.362,z+.274)],.032,.004,
        f%2?0x52312c:0x85402a,joint,{flat:true,squash:.57,col1:bone,radial:5});
    }
    // Paired dark eyes beneath the chalky brow. Long ruff sheds into the keel.
    g.blob(q(.061,.479,-.582),.039,.043,.061,0x39202a,head,8,4);
    g.blob(q(.086,.481,-.604),.018,.019,.019,0xffb832,head,6,4,{glow:()=>.52});
    g.limb([q(.014,.497,-.664),q(.064,.526,-.615),q(.105,.529,-.491)],.029,.009,bone,head,
      {col1:0x8f4b30,flat:true,radial:6});
    for(let i=0;i<7;i++){
      const a=(i-3)*.41;
      g.shard(q(.064*Math.cos(a),.373+.082*Math.sin(a),-.307),
        q(.212*Math.cos(a),.381+.181*Math.sin(a),-.105+(i%2?.06:0)),.054,0x713629,root,
        {sides:5,col1:bone,belly:.56,flatX:.74});
    }
    for(let i=0;i<4;i++){
      const t=(i+.5)/4;
      g.shard(q(.023,.303,.313),q(t*.431,.362-t*.122,1.086-.304*t*t),.084,
        dusk,[3,4,.68],{sides:6,flatX:1.05,belly:.79,col1:i%2?bone:0xb45734});
    }
  }
}
