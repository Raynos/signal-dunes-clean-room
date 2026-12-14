// Effects: everything gameplay asks for through `fx:*` events, plus the player's own sand.
// Two instanced particle batches (lit dust, additive light), pooled arcs / rings / ground warnings,
// projectiles in flight and the whip cord. No allocations per frame.

import * as THREE from 'three';
import { PLAYER_MOTOR_TUNING } from '../entities/playerMotorTuning';
import { G } from '../core/g';
import type { GameEvents } from '../core/events';
import { gateWidth, gateZ } from '../combat/gatePass';
import { U, ATMO_PARS } from './atmosphere';
import { SINK_MOUTH } from '../world/sinkMouth';
import { MountainSignal } from './mountainSignal';
import { SummitFall } from './summitFall';
import { kickDust, soleSide, CHIP, SCUFF } from './footDust';
import { BreakFragments } from './breakFragments';
import { CantorFloor } from './cantorFloor';
import { SignalChord } from './signalChord';
import { GroundShock } from './groundShock';
import { FusedSalt } from './fusedSalt';
import { StrikeLines } from './strikeLines';
import { DiveShadows } from './diveShadow';
import { BannerContact } from './bannerContact';
import { WakeMesh } from './wakeMesh';
import { LashLine } from './lashLine';
import { flightArrow } from './viewmodel';
import { BladeTrail } from './bladeTrail';
import { groundYBelow } from '../core/physics';
import { clamp01, lerp, mulberry32 } from '../core/math';

// ---------------------------------------------------------------------------------------------
// Particles
// ---------------------------------------------------------------------------------------------

const uFlash = { value: 1 };
const STRIDE = 16;
/** Sprite shapes. */
const PUFF = 0, STREAK = 1, GLOW = 3, SCOUR = 4;

class ParticleBatch {
  readonly mesh: THREE.Mesh;
  n = 0;
  private cap: number;
  // simulation state (struct of arrays)
  private p: Float32Array; // x y z
  private v: Float32Array; // vx vy vz
  private life: Float32Array;
  private max: Float32Array;
  private s0: Float32Array;
  private s1: Float32Array;
  private rot: Float32Array;
  private rv: Float32Array;
  private col: Float32Array; // r g b a
  private drag: Float32Array;
  private grav: Float32Array;
  private stretch: Float32Array;
  private kind: Uint8Array;
  private seed: Float32Array;
  private bounce: Uint8Array;
  private data: Float32Array;
  private buf: THREE.InstancedInterleavedBuffer;
  private geo: THREE.InstancedBufferGeometry;

  constructor(cap: number, additive: boolean) {
    this.cap = cap;
    this.p = new Float32Array(cap * 3);
    this.v = new Float32Array(cap * 3);
    this.life = new Float32Array(cap);
    this.max = new Float32Array(cap);
    this.s0 = new Float32Array(cap);
    this.s1 = new Float32Array(cap);
    this.rot = new Float32Array(cap);
    this.rv = new Float32Array(cap);
    this.col = new Float32Array(cap * 4);
    this.drag = new Float32Array(cap);
    this.grav = new Float32Array(cap);
    this.stretch = new Float32Array(cap);
    this.kind = new Uint8Array(cap);
    this.seed = new Float32Array(cap);
    this.bounce = new Uint8Array(cap);
    this.data = new Float32Array(cap * STRIDE);

    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE);
    buf.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aPos', new THREE.InterleavedBufferAttribute(buf, 4, 0));
    geo.setAttribute('aVel', new THREE.InterleavedBufferAttribute(buf, 4, 4));
    geo.setAttribute('aCol', new THREE.InterleavedBufferAttribute(buf, 4, 8));
    geo.setAttribute('aMisc', new THREE.InterleavedBufferAttribute(buf, 4, 12));
    geo.instanceCount = 0;
    this.buf = buf;
    this.geo = geo;

