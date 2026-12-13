// The Undercroft, drawn: every layout shape as dressed stone lit by the layout's own lights
// (braziers, signal glass, the crack of daylight over the landing) plus the player's lantern;
// stairs from the ramps; doors, the collapsing plate, chimes and chests follow G.dungeon's state.
import * as THREE from 'three';
import { G } from '../core/g';
import { U } from './atmosphere';
import type { BoxShape, CylShape, UndercroftLayout } from '../dungeon/layout';

const MAT_ID: Record<string, number> = { stone_block: 0, carved: 1, sand_floor: 2, bronze: 3, signal_glass: 4, mural: 5, rubble: 6, stair: 7, wood: 8 };
const MAXL = 20;

const VERT = /* glsl */ `
attribute float aMat;
uniform vec4 uLPos[${MAXL}];
uniform vec3 uLCol[${MAXL}];
varying vec3 vW; varying vec3 vN; varying vec3 vLight; varying float vMat;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  vMat = aMat;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < ${MAXL}; i++) {
    vec3 d = uLPos[i].xyz - w.xyz;
    float dist = length(d);
    float r = uLPos[i].w;
    float att = max(0.0, 1.0 - dist / r);
    att = att * att / (1.0 + dist * dist * 0.02);
    float nl = max(dot(vN, d / max(dist, 0.001)), 0.0) * 0.8 + 0.2;
    acc += uLCol[i] * att * nl;
  }
  vLight = acc;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
uniform vec3 uLantern;
uniform vec3 uLanternCol;
uniform float uGlass;
uniform float uOffset;
varying vec3 vW; varying vec3 vN; varying vec3 vLight; varying float vMat;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.6 + vnoise(p * 2.3) * 0.28 + vnoise(p * 5.1) * 0.12; }
// running-bond blocks: returns x = distance to the joint (m), y = per-block random
vec2 blocks(vec2 uv, vec2 size) {
  vec2 b = uv / size;
  b.x += 0.5 * mod(floor(b.y), 2.0);
  vec2 f = fract(b), id = floor(b);
  float e = min(min(f.x, 1.0 - f.x) * size.x, min(f.y, 1.0 - f.y) * size.y);
  return vec2(e, hash(id));
}
void main() {
  vec3 n = normalize(vN);
  vec3 an = abs(n);
  bool flat_ = an.y > 0.6;
  vec2 uv = flat_ ? vW.xz : (an.x > an.z ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y));
  float grain = fbm(uv * 3.0);
  float big = fbm(uv * 0.35 + 7.0);
  vec3 alb; float spec = 0.04; vec3 emis = vec3(0.0); float rough = 0.9;
  int m = int(vMat + 0.5);
  if (m == 0 || m == 7) {
    vec2 bl = flat_ ? blocks(uv, vec2(1.8, 1.8)) : blocks(uv, vec2(3.0, 1.5));
    float joint = smoothstep(0.0, 0.06, bl.x);
    alb = mix(vec3(0.27, 0.235, 0.20), vec3(0.44, 0.39, 0.32), bl.y * 0.6 + grain * 0.4);
    alb *= 0.72 + 0.28 * big;
    alb *= mix(0.32, 1.0, joint) * (0.9 + 0.1 * smoothstep(0.06, 0.2, bl.x));
    if (flat_ && n.y > 0.0) { // drifted sand in the low corners of the flags
      float drift = smoothstep(0.52, 0.74, fbm(uv * 0.22 + 3.0) + (1.0 - joint) * 0.2);
      alb = mix(alb, vec3(0.62, 0.47, 0.30) * (0.85 + 0.15 * grain), drift * 0.8);
    }
    if (m == 7) alb *= 0.88 + 0.12 * smoothstep(0.0, 0.3, fract(vW.y * 3.0));
  } else if (m == 1) {
    // carved courses with a frieze of signal glyphs
    vec2 bl = blocks(uv, vec2(1.2, 0.6));
    alb = mix(vec3(0.36, 0.29, 0.22), vec3(0.52, 0.43, 0.32), bl.y * 0.5 + grain * 0.5);
    alb *= mix(0.4, 1.0, smoothstep(0.0, 0.04, bl.x));
    vec2 g = uv * vec2(1.6, 1.6);
    vec2 gi = floor(g), gf = fract(g);
    float pick = hash(gi + 11.0);
    float line = 0.0;
    if (pick > 0.45) {
      float a = hash(gi + 3.0), b = hash(gi + 5.0);
      line = max(line, step(abs(gf.x - (0.25 + a * 0.5)), 0.035) * step(0.2, gf.y) * step(gf.y, 0.8));
      line = max(line, step(abs(gf.y - (0.3 + b * 0.4)), 0.035) * step(0.2, gf.x) * step(gf.x, 0.25 + a * 0.5));
      line = max(line, step(abs(length(gf - vec2(0.7, 0.3 + b * 0.4)) - 0.12), 0.03) * step(0.6, a));
    }
    alb *= 1.0 - line * 0.55;
    emis = vec3(0.15, 0.85, 0.75) * line * (0.05 + 0.5 * uGlass) * (0.6 + 0.4 * sin(uTime * 1.3 + gi.x * 0.7 + gi.y));
  } else if (m == 2) {
    float rip = sin(uv.x * 5.0 + fbm(uv * 0.6) * 5.0) * 0.5 + 0.5;
    alb = vec3(0.60, 0.46, 0.30) * (0.8 + 0.2 * rip) * (0.85 + 0.15 * grain);
  } else if (m == 3) {
    float pat = fbm(uv * 1.7 + 2.0);
    alb = mix(vec3(0.34, 0.22, 0.10), vec3(0.16, 0.30, 0.25), smoothstep(0.45, 0.7, pat));
    float rivet = smoothstep(0.07, 0.05, length(fract(uv * 1.6) - 0.5));
    alb += vec3(0.25, 0.18, 0.08) * rivet;
    float band = step(0.9, fract(uv.y * 0.8)) + step(0.94, fract(uv.x * 0.8));
    alb = mix(alb, vec3(0.42, 0.30, 0.13), clamp(band, 0.0, 1.0) * 0.7);
    spec = 0.5; rough = 0.45;
  } else if (m == 4) {
    float streak = fbm(vec2(uv.x * 2.0, uv.y * 0.5 - uTime * 0.25));
    float pulse = 0.65 + 0.35 * sin(uTime * 2.1 + vW.y * 0.8);
    alb = vec3(0.05, 0.16, 0.16);
    emis = mix(vec3(0.05, 0.5, 0.45), vec3(0.5, 1.0, 0.9), streak) * (0.25 + 1.5 * uGlass * pulse) * (0.4 + streak);
    spec = 0.6; rough = 0.2;
  } else if (m == 5) {
    // the mural: three friezes, the kneeling mountain between two rows of singers
    vec2 q = uv;
    float fy = fract(q.y * 0.33);
    float row = floor(q.y * 0.33);
    vec3 ground = mix(vec3(0.50, 0.36, 0.22), vec3(0.42, 0.28, 0.18), grain);
    vec2 c = vec2(fract(q.x * 0.7) - 0.5, fy - 0.42);
    float fig = max(smoothstep(0.13, 0.11, length(c * vec2(1.0, 0.75) - vec2(0.0, 0.2))), step(abs(c.x), 0.08 + c.y * -0.25) * step(-0.36, c.y) * step(c.y, 0.14));
    float arm = step(abs(c.y - 0.05 - abs(c.x) * 0.9), 0.03) * step(abs(c.x), 0.3);
    vec3 ink = mod(row, 2.0) < 0.5 ? vec3(0.10, 0.16, 0.34) : vec3(0.48, 0.13, 0.08);
    alb = mix(ground, ink, max(fig, arm) * 0.9);
    float border = step(0.9, fy) + step(fy, 0.04);
    alb = mix(alb, vec3(0.62, 0.50, 0.22), clamp(border, 0.0, 1.0));
    alb *= 0.75 + 0.25 * big;
    emis = vec3(0.2, 0.9, 0.8) * arm * 0.12 * (0.5 + 0.5 * sin(uTime + q.x));
  } else if (m == 6) {
    alb = vec3(0.20, 0.16, 0.13) * (0.5 + grain);
  } else {
    float gr = fbm(vec2(uv.x * 9.0, uv.y * 0.8));
    alb = mix(vec3(0.20, 0.12, 0.07), vec3(0.36, 0.23, 0.13), gr);
  }

  vec3 toL = uLantern - vW;
  float dl = length(toL);
  vec3 ldir = toL / max(dl, 0.001);
  float latt = 1.0 / (1.0 + dl * dl * 0.035) * max(0.0, 1.0 - dl / 22.0);
  float lnl = max(dot(n, ldir), 0.0) * 0.85 + 0.15;
  vec3 v = normalize(cameraPosition - vW);
  vec3 h = normalize(ldir + v);
  float sp = pow(max(dot(n, h), 0.0), mix(60.0, 8.0, rough)) * spec;
  vec3 light = vLight + uLanternCol * latt * lnl + vec3(0.012, 0.011, 0.012);
  vec3 col = alb * light + uLanternCol * latt * sp + emis;
  col += vLight * spec * 0.25 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float d = length(cameraPosition - vW);
  col = mix(col, vec3(0.010, 0.012, 0.014), 1.0 - exp(-d * 0.011));
  gl_FragColor = vec4(col, 1.0);
}`;

