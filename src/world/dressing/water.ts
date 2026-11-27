// Still desert water: depth-tinted, sky-reflecting, sun-glinting discs for the oasis pools.

import * as THREE from 'three';
import { G } from '../../core/g';
import { U, ATMO_PARS } from '../../render/atmosphere';

const VERT = /* glsl */ `
attribute float aDepth;
varying vec3 vW;
varying float vDepth;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz;
  vDepth = aDepth;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
precision highp float;
${ATMO_PARS}
uniform sampler2D uNoiseTex;
uniform vec3 uShallow;
uniform vec3 uDeep;
varying vec3 vW;
varying float vDepth;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  vec2 uv = vW.xz;
  float wind = 0.45 + uWind.y;
  vec3 n1 = texture2D(uNoiseTex, uv * 0.085 + uTime * vec2(0.011, 0.006) * wind).rgb;
  vec3 n2 = texture2D(uNoiseTex, uv * 0.27 - uTime * vec2(0.019, 0.013) * wind).rgb;
  vec3 n3 = texture2D(uNoiseTex, uv * 0.9 + uTime * vec2(0.03, -0.021)).rgb;
  vec2 slope = ((n1.rg - 0.5) * 0.5 + (n2.gb - 0.5) * 0.35 + (n3.br - 0.5) * 0.18) * 0.34 * wind;
  vec3 N = normalize(vec3(slope.x, 1.0, slope.y));
  float ndv = max(dot(N, V), 0.0);
  float fres = min(0.025 + 0.975 * pow(1.0 - ndv, 5.0), 0.58); // never a full mirror: the pool keeps its colour at a glance
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(R.y, 0.0, 1.0), 0.3)) * 0.82;
  float tsh = terrainShadow(vW, vW.y - 0.3);
  float sd = max(dot(R, uSunDir), 0.0);
  float glint = (pow(sd, 380.0) * 9.0 + pow(sd, 40.0) * 0.3) * tsh;
  float d = max(vDepth, 0.0);
  vec3 light = uAmbSky * 0.85 + uSunColor * max(uSunDir.y, 0.05) * 0.5 * (0.35 + 0.65 * tsh);
  vec3 body = mix(uShallow, uDeep, 1.0 - exp(-d * 1.15)) * light * 1.25;
  // caustic shimmer in the shallows
  float ca = smoothstep(0.55, 0.9, n2.r * n3.g * 2.2) * exp(-d * 1.6) * tsh;
  body += uSunColor * ca * 0.12;
  vec3 col = mix(body, sky, fres) + uSunColor * glint;
  float edge = smoothstep(0.0, 0.07, vDepth);
  float foam = (1.0 - smoothstep(0.02, 0.16, d)) * smoothstep(0.42, 0.62, n2.g + n3.r * 0.4);
  col = mix(col, light * vec3(0.92, 0.9, 0.82), foam * 0.35);
  float alpha = mix(1.0 - exp(-d * 2.6), 1.0, fres) * edge;
  alpha = max(alpha, foam * 0.5 * edge);
  col = atmoFog(col, vW);
  gl_FragColor = vec4(col, alpha);
}`;

let mat: THREE.ShaderMaterial | null = null;

/** A pool surface centred at (cx, cz), water level `y`, reaching out to radius `r` (clipped by the bank). */
export function makeWater(cx: number, cz: number, r: number, y: number, shallow = 0x3fa39a, deep = 0x0d3b46): THREE.Mesh {
  const rings = 12, seg = 36;
  const pos: number[] = [cx, y, cz], dep: number[] = [y - G.terrain.heightAt(cx, cz)], idx: number[] = [];
  for (let i = 1; i <= rings; i++) {
    const rr = (i / rings) * r;
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
      pos.push(x, y, z);
      dep.push(y - G.terrain.heightAt(x, z));
    }
  }
  for (let j = 0; j < seg; j++) idx.push(0, 1 + ((j + 1) % seg), 1 + j);
  for (let i = 1; i < rings; i++) {
    for (let j = 0; j < seg; j++) {
      const a = 1 + (i - 1) * seg + j, b = 1 + (i - 1) * seg + ((j + 1) % seg), c = a + seg, d = b + seg;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aDepth', new THREE.Float32BufferAttribute(dep, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { ...U, uShallow: { value: new THREE.Color(shallow) }, uDeep: { value: new THREE.Color(deep) } },
    });
  }
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'water';
  mesh.renderOrder = 2;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
