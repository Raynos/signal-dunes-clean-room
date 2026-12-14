// Three field signs. Each piece is one local batch, shared across
// repeated crossings. Allocate only when a courier comes into sight.
import { IcosahedronGeometry, TorusGeometry } from 'three';
import type { CollectibleDef } from '../../quests/types';
import { Batch, S, M, makePropMaterial } from './kit';
import { loomPanel } from './shelter';

const brass={surf:S.METAL,color:0xaf6831,color2:0xffcf78};
const salt={surf:S.STONE,color:0x736353,color2:0xc7a471};
const blue={surf:S.STONE,color:0x18343b,color2:0x2e756b};
const pitch={surf:S.WOOD,color:0x341e1d,color2:0x6e3420};
const light={surf:S.GLASS,color:0x49dcc5,color2:0xdefdf1,glow:.33};
const copper={...brass,color:0x6a261a,color2:0xc98137};

function ring(b:Batch,x:number,y:number,z:number,r:number,side=0){
  const g=new TorusGeometry(r,.021,6,22);
  b.add(g,M(x,y,z,side),brass);
  g.dispose();
}

function cache(b:Batch,tier:number){
  // A corner just above the sand. A broken seal and two frayed strips
  // are caught through the lifting ring, still pulling in the wind.
  for(let j=0;j<6;j++){
    const x=(j-2.5)*.159;
    b.box(x,-.32,.033*j,.154,.512+.042*x,.628,{...pitch,rz:.047});
  }
  for(const s of [-1,1]){
    b.box(.29*s,.167,.083,.08,.081,.724,brass);
    for(let j=-1;j<=1;j++)b.cyl(.29*s,.24,.081+.24*j,.017,.024,.037,{...copper,seg:6});
  }
  b.box(0,.218,.14,.306,.082,.221,blue);
  b.box(0,.274,.14,.108,.136,.056,copper);
  ring(b,0,.457,.14,.152,.22);
  for(let j=0;j<tier;j++)b.cyl((j-.5*(tier-1))*.102,.288,.205,.031,.027,.036,{...brass,seg:6});
  for(const s of [-1,1]){
    const strip=loomPanel(6,21,(u,t)=>{
      const q=u-.5;
      const fray=t**8*(.091*Math.sin(19*u)-.139*(1-Math.abs(q)*2));
      return [.044*s+(.87+.13*s)*t+.068*Math.sin(9*t)+fray,
        .584+.38*Math.sin(2.79*t)+.074*Math.sin(8*t+s)+.156*q-.18*t,
        .135-.409*t+.112*s*t+.034*Math.cos(12*t+u)];
    });
    b.add(strip,null,{color:s<0?0xae3515:0xf9b13f,surf:S.FLY,double:true,
      sway:x=>.48*Math.min(1,Math.abs(x))});
    strip.dispose();
  }
  b.cyl(.03,.53,.14,.058,.063,.108,{...copper,seg:8});
}

function tablet(b:Batch,n:number){
  b.box(0,-.22,0,.88,1.31,.291,{...salt,taper:.11});
  b.box(0,1.07,0,.73,.169,.239,{...blue,taper:.36});
  for(const s of [-1,1]){
    b.box(0,.161,.144*s,.647,.819,.057,{...blue,taper:.068});
    ring(b,0,.689,.184*s,.194);
    ring(b,0,.689,.186*s,.116);
    b.cyl(0,.689,s*.194,.058,.041,.062,{...light,rx:s*Math.PI*.5,seg:6});
    for(let j=0;j<9;j++){
      const h=.088+(1+Math.sin(2.46*j+n))*.064;
      b.box((j-4)*.061,.343-h*.5,.196*s,.024,h,.027,j%3===0?brass:salt);
    }
    b.box(0,.207,.193*s,.521,.022,.022,brass);
  }
  b.cyl(0,-.26,0,.514,.661,.38,{...salt,seg:8});
}

function shard(b:Batch){
  for(let j=0;j<5;j++){
    const a=j*1.25664;
    b.frame(0,0,0,a,()=>{
      b.cyl(.168,-.15,0,.053,.15,.539,{...blue,rz:-.22,seg:5});
      b.cyl(.226,.328,0,.004,.07,.194,{...brass,rz:-.585,seg:5});
    });
  }
  b.cyl(0,.099,0,.075,.157,.436,{...brass,seg:6});
  for(const y of [.56,.995])ring(b,0,y,0,.072,Math.PI*.5);
  b.cyl(0,.561,0,.129,.018,.214,{...light,seg:5});
  b.cyl(0,.775,0,.001,.129,.284,{...light,seg:5});
  for(const s of [-1,1]){
    b.beam(.056*s,.402,0,.217*s,.756,0,.032,brass);
    b.beam(.217*s,.756,0,.109*s,1.116,0,.022,brass);
  }
}

export function findModel(d:CollectibleDef){
  const b=new Batch(526+37*Number(d.id.slice(-2)));
  const stone=new IcosahedronGeometry(1,0);
  for(let i=0;i<13;i++){
    const a=i*2.4, r=.38+.067*(i%7),size=.038+.029*(i%3);
    b.add(stone,M(r*Math.sin(a),-.029,r*Math.cos(a),a,.23,.09,[size*1.73,size,size]),i%4?pitch:salt);
  }
  stone.dispose();
  if(d.kind==='cache')cache(b,d.tier??1);
  else if(d.kind==='shard')shard(b);
  else tablet(b,Number(d.ref));
  return b.build(makePropMaterial(),d.id);
}