    const mat = new THREE.ShaderMaterial({
      uniforms: { ...U, uFlash },
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      defines: additive ? { ADDITIVE: 1 } : {},
      vertexShader: /* glsl */ `
        attribute vec4 aPos; attribute vec4 aVel; attribute vec4 aCol; attribute vec4 aMisc;
        varying vec2 vUv; varying vec4 vCol; varying vec3 vMisc; varying vec3 vWorld; varying float vRise;
        void main() {
          // The carried spray lives in metres around the rider. Keep its
          // velocity in world axes when the courier looks behind.
          vec3 c = aPos.xyz;
          bool spray=aMisc.y>3.5&&aMisc.y<4.5;
          if(spray)c+=cameraPosition;
          float size = aPos.w;
          vec4 mv = viewMatrix * vec4(c, 1.0);
          vec2 off;
          vRise=1.;
          if(aMisc.y>4.5) {
            // A low sheet, broadside to the lens, feathered where the
            // lower edge would otherwise be cut off by the road.
            vec3 vv=(viewMatrix*vec4(aVel.xyz,0.)).xyz;
            float rise=.46+.43*abs(viewMatrix[1].z);
            off=vec2(position.x*(1.1+.19*abs(vv.x))+position.y*vv.x*.29,position.y*rise)*size;
            vRise=(aVel.w + off.y*viewMatrix[1].y)/max(.04,size*.54);
          } else if (aVel.w > 0.0) {
            vec3 vv = (viewMatrix * vec4(aVel.xyz, 0.0)).xyz;
            if(spray)vv.xy+=mv.xy*vv.z/max(.02,-mv.z);
            vec2 ax = normalize(vv.xy + vec2(1e-5, 0.0));
            float len = size * (1.0 + aVel.w * length(aVel.xyz));
            // Columns (right, axis) must preserve the source winding.
            // Mirroring the first one culls every stretched quad.
            off = ax * position.y * len + vec2(ax.y, -ax.x) * position.x * size;
          } else {
            float cr = cos(aMisc.x), sr = sin(aMisc.x);
            off = vec2(position.x * cr - position.y * sr, position.x * sr + position.y * cr) * size;
          }
          mv.xy += off;
          gl_Position = projectionMatrix * mv;
          vUv = position.xy;
          vCol = aCol;
          // dust right on the lens would white out the view: let it thin as it passes
          if (aMisc.y < 0.5 || aMisc.y>4.5) vCol.a *= smoothstep(0.72, 2.88, -mv.z);
          if (aMisc.y > 1.5 && aMisc.y < 2.5) vCol.a *= smoothstep(.56,1.7,-mv.z);
          // A fast glance can swing the edge spray back through the
          // sight. Keep an open centre in every aspect ratio.
          if(spray){
            vec2 here=gl_Position.xy/max(.01,gl_Position.w);
            vCol.a*=smoothstep(.47,.72,abs(here.x))*
              smoothstep(.48,.91,-mv.z)*(1.-smoothstep(-.07,.24,here.y));
          }
          vMisc = aMisc.yzw;
          vWorld = c;
        }`,
      fragmentShader: /* glsl */ `
        ${ATMO_PARS}
        uniform sampler2D uNoiseTex;
        uniform float uFlash;
        varying vec2 vUv; varying vec4 vCol; varying vec3 vMisc; varying vec3 vWorld; varying float vRise;
        void main() {
          float kind = vMisc.x;
          float d = length(vUv);
          float a;
          float billow = 1.0;
          if(kind>4.5){
            vec2 st=vUv*vec2(.27,.19)+vMisc.y*vec2(6.53,8.13);
            st.x+=vMisc.z*.105;
            float coarse=texture2D(uNoiseTex,st).r;
            float fine=texture2D(uNoiseTex,st*3.74+coarse*.08).g;
            float strand=coarse*.58+fine*.42;
            float density=1.-dot(vUv,vUv)+(strand-.53)*1.67-.34*vMisc.z;
            a=smoothstep(.05,.88,density)*smoothstep(.02,.86,vRise)
              *(1.-smoothstep(.68,1.,d))*(.46+strand*.8);
            billow=.5+strand*.69;
          } else if (kind < 0.5) {
            // puff: a ball of dust with a billowing outline, eaten away by noise as it ages
            vec2 nuv = vUv * 0.17 + vMisc.y * vec2(7.31, 3.17);
            float n1 = texture2D(uNoiseTex, nuv).r;
            float n2 = texture2D(uNoiseTex, nuv * 3.3 + 0.31).g;
            float n = n1 * 0.6 + n2 * 0.4;
            float body = 1.0 - d * d;
            float erode = mix(0.2, 0.8, vMisc.z);
            a = smoothstep(0.0, 0.5, body * (0.45 + n * 1.1) - erode);
            a *= 1.0 - smoothstep(0.8, 1.0, d);
            // lumps: thick parts catch the light, the gaps between them sit darker
            billow = 0.7 + 0.6 * n2 * (0.5 + 0.5 * n1);
          } else if (kind < 1.5) {
            a = (1.0 - smoothstep(0.0, 1.0, abs(vUv.x))) * (1.0 - smoothstep(0.15, 1.0, abs(vUv.y)));
            a *= a;
          } else if (kind > 3.5) {
            a=(1.-smoothstep(.05,.95,abs(vUv.x)))*(1.-smoothstep(.08,1.,abs(vUv.y)));
          } else if (kind < 2.5) {
            a = step(abs(vUv.x) * 1.25 + abs(vUv.y), 0.92);
          } else {
            a = (1.0 - smoothstep(0.0, 1.0, d));
            a = a * a * a;
          }
          a *= vCol.a;
          if (a < 0.004) discard;
          #ifdef ADDITIVE
            float nearLens = smoothstep(0.28, 1.45, length(vWorld - cameraPosition));
            vec3 col = vCol.rgb * a * nearLens * mix(0.15, 1.0, uFlash);
            // fade with fog so distant glows do not punch through haze
            float keep = 1.0 - clamp(length(vWorld - cameraPosition) * uFogParams.x * 0.6, 0.0, 0.85);
            gl_FragColor = vec4(col * keep, 1.0);
          #else
            float sh = terrainShadow(vWorld, vWorld.y - 0.5);
            vec3 vdir = normalize(vWorld - cameraPosition);
            // dust lights up when you look through it toward the sun
            float fwd = pow(max(dot(vdir, uSunDir), 0.0), 6.0);
            float shade = kind > 1.5 && kind < 4.5 ? 1.0 : billow;
            vec3 light = atmoAmbient(vec3(0.0, 1.0, 0.0)) * 0.85 + uSunColor * (0.4 + 0.9 * fwd) * sh * (1.0 - uUnderground);
            vec3 col = vCol.rgb * light * shade;
            col = atmoFog(col, vWorld);
            gl_FragColor = vec4(col, a);
          #endif
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = additive ? 12 : 10;
  }

  /** Add one particle. Returns its index (valid until the next update) or -1 when full. */
  add(
    x: number, y: number, z: number, vx: number, vy: number, vz: number,
    life: number, s0: number, s1: number, r: number, g: number, b: number, a: number,
    kind = PUFF, grav = 0, drag = 1.5, stretch = 0, bounce = 0,
  ): number {
    let i = this.n;
    if (i >= this.cap) {
      // full: recycle the oldest-looking slot rather than dropping new effects
      i = (Math.random() * this.cap) | 0;
    } else this.n++;
    const i3 = i * 3, i4 = i * 4;
    this.p[i3] = x; this.p[i3 + 1] = y; this.p[i3 + 2] = z;
    this.v[i3] = vx; this.v[i3 + 1] = vy; this.v[i3 + 2] = vz;
    this.life[i] = 0; this.max[i] = life;
    this.s0[i] = s0; this.s1[i] = s1;
    this.rot[i] = Math.random() * 6.283; this.rv[i] = (Math.random() - 0.5) * (kind === CHIP ? 14 : 1.6);
    this.col[i4] = r; this.col[i4 + 1] = g; this.col[i4 + 2] = b; this.col[i4 + 3] = a;
    this.drag[i] = drag; this.grav[i] = grav; this.stretch[i] = kind===SCUFF ? y-.05 : stretch;
    this.kind[i] = kind; this.seed[i] = Math.random(); this.bounce[i] = bounce;
    return i;
  }

  update(dt: number) {
    const { p, v, life, max, s0, s1, rot, rv, col, drag, grav, stretch, kind, seed, bounce, data } = this;
    const w = U.uWind.value;
    const wx = w.x * (0.6 + w.y * 1.6 + w.w * 6), wz = w.z * (0.6 + w.y * 1.6 + w.w * 6);
    const terrain = G.terrain;
    const under = U.uUnderground.value > 0.5;
    let n = this.n;
    let o = 0;
    for (let i = 0; i < n; ) {
      life[i] += dt;
      if (life[i] >= max[i]) {
        // swap-remove
        n--;
        if (i !== n) {
          const a3 = i * 3, b3 = n * 3, a4 = i * 4, b4 = n * 4;
          p[a3] = p[b3]; p[a3 + 1] = p[b3 + 1]; p[a3 + 2] = p[b3 + 2];
          v[a3] = v[b3]; v[a3 + 1] = v[b3 + 1]; v[a3 + 2] = v[b3 + 2];
          life[i] = life[n]; max[i] = max[n]; s0[i] = s0[n]; s1[i] = s1[n]; rot[i] = rot[n]; rv[i] = rv[n];
          col[a4] = col[b4]; col[a4 + 1] = col[b4 + 1]; col[a4 + 2] = col[b4 + 2]; col[a4 + 3] = col[b4 + 3];
          drag[i] = drag[n]; grav[i] = grav[n]; stretch[i] = stretch[n]; kind[i] = kind[n]; seed[i] = seed[n]; bounce[i] = bounce[n];
        }
        continue;
      }
      const i3 = i * 3;
      const k = Math.exp(-drag[i] * dt);
      const puff = kind[i] === PUFF || kind[i] === SCUFF;
      // puffs are carried by the wind; solids are not
      const ax = puff ? wx : 0, az = puff ? wz : 0;
      v[i3] = (v[i3] - ax) * k + ax;
      v[i3 + 1] = v[i3 + 1] * k - grav[i] * dt;
      v[i3 + 2] = (v[i3 + 2] - az) * k + az;
      p[i3] += v[i3] * dt; p[i3 + 1] += v[i3 + 1] * dt; p[i3 + 2] += v[i3 + 2] * dt;
      if (bounce[i] && !under) {
        const gy = terrain.heightAt(p[i3], p[i3 + 2]) + 0.03;
        if (p[i3 + 1] < gy) {
          p[i3 + 1] = gy;
          v[i3 + 1] = Math.abs(v[i3 + 1]) * 0.32;
          v[i3] *= 0.55; v[i3 + 2] *= 0.55;
          rv[i] *= 0.5;
        }
      }
      rot[i] += rv[i] * dt;
      const t = life[i] / max[i];
      const i4 = i * 4;
      // fade: quick in, long out
      const fade = puff ? Math.min(1, t * 9) * (1 - t) * (1 - t) * 1.15 : kind[i] === CHIP ? Math.min(1, (1 - t) * 5) : 1 - t * t;
      const e = 1 - (1 - t) * (1 - t);
      data[o] = p[i3]; data[o + 1] = p[i3 + 1]; data[o + 2] = p[i3 + 2]; data[o + 3] = lerp(s0[i], s1[i], puff ? e : t);
      data[o + 4] = v[i3]; data[o + 5] = v[i3 + 1]; data[o + 6] = v[i3 + 2]; data[o + 7] = kind[i]===SCUFF ? p[i3+1]-stretch[i] : stretch[i];
      data[o + 8] = col[i4]; data[o + 9] = col[i4 + 1]; data[o + 10] = col[i4 + 2]; data[o + 11] = col[i4 + 3] * fade;
      data[o + 12] = rot[i]; data[o + 13] = kind[i]; data[o + 14] = seed[i]; data[o + 15] = t;
      o += STRIDE;
      i++;
    }
    this.n = n;
    this.geo.instanceCount = n;
    this.mesh.visible = n > 0;
    if (n > 0) {
      this.buf.clearUpdateRanges();
      this.buf.addUpdateRange(0, n * STRIDE);
      this.buf.needsUpdate = true;
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Pooled meshes: slash arcs, ground rings, telegraphs
// ---------------------------------------------------------------------------------------------

interface Timed {
  mesh: THREE.Mesh;
  t: number;
  dur: number;
  on: boolean;
  warning?: { x: number; z: number; r: number; yaw: number; shape: string; hostile: boolean; wake?: number; width: number };
}

function makeArcGeometry(): THREE.BufferGeometry {
  // A swept blade: wide in the middle of the swing, tapering to both ends. uv.x along, uv.y across.
  const seg = 28;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  const span = 2.5;
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    const a = (u - 0.5) * span;
    const wdt = Math.sin(u * Math.PI);
    const rO = 1.0, rI = 1.0 - 0.38 * wdt;
    // local: forward is -z, swing goes right to left
    pos.push(Math.sin(-a) * rO, 0, -Math.cos(a) * rO, Math.sin(-a) * rI, 0, -Math.cos(a) * rI);
    uv.push(u, 1, u, 0);
    if (i < seg) {
      const b = i * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const ARC_FRAG = /* glsl */ `
  uniform float uT; uniform vec3 uColor;
  varying vec2 vUv;
  void main() {
    // the bright edge sweeps along the arc; a tail fades behind it
    float head = uT * 1.25;
    float behind = head - vUv.x;
    float a = smoothstep(0.0, 0.03, behind) * exp(-behind * 2.4);
    float edge = smoothstep(0.1, 1.0, vUv.y);
    a *= edge * edge * 0.8 + 0.3 * vUv.y;
    a *= 1.0 - smoothstep(0.6, 1.0, uT);
    // fine streaks along the sweep, like the air tearing
    a *= 0.8 + 0.2 * sin(vUv.y * 46.0 + vUv.x * 3.0);
    gl_FragColor = vec4(uColor * a * (1.4 + 5.0 * edge * edge * edge * edge), 1.0);
  }`;
const BASIC_VERT = /* glsl */ `
  varying vec2 vUv; varying vec3 vWorld;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorld = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;

const RING_FRAG = /* glsl */ `
  uniform float uT; uniform vec3 uColor; uniform float uSoft;
  varying vec2 vUv;
  void main() {
    vec2 q = vUv * 2.0 - 1.0;
    float d = length(q);
    float r = 1.0 - (1.0 - uT) * (1.0 - uT);
    float wdt = mix(0.16, 0.05, uT) + uSoft;
    float a = (1.0 - smoothstep(0.0, wdt, abs(d - r * 0.92))) * (1.0 - uT) * (1.0 - uT);
    a += (1.0 - smoothstep(0.0, r * 0.92 + 0.001, d)) * 0.12 * (1.0 - uT) * (1.0 - uT) * (1.0 - uSoft * 4.0);
    gl_FragColor = vec4(uColor * a, 1.0);
  }`;

// Ground warnings: a grid draped on the ground, shape drawn in the fragment shader.
const TG_N = 32;
const TG_FRAG = /* glsl */ `
  uniform float uT; uniform vec3 uColor; uniform vec4 uShape; // x: 0 circle 1 cone 2 line, y: arc/2, z: width/length
  uniform float uTime; uniform float uFlash;
  varying vec2 vUv;

  // Dust runs into two cuts in the sand. The shadow and the crease at
  // its rim are stationary at the outer limit of the contact strip.
  vec4 cutSand(){
    float x=(vUv.x*2.-1.)*uShape.z;
    float s=vUv.y*uShape.y;
    float rx=abs(x);
    float u=rx/uShape.z;
    float endGap=min(s,uShape.y-s);
    float edge=min(endGap,uShape.z-rx);
    float pixel=clamp(.65*fwidth(edge),.005,.061);
    float grain=sin(7.2*s+3.4*x+.55*sin(9.*x));
    float drift=.018*sin(26.*s+3.*x+.67*sin(12.*x))+.014*grain;
    float decal=.031*sin(13.*s+4.*x+sin(4.52*x))+.013*sin(23.*s-9.*x);
    float lip=.075+drift*.48+.41*decal;
    float bevel=edge+.74*drift+decal;
    float shadow=1.-smoothstep(.082,.235+pixel,bevel);
    float strand=1.-smoothstep(.019,.035+pixel,abs(edge-lip));
    float scrape=1.-smoothstep(.006,.018+pixel,abs(bevel-.166-.011*grain));
    // A serrated print narrows in the attack direction. The twin
    // grooves reach the edge first and stay visible after the front.
    float gust=s+rx*.93+.054*grain+.025*sin(21.*s+7.*x);
    float run=abs(fract(gust*.58)-.5);
    float aa=clamp(.5*fwidth(gust),.004,.092);
    float claw=smoothstep(.21,.56,u)*(1.-smoothstep(.72,.91,u));
    float rib=claw*(1.-smoothstep(.012,.042+aa,run));
    float cut=gust-uT*(uShape.y+uShape.z+.1);
    float line=1.-smoothstep(.04,.108+pixel,abs(cut));
    float lee=1.-smoothstep(-.19,.05,cut);
    float bed=1.-smoothstep(.065,.56,abs(cut));
    float vane=claw*max(0.,1.-smoothstep(.038,.091+aa,abs(run-.09)));
    float heat=max(strand,max(rib*(.44+.42*lee),line));
    float print=max(vane*.78,max(shadow,bed*.81));
    vec3 hue=mix(vec3(.86,.046,.009),vec3(.056,.008,.003),print);
    hue=mix(hue,vec3(1.94,.13,.01),max(heat,scrape*.62));
    hue=mix(hue,vec3(2.11,1.61,.69),max(.19*strand,line*(.77+.18*uFlash)));
    // The rolling shadow follows the ridge even on white sand at noon.
    float under=1.-smoothstep(.056,.183+pixel,abs(cut+.184+drift));
    hue=mix(hue,vec3(.045,.007,.002),under*.97);
    float wear=.5+.5*sin(34.*s+41.*x+3.1*sin(15.*s+7.*x));
    float a=.058+.17*lee+.03*grain+.076*u*u+(.57+.11*wear)*print+.83*heat+.16*scrape+.56*under;
    a*=mix(.76,1.,smoothstep(.04,.58,endGap));
    return vec4(hue,min(.984,a)*smoothstep(.0,.061,uT+.038));
  }
  // The gate pennants cast a split tail down the committed route. The
  // warm and dark edges both survive without bloom or colour separation.
  vec4 gatePass() {
    float lane = vUv.y * uShape.y;
    float side = abs(vUv.x * 2.0 - 1.0);
    float rim = (1.0 - side) * uShape.z;
    float cut = min(min(lane, uShape.y-lane), rim);
    float filterW = min(.045, max(.008,fwidth(cut)));
    float ink = 1.0-smoothstep(.138-filterW,.138+filterW,cut);
    float thread = 1.0-smoothstep(.027,.046+filterW,abs(cut-.061));
    // A row of little folded flags, tails opening toward the rider.
    float row = mod(lane + side*.74,2.36);
    float fold = 1.0-smoothstep(.024,.042+filterW,abs(row-1.49));
    fold *= smoothstep(.31,.6,side) * (1.0-smoothstep(.72,.83,side));
    float offset = lane - uT*uShape.y + side*.83;
    float crest = 1.0-smoothstep(.056,.11+filterW,abs(offset));
    float fill = 1.0-smoothstep(-.39,.12,offset);
    float light = max(crest,max(thread,fold));
    float glow = (1.0-smoothstep(.05,.91,abs(offset))) * .25;
    float brighten = smoothstep(.83,1.0,uT)*uFlash;
    float alpha = (.064+.12*fill+.045*side*side) + glow + light*.67 + ink*.43;
    vec3 c = mix(vec3(.79,.048,.012),vec3(.099,.015,.003),ink);
    c = mix(c,vec3(1.39,.242,.03),light);
    c = mix(c,vec3(1.69,.84,.29),crest*(.48+.37*brighten)+thread*.29);
    return vec4(c, min(.98,alpha)*smoothstep(0.0,.05,uT+.025));
  }
  // The floor hums inwards before the first outward note. A Discord
  // adds the answering arc where the last expansion begins.
  vec4 gatherSound() {
    vec2 xy=2.0*vUv-1.0;
    float d=length(xy);
    if(d>1.0)discard;
    float a=atan(xy.y,xy.x+.0001);
    float pixel=min(.023,max(.002,fwidth(d)));
    float edge=1.0-smoothstep(.003,.016+pixel,abs(d-.985));
    float teeth=smoothstep(.52,.76,cos(24.0*a));
    float steps=teeth*(1.0-smoothstep(.019,.029,abs(d-.929)));
    float lip=abs(d-(1.0-uT));
    float chord=1.0-smoothstep(.008,.016+pixel,lip);
    float air=1.0-smoothstep(.01,.158,lip);
    float turn=uShape.y*(1.0-smoothstep(.003,.009+pixel,abs(d-.274)));
    float answer=turn*smoothstep(-.35,.7,cos(12.0*a+3.14159));
    float ink=max(edge,steps);
    float motif=max(max(chord,answer),ink);
    vec3 light=mix(vec3(.92,.095,.026),vec3(1.65,.30,.08),motif);
    light=mix(light,vec3(1.8,.88,.44),max(answer,chord*(.46+.23*uFlash)));
    return vec4(light,(.047+.054*(1.0-d)+.19*air+.73*motif)*smoothstep(0.0,.08,uT+.035));
  }
  void main() {
    if (uShape.x > 4.5) { gl_FragColor=cutSand(); return; }
    if (uShape.x > 3.5) { gl_FragColor=gatherSound(); return; }
    if (uShape.x > 2.5) { gl_FragColor=gatePass(); return; }
    // First row of PlaneGeometry has V=1 at local -Z. Keep the cone and
    // the fill aligned with the physical sweep, whose local forward is -Z.
    vec2 q = vec2(vUv.x, 1.0 - vUv.y) * 2.0 - 1.0;
    float d;      // 0 centre .. 1 edge, the fill coordinate
    float inside; // signed distance-ish to the border (positive inside), in uv units
    if (uShape.x < 0.5) {
      d = length(q);
      inside = 1.0 - d;
    } else if (uShape.x < 1.5) {
      d = length(q);
      float ang = abs(atan(q.x, -q.y));
      inside = min(1.0 - d, (uShape.y - ang) * d);
    } else {
      d = clamp(-q.y * 0.5 + 0.5, 0.0, 1.0);
      inside = min(min(uShape.z - abs(q.x), 1.0 - abs(q.y)), 1.0);
    }
    if (inside < 0.0) discard;
    // uShape.w: 1 for a man-sized mark, falling toward 0.12 for one that covers a battlefield.
    // A big one is a thin bright edge and a faint wash, never a sheet of colour over the world.
    float wash = uShape.w;
    float thin = max(wash, 0.3);
    float border = (1.0 - smoothstep(0.0, 0.05 * thin, inside));
    float fill = step(d, uT);
    float front = (1.0 - smoothstep(0.0, 0.07 * thin, abs(d - uT))) * step(d, uT + 0.02);
    float pulse = 0.9 + 0.1 * uFlash * sin(uTime * 6.8);
    float a = (0.064 + fill * 0.16) * wash + border * 0.66 * pulse + front * 0.48;
    // flash as it lands, then gone
    a *= 1.0 + smoothstep(0.86, 1.0, uT) * 0.64 * uFlash;
    a *= smoothstep(0.0, 0.06, uT + 0.03);
    gl_FragColor = vec4(uColor * (0.75 + 0.6 * border + 0.5 * front), clamp(a * 1.25, 0.0, 0.9));
  }`;

function addMat(frag: string, uniforms: Record<string, THREE.IUniform>, additive = true, side: THREE.Side = THREE.DoubleSide) {
  return new THREE.ShaderMaterial({
    uniforms, vertexShader: BASIC_VERT, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, side,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
}

// ---------------------------------------------------------------------------------------------
// Projectiles
// ---------------------------------------------------------------------------------------------

interface Shot {
  id: number;
  on: boolean;
  mesh: THREE.Mesh;
  kind: string;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  g: number;
  hostile: boolean;
  age: number;
  acc: number;
}

function shaftGeometry(len: number, rad: number, head: number, fletch: boolean): THREE.BufferGeometry {
  // Points along -z (three's lookAt convention is +z toward target for meshes; we orient manually).
  const parts: THREE.BufferGeometry[] = [];
  const sh = new THREE.CylinderGeometry(rad, rad, len, 5, 1);
  sh.rotateX(Math.PI / 2);
  parts.push(sh);
  const hd = new THREE.ConeGeometry(rad * 2.6, head, 4, 1);
  hd.rotateX(-Math.PI / 2);
  hd.translate(0, 0, -len / 2 - head / 2);
  parts.push(hd);
  if (fletch) {
    for (let i = 0; i < 3; i++) {
      const f = new THREE.PlaneGeometry(rad * 7, len * 0.2);
      f.rotateX(Math.PI / 2);
      f.translate(rad * 3.5, 0, len / 2 - len * 0.12);
      f.rotateZ((i / 3) * Math.PI * 2);
      parts.push(f);
    }
  }
  // merge
  let nv = 0, ni = 0;
  for (const p of parts) { nv += p.attributes.position.count; ni += p.index!.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const p of parts) {
    pos.set(p.attributes.position.array as Float32Array, vo * 3);
    nor.set(p.attributes.normal.array as Float32Array, vo * 3);
    const ix = p.index!.array;
    for (let i = 0; i < ix.length; i++) idx[io + i] = ix[i] + vo;
    vo += p.attributes.position.count; io += ix.length;
    p.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

// ---------------------------------------------------------------------------------------------
// The system
// ---------------------------------------------------------------------------------------------

const SAND: [number, number, number] = [0.8, 0.6, 0.39];
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _m = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _z = new THREE.Vector3(0, 0, -1);

function rnd(a: number, b: number) { return a + Math.random() * (b - a); }

export class Fx {
  sinkStart=-Infinity;
  readonly dust = new ParticleBatch(2600, false);
  readonly glow = new ParticleBatch(1400, true);
  private arcs: Timed[] = [];
  private rings: Timed[] = [];
  private tgs: Timed[] = [];
  readonly mountainSignal = new MountainSignal(G.scene);
  readonly cantorFloor = new CantorFloor(G.scene);
  readonly chord = new SignalChord(G.scene);
  readonly groundShock = new GroundShock(G.scene);
  readonly fusedSalt = new FusedSalt(G.scene);
  readonly strikeLines = new StrikeLines(G.scene);
  readonly diveShadows = new DiveShadows(G.scene);
  readonly bannerContact = new BannerContact(G.scene);
  readonly wakeMesh = new WakeMesh(G.scene);
  readonly bladeTrail = new BladeTrail(G.scene);
  private shots: Shot[] = [];
  private shotGeo: Record<string, THREE.BufferGeometry> = {};
  private readonly courierArrow=flightArrow();
  private shotMat: THREE.MeshBasicMaterial;
  private shotGlow: THREE.MeshBasicMaterial;
  private readonly line = new LashLine();
  private slideAcc = 0;
  private scourAcc=0;
  private arcFlip = 1;
  private runAcc = 0;
  private readonly summit = new SummitFall();
  readonly fragments = new BreakFragments();
  private wreckDrift = 0;
  private readonly wreckGrain = mulberry32(284533);
  /** Where the whip leaves the hand; the player rig sets this each frame. */
  readonly whipHand = new THREE.Vector3();
  /** Colour of sand under the player's feet (set from the biome). */
  readonly sand = new THREE.Color(SAND[0], SAND[1], SAND[2]);

  constructor() {
    const scene = G.scene;
    scene.add(this.dust.mesh, this.glow.mesh,this.summit.mesh,this.summit.dust.mesh,this.fragments.mesh);

    const arcGeo = makeArcGeometry();
    for (let i = 0; i < 10; i++) {
      const mesh = new THREE.Mesh(arcGeo, addMat(ARC_FRAG, { uT: { value: 0 }, uColor: { value: new THREE.Color() } }));
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 13;
      scene.add(mesh);
      this.arcs.push({ mesh, t: 0, dur: 0.2, on: false });
    }
    const ringGeo = new THREE.PlaneGeometry(2, 2, 1, 1);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 12; i++) {
      const mesh = new THREE.Mesh(ringGeo, addMat(RING_FRAG, { uT: { value: 0 }, uColor: { value: new THREE.Color() }, uSoft: { value: 0 } }));
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 11;
      scene.add(mesh);
      this.rings.push({ mesh, t: 0, dur: 0.5, on: false });
    }
    for (let i = 0; i < 20; i++) {
      const g = new THREE.PlaneGeometry(2, 2, TG_N, TG_N);
      g.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(g, addMat(TG_FRAG, {
        uT: { value: 0 }, uColor: { value: new THREE.Color() }, uShape: { value: new THREE.Vector4() }, uTime: U.uTime, uFlash,
      }, false));
      mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 9;
      scene.add(mesh);
      this.tgs.push({ mesh, t: 0, dur: 1, on: false });
    }

    this.shotGeo.arrow = shaftGeometry(0.82, 0.011, 0.07, true);
    this.shotGeo.javelin = shaftGeometry(1.7, 0.022, 0.24, false);
    this.shotGeo.spine = shaftGeometry(0.6, 0.03, 0.3, false);
    this.shotGeo.bullet = shaftGeometry(1.6, 0.012, 0.05, false);
    this.shotGeo.orb = new THREE.IcosahedronGeometry(0.16, 1);
    this.shotMat = new THREE.MeshBasicMaterial({ color: 0x3a2a1c });
    this.shotGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.2, 2.2) });

    scene.add(this.line.mesh);

    const ev = G.events;
    ev.on('fx:spawn', (e) => this.spawn(e.kind, e.x, e.y, e.z, e));
    ev.on('fx:telegraph', (e) => this.telegraph(e));
    ev.on('fx:cutInterrupted', ({ id }) => {
      for (const t of this.tgs) if (t.on && t.warning?.wake === id) {
        t.on = false;
        t.mesh.visible = false;
      }
    });
    ev.on('fx:projectile', (e) => this.shotStart(e));
    ev.on('fx:projectileEnd', (e) => this.shotEnd(e));
    ev.on('player:footstep', (e) => {
      const m=G.motor;
      if(!m||m.state==='external'||G.uzur?.onBoard||G.dungeon?.inside)return;
      const side=soleSide(e.foot),vx=m.vel.x,vz=m.vel.z,sp=Math.hypot(vx,vz);
      const s=Math.sin(m.yaw),c=Math.cos(m.yaw);
      kickDust(this.dust,e.surface,e.x+c*side,e.y,e.z-s*side,
        sp>.1?vx/sp:-s,sp>.1?vz/sp:-c,clamp01(e.speed/9),Math.sign(side),false,!!G.ui?.settings?.reduceMotion);
    });
    ev.on('player:land', (e) => {
      const m = G.motor;
      if (!m) return;
      const k=clamp01(e.impact/PLAYER_MOTOR_TUNING.hardLandImpact);
      if(k<.12 || e.surface==='water')return;
      if(e.surface==='rock'||e.surface==='salt'||e.surface==='scree'){
        this.shingle(m.pos,k);
        return;
      }
      const loose=e.surface==='sand'||e.surface==='ash';
      const load=loose?k:k*.48;
      this.ringOfDust(m.pos.x,m.pos.y+.05,m.pos.z,5+Math.round(load*11),
        1.3+load*3.7,.11+load*.22,.15+load*.16);
      if(load>.84)this.ring(m.pos.x,m.pos.y+.06,m.pos.z,1.2+load, .24,
        this.sand.r*.5,this.sand.g*.42,this.sand.b*.3,.045);
    });
    ev.on('player:jump', () => {
      const m = G.motor;
      if(!m || m.surface==='water')return;
      if(m.surface==='rock'||m.surface==='salt')this.shingle(m.pos,.26);
      else this.puffs(m.pos.x,m.pos.y+.05,m.pos.z,5,1.1,.2,.55,.34);
    });
    ev.on('player:dodge', (e) => {
      const m = G.motor;
      if (!m || m.surface==='water') return;
      if(m.surface==='rock'||m.surface==='salt'){
        this.shingle(m.pos,.46,-e.dirX,-e.dirZ);
        return;
      }
      kickDust(this.dust,m.surface,m.pos.x,m.pos.y,m.pos.z,e.dirX,e.dirZ,1,0,true,!!G.ui?.settings?.reduceMotion);
    });
  }

  // ---- building blocks ----

  /** Crumbs of dry stone kick away from each sole. The strongest landing
   * lifts them by less than a shin, even on a motionless support. */
  private shingle(pos:THREE.Vector3,k:number,dx=0,dz=0){
    const n=2+Math.floor(k*7),m=G.motor;
    const s=Math.sin(m.yaw),c=Math.cos(m.yaw);
    for(let i=0;i<n;i++){
      const foot=(i&1?1:-1)*.12,angle=rnd(0,6.28);
      const speed=rnd(.4,1)*(1+2*k),light=rnd(.48,1.42);
      this.dust.add(pos.x+c*foot,pos.y+.047,pos.z-s*foot,
        (Math.cos(angle)+dx)*speed,rnd(.5,1)*(1+1.46*k),(Math.sin(angle)+dz)*speed,
        rnd(.14,.33),rnd(.013,.032),.008,.69*light,.42*light,.27*light,
        .85,CHIP,15,.62);
    }
  }

  /** Low rolling puffs of sand. */
  puffs(x: number, y: number, z: number, n: number, speed: number, size: number, life: number, alpha: number) {
    const s = this.sand;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = speed * rnd(0.3, 1);
      this.dust.add(x + Math.cos(a) * 0.1, y, z + Math.sin(a) * 0.1, Math.cos(a) * sp, rnd(0.15, 0.6) * speed, Math.sin(a) * sp,
        life * rnd(0.7, 1.3), size, size * rnd(2.6, 4), s.r, s.g, s.b, alpha * rnd(0.6, 1), PUFF, -0.15, 2.4);
    }
  }

  /** Wind lifts a few fingers of fine sand over the dune below the broken wheel. */
  wheelDrift(x: number, z: number, dt: number) {
    const camera = G.camera.position;
    const wind = U.uWind.value;
    if (dt <= 0 || U.uUnderground.value > .5 || (camera.x-x)**2 + (camera.z-z)**2 > 35**2) return;

    const shift = clamp01((wind.y - .17) * 1.62);
    const gust = (.63 + .37 * Math.sin(U.uTime.value * 2.3)) ** 2;
    const reduce = G.ui?.settings?.reduceMotion ? .28 : 1;
    this.wreckDrift += dt * shift * (9 + 34 * gust) * reduce * (G.quality?.particles ?? 1);
    const r = this.wreckGrain;
    while (this.wreckDrift >= 1) {
      this.wreckDrift--;
      const approach = 1.5 + 1.8 * r();
      const lane = (r() - .5) * (1.4 + 2.2 * gust);
      const px = x - wind.x * approach - wind.z * lane;
      const pz = z - wind.z * approach + wind.x * lane;
      const bed = G.terrain.heightAt(px, pz);
      const ahead = G.terrain.heightAt(px + wind.x * 3, pz + wind.z * 3);
      const speed = 2.6 + 2.5 * shift + r() * 1.75;
      const slope = (ahead - bed) / 3;
      const high = .1 + .28 * r() + gust * r() * .22;
      this.dust.add(px, bed + high, pz, wind.x * speed, slope * speed + .02, wind.z * speed,
        .72 + r() * .55, .12 + .07 * r(), .28 + .12 * r(), .66, .418, .233,
        (.21 + .29 * gust) * shift, PUFF, -.15, .48, .61);
      if (r() < .64) this.dust.add(px, bed + high * 1.35, pz, wind.x * (speed + 1), slope * speed, wind.z * (speed + 1),
        .56 + .32 * r(), .01 + .012 * r(), .013, .92, .68, .39, .69 * shift, STREAK, .08, .12, .68);
    }
  }

  /** The crest throws a few slivers of quartz and sand past the two
   * edges of a lowered sight. World space lets turning the rider into
   * the wind, then looking back, reverse the flow naturally. */
  saddleSpray(speed:number,heading:number,rise:number,amount:number,dt:number) {
    if(!amount || speed<1 || dt<=0)return;
    const cam=G.camera,scale=Math.tan(cam.fov*Math.PI/360);
    const sideX=Math.cos(heading),sideZ=-Math.sin(heading);
    const slow=G.ui?.settings?.reduceMotion ? .24 : 1;
    const grains=clamp01(speed/18)*amount;
    this.scourAcc+=dt*142*grains*slow;
    while(this.scourAcc>=1){
      this.scourAcc--;
      for(let sign=-1;sign<=1;sign+=2){
        const z=rnd(1.04,2.1), h=z*scale;
        _v.set(sign*h*cam.aspect*rnd(.55,.96),h*rnd(-.66,-.1),-z);
        _v.applyQuaternion(cam.quaternion);
        const carry=-speed*rnd(.14,.24),spray=sign*rnd(.27,.89);
        const bright=Math.random()<.23;
        const r=h*rnd(.006,.015), gain=rnd(.82,1.63);
        this.dust.add(_v.x,_v.y,_v.z,sideZ*carry+sideX*spray,-rise*.15+rnd(.21,.91),-sideX*carry+sideZ*spray,
          rnd(.16,.28),r,r*.54, bright?.63:gain,bright?1.38:gain*.72,bright?1.29:gain*.38,
          .87*amount,SCOUR,3.7,.1,1.12*slow);
      }
    }
  }

  /** A ring of dust racing outward along the ground. */
  ringOfDust(x: number, y: number, z: number, n: number, speed: number, size: number, alpha: number) {
    const s = this.sand;
    const a0 = Math.random() * 6.283;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * 6.283 + rnd(-0.12, 0.12), sp = speed * rnd(0.75, 1.1);
      this.dust.add(x + Math.cos(a) * 0.25, y, z + Math.sin(a) * 0.25, Math.cos(a) * sp, rnd(0.1, 0.7), Math.sin(a) * sp,
        rnd(0.6, 1.1), size, size * rnd(3, 4.6), s.r, s.g, s.b, alpha * rnd(0.6, 1), PUFF, -0.1, 2.6);
    }
  }

  /** A fountain of sand: grains thrown up plus a body of dust. */
  burst(x: number, y: number, z: number, scale: number, dx = 0, dy = 1, dz = 0) {
    const s = this.sand;
    const n = Math.min(46, (10 + scale * 12) | 0);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, sp = rnd(0.6, 3.2) * scale, up = rnd(2.2, 6.5) * Math.sqrt(scale);
      this.dust.add(x + Math.cos(a) * 0.2 * scale, y + 0.1, z + Math.sin(a) * 0.2 * scale,
        Math.cos(a) * sp + dx * up * 0.7, up * (0.35 + 0.65 * dy), Math.sin(a) * sp + dz * up * 0.7,
        rnd(0.8, 1.7), 0.3 * scale, rnd(1.1, 2.1) * scale, s.r, s.g, s.b, rnd(0.28, 0.5), PUFF, 3.4, 1.5);
    }
    const g = Math.min(40, (8 + scale * 10) | 0);
    for (let i = 0; i < g; i++) {
      const a = Math.random() * 6.283, sp = rnd(1, 5) * scale, up = rnd(3, 9) * Math.sqrt(scale);
      this.dust.add(x, y + 0.1, z, Math.cos(a) * sp + dx * up, up * (0.3 + 0.7 * dy), Math.sin(a) * sp + dz * up,
        rnd(0.6, 1.2), rnd(0.02, 0.05), 0.02, s.r * 0.82, s.g * 0.8, s.b * 0.75, 1, CHIP, 14, 0.25, 0, 1);
    }
    this.ringOfDust(x, y + 0.08, z, Math.min(18, (6 + scale * 5) | 0), 2.2 + scale * 1.6, 0.35 * scale, 0.36);
  }

