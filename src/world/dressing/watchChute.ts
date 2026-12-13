import * as THREE from 'three';
import { G } from '../../core/g';
import { addStaticGeometry } from '../../core/physics';
import { DUST, S, Area } from './kit';
import { PAL } from './furniture';

// A sand-filled trough against the northeast face of Lastwater Rock. The archive and workshop
// remain on the south side. The toe opens on the service path behind the Warden's hall.
const SPINE = [
  [-29.9, 13.92, -13.65], [-26.8, 13.94, -15.48], [-22.4, 11.42, -17.39],
  [-17.4, 7.04, -18.83], [-12.3, 2.26, -19.20], [-7.2, -2.60, -19.17],
  [-2.3, -7.08, -18.71], [2.0, -10.52, -17.84], [6.3, -12.61, -16.27], [9.7, -13, -14.46],
] as const;
const SIDES = [-3.0, -2.58, -2.03, -1.52, -0.96, -0.54, 0, 0.54, 0.96, 1.52, 2.03, 2.58, 3.0];
const CROWN = [0.83, 0.58, 0.27, 0.12, 0.02, -0.017, 0, -0.017, 0.02, 0.12, 0.27, 0.58, 0.83];
const IDENTITY = new THREE.Matrix4();

export function watchChuteSpine(): { x: number; y: number; z: number }[] {
  return SPINE.map(([x, y, z], i) => ({ x, y: i === SPINE.length - 1 ? (G.terrain?.heightAt(x, z) ?? y) + 0.06 : y, z }));
}

function azimuth(s: ReturnType<typeof watchChuteSpine>, i: number): [number, number] {
  const a = s[Math.max(0, i - 1)], b = s[Math.min(s.length - 1, i + 1)];
  const size = Math.hypot(b.x - a.x, b.z - a.z);
  return [(b.z - a.z) / size, (a.x - b.x) / size];
}

