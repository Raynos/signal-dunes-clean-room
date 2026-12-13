import { describe, expect, test } from 'vitest';
import * as THREE from 'three';
import { titleLens } from '../src/entities/titleLens';
import { SLEEPER } from '../src/world/zone';

describe('Salt Road title', () => {
  test.each([[320,740],[393,852],[768,1024],[1024,768],[1440,900],[852,393],[2470,1000]])(
    'spire, hood and boots clear the interface at %i×%i', (w,h) => {
      const cam = new THREE.PerspectiveCamera(52,w/h,.1,1800);
      const feet = new THREE.Vector3(6,-.08,226);
      const crest = new THREE.Vector3(SLEEPER.x,SLEEPER.peakY,SLEEPER.z);
      for (let second = 0; second <= 32; second++) {
        titleLens(cam, feet, second);
        const p = feet.clone().project(cam);
        const q = feet.clone().add(new THREE.Vector3(0,1.87,0)).project(cam);
        const top = crest.clone().project(cam);
        expect(top.y).toBeLessThan(.99);
        expect(Math.abs(top.x)).toBeLessThan(.85);
        expect(Math.abs(p.y)).toBeLessThan(.93);
        expect(q.y).toBeLessThan(.35);
        if (w < h) {
          expect(top.x).toBeGreaterThan(.43);
          expect(p.y).toBeGreaterThan(-.57);
        } else if (w/h > 1.28) {
          expect(p.x).toBeGreaterThan(.32);
          expect(p.x).toBeLessThan(.64);
        }
      }
    });
});
