// Renderer bootstrap: WebGL context, quality tiers, sun light + near shadow, resize handling.

import * as THREE from 'three';
import { G, type Quality } from '../core/g';
import { snapLight } from './sunDepth';
import { markSightline } from '../world/dressing/kit';
import { Carried } from './carried';
import { crowdDetail } from './crowd';
import { skipEmptyBatches } from './facing';
import { projectBuildings } from './occlusion';
import { movingSunReach, skipCut } from './visibility';
import { U, patchShaderChunks, mood } from './atmosphere';
import { Post } from './post';
import { Sky } from './sky';

export interface RenderSys {
  post: Post;
  sky: Sky;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** Point the near-shadow frustum at this spot (usually the player). */
  shadowFocus: THREE.Vector3;
  resize(): void;
  render(dt: number): void;
  /** Viewport size in CSS pixels. */
  width: number;
  height: number;
}

export function detectQuality(params: URLSearchParams, touch: boolean, ua: string, shortSide: number): Quality {
  const forced = params.get('tier');
  const isTouch = forced === 'phone' || (forced !== 'desktop' && touch);
  const isMobile = forced === 'phone' || (forced !== 'desktop' &&
    (/iPhone|iPad|iPod|Android/i.test(ua) || (isTouch && shortSide < 820)));
  let tier = isMobile ? 2 : 3;
  if (forced !== 'phone' && forced !== 'desktop' && params.has('q')) {
    tier = Math.max(0, Math.min(3, parseInt(params.get('q')!, 10) || 0));
  }
  return {
    tier,
    pixelRatio: 1,
    isMobile,
    isTouch,
    shadows: tier >= 1,
    bloom: true,
    particles: [0.4, 0.65, 1, 1.4][tier],
  };
}

export function initRenderer(canvas: HTMLCanvasElement): RenderSys {
  patchShaderChunks();
  const params = new URLSearchParams(location.search);
  const quality = detectQuality(params, 'ontouchstart' in window || navigator.maxTouchPoints > 0,
    navigator.userAgent, Math.min(window.innerWidth, window.innerHeight));
  const pinned = Number(params.get('res'));
  G.quality = quality;
  canvas.dataset.tier = quality.isMobile ? 'phone' : 'desktop';
  canvas.dataset.quality = String(quality.tier);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: false,
    alpha: false,
    stencil: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the composite pass does the sRGB encode
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.autoClear = false;
  renderer.info.autoReset = true;
  G.renderer = renderer;

  const scene = new THREE.Scene();
  // Any Fog instance just switches USE_FOG on; the real fog is atmoFog() in the patched chunks.
  scene.fog = new THREE.FogExp2(0xffffff, 0.0001);
  G.scene = scene;

  const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 6000);
  camera.rotation.order = 'YXZ';
  G.camera = camera;
  scene.add(camera);

  const sky = new Sky();
  scene.add(sky.mesh);

  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1);
  sun.castShadow = quality.shadows;
  const sm = quality.tier >= 3 ? 2048 : quality.tier === 2 ? 2048 : 1024;
  sun.shadow.mapSize.set(sm, sm);
  const ext = 34;
  const sc = sun.shadow.camera;
  const reach=movingSunReach(sc,camera);
  const kits=skipCut('kits')?undefined:new Carried(scene,camera,sc,reach);
  skipEmptyBatches(renderer,kits?.draw??reach);
  sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext;
  sc.near = 1; sc.far = 260;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 2.2;
  scene.add(sun);
  scene.add(sun.target);

  const post = new Post(renderer);
  post.samples = quality.tier >= 2 ? 4 : quality.tier === 1 ? 2 : 0;

  const shadowFocus = new THREE.Vector3();
  const _v = new THREE.Vector3();

  const sys: RenderSys = {
    post, sky, sun, hemi, shadowFocus, width: 1, height: 1,
    resize() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      sys.width = w;
      sys.height = h;
      const dpr = window.devicePixelRatio || 1;
      // Canvas backbuffer at (up to) native; the 3D scene renders at renderScale of that.
      const pr = Math.min(dpr, 2);
      quality.pixelRatio = pr;
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      // Target scene pixel budget per tier.
      const budget = [0.9e6, 1.5e6, 2.4e6, 4.2e6][quality.tier];
      const px = w * pr * h * pr;
      post.renderScale = Number.isFinite(pinned) && pinned > 0
        ? Math.min(1, Math.max(0.5, pinned))
        : Math.min(1, Math.sqrt(budget / px));
      post.setSize(w * pr, h * pr);
      canvas.dataset.buffer = post.sceneTarget.width + 'x' + post.sceneTarget.height;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      G.events?.emit('game:resize', { w, h, portrait: h > w });
    },
    render(dt: number) {
      sky.update();
      // Lights mirror the atmosphere uniforms so built-in materials match the custom shaders.
      const sd = U.uSunDir.value;
      sun.color.setRGB(mood.sun[0], mood.sun[1], mood.sun[2]);
      // three's Lambert term divides by PI; our custom shaders do not. Scale to match.
      sun.intensity = mood.sunIntensity * Math.PI * (1 - U.uUnderground.value);
      hemi.color.copy(U.uAmbSky.value);
      hemi.groundColor.copy(U.uAmbGround.value);
      hemi.intensity = Math.PI * (1 - U.uUnderground.value * 0.94);
      // Snap the shadow focus to shadow texels so the map does not shimmer as the player moves.
      const texel = (ext * 2) / sm;
      snapLight(shadowFocus,sd,texel,_v);
      sun.target.position.copy(_v);
      sun.position.copy(_v).addScaledVector(sd, 130);
      sun.target.updateMatrixWorld();
      markSightline(!G.titleActive && !G.view?.on,G.motor?.pos);
      if(!skipCut('buildings'))projectBuildings(scene,camera);
      const playing=!G.titleActive && !G.view?.on && G.ui?.panel!=='dialog' && G.cam?.mode!=='cinematic';
      kits?.prepare();
      crowdDetail(scene,camera,post.sceneTarget.height,quality.isMobile,playing?G.motor?.pos:undefined,dt,kits?.gather);
      kits?.finish();
      post.render(scene, camera, dt, G.time.now);
    },
  };
  window.addEventListener('resize', () => sys.resize());
  window.addEventListener('orientationchange', () => setTimeout(() => sys.resize(), 250));
  window.visualViewport?.addEventListener('resize', () => sys.resize());
  sys.resize();
  return sys;
}
