// One skull and a fitted set of features. All dimensions below are in mm.
// Section = height, temple half-width, facial plane, back of skull.
// Narrow sampling at the philtrum, alae and orbital ridge matters far more
// than another ring of points on the back of the head.
import { B, MeshBuilder, type Outfit } from './humanoidKit';
import { bead, panel, cord, ink, mix, type Pin, type V } from './tailor';

const skull = [
  [1562, 3, -70, -58], [1564, 14, -82, -44], [1568, 23, -89, -34],
  [1574, 32, -92, -21], [1580, 38, -91, -7], [1586, 44, -89, 3],
  [1592, 49, -91, 15], [1597, 53, -93, 25], [1601, 55, -94, 35],
  [1606, 57, -95, 42], [1611, 58, -95, 47], [1616, 60, -94, 54],
  [1620, 61, -93, 60], [1624, 62, -92, 65], [1628, 63, -91, 70],
  [1633, 65, -90, 75], [1640, 68, -90, 82], [1646, 70, -89, 88],
  [1653, 71, -89, 91], [1661, 71, -90, 94], [1667, 71, -91, 96],
  [1673, 71, -92, 98], [1680, 72, -93, 100], [1686, 73, -94, 100],
  [1694, 74, -93, 101], [1705, 75, -92, 100], [1716, 75, -90, 98],
  [1732, 73, -85, 94], [1746, 68, -76, 88], [1760, 60, -64, 78],
  [1774, 47, -48, 66], [1784, 31, -31, 50], [1790, 4, 3, 11],
];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
function oval(x: number, y: number, a: number, b: number, w: number, h: number) {
  return Math.exp(-(((x-a)/w)**2 + ((y-b)/h)**2));
}
function sample(y: number, i: number) {
  let k = 1;
  while (k < skull.length - 1 && skull[k][0] < y) k++;
  const a = skull[k - 1], b = skull[k];
  return mix(a[i], b[i], clamp((y-a[0])/(b[0]-a[0])));
}

function face(o: Outfit, hero: boolean) {
  const fit = o.captain ?? o.resident?.face;
  const strong = clamp((o.build - .98)*7 + (!hero && o.seed%3 === 0 ? .32 : 0));
  const jaw = (y: number) => 1 + (.17 * strong - .018 + (fit?.jaw ?? 0)) * clamp((1665-y)/62);
  const nose = fit?.nose ?? (hero ? 1 : 1 + .11 * Math.sin(3.1 * o.seed + 1) + .18 * strong);
  const shape = (y: number) => sample(y, 1) * (jaw(y) + (fit?.cheeks ?? 0) * oval(0,y,0,1642,1,19));
  function front(x: number, y: number) {
    const a = Math.abs(x);
    const u = a / shape(y);
    const flat = .45 - strong * .07 + .21 * clamp((1625-y)/48);
    const plane = sample(y,2);
    const z = plane + (sample(y,3)-plane)*.5 * (1 - Math.pow(clamp(1-u**2.5),flat));
    const socket = 7.2*oval(a,y,32,1666,20,12);
    const cheek = (7.8+(fit?.cheeks ?? 0)*13)*oval(a,y,42,1645,24,18) + 3*oval(a,y,27,1637,19,23);
    const line = (2.2+(fit?.weathering ?? 0)*3.6)*oval(a,y,23-(y-1608)*.24,1615,5,15);
    const brow = (4.4+strong*2)*oval(a,y,27,1684,24,10);
    const bridge = 14*oval(a,y,0,1647,9+strong*3,28) + 3.6*oval(a,y,0,1676,12,14);
    const tip = 14.2*oval(a,y,0,1631,11,9.1) + 4.5*oval(a,y,0,1624,4,4);
    const wing = 10.2*oval(a,y,12,1627,6,6) - 3.5*oval(a,y,9,1622,3.7,3.1);
    const lip = 2.5*oval(a,y,6,1612,4,11) + 2.1*oval(a,y,0,1598,22,10) - 1.4*oval(a,y,1,1615,3,7);
    return z + clamp((1-u)*6) * (socket + line - cheek - brow - nose*(bridge + wing + tip) - lip);
  }
  return { front, shape, strong, nose };
}

