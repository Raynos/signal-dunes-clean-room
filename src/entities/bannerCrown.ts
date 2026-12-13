// The captain wears the missing centre of his standard over his eyes.
// Dimensions are millimetres in the same rest frame as the portrait.
import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { bead, cord, ink, mix, panel, type Pin, type Sample, type V } from './tailor';
import { smoothstep } from '../core/math';

const { PI, sin, cos, abs, max } = Math;
const tau = PI * 2;
const bronze = 0x9b6033, brass = 0xc18b44, wire = 0xefd18a;
const age = 0x613c2c, iron = 0x403c40, shade = 0x221b24, enamel = 0x1b3c3f;
const pin = B.head;

function skullCap(m: MeshBuilder) {
  // One pressed rib between each pair of vertical seams. Deepen the
  // stamping just above the band and let it disappear up at the comb.
  const steps = [
    [1685, 80, 100, 4, shade], [1697, 94, 115, 3, age], [1711, 96, 115, 4, age],
    [1723, 94, 115, 5, iron], [1730, 93, 113, 6, 0x514951], [1757, 82, 101, 9, 0x48444a],
    [1781, 66, 84, 13, 0x353036], [1799, 44, 59, 18, iron], [1810, 25, 34, 21, bronze],
    [1819, 10, 13, 24, age], [1822, .6, .6, 24, shade],
  ];
  function shape(a: number, j: number, offset: number): Sample {
    const [y, w, d, z, c] = steps[j];
    const flute = (.5 + .5 * cos(12 * a)) ** 3, high = max(0, cos(a));
    const arc = sin(j * PI / 10), raised = offset + arc * (7 * flute + .62 * sin(31 * a));
    return { p: [sin(a) * (w + raised), y - 16 * (1-high) * (1-j/10), z-cos(a)*(d+raised)],
      pin, col: ink(c, enamel, .27*(1-flute)), finish: 6, light: .74 + .42*flute };
  }
  panel(m,72,steps.length-1,(u,_,_i,j)=>shape(u*tau,j,0),true);
  for(let i=0;i<12;i++) {
    const centre=i*tau/12;
    panel(m,4,6,(u,v,k,j)=>{
      const q=shape(centre+(u-.5)*(.078+.094*v),j+2,2.9+1.7*sin(PI*u));
      q.col=[age,brass,k%2?brass:bronze,wire,age][k];
      q.light=.83+.13*cos(i*3+j*.4);
      return q;
    });
  }
  // Shadow beneath the visor. The outer edge rises to leave both brows
  // free, the side ends overlap the hinge on the two cheek guards.
  const rows = [
    [1689, 78, 94, shade], [1689, 96, 122, shade], [1691, 103, 131, age],
    [1694, 105, 135, wire], [1697, 105, 134, brass], [1701, 104, 128, age],
    [1703, 102, 126, shade], [1706, 103, 125, bronze], [1719, 103, 122, bronze],
    [1720, 101, 122, age], [1723, 104, 122, wire], [1726, 102, 120, brass],
    [1728, 98, 118, age], [1728, 91, 111, shade],
  ];
  const brow = (a:number, j:number, out=0):Sample => {
    const [h,x,z,col]=rows[j];
    const lift=12*sin(2*a)**2-14*sin(a)**4-8*max(0,-cos(a));
    return {p:[(x+out)*sin(a),h+lift,3-(z+out)*cos(a)],pin,col,finish:6};
  };
  panel(m,48,rows.length-1,(u,_,i,j)=>brow(tau*u,j),true);
  for (let i=1;i<24;i++) {
    const a=tau*i/24;
    const p=brow(a,7,2).p;
    bead(m,[p[0],p[1]+5,p[2]],[3.9,3.8,3.9],i%3?brass:wire,pin,6,4);
  }
  // Four hammered faces on each side of a hollow lozenge.
  const ring=[[-24,1716],[0,1755],[24,1716],[0,1686]];
  const scale=[1.11,1,.81,.71,.58,.55];
  panel(m,4,5,(_u,_v,i,j)=>{
    const [x,y]=ring[i];
    const h=1716+(y-1716)*scale[j];
    return {p:[x*scale[j],h,-130+Math.max(0,h-1727)*.53+[7,0,-5,-4,0,7][j]],pin,
      col:[age,bronze,wire,brass,age,shade][j],finish:6};
  },true,true);
}

function plume(m: MeshBuilder) {
  // A bound fan of dyed hair swept over the nape. Long tips on the
  // rider's left, two short cream ends visible through the turn.
  const tie:V=[-5,1814,21];
  bead(m,tie,[26,18,32],bronze,pin,12,5);
  for(let j=0;j<3;j++){
    const y=1818+j*7;
    cord(m,[[-6,y,23+j*2,20-j],[-6,y+5,24+j*2,19-j]],j===1?age:brass,pin,10,6);
  }
  const strands=15;
  for(let k=0;k<strands;k++){
    const s=2*k/(strands-1)-1;
    const bias=cos(5*k+.2), fan=sin(k*12.3);
    const length=1-.11*abs(s)+.091*bias;
    const low=ink(0x471524,0x721829,.5+.47*s);
    const high=k===3||k===11?0xf2bc79:ink(0xc34121,0x851529,.5+.46*fan);
    const axis=(t:number):V=>[
      -6-71*t*t+sin(PI*t)*11*bias+s*(13+64*t),
      1828+76*sin(PI*t)-57*t*t+fan*t*26-48*t*abs(s),
      23+length*(29*t+189*t*t)+bias*8*t,
    ];
    panel(m,6,10,(u,v)=>{
      const p=axis(v), a=u*tau, spread=sin(PI*(.06+.94*v))**.7;
      const radius=spread*(15+6*bias)+.28;
      const turn=PI*(v-.11);
      p[0]+=cos(a)*radius;
      p[1]+=sin(a)*sin(turn)*radius*.57;
      p[2]-=sin(a)*cos(turn)*radius*.57;
      return {p,pin,col:ink(low,high,smoothstep(.02,.72,v)),finish:0,
        light:.72+.32*cos(a-.68)+.081*cos(k*13+v*4)};
    },true,true);
  }
}

