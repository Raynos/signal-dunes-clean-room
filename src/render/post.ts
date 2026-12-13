// HDR post pipeline: scene (half-float, MSAA) -> bloom pyramid -> sun shafts -> composite
// (sharpen, tonemap, grade, vignette, grain, dither) straight to the canvas.

import * as THREE from 'three';
import { U, mood } from './atmosphere';
import { G } from '../core/g';

const FS_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

function fsMaterial(frag: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: FS_VERT,
    fragmentShader: frag,
    uniforms,
    depthTest: false,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
}

const DOWN_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uTexel;
uniform float uFirst;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 pre(vec3 c) {
  // Soft-knee threshold on the first pass only; clamp fireflies.
  if (uFirst < 0.5) return c;
  c = min(c, vec3(24.0));
  float l = luma(c);
  float k = smoothstep(2.2, 5.0, l);
  return c * k;
}
void main() {
  // 13-tap downsample (Jimenez): wide, alias-free.
  vec2 t = uTexel;
  vec3 a = pre(texture2D(tSrc, vUv + t * vec2(-2.0, -2.0)).rgb);
  vec3 b = pre(texture2D(tSrc, vUv + t * vec2(0.0, -2.0)).rgb);
  vec3 c = pre(texture2D(tSrc, vUv + t * vec2(2.0, -2.0)).rgb);
  vec3 d = pre(texture2D(tSrc, vUv + t * vec2(-2.0, 0.0)).rgb);
  vec3 e = pre(texture2D(tSrc, vUv).rgb);
  vec3 f = pre(texture2D(tSrc, vUv + t * vec2(2.0, 0.0)).rgb);
  vec3 g = pre(texture2D(tSrc, vUv + t * vec2(-2.0, 2.0)).rgb);
  vec3 h = pre(texture2D(tSrc, vUv + t * vec2(0.0, 2.0)).rgb);
  vec3 i = pre(texture2D(tSrc, vUv + t * vec2(2.0, 2.0)).rgb);
  vec3 j = pre(texture2D(tSrc, vUv + t * vec2(-1.0, -1.0)).rgb);
  vec3 k = pre(texture2D(tSrc, vUv + t * vec2(1.0, -1.0)).rgb);
  vec3 l = pre(texture2D(tSrc, vUv + t * vec2(-1.0, 1.0)).rgb);
  vec3 m = pre(texture2D(tSrc, vUv + t * vec2(1.0, 1.0)).rgb);
  vec3 col = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  gl_FragColor = vec4(col, 1.0);
}`;

const UP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;   // smaller (blurrier) level
uniform sampler2D tBase;  // this level's downsample
uniform vec2 uTexel;
uniform float uMix;
void main() {
  vec2 t = uTexel;
  vec3 s = texture2D(tSrc, vUv + t * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, -1.0)).rgb
         + texture2D(tSrc, vUv + t * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, 1.0)).rgb;
  s += 2.0 * (texture2D(tSrc, vUv + t * vec2(0.0, -1.0)).rgb + texture2D(tSrc, vUv + t * vec2(0.0, 1.0)).rgb
         + texture2D(tSrc, vUv + t * vec2(-1.0, 0.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, 0.0)).rgb);
  s += 4.0 * texture2D(tSrc, vUv).rgb;
  s /= 16.0;
  gl_FragColor = vec4(mix(texture2D(tBase, vUv).rgb, s, uMix), 1.0);
}`;