export function portrait(m: MeshBuilder, o: Outfit, hero: boolean) {
  const { front, shape, strong, nose } = face(o, hero);
  const fit = o.captain ?? o.resident?.face;
  const C = o.colors, skin = C.skin;
  const hair = fit?.hair ?? (hero ? 0x28191b : o.seed%5 === 0 ? 0x514338 : 0x241918);
  const lip = ink(skin,0x9d3937,hero ? .72 : .49);
  const dark = ink(lip,0x36171a,.63);
  const chinHair = (x: number, y: number) => {
    const side = Math.abs(x), saw = Math.sin(x*1.34+y*.42)*1.06;
    const line = 1589+47*(side/65)**2 + saw;
    const middle = clamp((line-y)/8)*clamp((y-1563)/11);
    return middle*clamp((shape(y)-side+1)/6);
  };
  const rows = hero || fit ? skull : skull.filter((_,i) => i%2 === 0 || i === 13 || i === 19);
  const frontSteps = hero || o.captain ? 48 : fit ? 36 : 28, backSteps = hero ? 16 : 12;
  panel(m,frontSteps+backSteps,rows.length-1,(_u,_v,i,j) => {
    const [y,,z0,z1] = rows[j], w = shape(y);
    const back = i > frontSteps;
    const k = (i / frontSteps - .5)*2;
    const a = (i-frontSteps) * Math.PI / backSteps;
    const x = w * (back ? Math.cos(a) : Math.sign(k)*Math.pow(Math.abs(k),1.28));
    const z = back ? (z0+z1)*.5 + (z1-z0)*.5*Math.sin(a) : front(x,y);
    const ax = Math.abs(x);
    const cheek = oval(ax,y,40,1640,24,18), lids = oval(ax,y,35,1667,24,14);
    const blush = cheek*(.38-(fit?.weathering ?? 0)*.13) + .21*oval(ax,y,0,1633,15,12);
    let col = back ? skin : ink(ink(skin,0xc45c49,blush),0x6c3530,lids*.35);
    if (fit?.beard && !back) col = ink(col,hair,chinHair(x,y)*(fit.beard === 'trimmed' ? .73 : .39));
    const seal = clamp((1599-y)/11) * clamp((-z-10)/35);
    const crease = (fit?.weathering ?? 0)*(.22*oval(ax,y,48,1656,14,6)
      +.13*oval(ax,y,27,1702+ax*.08,25,2.5)+.09*oval(ax,y,21,1712,31,2.8));
    const shadow = .28*lids+.42*oval(ax,y,4,1621,15,5)+.22*oval(ax,y,5,1587,17,4)+crease;
    let lum = back ? .76 : (1.08 - shadow)*(1-.22*clamp((y-1682)/52))*(1-.18*clamp((ax-48)/20));
    if (o.captain && !back) {
      // Occlusion from the low brass rim, gaunt planes beneath it and
      // worn kohl still in the crease. Let the lit cheek roll into both.
      const brow=clamp((y-1655)/39), side=clamp((ax-39)/26);
      lum*=(1-.52*brow)*(1-.31*side)*(1-.27*clamp((1647-y)/18));
      const soot=.51*oval(ax,y,31,1669,22,8)+.32*oval(ax,y,47,1664,15,5);
      col=ink(col,0x381d26,soot);
    }
    return { p:[x,y,z], pin:[B.head,B.jaw,seal], col, light:lum, finish:3 };
  },true);
  for (const s of [-1,1]) {
    const x = 9*s, y = 1623;
    bead(m,[x,y,front(x,y)-1.2*nose],[3.4,1.25,2.25],ink(dark,skin,.18),B.head,7,4);
    // The entering sweep of the lobe and the higher shell are different curves.
    bead(m,[s*71,1651,-4],[10.6,27,14],skin,B.head,9,6);
    bead(m,[s*75,1650,-12],[5,16,5],ink(skin,0x653331,.55),B.head,7,5);
    cord(m,[[s*70,1632,-10,2],[s*78,1648,-15,4],[s*79,1667,-12,3.6],
      [s*76,1673,-10,3.4],[s*68,1668,-15,2]],skin,B.head,6,3);

    const blink = s < 0 ? B.lidL : B.lidR;
    const gaze = s < 0 ? B.irisL : B.irisR;
    const brow = s < 0 ? B.browL : B.browR;
    const eyeX = 32.3, half = hero ? 17.4 : 16.6;
    // The sclera and its two skin margins meet on the same boundary. Each
    // lid has a fixed outer rim and follows the closing arc only at the lash.
    const line = (u: number) => 1664.9 + 2*u + s*.38;
    const curve = (u:number) => Math.pow(clamp(1-u*u),.78);
    const eye = (u:number, v:number): V => {
      const x = s * (eyeX + u*half);
      const y = line(u) + curve(u)*v*(v<0 ? 4.2 : 5.8)*(fit?.eyes ?? 1);
      const z = front(x,y) - 1.7 - (5.9-2*v*v)*curve(u);
      return [x,y,z];
    };
    const n = hero || o.captain ? 16 : 10;
    panel(m,n,4,(u,v) => ({p:eye(u*2-1,v*2-1),col:o.captain?0xb59b89:fit ? 0xcdbaa4 : 0xdcc5ab,pin:blink,finish:5,
      light:(1-.38*v*v)*(.78+.17*Math.sin(u*Math.PI))*(o.captain?.86-.35*v:1)}),false,s<0);
    for (const dir of [-1,1]) {
      panel(m,n,3,(u,v,_,j) => {
        const q=u*2-1, [x,y0,z0]=eye(q,dir);
        const y = y0 + dir*v*(3.7 + 6*curve(q));
        const z = mix(z0 - .6, front(x,y) + .8, v) - Math.sin(Math.PI*v)*1.55;
        const col = ink(skin,dir>0 ? 0x603329 : 0x77352e,j===0 ? .64 : j===1 ? .28 : .08);
        const light=o.captain ? (dir>0?.43:.82)-.12*curve(q) : dir>0 ? .82 : 1;
        return { p:[x,y,z],col,light,pin:[blink,B.head,v],finish:3 };
      },false,dir*s<0);
      const r = (dir>0 ? 1.05 : .44)*(fit ? .78 : 1);
      const edge: [number,number,number,number][] = [];
      for (let i=0;i<=n;i++) {
        const q = 2*i/n-1, [x,y,z] = eye(q,dir);
        edge.push([x,y+dir*.4,z-1.2,r*(.32+.7*curve(q)+.42*(q+1))]);
      }
      if (dir>0) {
        const [x,y,z]=eye(1,1);
        edge.push([x+s*4.5,y+2,z+.55,.12]);
      }
      const lash = fit ? ink(skin,0x21191b,dir>0 ? .86 : .46) : dir>0 ? 0x1e1214 : 0x462626;
      cord(m,edge,lash,blink,4,0);
    }
    // Iris on the cornea, inside the real lid margins. Dark limbic ring
    // and pupil surround a band of local honey / umber pigment.
    const irisColors = [0x130f12,0x151116,fit?.iris ?? 0x553629,
      fit ? ink(fit.iris,0xb98454,.27) : hero ? 0x895f3a : 0x684436,0x38231c,0x1b1517];
    const radii=[.04,.49,.57,.78,.91,1];
    panel(m,hero||o.captain?20:12,5,(u,v,_,j)=>{
      const t = u*Math.PI*2, h = Math.cos(t)*radii[j], k = Math.sin(t)*radii[j];
      const [x,y,z] = eye(h*(o.captain?.376:.413),k*.99);
      return { p:[x,y,z-1.44+v*.43],col:irisColors[j],pin:gaze,finish:5,
        light:(1-.26*k)*(1+.15*Math.sin(t*9)) };
    },true,s>0);
    if (o.captain) {
      // One small upper glint on the moving cornea, two creases at the
      // outside corner and a pale interruption in the right brow.
      const [x,y,z]=eye(-s*.119,.43);
      const glow=0xc5b693;
      m.finish.set(glow,5);
      bead(m,[x,y,z-1.52],[.68,.56,.28],glow,gaze,7,4);
      for(const dir of [-1,1]){
        const ridge:[number,number,number,number][]=[];
        for(let k=0;k<9;k++){
          const t=k/8;
          const wave=Math.sin(Math.PI*t);
          const x=s*(41+19*t),y=1665+dir*(2+5*t)+(dir<0?-2*wave:.3);
          ridge.push([x,y,front(x,y)-.27,.08+.42*wave]);
        }
        cord(m,ridge,ink(skin,0x29141e,.42),B.head,4,3);
      }
    }
    panel(m,n,2,(u,v)=>{
      const x=s*(13+u*44);
      const y=1681+8*Math.sin(2.56*u)-1.6*u+u*s*1.55+(.5-v)*(2.7+3.15*Math.sin(4*u)+strong)
        +(fit?.brow ?? 0)*(u*.8 + .4);
      let dye = fit ? ink(hair,skin,.17+.43*Math.abs(2*v-1)+.29*u*u) : hair;
      if(o.captain && s===1 && u>.68 && u<.79)dye=ink(dye,skin,.71);
      return {p:[x,y,front(x,y)-1.45-.7*Math.sin(v*Math.PI)],pin:brow,col:dye,light:.68+.44*u,finish:0};
    },false,s>0);
    if (hero) {
      for (let i=0;i<10;i++) {
        const x = 19+((i*7+3)%27);
        const y = 1638 + Math.sin(i*31+s)*6 + i*.43;
        const color = ink(skin,0x5d2d22,.25+.05*(i%4));
        const r= i===2 ? 1 : .41+.09*(i%5);
        bead(m,[s*x,y,front(x,y)-.19],[r,r,.37],color,B.head,5,3);
      }
    }
  }

  // A relaxed mouth. Lower lip and chin hinge at the jaw while the upper
  // edge of the opening stays tucked beneath the cupid's bow.
  const mouth = (row: number, u: number): SampleLip => {
    const q = 2*u-1, arc = clamp(1-q*q), x = q*(23+strong*3)*(fit?.mouth ?? 1);
    const seam = 1600 + 2.28*q*q + 1.1*q - .65*Math.cos(q*7.3);
    const f = Math.pow(arc,.72);
    const y = seam + [ -7*f, -4*f, -1*f, .6*f, 3.9*f, (6.4+1.5*Math.sin(Math.abs(q)*8))*f ][row];
    const z = front(x,y) - .5 - [0,4.4,3.8,4.2,4.5,0][row]*f;
    const light = [1,.98,.62,.59,.78,.98][row];
    const col = [skin,lip,dark,dark,lip,skin][row];
    const pin: Pin = row<=2 ? [B.head,B.jaw,.85*f] : B.head;
    return {p:[x,y,z],pin,light,col,finish:3};
  };
  panel(m,hero?22:12,5,(u,_,i,j)=>mouth(j,u));
  if (fit?.beard) {
    // Short whiskers with the same jaw blend as the skin. The lower chin
    // stays continuous while shorter patches break up the edges by the ear.
    const trimmed = fit.beard === 'trimmed';
    for (let i=0;i<(trimmed ? 370 : 220);i++) {
      const x = ((i*97%373)/373*2-1)*65;
      const y = 1572+(i*163%379)/379*65;
      const mask = chinHair(x,y);
      if (mask < .25+(i%7)*.083) continue;
      const length = (trimmed ? 1.4+(i%11)*.28 : .51+(i%7)*.16)*mask;
      const colour = ink(hair,0xc0a98d,(i%13)*.031+fit.weathering*.12);
      panel(m,1,2,(u,v)=>{
        const px = x + (u-.5)*.78*(1-.91*v) - Math.sign(x)*v*length*.26;
        const py = y-v*length;
        const z = front(px,py)-.78-.98*v-1.15*Math.sin(v*Math.PI);
        const pin: Pin = [B.head,B.jaw,clamp((1599-py)/11)*clamp((-z-10)/35)];
        return {p:[px,py,z],pin,col:colour,light:.8+.24*v,finish:0};
      },false,true);
    }
  }
  if (fit?.scar) {
    const s = fit.scar;
    const points = [[54,1679,.42],[52,1674,.72],[50,1669,.76],[48,1664,.45],[46,1660,.23]] as const;
    cord(m,points.map(([x,y,r])=>[x*s,y,front(x*s,y)-.44,r]),ink(skin,0xb8816c,.47),B.head,4,3,.76);
  }
  if (hero || !o.veil) {
    // Two fine strands sweep over the temple. The lighter edges trace the part.
    for (const s of [-1,1]) {
      const bone = s<0 ? B.lockL : B.lockR;
      const pin = (j: number):Pin => [B.head,bone,clamp((j-1)/3)];
      const path:[number,number,number,number,number][] = fit && o.head !== 'hood' ? [
        [s*61,1712,-52,6,4],[s*68,1697,-49,7.2,5.3],[s*71,1681,-41,6.2,4.8],
        [s*73,1667,-31,4.8,3.2],[s*72,1659,-32,3.4,2.8],[s*72,1648,-26,.8,.9]
      ] : [
        [s*25,1753,-75,11,7],[s*46,1731,-74,16,12],[s*60,1710,-62,14,11],
        [s*68,1682,-51,9,10],[s*70,1651,-38,6,7],[s*64,1629,-44,3,3],[s*61,1615,-49,.35,.4]];
      cord(m,path,hair,pin,8);
      for (let i=0;i<(hero?5:1);i++) {
        cord(m,path.map(([x,y,z,r],j)=>[x+s*(i-2)*r*.28,y+i*.6,z-r*.81-2*Math.sin(j*.9+i),r*.097]),
          ink(hair,0xb58462,.086+(i%3)*.1),pin,4);
      }
      if (hero || (fit ? fit.jewelry === 'both' || fit.jewelry === (s < 0 ? 'left' : 'right') : o.seed%2)) {
        const drop = s<0 ? B.dropL : B.dropR;
        const len = s===1 ? 22:33;
        bead(m,[s*76,1630,-15],[4,4,4],C.metal,B.head);
        const hoop: [number,number,number,number][] = [];
        for(let i=0;i<=14;i++) {
          const t=i*Math.PI/7;
          hoop.push([s*(76+Math.sin(t)*7),1630+(Math.cos(t)-1)*len*.5,-16+Math.sin(t)*4,1.3]);
        }
        cord(m,hoop,C.metal,drop,5);
        bead(m,[s*76,1630-len,-17],[4,6,4],0x3c9d9c,drop,7,4);
      }
    }
  }
}
type SampleLip = { p: V; pin: Pin; col: number; light: number; finish: number };
