import { B, type MeshBuilder, type Outfit } from './humanoidKit';
import { bead, cord, ink, mix, panel, type Pin, type V } from './tailor';

const tau = Math.PI * 2;
type Cut = readonly [y: number, width: number, depth: number, dye?: number];
const rounded = (x: number, power: number) => Math.sign(x)*Math.abs(x)**power;

function crown(m: MeshBuilder, o: Outfit, cuts: readonly Cut[], tilt: number, folds: number, finish = 0, softTip = false) {
  const c = o.colors.head;
  panel(m,24,cuts.length-1,(u,_,i,j) => {
    const [y,w,d,col=c] = cuts[j];
    const a = tau*u, x = rounded(Math.sin(a),.77), fore = rounded(Math.cos(a),.73);
    const wave = Math.min(1,w/70)*(Math.sin(a*5+j*.47)*folds + Math.cos(a*11-j*.31)*folds*.29);
    const crownTilt = softTip ? tilt * Math.min(1,w/60) : tilt;
    return { p:[x*(w+wave)+tilt*.055*j, y+x*crownTilt+wave, -fore*(d+wave)+2], pin:B.head, col,
      light:.93+.10*Math.sin(a*6+.95*j)+.04*Math.cos(a*11), finish };
  },true);
}

function welt(m: MeshBuilder, y: number, w: number, d: number, col: number, width: number, tilt = 0, metal = false) {
  const path: [number,number,number,number][] = [];
  for (let i=0;i<=24;i++) {
    const a=tau*i/24, x=rounded(Math.sin(a),.77);
    path.push([x*w, y+tilt*x+1.1*Math.cos(3*a), 2-d*rounded(Math.cos(a),.73), width]);
  }
  cord(m,path,col,B.head,5,metal?2:0);
}

function tiedEnd(m: MeshBuilder,o: Outfit,s: -1 | 1,length: number) {
  const head = o.colors.head, shade = ink(head,0x473b36,.24);
  const pin = s<0 ? B.lockL : B.lockR;
  const knots = [[s*81,1729,39],[s*93,1730,46],[s*98,1722,54],[s*92,1712,48]] as const;
  cord(m,knots.map(([x,y,z],i)=>[x,y,z,[6,13,11,5][i],8]),head,B.head,8);
  // The tucked edge opens as it hangs. Keep the free tip tied to the temple lock only.
  const folds = (u:number,v:number,depth=0):V => {
    const side = (u-.5)*mix(15,27,v), curl=Math.sin(5*u+3*v);
    return [s*(91+4*v+side+curl*3),1720-length*v+curl*3,50+v*14+3*curl+depth];
  };
  for (const inner of [false,true]) {
    panel(m,9,8,(u,v)=>({p:folds(u,v,inner?2:0),pin:[B.head,pin,v*.58],col:inner?shade:head,light:.85+.14*Math.sin(18*u+2*v)}),false,inner);
  }
}

function foreheadPlate(m: MeshBuilder, x: number, y: number, z: number, width: number, height: number, col: number, stone?: number) {
  const outline: [number,number,number,number][] = [[x,y+height,z,1.5],[x+width,y+1,z-2,1.5],[x+4,y-height,z-2,1.5],
    [x-width,y-1,z,1.5],[x,y+height,z,1.5]];
  bead(m,[x,y,z+1],[width*.93,height*.93,3.9],col,B.head,10,5);
  cord(m,outline,ink(col,0xd4b891,.43),B.head,5,2);
  if (stone) bead(m,[x,y,z-3.1],[width*.35,height*.48,2.6],stone,B.head,9,5);
}

function parkedLenses(m: MeshBuilder, o: Outfit) {
  const c=o.colors;
  welt(m,1742,99,114,c.leather,3.1,-1);
  for (const side of [-1,1]) {
    panel(m,20,5,(u,_,i,j)=> {
      const a = u*tau, rad = [1.09,1,.83,.76,.52,.015][j];
      const x = Math.cos(a)*rad, y = Math.sin(a)*rad;
      return { p:[side*28+22*x,1741+12*y-side*x*2,-[112,117,120,120,119,119][j]+side*x*7],
        pin:B.head, col:[c.leather,c.metal,0x4d3d33,0x2c5054,0x3e5f63,0x27444d][j],
        light:.83+.17*Math.sin(a),finish:j<2?j+1:j===2?1:4 };
    },true);
    bead(m,[side*54,1743,-111],[3,3,2.5],c.metal,B.head,7,5);
  }
  cord(m,[[-9,1740,-119,2],[0,1745,-122,3],[9,1740,-119,2]],c.metal,B.head,5,2);
}