const RAYS_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uSunUv;
uniform float uStrength;
uniform float uAspect;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 d = uSunUv - vUv;
  float jitter = hash(vUv * 913.0);
  vec3 acc = vec3(0.0);
  float w = 1.0;
  float tot = 0.0;
  const int N = 20;
  for (int i = 0; i < N; i++) {
    float t = (float(i) + jitter) / float(N);
    vec3 s = texture2D(tSrc, vUv + d * t * 0.92).rgb;
    acc += s * w;
    tot += w;
    w *= 0.94;
  }
  acc /= tot;
  vec2 q = d;
  q.x *= uAspect;
  float fall = 1.0 / (1.0 + dot(q, q) * 1.6);
  gl_FragColor = vec4(acc * uStrength * fall, 1.0);
}`;

const COMP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform sampler2D tRays;
uniform vec2 uSceneTexel;
uniform float uBloom;
uniform float uExposure;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uTint;
uniform float uTime;
uniform float uSharpen;
uniform float uVignette;
uniform vec4 uFlash;      // rgb colour, a amount (hit / heal / signal flashes)
uniform float uDesat;     // 0..1 extra desaturation (low health, death)
uniform float uAberration;
uniform float uAspect;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

float acesC(float x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 tonemap(vec3 x) {
  // Per-channel ACES skews bright orange toward yellow. Blend with a hue-preserving version
  // (curve applied to the peak channel) so lit sand stays sand-coloured, then let the very
  // brightest values roll off to white.
  vec3 pc = vec3(acesC(x.r), acesC(x.g), acesC(x.b));
  float m = max(max(x.r, x.g), max(x.b, 1e-4));
  vec3 hp = x * (acesC(m) / m);
  vec3 c = mix(hp, pc, 0.3);
  return mix(c, vec3(1.0), smoothstep(3.0, 14.0, m) * 0.6);
}

void main() {
  vec2 uv = vUv;
  vec2 cc = uv - 0.5;
  float r2 = dot(cc, cc);

  vec3 col;
  if (uAberration > 0.0) {
    vec2 off = cc * r2 * uAberration;
    col.r = texture2D(tScene, uv + off).r;
    col.g = texture2D(tScene, uv).g;
    col.b = texture2D(tScene, uv - off).b;
  } else {
    col = texture2D(tScene, uv).rgb;
  }

  // Contrast-adaptive-ish sharpen (we render below native resolution on phones).
  if (uSharpen > 0.0) {
    vec3 n = texture2D(tScene, uv + vec2(0.0, uSceneTexel.y)).rgb;
    vec3 s = texture2D(tScene, uv - vec2(0.0, uSceneTexel.y)).rgb;
    vec3 e = texture2D(tScene, uv + vec2(uSceneTexel.x, 0.0)).rgb;
    vec3 w = texture2D(tScene, uv - vec2(uSceneTexel.x, 0.0)).rgb;
    vec3 blur = (n + s + e + w) * 0.25;
    vec3 diff = col - blur;
    float lim = 0.35 * max(max(col.r, col.g), col.b) + 0.02;
    col += clamp(diff, -lim, lim) * uSharpen;
  }

  vec3 bloom = texture2D(tBloom, uv).rgb;
  vec3 rays = texture2D(tRays, uv).rgb;
  col += bloom * uBloom;
  col += rays;

  col *= uExposure;
  col = tonemap(col);

  // Grade (display-referred): tint, contrast about mid grey, saturation, split tone.
  col *= uTint;
  col = (col - 0.5) * uContrast + 0.5;
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // Cool the deep shadows a little, warm the highlights: complementary desert grade.
  col += vec3(-0.012, 0.0, 0.02) * (1.0 - smoothstep(0.0, 0.35, l));
  col += vec3(0.02, 0.008, -0.016) * smoothstep(0.55, 1.0, l);
  col = mix(vec3(l), col, uSaturation * (1.0 - uDesat));

  // Vignette
  vec2 vq = cc;
  vq.x *= mix(1.0, uAspect, 0.5);
  float vig = (1.0 - smoothstep(0.25, 0.95, length(vq) * 1.15));
  col *= mix(1.0, vig, uVignette);

  col = mix(col, uFlash.rgb, uFlash.a);

  col = clamp(col, 0.0, 1.0);
  // Linear -> sRGB
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  // Grain + dither (kills banding in the sky gradient)
  float g = hash(uv * vec2(1920.0, 1080.0) + fract(uTime) * 61.0) - 0.5;
  col += g * (1.2 / 255.0) + g * 0.012 * (1.0 - l);
  gl_FragColor = vec4(col, 1.0);
}`;

