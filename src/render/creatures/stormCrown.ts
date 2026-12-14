// A lightning strike has fused a hollow, crooked fork around the brow.
// On the left, the return stroke broke off just above the second collar.
import { Geo, R, hash, mixc, type V3, type Skin } from './beastKit';

const coke=0x252231, plum=0x4d3e55, stone=0x726478;
const copper=0xc17e43, rim=0xf0c489, crust=0xefe3bc, blue=0x2e7074;
export type Splinter=(a:V3,b:V3,r:number,bone:Skin,heat?:number,flat?:number)=>void;

// Cut a scale with a ridge down the centre. Its thick shaded back can
// turn into the light when the shoulder rises or the mask turns.
export function scale(g:Geo, bone:Skin, a:V3, b:V3, w:number, thick:number, color:number, chip:number, yaw=0){
  const at=(k:number):V3=>[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k,a[2]+(b[2]-a[2])*k];
  g.tube([
    R(a,w*.33,thick*.48,coke,bone),
    R(at(.27),w,thick,color,bone),
    R(at(chip),w*.76,thick*.76,color,bone),
    R(at(chip+.067),w*.69,thick*.72,mixc(color,rim,.67),bone),
    R(b,w*.061,thick*.19,stone,bone)
  ],{radial:6,flat:true,cap0:.16,cap1:.17,side:[Math.sin(yaw),Math.cos(yaw),.027],
    shade:(j,t)=>.87+.18*Math.sin(2*t+.57)+.16*hash(chip*567.1+t+j),
    disp:(j,t)=>[w*.05*Math.cos(t+j*.41),w*.075*Math.sin(t*3+j*.42),thick*.14*Math.sin(t+j)]});
}

export function splitCrown(g:Geo, head:number, tooth:Splinter) {
  const at=(x:number,y:number,z:number):V3=>[x,y,z];
  // Two halves of a stone mask. The small crest catches the rim light
  // separately from the slit and from the ore channels in the jaw.
  scale(g,head,at(0,2.82,-.32),at(0,2.485,-.571),.136,.109,plum,.62,1.57);
  tooth([0,2.995,-.366],[0,2.666,-.629],.071,head,0,.74);
  tooth([0,2.93,-.42],[0,2.76,-.637],.026,head,.43,.74);
  for(const s of [-1,1]) {
    const p=(x:number,y:number,z:number):V3=>[s*x,y,z];
    const broken=s<0;
    const path=[
      p(.078,2.85,-.132),p(.214,3.024,-.203),p(.408,3.137,-.189),
      p(.554,3.311,-.133),p(.598,3.476,-.051),p(.542,3.683,.041),
      p(.428,3.78,.105),p(.293,3.936,.168),
    ];
    const widths=[.118,.187,.169,.136,.117,.091,.061,.013];
    if(broken){
      path.length=6;
      path[4]=p(.621,3.527,-.047);
      path[5]=p(.605,3.613,-.04);
      widths[5]=.084;
    }
    // Glass forms on the sheltered inner wall. Leave real sky between
    // the forks. A puncture in the broken end has a black throat.
    g.tube(path.map((q,i)=>R(q,widths[i],widths[i]*.94,[coke,stone,plum,stone,plum,broken?rim:copper,rim,crust][i],head)),
      {side:[0,0,1],radial:9,flat:true,cap1:broken?-.1:.1,
        shade:(i,t)=>.88+.17*Math.sin(i*.39+t*3)+.12*Math.cos(t+1.67),
        disp:(i,t)=>[.009*Math.sin(t+i),.012*Math.cos(3*t+i),.009*Math.cos(2*t+i)]});
    for(let j=1;j<path.length-2;j++){
      const q=path[j], w=widths[j], next=path[j+1];
      const tip:V3=[q[0]+.39*(next[0]-q[0]),q[1]+.39*(next[1]-q[1]),q[2]+.39*(next[2]-q[2])];
      g.tube([R(q,w*1.08,w*1.13,coke,head),R(tip,w*1.04,w*1.08,j===3?rim:stone,head)],
        {side:[0,0,1],radial:9,cap0:-1,cap1:-1,flat:true});
      scale(g,head,[q[0],q[1],q[2]-w*.81],[next[0],next[1],next[2]-widths[j+1]],w*.37,w*.31,
        j===3?blue:copper,.61,1.27);
    }
    if(broken){
      g.tube([R(p(.618,3.548,-.051),.043,.04,coke,head),R(p(.605,3.613,-.04),.054,.053,blue,head),
        R(p(.605,3.614,-.04),.086,.082,rim,head)],{side:[0,0,1],radial:9,flat:true,cap0:.02,cap1:-1});
      tooth(p(.554,3.414,-.081),p(.523,3.693,-.126),.046,head,.21);
    }
    tooth(p(.317,3.096,-.149),p(.338,3.431,-.318),.097,head,.23);
    tooth(p(.462,3.208,-.159),p(.855,3.567,.048),.093,head,.105,.76);
    tooth(p(.552,3.277,-.054),p(.887,3.361,.133),.045,head,.081,.81);
    tooth(p(.105,2.96,-.114),p(.071,3.309,-.21),.079,head,.167);
    // The long eave shades the eye, leaving the slit visible at a distance.
    scale(g,head,p(.037,2.817,-.519),p(.459,2.978,-.453),.084,.092,stone,.63);
    scale(g,head,p(.023,2.763,-.529),p(.315,2.864,-.552),.024,.026,rim,.57);
    tooth(p(.023,2.703,-.574),p(.257,2.777,-.537),.036,head,1.1,.85);
    for(let k=0;k<3;k++) {
      const x=.112+k*.055;
      scale(g,head,p(x+.106,2.707+k*.02,-.431+k*.017),p(x-.046,2.47+k*.042,-.547+k*.035),
        .047,.063,k===0?copper:stone,.57+.052*k,.96);
    }
    g.rock(p(.312,2.796,-.357),.052,.087,.077,501+s,copper,head,{radial:7,col1:rim});
  }
}
