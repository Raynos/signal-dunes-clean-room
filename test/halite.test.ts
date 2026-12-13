import { expect, test } from 'vitest';
import { saltPlates } from '../src/render/halite';
import { biomeWeights, rawHeight } from '../src/world/height';
import { ZONE_HALF } from '../src/world/zone';

test('the pale basin crosses the world seam and drops away before the dune skyline', () => {
  for (let i = 0; i <= 12; i++) {
    const theta = Math.PI*.5*i/12, x = Math.cos(theta), z = Math.sin(theta);
    const d = (ZONE_HALF-172)/Math.max(x,z);
    const salt = (r:number) => biomeWeights(172+x*r,172+z*r).salt;
    expect(salt(d)).toBe(1);
    expect(salt(d+1)).toBeGreaterThan(.997);
    expect(salt(252)).toBe(0);
    const at = (r:number) => rawHeight(172+x*r,172+z*r);
    expect(Math.abs(at(d+.01)-at(d-.01))).toBeLessThan(.01);
    expect(Math.max(...[216,246,267,293,317].map(at))).toBeGreaterThan(at(d)+13);
  }
});

test('frosted lips are exposed above deep seams and filter to a level surface', () => {
  const tex = saltPlates();
  expect(tex).toBe(saltPlates());
  expect(tex.generateMipmaps).toBe(true);
  const {width, height, data} = tex.image;
  let open = 0, lips = 0, dark = 0, light = 0, sx = 0, sz = 0;
  for (let i=0;i<data.length;i+=4) {
    sx += data[i]; sz += data[i+1];
    if (data[i+3] < 25) { open++; dark += data[i+2]; }
    if (data[i+3] > 205) { lips++; light += data[i+2]; }
  }
  const n = width*height;
  expect(open/n).toBeGreaterThan(.01);
  expect(lips/n).toBeGreaterThan(.012);
  expect(light/lips-dark/open).toBeGreaterThan(30);
  expect(Math.abs(sx/n-127.5)+Math.abs(sz/n-127.5)).toBeLessThan(.45);
});