export class Post {
  private renderer: THREE.WebGLRenderer;
  private rtScene!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private ups: THREE.WebGLRenderTarget[] = [];
  private rtRays!: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh;
  private quadScene = new THREE.Scene();
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private downMat: THREE.ShaderMaterial;
  private upMat: THREE.ShaderMaterial;
  private raysMat: THREE.ShaderMaterial;
  private compMat: THREE.ShaderMaterial;
  private w = 1;
  private h = 1;
  private levels = 6;
  /** Scene resolution relative to the canvas drawing buffer. */
  renderScale = 1;
  samples = 4;
  bloomEnabled = true;
  raysEnabled = true;
  /** Screen flash (rgb + amount); decays automatically. */
  readonly flash = new THREE.Vector4(1, 1, 1, 0);
  flashDecay = 6;
  desat = 0;
  aberration = 0;
  private _sunView = new THREE.Vector3();

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.downMat = fsMaterial(DOWN_FRAG, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = fsMaterial(UP_FRAG, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.6 } });
    this.raysMat = fsMaterial(RAYS_FRAG, { tSrc: { value: null }, uSunUv: { value: new THREE.Vector2() }, uStrength: { value: 0 }, uAspect: { value: 1 } });
    this.compMat = fsMaterial(COMP_FRAG, {
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null },
      uSceneTexel: { value: new THREE.Vector2() },
      uBloom: { value: 0.1 }, uExposure: { value: 1 }, uSaturation: { value: 1 }, uContrast: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uSharpen: { value: 0.35 },
      uVignette: { value: 0.55 }, uFlash: { value: new THREE.Vector4() }, uDesat: { value: 0 }, uAberration: { value: 0 },
      uAspect: { value: 1 },
    });
    this.quad = new THREE.Mesh(geo, this.compMat);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);
  }

  setSize(canvasW: number, canvasH: number) {
    const w = Math.max(2, Math.round(canvasW * this.renderScale));
    const h = Math.max(2, Math.round(canvasH * this.renderScale));
    if (w === this.w && h === this.h && this.rtScene) return;
    this.w = w;
    this.h = h;
    this.dispose();
    const depthTex = new THREE.DepthTexture(w, h);
    this.rtScene = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      samples: this.samples,
      depthBuffer: true,
      depthTexture: depthTex,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
    let mw = w, mh = h;
    for (let i = 0; i < this.levels; i++) {
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
      const opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
      this.mips.push(new THREE.WebGLRenderTarget(mw, mh, opt));
      if (i < this.levels - 1) this.ups.push(new THREE.WebGLRenderTarget(mw, mh, opt));
    }
    this.rtRays = new THREE.WebGLRenderTarget(this.mips[1].width, this.mips[1].height, {
      type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
  }

  get sceneTarget() {
    return this.rtScene;
  }
  get depthTexture() {
    return this.rtScene.depthTexture;
  }

  private dispose() {
    this.rtScene?.dispose();
    this.rtScene?.depthTexture?.dispose();
    for (const m of this.mips) m.dispose();
    for (const m of this.ups) m.dispose();
    this.rtRays?.dispose();
    this.mips = [];
    this.ups = [];
  }

  private pass(mat: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.quadScene, this.quadCam);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number, time: number) {
    const r = this.renderer;
    r.setRenderTarget(this.rtScene);
    r.clear();
    r.render(scene, camera);

    // --- bloom pyramid ---
    let bloomTex: THREE.Texture = this.mips[0].texture;
    if (this.bloomEnabled) {
      let src: THREE.Texture = this.rtScene.texture;
      let sw = this.w, sh = this.h;
      for (let i = 0; i < this.levels; i++) {
        this.downMat.uniforms.tSrc.value = src;
        this.downMat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        this.downMat.uniforms.uFirst.value = i === 0 ? 1 : 0;
        this.pass(this.downMat, this.mips[i]);
        src = this.mips[i].texture;
        sw = this.mips[i].width;
        sh = this.mips[i].height;
      }
      let small: THREE.Texture = this.mips[this.levels - 1].texture;
      let smw = this.mips[this.levels - 1].width, smh = this.mips[this.levels - 1].height;
      for (let i = this.levels - 2; i >= 0; i--) {
        this.upMat.uniforms.tSrc.value = small;
        this.upMat.uniforms.tBase.value = this.mips[i].texture;
        this.upMat.uniforms.uTexel.value.set(1 / smw, 1 / smh);
        this.upMat.uniforms.uMix.value = 0.62;
        this.pass(this.upMat, this.ups[i]);
        small = this.ups[i].texture;
        smw = this.ups[i].width;
        smh = this.ups[i].height;
      }
      bloomTex = this.ups[0].texture;
    }

    // --- sun shafts ---
    let raysOn = 0;
    if (this.raysEnabled && this.bloomEnabled) {
      const sv = this._sunView.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse);
      if (sv.z < -0.05) {
        const p = this._sunView.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
        const ux = p.x * 0.5 + 0.5;
        const uy = p.y * 0.5 + 0.5;
        // Fade as the sun leaves the frame.
        const edge = Math.max(Math.abs(p.x), Math.abs(p.y));
        const vis = Math.max(0, 1 - Math.max(0, edge - 1) / 0.9) * Math.min(1, (-sv.z - 0.05) * 4);
        if (vis > 0.01) {
          this.raysMat.uniforms.tSrc.value = this.mips[1].texture;
          this.raysMat.uniforms.uSunUv.value.set(ux, uy);
          this.raysMat.uniforms.uStrength.value = 0.85 * vis * (1 - mood.storm * 0.7);
          this.raysMat.uniforms.uAspect.value = this.w / this.h;
          this.pass(this.raysMat, this.rtRays);
          raysOn = 1;
        }
      }
    }
    if (!raysOn) {
      r.setRenderTarget(this.rtRays);
      r.clear();
    }

    // --- composite ---
    this.flash.w = Math.max(0, this.flash.w - dt * this.flashDecay * Math.max(0.15, this.flash.w));
    const cu = this.compMat.uniforms;
    cu.uFlash.value.copy(this.flash);
    cu.uFlash.value.w *= G.ui?.settings?.flash ?? 1;
    cu.tScene.value = this.rtScene.texture;
    cu.tBloom.value = bloomTex;
    cu.tRays.value = this.rtRays.texture;
    cu.uSceneTexel.value.set(1 / this.w, 1 / this.h);
    cu.uBloom.value = this.bloomEnabled ? 0.085 * mood.bloom : 0;
    cu.uExposure.value = U.uExposure.value;
    cu.uSaturation.value = mood.saturation;
    cu.uContrast.value = mood.contrast;
    cu.uTint.value.set(mood.tint[0], mood.tint[1], mood.tint[2]);
    cu.uTime.value = time;
    cu.uDesat.value = this.desat;
    cu.uAberration.value = this.aberration;
    cu.uAspect.value = this.w / this.h;
    cu.uSharpen.value = this.renderScale < 0.99 ? 0.5 : 0.25;
    this.pass(this.compMat, null);
  }
}
