// Verlet cloth for the things that sell motion: the player's cloak and scarf tails.
// Simulated in world space so cloth lags, trails and snaps the way fabric does.

import * as THREE from 'three';
import { G } from '../core/g';
import { U, atmo } from '../render/atmosphere';
import { saddleHeight } from './saddle';
import { fabric } from './humanoidBody';

export interface ClothSphere { c: THREE.Vector3; r: number; }

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _n = new THREE.Vector3();

function clothMaterial(): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  // Reuse the body's weave, keyed on the cloth's own rest coordinates.
  fabric(mat);
  const inner = mat.onBeforeCompile;
  mat.onBeforeCompile = (shader, r) => {
    // the needlework goes in after the weave (the fabric hook expands this same include first)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vSheet;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        if (vSheet.x > -0.5) {
          float su = vSheet.x, sv = vSheet.y;
          // a worn hem: threads pulled, a few longer tears
          vec4 hemN = texture2D(uNoiseTex, vec2(su * 3.1, 0.37));
          vec4 hemF = texture2D(uNoiseTex, vec2(su * 17.0, 0.71));
          if (sv > 0.972 - 0.05 * hemN.r * hemN.r - 0.016 * hemF.g) discard;
          vec3 gold = vec3(0.86, 0.56, 0.13), pale = vec3(0.62, 0.7, 0.84);
          // hem band: a saffron border with a row of lozenges let into it
          float band = smoothstep(0.835, 0.842, sv) * (1.0 - smoothstep(0.918, 0.925, sv));
          float bu = fract(su * 11.0) - 0.5, bv = (sv - 0.88) / 0.08;
          float loz = 1.0 - smoothstep(0.3, 0.36, abs(bu) + abs(bv));
          float dot2 = 1.0 - smoothstep(0.07, 0.11, abs(bu) + abs(bv));
          float line = (smoothstep(0.805, 0.809, sv) * (1.0 - smoothstep(0.817, 0.821, sv)));
          float side = (1.0 - smoothstep(0.018, 0.024, min(su, 1.0 - su))) * (1.0 - smoothstep(0.93, 0.95, sv));
          // the wanderer's star on the back: eight points in a ring, in pale thread
          vec2 sp = vec2((su - 0.5) * (0.62 + 0.43 * sv), (sv - 0.47) * 0.86);
          float sr = length(sp), sa = atan(sp.x, sp.y);
          float pts = pow(abs(cos(sa * 2.0)), 5.0) * 0.082 + pow(abs(sin(sa * 2.0)), 9.0) * 0.046 + 0.018;
          float star = (1.0 - smoothstep(pts - 0.004, pts + 0.004, sr)) * smoothstep(pts - 0.02, pts - 0.012, sr);
          float core = 1.0 - smoothstep(0.012, 0.018, sr);
          float ring = 1.0 - smoothstep(0.003, 0.006, abs(sr - 0.105));
          float stitch = 0.75 + 0.25 * sin((su + sv) * 900.0);
          vec3 base = diffuseColor.rgb;
          diffuseColor.rgb = mix(diffuseColor.rgb, pale * stitch, clamp(star + core + ring, 0.0, 1.0) * 0.36);
          diffuseColor.rgb = mix(diffuseColor.rgb, gold * stitch, clamp(band + line + side, 0.0, 1.0));
          diffuseColor.rgb = mix(diffuseColor.rgb, base * 0.75, band * loz * (1.0 - dot2));
          // the lining: sun-faded rust, seen when the wind turns the cloak over
          if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.42, 0.17, 0.1) * (0.8 + 0.4 * hemN.g);
        }`,
      );
    inner.call(mat, shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('varying vec3 vRest;', 'varying vec3 vRest;\nattribute vec3 aRest;\nattribute vec2 aSheet;\nvarying vec2 vSheet;')
      .replace('vRest = position;', 'vRest = aRest;\nvSheet = aSheet;');
  };
  return atmo(mat, { rim: 0.3 });
}
let sharedMat: THREE.MeshStandardMaterial | null = null;

/**
 * A rectangular sheet pinned along its top row. Columns run across, rows run down.
 */
export class ClothSheet {
  readonly mesh: THREE.Mesh;
  readonly cols: number;
  readonly rows: number;
  /** World-space pin targets for the top row; the owner writes these every frame. */
  readonly pins: THREE.Vector3[] = [];
  private p: Float32Array;
  private prev: Float32Array;
  private restH: Float32Array; // per row: horizontal spacing
  private restV: number;
  private posAttr: THREE.BufferAttribute;
  private norAttr: THREE.BufferAttribute;
  private started = false;
  private cut: 'skirt' | 'left' | 'right';
  private guide: Float32Array;
  private oldGuide: Float32Array;
  private step = 1/60;
  private back = new THREE.Vector3();
  private wind = new THREE.Vector3();
  private inverse = new THREE.Matrix4();
  private previousSurface=new THREE.Matrix4();
  private transfer=new THREE.Matrix4();
  private onSurface=false;
  private seat?:'bare'|'saddled';
  private surface?:THREE.Matrix4;
  private up=new THREE.Vector3(0,1,0);
  private flank=new THREE.Vector3();
  private plane=0;
  /** Extra outward push from the wearer's speed etc. */
  /** Air drag, 1/s: how hard the cloth is held back by the air it moves through. */
  drag = 1.0;
  gravity = 7.5;
  windScale = 1;

  /** Render rows / columns per simulated one: the sheet is drawn as a spline through its threads. */
  private S: number;
  private rc: number;
  private rr: number;
  private tmp: Float32Array;

  constructor(opts: {
    cols: number; rows: number; topWidth: number; bottomWidth: number; length: number;
    color: number; trim?: number; restOrigin?: [number, number, number];
    /** Needlework (hem band, star, lining, worn hem): the cloak has it, scarf tails do not. */
    worked?: boolean; smooth?: number;
    cut: 'skirt' | 'left' | 'right';
  }) {
    const { cols, rows } = opts;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.cut = opts.cut;
    this.guide = new Float32Array(n*3);
    this.oldGuide = new Float32Array(n*3);
    this.p = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.restH = new Float32Array(rows);
    this.restV = opts.length / (rows - 1);
    for (let j = 0; j < rows; j++) this.restH[j] = (opts.topWidth + (opts.bottomWidth - opts.topWidth) * (j / (rows - 1))) / (cols - 1);
    for (let i = 0; i < cols; i++) this.pins.push(new THREE.Vector3());

    const S = this.S = Math.max(1, opts.smooth ?? 3);
    const RC = this.rc = (cols - 1) * S + 1, RR = this.rr = (rows - 1) * S + 1, rn = RC * RR;
    this.tmp = new Float32Array(rows * RC * 3);
    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(new Float32Array(rn * 3), 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.norAttr = new THREE.BufferAttribute(new Float32Array(rn * 3), 3);
    this.norAttr.setUsage(THREE.DynamicDrawUsage);
    const col = new Float32Array(rn * 3);
    const rest = new Float32Array(rn * 3);
    const sheet = new Float32Array(rn * 2);
    const c0 = new THREE.Color(opts.color), c1 = new THREE.Color(opts.trim ?? opts.color);
    const ro = opts.restOrigin ?? [0, 1.4, 0.2];
    for (let j = 0; j < RR; j++) {
      const v = j / (RR - 1), w = opts.topWidth + (opts.bottomWidth - opts.topWidth) * v;
      for (let i = 0; i < RC; i++) {
        const k = j * RC + i, u = i / (RC - 1);
        // the worked cloak draws its own border; a plain tail just ends in its trim colour
        const c = !opts.worked && v > 0.93 ? c1 : c0;
        const sh = 1 - 0.12 * v;
        col[k * 3] = c.r * sh; col[k * 3 + 1] = c.g * sh; col[k * 3 + 2] = c.b * sh;
        rest[k * 3] = ro[0] + (u - 0.5) * w;
        rest[k * 3 + 1] = ro[1] - v * opts.length;
        rest[k * 3 + 2] = ro[2];
        sheet[k * 2] = opts.worked ? u : -1; sheet[k * 2 + 1] = v;
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < RR - 1; j++) {
      for (let i = 0; i < RC - 1; i++) {
        const a = j * RC + i, b = a + 1, c = a + RC, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.norAttr);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aRest', new THREE.BufferAttribute(rest, 3));
    geo.setAttribute('aFin', new THREE.BufferAttribute(new Float32Array(rn),1));
    geo.setAttribute('aSheet', new THREE.BufferAttribute(sheet, 2));
    geo.setIndex(idx);
    sharedMat ??= clothMaterial();
    this.mesh = new THREE.Mesh(geo, sharedMat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
  }

  /** Bias-cut rest shape. A skirt wraps around the pelvis, while the two scarf
   *  ends leave a single knot on opposite diagonals. These guides move with
   *  their respective bones and bound the cloth's travel under a rapid turn. */
  private fit(frame: THREE.Matrix4, time: number, speed: number) {
    const {cols,rows,guide,cut} = this;
    const w = U.uWind.value;
    this.inverse.copy(frame).invert();
    this.wind.set(w.x,0,w.z).transformDirection(this.inverse);
    this.back.set(0,0,1).transformDirection(frame);
    const gust=Math.sin(time*2.36)+.55*Math.sin(time*4.6);
    const bow=Math.max(0,Math.min(1,(this.back.dot(this.up)-.47)*2.25));
    this.flank.set(1,0,0).transformDirection(frame);
    const run = Math.min(1,speed/7);
    for(let j=0;j<rows;j++) {
      const v=j/(rows-1), t=j*this.restV;
      for(let i=0;i<cols;i++) {
        const u=i/(cols-1)*2-1, k=(j*cols+i)*3;
        if(cut==='skirt') {
          const a=u*(1.53-.14*v)+.038*Math.sin(8*v+u*4);
          // The first finger of cloth lies flat under the load-bearing
          // strap. Folds start below the belt, easing out to a bias cut.
          const spread=Math.min(1,3.75*v);
          const fold=(.002+.012*spread+.016*v)*Math.sin(12.9*a+v*2+v*gust*.22);
          const hem=(.10*u+.020*Math.sin(7*a))*v*v;
          const flare=.122*v+.017*Math.sin(v*3.4);
          _a.set(Math.sin(a)*(.153+flare+fold),
            .004-t+hem+t*run*.14*v,
            .007+Math.cos(a)*(.112+flare*.64+fold)+(.058+.24*run)*v*v);
        } else {
          const left = cut==='left';
          const windX = this.wind.x*(.35+.31*Math.min(1,w.y+.4)+.07*gust);
          const bias=left?.32:-.47;
          const sweep=windX*v + bias*(1.04-v) + (.18+.06*gust)*(left?1:.8);
          const lift = .15+.46*run+.19*v;
          const roll = (left?1.08:.23)+.86*Math.sin(v*4.75-time*2.2+(left?0:2.4))*v;
          const chord = u*(cols-1)*this.restH[j]*.5;
          const fly = t*(1-.16*v);
          _a.set((left?-.067:.013)+sweep*fly+chord*Math.cos(roll),
            .008 - t*(.78-.22*v*run) + .16*t*gust*v + chord*Math.sin(roll)*.72,
            (left?.139:.147) + .048*Math.sin(Math.PI*v) + lift*fly +
              .023*Math.sin(v*7.1-time*4)*v + chord*Math.sin(roll)*.49 + .006*(1-u*u));
        }
        _a.applyMatrix4(frame);
        if(this.seat&&this.surface&&cut==='skirt'&&j>0) {
          // Carry the panel across the rail. The bias lets the two
          // corners fall around the flanks while the centre crosses it.
          const edge=u*u;
          const _pin=_b.copy(this.pins[i]).applyMatrix4(this.previousSurface);
          const x=_pin.x*(1-.58*v)+u*(.291*v+.04*Math.sin(v*4)*v);
          const z=_pin.z+t*(.91-.259*edge)+.025*v*Math.sin(u*4+.6*gust);
          const y=lerp1(_pin.y,saddleHeight(x,z,this.seat==='bare'),Math.min(1,4*v))
            +v*(.018+.014*Math.sin(u*12+v*3))+.064*run*v*v;
          _a.set(x,y,z).applyMatrix4(this.surface);
        }
        if(bow>0&&cut!=='skirt'&&j>0) {
          // At a deep bow the collar points up. Let the tail slide off
          // the shoulder and hang behind the flank under gravity.
          const d=_b.subVectors(_a,this.pins[i]).dot(this.up);
          const fall=Math.max(0,d-.046+.36*v*v);
          _a.addScaledVector(this.up,-bow*fall);
          _a.addScaledVector(this.flank,(cut==='left'?-1:1)*bow*.19*v);
        }
        _a.toArray(guide,k);
        if(!j) this.pins[i].copy(_a);
      }
    }
  }

  reset() {
    this.p.set(this.guide);
    this.prev.set(this.guide);
    this.oldGuide.set(this.guide);
    this.started = true;
  }

  update(dt: number, spheres: ClothSphere[], time: number, frame: THREE.Matrix4, speed: number, surface?:THREE.Matrix4,seat?:'bare'|'saddled') {
    this.seat=seat;
    this.surface=surface;
    if(surface) {
      // Integrate relative to the heaving deck. Transport both Verlet
      // samples, including the old seam, without adding spurious velocity.
      if(this.onSurface){
        this.transfer.multiplyMatrices(surface,this.previousSurface);
        for(const set of [this.p,this.prev,this.oldGuide]){
          for(let k=0;k<set.length;k+=3)_a.fromArray(set,k).applyMatrix4(this.transfer).toArray(set,k);
        }
      }
      this.up.set(0,1,0).transformDirection(surface);
      this.plane=_a.setFromMatrixPosition(surface).dot(this.up);
      this.previousSurface.copy(surface).invert();
    } else this.up.set(0,1,0);
    this.onSurface=!!surface;
    this.fit(frame,time,speed);
    _a.fromArray(this.oldGuide);
    if (!this.started || _a.distanceToSquared(this.pins[0])>.95) this.reset();
    const span = Math.min(Math.max(dt,0),.067);
    if(span>1e-6) {
      const n = Math.ceil(span*60), h = span/n;
      for(let i=1;i<=n;i++)this.solve(h,spheres,time-(n-i)*h,i/n,1/n);
    }
    this.oldGuide.set(this.guide);
    this.write();
  }

  private solve(h: number, spheres: ClothSphere[], time: number, fraction: number, stepFraction:number) {
    const { cols, rows, p, prev, guide, oldGuide } = this;
    const skirt = this.cut === 'skirt';
    const w = U.uWind.value;
    const windAmt = (0.25 + w.y * 2.4 + w.w * 7) * this.windScale;
    const wx = w.x * windAmt, wz = w.z * windAmt;
    const g = this.gravity;
    const hh = h * h;
    const keep = Math.exp(-this.drag * h)*Math.min(2,h/this.step);
    this.step=h;
    for (let j = 1; j < rows; j++) {
      const flex = j / (rows - 1);
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        // Transport the part held by the seam. Move both Verlet samples or
        // translating a posed model would impart an artificial impulse.
        const tied = stepFraction * (1 - flex*(skirt ? .64 : .88));
        for(let a=k;a<k+3;a++) {
          const move = (guide[a]-oldGuide[a])*tied;
          p[a]+=move;
          prev[a]+=move;
        }
        const x = p[k], y = p[k + 1], z = p[k + 2];
        // gusts: travelling ripples across the sheet
        const gust = Math.sin(time * 3.1 + i * 0.5 + j * 0.6) * 0.6 + Math.sin(time * 5.3 + i * 0.3 - j * 0.9) * 0.4;
        const ax = wx * (1 + gust * 0.8) * flex;
        const az = wz * (1 + gust * 0.8) * flex;
        const ay = -g + gust * windAmt * 0.35 * flex;
        p[k] = x + (x - prev[k]) * keep + ax * hh;
        p[k + 1] = y + (y - prev[k + 1]) * keep + ay * hh;
        p[k + 2] = z + (z - prev[k + 2]) * keep + az * hh;
        prev[k] = x; prev[k + 1] = y; prev[k + 2] = z;
      }
    }
    for(let i=0;i<cols*3;i++)p[i]=lerp1(oldGuide[i],guide[i],fraction);
    const terrain = G.terrain;
    for (let it = 0; it < 3; it++) {
      // vertical (warp) threads: never stretch, so walk down from the pins
      for (let j = 1; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = ((j - 1) * cols + i) * 3, b = (j * cols + i) * 3;
          let dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const s = this.restV / d;
          dx *= s; dy *= s; dz *= s;
          p[b] = p[a] + dx; p[b + 1] = p[a + 1] + dy; p[b + 2] = p[a + 2] + dz;
        }
      }
      // horizontal (weft) threads: soft
      for (let j = 1; j < rows; j++) {
        const rest = this.restH[j];
        for (let i = 0; i < cols - 1; i++) {
          const a = (j * cols + i) * 3, b = a + 3;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const s = ((d - rest) / d) * 0.5;
          p[a] += dx * s; p[a + 1] += dy * s; p[a + 2] += dz * s;
          p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
        }
      }
      // bending: every other thread resists folding, so the sheet hangs in broad curves
      for (let j = 2; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const a = ((j - 2) * cols + i) * 3, b = (j * cols + i) * 3;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          const want = this.restV * 1.9;
          if (d < want) {
            const s = ((d - want) / d) * 0.3;
            p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
          }
        }
      }
      for (let j = 1; j < rows; j++) {
        const want = this.restH[j] * 1.85;
        for (let i = 0; i < cols - 2; i++) {
          const a = (j * cols + i) * 3, b = a + 6;
          const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2];
          const d = Math.hypot(dx, dy, dz) || 1e-6;
          if (d < want) {
            const s = ((d - want) / d) * 0.25;
            p[a] += dx * s; p[a + 1] += dy * s; p[a + 2] += dz * s;
            p[b] -= dx * s; p[b + 1] -= dy * s; p[b + 2] -= dz * s;
          }
        }
      }
      // body
      for (let s = 0; s < spheres.length; s++) {
        const sp = spheres[s];
        const r2 = sp.r * sp.r;
        for (let k = cols * 3; k < p.length; k += 3) {
          const dx = p[k] - sp.c.x, dy = p[k + 1] - sp.c.y, dz = p[k + 2] - sp.c.z;
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < r2) {
            const d = Math.sqrt(d2) || 1e-6;
            const push = sp.r / d;
            p[k] = sp.c.x + dx * push; p[k + 1] = sp.c.y + dy * push; p[k + 2] = sp.c.z + dz * push;
          }
        }
      }
      // A bias-cut panel has a preferred curvature. Taper the tether so the
      // hem can fly, while a loose end cannot cross the hood or turn inside out.
      for (let j=1; j<rows; j++) {
        const v=j/(rows-1);
        const reach = skirt ? .019*v+.17*v*v : .048*v+.32*v*v;
        const spring=Math.exp(-h*((skirt?21:13)*(1-v)+2.2));
        for(let i=0;i<cols;i++){
          const k=(j*cols+i)*3;
          _a.fromArray(oldGuide,k).lerp(_b.fromArray(guide,k),fraction);
          _b.fromArray(p,k).sub(_a);
          const d=_b.length();
          if(d>1e-6)_b.multiplyScalar(Math.min(spring,reach/d));
          const along=_b.dot(this.back);
          const min = skirt ? -.006-.013*v : -.005-.10*v*v;
          if(along<min) _b.addScaledVector(this.back,min-along);
          _a.add(_b).toArray(p,k);
        }
      }
    }
    // ground
    if (this.onSurface) {
      for(let k=cols*3;k<p.length;k+=3) {
        if(this.seat&&this.surface) this.clearSaddle(p,k,this.surface);
        else {
          const height=_a.fromArray(p,k).dot(this.up)-this.plane;
          if(height<.017)_a.addScaledVector(this.up,.017-height).toArray(p,k);
        }
      }
    } else if (terrain) {
      for (let k = (rows - 3) * cols * 3; k < p.length; k += 3) {
        const gy = terrain.heightAt(p[k], p[k + 2]) + 0.03;
        if (p[k + 1] < gy && p[k + 1] > gy - 3) { // far below the sand means we are in the Undercroft
          p[k + 1] = gy;
          prev[k] = lerp1(prev[k], p[k], 0.5);
          prev[k + 2] = lerp1(prev[k + 2], p[k + 2], 0.5);
        }
      }
    }
  }

  private clearSaddle(points:Float32Array,k:number,surface:THREE.Matrix4) {
    _a.fromArray(points,k).applyMatrix4(this.previousSurface);
    const rest=saddleHeight(_a.x,_a.z,this.seat==='bare');
    if(_a.y<rest){
      _a.y=rest;
      _a.applyMatrix4(surface).toArray(points,k);
    }
  }

  private write() {
    const { cols, rows, p, S, rc, rr, tmp } = this;
    const pos = this.posAttr.array as Float32Array;
    const nor = this.norAttr.array as Float32Array;
    // Catmull-Rom across each simulated row, then down each drawn column
    for (let j = 0; j < rows; j++) {
      for (let ri = 0; ri < rc; ri++) {
        const i0 = Math.min(cols - 2, (ri / S) | 0), t = ri / S - i0, t2 = t * t, t3 = t2 * t;
        const a = (j * cols + Math.max(0, i0 - 1)) * 3, b = (j * cols + i0) * 3, c = b + 3, d = (j * cols + Math.min(cols - 1, i0 + 2)) * 3;
        const o = (j * rc + ri) * 3;
        for (let q = 0; q < 3; q++) {
          const p0 = p[a + q], p1 = p[b + q], p2 = p[c + q], p3 = p[d + q];
          tmp[o + q] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
        }
      }
    }
    for (let rj = 0; rj < rr; rj++) {
      const j0 = Math.min(rows - 2, (rj / S) | 0), t = rj / S - j0, t2 = t * t, t3 = t2 * t;
      const ja = Math.max(0, j0 - 1) * rc, jb = j0 * rc, jc = jb + rc, jd = Math.min(rows - 1, j0 + 2) * rc;
      for (let ri = 0; ri < rc; ri++) {
        const o = (rj * rc + ri) * 3;
        for (let q = 0; q < 3; q++) {
          const p0 = tmp[(ja + ri) * 3 + q], p1 = tmp[(jb + ri) * 3 + q], p2 = tmp[(jc + ri) * 3 + q], p3 = tmp[(jd + ri) * 3 + q];
          pos[o + q] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
        }
      }
    }
    // A smooth spline between two safe particles can still enter
    // the narrow wooden rail. Constrain the drawn panel before normals.
    if(this.seat&&this.surface&&S>1)
      for(let k=rc*3;k<pos.length;k+=3)this.clearSaddle(pos,k,this.surface);
    for (let j = 0; j < rr; j++) {
      for (let i = 0; i < rc; i++) {
        const k = (j * rc + i) * 3;
        const il = (j * rc + Math.max(0, i - 1)) * 3, ir = (j * rc + Math.min(rc - 1, i + 1)) * 3;
        const iu = (Math.max(0, j - 1) * rc + i) * 3, id = (Math.min(rr - 1, j + 1) * rc + i) * 3;
        _a.set(pos[ir] - pos[il], pos[ir + 1] - pos[il + 1], pos[ir + 2] - pos[il + 2]);
        _b.set(pos[id] - pos[iu], pos[id + 1] - pos[iu + 1], pos[id + 2] - pos[iu + 2]);
        _n.crossVectors(_b, _a).normalize();
        nor[k] = _n.x; nor[k + 1] = _n.y; nor[k + 2] = _n.z;
      }
    }
    this.posAttr.needsUpdate = true;
    this.norAttr.needsUpdate = true;
  }
}

function lerp1(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
