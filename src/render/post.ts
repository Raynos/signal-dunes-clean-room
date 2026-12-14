// HDR post pipeline: scene (half-float, MSAA) -> bloom pyramid -> sun shafts -> composite
// (sharpen, tonemap, grade, vignette, grain, dither) straight to the canvas.

import * as THREE from 'three';
import { contactView, measureContact, filterContact, resolveContact } from './contactLight';
import { firstRoar, pressureFront } from './roar';
import { apertureLight, underRays } from './galleryLight';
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
${contactView}
${measureContact}
vec3 pre(vec3 c) {
  // Soft-knee threshold on the first pass only; clamp fireflies.
  if (uFirst < 0.5) return c;
  c = min(c, vec3(10.));
  float hot = max(max(c.r,c.g),c.b);
  float over = hot - 1.15;
  float shoulder = clamp(over+.48,0.,.96);
  float k = max(over, shoulder*shoulder/1.92);
  return c * (k/max(.0001,hot));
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
  float cavity = uFirst > .5 && uContact > 0. ? contact(ivec2(gl_FragCoord.xy)*2+1) : 0.;
  gl_FragColor = vec4(col, cavity);
}`;

const UP_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;   // smaller (blurrier) level
uniform sampler2D tBase;  // this level's downsample
uniform vec2 uTexel;
uniform float uMix;
uniform float uLast;
${contactView}
${filterContact}
void main() {
  vec2 t = uTexel;
  vec3 s = texture2D(tSrc, vUv + t * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, -1.0)).rgb
         + texture2D(tSrc, vUv + t * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, 1.0)).rgb;
  s += 2.0 * (texture2D(tSrc, vUv + t * vec2(0.0, -1.0)).rgb + texture2D(tSrc, vUv + t * vec2(0.0, 1.0)).rgb
         + texture2D(tSrc, vUv + t * vec2(-1.0, 0.0)).rgb + texture2D(tSrc, vUv + t * vec2(1.0, 0.0)).rgb);
  s += 4.0 * texture2D(tSrc, vUv).rgb;
  s /= 16.0;
  vec4 base=texture2D(tBase, vUv);
  float cavity = uLast > .5 && uContact > 0. ? quietContact(base.a) : 0.;
  gl_FragColor = vec4(mix(base.rgb, s, uMix), cavity);
}`;

const RAYS_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tSrc;
uniform vec2 uSunUv;
uniform sampler2D tDepth;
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
    vec2 tap = vUv + d*t*.925;
    // Only unobstructed sky can scatter. In particular a glowing core
    // or a campfire must not cast a shaft toward the sun.
    float sky = step(.999999,texture2D(tDepth,tap).x);
    float valid = step(max(abs(tap.x-.5),abs(tap.y-.5)),.5);
    vec3 s = min(vec3(3.6),texture2D(tSrc,tap).rgb);
    acc += s * (sky * valid * w);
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
uniform float uContact;
uniform vec4 uRelief;
uniform float uExposure;
uniform float uSaturation;
uniform float uContrast;
uniform vec3 uTint;
uniform float uTime;
uniform float uSharpen;
uniform float uNight;
uniform float uVignette;
uniform vec4 uFlash;      // rgb colour, a amount (hit / heal / signal flashes)
uniform float uDesat;     // 0..1 extra desaturation (low health, death)
uniform float uAberration;
uniform float uAspect;
${pressureFront}
${resolveContact}

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

const vec3 LUMA = vec3(.2126, .7152, .0722);
float peak(vec3 v) { return max(v.r, max(v.g,v.b)); }