function cheek(m: MeshBuilder, s: number) {
  // A leather hanging leaf with three overlapping flanges and an
  // embossed ear disc. The open edge follows the back of the jaw.
  const at = (u:number,t:number,h=0):V => {
    const a=.785+1.27*u-.17*t, lift=51*t*(u-.72)**2;
    return [s*(102+11*t+h)*sin(a),1694-113*t+lift,5-(114+6*t+h)*cos(a)+31*t];
  };
  panel(m,12,6,(u,t)=>({p:at(u,t),col:0x48291e,pin,finish:1}),false,s>0);
  for(let row=0;row<3;row++){
    panel(m,13,5,(u,_,i,j)=>{
      const t=.87-.285*row+[.12,.1,.074,.01,-.19,-.276][j]+.088*sin(PI*u);
      const x=[5,12,14,12,8,4][j];
      const c=(i===0||i===13)?age:[shade,wire,bronze,iron,0x594842,age][j];
      return {p:at(.014+.972*u,t,x),col:c,pin,finish:6,light:.84+.12*cos(11*u)};
    },false,s<0);
  }
  for (const [offset,r,c] of [[100,27,age],[106,23,brass],[111,17,shade],[113,13,enamel],[119,6,wire]]) {
    bead(m,[s*offset,1672,-8],[5.7,r,r],c,pin,10,5);
  }
}

function faceWrap(m:MeshBuilder,o:Outfit) {
  const c=o.colors.scarf, dark=ink(c,0x211323,.65), pale=ink(c,0xeb8650,.46);
  // The cloth rides over the nose, drops beneath the cheekbones, then
  // tucks behind the cheek plates. Lower layers follow the shoulders.
  const rows = [
    [1463,119,112,dark],[1476,142,132,dark],[1482,149,145,c],[1486,150,146,pale],
    [1493,146,143,c],[1509,140,138,dark],[1511,143,139,c],[1519,149,144,pale],
    [1531,143,139,c],[1545,126,126,dark],[1547,133,130,c],[1552,135,129,pale],
    [1564,120,119,c],[1576,109,113,dark],[1580,107,114,dark],[1588,106,122,pale],
    [1595,102,118,c],[1606,99,116,c],[1611,96,113,dark],[1619,94,115,c],
    [1628,91,116,c],[1630,90,118,pale],[1633,90,120,dark],[1633,85,112,shade],
  ];
  const fit=(a:number,j:number,h:number):Sample=>{
    const [y,w,l,col]=rows[j], x=sin(a), f=cos(a);
    const front=max(0,f), bridge=front**24, veil=smoothstep(12,21,j);
    const tuck=8*sin(2*a-j*.32)+4*cos(4*a+j*.42)-6*front;
    const line=mix(tuck,13*bridge-8*sin(a)**2+.75*sin(13*a),veil);
    const fold=(2.4*cos(8*a+j*.33)+1.6*sin(4*a-j*.24))*mix(1,.53,veil);
    const pin:Pin=y<1540?[B.chest,B.neck,smoothstep(1460,1538,y)]:
      [B.neck,B.head,smoothstep(1538,1607,y)];
    return {p:[x*(w+h+fold),y+line,3-f*(l+h+fold+14*bridge*veil)],pin,col,
      finish:0,light:.83+.082*fold+.14*front-.19*veil*abs(x)};
  };
  panel(m,40,rows.length-1,(u,_v,_i,j)=>fit(u*tau,j,0),true);
  for(const j of [8,20]){
    panel(m,48,2,(u,v,i,k)=>{
      const q=fit(2.5*(u-.5),j,2.4);
      q.p[1]+=4*v-2;
      q.col=k===1?i%5===0?0xa38045:0xe8ba79:dark;
      return q;
    });
  }
}

export function bannerCrown(m:MeshBuilder,o:Outfit) {
  for(const c of [bronze,brass,wire,age,iron,enamel])m.finish.set(c,6);
  // Crop the hair at the nape and leave clear space over the eye line.
  panel(m,24,6,(u,v)=>{
    const a=tau*u,f=cos(a),rise=1581+122*smoothstep(.08,.88,f);
    return {p:[78*sin(a),mix(rise,1748,v),9-98*f],pin,col:0x2d1d1d,
      light:.7+.29*cos(16*a+v*.5)};
  },true);
  faceWrap(m,o);
  skullCap(m);
  for (const s of [-1,1])cheek(m,s);
  plume(m);
}
