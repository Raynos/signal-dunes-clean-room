import * as THREE from 'three';
import { G } from '../core/g';
import { buildHumanoid, heroOutfit, type HumanoidBody } from '../entities/humanoidBody';
import { HumanoidAnimator, makeDrive } from '../entities/humanoidAnim';
import { makeWeapon } from '../render/humans';
import { ITEMS, RARITY_RANK, type ItemDef } from '../rpg/items';

const WIDTH = 304;
const HEIGHT = 386;
const SRGB = Uint8Array.from({ length: 256 }, (_, i) => {
  const v = i / 255;
  return Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255);
});

/** A staged view of the equipped hero. One small render when the loadout or angle changes. */
export class HeroPreview {
  private scene: THREE.Scene | null = null;
  private body: HumanoidBody | null = null;
  private tier = -1;
  private gearKey = '';
  private gear: THREE.Mesh[] = [];
  private target: THREE.WebGLRenderTarget | null = null;
  private camera = new THREE.OrthographicCamera(-.86, .86, 1.09, -1.09, .05, 9);
  private frame = document.createElement('canvas');
  private generation = 0;
  private view = -.3;
  private key = '';
  private frameKey = '';
  private drawing = false;
  private canvas: HTMLCanvasElement | null = null;
  private candidate: ItemDef | undefined;