export function hairUnderCap(m: MeshBuilder, hair: number): void {
  panel(m,22,9,(u,v)=> {
    const a = -.04+u*(Math.PI+.08);
    const fringe = Math.sin(56*u)*2.5+Math.cos(31*u)*1.6;
    const x = Math.cos(a), back = Math.sin(a);
    const y = mix(1620+34*x*x+fringe,1726,v);
    const width = mix(70,78,v);
    const z = mix(78,103,v)*back-12+Math.abs(x)*5;
    return { p:[width*x,y,z],pin:B.head,col:hair,light:.79+.11*Math.sin(u*53+v*.5) };
  });
}

/** Hats and worked seams for the named cast. All of it shares the body's draw and shadow. */
export function residentHat(m: MeshBuilder, o: Outfit): void {
  const c = o.colors, cap = c.head, light = ink(cap,0xeadaaf,.23), dark = ink(cap,0x302927,.36);
  const kind = o.resident?.headwear;
  if (kind === 'watch-cap') {
    crown(m,o,[[1690,85,103,dark],[1696,93,110,c.metal],[1705,92,106,cap],[1712,90,106,dark],
      [1723,89,107],[1748,86,104],[1772,72,91],[1790,45,66,light],[1800,12,25],[1801,1,1]],1.3,1.5);
    welt(m,1703,92,110,ink(c.metal,0xc6a57b,.45),2.8,1.3,true);
    for (const s of [-1,1]) {
      // Ear plates are leather under narrow copper tongues. They leave the cheek and brow free.
      const side=[s*91,1703,-36] as const;
      cord(m,[[...side,5],[s*93,1685,-29,6],[s*90,1668,-21,5],[s*85,1656,-12,1]],c.leather,B.head,6,1);
      for (const a of [.36,.66,.95]) bead(m,[s*93*Math.sin(a),1704,-110*Math.cos(a)-1],[2.6,2.4,2],c.metal,B.head,7,4);
    }
  } else if (kind === 'knot-wrap') {
    crown(m,o,[[1703,83,104,dark],[1710,91,108,cap],[1718,88,104,light],[1724,84,104,dark],[1729,91,109,cap],
      [1742,90,106,light],[1760,85,101],[1781,72,91,dark],[1798,48,68,light],[1805,16,24],[1808,1,1]],-7,2.6);
    welt(m,1714,88,107,c.trim,1.6,-7);
    tiedEnd(m,o,1,88);
  } else if (kind === 'veil-band') {
    crown(m,o,[[1701,84,105,dark],[1707,88,112,c.trim],[1714,91,108,cap],[1726,91,109,light],
      [1735,88,107,dark],[1740,92,107,cap],[1755,85,103],[1774,65,86,light],[1791,42,53],[1801,8,16],[1803,1,1]],6.4,2.1);
    welt(m,1711,89,111,ink(c.trim,0xc79866,.37),2,6,true);
    foreheadPlate(m,-59,1707,-90,11,10,c.metal,0x4d8e87);
    // A folded length falls towards the shoulder, away from the open face.
    tiedEnd(m,o,-1,142);
  } else if (kind === 'forge-band') {
    crown(m,o,[[1698,86,106,c.leather],[1704,91,110,dark],[1714,90,109,cap],[1720,84,103,c.leather],
      [1727,87,103,cap],[1759,82,100,cap],[1780,62,80,dark],[1793,30,51,cap],[1802,1,2]],-3,1.5,1);
    welt(m,1717,87,106,c.trim,1.3,-3);
    for(let i=0;i<6;i++) {
      const a=.16+i*.13;
      bead(m,[-90*Math.sin(a),1707+3*Math.sin(a),-110*Math.cos(a)],[1.85,2,1.9],c.metal,B.head,6,4);
    }
  } else if (kind === 'lens-wrap') {
    crown(m,o,[[1702,85,105,dark],[1710,90,110,c.trim],[1718,94,110,cap],[1728,92,105,light],
      [1731,88,104,dark],[1738,93,109],[1753,95,109,light],[1774,79,91],[1800,48,57,dark],[1810,1,1]],-2,2.4);
    parkedLenses(m,o);
    tiedEnd(m,o,1,101);
  } else if (kind === 'archive-roll') {
    crown(m,o,[[1695,83,103,dark],[1700,92,109,dark],[1708,95,113,cap],[1718,100,116,light],[1726,93,112,cap],
      [1732,90,107,dark],[1738,99,114],[1755,104,116,light],[1770,98,107],[1781,87,99,dark],
      [1791,75,88,light],[1810,58,68],[1824,33,46],[1826,1,1]],4,2.9);
    welt(m,1704,91,109,c.trim,1.9,4);
    tiedEnd(m,o,-1,49);
  } else if (kind === 'roost-wrap') {
    crown(m,o,[[1689,84,105,dark],[1696,91,109,c.leather],[1703,90,107,c.scarf],[1714,94,110,cap],
      [1728,96,109,light],[1740,94,106,dark],[1756,97,110,cap],[1771,89,103],[1788,73,93,light],
      [1804,47,69],[1814,19,37,dark],[1815,1,1]],-8.3,2.5,0,true);
    welt(m,1701,93,112,ink(c.trim,cap,.26),1.5,-8.3);
    tiedEnd(m,o,-1,112);
    // A split feather is trapped flat against the knot by two wraps of line.
    panel(m,5,8,(u,v)=>{
      const spread=Math.sin(Math.PI*v)*(u-.5)*(9+3*Math.sin(v*27));
      return { p:[-99-31*v-spread,1732+72*v+4*spread/9,36+21*v],pin:B.head,
        col:ink(c.trim,dark,v*.49),light:.8+.17*Math.sin(u*3) };
    });
    cord(m,[[-98,1731,36,1.4],[-115,1769,47,1.2],[-130,1804,57,.65]],c.trim,B.head,5);
    for (let i=0;i<2;i++) bead(m,[-96,1726+i*5,37+i*2],[4.1,3.4,3.1],c.metal,B.head,8,5);
  } else if (kind === 'salt-wrap') {
    crown(m,o,[[1694,88,106,c.trim],[1704,95,114,c.trim],[1711,92,111,cap],[1725,96,114,light],
      [1740,94,108,dark],[1748,93,113,cap],[1763,88,111,light],[1779,76,100],[1789,58,84,dark],
      [1797,32,54],[1801,1,1]],2.1,2.25,0,true);
    welt(m,1703,94,114,ink(c.trim,light,.22),2.15,2.1);
    parkedLenses(m,o);
    tiedEnd(m,o,1,91);
  } else if (kind === 'banner-cap') {
    crown(m,o,[[1693,85,102,dark],[1700,92,109,c.scarf],[1708,95,112,dark],[1717,93,109,c.leather],
      [1725,91,106,cap],[1739,92,107],[1756,86,103,dark],[1774,72,94,cap],[1783,50,75],[1791,12,40],[1792,1,1]],-4,1.1,1,true);
    welt(m,1704,92,109,ink(c.scarf,light,.22),1.4,-4);
    // The clasp is gone. Its holes and raw overlapping end are still visible.
    for(let i=0;i<5;i++) {
      bead(m,[18+3*i,1707+i*.6,-108+.3*i],[1.5,1.3,1.1],dark,B.head,6,4);
    }
    cord(m,[[6,1703,-104,1.4],[15,1706,-109,1.6],[23,1702,-109,.8]],c.trim,B.head,4);
    tiedEnd(m,o,1,59);
  } else if (kind === 'pilgrim-wrap') {
    crown(m,o,[[1690,84,104,dark],[1697,94,110,cap],[1704,95,108,light],[1715,91,106,dark],
      [1720,95,109,cap],[1731,102,114,light],[1743,104,112,cap],[1759,99,111],[1773,87,104,dark],
      [1784,69,83,cap],[1793,32,53,light],[1798,1,1]],7.7,2.6,0,true);
    welt(m,1702,93,111,c.trim,1.55,7.7);
    tiedEnd(m,o,1,156);
    foreheadPlate(m,-62,1711,-81,6.3,10,c.metal,0xb2a492);
  }
}

