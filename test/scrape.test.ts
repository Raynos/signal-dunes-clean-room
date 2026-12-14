import { beforeAll, expect, test } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { Area, S } from '../src/world/dressing/kit';
import { droversPack, PANNIER, SPILLED } from '../src/world/dressing/scrape';
import { buildWorld } from './world';

beforeAll(buildWorld,120_000);

test('the broken pack sits on the slope clear of the approach and the fallen jug rests on its shoulder', () => {
  const area=new Area('study',719);
  droversPack(area);
  const mat=new THREE.MeshBasicMaterial();
  const mesh=area.props.build(mat);
  const geo=mesh.geometry,p=geo.getAttribute('position'),surface=geo.getAttribute('aSurf');
  let touches=0, lowest=Infinity, bottom=Infinity, top=-Infinity;
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i);
    const height=p.getY(i)-G.terrain.heightAt(x,z);
    expect(Number.isFinite(height)).toBe(true);
    if(surface.getX(i)===S.CERAMIC && Math.hypot(x-SPILLED.x,z-SPILLED.z)<1) {
      lowest=Math.min(lowest,height);
      if(Math.abs(height)<.075)touches++;
    }
    if(Math.hypot(x-PANNIER.x,z-PANNIER.z)<.96) {
      bottom=Math.min(bottom,height);
      top=Math.max(top,height);
    }
    // The traveller runs from (-195,131) to (-222,128).
    if(height>.12)expect(Math.abs(z-(128+(x+222)/9))).toBeGreaterThan(.74);
  }
  expect(geo.index!.count/3).toBeLessThan(13000);
  expect(touches).toBeGreaterThan(5);
  expect(lowest).toBeCloseTo(-.051,2);
  expect(bottom).toBeLessThan(.02);
  expect(top).toBeGreaterThan(.7);
  expect(area.props.xf).toBeNull();
  geo.dispose();
  mat.dispose();
});
