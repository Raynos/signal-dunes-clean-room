// The Singer: ninety metres of plated back, a four-petalled maw and two lines of song-lights.
// Pull-model: reads G.singer (segments, headDir, mouthOpen, song, bank, crossings) every frame and
// rebuilds one skin on the CPU. No gameplay here.
import * as THREE from 'three';
import { G } from '../core/g';
import { atmo } from './atmosphere';

const A = 18; // radial verts
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3();
const _col = new THREE.Color();

const C_BACK = 0x5e4a3a, C_GAP = 0x2c201b, C_FLANK = 0x7c6148, C_BELLY = 0xc2a882, C_BONE = 0xe8dcc0, C_THROAT = 0x3a1410;

export class SingerVisual {
  readonly mesh: THREE.Mesh;
  readonly glow: THREE.Mesh;
  private glowMat: THREE.MeshBasicMaterial;
  private R = 0;
  private pos!: Float32Array;
  private gpos!: Float32Array;
  private frames!: Float32Array; // per ring: P, right, up, T (12 floats) + radius
  private rad!: Float32Array;
  private finAt: number[] = [];
  private vFin = 0;
  private vPetal = 0;
  private vThroat = 0;
  private vTail = 0;
  private gThroat = 0;
  private dustT = 0;
  private built = false;