/** Bias-wrapped cloth sewn above the shoulders with a deliberate opening at the chin. */
export function residentCollar(m: MeshBuilder, o: Outfit) {
  const c=o.colors, tint=c.scarf, k=o.build;
  const t=o.resident?.headwear;
  const drape=t==='road-hood' || t==='pilgrim-wrap' ? 19 : t==='veil-band' || t==='roost-wrap' ? 12 : 0;
  const cuts = [[1500,139,106,.42],[1507,145,122,.08],[1516,136,124,0],[1526,125,113,.17],
    [1533,135,119,0],[1540,127,118,.03],[1547,112,109,.26],[1552,105,98,.04],[1555,76,70,.15],[1551,58,62,.3]];
  panel(m,26,cuts.length-1,(u,_,i,j)=> {
    const a=tau*u, x=Math.sin(a), f=Math.cos(a), [y,w,l,knot]=cuts[j];
    const pin:Pin = y<=1516 ? [B.chest,B.neck,(y-1490)/43] : [B.neck,B.head,(y-1516)/75];
    const wave=1.4*Math.sin(a*7+j*.53)+1.1*Math.cos(a*11-j*.27);
    return { p:[x*(w+wave)*k, y+6*x*(1-j/11)+wave-(drape+8)*Math.max(0,f)*(1-j/11),
      4-(l+2*wave+6*Math.max(0,f)*(1-j/10))*f*k], pin,
      col:ink(tint,j===2||j===5 ? 0xdfbd8c : 0x4a3730,knot), light:.88+.10*Math.sin(a*7+j*.58) };
  },true);
  if (t === 'veil-band' || t === 'road-hood') {
    const side = t === 'veil-band' ? -1 : 1;
    bead(m,[side*93*k,1513,-94*k],[10,13,4],c.metal,B.neck,11,7);
    bead(m,[side*93*k,1514,-98*k],[4,6,2],t==='veil-band'?0x3d8a86:0x775a42,B.neck,8,5);
  }
}
