// Landmarks and quest sites outside Lastwater: the four signal spires, road gates, camps, the
// broken caravan, the Caller's cradle, the glass conductors, the Pulpit gate, the Sink, small
// quest props. Build after world logic, which settles their positions.
import * as THREE from 'three';
import { G } from '../../core/g';
import { addStaticGeometry } from '../../core/physics';
import { ERG_REST, KESH_REST } from '../../worldlogic/sites';
import { ERG_ACCESS, SPIRE_ACCESSES, SPIRE_MIDDLE_RISE, SPIRE_PLATFORM_RISE, SPIRE_STAIR_DEPTH, SPIRE_STAIR_WIDTH, spireBase, type SpireAccess } from '../spireAccess';
import { POI, ROADS } from '../zone';
import { CRADLE_CAIRNS } from '../cradleDraw';
import { Area, M, S, DUST, cylGeo, sheetGeo } from './kit';
import { PAL, banner, cairn, campfire, carcass, cart, crate, goods, lanternBody, rug, sack, signpost, tent } from './furniture';

const STONE = 0x9a8468, STONE_D = 0x6c5c4a, BRONZE = 0x8a6a3a, VERD = 0x4f8f80, SIGNAL = 0x7af0e0;

interface Lit { id: string; beam: THREE.Mesh; crown: THREE.Mesh; k: number; on: boolean }

function site(id: string): { x: number; y: number; z: number } | null {
  const it = (G.interact as any)?.list?.find((i: any) => i.id === id);
  return it ? { x: it.x, y: it.y, z: it.z } : null;
}

