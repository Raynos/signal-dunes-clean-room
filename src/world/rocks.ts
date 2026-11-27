// Procedural rock: the stratified-stone material, and generators for mesa cliffs, arches,
// boulders and big blocky chunks (also used to build the Sleeper).

import * as THREE from 'three';
import { U, ATMO_PARS } from '../render/atmosphere';
import { mulberry32, noise2, fbm2, ridged2, smoothstep, clamp01, lerp, type Rng } from '../core/math';
import { massifD, massifTopY, type TerrainData } from './height';
import { type MassifDef, type ArchDef } from './zone';

// ---------------------------------------------------------------------------------------------
// Material
// ---------------------------------------------------------------------------------------------

export interface RockPalette {
  dark: number;
  light: number;
  /** Colour of sand that settles on ledges. */
  dust: number;
  /** Strata thickness scale (1 = default) and tilt. */
  strata?: number;
  /** 0..1 how much dust gathers on flat tops. */
  dustAmount?: number;
  /** Emissive veins (the Sleeper's signal scars). */
  vein?: number;
}

export const ROCK_PALETTES = {
  red: { dark: 0x8e5e48, light: 0xcf9c78, dust: 0xc69a6a, strata: 1, dustAmount: 0.8 },
  tan: { dark: 0x8d7458, light: 0xcfb28c, dust: 0xc69a6a, strata: 1.2, dustAmount: 0.9 },
  bone: { dark: 0x9a927e, light: 0xe2dccb, dust: 0x6a5c5c, strata: 0.5, dustAmount: 0.5 },
  ash: { dark: 0x62565a, light: 0x9c8e90, dust: 0x8a7a78, strata: 0.8, dustAmount: 0.7 },
  sleeper: { dark: 0x4f4034, light: 0x9a7f66, dust: 0xb08a62, strata: 1.6, dustAmount: 0.75 },
  vault: { dark: 0x3d3a44, light: 0x77727f, dust: 0x8a7a66, strata: 0.6, dustAmount: 0.3 },
} satisfies Record<string, RockPalette>;

const ROCK_VERT = /* glsl */ `
#include <common>
#include <shadowmap_pars_vertex>
attribute float aDust;
attribute vec3 aTexOff;
uniform float uLocalTex;
varying vec3 vWorld;
varying vec3 vTex;
varying vec3 vNTex;
varying vec3 vN;
varying float vDust;
void main() {
  vec4 wp = vec4(position, 1.0);
  vec3 n = normal;
  vDust = aDust;
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
    n = mat3(instanceMatrix) * n;
  #endif
  wp = modelMatrix * wp;
  n = normalize(mat3(modelMatrix) * n);
  vWorld = wp.xyz;
  vN = n;
  // Moving things (the Sleeper) texture in their own space so the stone does not swim.
  vTex = uLocalTex > 0.5 ? position + aTexOff : wp.xyz;
  vNTex = uLocalTex > 0.5 ? normal : n;
  vec4 worldPosition = wp;
  vec4 mvPosition = viewMatrix * wp;
  gl_Position = projectionMatrix * mvPosition;
  vec3 transformedNormal = normalize(mat3(viewMatrix) * n);
  #include <shadowmap_vertex>
}`;

