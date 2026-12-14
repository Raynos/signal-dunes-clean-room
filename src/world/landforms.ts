// Places the big rock landforms: mesa / butte cliffs around the heightfield plateaus, and arches.

import * as THREE from 'three';
import { tileMesh } from '../render/visibility';
import { G } from '../core/g';
import { addStaticGeometry } from '../core/physics';
import { MASSIFS, ARCHES } from './zone';
import { northRange } from './northRange';
import { saltRange } from './saltRange';
import { tollFrieze } from './toll';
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
    gate: makeRockMaterial(ROCK_PALETTES.red,{toll:tollFrieze()}),
    tan: makeRockMaterial(ROCK_PALETTES.tan),
    ash: makeRockMaterial(ROCK_PALETTES.ash),
  };
  function paletteFor(id: string) {
    if (id.startsWith('butte_gate_')) return mats.gate;
    if (id === 'kite_roost') return mats.ash;
    if (id === 'farseer' || id === 'lastwater_rock') return mats.tan;
    return mats.red;
  }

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
    const mesh = new THREE.Mesh(geo, a.id === 'red_gate' ? mats.gate : mats.tan);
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
