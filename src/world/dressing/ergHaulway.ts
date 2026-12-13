import * as THREE from 'three';
import { G } from '../../core/g';
import { ERG_HAULWAY, ERG_HAUL_YAW } from '../ergHaulway';
import { Area, DUST, M, S, curve, sheetGeo, tubeGeo } from './kit';
import { PAL, lanternBody } from './furniture';

const { foot, shelf, deck, transfer, crest, tally, slide } = ERG_HAULWAY;
const YAW = ERG_HAUL_YAW;
const WOOD = { color: 0x765843, color2: 0xae8662, surf: S.WOOD, ground: null, tint: .1 };
const IRON = { color: 0x4a473b, color2: 0x8c6f48, surf: S.METAL, ground: null };
const CORD = { color: 0xa18156, color2: 0xcbac74, surf: S.CLOTH, ground: null };
const STONE = { color: 0x9b765b, color2: 0xcaa784, surf: S.STONE, ground: null, tint: .16 };
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The band and its tangs are the nails on the load line. The open centre
 * is the same point the Lash sees from every angle. */
function ironEye(b: Area['props'], x: number, y: number, z: number, radius: number) {
  const ring = new THREE.TorusGeometry(radius, .052, 5, 20);
  b.add(ring, M(x, y, z, .13, .09, -.08, [1, .93, 1]), IRON);
  ring.dispose();
  for (const s of [-1, 1]) {
    b.beam(x + s * .08, y + radius * .94, z, x + s * .13, y + radius + .35, z + .28, .095, IRON);
    b.cyl(x + s * .15, y + radius + .265, z + .19, .036, .041, .062, { ...IRON, seg: 7 });
  }
  b.beam(x - .046, y + radius * .85, z - .035, x - .12, y + radius + .15, z + .11, .031,
    { ...IRON, color: 0xb88c51, round: true });
}

function tail(b: Area['props'], x: number, y: number, z: number, scale: number, light = false) {
  const flag = sheetGeo(v(x,y,z), v(x+.8*scale,y-.1*scale,z-.09*scale),
    v(x+.55*scale,y-.44*scale,z-.18*scale), v(x,y-.57*scale,z+.05*scale), 6, 3,
    { sag: .095 * scale, scallop: .083 * scale, stripes: light ? [0xccb58c, 0x8f7267, 4] : [0xaa693e, 0xe5bf7b, 3] });
  b.add(flag,null,{ surf: S.CLOTH, ground: null, double: true, sway: t => (t-x)*.34 });
  flag.dispose();
}

/** Bedded timber fork, bright linen and ring silhouetted above each lip. */
function surveyRing(A: Area, station: typeof shelf | typeof crest, yaw: number) {
  const b = A.props;
  const h = A.h(station.x, station.z);
  const { x, z, lift } = station;
  b.frame(x, h, z, yaw, () => {
    for (const s of [-1, 1]) {
      const zx = x + s * Math.cos(yaw) * .63 + .34 * Math.sin(yaw);
      const zz = z - s * Math.sin(yaw) * .63 + .34 * Math.cos(yaw);
      const ground = A.h(zx, zz) - h;
      b.box(s * .63, ground - .09, .34, .82, .30, .83, { ...STONE, taper: .16, ry: s*.23, rx: -.2 });
      b.box(s * .72, ground + .07, .4, .56, .25, .56, { ...STONE, taper: .20, ry: s*-.20 });
      b.beam(s*.64, ground-.22, .36, s*.47, lift+.53, .21, .19,
        { ...WOOD, color: s > 0 ? WOOD.color : 0x544339 });
      b.beam(s*.66, ground+.14, .62, s*.47, lift+.15, .25, .12, WOOD);
      for(let i=0; i<5; i++) b.beam(s*.47-.12, lift+.29+i*.035, .11, s*.47+.115, lift+.32+i*.035, .095,
        .032, { ...CORD, round: true });
    }
    b.beam(-.61, lift+.39, .27, .59, lift+.41, .18, .22, WOOD);
    b.beam(-.52,.17,.39,.49,lift*.73,.25,.105,WOOD);
    b.beam(.51,.09,.37,-.47,lift*.73,.27,.105,WOOD);
    b.beam(-.48, lift+.38, .26, -.35, lift+.94, .44, .065, WOOD);
    b.beam(-.36, lift+.91, .42, .41, lift+.91, .29, .052, WOOD);
    tail(b, -.34, lift+.91, .39, .91);
    ironEye(b, 0, lift, 0, .255);
  });
  const grip = G.grapplePoints?.add(x, h + lift, z, 'stage', station.id);
  if (grip) grip.popUp = station.pop;
}

function edgeMarker(A: Area, x: number, z: number, seed: number, high: boolean) {
  const b = A.props, h = A.h(x, z);
  for (let i=0; i<4; i++) b.box(x+i*.049, h-.18+i*.115, z-i*.027, .86-i*.125, .23, .75-i*.12,
    { ...STONE, ry: .81*i+seed, taper: .18, rx: Math.sin(seed)*.28 });
  b.frame(x, h, z, -.95 + seed*.21, () => {
    b.beam(.055,.02,0,-.045,1.22,0,.065,{ ...WOOD, round:true });
    tail(b, -.035, 1.08, 0, .68, high);
  });
}

