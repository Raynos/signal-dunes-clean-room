import * as THREE from 'three';
import { G } from '../../core/g';
import { hash2, noise2, smoothstep } from '../../core/math';
import type { TerrainMesh } from '../terrainMesh';
import { registerSave, requestSave } from '../../rpg/save';
import { PLAY_HALF } from '../zone';

interface Scour {
  x: number;
  z: number;
  angle: number;
  rear: boolean;
}

/** The compacted sand left under settled limbs. Tears point away from the body. */
export function buildSleeperScar(terrain: TerrainMesh): (dt: number) => void {
  let marks: Scour[] = [];
  let surface: THREE.DataTexture | undefined;
  let shown = false;
  let reading = 0;
  let settled = false;

  function repaint(next: Scour[]): void {
    marks = next;
    if (marks.length) surface ??= makeSurface();
    shown = marks.length > 0 && !G.trials?.current;
    terrain.setSleeperScars(shown ? marks : [], surface);
  }

  function imprint(): void {
    const body = G.uzur;
    if (!body || body.state !== 'dead' || marks.length || G.trials?.current) return;
    const feet = (body.contacts as readonly THREE.Vector3[]).flatMap(({ x, y, z }, i) => {
      const dx = x - body.root.x, dz = z - body.root.z;
      if (Math.hypot(dx, dz) < 8 || Math.abs(y - G.terrain.heightAt(x, z)) > 4.7) return [];
      return [{ x, z, angle: Math.atan2(dx, dz), rear: i >= 2 }];
    });
    const usable = deserialize(feet);
    if (!usable.length) return;
    repaint(usable);
    requestSave();
  }

  G.events?.on('story:cue', ({ id }) => {
    if (id === 'sleeper_settled' && !G.trials?.current) { settled = true; reading = 0; }
  });
  registerSave('sleeperScar', {
    save: () => marks,
    load: (data, { sameWorld }) => { reading = 0; settled = false; repaint(sameWorld ? deserialize(data) : []); },
    reset: () => { reading = 0; settled = false; repaint([]); },
  });
  return (dt) => {
    const memory = !!G.trials?.current;
    const visible = marks.length > 0 && !memory;
    if (visible !== shown) {
      shown = visible;
      terrain.setSleeperScars(shown ? marks : [], surface);
    }
    if (marks.length || memory || G.uzur?.state !== 'dead' || !(settled || G.story?.has('sleeper_defeated'))) return;
    // An older save, or a relocated world, needs one settled pose after the boss restores.
    reading += dt;
    if (reading > 0.8) imprint();
  };
}

function deserialize(data: unknown): Scour[] {
  if (!Array.isArray(data) || data.length > 4) return [];
  return data.filter((p): p is Scour => p && Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.angle)
    && typeof p.rear === 'boolean' && Math.abs(p.x) <= PLAY_HALF && Math.abs(p.z) <= PLAY_HALF);
}

function makeSurface(): THREE.DataTexture {
  const size = 128;
  const grain = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) / size - 0.5, z = (j + 0.5) / size;
    const wear = noise2(x * 18, z * 16, 169);
    const fan = (x + noise2(z * 3, 2.6, 18) * 0.12) / (0.25 + 0.15 * z);
    const dent = Math.hypot(fan, (z - 0.36) / (z < 0.36 ? 0.31 : 0.61));
    const weight = 1 - smoothstep(0.4, 1, dent + wear * 0.18);
    const rill = smoothstep(0.45, 0.92, Math.sin(fan * 33 + z * 5 + wear * 3.8)) * smoothstep(0.28, 0.73, z);
    const rolledShoulder = smoothstep(0.58, 0.91, dent) * (1 - smoothstep(0.91, 1.05, dent));
    const grit = hash2(i, j, 71);
    const rim = (1 - smoothstep(0.44, 0.49, Math.abs(x))) * (1 - smoothstep(0.93, 0.998, z));
    grain.set([weight * (0.82 + grit * 0.18) * rim * 255, rolledShoulder * rim * 255,
      rill * weight * rim * 255, 255], 4 * (j * size + i));
  }
  const map = new THREE.DataTexture(grain, size, size, THREE.RGBAFormat);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
