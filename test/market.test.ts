import { beforeAll, expect, it } from 'vitest';
import { type Mesh } from 'three';
import { G } from '../src/core/g';
import { FENN_CUP, FENN_STALL } from '../src/world/townTrades';
import { Batch, S, makePropMaterial } from '../src/world/dressing/kit';
import { JARS } from '../src/world/dressing/lastwaterCeramics';
import { MarketShade } from '../src/world/dressing/marketShade';
import { MarketPaving } from '../src/world/dressing/marketPaving';
import { waterJars, type WaterJar } from '../src/world/dressing/marketJars';
import { buildWorld } from './world';

let floor: MarketPaving, stock: WaterJar[];
beforeAll(async () => {
  await buildWorld();
  floor = new MarketPaving({ h: (x, z) => G.terrain.heightAt(x, z) }, new Batch());
  stock = waterJars(floor);
}, 120_000);

// A supporting line to the projected wheel profile, including the full
// wobble of the lip, and extra room on the handle side of an ewer.
function extent(j: WaterJar, angle: number) {
  const t = angle - j.yaw;
  const axial = Math.cos(t) * Math.sin(j.tilt), radial = Math.sqrt(1 - axial * axial);
  let span = 0;
  for (const [r, h] of JARS[j.kind]) span = Math.max(span, radial * r * 1.027 + axial * h);
  if (j.kind === 1) span = Math.max(span, .24 * Math.sin(t) + .664 * axial + .025);
  return j.x * Math.sin(angle) + j.z * Math.cos(angle) + span * j.scale;
}

it('fits all eleven vessels between one another and the posts', () => {
  expect(stock).toHaveLength(11);
  const posts: [number, number][] = [];
  for (const i of [-1, 1]) for (const k of [-1, 1]) posts.push([FENN_STALL.x + i * 1.54, FENN_STALL.z + k * 1.19]);
  for (const [i, a] of stock.entries()) {
    const shapes = stock.slice(i + 1).map(b => (d: number) => extent(b, d));
    for (const [x, z] of posts) shapes.push(d => x * Math.sin(d) + z * Math.cos(d) + .095);
    for (const [j, other] of shapes.entries()) {
      let gap = -Infinity;
      for (let n = 0; n < 180; n++) {
        const d = n * Math.PI / 90;
        gap = Math.max(gap, -extent(a, d) - other(d + Math.PI));
      }
      expect(gap, 'piece ' + i + ' against ' + (i + j + 1)).toBeGreaterThan(.01);
    }
  }
});

it('the two actual meshes share the fitted wheel centres and the serving waterline', () => {
  const y = G.terrain.heightAt(FENN_STALL.x, FENN_STALL.z);
  for (const name of ['lastwater:fenn-craft', 'lastwater:fenn-distant']) {
    const mesh = G.scene.getObjectByName(name) as Mesh;
    const p = mesh.geometry.getAttribute('position'), surface = mesh.geometry.getAttribute('aSurf');
    const nearest = (x: number, y: number, z: number, kind: number) => {
      let gap = Infinity;
      for (let i = 0; i < p.count; i++) if (surface.getX(i) % 16 === kind) {
        gap = Math.min(gap, Math.hypot(x - p.getX(i), y - p.getY(i), z - p.getZ(i)));
      }
      return gap;
    };
    for (const j of stock) expect(nearest(j.x, j.seat, j.z, S.CERAMIC)).toBeLessThan(.0002);
    expect(nearest(FENN_CUP.x, y + FENN_CUP.surface + FENN_CUP.waterline, FENN_CUP.z, S.GLASS)).toBeLessThan(.0002);
  }
});

it('the rendered contact patch reaches the tile beneath each jar', () => {
  const mesh = G.scene.getObjectByName('lastwater:fenn-craft') as Mesh;
  const p = mesh.geometry.getAttribute('position'), surface = mesh.geometry.getAttribute('aSurf');
  for (const [i, jar] of stock.entries()) {
    let min = Infinity;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), z = p.getZ(k), s = surface.getX(k) % 16;
      if (jar.braid ? s !== S.WOOD : s !== S.CERAMIC) continue;
      const dx = x - jar.x, dz = z - jar.z;
      const forward = dx * Math.sin(jar.yaw) + dz * Math.cos(jar.yaw);
      const side = dx * Math.cos(jar.yaw) - dz * Math.sin(jar.yaw);
      if (jar.tilt ? forward < .09 || forward > .64 || Math.abs(side) > .15 :
        Math.hypot(dx, dz) > (jar.braid || .20 * jar.scale) + .04) continue;
      min = Math.min(min, p.getY(k) - floor.h(x, z));
    }
    expect(min, 'seated piece ' + i).toBeGreaterThan(-.024);
    expect(min, 'contact at piece ' + i).toBeLessThan(.003);
  }
});

it('keeps spill and contact in separate planes and releases their one shared map', () => {
  const field = new MarketShade(G.terrain.heightAt(FENN_STALL.x, FENN_STALL.z), stock);
  const ordinary = makePropMaterial(), local = makePropMaterial(undefined, field);
  expect(makePropMaterial()).toBe(ordinary);
  expect(local.customProgramCacheKey()).not.toEqual(ordinary.customProgramCacheKey());
  const { data, width } = field.texture.image;
  const read = (x: number, z: number, channel: number) => {
    const span = channel < 2 ? 14 : 3.4, x0 = channel < 2 ? -17 : FENN_STALL.x - 1.7;
    const z0 = channel < 2 ? 26 : FENN_STALL.z - 1.9;
    const i = Math.floor(width * (x - x0) / span), j = Math.floor(width * (z - z0) / span);
    return data[4 * (i + width * j) + channel];
  };
  const { x, z } = FENN_CUP;
  const before = read(x, z, 0);
  expect(read(x, z, 2)).toBe(0);
  field.counter(x, z, 2, .52, true);
  expect(read(x, z, 2)).toBeGreaterThan(225);
  expect(read(x + .1, z + .093, 3)).toBeGreaterThan(160);
  expect(read(x, z, 0)).toBe(before);
  for (const jar of stock) {
    const offset = jar.tilt ? .37 * jar.scale : 0;
    expect(read(jar.x + offset * Math.sin(jar.yaw), jar.z + offset * Math.cos(jar.yaw), 0)).toBeGreaterThan(205);
  }
  expect(read(-7, 34, 0)).toBe(0);
  let freed = 0;
  field.texture.addEventListener('dispose', () => { freed++; });
  local.dispose();
  expect(freed).toBe(1);
});
