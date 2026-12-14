import * as THREE from 'three';
import { Batch, M, S, tubeGeo } from './kit';

const wood = { surf:S.WOOD, ground:null, color:0x704429, color2:0xa07146 };
const iron = { surf:S.METAL, ground:null, color:0x443631, color2:0x8f6548 };
const hemp = { surf:S.WOOD, color:0xc8a365, color2:0xe5bd83, close:true, ground:null };

// One set of plank coordinates for every size. The grain follows the
// sawn board on both the lid and the walls, even on a leaning cart.
function slats() {
  const g = new THREE.BoxGeometry(.962,.776,.962);
  g.translate(0,.404,0);
  const uv = g.getAttribute('uv'), p = g.getAttribute('position'), n = g.getAttribute('normal');
  for(let i=0;i<p.count;i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const end = n.getY(i);
    const u = end ? z : y - .404;
    const v = Math.abs(n.getX(i)) > .5 ? z : x;
    uv.setXY(i, (end ? 2050 : 2048) + u, v);
  }
  return g;
}
const boards = slats();

export function cargoCase(b:Batch,x:number,y:number,z:number,s:number,yaw:number) {
  // Preserve the original single tint roll and the .84 s stacking height.
  const accent = Math.sin(13*x + 7*z + 37*yaw) > 0 ? 0x276566 : 0x8d3f27;
  b.frame(x,y,z,yaw,()=>{
    b.add(boards,M(0,0,0,0,0,0,s),{...wood,color:0x75432b,color2:0xb07b4e,tint:.18,ao:.32});
    for(const h of [.0,.68]) b.box(0,s*h,0,s,.105*s,s,{...wood,ao:.44});
    for(const side of [-1,1]) {
      const dx = side*.34*s;
      // The leather turns over the lid and ends in a copper fastener.
      b.box(dx,.019*s,0,.09*s,.784*s,1.012*s,{...iron,color:0x4c2f24,color2:accent});
      for(const face of [-1,1]) {
        b.box(dx,.60*s,.512*s*face,.113*s,.156*s,.018*s,{...iron,close:true});
        b.box(dx,.674*s,.523*s*face,.043*s,.043*s,.012*s,{...iron,close:true,color:0xe2b76c});
      }
      // A pull made of slack rope, not a rigid ring.
      const cord = Array.from({length:10},(_,i)=>{
        const t=i/9, bow=Math.sin(Math.PI*t);
        return new THREE.Vector3(side*(.47+.105*bow)*s,(.61-.127*bow)*s,(t-.5)*.43*s);
      });
      const loop=tubeGeo(cord,.019*s,5,{caps:false});
      b.add(loop,null,hemp);
      loop.dispose();
    }
    // A narrow lid rail each side. The next load rests on both.
    for(const dz of [-.38,.38])
      b.box(0,.791*s,dz*s,1.015*s,.049*s,.081*s,{...wood,color:0x795337,color2:0xb6874f});
  });
}