/** A signal spire: stepped dais, banded needle, resonator rings, a two-pronged crown. ~34 m. */
function spire(A: Area, access: SpireAccess, y: number) {
  const { centre: { x, z }, face, socket } = access;
  const b = A.props;
  const prevG = b.ground;
  b.ground = y;
  b.frame(x, y, z, face, () => {
    // dais the player can stand on (set into slopes)
    b.cyl(0, -7, 0, 6.6, 7.4, 7.5, { seg: 10, color: STONE_D, color2: STONE, surf: S.STONE, ao: 0.3 });
    b.cyl(0, 0.5, 0, 4.4, 4.8, 0.7, { seg: 8, color: STONE, surf: S.STONE });
    b.cyl(0, 1.2, 0, 3.0, 3.4, 0.9, { seg: 8, color: STONE_D, surf: S.STONE });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.39;
      b.box(Math.sin(a) * 5.5, 0.5, Math.cos(a) * 5.5, 0.7, 1.5 + (i % 2) * 0.6, 0.7, { ry: a, color: STONE, surf: S.STONE, taper: 0.25, tint: 0.1 });
    }
    // needle
    b.cyl(0, 2.1, 0, 1.25, 2.1, 9, { seg: 6, color: STONE, color2: STONE_D, surf: S.STONE });
    b.cyl(0, 11.1, 0, 0.8, 1.25, 10, { seg: 6, color: STONE_D, color2: STONE, surf: S.STONE });
    b.cyl(0, 21.1, 0, 0.42, 0.8, 7, { seg: 6, color: STONE, color2: BRONZE, surf: S.STONE });
    for (const [yy, r] of [[2.1, 2.3], [11.0, 1.45], [21.0, 0.98], [28.0, 0.6]] as [number, number][]) b.cyl(0, yy, 0, r, r, 0.5, { seg: 6, color: BRONZE, surf: S.METAL });
    // resonator rings, each a little off level
    for (const [yy, r, tilt] of [[14.5, 3.4, 0.16], [19.5, 2.6, -0.2], [24.4, 1.9, 0.12]] as [number, number, number][]) {
      b.add(cylGeo(r, r, 0.34, 20, true), M(0, yy, 0, 0, tilt, tilt * 0.5), { color: BRONZE, color2: VERD, surf: S.METAL, double: true });
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + yy; b.beam(Math.sin(a) * 0.7, yy + 0.2, Math.cos(a) * 0.7, Math.sin(a) * r, yy + 0.17, Math.cos(a) * r, 0.07, { color: BRONZE, surf: S.METAL }); }
    }
    // crown: two prongs around the voice
    for (const s of [-1, 1]) {
      b.beam(0, 28.3, 0, s * 0.9, 29.6, 0, 0.22, { color: BRONZE, surf: S.METAL });
      b.beam(s * 0.9, 29.6, 0, s * 0.75, 34, 0, 0.2, { color: BRONZE, surf: S.METAL, t2: 0.1 });
    }
    // key socket on the south face, with a step
    b.box(0, 2.1, 3.1, 1.3, 1.2, 0.9, { color: STONE_D, surf: S.STONE, taper: 0.15 });
    b.box(0, 3.3, 3.1, 0.5, 0.5, 0.5, { color: SIGNAL, surf: S.GLASS, glow: 2.2 });
    lanternBody(b, 2.4, 2.6, 2.4, 1.2); lanternBody(b, -2.4, 2.6, 2.4, 1.2);
    // prayer strips on a guy line
    for (let i = 0; i < 6; i++) {
      const a = ((i + .5) / 6) * Math.PI * 2, r0 = 1.3, r1 = 5.4;
      const p0 = new THREE.Vector3(Math.sin(a) * r0, 11, Math.cos(a) * r0), p1 = new THREE.Vector3(Math.sin(a) * r1, 2.2, Math.cos(a) * r1);
      b.beam(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, 0.025, { color: 0x3a2c20, surf: S.CLOTH });
      for (let k = 1; k < 6; k++) {
        const q = p0.clone().lerp(p1, k / 6.5), col = [PAL.saffron, PAL.cream, PAL.madder, PAL.indigo][(i + k) % 4];
        const w = new THREE.Vector3(Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22);
        b.add(sheetGeo(q.clone().sub(w), q.clone().add(w), q.clone().add(w).setY(q.y - 0.75), q.clone().sub(w).setY(q.y - 0.75), 1, 3, { sag: 0 }), null, { color: col, surf: S.CLOTH, double: true, sway: (_x, ly) => Math.max(0, q.y - ly) * 1.1 });
      }
    }
  });
  b.ground = prevG;
  A.post(x, y - 7, z, 7.5, 6.6);
  // The plinth and collar used to be drawn over the controller. Keep
  // the top and slope in register with the two visible courses on every
  // face, including the one where the dune has swallowed the stair.
  addStaticGeometry(cylGeo(4.4, 4.8, SPIRE_MIDDLE_RISE, 8), M(x, y + .5, z, face));
  addStaticGeometry(cylGeo(3.0, 3.4, .9, 8), M(x, y + 1.2, z, face));
  addStaticGeometry(cylGeo(2.3, 2.3, .5, 6), M(x, y + 2.1, z, face));
  addStaticGeometry(cylGeo(1.25, 2.1, 9, 6), M(x, y + 2.1, z, face));
  A.post(x, y + 10.95, z, 18, 1.28);
  A.solid(socket.x, y + 2.47, socket.z, .65, .93, .45, face);
}