  /** Hard chips flying off a hit (stone, chitin, glass). */
  chips(x: number, y: number, z: number, n: number, r: number, g: number, b: number, speed: number, size: number, dx = 0, dy = 0, dz = 0) {
    for (let i = 0; i < n; i++) {
      _v.set(rnd(-1, 1), rnd(-0.2, 1), rnd(-1, 1)).normalize().multiplyScalar(speed * rnd(0.4, 1));
      const k = rnd(0.7, 1.1);
      this.dust.add(x, y, z, _v.x + dx * speed * 0.6, _v.y + dy * speed * 0.6 + 1.2, _v.z + dz * speed * 0.6,
        rnd(0.5, 1.1), size * rnd(0.5, 1.2), size * 0.5, r * k, g * k, b * k, 1, CHIP, 13, 0.3, 0, 1);
    }
  }

  /** Hot streaks: metal on metal, a round striking stone. */
  sparks(x: number, y: number, z: number, n: number, r: number, g: number, b: number, speed: number, dx = 0, dy = 0, dz = 0, spread = 1) {
    for (let i = 0; i < n; i++) {
      _v.set(rnd(-1, 1), rnd(-0.6, 1), rnd(-1, 1)).normalize().multiplyScalar(spread);
      _v.x += dx; _v.y += dy; _v.z += dz;
      _v.normalize().multiplyScalar(speed * rnd(0.35, 1));
      this.glow.add(x, y, z, _v.x, _v.y, _v.z, rnd(0.12, 0.34), rnd(0.012, 0.026), 0.004, r, g, b, 1, STREAK, 9, 2.5, 0.055);
    }
  }

