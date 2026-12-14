import { R, type RigDef, type V3, type Skin } from './beastKit';
import { scale, type Splinter } from './stormCrown';
import type { StormSkin } from './stormglass';

const night=0x1b1727, slate=0x443954, silver=0x80758c, brass=0xb97943;
const sand=0xecd399, oxide=0x246568;

/** A hanging fist has three hooked knuckles and a separate thumb. Leave
 * the middle of the fork empty for the arc. Fold toward the palm (+z). */
export function stoneClaw(g:StormSkin,rig:RigDef,s:number,fist:number,chip:Splinter){
  const tag=s<0?'l':'r';
  const at=(x:number,y:number,z:number):V3=>[x*s,y,z];
  // Return channels laid like dark feathers over the outside of the arm.
  // A long broken tine leans out past the elbow, clear of the shoulder.
  for(let i=0;i<5;i++){
    const a=(i-2)*.7, x=Math.cos(a),z=Math.sin(a);
    const end=at(1.167+.452*x,[1.521,1.934,1.784,2.053,1.585][i]-.032*s,-.028+.473*z);
    const root=at(1.013+.204*x,.737,-.067+.217*z);
    chip(root,end,i===2?.212:.149,fist,i%2?.126:0,.87);
    scale(g,fist,at(1.018+.226*x,.793,-.093+.267*z),
      at(1.168+.441*x,1.36+.102*x,-.051+.5*z),.161,.109,i===2?oxide:slate,.72,1.41);
    if(i!==0) scale(g,fist,at(1.066+.187*x,.779,-.067+.251*z),
      at(1.162+.446*x,1.23-.051*z,-.055+.481*z),.042,.074,brass,.68,.88);
  }
  // Carved black beads around the throat of the conductor.
  for(let j=0;j<2;j++){
    const x=j?.823:1.31;
    scale(g,fist,at(x,1.454,-.204),at(x,1.004,-.439),.107,.093,slate,.6,1.3);
    scale(g,fist,at(x,1.252,-.351),at(1.09+(j?-.077:.077),.967,-.487),.049,.064,brass,.68,1.44);
  }
  for(let j=0;j<3;j++){
    const x=.836+.206*j, y=.869-.05*(j%2), z=-.247-.039*(j%2);
    const base=at(x,y,z);
    const bone=rig.bone('grip_'+tag+j,fist,base);
    g.circuit(bone,3);
    const delta=(j-1)*.061;
    const bend=at(x+delta,y-.291,z-.043);
    const reach=j===1?.296:j===2?.208:.224;
    g.tube([
      R(at(x,y+.14,z+.062),.08,.099,night,bone),
      R(base,.124,.133,slate,bone,0,3.36),
      R(at(x+delta*.6,y-.119,z-.04),.116,.136,silver,bone),
      R(at(x+delta,y-.197,z-.045),.113,.128,brass,bone),
      R(at(x+delta,y-.228,z-.045),.12,.123,sand,bone),
      R(bend,.084,.101,night,bone)
    ],{side:[1,0,0],radial:7,flat:true,cap0:.12,cap1:.23});
    scale(g,bone,at(x,y+.055,z-.081),at(x+delta,y-.177,z-.199),.086,.049,slate,.52,1.53);
    g.tube([
      R(at(x+delta,y-.245,z-.041),.079,.089,night,bone),
      R(at(x+delta,y-.312,z-.028),.114,.124,slate,bone),
      R(at(x+delta,y-.345-reach*.48,z+.047),.093,.097,silver,bone),
      R(at(x+delta,y-.33-reach*.82,z+.134),.061,.078,sand,bone),
      R(at(x+delta*.86,y-.296-reach,z+.264),.016,.016,night,bone)
    ],{side:[1,0,0],radial:7,flat:true,cap0:.18,cap1:.36});
    chip(at(x+delta,y-.26,z-.103),at(x+delta,y-.352-reach*.63,z-.021),.058,bone,.08,.69);
  }
  const thumb=rig.bone('grip_'+tag+3,fist,at(.802,1.101,-.089));
  g.circuit(thumb,3);
  g.tube([
    R(at(.893,1.153,-.109),.107,.147,night,thumb),
    R(at(.684,.993,-.076),.173,.156,slate,thumb),
    R(at(.574,.791,-.005),.158,.134,brass,thumb),
    R(at(.581,.73,-.01),.124,.119,sand,thumb),
    R(at(.591,.674,-.028),.103,.122,night,thumb),
    R(at(.647,.569,-.094),.126,.143,slate,thumb),
    R(at(.709,.492,-.194),.061,.074,silver,thumb),
    R(at(.799,.485,-.292),.026,.035,sand,thumb)
  ],{side:[0,0,1],radial:7,flat:true,cap0:.12,cap1:.24});
  chip(at(.628,.934,-.168),at(.572,.71,-.132),.06,thumb,.12);
}

export function mantle(g:StormSkin,s:number,cap:Skin,arm:number,knee:number,chip:Splinter){
  const p=(x:number,y:number,z:number):V3=>[s*x,y,z];
  // Three stepped layers. Dark upper roots, a seam of weathered ore
  // and a much thinner, warm lower edge breaking over each deltoid.
  for(let j=0;j<3;j++){
    const end=1.61-.105*j+(s<0?.033:0);
    const h=2.764-.161*j;
    scale(g,cap,p(.721,h-.137,-.299),p(end,h+.116,-.14),.164,.169,j===1?oxide:slate,.62+.043*j);
    scale(g,cap,p(.783,h-.181,-.426),p(end-.077,h+.02,-.209),.044,.059,j===0?sand:brass,.613);
    scale(g,arm,p(1.126,h-.24,-.156),p(1.278-.05*j,h-.529,-.165),.111,.129,slate,.71,.92);
  }
  for(let i=0;i<4;i++){
    const q=i*.262;
    chip(p(.826+q*.281,2.618,.051+q*.24),p(1.381-q*.48,3.19-.436*q+.19*(i%2),.1+q*1.04),.108,cap,.161);
    scale(g,cap,p(.614+q*.342,2.477,.283),p(1.376-q*.65,2.956-.15*q,.45+q*.58),.094,.139,silver,.61,.83);
  }
  // Knee guards sit clear of the toe bevel at full flexion.
  scale(g,knee,p(.418,.494,-.209),p(.52,.988,-.291),.176,.118,slate,.57,1.55);
  scale(g,knee,p(.416,.59,-.283),p(.483,.887,-.315),.061,.079,brass,.57,1.64);
  for(const d of [-1,1]){
    scale(g,knee,p(.416+d*.079,.458,-.195),p(.452+d*.289,.72,-.246),.099,.087,slate,.63,1.36);
  }
}
