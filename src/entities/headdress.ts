import { B, MeshBuilder, type Outfit, r } from './humanoidKit';
import { bead, panel, cord, ink, mix, type Pin, type V } from './tailor';
import { hairUnderCap, residentCollar, residentHat } from './residentHats';
import { bannerCrown } from './bannerCrown';

const { cos, sin, PI, pow, max, min } = Math;
const clamp = (x: number) => max(0,min(1,x));

// The hood is a succession of open oval cuts swept from the turned lining
// around the forehead to the loose point on the back. The bottom edge rides
// the shoulders when the character turns to talk or ducks into a roll.
function hood(m: MeshBuilder, o: Outfit, hero: boolean) {
  const c = o.colors;
  const lining = ink(c.head,0x1f141f,.49);
  const edge = ink(c.trim,0xd6a867,.65);
  const high = ink(c.head,0x748bb0,.32);
  // distance, radius, top, drop, visor, offset, colour, occlusion
  const cuts = [
    [ 18, 76, 1758, 1515, 74, 0, lining, .41],
    [ -7, 84, 1768, 1510, 87, 0, lining, .48],
    [-35, 88, 1775, 1509, 79, 1, lining, .65],
    [-48, 92, 1779, 1508, 79, 2, high, .81],
    [-53, 94, 1780, 1506, 78, 3, c.head, 1],
    [-53, 97, 1784, 1504, 79, 3, high, 1.11],
    [-51,100, 1787, 1500, 80, 2, c.head, .81],
    [-45,101, 1788, 1499, 78, 1, lining, .89],
    [-39,102, 1790, 1498, 76, 0, high, .99],
    [-33,103, 1793, 1495, 76,-1, c.head, 1],
    [-25,105, 1797, 1491, 73,-2, c.head, 1],
    [-10,110, 1801, 1484, 63,-3, c.head, .94],
    [ 12,114, 1809, 1477, 57,-6, c.head, .93],
    [ 31,116, 1811, 1478, 44,-5, c.head, 1],
    [ 59,113, 1816, 1475, 28,-3, c.head, 1],
    [ 81,102, 1813, 1476, 14, 1, c.head, .97],
    [105, 86, 1791, 1480,  8, 3, c.head, .94],
    [122, 68, 1760, 1482,  2, 4, c.head, .93],
    [134, 51, 1704, 1485,  0, 6, c.head, .94],
    [147, 34, 1636, 1492,  0, 7, c.head, 1],
    [155,  1, 1560, 1556,  0, 6, c.head, .91],
  ];
  const n = hero ? 48 : 24;
  function point(a: number,j: number,extra = 0):V {
    const [d,w,top,bottom,brim,off] = cuts[j];
    const t = cos(a), s = sin(a);
    const folds = .89*sin(7*a + j*.22) + .45*sin(a*12-j*.35) + .28*cos(16*a+j*.28);
    const drape = clamp((-.1-t)*2.1);
    const flap = (3+6*drape)*folds*clamp(w/45);
    const x = off + s*(w + 11*drape + flap + extra);
    const crown = clamp((t-.21)*2.3)*clamp(j/6);
    const y = mix(bottom,top,.5+.5*t) + (flap+extra)*t-4*s+8*crown;
    const z = d - brim*pow(max(0,t),1.65) + drape*(max(0,j-7)*2.4-5+flap*.8);
    return [x,y,z];
  }
  const pin = (y:number):Pin => y>=1615 ? B.head : y>1545
    ? [B.neck,B.head,(y-1545)/70] : [B.chest,B.neck,clamp((y-1476)/69)];
  panel(m,n,cuts.length-1,(u,_,i,j)=>{
    const a = 2*PI*u, p = point(a,j);
    return {p,pin:pin(p[1]),col:cuts[j][6],light:cuts[j][7]*(.92+.11*sin(7*a+.22*j)+.035*sin(14*a+.5*j))};
  },true);
  // A tucked lining closes the negative space around the neck in profile.
  const inner=[0,13,14,15,16,17,18,19,20];
  panel(m,hero?28:16,inner.length-1,(u,_,i,j)=>{
    const p=point(2*PI*u,inner[j]);
    if(j) { p[0]*=.9; p[2]=p[2]*.93-1; p[1]=mix(1630,p[1],.94); }
    return {p,pin:pin(p[1]),col:lining,light:.5-.24*j/inner.length};
  },true,true);
  // Rolled selvage around the opening. Tiny couching stitches alternate
  // sides, with a longer hand repair on the right.
  for (const j of [4,8]) {
    const path:[number,number,number,number][]=[];
    for(let i=0;i<=n;i++){
      const a=2*PI*i/n, p=point(a,j,1);
      path.push([p[0],p[1],p[2]-1.5,j===4?1.9:1.15]);
    }
    cord(m,path,j===4?high:edge,i=>pin(path[i][1]),5,0);
  }
  if(hero) {
    for(let i=0;i<40;i++) {
      const a = (i/40)*2*PI;
      const repair = i>8&&i<14;
      const [x,y,z]=point(a,repair?9:7,1.8);
      const [u,v,w]=point(a+.047,repair?6:7,2.1);
      cord(m,[[x,y,z-.65,1],[u,v,w-.65,1]],repair?edge:high,pin(y),4,0);
    }
  }
}