  constructor() {
    const raw = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
    // Ninety metres of animal is never a silhouette: the sand it swims in throws light up under
    // it and the sky fills its back, so the plates read on the shaded side too (the side a rider's
    // camera looks at whenever the sun is ahead).
    raw.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        /* glsl */ `
        #ifdef USE_FOG
        {
          vec3 wnF = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          float upF = wnF.y * 0.5 + 0.5;
          float day = clamp(dot(uSunColor, vec3(0.3333)), 0.3, 1.0);
          outgoingLight += diffuseColor.rgb * mix(vec3(0.62, 0.38, 0.22), vec3(0.30, 0.27, 0.32), upF) * 0.6 * day * (1.0 - uUnderground);
        }
        #endif
        #include <opaque_fragment>`,
      );
    };
    const mat = atmo(raw, { rim: 0.5 });
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.name = 'singer';
    this.glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.glow = new THREE.Mesh(new THREE.BufferGeometry(), this.glowMat);
    this.glow.frustumCulled = false;
    this.mesh.visible = this.glow.visible = false;
    G.scene.add(this.mesh, this.glow);
  }

  private build(S: number) {
    const R = (this.R = (S - 1) * 2 + 1);
    this.frames = new Float32Array(R * 12);
    this.rad = new Float32Array(R);
    for (let i = 2; i < S - 4; i++) this.finAt.push(i * 2, i * 2);
    const F = this.finAt.length;
    this.vTail = R * A;
    this.vFin = this.vTail + 1;
    this.vPetal = this.vFin + F * 3;
    this.vThroat = this.vPetal + 4 * 11;
    const n = this.vThroat + A + 1;
    this.pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const idx: number[] = [];
    const gapCol = new THREE.Color(C_GAP);
    const setc = (v: number, c: number, k = 1) => { _col.set(c); col[v * 3] = _col.r * k; col[v * 3 + 1] = _col.g * k; col[v * 3 + 2] = _col.b * k; };
    for (let k = 0; k < R; k++) {
      const mid = k & 1, u = k / (R - 1);
      for (let j = 0; j < A; j++) {
        const sa = Math.sin((j / A) * TAU), ca = Math.cos((j / A) * TAU);
        const base = sa > 0.42 ? C_BACK : sa > -0.35 ? C_FLANK : C_BELLY;
        // plates: dark seams on the in-between rings; mottling along the flanks
        const seam = mid && sa > -0.2 ? 0.5 : 1;
        const mott = 0.9 + 0.1 * Math.sin(k * 1.7 + j * 2.3) + (sa > 0.42 && Math.abs(ca) < 0.3 ? -0.12 : 0);
        _col.set(base).lerp(gapCol, mid && sa > -0.2 ? 0.55 : 0);
        const head = u < 0.06 ? 0.78 : 1;
        col[(k * A + j) * 3] = _col.r * mott * head * seam ** 0.2;
        col[(k * A + j) * 3 + 1] = _col.g * mott * head * seam ** 0.2;
        col[(k * A + j) * 3 + 2] = _col.b * mott * head * seam ** 0.2;
        if (k < R - 1) {
          const a = k * A + j, b = k * A + ((j + 1) % A), c = a + A, d = b + A;
          idx.push(a, b, c, b, d, c);
        }
      }
    }
    setc(this.vTail, C_GAP);
    for (let j = 0; j < A; j++) idx.push((R - 1) * A + j, (R - 1) * A + ((j + 1) % A), this.vTail);
    for (let f = 0; f < F; f++) {
      const v = this.vFin + f * 3;
      setc(v, C_GAP); setc(v + 1, C_GAP); setc(v + 2, C_BONE, 0.9);
      idx.push(v, v + 1, v + 2);
    }
    for (let q = 0; q < 4; q++) {
      const v = this.vPetal + q * 11;
      for (let j = 0; j < 5; j++) { setc(v + j, C_GAP, 1.1); setc(v + 5 + j, C_BACK, j === 0 || j === 4 ? 1.5 : 0.9); }
      setc(v + 10, C_BONE);
      for (let j = 0; j < 4; j++) { idx.push(v + j, v + j + 1, v + 5 + j, v + j + 1, v + 6 + j, v + 5 + j); idx.push(v + 5 + j, v + 6 + j, v + 10); }
    }
    for (let j = 0; j < A; j++) { setc(this.vThroat + j, C_THROAT, 1.6); idx.push(this.vThroat + j, this.vThroat + ((j + 1) % A), this.vThroat + A); }
    setc(this.vThroat + A, 0x120404);
    const g = this.mesh.geometry;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);

    // song-lights: a dashed ribbon down each flank, and the throat
    const gn = R * 4 + A + 1;
    this.gThroat = R * 4;
    this.gpos = new Float32Array(gn * 3);
    const gi: number[] = [];
    for (let k = 0; k < R - 1; k++) {
      if (k % 4 >= 2 || k < 3) continue;
      for (let s = 0; s < 2; s++) { const a = k * 4 + s * 2, b = a + 1, c = a + 4, d = c + 1; gi.push(a, b, c, b, d, c); }
    }
    for (let j = 0; j < A; j++) gi.push(this.gThroat + j, this.gThroat + ((j + 1) % A), this.gThroat + A);
    const gg = this.glow.geometry;
    gg.setAttribute('position', new THREE.BufferAttribute(this.gpos, 3).setUsage(THREE.DynamicDrawUsage));
    gg.setIndex(gi);
    this.built = true;
  }

  update(dt: number) {
    const s = G.singer as any;
    if (!s || !s.segments || s.segments.length < 4) { this.mesh.visible = this.glow.visible = false; return; }
    const segs = s.segments as { pos: THREE.Vector3; dir: THREE.Vector3; radius: number }[];
    const S = segs.length;
    if (!this.built) this.build(S);
    this.mesh.visible = this.glow.visible = true;
    const R = this.R, fr = this.frames, pos = this.pos, gp = this.gpos;
    const L = segs[0].pos.distanceTo(segs[1].pos) || 3.3;
    const bank = s.bank || 0, cb = Math.cos(bank), sb = Math.sin(bank);
    // ---- frames ----
    for (let k = 0; k < R; k++) {
      const i = k >> 1;
      if (k & 1) {
        const a = segs[i], b = segs[i + 1];
        _p.addVectors(a.pos, b.pos).multiplyScalar(0.5).addScaledVector(a.dir, -L / 8).addScaledVector(b.dir, L / 8);
        _t.addVectors(a.dir, b.dir).normalize();
        this.rad[k] = (a.radius + b.radius) * 0.5 * 0.94;
      } else {
        _p.copy(segs[i].pos); _t.copy(segs[i].dir).normalize();
        this.rad[k] = segs[i].radius;
      }
      // right: parallel-transported from the head, pulled toward level
      _w.crossVectors(_t, UP);
      const lw = _w.length();
      if (k === 0) { if (lw > 0.15) _r.copy(_w).multiplyScalar(1 / lw); else _r.set(1, 0, 0); }
      else {
        _r.addScaledVector(_t, -_r.dot(_t));
        if (lw > 0.3) _r.addScaledVector(_w, 0.6 / lw);
        _r.normalize();
      }
      _u.crossVectors(_r, _t).normalize();
      const o = k * 12;
      fr[o] = _p.x; fr[o + 1] = _p.y; fr[o + 2] = _p.z;
      const bk = k < 6 ? 1 : Math.max(0, 1 - (k - 6) / (R * 0.6));
      const c = 1 + (cb - 1) * bk, sn = sb * bk;
      fr[o + 3] = _r.x * c + _u.x * sn; fr[o + 4] = _r.y * c + _u.y * sn; fr[o + 5] = _r.z * c + _u.z * sn;
      fr[o + 6] = _u.x * c - _r.x * sn; fr[o + 7] = _u.y * c - _r.y * sn; fr[o + 8] = _u.z * c - _r.z * sn;
      fr[o + 9] = _t.x; fr[o + 10] = _t.y; fr[o + 11] = _t.z;
    }
    // ---- skin ----
    const breathe = 1 + Math.sin(G.time.now * 0.9) * 0.012;
    for (let k = 0; k < R; k++) {
      const o = k * 12, r = this.rad[k] * breathe;
      const px = fr[o], py = fr[o + 1], pz = fr[o + 2];
      for (let j = 0; j < A; j++) {
        const an = (j / A) * TAU, ca = Math.cos(an), sa = Math.sin(an);
        const rx = r * 1.06 * ca, ry = r * (sa > 0 ? 0.96 + 0.05 * Math.pow(sa, 6) : 0.8) * sa;
        const v = (k * A + j) * 3;
        pos[v] = px + fr[o + 3] * rx + fr[o + 6] * ry;
        pos[v + 1] = py + fr[o + 4] * rx + fr[o + 7] * ry;
        pos[v + 2] = pz + fr[o + 5] * rx + fr[o + 8] * ry;
      }
      // glow ribbons at +-18 degrees below the waterline of the plates
      for (let sd = 0; sd < 2; sd++) {
        for (let e = 0; e < 2; e++) {
          const an = (sd ? Math.PI - 0.08 : 0.08) + (e ? 0.07 : -0.07) * (sd ? -1 : 1), ca = Math.cos(an) * r * 1.075, sa = Math.sin(an) * r * 0.97;
          const v = (k * 4 + sd * 2 + e) * 3;
          gp[v] = px + fr[o + 3] * ca + fr[o + 6] * sa; gp[v + 1] = py + fr[o + 4] * ca + fr[o + 7] * sa; gp[v + 2] = pz + fr[o + 5] * ca + fr[o + 8] * sa;
        }
      }
    }
    // tail tip
    {
      const o = (R - 1) * 12, v = this.vTail * 3;
      pos[v] = fr[o] - fr[o + 9] * 3; pos[v + 1] = fr[o + 1] - fr[o + 10] * 3; pos[v + 2] = fr[o + 2] - fr[o + 11] * 3;
    }
    // dorsal fins: swept back, tallest behind the head
    for (let f = 0; f < this.finAt.length; f++) {
      const k = this.finAt[f], o = k * 12, o2 = (k + 1) * 12, r = this.rad[k], r2 = this.rad[k + 1];
      const h = r * (0.6 + 0.4 * Math.sin((f / this.finAt.length) * Math.PI));
      const v = (this.vFin + f * 3) * 3;
      const bs = (f % 2 ? 1 : -1) * r * 0.2;
      pos[v] = fr[o] + fr[o + 6] * r * 0.95 + fr[o + 3] * bs; pos[v + 1] = fr[o + 1] + fr[o + 7] * r * 0.95 + fr[o + 4] * bs; pos[v + 2] = fr[o + 2] + fr[o + 8] * r * 0.95 + fr[o + 5] * bs;
      pos[v + 3] = fr[o2] + fr[o2 + 6] * r2; pos[v + 4] = fr[o2 + 1] + fr[o2 + 7] * r2; pos[v + 5] = fr[o2 + 2] + fr[o2 + 8] * r2;
      const tl = (f % 2 ? 1 : -1) * h * 0.45;
      pos[v + 6] = fr[o2] + fr[o2 + 6] * (r2 + h) - fr[o2 + 9] * h * 0.7 + fr[o2 + 3] * tl;
      pos[v + 7] = fr[o2 + 1] + fr[o2 + 7] * (r2 + h) - fr[o2 + 10] * h * 0.7 + fr[o2 + 4] * tl;
      pos[v + 8] = fr[o2 + 2] + fr[o2 + 8] * (r2 + h) - fr[o2 + 11] * h * 0.7 + fr[o2 + 5] * tl;
    }
    // maw: four petals hinged on the head ring
    {
      const r = this.rad[0], open = Math.min(1, 0.07 + 0.03 * Math.sin(G.time.now * 1.3) + (s.mouthOpen || 0));
      const th = open * 0.8, ct = Math.cos(th), st = Math.sin(th);
      const rot = (ax: number, rd: number, out: number[]) => { out[0] = ax * ct - rd * st; out[1] = rd * ct + ax * st; };
      const m: number[] = [0, 0], tp: number[] = [0, 0];
      rot(0.85 * r, -0.34 * r, m); rot(1.6 * r, -r, tp);
      for (let q = 0; q < 4; q++) {
        const v0 = this.vPetal + q * 11, ac = q * (TAU / 4) + TAU / 8;
        for (let j = 0; j < 5; j++) {
          const an = ac + (j / 4 - 0.5) * (TAU / 4), ca = Math.cos(an), sa = Math.sin(an);
          const rx = r * 1.06 * ca, ry = r * (sa > 0 ? 0.96 : 0.8) * sa;
          const dx = fr[3] * rx + fr[6] * ry, dy = fr[4] * rx + fr[7] * ry, dz = fr[5] * rx + fr[8] * ry;
          let v = (v0 + j) * 3;
          pos[v] = fr[0] + dx; pos[v + 1] = fr[1] + dy; pos[v + 2] = fr[2] + dz;
          const kk = (r + m[1]) / r, taper = 1 - 0.25 * Math.abs(j / 4 - 0.5) * 2;
          v = (v0 + 5 + j) * 3;
          pos[v] = fr[0] + dx * kk * taper + fr[9] * m[0]; pos[v + 1] = fr[1] + dy * kk * taper + fr[10] * m[0]; pos[v + 2] = fr[2] + dz * kk * taper + fr[11] * m[0];
        }
        const ca = Math.cos(ac), sa = Math.sin(ac), rx = r * 1.06 * ca, ry = r * 0.9 * sa, kk = (r + tp[1]) / r;
        const v = (v0 + 10) * 3;
        pos[v] = fr[0] + (fr[3] * rx + fr[6] * ry) * kk + fr[9] * tp[0];
        pos[v + 1] = fr[1] + (fr[4] * rx + fr[7] * ry) * kk + fr[10] * tp[0];
        pos[v + 2] = fr[2] + (fr[5] * rx + fr[8] * ry) * kk + fr[11] * tp[0];
      }
      // throat: a dark funnel, lit from within when it sings
      for (let j = 0; j <= A; j++) {
        const centre = j === A, an = (j / A) * TAU, ca = centre ? 0 : Math.cos(an) * r * 0.98, sa = centre ? 0 : Math.sin(an) * r * 0.86, back = centre ? 7 : 0.6;
        const v = (this.vThroat + j) * 3;
        pos[v] = fr[0] + fr[3] * ca + fr[6] * sa - fr[9] * back; pos[v + 1] = fr[1] + fr[4] * ca + fr[7] * sa - fr[10] * back; pos[v + 2] = fr[2] + fr[5] * ca + fr[8] * sa - fr[11] * back;
        const gv = (this.gThroat + j) * 3, gb = centre ? 6.5 : 4.5, gs = centre ? 0 : 0.42;
        gp[gv] = fr[0] + (fr[3] * ca + fr[6] * sa) * gs - fr[9] * gb; gp[gv + 1] = fr[1] + (fr[4] * ca + fr[7] * sa) * gs - fr[10] * gb; gp[gv + 2] = fr[2] + (fr[5] * ca + fr[8] * sa) * gs - fr[11] * gb;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true;
    g.computeVertexNormals();
    this.glow.geometry.attributes.position.needsUpdate = true;
    const song = s.song || 0, pulse = 0.75 + 0.25 * Math.sin(G.time.now * 2.2);
    const lum = (0.5 + song * 5) * pulse;
    this.glowMat.color.setRGB(0.25 * lum, 1.0 * lum, 0.9 * lum);

    // sand thrown where the body breaks the surface
    this.dustT -= dt;
    if (this.dustT <= 0 && G.fx && s.crossingCount > 0) {
      this.dustT = 0.09;
      const cr = s.crossings as Float32Array;
      for (let i = 0; i < s.crossingCount; i++) {
        const st = cr[i * 5 + 3];
        if (st < 0.15) continue;
        G.fx.spawn('sand_burst', cr[i * 5], cr[i * 5 + 1], cr[i * 5 + 2], { scale: 1.6 + st * 1.6 });
      }
    }
  }
}
