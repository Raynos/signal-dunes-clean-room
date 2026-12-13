import { beforeAll, describe, expect, test } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { WRECK_WAGON_LAYOUT, WRECK_WHEEL_RADIUS, detachedWreckWheelFrame, settledWreckFrame } from '../src/world/dressing/wreckWagons';
import { buildWorld } from './world';

beforeAll(async () => { await buildWorld(); }, 120_000);

describe('the broken caravan on the dune', () => {
  test.each(WRECK_WAGON_LAYOUT)('beds the $load wagon wheel, axle and loose rim', spec => {
    const w = {...spec,x: 13+spec.dx,z: 208+spec.dz};
    const ground = {h:(x:number,z:number)=>G.terrain.heightAt(x,z)};
    const body = settledWreckFrame(ground,w);
    const tyre = WRECK_WHEEL_RADIUS + .022;
    const height = (p: Vector3) => p.y - ground.h(p.x,p.z);
    const stump = new Vector3(w.lost*.82,.552,.112).applyMatrix4(body);
    expect(height(stump)).toBeGreaterThan(-.085);
    expect(height(stump)).toBeLessThan(.045);
    const points = Array.from({length: 20},(_,i) => {
      const a = Math.PI - .86 + 1.72*i/19;
      return new Vector3(-w.lost*.931,.67 + Math.cos(a)*tyre,.112+Math.sin(a)*tyre).applyMatrix4(body);
    });
    const clearance = Math.min(...points.map(height));
    expect(clearance).toBeGreaterThan(-.085);
    expect(clearance).toBeLessThan(.032);

    const loose = detachedWreckWheelFrame(ground,w);
    const rim = Array.from({length: 16},(_,i) => new Vector3(0,Math.cos(i*Math.PI/8)*tyre,Math.sin(i*Math.PI/8)*tyre).applyMatrix4(loose));
    expect(Math.max(...rim.map(p => Math.abs(height(p))))).toBeLessThan(.10);
  });
});