const SPRITE_VERT = /* glsl */ `
attribute vec3 aCenter; attribute vec4 aInfo; // size, kind (0 glow, 1 flame, 2 shaft), level index, seed
attribute vec3 aColor;
uniform float uLvl[48];
uniform float uTime;
varying vec2 vUv; varying vec3 vCol; varying float vKind; varying float vSeed;
void main() {
  vUv = uv; vKind = aInfo.y; vSeed = aInfo.w;
  float lvl = uLvl[int(aInfo.z + 0.5)];
  // soft glows fade as the camera walks into them, or a brazier at arm's length fills the screen
  vCol = aColor * lvl * (aInfo.y < 0.5 ? smoothstep(2.0, 9.0, distance(cameraPosition, aCenter)) : 1.0);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = aInfo.y > 0.5 ? vec3(0.0, 1.0, 0.0) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = aInfo.x;
  vec2 o = uv - 0.5;
  vec3 p = aCenter + right * o.x * s * (aInfo.y > 1.5 ? 0.45 : (aInfo.y > 0.5 ? 0.6 : 1.0)) + up * (aInfo.y > 0.5 ? (uv.y) : o.y) * s * (aInfo.y > 1.5 ? -1.0 : 1.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SPRITE_FRAG = /* glsl */ `
precision highp float;
uniform float uTime;
varying vec2 vUv; varying vec3 vCol; varying float vKind; varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
void main() {
  float a;
  vec3 col = vCol;
  if (vKind < 0.5) {
    float d = length(vUv - 0.5) * 2.0;
    a = pow(max(0.0, 1.0 - d), 2.2);
  } else if (vKind < 1.5) {
    vec2 p = vUv;
    float nz = vnoise(vec2(p.x * 4.0 + vSeed * 9.0, p.y * 3.0 - uTime * 2.6)) * 0.6 + vnoise(vec2(p.x * 9.0, p.y * 6.0 - uTime * 4.2 + vSeed)) * 0.4;
    float w = (1.0 - p.y) * 0.42 * (0.7 + 0.5 * nz);
    float body = smoothstep(w, w * 0.3, abs(p.x - 0.5 + (nz - 0.5) * 0.18 * p.y));
    a = body * smoothstep(1.0, 0.25, p.y + (1.0 - nz) * 0.35) * smoothstep(0.0, 0.08, p.y);
    col = mix(col, col * vec3(1.6, 1.3, 0.8) + vec3(0.6, 0.45, 0.2), body * (1.0 - p.y) * 0.8);
  } else {
    float x = abs(vUv.x - 0.5) * 2.0;
    float dust = 0.75 + 0.25 * vnoise(vec2(vUv.x * 7.0, vUv.y * 5.0 + uTime * 0.12));
    a = pow(max(0.0, 1.0 - x), 1.6) * (1.0 - vUv.y * 0.85) * 0.11 * dust;
  }
  gl_FragColor = vec4(col * a, a);
}`;

class Builder {
  pos: number[] = []; nor: number[] = []; mat: number[] = []; idx: number[] = [];
  private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private n = new THREE.Vector3();
  /** Tessellated oriented box; faces are cut into ~cell-sized quads so vertex lighting has something to chew. */
  box(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw: number, pitch: number, mat: number, cell = 2.4) {
    this.q.setFromEuler(this.e.set(pitch, yaw, 0, 'YXZ'));
    const H = [hx, hy, hz];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const u = (ax + 1) % 3, w = (ax + 2) % 3;
      const nu = Math.max(1, Math.min(24, Math.ceil((H[u] * 2) / cell))), nw = Math.max(1, Math.min(24, Math.ceil((H[w] * 2) / cell)));
      const base = this.pos.length / 3;
      this.n.set(0, 0, 0).setComponent(ax, s).applyQuaternion(this.q);
      for (let j = 0; j <= nw; j++) for (let i = 0; i <= nu; i++) {
        this.v.setComponent(ax, s * H[ax]).setComponent(u, -H[u] + (i / nu) * H[u] * 2).setComponent(w, -H[w] + (j / nw) * H[w] * 2).applyQuaternion(this.q);
        this.pos.push(cx + this.v.x, cy + this.v.y, cz + this.v.z);
        this.nor.push(this.n.x, this.n.y, this.n.z);
        this.mat.push(mat);
      }
      for (let j = 0; j < nw; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
        if (s > 0) this.idx.push(a, b, d, a, d, c); else this.idx.push(a, d, b, a, c, d);
      }
    }
  }
  cyl(cx: number, cy: number, cz: number, r: number, hh: number, mat: number, seg = 12, rTop = r) {
    const rings = Math.max(1, Math.ceil((hh * 2) / 2.4)), base = this.pos.length / 3;
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2, t = j / rings, rr = r + (rTop - r) * t;
      this.pos.push(cx + Math.cos(a) * rr, cy - hh + t * hh * 2, cz + Math.sin(a) * rr);
      this.nor.push(Math.cos(a), 0, Math.sin(a));
      this.mat.push(mat);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1;
      this.idx.push(a, c, b, b, c, d);
    }
    const top = this.pos.length / 3;
    this.pos.push(cx, cy + hh, cz); this.nor.push(0, 1, 0); this.mat.push(mat);
    for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI * 2; this.pos.push(cx + Math.cos(a) * rTop, cy + hh, cz + Math.sin(a) * rTop); this.nor.push(0, 1, 0); this.mat.push(mat); }
    for (let i = 0; i < seg; i++) this.idx.push(top, top + 2 + i, top + 1 + i);
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aMat', new THREE.Float32BufferAttribute(this.mat, 1));
    g.setIndex(this.idx);
    return g;
  }
}

interface Mover { mesh: THREE.Mesh; id: string; y0: number; drop: number; k: number; kind: string }

export class DungeonVisual {
  readonly root = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private sprites: THREE.ShaderMaterial;
  private lpos: THREE.Vector4[] = [];
  private lcol: THREE.Color[] = [];
  private lvl = new Float32Array(48);
  private doors: Mover[] = [];
  private plate: THREE.Mesh | null = null;
  private plateY = 0;
  private lids: { mesh: THREE.Mesh; id: string; k: number }[] = [];
  private chimeBase = 0;
  private lantern = new THREE.PointLight(0xffc98a, 0, 16, 1.6);
  private near = new THREE.PointLight(0xff9a4a, 0, 20, 1.6);
  private fill = new THREE.AmbientLight(0x93a6b8, 0);
  private under = 0;
  private L: UndercroftLayout;

  constructor(parent: THREE.Object3D) {
    const L = (this.L = G.dungeon.layout as UndercroftLayout);
    for (let i = 0; i < MAXL; i++) {
      const l = L.lights[i];
      this.lpos.push(l ? new THREE.Vector4(l.x, l.y, l.z, l.range * 1.9) : new THREE.Vector4(0, -999, 0, 1));
      this.lcol.push(new THREE.Color(0, 0, 0));
    }
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        uTime: U.uTime, uLPos: { value: this.lpos }, uLCol: { value: this.lcol }, uGlass: { value: 0.4 },
        uLantern: { value: new THREE.Vector3() }, uLanternCol: { value: new THREE.Color(0, 0, 0) }, uOffset: { value: 0 },
      },
    });
    const b = new Builder();
    for (const s of L.shapes) {
      if (s.role === 'ramp' || s.role === 'door') continue;
      const m = MAT_ID[s.mat] ?? 0;
      if (s.kind === 'box') { const x = s as BoxShape; b.box(x.cx, x.cy, x.cz, x.hx, x.hy, x.hz, x.yaw, x.pitch, m); }
      else { const c = s as CylShape; b.cyl(c.cx, c.cy, c.cz, c.r, c.hh, m, c.mat === 'signal_glass' ? 8 : 14, c.mat === 'signal_glass' ? c.r * 0.72 : c.r); }
    }
    // stairs
    for (const r of L.ramps) {
      const dx = r.x1 - r.x0, dz = r.z1 - r.z0, len = Math.hypot(dx, dz), n = Math.max(2, r.steps), yaw = Math.atan2(dx, dz);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, top = r.y0 + (r.y1 - r.y0) * t + Math.abs(r.y1 - r.y0) / n * 0.25;
        b.box(r.x0 + dx * t, top - 0.6, r.z0 + dz * t, r.w / 2, 0.6, len / n / 2 + 0.01, yaw, 0, MAT_ID.stair, 3);
      }
    }
    // dressing: brazier stands, signal shards, column bases and capitals under the glass, rope
    L.lights.forEach((l) => {
      if (l.kind === 'brazier') {
        const fy = this.floorUnder(l.x, l.y, l.z);
        b.cyl(l.x, (fy + l.y - 0.5) / 2, l.z, 0.14, (l.y - 0.5 - fy) / 2, MAT_ID.bronze, 6);
        b.cyl(l.x, fy + 0.12, l.z, 0.55, 0.12, MAT_ID.bronze, 8, 0.3);
        b.cyl(l.x, l.y - 0.32, l.z, 0.3, 0.2, MAT_ID.bronze, 10, 0.72);
      } else if (l.kind === 'signal' || l.kind === 'glow') {
        const fy = this.floorUnder(l.x, l.y, l.z);
        b.cyl(l.x, fy + 0.2, l.z, 0.7, 0.2, MAT_ID.carved, 8, 0.55);
        b.cyl(l.x, (fy + 0.4 + l.y + 0.6) / 2, l.z, 0.3, (l.y + 0.6 - fy - 0.4) / 2, MAT_ID.signal_glass, 5, 0.05);
      }
    });
    for (const s of L.shapes) if (s.kind === 'cyl' && s.mat === 'signal_glass') {
      b.cyl(s.cx, s.cy - s.hh + 0.3, s.cz, s.r * 1.35, 0.3, MAT_ID.bronze, 8, s.r * 1.1);
      b.cyl(s.cx, s.cy + s.hh - 0.25, s.cz, s.r * 0.85, 0.25, MAT_ID.bronze, 8, s.r * 1.1);
    }
    const rope = L.points.exit_rope;
    if (rope) { b.cyl(rope.x, rope.y + 5, rope.z, 0.05, 5, MAT_ID.wood, 5); b.cyl(rope.x, rope.y + 0.25, rope.z, 0.22, 0.25, MAT_ID.wood, 6, 0.3); }
    const mesh = new THREE.Mesh(b.build(), this.mat);
    mesh.frustumCulled = false;
    this.root.add(mesh);

    // doors: slabs that sink into the floor; the gate is bars; the secret wall slides the same way
    for (const d of L.doors) {
      const db = new Builder(), m = MAT_ID[d.mat] ?? 3;
      if (d.kind === 'gate') {
        const nb = Math.round(d.w / 0.55);
        for (let i = 0; i <= nb; i++) db.cyl(-d.w / 2 + (i / nb) * d.w, d.h / 2, 0, 0.07, d.h / 2, MAT_ID.bronze, 5);
        for (const y of [0.25, d.h * 0.5, d.h - 0.25]) db.box(0, y, 0, d.w / 2, 0.08, 0.1, 0, 0, MAT_ID.bronze, 9);
      } else {
        db.box(0, d.h / 2, 0, d.w / 2, d.h / 2, d.thick / 2 - 0.05, 0, 0, m, 1.6);
        if (d.kind === 'door') { db.box(0, d.h * 0.5, 0, 0.12, d.h / 2 - 0.2, d.thick / 2, 0, 0, MAT_ID.stone_block, 9); db.cyl(0, d.h * 0.62, d.thick / 2 - 0.02, 0.7, 0.06, MAT_ID.signal_glass, 12); }
      }
      const dm = new THREE.Mesh(db.build(), this.mat);
      dm.position.set(d.x, d.y, d.z);
      dm.rotation.y = d.yaw;
      dm.frustumCulled = false;
      this.root.add(dm);
      this.doors.push({ mesh: dm, id: d.id, y0: d.y, drop: d.h + 0.2, k: 0, kind: d.kind });
    }
    // the collapsing plate
    const tr = L.traps.find((t) => t.kind === 'collapse');
    if (tr) {
      const pb = new Builder();
      pb.box(0, -0.2, 0, tr.hx ?? tr.r, 0.2, tr.hz ?? tr.r, 0, 0, MAT_ID.carved, 1.2);
      this.plate = new THREE.Mesh(pb.build(), this.mat);
      this.plate.position.set(tr.x, tr.y, tr.z);
      this.plateY = tr.y;
      this.root.add(this.plate);
    }
    // chests: a banded box and a lid that lifts
    for (const c of L.chests) {
      const cb = new Builder();
      cb.box(0, 0.35, 0, 0.7, 0.35, 0.42, 0, 0, MAT_ID.wood, 9);
      for (const x of [-0.5, 0, 0.5]) cb.box(x, 0.36, 0, 0.06, 0.37, 0.44, 0, 0, MAT_ID.bronze, 9);
      const base = new THREE.Mesh(cb.build(), this.mat);
      base.position.set(c.x, c.y, c.z); base.rotation.y = c.yaw;
      const lb = new Builder();
      lb.box(0, 0.12, 0.42, 0.72, 0.12, 0.44, 0, 0, MAT_ID.wood, 9);
      for (const x of [-0.5, 0, 0.5]) lb.box(x, 0.13, 0.42, 0.06, 0.14, 0.46, 0, 0, MAT_ID.bronze, 9);
      lb.cyl(0, 0.1, 0.86, 0.09, 0.05, MAT_ID.signal_glass, 6);
      const lid = new THREE.Mesh(lb.build(), this.mat);
      lid.position.set(0, 0.7, -0.42);
      base.add(lid);
      this.root.add(base);
      this.lids.push({ mesh: lid, id: c.id, k: 0 });
    }
    // chimes: bronze tubes on cords
    const cb = new Builder();
    for (const c of L.chimes) {
      cb.cyl(c.x, c.y, c.z, 0.13, 0.7 + (c.order % 3) * 0.12, MAT_ID.bronze, 8);
      cb.cyl(c.x, c.y + 2.2, c.z, 0.02, 1.5, MAT_ID.wood, 4);
      cb.cyl(c.x, c.y - 0.95 - (c.order % 3) * 0.12, c.z, 0.2, 0.04, MAT_ID.signal_glass, 8);
    }
    this.root.add(new THREE.Mesh(cb.build(), this.mat));

    // glows, flames, the shaft of daylight
    const sp: { c: number[]; info: number[]; col: number[] }[] = [];
    const col = new THREE.Color();
    const add = (x: number, y: number, z: number, size: number, kind: number, lvl: number, hex: number, mul = 1) => {
      col.setHex(hex).multiplyScalar(mul);
      sp.push({ c: [x, y, z], info: [size, kind, lvl, sp.length * 0.37 % 1], col: [col.r, col.g, col.b] });
    };
    L.lights.forEach((l, i) => {
      if (l.kind === 'brazier') { add(l.x, l.y - 0.2, l.z, 1.5, 1, i, 0xff8a30, 2.6); add(l.x, l.y + 0.3, l.z, 5, 0, i, l.color, 0.35); }
      else if (l.kind === 'crack') { add(l.x, l.y + 1.2, l.z, 9, 2, i, l.color, 0.8); add(l.x, l.y + 1, l.z, 3, 0, i, l.color, 0.25); }
      else add(l.x, l.y, l.z, 4.5, 0, i, l.color, 0.55);
    });
    this.chimeBase = MAXL;
    L.chimes.forEach((c, i) => add(c.x, c.y, c.z, 2.2, 0, this.chimeBase + i, 0x8ff0e0, 0.9));
    const sg = new THREE.BufferGeometry();
    const P: number[] = [], UV: number[] = [], C: number[] = [], I: number[] = [], K: number[] = [], IX: number[] = [];
    sp.forEach((s, n) => {
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(0, 0, 0); UV.push(u, v); C.push(...s.c); I.push(...s.info); K.push(...s.col); }
      IX.push(n * 4, n * 4 + 1, n * 4 + 2, n * 4, n * 4 + 2, n * 4 + 3);
    });
    sg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    sg.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    sg.setAttribute('aCenter', new THREE.Float32BufferAttribute(C, 3));
    sg.setAttribute('aInfo', new THREE.Float32BufferAttribute(I, 4));
    sg.setAttribute('aColor', new THREE.Float32BufferAttribute(K, 3));
    sg.setIndex(IX);
    this.sprites = new THREE.ShaderMaterial({
      vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, uniforms: { uTime: U.uTime, uLvl: { value: this.lvl } },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide,
    });
    const sm = new THREE.Mesh(sg, this.sprites);
    sm.frustumCulled = false;
    sm.renderOrder = 5;
    this.root.add(sm);

    this.root.visible = false;
    parent.add(this.root, this.lantern, this.near, this.fill);
  }

  private floorUnder(x: number, y: number, z: number): number {
    let best = -Infinity;
    for (const s of this.L.shapes) {
      if (s.kind !== 'box' || s.role !== 'floor') continue;
      const top = s.cy + s.hy;
      if (top <= y && top > best && Math.abs(x - s.cx) <= s.hx && Math.abs(z - s.cz) <= s.hz) best = top;
    }
    return best > -Infinity ? best : y - 3;
  }

  update(dt: number) {
    const D = G.dungeon;
    if (!D) return;
    const p = G.motor.pos, bnd = this.L.bounds;
    const inBox = p.x > bnd.min.x - 6 && p.x < bnd.max.x + 6 && p.z > bnd.min.z - 6 && p.z < bnd.max.z + 6 && p.y < bnd.max.y + 4;
    const want = D.inside || inBox ? 1 : 0;
    this.under += (want - this.under) * Math.min(1, dt * 3);
    if (this.under < 0.002 && !want) this.under = 0;
    U.uUnderground.value = G.titleActive ? 0 : this.under;
    this.root.visible = this.under > 0 || this.nearSink(p.x, p.z);
    this.lantern.intensity = 11 * this.under;
    this.fill.intensity = 0.55 * this.under;
    this.near.intensity = 0;
    if (!this.root.visible) return;

    const t = G.time.now;
    let nearI = -1, nearD = 1e9;
    for (let i = 0; i < this.L.lights.length && i < MAXL; i++) {
      const l = this.L.lights[i];
      let k = D.lightLevel(i) * l.intensity;
      if (l.kind === 'brazier') k *= 0.86 + 0.1 * Math.sin(t * 9 + i * 2.1) + 0.06 * Math.sin(t * 23 + i);
      else if (l.kind === 'signal') k *= 0.85 + 0.15 * Math.sin(t * 1.7 + i);
      else if (l.kind === 'crack') k *= 0.5;
      this.lcol[i].setHex(l.color).multiplyScalar(k * 1.15);
      this.lvl[i] = k / l.intensity;
      const d = (l.x - p.x) ** 2 + (l.y - p.y) ** 2 + (l.z - p.z) ** 2;
      if (d < nearD) { nearD = d; nearI = i; }
    }
    if (nearI >= 0) {
      const l = this.L.lights[nearI];
      this.near.position.set(l.x, l.y + 0.3, l.z);
      this.near.color.setHex(l.color);
      this.near.distance = l.range * 1.6;
      this.near.intensity = 26 * l.intensity * this.lvl[nearI] * this.under;
    }
    const st = D.state;
    for (let i = 0; i < this.L.chimes.length; i++) {
      const c = this.L.chimes[i], done = st.chords[c.chord - 1] || c.order < D.chordProgress[c.chord - 1];
      const tgt = done ? 1 : 0.06;
      const cur = this.lvl[this.chimeBase + i];
      this.lvl[this.chimeBase + i] = cur + (tgt - cur) * Math.min(1, dt * 6);
    }
    const chords = (st.chords[0] ? 1 : 0) + (st.chords[1] ? 1 : 0) + (st.chords[2] ? 1 : 0);
    this.mat.uniforms.uGlass.value = 0.35 + chords * 0.22;
    (this.mat.uniforms.uLantern.value as THREE.Vector3).set(p.x, p.y + 1.5, p.z);
    (this.mat.uniforms.uLanternCol.value as THREE.Color).setRGB(1.25, 1.0, 0.72).multiplyScalar(0.26 + 0.012 * Math.sin(t * 11));
    const cp = G.camera.position;
    const cdx = cp.x - p.x, cdz = cp.z - p.z, cl = Math.hypot(cdx, cdz) || 1;
    this.lantern.position.set(p.x + (cdx / cl) * 1.1, p.y + 1.9, p.z + (cdz / cl) * 1.1);

    for (const d of this.doors) {
      const open = D.doorOpen(d.id) ? 1 : 0;
      const moving = Math.abs(open - d.k) > 0.001;
      d.k += Math.sign(open - d.k) * Math.min(Math.abs(open - d.k), dt / 2.2);
      const e = d.k * d.k * (3 - 2 * d.k);
      d.mesh.position.y = d.y0 - e * d.drop + (moving ? Math.sin(t * 60) * 0.012 : 0);
      d.mesh.visible = d.k < 0.999;
    }
    if (this.plate) {
      const ps = D.plateState();
      if (ps === 0) { this.plate.position.y = this.plateY; this.plate.rotation.set(0, 0, 0); }
      else if (ps === 1) { this.plate.position.y = this.plateY + Math.sin(t * 70) * 0.03; this.plate.rotation.z = Math.sin(t * 43) * 0.012; }
      else { this.plate.position.y = Math.max(this.plateY - 9, this.plate.position.y - dt * 14); this.plate.rotation.z += dt * 0.6; }
    }
    for (const l of this.lids) {
      const open = st.chests[l.id] ? 1 : 0;
      l.k += (open - l.k) * Math.min(1, dt * 5);
      l.mesh.rotation.x = -l.k * 1.25;
    }
  }

  private nearSink(x: number, z: number): boolean {
    const s = this.L.surface;
    return Math.hypot(x - s.x, z - s.z) < 40;
  }
}