function spireStair(A: Area, access: SpireAccess, base: number): void {
  const b = A.props;
  const { centre, face, steps, stairRise, outer } = access;
  const leadX = Math.sin(face), leadZ = Math.cos(face);
  for (let i = 0; i < steps; i++) {
    const run = outer - SPIRE_STAIR_DEPTH * (i + 0.5);
    const y = base + SPIRE_PLATFORM_RISE - 0.10 - (steps - 1 - i) * stairRise;
    const cx = centre.x + leadX * run, cz = centre.z + leadZ * run;
    const height = 0.82;
    b.frame(cx, y - height, cz, face, () => {
      const seam = Math.sin(i * 4.71) * 0.42;
      const left = SPIRE_STAIR_WIDTH * 0.5 + seam;
      const right = SPIRE_STAIR_WIDTH - left;
      b.box(seam - left * 0.5, 0, 0, left - 0.018, height, SPIRE_STAIR_DEPTH + 0.012,
        { color: STONE_D, color2: STONE, surf: S.STONE, ground: null, tint: 0.13, ao: 0.28 });
      b.box(seam + right * 0.5, 0, 0, right - 0.018, height, SPIRE_STAIR_DEPTH + 0.012,
        { color: STONE_D, color2: STONE, surf: S.STONE, ground: null, tint: 0.13, ao: 0.28 });
      if (i === 1 || i === 11) for (const s of [-1, 1]) lanternBody(b, s * (SPIRE_STAIR_WIDTH * 0.5 + 0.17), height, 0, 0.78);
    });
    A.solid(cx, y - height * 0.5, cz, SPIRE_STAIR_WIDTH * 0.5, height * 0.5, SPIRE_STAIR_DEPTH * 0.5, face);
  }
  // Short tread from the outer landing to the socket.
  const y = base + SPIRE_PLATFORM_RISE;
  for (let i = 0; i < 4; i++) {
    const r = 5.35 - i * 0.3;
    const px = centre.x + leadX * r, pz = centre.z + leadZ * r;
    const rise = (i + 1) * SPIRE_MIDDLE_RISE / 4;
    b.box(px, y - 0.18, pz, 2.6, rise + 0.18, 0.31,
      { color: STONE_D, color2: STONE, surf: S.STONE, ground: null, ry: face, tint: 0.09 });
    A.solid(px, y + (rise - 0.18) * 0.5, pz, 1.3, (rise + 0.18) * 0.5, 0.15, face);
  }
}

function roadGate(A: Area, x: number, z: number, yaw: number, color: number) {
  const b = A.props, y = A.h(x, z);
  const prevG = b.ground;
  b.ground = y;
  b.frame(x, y, z, yaw, () => {
    for (const s of [-1, 1]) {
      b.box(s * 6.2, -2, 0, 3.6, 12, 3.6, { color: PAL.plaster[1], color2: PAL.plaster[2], surf: S.PLASTER, taper: 0.22, ao: 0.3 });
      b.box(s * 6.2, 10, 0, 3.4, 0.5, 3.4, { color: STONE_D, surf: S.STONE });
      for (let k = 0; k < 4; k++) b.box(s * 6.2 + ((k & 1) ? 1.15 : -1.15), 10.5, (k & 2) ? 1.15 : -1.15, 0.8, 0.9, 0.8, { color: PAL.plaster[1], surf: S.PLASTER });
      lanternBody(b, s * 4.2, 5.2, 0.4, 1.6);
      b.box(s * 4.3, 5.9, 0.4, 0.5, 0.08, 0.08, { color: PAL.iron, surf: S.METAL });
    }
    b.beam(-5.4, 8.4, 0, 5.4, 8.4, 0, 0.5, { color: PAL.woodDark, surf: S.WOOD });
    b.beam(-5.4, 9.3, 0, 5.4, 9.3, 0, 0.3, { color: PAL.wood, surf: S.WOOD });
    for (let i = 0; i < 5; i++) {
      const px = -3.6 + i * 1.8, len = i === 2 ? 3.4 : 2.2 - Math.abs(i - 2) * 0.3;
      const a = new THREE.Vector3(px - 0.6, 8.3, 0), bb = new THREE.Vector3(px + 0.6, 8.3, 0);
      b.add(sheetGeo(a, bb, bb.clone().setY(8.3 - len), a.clone().setY(8.3 - len), 2, 6, { sag: 0, stripes: [i % 2 ? PAL.cream : color, color, 2] }), null, { surf: S.CLOTH, double: true, sway: (_lx, ly) => Math.pow(Math.max(0, (8.3 - ly) / len), 1.4) * 0.7 });
    }
  });
  b.ground = prevG;
  for (const s of [-1, 1]) A.solid(x + Math.cos(yaw) * s * 6.2, y + 4, z - Math.sin(yaw) * s * 6.2, 1.8, 6, 1.8, yaw);
}