function goggles(m:MeshBuilder,o:Outfit,hero:boolean) {
  const c=o.colors, leather=ink(c.leather,0x1b1113,.35);
  // Crossing leather band sits in the hood, above the field of view.
  cord(m,[[-83,1711,-46,10,3],[-64,1721,-79,11,5],[-31,1724,-98,11,6],
    [0,1725,-98,8,5],[31,1724,-98,11,6],[64,1721,-79,11,5],[83,1711,-46,10,4]],leather,B.head,7,1);
  for (const s of [-1,1]) {
    const layers = [
      [28,-79,leather],[28,-93,leather],[27,-99,0x945b31],[25,-103,c.metal],
      [22,-104,c.metal],[20,-104,0x32201c],[19,-102,0x122433],[17,-103,0x203f47],[9,-105,0x153539],[.24,-105.65,0x102b3c],
    ];
    const pin = B.head;
    panel(m,hero ? 26:14,layers.length-1,(u,_,i,j)=>{
      const [radius,z,col] = layers[j], a=u*2*PI, h=radius*cos(a);
      return {p:[s*(32+h),1727+radius*sin(a)*.86-h*.12,z+h*.31],col,pin,finish:j<2 ? 1 : j<6 ? 2:4};
    },true,s<0);
    for(const d of [-1,1]) bead(m,[s*57,1724+d*7,-93],[2.6,2.6,2.6],c.metal,pin,6,4);
  }
  cord(m,[[-8,1726,-106,3],[0,1731,-108,3],[8,1726,-106,3]],c.metal,B.head,7,2);
}

function headband(m: MeshBuilder,o: Outfit) {
  const c=o.colors,guard=o.head==='helm', big=o.head==='turban';
  const cloth=guard ? c.metal : c.head;
  const w=big?1.14:1;
  m.tube([
    r([0,1.694,.003],.079,.096,cloth,B.head),
    r([0,1.709,.002],.093*w,.116,cloth,B.head),
    r([0,1.73,.002],.096*w,.115*w,cloth,B.head),
    r([0,1.77,.004],.092*w,.112*w,cloth,B.head),
    r([0,1.803,.005],.07*w,.083*w,cloth,B.head),
    r([0,1.823,.006],.038,.046,cloth,B.head),
    r([0,guard?1.882:1.831,.006],.006,.008,cloth,B.head),
  ],{radial:20,cap0:-1,scale:(i,a)=>1+(guard?.019:.055)*cos((guard?8:5)*a+i*.51)});
  for(let i=0;i<(guard?2:4);i++) {
    const y=1.696+i*(guard?.012:.022), col=i===0 ? c.trim : cloth;
    m.tube([0,.003,.014,.021,.024].map((dy,j)=>{
      const f=1+.05*sin(j*.85)-.006*i*i;
      return r([0,y+dy,0],.092*w*f,.114*w*f,col,B.head);
    }),{radial:20,cap0:-1,cap1:-1,
      disp:(_,a)=>[0,cos(a)*(guard?.002:(i%2?.019:-.019))+.0095*sin(a),0],
      shade:(j,a)=>.71+.28*sin(j*.86)+.12*cos(a*5+i)});
  }
  if(guard){
    cord(m,[[0,1756,-107,9,4],[0,1714,-122,11,5],[0,1683,-119,8,4],[0,1649,-119,4,4]],c.metal,B.head,6);
  }
}