  flash(x: number, y: number, z: number, size: number, r: number, g: number, b: number, life = 0.09) {
    const k = G.ui?.settings?.flash ?? 1;
    if (k <= 0) return;
    size *= 0.32 + 0.68*k;
    this.glow.add(x, y, z, 0, 0, 0, life, size, size * 1.7, r, g, b, k, GLOW, 0, 0);
  }

  ring(x: number, y: number, z: number, radius: number, dur: number, r: number, g: number, b: number, soft = 0) {
    const e = this.take(this.rings);
    e.dur = dur;
    e.mesh.position.set(x, y, z);
    e.mesh.scale.set(radius, 1, radius);
    const u = (e.mesh.material as THREE.ShaderMaterial).uniforms;
    u.uColor.value.setRGB(r, g, b).multiplyScalar(0.14 + 0.86*(G.ui?.settings?.flash ?? 1));
    u.uSoft.value = soft;
  }

  arc(x: number, y: number, z: number, yaw: number, scale: number, r: number, g: number, b: number, tilt = 0, dur = 0.2, pitch = 0) {
    const e = this.take(this.arcs);
    e.dur = dur;
    e.mesh.position.set(x, y, z);
    e.mesh.rotation.set(pitch, yaw, tilt, 'YXZ');
    e.mesh.scale.setScalar(scale);
    (e.mesh.material as THREE.ShaderMaterial).uniforms.uColor.value.setRGB(r, g, b).multiplyScalar(0.38 + 0.62*(G.ui?.settings?.flash ?? 1));
  }