function deckGeometry(position: number[], indices: number[], uv: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

export function buildWatchChute(parent: THREE.Object3D): void {
  const anchors = watchChuteSpine();
  const curve = new THREE.CatmullRomCurve3(anchors.map(({ x, y, z }) => new THREE.Vector3(x, y, z)));
  const divisions = (anchors.length - 1) * 4;
  const s = curve.getPoints(divisions);
  const A = new Area('lastwater-sand-chute', 533, DUST.sand, 'tan');
  const p: number[] = [], t: number[] = [], uv: number[] = [], sand: number[] = [];
  let run = 0;
  for (let i = 0; i < s.length; i++) {
    const row = s[i];
    const [nx, nz] = azimuth(s, i);
    if (i > 0) run += Math.hypot(row.x - s[i - 1].x, row.z - s[i - 1].z);
    const width = (0.85 + 0.12 * Math.sin(i * 0.1975)) * (1 + 0.55 * Math.max(0, 1 - (divisions - i) / 7));
    const fade = Math.min(1, i / 4.8, (divisions - i) / 4.8);
    for (let j = 0; j < SIDES.length; j++) {
      const offset = SIDES[j] * width;
      const z = row.z + nz * offset;
      const x = row.x + nx * offset;
      const shoulder = CROWN[j] * (0.89 + 0.11 * Math.sin(i * 0.79 + j * 0.37));
      const y = i === divisions ? A.h(x, z) + 0.055 : row.y + shoulder * fade;
      p.push(x, y, z);
      uv.push(offset, run);
      const grit = 0.93 + 0.035 * Math.sin(1.45 * run + 2.6 * offset) + 0.06 * Math.min(1, Math.abs(offset) / 2.4);
      sand.push(grit, grit, grit);
      if (i < s.length - 1 && j < SIDES.length - 1) {
        const a = i * SIDES.length + j;
        const b = a + SIDES.length;
        t.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  }
  const ribbon = deckGeometry(p, t, uv);
  ribbon.setAttribute('color', new THREE.Float32BufferAttribute(sand, 3));
  A.props.add(ribbon, null, { color: 0xc8aa87, color2: 0xc3a17d, surf: S.PLASTER, ground: null });
  ribbon.dispose();

  // A low shoulder of capstones at both edges thickens the silhouette and protects the slide.
  // Under the run, the retaining walls step outward so the chute reads as stone beside a cliff.
  const hull = [...p], hullFaces = [...t];
  const sides: number[] = [];
  const beds = [0, 0.09, 0.23, 0.36, 0.51, 0.70, 0.88, 1];
  for (const side of [-1, 1]) {
    const wall: number[] = [], wi: number[] = [], wu: number[] = [];
    const edge = side < 0 ? 0 : SIDES.length - 1;
    for (let i = 0; i < s.length; i++) {
      const j = (i * SIDES.length + edge) * 3;
      const [nx, nz] = azimuth(s, i);
      const x = p[j], y = p[j + 1], z = p[j + 2];
      const bottom = Math.min(y - 0.22, A.h(x, z) - 0.24);
      for (let k = 0; k < beds.length; k++) {
        const progress = beds[k];
        const at = i * beds.length + k;
        const outward = progress * 2.5 + 0.11 * Math.sin(0.95 * i + k) * Math.sin(progress * Math.PI);
        const cover = k % 2 === 0 ? 0.21 : -0.18;
        wall.push(x + nx * side * (outward + cover * progress), y + (bottom - y) * progress, z + nz * side * (outward + cover * progress));
        wu.push(i * 1.2, y + (bottom - y) * progress - 0.10 * x - 0.04 * z);
        if (i >= s.length - 1 || k >= beds.length - 1) continue;
        const n = at + beds.length;
        if (side < 0) wi.push(at, at + 1, n, at + 1, n + 1, n);
        else wi.push(at, n, at + 1, at + 1, n, n + 1);
      }
    }
    const flank = deckGeometry(wall, wi, wu);
    A.props.add(flank, null, { color: 0x986f55, color2: 0xa58066, surf: S.STONE, ground: null, tint: 0.04, ao: 0.21, double: true });
    const base = hull.length / 3;
    sides.push(base);
    hull.push(...wall);
    hullFaces.push(...wi.map((n) => n + base));
    flank.dispose();
  }
  // A closed support stops a save or rescue from interpreting the footing as a hidden room.
  for (let i = 0; i < s.length - 1; i++) {
    const end = i * beds.length + beds.length - 1;
    const l = sides[0] + end;
    const r = sides[1] + end;
    hullFaces.push(l, r, l + beds.length, r, r + beds.length, l + beds.length);
  }
  for (const row of [0, s.length - 1]) {
    const rim: number[] = [];
    for (let j = 0; j < SIDES.length; j++) rim.push(row * SIDES.length + j);
    for (let j = 1; j < beds.length; j++) rim.push(sides[1] + row * beds.length + j);
    for (let j = beds.length - 1; j > 0; j--) rim.push(sides[0] + row * beds.length + j);
    const centre = hull.length / 3;
    for (let a = 0; a < 3; a++) hull.push(rim.reduce((total, n) => total + hull[n * 3 + a], 0) / rim.length);
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i], b = rim[(i + 1) % rim.length];
      if (row === 0) hullFaces.push(centre, b, a);
      else hullFaces.push(centre, a, b);
    }
  }
  const solid = new THREE.BufferGeometry();
  solid.setAttribute('position', new THREE.Float32BufferAttribute(hull, 3));
  solid.setIndex(hullFaces);
  addStaticGeometry(solid, IDENTITY);
  solid.dispose();

  // A shop worker can recognize the chute by the worn cap and the two cloth strips at its mouth.
  const lip = anchors[1], [lx, lz] = azimuth(anchors, 1);
  for (const side of [-1, 1]) {
    const x = lip.x + lx * side * 2.15, z = lip.z + lz * side * 2.15;
    A.props.cyl(x, lip.y + 0.42, z, 0.07, 0.09, 1.4, { seg: 8, ground: null, color: PAL.woodDark, surf: S.WOOD });
    A.props.frame(x, lip.y + 1.23, z, 0.4, () => {
      A.props.box(-0.04, -0.36, -0.02, 0.48, 0.36, 0.036, { ground: null, color: side < 0 ? PAL.saffron : PAL.indigo, surf: S.CLOTH, sway: 0.08 });
    });
    A.post(x, lip.y + 0.25, z, 1.5, 0.11);
  }
  A.finish(parent);
}