const ROCK_FRAG = /* glsl */ `
precision highp float;
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
${ATMO_PARS}
uniform sampler2D uNoiseTex;
uniform vec3 uDark;
uniform vec3 uLight;
uniform vec3 uDust;
uniform float uStrata;
uniform float uDustAmount;
uniform vec3 uVein;
uniform float uVeinGlow;
uniform float uGroundShadow;
uniform float uFacet;
varying vec3 vWorld;
varying vec3 vTex;
varying vec3 vNTex;
varying vec3 vN;
varying float vDust;

vec4 tri(vec3 p, vec3 bw, float s) {
  return texture2D(uNoiseTex, p.zy * s) * bw.x + texture2D(uNoiseTex, p.xz * s) * bw.y + texture2D(uNoiseTex, p.xy * s) * bw.z;
}

void main() {
  vec3 wp = vWorld;
  // Blend the smooth normal with the true face normal: reads as fractured, chiselled planes.
  vec3 faceN = normalize(cross(dFdx(wp), dFdy(wp)));
  vec3 Ns0 = normalize(vN);
  vec3 N = normalize(mix(Ns0, faceN, uFacet * smoothstep(0.25, 0.7, 1.0 - abs(Ns0.y)) * (1.0 - vDust)));
  vec3 V = cameraPosition - wp;
  float dist = length(V);
  V /= dist;
  vec3 tp = vTex;
  vec3 NT = normalize(vNTex);
  vec3 bw = pow(abs(NT), vec3(5.0));
  bw /= (bw.x + bw.y + bw.z);

  vec4 nLo = tri(tp, bw, 0.021);
  vec4 nMid = tri(tp, bw, 0.11);
  vec4 nHi = tri(tp, bw, 0.63);

  float nearK = 1.0 - smoothstep(30.0, 140.0, dist);
  // ---- strata: warped horizontal beds of differing hardness / colour ----
  float sy = tp.y + (texture2D(uNoiseTex, tp.xz * 0.017).r - 0.5) * 3.0 + dot(tp.xz, vec2(0.035, 0.022));
  sy *= uStrata;
  float b1 = texture2D(uNoiseTex, vec2(sy * 0.017, 0.31)).r;
  float b2 = texture2D(uNoiseTex, vec2(sy * 0.071, 0.57)).g;
  float b3 = texture2D(uNoiseTex, vec2(sy * 0.29, 0.83)).b;
  float steep = 1.0 - abs(NT.y);
  // broad colour beds, then thin contrasting bands inside them
  vec3 alb = mix(uDark, uLight, smoothstep(0.38, 0.62, b1));
  alb = mix(alb, uLight * 1.05, smoothstep(0.52, 0.7, b2) * 0.25);
  alb = mix(alb, uDark * 0.8, (1.0 - smoothstep(0.34, 0.42, b2)) * 0.4);
  // fine laminations
  float lam = sin(sy * 5.5 + b3 * 9.0) * 0.5 + 0.5;
  float lamAA = 1.0 - smoothstep(0.6, 2.0, fwidth(sy * 5.5));
  alb *= 1.0 - (lam * lam) * 0.16 * steep * lamAA;
  // bedding-plane partings: thin dark horizontal grooves
  float part = smoothstep(0.0, 0.06, abs(fract(sy * 0.42 + b2 * 1.5) - 0.5) - 0.43);
  alb *= 1.0 - part * 0.26 * steep;
  // desert varnish: dark vertical streaks down the faces
  vec2 sv = vec2(dot(tp.xz, normalize(vec2(-NT.z, NT.x) + 1e-4)) * 0.23, tp.y * 0.014);
  float streak = texture2D(uNoiseTex, sv).a * 0.6 + texture2D(uNoiseTex, sv * vec2(3.1, 1.0) + 0.2).r * 0.4;
  alb *= 1.0 - smoothstep(0.5, 0.74, streak) * 0.24 * steep;
  // mottling + close-up grain
  vec4 nFine = tri(tp, bw, 2.3);
  alb *= 0.8 + nMid.g * 0.22 + nHi.r * 0.2;
  alb *= 1.0 + (nFine.g - 0.5) * 0.3 * nearK;

  // ---- normal detail: bed ledges + grain ----
  vec3 Nd = N;
  Nd.y += ((b2 - 0.5) * 0.7 + (lam - 0.5) * 0.3 * lamAA - part * 0.5) * steep;
  Nd += (vec3(nMid.r, nMid.g, nMid.b) - 0.5) * 0.3;
  Nd += (vec3(nHi.g, nHi.b, nHi.a) - 0.5) * 0.5 * nearK;
  Nd += (vec3(nFine.r, nFine.b, nFine.a) - 0.5) * 0.35 * (1.0 - smoothstep(8.0, 40.0, dist));
  Nd = normalize(Nd);
  float seam = part;

  // ---- wind-blown sand settles on anything flat ----
  float dustK = smoothstep(0.55, 0.86, N.y + (nMid.b - 0.5) * 0.35 + (nHi.g - 0.5) * 0.12) * uDustAmount;
  // talus aprons are mostly drifted sand with rubble showing through
  dustK = max(dustK, smoothstep(0.36, 0.5, vDust + (nMid.r - 0.5) * 0.16 + (nHi.b - 0.5) * 0.3 + (nFine.r - 0.5) * 0.16));
  vec3 dustC = uDust * (0.86 + nHi.r * 0.2 + nFine.g * 0.12);
  // rock fragments scattered through the drift
  dustC = mix(dustC, uDark * 0.9, smoothstep(0.7, 0.78, nFine.a) * smoothstep(0.45, 0.6, nHi.a) * 0.7 * nearK);
  alb = mix(alb, dustC, dustK);
  Nd = normalize(mix(Nd, N, dustK * 0.7));

  // ---- lighting ----
  vec3 L = uSunDir;
  float ndl = max(dot(Nd, L), 0.0);
  float wrap = max(dot(N, L) * 0.5 + 0.5, 0.0);
  float sh = getShadowMask();
  sh *= mix(1.0, terrainShadow(wp, wp.y - 0.6), uGroundShadow);
  // crevice occlusion from the detail noise
  float occ = 0.6 + 0.4 * smoothstep(0.2, 0.6, nMid.r) ;
  occ *= 1.0 - seam * 0.25;
  vec3 amb = atmoAmbient(Nd) * occ;
  // warm bounce off the surrounding sand onto downward / shadowed faces
  amb += uSunColor * vec3(0.55, 0.3, 0.14) * 0.07 * (1.0 - N.y * 0.5) * (0.4 + 0.6 * wrap) * (1.0 - uUnderground);
  vec3 col = alb * (uSunColor * ndl * sh + amb);
  // dull stone sheen
  vec3 Hh = normalize(L + V);
  float fres = pow(1.0 - max(dot(Nd, V), 0.0), 4.0);
  col += uSunColor * pow(max(dot(Nd, Hh), 0.0), 26.0) * 0.07 * sh * (1.0 - dustK);
  float back = max(dot(-V, L), 0.0);
  col += alb * uSunColor * fres * (0.05 + 0.4 * back * back) * (0.15 + 0.85 * sh);
  col += alb * uAmbSky * fres * 0.22;

  // ---- signal veins (emissive) ----
  if (uVeinGlow > 0.001) {
    float v1 = abs(tri(tp, bw, 0.045).a - 0.5);
    float v2 = abs(tri(tp, bw, 0.016).r - 0.5);
    float vein = (1.0 - smoothstep(0.0, 0.022, v1)) * (1.0 - smoothstep(0.02, 0.1, v2));
    float pulse = 0.65 + 0.35 * sin(uTime * 1.3 + tp.y * 0.08);
    col += uVein * vein * uVeinGlow * pulse * 6.0;
    col = mix(col, col * 0.7, (1.0 - smoothstep(0.0, 0.06, v1)) * uVeinGlow * 0.5);
  }

  col = atmoFog(col, wp);
  gl_FragColor = vec4(col, 1.0);
}`;