// Compress the four neighbours before estimating contrast. A lantern
// can be very bright without putting a negative ring on the awning.
vec3 compress(vec3 hdr) {
  vec3 c = max(vec3(0.), hdr*uExposure);
  return sqrt(c/(1.+peak(c)));
}
vec3 detail(vec3 c, vec2 uv) {
  vec2 d = uSceneTexel;
  vec3 a = compress(c);
  vec3 n = compress(texture2D(tScene, uv+vec2(0.,d.y)).rgb);
  vec3 s = compress(texture2D(tScene, uv-vec2(0.,d.y)).rgb);
  vec3 e = compress(texture2D(tScene, uv+vec2(d.x,0.)).rgb);
  vec3 w = compress(texture2D(tScene, uv-vec2(d.x,0.)).rgb);
  vec3 lo = min(a,min(min(n,s),min(e,w)));
  vec3 hi = max(a,max(max(n,s),max(e,w)));
  vec3 k = sqrt(clamp(min(lo,1.-hi)/max(hi,vec3(.0001)),0.,1.));
  k *= uSharpen*.163;
  vec3 sharp = clamp((a-k*(n+s+e+w))/(1.-4.*k),lo,hi);
  vec3 col = sharp*sharp;
  return col / max(.0001,(1.-peak(col))*uExposure);
}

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
  vec3 lens=uCry.w>=0.?airDisplacement(vUv):vec3(0.);
  vec2 uv = vUv+lens.xy;
  vec2 cc = vUv - 0.5;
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

  if (uSharpen > 0.) col = detail(col,uv);

  vec4 soft = texture2D(tBloom, uv);
  vec3 bloom = soft.rgb;
  if(uContact > 0.) {
    float cavity=readContact(uv,soft.a);
    if(uContact==2.){gl_FragColor=vec4(vec3(1.-min(cavity*2.,1.)),1.);return;}
    float keepLight=.91*smoothstep(.21,1.35,dot(col,LUMA)*uExposure);
    col*=1.-vec3(.918,.973,1.014)*(1.-keepLight)*cavity;
  }
  vec3 rays = texture2D(tRays, uv).rgb;
  col += bloom * uBloom;
  col += rays;
  col = col*(1.+.076*lens.z)+vec3(.076,.057,.035)*lens.z;

  col *= uExposure;
  col = tonemap(col);

  // Day and night share one toe. Preserve hue at low luminance. The
  // former per-channel offset clipped both sand and red rock at dusk.
  float l = clamp(dot(col,LUMA),.00001,.99999);
  float mid = smoothstep(.008,.17,l);
  // Keep a firmer shoulder in bright shade. The exponent stays
  // monotonic even at the dusk key with a dark, saturated surface.
  float pivot = 2.55;
  float power = uContrast+.064-.039*uNight;
  float odds = pow(l*pivot/(1.-l), power);
  col *= (odds/(pivot+odds))/l;
  col *= mix(mix(vec3(.88,.99,1.09),vec3(.80,.98,1.14),uNight),
             uTint*vec3(1.015,1.008,.996),smoothstep(.02,.59,l));
  l = dot(col,LUMA);
  float range = (peak(col)-min(col.r,min(col.g,col.b)))/max(.0001,peak(col));
  float sat = mix(.89,uSaturation*1.03,mid)+.12*mid*(1.-range);
  col = mix(vec3(l),col,sat*(1.-uDesat));

  // Vignette
  vec2 vq = cc;
  vq.x *= mix(1.0, uAspect, 0.5);
  float vig = (1.0 - smoothstep(0.25, 0.95, length(vq) * 1.15));
  col *= mix(1.0, vig, uVignette);

  col = mix(col, uFlash.rgb, uFlash.a);

  col = clamp(col, 0.0, 1.0);
  // Linear -> sRGB
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  float dark = 1.-clamp(dot(col,LUMA),0.,1.);
  col += mix(vec3(.022,.026,.034),vec3(.025,.043,.084),uNight)*pow(dark,4.);
  // Dither in output code values. No large shimmering grains in shade.
  float g = hash(gl_FragCoord.xy + fract(uTime)*61.)-.5;
  col += g*(1.12+.38*(1.-dark))/255.;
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
  private vaultMat: THREE.ShaderMaterial;
  private compMat: THREE.ShaderMaterial;
  private w = 1;
  private h = 1;
  private levels = 6;
  /** Scene resolution relative to the canvas drawing buffer. */
  renderScale = 1;
  samples = 4;
  bloomEnabled = true;
  contacts = new URLSearchParams(globalThis.location?.search).get('contact') ?? 'auto';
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
    const relief = { tRelief: { value: null }, uRelief: {value:new THREE.Vector4()}, uContact:{value:0} };
    this.downMat = fsMaterial(DOWN_FRAG, { ...relief, tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.upMat = fsMaterial(UP_FRAG, { ...relief, uLast:{value:0}, tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uMix: { value: 0.6 } });
    this.raysMat = fsMaterial(RAYS_FRAG, { tDepth: { value: null }, tSrc: { value: null }, uSunUv: { value: new THREE.Vector2() }, uStrength: { value: 0 }, uAspect: { value: 1 } });
    this.vaultMat=fsMaterial(underRays,{
      ...apertureLight, uOrigin:{value:new THREE.Vector3()}, tDepth:{value:null},
      uViewToWorld:{value:new THREE.Matrix4()}, uTime:U.uTime, uNoiseTex:U.uNoiseTex, uStrength:{value:1},
    });
    this.compMat = fsMaterial(COMP_FRAG, {
      uContact:relief.uContact,uRelief:relief.uRelief,
      tScene: { value: null }, tBloom: { value: null }, tRays: { value: null },
      uSceneTexel: { value: new THREE.Vector2() },
      tRockDepth:{value:null}, tAirGrain:U.uNoiseTex,
      uCry:{value:new THREE.Vector4(0,0,0,-1)},
      uProjection:{value:new THREE.Vector2()},uBackProject:{value:new THREE.Matrix4()},
      uBloom: { value: 0.1 }, uExposure: { value: 1 }, uSaturation: { value: 1 }, uContrast: { value: 1 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uTime: { value: 0 }, uSharpen: { value: 0.35 },
      uNight: { value: 0 }, uVignette: { value: 0.38 }, uFlash: { value: new THREE.Vector4() }, uDesat: { value: 0 }, uAberration: { value: 0 },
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
    this.resolve(camera,dt,time);
  }

  /** Finish the existing scene buffer. Replaying an exposure at zero dt
   * lets the look tools compare the exact same samples of depth and light. */
  resolve(camera: THREE.PerspectiveCamera, dt: number, time: number) {
    const r = this.renderer;
    // --- bloom pyramid ---
    const relief = this.downMat.uniforms;
    const mode = this.contacts;
    const enabled = this.bloomEnabled && this.w >= 4 && this.h >= 4 &&
      mode !== 'off' && (mode !== 'auto' || G.quality?.tier >= 2);
    relief.uContact.value = !enabled ? 0 : mode === 'field' ? 2 : 1;
    const p = camera.projectionMatrix.elements;
    relief.uRelief.value.set(camera.near,camera.near/camera.far,2/(this.w*p[0]),2/(this.h*p[5]));
    relief.tRelief.value = this.rtScene.depthTexture;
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
        this.upMat.uniforms.uLast.value = i === 0 ? 1 : 0;
        this.upMat.uniforms.tSrc.value = small;
        this.upMat.uniforms.tBase.value = this.mips[i].texture;
        this.upMat.uniforms.uTexel.value.set(1 / smw, 1 / smh);
        this.upMat.uniforms.uMix.value = .53;
        this.pass(this.upMat, this.ups[i]);
        small = this.ups[i].texture;
        smw = this.ups[i].width;
        smh = this.ups[i].height;
      }
      bloomTex = this.ups[0].texture;
    }

    // --- sun shafts ---
    let raysOn = 0;
    const vault=U.uUnderground.value>.17 && camera.position.y< -25;
    if (this.raysEnabled && this.bloomEnabled && !vault && mood.stars < .93 && U.uUnderground.value < .98) {
      // Store the scalar before reusing the vector for NDC.
      const alignment = -this._sunView.copy(U.uSunDir.value).transformDirection(camera.matrixWorldInverse).z;
      if (alignment > .05) {
        const p = this._sunView.copy(U.uSunDir.value).multiplyScalar(1000).add(camera.position).project(camera);
        const ux = p.x * 0.5 + 0.5;
        const uy = p.y * 0.5 + 0.5;
        // Fade as the sun leaves the frame.
        const edge = Math.max(Math.abs(p.x), Math.abs(p.y));
        const vis = Math.max(0, 1 - Math.max(0, edge - 1) / 0.9) * Math.min(1, (alignment - .05) * 4);
        if (vis > 0.01) {
          this.raysMat.uniforms.tDepth.value = this.rtScene.depthTexture;
          this.raysMat.uniforms.tSrc.value = this.mips[1].texture;
          this.raysMat.uniforms.uSunUv.value.set(ux, uy);
          this.raysMat.uniforms.uStrength.value = .14 * vis * (1-mood.storm*.7) * (1-U.uUnderground.value)
            * Math.min(1,(.93-mood.stars)*4);
          this.raysMat.uniforms.uAspect.value = this.w / this.h;
          this.pass(this.raysMat, this.rtRays);
          raysOn = 1;
        }
      }
    }
    if (this.raysEnabled && this.bloomEnabled && vault) {
      const v=this.vaultMat.uniforms;
      v.uOrigin.value.copy(camera.position);
      v.tDepth.value=this.rtScene.depthTexture;
      v.uViewToWorld.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
      v.uStrength.value=(G.dungeon?.cantor?.silent ? .41 : 1)*Math.min(1,(U.uUnderground.value-.17)*2.02);
      this.pass(this.vaultMat,this.rtRays);
      raysOn=1;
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
    firstRoar(cu.uCry.value,G.uzur,camera.position,
      !!G.ui?.settings?.reduceMotion||(G.ui?.settings?.flash??1)<=0);
    cu.tRockDepth.value=this.rtScene.depthTexture;
    if(cu.uCry.value.w>=0){
      cu.uBackProject.value.copy(camera.matrixWorld).setPosition(0,0,0).multiply(camera.projectionMatrixInverse);
      const e=camera.projectionMatrix.elements;
      cu.uProjection.value.set(e[0],e[5]);
    }
    cu.tScene.value = this.rtScene.texture;
    cu.tBloom.value = bloomTex;
    cu.tRays.value = this.rtRays.texture;
    cu.uSceneTexel.value.set(1 / this.w, 1 / this.h);
    cu.uBloom.value = this.bloomEnabled ? .17 * mood.bloom : 0;
    cu.uExposure.value = U.uExposure.value;
    cu.uSaturation.value = mood.saturation;
    cu.uContrast.value = mood.contrast;
    cu.uTint.value.set(mood.tint[0], mood.tint[1], mood.tint[2]);
    cu.uTime.value = time;
    cu.uDesat.value = this.desat;
    cu.uAberration.value = this.aberration;
    cu.uAspect.value = this.w / this.h;
    cu.uNight.value = Math.max(mood.stars, U.uUnderground.value*.6);
    cu.uSharpen.value = this.renderScale < .99 ? .93 : .55;
    this.pass(this.compMat, null);
  }
}