function workTally(A: Area) {
  const b = A.props, y = A.h(tally.x, tally.z);
  b.frame(tally.x, y, tally.z, -1.03, () => {
    b.box(-.08,-.19,0,.91,.44,.88,{ ...STONE,taper:.13,ry:-.09 });
    b.box(.12,-.20,.64,.67,.27,.72,{ ...STONE,taper:.17,ry:.33 });
    b.beam(-.28,.00,.008,-.19,1.21,.09,.14,WOOD);
    b.beam(.35,-.43,-.09,.30,1.21,.09,.17,WOOD);
    b.box(.04,.54,.166,.93,.53,.088,{ ...WOOD,color:0x977458,color2:0xc69a73,taper:.09,rz:.05 });
    b.box(.055,.61,.252,.78,.37,.014,{ ...IRON,color:0xa57a51,color2:0xd9ae72,rz:.05 });
    for (const z of [.273,.285]) for (let i=0; i<3; i++) {
      const x = -.21+i*.21;
      b.beam(x,.70+i*.041,z,x+.035,.89+i*.041,z,.013,{ ...IRON,color:0x5e4938 });
      b.beam(x-.026,.76+i*.041,z,x+.065,.8+i*.041,z,.012,{ ...IRON,color:0x70513b });
    }
    for (const s of [-1,1]) b.cyl(.042+s*.363,.655+s*.018,.274,.027,.033,.035,{ ...IRON,seg:6,rx:Math.PI*.5 });
    b.beam(.31,1.15,-.01,.38,1.45,.044,.045,{ ...WOOD,round:true });
    tail(b,.36,1.42,.02,.51,true);
  });
}

export function buildErgHaulway(parent: THREE.Object3D): void {
  const A = new Area('Erg haulway', 819, DUST.sand);
  const b = A.props;
  const h = A.h(deck.x, deck.z) + deck.lift;
  const { halfSpan, halfDepth } = deck;
  const fx = Math.sin(YAW), fz = Math.cos(YAW);
  const dx = Math.cos(YAW), dz = -Math.sin(YAW);
  surveyRing(A, shelf, YAW - .95);
  surveyRing(A, crest, YAW);
  b.frame(deck.x, h, deck.z, YAW, () => {
    for (let i=-4; i<=4; i++) {
      const len = halfDepth*2 - (i*i%4)*.052;
      b.box(i*.335, -.214, (i%3)*.029, .322, .214, len,
        { ...WOOD, color: i===1 || i===2 ? 0xa2825d : i%3===0 ? 0x644839 : WOOD.color,
          color2: i===1 || i===2 ? 0xc8a57e : WOOD.color2, taper: .045, ry: i*.002 });
      for (const end of [-1.48,1.68]) b.cyl(i*.335, .004, end, .022, .025, .021, { ...IRON, seg: 6 });
    }
    for(const z of [-1.92, -.06, 1.82]) b.beam(-1.74,-.35,z,1.73,-.31,z,.28,WOOD);
    for(const s of [-1,1]) {
      const side = s*1.26;
      const back = -.99, front = 1.83;
      const sub = (t: number) => A.h(deck.x+dx*side+fx*t,deck.z+dz*side+fz*t)-h;
      b.beam(side,sub(back)-.22,back,side,-.27,back,.29,WOOD);
      b.beam(side,sub(front)-.05,front,side,-.28,front,.28,WOOD);
      b.beam(side,sub(back)-.12,back,side,-.34,1.72,.21,WOOD);
      b.beam(side,-.30,-2.18,side+.04,.87,-2.18,.13,WOOD);
      b.beam(side,-.32,1.95,side-.02,1.31,1.96,.13,WOOD);
      const line = curve([[side,.83,-2.18],[side,.61,-.71],[side,.88,.73],[side-.02,1.19,1.96]],10);
      const cable = tubeGeo(line,()=>.034,6);
      b.add(cable,null,CORD);
      cable.dispose();
      for(let i=0; i<4; i++) b.box(side,-.49+i*.071,-1.91+Math.sin(i)*.03,.37,.062,.068,IRON);
    }
    b.beam(-1.58,1.72,-transfer.back+.33,1.51,1.69,-transfer.back+.31,.21,WOOD);
    b.beam(-1.31,.14,-1.67,-1.25,1.72,-.85,.16,WOOD);
    b.beam(1.33,.14,-1.56,1.26,1.71,-.85,.16,WOOD);
    ironEye(b,0,transfer.lift,-transfer.back,.32);
    b.beam(-.21,transfer.lift+.61,-transfer.back+.25,-.23,1.72,-transfer.back+.28,.093,IRON);
    b.beam(.20,transfer.lift+.58,-transfer.back+.27,.20,1.68,-transfer.back+.27,.093,IRON);
    tail(b, -1.24, 1.66, -.88, .91);
    lanternBody(b, 1.18, .71, 1.83, .77);
    // Folded hauling sling on the inner beam, worn where the load sat.
    const sling = sheetGeo(v(-1.43,.61,.42),v(-.75,.15,.65),v(-.78,.11,1.62),v(-1.42,.54,1.91),
      6,5,{ sag:.17,scallop:.046,stripes:[0x9a7858,0xb38d65,4] });
    b.add(sling, null, { surf:S.CLOTH,ground:null,double:true,sway:.08 });
    sling.dispose();
    for (const x of [-1.21,-.93]) b.beam(x,.16,1.25,x+.08,.095,1.82,.07,{ ...WOOD,color:0xb79572 });
  });
  A.solid(deck.x, h - .12, deck.z, halfSpan, .12, halfDepth, YAW);
  const grip = G.grapplePoints?.add(deck.x - fx*transfer.back, h+transfer.lift, deck.z - fz*transfer.back, 'stage', transfer.id);
  if (grip) grip.popUp = transfer.pop;
  edgeMarker(A,foot.x-1.65,foot.z+.58,1,false);
  edgeMarker(A,foot.x+1.92,foot.z+.18,3,false);
  for (let i=0; i<slide.length; i++) edgeMarker(A,slide[i].x+1.9,slide[i].z-.43,i,true);
  workTally(A);
  A.finish(parent);
}