export function makeRockMaterial(p: RockPalette, opts: { groundShadow?: boolean; side?: THREE.Side } = {}): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    vertexShader: ROCK_VERT,
    fragmentShader: ROCK_FRAG,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      ...U,
      uDark: { value: new THREE.Color(p.dark) },
      uLight: { value: new THREE.Color(p.light) },
      uDust: { value: new THREE.Color(p.dust) },
      uStrata: { value: p.strata ?? 1 },
      uDustAmount: { value: p.dustAmount ?? 0.8 },
      uVein: { value: new THREE.Color(p.vein ?? 0xff7a2a) },
      uVeinGlow: { value: 0 },
      uGroundShadow: { value: opts.groundShadow === false ? 0 : 1 },
      uFacet: { value: 0.22 },
      uLocalTex: { value: 0 },
    },
    lights: true,
    fog: false,
    side: opts.side ?? THREE.FrontSide,
  });
  return mat;
}

// ---------------------------------------------------------------------------------------------
// Mesa / butte / pinnacle cliffs
// ---------------------------------------------------------------------------------------------

/** Radius along a direction from the massif centre at which massifD == 1 (the rim). */
function rimRadius(m: MassifDef, dirX: number, dirZ: number): number {
  let lo = 0;
  let hi = (m.rx + m.rz) * 1.6;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (massifD(m, m.x + dirX * mid, m.z + dirZ * mid) < 1) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Cliff wall around a massif: follows the rim of the heightfield plateau, steps out in ledges
 * where harder beds protrude, breaks into buttresses and chimneys, and spreads into a talus
 * apron at the foot. Returned geometry is in world space.
 */
export function buildMassifGeometry(m: MassifDef, terrain: TerrainData): THREE.BufferGeometry {
  const perim = Math.PI * (m.rx + m.rz) * 1.1;
  const segs = Math.max(90, Math.min(320, Math.round(perim / 0.85)));
  const seed = Math.abs(Math.round(m.x * 13 + m.z * 7)) + 1;

  // Per-angle rim + base.
  const rim: number[] = [];
  const baseY: number[] = [];
  const topY: number[] = [];
  const dirs: [number, number][] = [];
  let minBase = Infinity;
  let maxTop = -Infinity;
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    dirs.push([dx, dz]);
    const r = rimRadius(m, dx, dz);
    rim.push(r);
    const ty = massifTopY(m, m.x + dx * r * 0.96, m.z + dz * r * 0.96);
    topY.push(ty);
    // Ground a little way outside the rim (where the talus lands).
    const gy = terrain.heightAt(m.x + dx * (r + 7), m.z + dz * (r + 7));
    baseY.push(gy);
    minBase = Math.min(minBase, gy);
    maxTop = Math.max(maxTop, ty);
  }

  const height = maxTop - minBase;
  const rows = Math.max(20, Math.min(90, Math.round(height / 0.8)));
  // Bed hardness per height band (shared around the whole massif so ledges run horizontally).
  const bandH = 7.5;
  const hardness = (y: number) => {
    const fb = y / bandH + noise2(y * 0.05, seed * 0.37, 77) * 0.6;
    const b0 = Math.floor(fb);
    const t = fb - b0;
    const h0 = hash1(b0 + seed * 3.1);
    const h1 = hash1(b0 + 1 + seed * 3.1);
    // Hard transitions between beds so ledges read as steps.
    const k = smoothstep(0.86, 0.99, t);
    return lerp(h0, h1, k);
  };

  const cols = segs;
  const capRows = 3;
  const vertCount = (rows + 1 + capRows) * cols;
  const pos = new Float32Array(vertCount * 3);
  const dust = new Float32Array(vertCount);
  const taper = m.kind === 'pinnacle' ? 0.3 : m.kind === 'butte' ? 0.07 : 0.02;
  // A short rubble skirt only. The heightfield is the ground everything stands on (enemies, camps,
  // quest sites), so the apron must not bury it: a big talus cone hid whatever was near a cliff.
  const talusFrac = m.kind === 'pinnacle' ? 0.08 : 0.1;
  const talusOut = Math.min(m.kind === 'mesa' ? 5 : 3.5, height * talusFrac * 1.25);

  for (let j = 0; j <= rows; j++) {
    const v = j / rows; // 0 = foot, 1 = rim
    for (let i = 0; i < cols; i++) {
      const [dx, dz] = dirs[i];
      const a = (i / cols) * Math.PI * 2;
      const by = baseY[i] - 2.5;
      const ty = topY[i] + 0.25;
      const y = lerp(by, ty, v);
      const hAbove = y - by;
      // Talus apron: a straight slope of rubble with a slightly concave toe.
      const tk = 1 - smoothstep(0, talusFrac, v);
      let out = talusOut * Math.pow(tk, 1.25);
      // Whole-body taper for buttes and pinnacles (wider low, narrower high), plus a slight batter.
      out += (1 - v) * (taper * rim[i] + 2.2);
      // Benches: only the hardest beds stand proud; the rest of the wall is sheer.
      const hard = hardness(y);
      const cliffK = smoothstep(talusFrac * 0.7, talusFrac * 1.1, v);
      const ledge = (Math.max(0, hard - 0.6) * 4.2 - Math.max(0, 0.3 - hard) * 1.6) * cliffK * (1 - smoothstep(0.9, 1, v));
      out += ledge;
      // Caprock: a hard lid that overhangs the wall a little.
      out += smoothstep(0.9, 0.94, v) * 1.5;
      // Buttresses and chimneys: vertical structure that varies slowly with height.
      const ang = a * (m.rx + m.rz) * 0.5; // ~metres along the perimeter
      const but = fbm2(ang * 0.045 + seed, y * 0.008, 2, 41) * 5.0 * smoothstep(0.05, 0.3, v);
      // Columnar jointing: the face breaks into vertical slabs, each set back by its own amount,
      // with dark open joints between them. Joint lines wander a little with height.
      const cw = 4.6;
      const cf = ang / cw + noise2(y * 0.03, seed, 59) * 0.35;
      const ci = Math.floor(cf);
      const ct = cf - ci;
      const colOff = (hash1(ci * 1.37 + seed) - 0.5) * 2.4 + (hash1(ci * 0.71 + Math.floor(y / 9) * 3.3 + seed) - 0.5) * 1.5;
      const joint = -(1 - smoothstep(0.0, 0.11, Math.min(ct, 1 - ct))) * 1.3;
      const colK = cliffK;
      const chim = -smoothstep(0.66, 0.9, ridged2(ang * 0.05 + seed * 0.3, y * 0.004 + 3.3, 2, 43)) * 3.2 * smoothstep(0.12, 0.4, v);
      const rough = noise2(ang * 0.6, y * 0.35, 45) * 0.4 + noise2(ang * 1.9, y * 1.1, 47) * 0.18;
      out += but + chim + rough + (colOff + joint) * colK;
      // Pull the very top in to meet the plateau rim.
      out *= 1 - smoothstep(0.9, 1, v) * 0.75;
      // Keep the wall outside the heightfield's own (near-vertical) rise.
      // The wall must stay outside the heightfield's own rise or the terrain pokes through.
      const r = rim[i] * (1.0 + 0.012) + Math.max(out + 1.7 * (1 - smoothstep(0.9, 1, v)), 0.0) + 0.3;
      const k = (j * cols + i) * 3;
      dust[j * cols + i] = Math.min(1, tk * 1.6);
      const px = m.x + dx * r;
      const pz = m.z + dz * r;
      let py = y;
      if (tk > 0) {
        // The apron sits on the real ground: its toe is buried, its head meets the wall.
        const g = terrain.heightAt(px, pz);
        const talusH = Math.max(0, lerp(by, ty, talusFrac) - g);
        const conform = g - 1.6 + (1 - Math.pow(tk, 0.8)) * (talusH + 1.6) + noise2(ang * 0.3, v * 9, 49) * 0.7 * tk;
        py = Math.min(Math.max(py, conform - 4), conform);
        py = lerp(py, conform, smoothstep(0, 0.5, tk));
      }
      pos[k] = px;
      pos[k + 1] = py;
      pos[k + 2] = pz;
      void hAbove;
    }
  }
  // Cap rows: fold over the rim onto the plateau so there is never a gap.
  for (let c = 1; c <= capRows; c++) {
    const j = rows + c;
    const inset = [0.96, 0.84, 0.69][c - 1];
    for (let i = 0; i < cols; i++) {
      const [dx, dz] = dirs[i];
      const r = rim[i] * inset;
      const x = m.x + dx * r;
      const z = m.z + dz * r;
      const k = (j * cols + i) * 3;
      pos[k] = x;
      pos[k + 1] = Math.max(terrain.heightAt(x, z), massifTopY(m, x, z)) + [0.2, 0.14, -0.3][c - 1];
      pos[k + 2] = z;
    }
  }
  const idx: number[] = [];
  const totalRows = rows + capRows;
  for (let j = 0; j < totalRows; j++) {
    for (let i = 0; i < cols; i++) {
      const i2 = (i + 1) % cols;
      const a = j * cols + i;
      const b = j * cols + i2;
      const c = (j + 1) * cols + i;
      const d = (j + 1) * cols + i2;
      // Outward-facing (angle increases counter-clockwise seen from +y looking down with z toward viewer).
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aDust', new THREE.BufferAttribute(dust, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

// ---------------------------------------------------------------------------------------------
// Arches
// ---------------------------------------------------------------------------------------------

/** A natural arch: a noisy tube swept along a flattened parabola from foot A to foot B. */
export function buildArchGeometry(a: ArchDef, terrain: TerrainData): THREE.BufferGeometry {
  const ya = terrain.heightAt(a.ax, a.az) - 3;
  const yb = terrain.heightAt(a.bx, a.bz) - 3;
  const top = Math.max(ya, yb) + 3 + a.rise;
  const along = 46;
  const around = 18;
  const pos = new Float32Array((along + 1) * around * 3);
  const dx = a.bx - a.ax;
  const dz = a.bz - a.az;
  const len = Math.hypot(dx, dz);
  const ux = dx / len;
  const uz = dz / len;
  const sx = -uz; // sideways
  const sz = ux;
  const seed = Math.abs(a.ax * 3 + a.az);
  const centre = (t: number, out: THREE.Vector3) => {
    // Super-elliptic arch: steep legs, broad flat crown.
    const s = t * 2 - 1;
    const yN = Math.pow(1 - Math.pow(Math.abs(s), 2.6), 1 / 2.2);
    const base = lerp(ya, yb, t);
    const wob = noise2(t * 3.1, seed, 51) * 1.4;
    out.set(a.ax + dx * t + sx * wob, base + (top - base) * yN, a.az + dz * t + sz * wob);
    return out;
  };
  const p = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const side = new THREE.Vector3(sx, 0, sz);
  const up = new THREE.Vector3();
  for (let i = 0; i <= along; i++) {
    const t = i / along;
    centre(t, p);
    centre(Math.min(1, t + 0.01), p2);
    tan.copy(p2).sub(centre(Math.max(0, t - 0.01), up)).normalize();
    up.crossVectors(side, tan).normalize();
    // Thicker at the feet, thinner over the crown; deeper than it is wide.
    const s = Math.abs(t * 2 - 1);
    const thick = a.thick * (0.62 + 0.75 * s * s) * (0.85 + 0.3 * noise2(t * 5, seed + 9, 53));
    for (let j = 0; j < around; j++) {
      const ang = (j / around) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const bump = 1 + 0.26 * noise2(t * 9 + ca * 1.7, sa * 1.7 + seed, 55) + 0.1 * noise2(t * 31 + ca * 4, sa * 4, 57);
      // Blocky cross-section (super-ellipse) so it reads as bedded stone, not a pipe.
      const se = Math.pow(Math.pow(Math.abs(ca), 3.2) + Math.pow(Math.abs(sa), 3.2), -1 / 3.2);
      const rw = thick * 0.5 * 1.25 * se * bump;
      const rh = thick * 0.5 * se * bump;
      const k = (i * around + j) * 3;
      pos[k] = p.x + side.x * ca * rw + up.x * sa * rh;
      pos[k + 1] = p.y + side.y * ca * rw + up.y * sa * rh;
      pos[k + 2] = p.z + side.z * ca * rw + up.z * sa * rh;
    }
  }
  const idx: number[] = [];
  for (let i = 0; i < along; i++) {
    for (let j = 0; j < around; j++) {
      const j2 = (j + 1) % around;
      const A = i * around + j;
      const B = i * around + j2;
      const C = (i + 1) * around + j;
      const D = (i + 1) * around + j2;
      idx.push(A, B, C, B, D, C);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------------------------
// Boulders and chunks
// ---------------------------------------------------------------------------------------------

/**
 * A boulder: a subdivided cube pushed toward a blocky super-ellipsoid, cut by a few random
 * planes (fracture faces), bedded, and roughened. Unit-ish size (radius ~1).
 */
export function buildBoulderGeometry(seed: number, opts: { detail?: number; blocky?: number; flat?: number; strata?: number } = {}): THREE.BufferGeometry {
  const rng = mulberry32(seed * 7919 + 13);
  const detail = opts.detail ?? 10;
  const geo = new THREE.BoxGeometry(2, 2, 2, detail, detail, detail);
  // Weld so the displaced cube has no seams.
  const merged = mergeVerts(geo);
  const pos = merged.getAttribute('position') as THREE.BufferAttribute;
  const blocky = opts.blocky ?? 3.2;
  const flat = opts.flat ?? 1;
  const planes: { n: THREE.Vector3; d: number }[] = [];
  const nPlanes = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < nPlanes; i++) {
    const n = new THREE.Vector3(rng() * 2 - 1, (rng() * 2 - 1) * 0.6, rng() * 2 - 1).normalize();
    planes.push({ n, d: 0.62 + rng() * 0.28 });
  }
  const v = new THREE.Vector3();
  const sx = 0.75 + rng() * 0.6;
  const sy = (0.55 + rng() * 0.5) * flat;
  const sz = 0.75 + rng() * 0.6;
  const strata = opts.strata ?? 0.06;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Cube -> super-ellipsoid
    const l = Math.pow(Math.pow(Math.abs(v.x), blocky) + Math.pow(Math.abs(v.y), blocky) + Math.pow(Math.abs(v.z), blocky), 1 / blocky);
    v.multiplyScalar(1 / Math.max(l, 1e-4));
    // Fracture planes clip it
    for (const p of planes) {
      const dd = v.dot(p.n) - p.d;
      if (dd > 0) v.addScaledVector(p.n, -dd);
    }
    // Lumps
    const n1 = fbm2(v.x * 1.3 + seed, v.y * 1.3 + v.z * 0.9, 3, 61) * 0.2;
    const n2 = noise2(v.x * 4 + v.z * 3.1, v.y * 4 + seed, 63) * 0.05;
    const len = v.length();
    v.multiplyScalar((len + n1 + n2) / Math.max(len, 1e-4));
    // Bedding steps
    const bed = Math.sin(v.y * 9 + seed) * strata;
    v.x *= 1 + bed;
    v.z *= 1 + bed;
    v.set(v.x * sx, v.y * sy, v.z * sz);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** Weld coincident vertices (position only). */
export function mergeVerts(geo: THREE.BufferGeometry, tol = 1e-4): THREE.BufferGeometry {
  const src = geo.getAttribute('position') as THREE.BufferAttribute;
  const index = geo.getIndex();
  const map = new Map<string, number>();
  const outPos: number[] = [];
  const remap = new Uint32Array(src.count);
  const inv = 1 / tol;
  for (let i = 0; i < src.count; i++) {
    const x = src.getX(i), y = src.getY(i), z = src.getZ(i);
    const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
    let id = map.get(key);
    if (id === undefined) {
      id = outPos.length / 3;
      outPos.push(x, y, z);
      map.set(key, id);
    }
    remap[i] = id;
  }
  const outIdx: number[] = [];
  const n = index ? index.count : src.count;
  for (let i = 0; i < n; i += 3) {
    const a = remap[index ? index.getX(i) : i];
    const b = remap[index ? index.getX(i + 1) : i + 1];
    const c = remap[index ? index.getX(i + 2) : i + 2];
    if (a !== b && b !== c && a !== c) outIdx.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
  out.setIndex(outIdx);
  return out;
}

export function rngRock(rng: Rng): number {
  return Math.floor(rng() * 1e6);
}
void clamp01;