  private take(pool: Timed[]): Timed {
    let best = pool[0];
    for (let i = 0; i < pool.length; i++) {
      const e = pool[i];
      if (!e.on) { best = e; break; }
      if (e.t / e.dur > best.t / best.dur) best = e;
    }
    best.on = true; best.t = 0; best.mesh.visible = true;
    (best.mesh.material as THREE.ShaderMaterial).uniforms.uT.value = 0;
    return best;
  }

  // ---- events ----

  spawn(kind: string, x: number, y: number, z: number, e: Partial<GameEvents['fx:spawn']> = {}) {
    const s = e.scale ?? 1;
    const dx = e.dx ?? 0, dy = e.dy ?? 0, dz = e.dz ?? 0;
    const hasC = e.color !== undefined;
    if (hasC) _c.setHex(e.color!);
    switch (kind) {
      case 'sink_draw': {
        // The exposed throat takes the heavy grains straight down. Dust
        // breaks off the bank in short arcs, leaving holes over the latches.
        this.sinkStart=G.time.now;
        if(G.ui?.settings?.reduceMotion)break;
        const {x:sx,z:sz}=SINK_MOUTH, sand=this.sand;
        const n=Math.round(186*(G.quality?.particles??1));
        for(let i=0;i<n;i++){
          const a=i*2.4001,u=Math.sin(a),v=Math.cos(a);
          const r=rnd(2.4,4.7);
          const px=sx+u*r,pz=sz+v*r;
          const py=G.terrain.heightAt(px,pz);
          const speed=rnd(2.73,5.96);
          const vx=-u*speed+v*.72,vz=-v*speed-u*.72;
          if(i%4===0){
            this.dust.add(px,py+.072,pz,vx*.78,rnd(.04,1.18),vz*.78,rnd(.72,1.13),
              rnd(.076,.22),rnd(.47,1.06),sand.r,sand.g*.8,sand.b*.71,rnd(.19,.47),PUFF,6.7,.39);
          }else{
            const w=rnd(.014,.078);
            this.dust.add(px,py+.058,pz,vx,rnd(.31,1.33),vz,rnd(.9,1.38),
              w,w*.47,sand.r*.91,sand.g*.73,sand.b*.6,.92,CHIP,12,.069,.01);
          }
        }
        break;
      }
      case 'pool_entry': {
        // Launch from the plane. A low fan falls back on the wash while a
        // few finer drops separate above it, in the existing lit batch.
        const n=Math.round((16+s*72)*(G.quality?.particles??1));
        for(let j=0;j<n;j++){
          const a=j*2.39996+rnd(-.42,.42),c=Math.cos(a),q=Math.sin(a);
          const speed=rnd(.43,1.44)*(.6+s),lift=rnd(.69,1.38)*(.63+1.99*s);
          const radius=rnd(.16,.41),size=rnd(.005,.022)*(.49+.64*s),value=rnd(.95,1.78);
          this.dust.add(x+c*radius,y+.022,z+q*radius,c*speed,lift,q*speed,
            lift*.198,size,.004,.62*value,.81*value,value,.76,STREAK,9.81,.63,.41);
        }
        break;
      }
      case 'uzur_shale': {
        this.summit.release(x,y,z,dx,dz,s);
        // The fines separate first in the wind. Shards keep some of the
        // downward velocity and fall through the trailing dust.
        const sand=this.sand;
        for(let i=0;i<7;i++){
          const r=rnd(-2.43,2.43),q=rnd(-1.56,1.56);
          const vx=dx*(3.6+7*s)+r*1.9, vz=dz*(3.6+7*s)+q*1.9;
          if(i<2){
            this.dust.add(x+r,y+q-2,z+q,vx,rnd(-12,-4)-27*s,vz,
              rnd(1.05,1.36),rnd(.37,1.31),rnd(4.1,9.7),sand.r*.54,sand.g*.48,sand.b*.49,rnd(.09,.17),PUFF,4,.56,.047);
          }else{
            const size=rnd(.11,.51);
            this.dust.add(x+r,y+q,z+q,vx,rnd(-5,2)-43*s,vz,
              rnd(1.35,2.36),size,.41*size,.29,.17,.09,1,CHIP,21,.08,.009);
          }
        }
        break;
      }
      case 'uzur_grit':
      case 'uzur_scree': {
        const falling=kind==='uzur_grit',n=falling?16:12;
        const sand=this.sand;
        this.chips(x,y,z,n,.32,.23,.16,4.26*s,.13*s,dx,dy,dz);
        for(let i=0;i<n;i++){
          const a=i/n*Math.PI*2,r=s*rnd(.78,2.7);
          const ux=Math.sin(a)*r,uz=Math.cos(a)*r;
          this.dust.add(x+ux,y+1.24,z+uz,ux*1.41,falling?rnd(-8,2):rnd(2,13),uz*1.41,
            rnd(1.37,2.4),s*.83,s*rnd(4.1,8.2),sand.r,sand.g,sand.b,rnd(.24,.54),PUFF,falling?13:1.2,falling?.1:.81);
        }
        break;
      }
      case 'uzur_spire':
        this.mountainSignal.answer(x,y,z,s);
        break;
      case 'sky_fork':
        this.strikeLines.weather(x,y,z);
        break;
      case 'prism_fuse':
      case 'prism_fork':
        if(e.tx!==undefined && e.tz!==undefined)this.fusedSalt.add(kind==='prism_fork',x,z,e.tx,e.tz);
        break;
      case 'prism_arc':
      case 'echo_cord':
        if (e.tx !== undefined && e.ty !== undefined && e.tz !== undefined) {
          this.strikeLines.add(kind==='echo_cord', x,y,z,e.tx,e.ty,e.tz,e.conductor);
          if(kind==='prism_arc'&&y-e.ty>11&&!G.ui?.settings?.reduceMotion&&(G.ui?.settings?.flash??1)>0){
            this.flash(e.tx,e.ty+.16,e.tz,1.17,1.18,2.76,6.4,.21);
            this.sparks(e.tx,e.ty,e.tz,17,.55,2.05,5.85,10,0,.69,0);
          }
        }
        break;
      case 'cantor_counter':
        this.ring(x,y+.04,z,1.05,.42,.56,1.72,1.43);
        this.sparks(x,y,z,8,.89,2,1.74,2.2,0,.85,0);
        break;
      case 'cantor_hymn':
        for(let j=0;j<29;j++){
          const a=j*2.4, r=rnd(1.8,4.8), k=1/rnd(0.84,1.5);
          const u=Math.sin(a)*r, v=Math.cos(a)*r;
          this.dust.add(x+u,y+0.2,z+v,-u*k,0.7,-v*k,1/k,0.71,0.15,0.73,0.49,0.26,0.32,PUFF,0.1,0);
        }
        break;
      case 'cantor_silence':
        this.puffs(x,y,z,7,0.7,0.2,0.68,0.44);
        break;
      case 'cantor_shift':
      case 'cantor_erg':
      case 'cantor_marrow':
      case 'cantor_glass':
      case 'cantor_high':
        this.ring(x,y,z,1.8,0.6,_c.r*1.4,_c.g*1.4,_c.b*1.4);
        this.sparks(x,y,z,8,_c.r*2,_c.g*2,_c.b*2,3,0,1,0);
        break;
      case 'rusk_snap': {
        // A small contact high on the raised side. Leave the pennant
        // moving against the sky after this accent has died away.
        if (!G.ui?.settings?.reduceMotion) this.flash(x,y,z,.39,3.2,1.66,.48,.118);
        this.sparks(x,y,z,9,2.87,1.61,.51,4.4,dx,1.22,dz,.76);
        break;
      }
      case 'rusk_stamp':
      case 'rusk_spent': {
        const miss=kind==='rusk_spent',sand=this.sand;
        const n=miss?26:15;
        // On the stamp a handful of grit skips down the road. On the
        // miss it parts to either side as the foot stops the upper body.
        for(let j=0;j<n;j++){
          const side=rnd(.19,1.2)*(j%2?1:-1),out=side*(miss?4.4:1.14);
          const speed=rnd(1.32,miss?3.96:6.7),light=rnd(.94,2.24);
          const vx=dx*speed-dz*out,vz=dz*speed+dx*out;
          this.dust.add(x-out*.021*dz,y+.064,z+out*.021*dx,vx,rnd(.53,miss?2.47:1.89),vz,
            rnd(.26,.52),rnd(.023,.053),.012,sand.r*light,sand.g*light,sand.b*light,.96,CHIP,11,.38);
          if(j%5===0)this.dust.add(x,y+.11,z,vx*.54,.41,vz*.54,
            rnd(.34,.59),.21,miss?.85:.67,sand.r,sand.g*.86,sand.b*.61,.38,PUFF,.28,.62);
        }
        if(miss)this.sparks(x,y+.069,z,12,2.4,1.29,.31,3.8,dx,.78,dz,1.34);
        break;
      }
      case 'rusk_land': {
        // Two thin fans at the trailing edge. Keep the grit and
        // rolling dust below the shoulder, even in a cross-light.
        const sand=this.sand;
        for(let side=-1;side<=1;side+=2){
          const tx=-dz*side,tz=dx*side;
          const ox=x+tx*.39-dx*.18,oz=z+tz*.39-dz*.18;
          for(let j=0;j<16;j++){
            const forward=rnd(-1.2,4.4)*s,out=rnd(1.6,5.6)*s,light=rnd(.95,2.3);
            this.dust.add(ox+rnd(-.08,.08),y+.06,oz+rnd(-.08,.08),
              dx*forward+tx*out,rnd(1.3,2.6)*s,dz*forward+tz*out,
              rnd(.31,.64),rnd(.022,.045),.012,sand.r*light,sand.g*light,sand.b*light,.96,CHIP,12,.38);
          }
          for(let j=-1;j<=1;j++){
            this.dust.add(ox+dx*.33*j,y+.14,oz+dz*.33*j,
              dx*.83+tx*2.08,.34,dz*.83+tz*2.08,rnd(.44,.66),.30,.83*s,
              sand.r,sand.g*.86,sand.b*.68,.44,PUFF,.35,.59);
          }
        }
        break;
      }
      case 'rusk_skid': {
        const yaw=e.yaw??0;
        const vx=-Math.sin(yaw)*s, vz=-Math.cos(yaw)*s;
        const sand=this.sand;
        for(let j=0;j<6;j++){
          const spread=rnd(-.45,.45), speed=rnd(1.36,5.7);
          this.dust.add(x-vz*spread,y+.06,z+vx*spread,vx*speed,rnd(.55,1.42),vz*speed,
            rnd(.38,.61),rnd(.025,.042),.01,sand.r*1.8,sand.g*1.36,sand.b*.91,1,CHIP,8,.23);
        }
        this.dust.add(x,y+.13,z,vx*2,.32,vz*2,.61,.24,.82,sand.r,sand.g*.76,sand.b*.61,.29,PUFF,.3,.35);
        break;
      }
      case 'rusk_break':
        this.sparks(x,y,z,9,2.45,1.5,.56,3.4*s,0,.55,0);
        break;
      case 'rusk_fall':
        this.sparks(x,y,z,5,2.4,1.55,0.71,2.8,dx,0.2,dz);
        break;
      case 'wake_spray': {
        // A dark falloff in the lee is easier to read against the spray.
        // The chip trajectories start on the displaced surface, not the dune.
        const sand = this.sand;
        const n = 4 + Math.floor(s*6);
        for (let j=0;j<n;j++) {
          const speed = rnd(0.45,1.74)*s, sun = rnd(0.83,1.52);
          this.dust.add(x+rnd(-0.19,0.19),y+0.07,z+rnd(-0.19,0.19),
            dx*speed + rnd(-0.68,0.68),rnd(0.67,3.1)*s,dz*speed+rnd(-0.68,0.68),
            rnd(0.38,0.82),rnd(0.014,0.034),0.009,sand.r*sun,sand.g*sun,sand.b*sun,0.95,CHIP,10,0.36);
        }
        this.dust.add(x,y+0.1,z,dx*0.82,0.44,dz*0.82,0.71,0.22,1.14*s,
          sand.r*1.23,sand.g*1.21,sand.b*1.19,0.28,PUFF,0.48,0.5);
        break;
      }
      case 'sand_puff':
        this.puffs(x, y + 0.05, z, (5 * s + 2) | 0, 1.2 * s, 0.22 * s, 0.7, 0.38);
        break;
      case 'sand_burst':
        this.burst(x, y, z, s, dx, dy || 1, dz);
        break;
      case 'singer_wash':
      case 'breach':
        if (G.singer?.riding) {
          // Throw the sheet out along both flanks. The leading scale
          // opens the sand ahead of the courier instead of underfoot.
          let nearest=Infinity, rightX=0, rightZ=1, offset=3;
          for (const segment of G.singer.segments) {
            const {pos,dir,radius}=segment;
            const d=(x-pos.x)**2+(y-pos.y)**2+(z-pos.z)**2;
            if (d>=nearest)continue;
            nearest=d;
            const length=Math.max(.01,Math.hypot(dir.x,dir.z));
            rightX=-dir.z/length; rightZ=dir.x/length;
            offset=radius*.81;
          }
          const breach=kind==='breach';
          const size=breach?Math.min(3.2,s*1.74):s*.46;
          for(let side=-1;side<=1;side+=2) {
            const px=x+rightX*offset*side, pz=z+rightZ*offset*side;
            this.burst(px,G.terrain.heightAt(px,pz),pz,size,
              side*rightX*.82,breach?.91:.54,side*rightZ*.82);
          }
          if(breach)this.ringOfDust(x,y+.08,z,22,8*s,1.24*s,.28);
          break;
        }
        this.burst(x, y, z, Math.min(6, s * 3), 0, 1, 0);
        this.burst(x + rnd(-2, 2) * s, y, z + rnd(-2, 2) * s, Math.min(5, s * 2.2), 0, 1, 0);
        this.ringOfDust(x, y + 0.2, z, 26, 9 * s, 1.4 * s, 0.4);
        break;
      case 'dust_ring':
        this.ringOfDust(x, y + 0.08, z, (12 + s * 8) | 0, 3.2 * s + 1.5, 0.4 * s, 0.4);
        break;
      case 'shock':
        this.ring(x, y + 0.08, z, 3.2 * s, 0.45, hasC ? _c.r * 2 : 1.6, hasC ? _c.g * 2 : 1.25, hasC ? _c.b * 2 : 0.8, 0);
        this.ringOfDust(x, y + 0.08, z, (14 + s * 8) | 0, 5 * s + 2, 0.5 * s, 0.42);
        break;
      case 'echo_break': {
        // A small instant of light in the socket, then falling filaments.
        // A second expanding ring looks like another jump request.
        const r=hasC?_c.r:.15,g=hasC?_c.g:.89,b=hasC?_c.b:1;
        this.flash(x,y,z,.235,2.2*r,2.2*g,2.2*b,.074);
        if(!G.ui?.settings?.reduceMotion){
          for(let j=0;j<12;j++){
            const a=j*2.4,u=Math.sin(a),v=Math.cos(a);
            const speed=.96+1.1*Math.sin(j*1.5)**2;
            this.glow.add(x+.107*u,y+.082*Math.sin(j),z+.107*v,
              speed*u,1.6+.98*Math.sin(j*1.7),speed*v,.45+.03*(j%5),
              .023,.003,2.66*r,2.66*g,2.66*b,.95,STREAK,12,.76,.042);
          }
        }
        break;
      }
      case 'echo_pulse':
        this.ring(x, y + 0.1, z, 4 * s, 0.7, 0.5, 1.3, 2.2, 0.02);
        break;
      case 'spark':
        this.sparks(x, y, z, (9 * s + 4) | 0, hasC ? _c.r * 4 : 5, hasC ? _c.g * 4 : 3.4, hasC ? _c.b * 4 : 1.4, 7 * Math.sqrt(s), dx, dy, dz);
        this.flash(x, y, z, 0.32 * s, 3, 2.2, 1.1);
        break;
      case 'blood':
        // Kept dry: a spray of dark dust and a few heavy drops, not gore.
        for (let i = 0; i < 7 * s; i++) {
          _v.set(rnd(-1, 1) + dx * 1.6, rnd(0, 1) + dy, rnd(-1, 1) + dz * 1.6).multiplyScalar(rnd(1, 3.4));
          this.dust.add(x, y, z, _v.x, _v.y + 1, _v.z, rnd(0.3, 0.6), 0.05, rnd(0.2, 0.4), hasC ? _c.r : 0.36, hasC ? _c.g : 0.07, hasC ? _c.b : 0.06, 0.6, PUFF, 3, 2.5);
        }
        this.chips(x, y, z, (5 * s) | 0, hasC ? _c.r : 0.3, hasC ? _c.g : 0.05, hasC ? _c.b : 0.05, 3.5, 0.035, dx, dy, dz);
        break;
      case 'chitin':
        this.fragments.release(kind,x,y,z,s,dx,dy,dz);
        this.chips(x, y, z, (9 * s) | 0, hasC ? _c.r : 0.5, hasC ? _c.g : 0.36, hasC ? _c.b : 0.2, 5, 0.06, dx, dy, dz);
        this.puffs(x, y, z, 3, 1.4, 0.15, 0.4, 0.3);
        break;
      case 'stone_chips':
        this.fragments.release(kind,x,y,z,s,dx,dy,dz);
        this.chips(x, y, z, (10 * s) | 0, 0.52, 0.4, 0.3, 5.5, 0.055, dx, dy, dz);
        this.puffs(x, y, z, 4, 1.6, 0.2, 0.55, 0.35);
        break;
      case 'glass_shards':
        this.fragments.release(kind,x,y,z,s,dx,dy,dz);
        this.chips(x, y, z, (10 * s) | 0, 0.55, 0.85, 0.95, 6, 0.06, dx, dy, dz);
        this.sparks(x, y, z, (8 * s) | 0, 1.4, 3, 4.2, 6, dx, dy, dz);
        break;
      case 'slash':
        // tilt the sweep toward the camera and alternate its roll, so it never reads as a flat line
        this.arcFlip = -this.arcFlip;
        this.arc(x, y, z, e.yaw ?? 0, (e.scale ?? 1.9) * 0.8, hasC ? _c.r * 0.8 : 0.8, hasC ? _c.g * 0.8 : 0.7, hasC ? _c.b * 0.8 : 0.55,
          dy * 0.9 + this.arcFlip * rnd(0.25, 0.5), 0.22, 0.3 + dx * 0.9);
        break;
      case 'muzzle': {
        this.flash(x, y, z, 0.42 * s, 6, 4, 1.8, 0.06);
        this.sparks(x, y, z, 9, 6, 3.6, 1.3, 16 * s, dx, dy, dz, 0.3);
        for (let i = 0; i < 5; i++) {
          this.dust.add(x + dx * 0.2, y + dy * 0.2, z + dz * 0.2, dx * rnd(1, 4) + rnd(-0.5, 0.5), dy * rnd(1, 4) + rnd(0.1, 0.7), dz * rnd(1, 4) + rnd(-0.5, 0.5),
            rnd(0.5, 1.0), 0.1, rnd(0.5, 0.9), 0.5, 0.48, 0.46, 0.34, PUFF, -0.4, 2.2);
        }
        break;
      }
      case 'tracer': {
        if (e.tx === undefined) break;
        _a.set(e.tx - x, (e.ty ?? y) - y, (e.tz ?? z) - z);
        const len = _a.length();
        if (len < 0.5) break;
        _a.multiplyScalar(1 / len);
        const sp = 240;
        const n = Math.min(10, 2 + ((len / 14) | 0));
        for (let i = 0; i < n; i++) {
          const o = (i / n) * len * 0.5;
          const life = Math.max(0.03, (len - o) / sp);
          this.glow.add(x + _a.x * o, y + _a.y * o, z + _a.z * o, _a.x * sp, _a.y * sp, _a.z * sp, life, 0.022, 0.012, 5, 3.6, 1.6, 0.9, STREAK, 0, 0, 0.02);
        }
        break;
      }
      case 'arrow_trail':
        this.glow.add(x, y, z, 0, 0, 0, 0.22, 0.03, 0.005, 1.2, 1.0, 0.7, 0.35, GLOW, 0, 0);
        break;
      case 'heal':
        for (let i = 0; i < 16; i++) {
          const a = Math.random() * 6.283, r = rnd(0.25, 0.6);
          this.glow.add(x + Math.cos(a) * r, y + rnd(0, 0.6), z + Math.sin(a) * r, 0, rnd(0.8, 2.2), 0, rnd(0.5, 1.0), 0.05, 0.01, 0.6, 2.4, 1.3, 1, GLOW, -0.3, 0.6);
        }
        this.ring(x, y + 0.06, z, 1.3, 0.6, 0.3, 1.3, 0.7, 0.03);
        break;
      case 'levelup':
        for (let i = 0; i < 40; i++) {
          const a = (i / 40) * 6.283, r = 0.5;
          this.glow.add(x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, Math.cos(a) * 1.2, rnd(2, 6), Math.sin(a) * 1.2, rnd(0.7, 1.3), 0.07, 0.01, 3.4, 2.5, 0.9, 1, GLOW, -0.5, 1.1);
        }
        this.ring(x, y + 0.06, z, 4.5, 0.8, 2.6, 1.9, 0.7, 0.02);
        this.ring(x, y + 0.06, z, 2.2, 0.5, 2.6, 2.2, 1.4, 0.04);
        this.flash(x, y + 1, z, 2.4, 2.4, 1.8, 0.8, 0.25);
        break;
      case 'pickup':
        for (let i = 0; i < 8; i++) {
          this.glow.add(x + rnd(-0.15, 0.15), y + rnd(0, 0.3), z + rnd(-0.15, 0.15), rnd(-0.6, 0.6), rnd(1, 2.6), rnd(-0.6, 0.6), rnd(0.3, 0.6), 0.05, 0.008,
            hasC ? _c.r * 3 : 3, hasC ? _c.g * 3 : 2.3, hasC ? _c.b * 3 : 0.9, 1, GLOW, 0, 1.5);
        }
        break;
      case 'listener_eye':
        this.glow.add(x,y,z,0,0,0,.57,.48,1.67,4.3,1.46,.52,1,GLOW,0,0);
        for(let j=0;j<s;j++)
          this.glow.add(x,y+.35+j*.5,z,0,.32,0,.92,.21,.084,2.56,1.32,.55,1,GLOW,0,0);
        break;
      case 'shade_chime':
        for(let k=0;k<13;k++){
          const u=Math.cos(k*2.4),v=Math.sin(k*2.4);
          this.glow.add(x+.74*u,y,z+.74*v,.24*u,1.1+.23*(k%4),.24*v,
            .42+.12*(k%3),.054,.013,.51,1.59,1.68,.86,STREAK,.9,.3,.81);
        }
        break;
      case 'glint':
        if(s>1) {
          this.glow.add(x,y,z,0,0,0,.31,.16*s,.31*s,4.8,3.7,2.1,1,GLOW,0,0);
          for(const u of [-1,1])this.glow.add(x,y,z,1.45*u,.28*u,0,.21,.045,.007,4,3,1.7,1,STREAK,0,2,.8);
        }
        this.glow.add(x, y, z, 0, 0, 0, 0.5, 0.02, 0.3 * s, hasC ? _c.r * 3 : 3, hasC ? _c.g * 3 : 2.6, hasC ? _c.b * 3 : 1.6, 0.9, GLOW, 0, 0);
        break;
      case 'signal_gather':
      case 'signal_burst':
        this.chord.emit(kind==='signal_gather',x,y,z,s);
        if(kind==='signal_burst') {
          this.sparks(x,y+.86,z,16+Math.floor(s),3.5,2.1,.82,6.8,0,.62,0,.55);
          if(G.motor.grounded&&G.motor.surface==='sand')this.ringOfDust(x,y+.08,z,15,.94,.16,.47);
        }
        break;
      case 'signal': {
        const r = hasC ? _c.r * 3 : 0.7, g = hasC ? _c.g * 3 : 2.0, b = hasC ? _c.b * 3 : 3.4;
        this.flash(x, y, z, 0.9 * s, r, g, b, 0.16);
        this.sparks(x, y, z, (12 * s) | 0, r * 1.4, g * 1.4, b * 1.4, 8 * s, dx, dy, dz);
        for (let i = 0; i < 8 * s; i++) {
          this.glow.add(x + rnd(-0.3, 0.3) * s, y + rnd(-0.3, 0.3) * s, z + rnd(-0.3, 0.3) * s, rnd(-1, 1), rnd(0.4, 2.5), rnd(-1, 1), rnd(0.5, 1.1), 0.06 * s, 0.01, r, g, b, 1, GLOW, -0.4, 0.8);
        }
        this.ring(x, y, z, 2.2 * s, 0.45, r * 0.6, g * 0.6, b * 0.6, 0.02);
        break;
      }
      case 'ember':
        for (let i = 0; i < 6 * s; i++) {
          this.glow.add(x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), rnd(-0.4, 0.4), rnd(0.8, 2.4), rnd(-0.4, 0.4), rnd(0.8, 1.8), 0.025, 0.005, 5, 2.2, 0.5, 1, GLOW, -0.6, 0.5);
        }
        break;
      case 'explosion':
        this.flash(x, y + 0.5, z, 3.2 * s, 7, 4.4, 1.6, 0.14);
        this.sparks(x, y + 0.4, z, 26, 7, 3.6, 1.2, 15 * s, 0, 0.5, 0);
        this.burst(x, y, z, 1.8 * s);
        this.ring(x, y + 0.1, z, 5 * s, 0.5, 2.4, 1.5, 0.6, 0);
        for (let i = 0; i < 10; i++) {
          this.dust.add(x + rnd(-0.6, 0.6) * s, y + rnd(0.2, 1.2) * s, z + rnd(-0.6, 0.6) * s, rnd(-2, 2), rnd(1, 4), rnd(-2, 2), rnd(1.2, 2.2), 0.6 * s, 2.4 * s, 0.16, 0.13, 0.11, 0.5, PUFF, -0.6, 1.6);
        }
        break;
      default:
        this.puffs(x, y, z, 4, 1.2, 0.2, 0.6, 0.35);
    }
  }

  telegraph(e: GameEvents['fx:telegraph']) {
    const yaw0 = e.yaw ?? 0;
    for (const t of this.tgs) {
      const old = t.warning;
      if (!t.on || !old || old.wake !== e.wake || old.shape !== e.shape || old.hostile !== (e.hostile !== false)) continue;
      if (Math.abs(old.r - e.r) > 0.15 * e.r || Math.abs(old.width - (e.w ?? e.arc ?? 0)) > 0.1) continue;
      if (Math.abs(old.yaw - yaw0) > 0.06 || Math.hypot(old.x - e.x, old.z - e.z) > 0.5) continue;
      if (t.dur - t.t > 0.05) { t.dur = Math.max(t.dur, t.t + e.dur); return; }
    }
    const t = this.take(this.tgs);
    t.warning = { x: e.x, z: e.z, r: e.r, yaw: yaw0, shape: e.shape, hostile: e.hostile !== false, wake: e.wake, width: e.w ?? e.arc ?? 0 };
    t.dur = Math.max(0.05, e.dur);
    const mesh = t.mesh;
    const u = (mesh.material as THREE.ShaderMaterial).uniforms;
    const hostile = e.hostile !== false;
    if (hostile) u.uColor.value.setRGB(1.5, 0.13, 0.04); else u.uColor.value.setRGB(0.1, 0.6, 1.5);
    const yaw = e.yaw ?? 0;
    let sx = e.r, sz = e.r, ox = 0, oz = 0;
    if (e.shape === 'line') {
      // the quad spans the whole length, starting at the caster
      sx = Math.max(0.3, (e.w ?? 1) * 0.5);
      sz = e.r * 0.5;
      ox = -Math.sin(yaw) * sz; oz = -Math.cos(yaw) * sz;
      if (e.pass) u.uShape.value.set(3, e.r, sx, 0);
      else if(e.wake) u.uShape.value.set(5, e.r, sx, 0);
      else u.uShape.value.set(2, 0, 1, 0);
    } else if (e.shape === 'cone') {
      u.uShape.value.set(1, (e.arc ?? 1.2) * 0.5, 0, 0);
    } else if (e.sound) u.uShape.value.set(4, e.sound.reverse?1:0, 0, 0);
    else u.uShape.value.set(0, 0, 0, 0);
    u.uShape.value.w = Math.min(1, Math.max(0.12, 14 / Math.max(sx, sz)));
    // (the drape follows the ground between grid points only so well: lift it by what a cell can miss)
    const lift = 0.07 + (Math.max(sx, sz) * 2 / TG_N) * 0.04;
    // Drape over the ground. Outdoors that is the terrain; indoors one ray finds the floor.
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const under = e.sound?.floor !== undefined || U.uUnderground.value > 0.5;
    const cx = e.x + ox, cz = e.z + oz;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const floor = e.sound?.floor ?? (under ? groundYBelow(cx, cz, (G.motor?.pos.y ?? 0) + 2.5) : 0);
    const terrain = G.terrain;
    let i = 0;
    for (let r = 0; r <= TG_N; r++) {
      if (e.pass) {
        const k=1-r/TG_N;
        const wx=e.x+(e.pass.tx-e.x)*k, centre=gateZ(e.z,e.pass,k);
        const extent=Math.sign(e.pass.tx-e.x)*sx*gateWidth(e.x,e.z,e.pass,k);
        for(let c=0;c<=TG_N;c++,i++){
          const wz=centre+extent*(c*2/TG_N-1);
          pos.setXYZ(i,wx,terrain.heightAt(wx,wz)+(G.wakes?.heightAt(wx,wz)??0)+lift,wz);
        }
        continue;
      }
      for (let c = 0; c <= TG_N; c++, i++) {
        const lx = ((c / TG_N) * 2 - 1) * sx, lz = ((r / TG_N) * 2 - 1) * sz;
        // rotate by yaw: local -z is forward
        const wx = cx + lx * cy + lz * sy, wz = cz - lx * sy + lz * cy;
        pos.setXYZ(i, wx, (under ? floor : terrain.heightAt(wx, wz) + (G.wakes?.heightAt(wx, wz) ?? 0)) + lift, wz);
      }
    }
    pos.needsUpdate = true;
    mesh.position.set(0, 0, 0);
  }

  private shotStart(e: { id: number; kind: string; x: number; y: number; z: number; vx: number; vy: number; vz: number; gravity: number; hostile: boolean }) {
    let s: Shot | null = null;
    for (let i = 0; i < this.shots.length; i++) if (!this.shots[i].on) { s = this.shots[i]; break; }
    if (!s) {
      if (this.shots.length >= 48) return;
      const mesh = new THREE.Mesh(this.shotGeo.arrow, this.shotMat);
      mesh.frustumCulled = false;
      G.scene.add(mesh);
      s = { id: 0, on: false, mesh, kind: '', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, hostile: false, age: 0, acc: 0 };
      this.shots.push(s);
    }
    const k = e.kind;
    const geo = k.includes('bullet') || k.includes('round') ? 'bullet' : k.includes('javelin') ? 'javelin' : k.includes('spine') || k.includes('shard') || k.includes('quill') ? 'spine'
      : k.includes('arrow') || k.includes('bolt') ? 'arrow' : 'orb';
    const courier=!e.hostile && k.includes('arrow');
    s.mesh.geometry = courier ? this.courierArrow.geometry : this.shotGeo[geo];
    s.mesh.material = courier ? this.courierArrow.material :
      geo === 'bullet' || geo === 'orb' ? this.shotGlow : this.shotMat;
    s.mesh.scale.setScalar(geo === 'orb' && k.includes('sand') ? 1.6 : 1);
    s.mesh.visible = true;
    s.on = true; s.id = e.id; s.kind = courier && k==='sung_arrow' ? 'sung' : geo;
    s.x = e.x; s.y = e.y; s.z = e.z; s.vx = e.vx; s.vy = e.vy; s.vz = e.vz; s.g = e.gravity; s.hostile = e.hostile;
    s.age = 0; s.acc = 0;
  }

  private shotEnd(e: { id: number; x: number; y: number; z: number; hit: 'actor' | 'world' | 'none' }) {
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (!s.on || s.id !== e.id) continue;
      s.on = false;
      s.mesh.visible = false;
      if (e.hit === 'world') {
        const sp = Math.hypot(s.vx, s.vy, s.vz) || 1;
        if (s.kind === 'bullet') this.sparks(e.x, e.y, e.z, 7, 5, 3.2, 1.3, 7, -s.vx / sp, 0.6, -s.vz / sp);
        this.puffs(e.x, e.y, e.z, s.kind === 'bullet' ? 5 : 3, 1.6, 0.14, 0.5, 0.36);
      }
      return;
    }
  }

  /** The player's continuous sand: surf spray, sprint dust, skids. */
  private playerSand(dt: number) {
    const m = G.motor;
    if (!m || dt <= 0) return;
    if(m.surface==='rock'||m.surface==='salt'||m.surface==='water'){
      this.slideAcc=this.runAcc=0;
      return;
    }
    const sp = m.speed;
    const s = this.sand;
    if (m.state === 'slide' && m.grounded && sp > 2.5) {
      // Rooster tail: thrown up and back from the board edge, harder when carving.
      const carve = Math.min(1, Math.abs(m.carve) * 0.7);
      const rate = (16 + sp * 2.6) * (1 + carve * 1.6);
      this.slideAcc += rate * dt;
      const ux = m.vel.x / sp, uz = m.vel.z / sp;
      const side = m.carve > 0 ? 1 : -1;
      // On a steep run the old dust hung exactly between lens and rider.
      // The heavier part of the plume keeps some downhill velocity.
      const fall = Math.max(0,Math.min(1,-m.vel.y/sp));
      // right of travel
      const rx = -uz, rz = ux;
      while (this.slideAcc >= 1) {
        this.slideAcc -= 1;
        const lat = side * carve * rnd(1.5, 4.5) + rnd(-0.8, 0.8);
        const back = rnd(0.05, 0.4) * sp;
        this.dust.add(m.pos.x + rx * rnd(-0.25, 0.25) - ux * 0.2, m.pos.y + 0.08, m.pos.z + rz * rnd(-0.25, 0.25) - uz * 0.2,
          ux * back + rx * lat, rnd(0.8, 2.4) + sp * 0.06 + carve * 1.6 - fall * back * .62, uz * back + rz * lat,
          rnd(0.7, 1.4), 0.22, rnd(0.9, 1.8) + sp * 0.03, s.r, s.g, s.b, rnd(0.2, 0.4)*(1-.49*fall), PUFF, 1.6, 1.3);
        if (Math.random() < 0.55) {
          this.dust.add(m.pos.x + rx * rnd(-0.2, 0.2), m.pos.y + 0.06, m.pos.z + rz * rnd(-0.2, 0.2),
            ux * sp * rnd(0.2, 0.6) + rx * lat * 1.5, rnd(1.5, 4.5) + carve * 2, uz * sp * rnd(0.2, 0.6) + rz * lat * 1.5,
            rnd(0.4, 0.8), rnd(0.018, 0.04), 0.015, s.r * 0.85, s.g * 0.82, s.b * 0.78, 1, CHIP, 13, 0.3, 0, 1);
        }
      }
    } else if (m.grounded && ((m as any).skidding || (m.sprinting && sp > 7.5))) {
      this.runAcc += ((m as any).skidding ? 34 : 9) * dt;
      while (this.runAcc >= 1) {
        this.runAcc -= 1;
        this.dust.add(m.pos.x + rnd(-0.2, 0.2), m.pos.y + 0.06, m.pos.z + rnd(-0.2, 0.2), m.vel.x * 0.12 + rnd(-0.5, 0.5), rnd(0.2, 0.8), m.vel.z * 0.12 + rnd(-0.5, 0.5),
          rnd(0.6, 1.1), 0.18, rnd(0.7, 1.2), s.r, s.g, s.b, rnd(0.18, 0.3), PUFF, -0.1, 2);
      }
    } else {
      this.slideAcc = 0;
    }
  }


  /** The equipment pass writes the current hand-space tip transforms. */
  updateWeapons(dt:number) {
    this.bladeTrail.update(dt);
    this.chord.update(dt);
  }

  update(dt: number) {
    uFlash.value = G.ui?.settings?.flash ?? 1;
    if (dt > 0) {
      this.wakeMesh.update(G.wakes);
      this.diveShadows.update();
      this.bannerContact.update();
      this.strikeLines.update(dt);
      this.fusedSalt.update(dt);
      this.groundShock.update();
      this.cantorFloor.update(G.dungeon?.cantor);
      this.mountainSignal.update(G.uzur,dt);
      this.summit.update(dt);
      this.fragments.update(dt);
    }
    this.playerSand(dt);
    this.dust.update(dt);
    this.glow.update(dt);
    for (const pool of [this.arcs, this.rings, this.tgs]) {
      for (let i = 0; i < pool.length; i++) {
        const e = pool[i];
        if (!e.on) continue;
        e.t += dt;
        if (e.t >= e.dur) {
          e.on = false; e.mesh.visible = false;
          continue;
        }
        (e.mesh.material as THREE.ShaderMaterial).uniforms.uT.value = e.t / e.dur;
      }
    }
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i];
      if (!s.on) continue;
      s.age += dt;
      if (s.age > 8) { s.on = false; s.mesh.visible = false; continue; }
      s.vy -= s.g * dt;
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      s.mesh.position.set(s.x, s.y, s.z);
      _v.set(s.vx, s.vy, s.vz).normalize();
      s.mesh.quaternion.copy(_q.setFromUnitVectors(_z, _v));
      // a thin wake so the eye can follow it
      s.acc += dt * (s.kind === 'bullet' ? 0 : 60);
      while (s.acc >= 1) {
        s.acc -= 1;
        if (s.hostile) this.glow.add(s.x, s.y, s.z, 0, 0, 0, 0.3, 0.05, 0.005, 2.2, 0.5, 0.2, 0.55, GLOW, 0, 0);
        // Keep the perfect beat on the moving shot. A ground ring at
        // eye height crosses the sight on every descent of the saddle.
        else if(s.kind==='sung'){
          const lag=s.acc/60;
          if(s.age-lag<.04)continue;
          this.glow.add(s.x-s.vx*lag,s.y-s.vy*lag,s.z-s.vz*lag,s.vx*.26,s.vy*.26,s.vz*.26,.145,
            .023,.005,.78,2.5,3.4,.82,GLOW,0,.06);
        }
        else this.glow.add(s.x, s.y, s.z, 0, 0, 0, 0.2, 0.028, 0.004, 1.3, 1.1, 0.8, 0.4, GLOW, 0, 0);
      }
    }
    this.line.update(this.whipHand,G.combat?.whip,G.camera.position,G.time.now);
  }
}
