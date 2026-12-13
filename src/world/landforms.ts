// Places the big rock landforms: mesa / butte cliffs around the heightfield plateaus, and arches.

import * as THREE from 'three';
import { tileMesh } from '../render/visibility';
import { G } from '../core/g';
import { addStaticGeometry } from '../core/physics';
import { MASSIFS, ARCHES } from './zone';
import { northRange } from './northRange';
import { saltRange } from './saltRange';
import { buildMassifGeometry, buildArchGeometry, makeRockMaterial, ROCK_PALETTES } from './rocks';

const IDENT = new THREE.Matrix4();

export interface Landforms {
  group: THREE.Group;
  mats: Record<string, THREE.ShaderMaterial>;
}

export function buildLandforms(): Landforms {
  const group = new THREE.Group();
  group.name = 'landforms';
  const mats = {
    red: makeRockMaterial(ROCK_PALETTES.red),
    tan: makeRockMaterial(ROCK_PALETTES.tan),
    ash: makeRockMaterial(ROCK_PALETTES.ash),
  };
  const paletteFor = (id: string) => (id === 'kite_roost' ? mats.ash : id === 'farseer' || id === 'lastwater_rock' ? mats.tan : mats.red);

  for (const m of MASSIFS) {
    const geo = buildMassifGeometry(m, G.terrain);
    const mesh = new THREE.Mesh(geo, paletteFor(m.id));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = m.id;
    tileMesh(mesh, 12, 0, 'cliff');
    group.add(mesh);
    addStaticGeometry(geo, IDENT);
  }
  for (const a of ARCHES) {
    const geo = buildArchGeometry(a, G.terrain);
    const mesh = new THREE.Mesh(geo, a.id === 'red_gate' ? mats.red : mats.tan);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = a.id;
    tileMesh(mesh, 12, 0, 'cliff');
    group.add(mesh);
    addStaticGeometry(geo, IDENT);
  }
  for (const mesh of group.children) mesh.userData.sunCaster = true;
  group.add(northRange(), saltRange());
  G.scene.add(group);
  return { group, mats };
}