export function headdress(m: MeshBuilder,o: Outfit,hero:boolean) {
  const c=o.colors, hair=o.resident?.face.hair ?? (hero ? 0x26171b : o.seed%5===0 ? 0x514338 : 0x241918);
  const mixNeck=(y:number):Pin => y<1530?[B.chest,B.neck,clamp((y-1460)/70)]:[B.neck,B.head,clamp((y-1530)/70)];
  // Neck meets under the ear and leaves the throat visible.
  m.tube([
    r([0,1.45,0],.082,.06,c.skin,B.chest),
    r([0,1.498,.012],.065,.057,c.skin,B.neck,B.chest,.25),
    r([0,1.56,.012],.051,.055,c.skin,B.neck,B.head,.42),
    r([0,1.62,.014],.054,.056,c.skin,B.head),
  ],{radial:16,cap0:-1,shade:(i,a)=>.63+.15*cos(3*a)});
  if (o.captain) {
    bannerCrown(m,o);
    return;
  }
  if (o.resident && o.head !== 'hood') hairUnderCap(m,hair);
  else {
    // Hairline with a swept off-centre part. Both sides turn under the ear.
    m.tube([
      r([0,1.586,.047],.059,.042,hair,B.head),
      r([0,1.623,.04],.068,.07,hair,B.head),
      r([0,1.67,.022],.075,.09,hair,B.head),
      r([0,1.709,.009],.077,.096,hair,B.head),
      r([0,1.741,.002],.078,.101,hair,B.head),
      r([0,1.769,.003],.068,.083,hair,B.head),
      r([0,1.783,.005],.039,.047,hair,B.head),
    ],{radial:hero?38:20,cap0:-1,cap1:.13,
      disp:(i,a)=>[0,(i<4 ? [131,106,68,43][i]:0)*.001*clamp(-sin(a)*1.49)+.006*cos(2*a),0],
      shade:(i,a)=>.85+.24*sin(17*a+i*.65)});
    for(const s of [-1,1]){
      for(let i=0;i<(hero?5:2);i++){
        const d=i*4;
        cord(m,[[s*4+9,1742+d,-97+d,7,5],[s*25,1726+d,-93+d,10,7],[s*48,1716+d,-81+d,10,7],
          [s*60,1699+d,-65+d,9,6],[s*71,1673+d,-45+d,6,4],[s*70,1643+d,-35+d,1,.4]],
        ink(hair,0xa37650,(i%3)*.07),B.head,6);
      }
    }
  }

  if (o.head==='hood') hood(m,o,hero);
  else if (o.resident) residentHat(m,o);
  else headband(m,o);
  if(o.goggles) goggles(m,o,hero);
  if(o.resident) {
    residentCollar(m,o);
    return;
  }
  // Folded bias wraps. Offsetting the load from the knot makes the cowl
  // deeper behind than under the chin, even as the head rolls downward.
  const lo=ink(c.scarf,0x672712,.33), hi=ink(c.scarf,0xffda99,.22);
  const folds = [[1461,110,102,lo],[1470,138,133,lo],[1482,145,137,hi],
    [1492,142,136,c.scarf],[1497,131,125,lo],[1505,144,132,c.scarf],
    [1516,144,134,hi],[1529,132,123,c.scarf],[1531,124,113,lo],
    [1537,131,116,c.scarf],[1549,125,108,hi],[1561,110,94,c.scarf],[1565,83,80,lo],[1552,50,52,lo]];
  if (o.veil) {
    folds.splice(-2,2,[1570,100,100,lo],[1587,104,106,c.scarf],[1599,95,111,hi],
      [1606,91,110,lo],[1615,96,119,c.scarf],[1637,90,126,c.scarf],[1641,83,122,hi],[1638,69,90,lo]);
  }
  panel(m,hero?40:24,folds.length-1,(u,_,i,j)=>{
    const [y,w,l,col] = folds[j];
    const a=2*PI*u, t=sin(a), f=cos(a);
    const veil=o.veil && j>11;
    const wave = (1.8+1.5*t)*cos(a*6+j*.45)+1.7*sin(a*9-j*.22);
    const bend=veil ? -13+14*f : t*13*sin(.47*j)+10*cos(a+1.55)-max(0,f)*12+6*wave/4;
    return {p:[t*(w+wave),y+bend,2-f*(l+wave)],pin:mixNeck(y),col,light:.89+.09*wave};
  },true);
}