  mount(canvas: HTMLCanvasElement | null, candidate: string | null = null) {
    this.canvas = canvas;
    this.candidate = ITEMS[candidate ?? ''];
    if (!canvas) return;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    let drag: { id: number; x: number; y: number; active: boolean } | undefined;
    canvas.addEventListener('pointerdown', event => {
      if (event.button === 0) drag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
    });
    canvas.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      if (!drag.active) {
        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(event.clientY - drag.y)) return;
        canvas.setPointerCapture(event.pointerId);
        drag.active = true;
      }
      drag.x = event.clientX;
      this.rotate(dx * .014);
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(event, () => { drag = undefined; });
    }
    this.update();
  }

  turn(direction: number) {
    this.rotate(direction * Math.PI / 3);
  }

  private rotate(delta: number) {
    this.view = (this.view + delta) % (Math.PI * 2);
    this.update();
  }

  private update() {
    if (!this.canvas || !G.rpg || !G.renderer) return;
    const gear = G.rpg.inventory.equipped;
    this.key = [gear.melee, gear.whip, gear.ranged, gear.garb, gear.charm, this.candidate?.id, this.view].join('|');
    if (this.frameKey === this.key) { this.present(); return; }
    if (this.drawing) return;
    this.drawing = true;
    const version = ++this.generation;
    requestAnimationFrame(() => { void this.render(version); });
  }

  private initialize() {
    if (this.scene) return;
    const scene = this.scene = new THREE.Scene();
    // Fabric and metal share the atmosphere declarations even at this short display distance.
    scene.fog = new THREE.FogExp2(0xc9b89d, 0.0001);
    const ambient = new THREE.HemisphereLight(0xfff3e2, 0x8a8b91, 2.25);
    const key = new THREE.DirectionalLight(0xffe3bf, 2.65);
    key.position.set(-3, 4, -4);
    const back = new THREE.DirectionalLight(0xe3ecff, 1.7);
    back.position.set(2, 1, 3);
    scene.add(ambient, key, back);
    this.target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, { depthBuffer: true, stencilBuffer: false, samples: 2 });
    this.frame.width = WIDTH;
    this.frame.height = HEIGHT;
  }

  private pose(tier: number, equipped: Record<string, string | null>, candidate?: ItemDef) {
    this.initialize();
    if (tier !== this.tier) {
      if (this.body) { this.scene?.remove(this.body.group); this.body.dispose(); }
      this.body = buildHumanoid(heroOutfit(tier), { unique: true, hero: true });
      this.scene?.add(this.body.group);
      this.tier = tier;
      this.gearKey = '';
    }
    const body = this.body!;
    const loadout = [equipped.melee, equipped.whip, equipped.ranged, candidate?.id].join('|');
    if (this.gearKey === loadout) return;
    this.gearKey = loadout;
    for (const piece of this.gear) piece.removeFromParent();
    this.gear.length = 0;
    const held = candidate?.weapon ? candidate : ITEMS[equipped.melee ?? ''];
    const pose = makeDrive();
    pose.armed = held?.slot === 'ranged' ? 'ranged' : held?.weapon ? 'melee' : 'none';
    pose.weapon = held?.weapon?.cls ?? null;
    pose.lookYaw = candidate?.weapon ? -.07 : -.22;
    const animator = new HumanoidAnimator(body);
    animator.time = 1.1;
    animator.idleSeed = 0;
    animator.idleScale = .15;
    for (let i = 0; i < 18; i++) animator.update(1 / 60, pose);
    if (held?.weapon) {
      const cls = held.weapon.cls, rarity = Math.min(3, RARITY_RANK[held.rarity]);
      const model = makeWeapon(cls, rarity);
      model.position.set(0, -.075, -.02);
      (cls === 'bow' ? body.bones.handL : body.bones.handR).add(model);
      this.gear.push(model);
      if (cls === 'daggers') {
        const second = makeWeapon(cls, rarity);
        second.position.copy(model.position);
        body.bones.handL.add(second);
        this.gear.push(second);
      }
    }
    const stowed = ITEMS[equipped[held?.slot === 'ranged' ? 'melee' : 'ranged'] ?? ''];
    if (stowed?.weapon) {
      const model = makeWeapon(stowed.weapon.cls, Math.min(3, RARITY_RANK[stowed.rarity]));
      model.position.set(.12, .1, .22);
      model.rotation.set(Math.PI / 2 - .11, 0, -.62);
      body.bones.chest.add(model);
      this.gear.push(model);
    }
    const whip = ITEMS[equipped.whip ?? ''];
    if (whip?.weapon && held?.slot !== 'whip') {
      const model = makeWeapon('whipcoil', Math.min(3, RARITY_RANK[whip.rarity]));
      model.position.set(-.23, .02, .02);
      model.rotation.set(0, 0, .2);
      body.bones.hips.add(model);
      this.gear.push(model);
    }
  }

  private async render(version: number) {
    const current = this.key;
    const renderer = G.renderer;
    try {
      if (!this.canvas || !renderer || renderer.getContext().isContextLost()) return;
      const equipped = { ...G.rpg.inventory.equipped } as Record<string, string | null>;
      const candidate = this.candidate;
      if (candidate?.slot) equipped[candidate.slot] = candidate.id;
      const tier = ITEMS[equipped.garb ?? '']?.garb?.tier ?? 1;
      this.pose(tier, equipped, candidate);
      const target = this.target!, scene = this.scene!;
      this.camera.zoom = candidate?.weapon && ['spear', 'rifle', 'bow', 'repeater'].includes(candidate.weapon.cls) ? .86 : .93;
      this.camera.updateProjectionMatrix();
      this.camera.position.set(Math.sin(this.view) * 3.3, 1.33, -Math.cos(this.view) * 3.3);
      this.camera.lookAt(0, .96, 0);
      const previous = renderer.getRenderTarget();
      const face = renderer.getActiveCubeFace();
      const mip = renderer.getActiveMipmapLevel();
      const shadow = renderer.shadowMap.enabled;
      const clear = renderer.getClearColor(new THREE.Color());
      const clearAlpha = renderer.getClearAlpha();
      const auto = renderer.autoClear;
      const data = new Uint8Array(WIDTH * HEIGHT * 4);
      let pixels: Promise<unknown>;
      try {
        renderer.shadowMap.enabled = false;
        renderer.setClearColor(0, 0);
        renderer.autoClear = true;
        renderer.setRenderTarget(target);
        renderer.render(scene, this.camera);
        pixels = renderer.readRenderTargetPixelsAsync(target, 0, 0, WIDTH, HEIGHT, data);
      } finally {
        renderer.setRenderTarget(previous, face, mip);
        renderer.setClearColor(clear, clearAlpha);
        renderer.shadowMap.enabled = shadow;
        renderer.autoClear = auto;
      }
      await pixels;
      const ctx = this.frame.getContext('2d');
      if (!ctx || version !== this.generation) return;
      const image = ctx.createImageData(WIDTH, HEIGHT);
      for (let row = 0; row < HEIGHT; row++) for (let col = 0; col < WIDTH; col++) {
        const src = ((HEIGHT - 1 - row) * WIDTH + col) * 4;
        const dst = (row * WIDTH + col) * 4;
        image.data[dst] = SRGB[data[src]];
        image.data[dst + 1] = SRGB[data[src + 1]];
        image.data[dst + 2] = SRGB[data[src + 2]];
        image.data[dst + 3] = data[src + 3];
      }
      ctx.putImageData(image, 0, 0);
      this.frameKey = current;
      if (this.key === current) this.present();
    } catch (error) {
      console.warn('[pack] preview unavailable:', error);
    } finally {
      this.drawing = false;
      if (this.key !== current) this.update();
    }
  }

  private present() {
    const canvas = this.canvas;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.drawImage(this.frame, 0, 0);
    canvas.dataset.ready = 'true';
  }
}