function camp(A: Area, x: number, z: number, seed: number, cols: [number, number], angle?: number) {
  const r = (n: number) => { const v = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
  const a0 = angle ?? r(1) * 6.28;
  campfire(A, x, z, true);
  tent(A, x + Math.sin(a0) * 4.6, z + Math.cos(a0) * 4.6, a0 + Math.PI, 3.2, 3.6, 2.1, cols);
  if (r(2) > 0.4) tent(A, x + Math.sin(a0 + 1.9) * 5.2, z + Math.cos(a0 + 1.9) * 5.2, a0 + 1.9 + Math.PI, 2.6, 3.0, 1.8, [cols[1], cols[0]]);
  rug(A, x + Math.sin(a0 - 1.2) * 2.3, z + Math.cos(a0 - 1.2) * 2.3, 1.5, 2.2, a0 - 1.2, cols);
  goods(A, x + Math.sin(a0 - 2.4) * 4.2, z + Math.cos(a0 - 2.4) * 4.2, 4);
  banner(A, x + Math.sin(a0 + 3.4) * 5, z + Math.cos(a0 + 3.4) * 5, 5.5, cols[1], { accent: cols[0], yaw: a0, len: 2.4 });
}

function keshCamp(A: Area, x: number, z: number): void {
  const cloth: [number, number] = [0x493730, PAL.madder];
  campfire(A, x, z, true);
  tent(A, x + 2.25, z + 3.35, 3.72, 2.65, 2.65, 1.7, cloth);
  rug(A, x + 0.75, z + 1.35, 1.25, 1.85, -0.3, cloth);
  const y = A.h(x + 2.7, z + 2.1);
  lanternBody(A.props, x + 2.7, y + 0.19, z + 2.1, 0.8);
  sack(A.props, x + 2.96, y, z + 2.65, 0.68, 16);
}

function standingStones(A: Area, x: number, z: number, n: number, r: number, h: number, seed: number) {
  for (let i = 0; i < n; i++) {
    // The eastern side has been scoured away by the returning Singer.
    // Keep the 10 m mouth open from the Caller to the riding lane.
    const a = Math.PI + i * Math.PI / (n - 1);
    const foot = r + .8 + .67 * Math.cos(i * 2.5);
    const scale = h * (.64 + .25 * Math.abs(Math.sin(i * 2.7 + seed)));
    A.rocks.rock(x + Math.sin(a)*foot, z + Math.cos(a)*foot, scale, seed*10 + i, {
      sy: 1.55 + 1.75 * Math.sin(i*Math.PI/(n-1)), sink: .25, tilt: .12,
      collide: true, blocky: 4.5,
    });
  }
}

// The Singer ploughs right over this receiver. Bed five sets of old
// brass teeth in the bank. There is no plinth to stand inside or drag
// the courier through. Each course follows the actual grade of the dune.
export function callerDish(A:Area,x:number,z:number) {
  const b=A.props, step=Math.PI*2/60;
  const face=(inner:number,outer:number,h0:number,h1:number,color:number,surf:number,
    segment=60, gap=0, glow=0, count=60)=>{
    const pos:number[]=[], idx:number[]=[], rgb:number[]=[];
    const p=(a:number,r:number,lift:number,value:number)=>{
      const px=x+Math.cos(a)*r,pz=z+Math.sin(a)*r;
      pos.push(px,A.h(px,pz)+lift,pz);
      rgb.push(value,value,value);
    };
    for(let i=0;i<60;i+=segment) {
      const base=pos.length/3;
      const wear=.86+.13*Math.cos(i*7.131);
      for(let j=0;j<=count;j++){
        const a=(i+j)*step+(j===0?gap:j===count?-gap:0);
        p(a,inner,h0,.83*wear);
        p(a,outer,h1,wear);
        if(j) {
          const k=base+2*j;
          idx.push(k-2,k,k-1,k-1,k,k+1);
        }
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setIndex(idx);
    g.computeVertexNormals();
    b.add(g,null,{color,surf,glow,ground:null});
  };
  face(.01,.32,.016,.028,0x463c38,S.STONE);
  face(.32,.42,.028,.054,0xcfa968,S.METAL);
  face(.42,.61,.054,.032,0x48504a,S.METAL);
  face(.61,.96,.032,.04,0x915f38,S.METAL,6,.014,0,6);
  face(.96,1.24,.04,.028,0x494442,S.STONE);
  face(1.24,1.28,.028,.056,0xd4b36f,S.METAL);
  face(1.28,1.51,.056,.032,0xac9270,S.STONE,5,.018,0,5);
  face(1.51,1.63,.032,-.065,0x786350,S.STONE,5,.018,0,5);
  face(.49,.555,.06,.06,0x79d3bd,S.GLASS,12,.015,.48,7);
  face(.68,.926,.049,.055,0x442616,S.METAL,3,.011,0,1);
  face(1,1.21,.057,.042,0xe4b766,S.METAL,12,.05,0,3);
  face(1.04,1.154,.072,.068,0x78d9cb,S.GLASS,12,.088,.64,3);
}

function conductor(A: Area, x: number, z: number) {
  const b = A.props, y = A.h(x, z);
  b.cyl(x, y - 0.5, z, 0.9, 1.2, 1.3, { seg: 6, color: STONE_D, surf: S.STONE, ground: y });
  b.cyl(x, y + 0.8, z, 0.5, 0.5, 0.25, { seg: 6, color: BRONZE, surf: S.METAL, ground: null });
  b.cyl(x, y + 1.05, z, 0.1, 0.34, 4.4, { seg: 5, color: 0xa8e8dc, color2: 0xf4fff8, surf: S.GLASS, glow: 0.9, ground: null });
  for (let k = 0; k < 3; k++) { const a = k * 2.09; b.beam(x + Math.sin(a) * 0.9, y + 0.8, z + Math.cos(a) * 0.9, x + Math.sin(a) * 0.25, y + 3.4, z + Math.cos(a) * 0.25, 0.06, { color: BRONZE, surf: S.METAL, ground: null }); }
  A.post(x, y - 0.5, z, 2.5, 0.9);
}

/** Small props by interact kind, for the sites world logic registered. */
function smallSite(A: Area, it: { id: string; kind: string; x: number; y: number; z: number }, i: number) {
  const b = A.props, { x, z } = it, y = A.h(x, z);
  if (Math.abs(it.y - y) > 3) return; // underground / on a roof: not ours
  switch (it.kind) {
    case 'search': carcass(A, x + 1.2, z + 0.6, i, 0.7); sack(b, x, y, z, 1, i); cairn(A, x - 1.4, z - 0.8, 1.0, PAL.madder); break;
    case 'cache': crate(b, x, y, z, 0.9, i); crate(b, x + 0.8, y, z + 0.3, 0.6, i + 1); cairn(A, x - 1.2, z + 0.6, 1.3, PAL.saffron); break;
    case 'cistern':
      b.cyl(x, y - 0.3, z, 1.4, 1.5, 1.2, { seg: 16, color: STONE, surf: S.STONE, ground: y, open: true });
      b.cyl(x, y - 0.3, z, 1.25, 1.35, 0.20, { seg: 16, color: STONE_D, surf: S.STONE, ground: y });
      break;
    case 'burn': banner(A, x, z, 7, 0x8f1f1a, { accent: 0x1c1512, yaw: i, len: 3.4, width: 1.6 }); break;
    case 'stake': b.beam(x, y - 0.3, z, x + 0.1, y + 1.7, z, 0.07, { color: PAL.woodPale, surf: S.WOOD, ground: y }); b.box(x + 0.1, y + 1.3, z, 0.5, 0.3, 0.02, { color: PAL.madder, surf: S.CLOTH, double: true, sway: 0.6, ground: null }); break;
    case 'cut': {
      for (const s of [-1, 1]) b.beam(x + s * 1.6, y - 0.4, z, x + s * 1.9, y + 3.2, z, 0.2, { color: PAL.bone, surf: S.BONE, t2: 0.08, ground: y });
      b.beam(x - 1.85, y + 2.9, z, x + 1.85, y + 2.9, z, 0.045, { color: 0xd8a070, surf: S.CLOTH, glow: 0.3, ground: null });
      break;
    }
    case 'take':
      if (it.id.startsWith('kite_egg')) {
        for (let k = 0; k < 9; k++) { const a = k * 0.7; b.beam(x + Math.sin(a) * 0.7, y + 0.1, z + Math.cos(a) * 0.7, x + Math.sin(a + 2.2) * 0.75, y + 0.28, z + Math.cos(a + 2.2) * 0.75, 0.05, { color: PAL.frondDead, surf: S.WOOD, ground: null }); }
        b.add(new THREE.SphereGeometry(0.24, 8, 6), M(x, y + 0.36, z, 0, 0, 0, [1, 1.3, 1]), { color: 0xe8e0c8, color2: 0xa8c0b0, surf: S.BONE, ground: null });
      }
      break;
    case 'sit': rug(A, x, z, 1.6, 2.2, i, [PAL.cream, PAL.indigo]); lanternBody(b, x + 1.1, y + 0.25, z + 0.4, 1.2); break;
    default: break;
  }
}

export function buildSites(parent: THREE.Object3D): { update(dt: number): void } {
  const A = new Area('sites', 202, DUST.sand, 'tan');
  const b = A.props;
  const lit: Lit[] = [];
  const beamGeo = new THREE.CylinderGeometry(0.35, 1.3, 220, 12, 1, true);
  beamGeo.translate(0, 110, 0);
  const crownGeo = new THREE.SphereGeometry(1, 12, 8);

  [ERG_ACCESS, ...SPIRE_ACCESSES].forEach((access) => {
    const p = access.centre;
    const id = p.id;
    const land = A.h(p.x, p.z);
    const y = spireBase(access, land);
    spire(A, access, y + 0.4);
    if (access.steps > 0) spireStair(A, access, y);
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    const beam = new THREE.Mesh(beamGeo, mat);
    beam.position.set(p.x, y + 31.5, p.z);
    beam.frustumCulled = false;
    const crown = new THREE.Mesh(crownGeo, new THREE.MeshBasicMaterial({ color: 0x0a1614, toneMapped: false, fog: false }));
    crown.position.set(p.x, y + 32.4, p.z);
    crown.scale.setScalar(0.55);
    parent.add(beam, crown);
    lit.push({ id, beam, crown, k: 0, on: false });
  });

  // road gates where the four roads enter the zone
  const gates: [string, number, number][] = [['gate_south', 0, PAL.indigo], ['gate_north', 0, PAL.cream], ['gate_west', Math.PI / 2, PAL.bone], ['gate_east', Math.PI / 2, PAL.madder]];
  for (const [id, yaw, col] of gates) {
    const p = POI[id];
    if (p) roadGate(A, p.x, p.z, yaw, col);
  }
  for (const r of ROADS) {
    const n = r.pts.length;
    // way-markers down each road
    for (let i = 1; i < n - 1; i += 2) cairn(A, r.pts[i][0] + 4.5, r.pts[i][1] + 1.5, 1.5, PAL.saffron);
  }

  // the broken caravan at the start of the Salt Road
  const wc = site('wreck_watercart') ?? { x: 13, z: 208, y: 0 };
  cart(A, wc.x + 1.6, wc.z, 0.5, { wreck: true, load: 'water' });
  cart(A, wc.x - 7, wc.z + 9, 2.2, { wreck: true, load: 'goods' });
  cart(A, wc.x + 6, wc.z + 14, -0.6, { wreck: true, load: 'none' });
  carcass(A, wc.x - 3, wc.z + 4, 1.1, 1.3);
  goods(A, wc.x + 4, wc.z + 5, 5, 1.8);
  goods(A, wc.x - 4, wc.z - 3, 3, 1.4);

  // rest camps
  const palettes: [number, number][] = [[PAL.cream, PAL.madder], [PAL.cream, PAL.indigo], [PAL.saffron, PAL.teal], [PAL.cream, PAL.sage]];
  let ci = 0;
  for (const it of ((G.interact as any)?.list ?? []) as { id: string; kind: string; x: number; y: number; z: number }[]) {
    if (it.kind === 'campfire') {
      if (it.id === ERG_REST.id) continue;
      ci++;
      if (it.id === KESH_REST.id) keshCamp(A, it.x, it.z);
      else camp(A, it.x, it.z, ci, palettes[ci % 4], it.id === 'rest_broken_caravan' ? -1.9 : undefined);
      continue;
    }
    if (it.kind === 'caller') {
      standingStones(A, it.x, it.z, 9, 7.5, 1.5, 3);
      callerDish(A,it.x,it.z);
      continue;
    }
    if (it.kind === 'spire_conductor') { conductor(A, it.x, it.z); continue; }
    if (it.kind === 'dungeon_enter') {
      const y = A.h(it.x, it.z);
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * Math.PI * 2, r = 10.5, h = 2.5 + ((k * 7) % 4) * 1.3, px = it.x + Math.sin(a) * r, pz = it.z + Math.cos(a) * r, py = A.h(px, pz);
        b.cyl(px, py - 1, pz, 0.7, 0.85, h + 1, { seg: 8, color: STONE, color2: STONE_D, surf: S.STONE, ground: py, tint: 0.1 });
        if (k % 3 === 0) { b.cyl(px, py + h, pz, 0.95, 0.95, 0.35, { seg: 8, color: STONE_D, surf: S.STONE, ground: null }); lanternBody(b, px, py + h + 0.5, pz, 1.5); }
        A.post(px, py - 1, pz, h + 1, 0.8);
      }
      signpost(A, it.x + 12, it.z + 3, [0.4], 2.8);
      void y;
      continue;
    }
    if (it.kind === 'gate') {
      const y = A.h(it.x, it.z);
      b.frame(it.x, y, it.z, 0.3, () => {
        for (const s of [-1, 1]) b.box(s * 2.6, -1, 0, 1.4, 6.5, 1.4, { color: 0xa0624a, color2: 0xb87858, surf: S.STONE, taper: 0.15, ground: y });
        b.box(0, 5.2, 0, 6.8, 0.9, 1.5, { color: 0x8a5440, surf: S.STONE, ground: null });
        banner(A, 0, 0, 0, 0x8f1f1a, { y: 0 });
      });
      continue;
    }
    smallSite(A, it, ++ci);
  }
  for (const { x, z, height } of CRADLE_CAIRNS) cairn(A, x, z, height, PAL.cream);
  const group = A.finish(parent);
  group.traverse((o) => { (o as THREE.Mesh).frustumCulled = false; });

  let checkT = 0;
  return {
    update(dt: number) {
      checkT -= dt;
      if (checkT <= 0) {
        checkT = 0.5;
        for (const l of lit) l.on = !!G.story?.has?.(`spire_lit:${l.id}`);
      }
      const t = G.time.now;
      for (const l of lit) {
        l.k += ((l.on ? 1 : 0) - l.k) * Math.min(1, dt * 1.5);
        const k = l.k, pulse = 0.8 + 0.2 * Math.sin(t * 2.1 + l.beam.position.x);
        (l.beam.material as THREE.MeshBasicMaterial).color.setRGB(0.18 * k * pulse, 0.9 * k * pulse, 0.8 * k * pulse);
        l.beam.visible = k > 0.01;
        (l.crown.material as THREE.MeshBasicMaterial).color.setRGB(0.04 + 1.2 * k * pulse, 0.08 + 6 * k * pulse, 0.07 + 5.4 * k * pulse);
        l.crown.scale.setScalar(0.55 + k * (0.5 + 0.12 * Math.sin(t * 3.3)));
      }
    },
  };
}
