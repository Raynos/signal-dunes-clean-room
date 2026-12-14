// People and what they carry: humanoid enemies, NPCs, caravan folk, weapon meshes, the player's
// weapons (in hand, slung, and the first-person view).
// Weapon space: grip at the origin, long axis along -z, edge / underside along -y.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G } from '../core/g';
import type { CreatureAction, CreaturePose, CreatureVisual, WalkerAppearance } from '../core/contracts';
import { buildHumanoid, OUTFITS, type HumanoidBody, type Outfit } from '../entities/humanoidBody';
import { HumanoidAnimator, makeDrive, type HumanoidMode } from '../entities/humanoidAnim';
import { NPCS } from '../world/cast';
import { ITEMS, RARITY_RANK } from '../rpg/items';
import { registerPasser } from './passing';
import { atmo } from './atmosphere';
import { replaceChunk } from './air';
import { makePose } from './creatures/beastKit';
import { TravelerGear, travelerOutfit } from './travelers';
import { pourWater } from './fennPose';
import { poseTraveler } from './travelerGestures';
import { BannerPose } from './bannerPose';
import { GatePennant } from './gatePennant';
import { PulpitKey } from './pulpitKey';
import { poseResident, residentLook } from './residents';
import { FieldHandProp } from './fieldPerformances';
import { makeHeldWeapon, makeViewWeapon, viewArm, viewArrow, viewForeHand, viewTrigHand, VIEW_ARMS, BOW_STRING } from './viewmodel';
import { CourierEye } from './courierView';
import { CourierCuff } from './courierCuff';

// ---------------------------------------------------------------------------------------------
// Weapons
// ---------------------------------------------------------------------------------------------

const STEEL = 0xc8ccd0, DARK = 0x3a3836, WOOD = 0x6a4428, PALE = 0xb89a6a, LEATHER = 0x3a2418, BRASS = 0xc9a25a, BONE = 0xe6dcc4, RED = 0x9a2a1e;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();
const _c = new THREE.Color();

class Parts {
  list: THREE.BufferGeometry[] = [];
  add(geo: THREE.BufferGeometry, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute('uv');
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s);
    g.applyMatrix4(_m);
    const n = g.attributes.position.count, col = new Float32Array(n * 3);
    _c.set(color);
    for (let i = 0; i < n; i++) { col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.list.push(g);
    return this;
  }
  /** A rod along z from z0 to z1 (z1 < z0 = toward the tip). */
  rod(r0: number, r1: number, z0: number, z1: number, color: number, sides = 7, y = 0, x = 0) {
    return this.add(new THREE.CylinderGeometry(r1, r0, Math.abs(z0 - z1), sides), color, x, y, (z0 + z1) / 2, -Math.PI / 2, 0, 0);
  }
  box(w: number, h: number, l: number, color: number, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    return this.add(new THREE.BoxGeometry(w, h, l), color, x, y, z, rx, ry, rz);
  }
  /** A blade from z0 toward -z: `len` long, `w` deep, curving up by `curve` at the tip. */
  blade(len: number, w: number, curve: number, color: number, z0 = 0, thick = 0.012, segs = 6, tipW = 0.25) {
    const sl = len / segs;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) / 2;
      const y0 = curve * t0 * t0, y1 = curve * t1 * t1;
      const ww = w * (i === segs - 1 ? tipW + 0.3 : 1 - tm * 0.25);
      this.box(thick * (1 - tm * 0.5), ww, Math.hypot(sl, y1 - y0) * 1.04, color, 0, (y0 + y1) / 2 - (w - ww) * 0.2, z0 - (t0 + t1) / 2 * len, Math.atan2(y1 - y0, sl), 0, 0);
    }
    return this;
  }
  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.list, false)!;
    g.computeVertexNormals();
    return g;
  }
}

const weaponGeo = new Map<string, THREE.BufferGeometry>();
let weaponMat: THREE.MeshStandardMaterial | null = null;

function buildWeapon(cls: string): THREE.BufferGeometry {
  const p = new Parts();
  switch (cls) {
    case 'scimitar':
      p.rod(0.017, 0.015, 0.09, -0.07, LEATHER).add(new THREE.SphereGeometry(0.024, 7, 5), BRASS, 0, 0, 0.1)
        .box(0.035, 0.12, 0.022, BRASS, 0, 0, -0.08).blade(0.72, 0.062, 0.2, STEEL, -0.09);
      break;
    case 'daggers':
      p.rod(0.015, 0.013, 0.07, -0.05, LEATHER).box(0.03, 0.075, 0.016, DARK, 0, 0, -0.055).blade(0.3, 0.04, 0.035, STEEL, -0.06, 0.01, 4);
      break;
    case 'club':
      p.rod(0.02, 0.028, 0.14, -0.5, BONE, 6).add(new THREE.IcosahedronGeometry(0.075, 0), BONE, 0, 0, -0.54)
        .add(new THREE.ConeGeometry(0.025, 0.11, 4), DARK, 0, -0.09, -0.54, Math.PI, 0, 0).add(new THREE.ConeGeometry(0.025, 0.11, 4), DARK, 0, 0.09, -0.54);
      break;
    case 'spear': case 'lance': case 'javelin': {
      const len = cls === 'lance' ? 2.9 : cls === 'javelin' ? 1.5 : 2.1, back = cls === 'lance' ? 1.0 : len * 0.36, tip = -(len - back);
      p.rod(0.017, 0.015, back, tip, cls === 'lance' ? RED : WOOD, 6)
        .add(new THREE.ConeGeometry(0.038, cls === 'lance' ? 0.42 : 0.3, 4), STEEL, 0, 0, tip - 0.13, -Math.PI / 2, 0, 0)
        .rod(0.024, 0.024, tip + 0.06, tip, BRASS, 6).rod(0.02, 0.012, back + 0.06, back, DARK, 5);
      if (cls !== 'javelin') p.box(0.004, 0.2, 0.09, RED, 0, -0.11, tip + 0.12).box(0.004, 0.14, 0.07, BRASS, 0, -0.08, tip + 0.2);
      if (cls === 'lance') p.add(new THREE.ConeGeometry(0.07, 0.2, 8), BRASS, 0, 0, -0.16, Math.PI / 2, 0, 0);
      break;
    }
    case 'maul': case 'hammer':
      p.rod(0.021, 0.019, 0.4, -0.92, WOOD, 6).box(0.17, 0.2, 0.3, DARK, 0, 0, -0.95).box(0.19, 0.22, 0.06, BRASS, 0, 0, -0.84)
        .box(0.19, 0.22, 0.06, BRASS, 0, 0, -1.06).add(new THREE.ConeGeometry(0.06, 0.16, 4), STEEL, 0, 0.17, -0.95).rod(0.026, 0.026, 0.44, 0.4, BRASS, 6);
      break;
    case 'staff':
      p.rod(0.02, 0.017, 0.75, -0.95, DARK, 6).add(new THREE.TorusGeometry(0.11, 0.014, 5, 14), BRASS, 0, 0, -1.07, 0, Math.PI / 2, 0)
        .add(new THREE.OctahedronGeometry(0.05, 0), 0x9af0e0, 0, 0, -1.07).rod(0.03, 0.02, -0.9, -0.97, BRASS, 6);
      break;
    case 'whip':
      p.rod(0.02, 0.014, 0.1, -0.16, LEATHER, 6).rod(0.022, 0.022, 0.12, 0.1, BRASS, 6).rod(0.012, 0.009, -0.16, -0.24, DARK, 5);
      break;
    case 'whipcoil':
      for (let i = 0; i < 3; i++) p.add(new THREE.TorusGeometry(0.085 - i * 0.012, 0.011, 5, 14), i % 2 ? DARK : LEATHER, 0, -0.02 - i * 0.004, 0.012 * i, 0, Math.PI / 2, 0.1 * i);
      p.rod(0.016, 0.013, 0.02, -0.14, LEATHER, 6, 0.07);
      break;
    case 'bow': case 'bowfp': {
      // stave along z, belly (string side) toward -y
      const N = 7;
      for (const s of [-1, 1]) for (let i = 0; i < N; i++) {
        const t0 = i / N, t1 = (i + 1) / N;
        const y = (t: number) => -0.2 * t * t + 0.06 * Math.max(0, t - 0.75) * 4 * t;
        const z0 = s * (0.04 + t0 * 0.62), z1 = s * (0.04 + t1 * 0.62), y0 = y(t0), y1 = y(t1);
        p.box(0.022 * (1 - t0 * 0.5), 0.03 * (1 - t0 * 0.55), Math.hypot(z1 - z0, y1 - y0) * 1.05, i > 4 ? BONE : PALE, 0, (y0 + y1) / 2, (z0 + z1) / 2, -Math.atan2(y1 - y0, z1 - z0) * 1, 0, 0);
      }
      p.rod(0.021, 0.021, 0.07, -0.07, LEATHER, 6);
      if (cls === 'bow') p.box(0.004, 0.004, 1.3, BONE, 0, -0.158, 0);
      break;
    }
    case 'rifle': case 'riflefp':
      p.rod(0.014, 0.011, -0.05, -1.25, DARK, 7, 0.035).box(0.035, 0.05, 0.75, WOOD, 0, 0.012, -0.36)
        .box(0.012, 0.05, 0.03, BRASS, 0, -0.035, -0.02).rod(0.02, 0.02, -0.5, -0.54, BRASS, 7, 0.03).rod(0.02, 0.02, -0.9, -0.94, BRASS, 7, 0.03)
        .box(0.024, 0.03, 0.07, BRASS, 0, 0.05, -0.04).box(0.005, 0.012, 0.012, DARK, 0.0085, 0.07, -0.02).box(0.005, 0.012, 0.012, DARK, -0.0085, 0.07, -0.02)
        .box(0.005, 0.025, 0.01, DARK, 0, 0.06, -1.22);
      // the butt sits against the shoulder, out of a first-person view
      if (cls === 'rifle') p.box(0.04, 0.085, 0.3, WOOD, 0, -0.025, 0.2, -0.22, 0, 0).box(0.045, 0.12, 0.05, PALE, 0, -0.05, 0.36, -0.22, 0, 0);
      break;
    case 'repeater': case 'repeaterfp':
      if (cls === 'repeater') p.box(0.04, 0.09, 0.22, WOOD, 0, -0.03, 0.2, -0.25, 0, 0);
      p.box(0.045, 0.06, 0.62, WOOD, 0, 0.01, -0.2)
        .box(0.06, 0.11, 0.24, DARK, 0, 0.09, -0.26).box(0.062, 0.02, 0.26, BRASS, 0, 0.15, -0.26)
        .box(0.5, 0.022, 0.035, PALE, 0, 0.02, -0.47, 0, 0, 0).box(0.012, 0.012, 0.3, BONE, 0.24, 0.02, -0.33, 0, 0.75, 0).box(0.012, 0.012, 0.3, BONE, -0.24, 0.02, -0.33, 0, -0.75, 0)
        .rod(0.012, 0.01, -0.5, -0.56, STEEL, 5, 0.03).box(0.012, 0.06, 0.02, BRASS, 0, -0.04, -0.05);
      break;
    default:
      p.rod(0.02, 0.018, 0.1, -0.6, WOOD, 6);
  }
  return p.build();
}

export function makeWeapon(cls: string, rarity = 0): THREE.Mesh {
  // first-person weapons come with the hands that hold them
  const fpw = cls.endsWith('fp') ? makeViewWeapon(cls) : makeHeldWeapon(cls, rarity);
  if (fpw) return fpw;
  let g = weaponGeo.get(cls);
  if (!g) { g = buildWeapon(cls); weaponGeo.set(cls, g); }
  if (!weaponMat) weaponMat = atmo(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35 }), { rim: 0.25 });
  const m = new THREE.Mesh(g, weaponMat);
  m.castShadow = true;
  m.frustumCulled = !cls.endsWith('fp');
  const hands = cls.endsWith('fp') ? viewForeHand(cls.slice(0, -2)) : null;
  if (hands) { m.castShadow = false; m.add(hands); }
  return m;
}
const RANGED = new Set(['bow', 'rifle', 'repeater', 'javelin']);

// ---------------------------------------------------------------------------------------------
// Humanoid creature visual
// ---------------------------------------------------------------------------------------------

const ACT_CLIP: Partial<Record<CreatureAction, [string, 'unit' | 'phase' | 'loop']>> = {
  windup: ['e_windup', 'unit'], attack: ['e_attack', 'phase'], attack2: ['e_attack2', 'phase'], attack3: ['e_attack3', 'phase'],
  slam: ['e_attack3', 'phase'], leap: ['e_attack3', 'phase'], aim: ['e_aim', 'unit'], shoot: ['e_shoot', 'phase'], block: ['e_block', 'unit'],
  taunt: ['e_taunt', 'unit'], cast: ['e_taunt', 'unit'], alert: ['e_alert', 'unit'], down: ['e_down', 'unit'], getup: ['e_getup', 'unit'],
  talk: ['n_talk', 'loop'],
};

export interface HumanOpts { passer?: boolean; captain?: boolean; weapon?: string | null; scale?: number; idle?: string | null; offhand?: boolean; aura?: number; traveler?: WalkerAppearance; resident?: string }

export class HumanVisual implements CreatureVisual {
  readonly root = new THREE.Group();
  readonly pose: CreaturePose = makePose();
  readonly radius: number;
  readonly height: number;
  readonly body: HumanoidBody;
  readonly anim: HumanoidAnimator;
  private drive = makeDrive();
  private inner = new THREE.Group();
  private cls: string | null;
  private idle: string | null;
  private weapon: THREE.Mesh | null = null;
  private lastMode: HumanoidMode = 'ground';
  private lastAct: CreatureAction = 'idle';
  private actTime = 0;
  private lastFlash = 0;
  private flashV = 0;
  private scale: number;
  private readonly pulse = { value: new THREE.Vector2() };
  private readonly traveler?: TravelerGear;
  private readonly resident?: string;
  private readonly fieldProp?: FieldHandProp;
  private readonly leftPorter: boolean;
  private readonly banner?:BannerPose;
  private readonly pennant?:GatePennant;
  private readonly key?:PulpitKey;

  constructor(outfit: Outfit, o: HumanOpts = {}) {
    this.scale = o.scale ?? 1;
    this.body = buildHumanoid(outfit, { unique: true });
    this.anim = new HumanoidAnimator(this.body);
    this.resident = o.resident;
    if (this.resident) this.fieldProp = FieldHandProp.make(this.resident, this.body.bones.handR);
    this.leftPorter = o.traveler?.carrySide === 'left';
    if (o.traveler) this.traveler = new TravelerGear(this.body, o.traveler, o.resident ? 25 : Infinity, o.resident === 'fenn');
    if (o.weapon) {
      const mat = this.body.material, prev = mat.onBeforeCompile, key = mat.customProgramCacheKey();
      mat.onBeforeCompile = (shader, r) => {
        prev?.call(mat, shader, r);
        shader.uniforms.uStrike = this.pulse;
        shader.fragmentShader = 'uniform vec2 uStrike;\n' + replaceChunk(shader.fragmentShader, '#include <opaque_fragment>', `
          float glint = pow(1.-clamp(dot(normalize(normal),normalize(vViewPosition)),0.,1.), 2.6);
          outgoingLight += (.015+.985*glint) * (uStrike.x*vec3(3.6,1.7,.74)+uStrike.y*vec3(2.3,.43,.06));
          #include <opaque_fragment>`);
      };
      mat.customProgramCacheKey = () => key + ':strike';
    }
    if (o.aura !== undefined) {
      // A figure that carries its own light: its bright cloth glows, the dark of it is lifted and
      // its edge is drawn, so in an unlit hall it is a person and not a hole in the picture.
      const mat = this.body.material, prev = mat.onBeforeCompile, c = new THREE.Color(o.aura);
      const rgb = `vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)})`;
      mat.onBeforeCompile = (shader, r) => {
        prev?.call(mat, shader, r);
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          /* glsl */ `{
            vec3 auN = normalize(normal), auV = normalize(vViewPosition);
            vec3 auW = normalize((vec4(auN, 0.0) * viewMatrix).xyz);
            float auEdge = pow(1.0 - max(dot(auN, auV), 0.0), 2.6);
            float auLit = smoothstep(0.3, 0.75, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)));
            outgoingLight += diffuseColor.rgb * (auLit * 1.5 + 0.55 + 0.35 * (0.5 - 0.5 * auW.y)) * mix(vec3(1.0), ${rgb}, 0.5);
            outgoingLight += ${rgb} * auEdge * 0.55;
          }
          #include <opaque_fragment>`,
        );
      };
      mat.customProgramCacheKey = ((k) => () => (k ? k() : '') + ':aura' + o.aura)(mat.customProgramCacheKey?.bind(mat));
    }
    this.inner.add(this.body.group);
    this.inner.scale.setScalar(this.scale);
    this.root.add(this.inner);
    this.cls = o.weapon ?? null;
    this.idle = o.idle ?? null;
    if (this.cls) {
      this.weapon = makeWeapon(o.captain?'captain-lance':this.cls);
      if(o.captain){
        this.banner=new BannerPose();
        this.key=new PulpitKey(this.body);
        this.weapon.name='captain · pennant';
        this.pennant=new GatePennant(this.root,this.weapon);
      }
      this.weapon.position.set(0, -0.075, -0.02);
      (this.cls==='bow'?this.body.bones.handL:this.body.bones.handR).add(this.weapon);
      if (o.offhand) { const w2 = makeWeapon(this.cls); w2.position.set(0, -0.075, -0.02); this.body.bones.handL.add(w2); }
    }
    if(o.passer)registerPasser(this.body.mesh);
    this.radius = 0.4 * this.scale;
    this.height = 1.82 * this.scale;
  }

  update(dt: number): void {
    const p = this.pose, d = this.drive, a = p.action;
    if (a !== this.lastAct) { this.lastAct = a; this.actTime = 0; if (a === 'hit') d.flinch = 1; } else this.actTime += dt;
    if (p.flash > this.lastFlash + 0.3) d.flinch = 1;
    if (p.flash > 0) p.flash = Math.max(0, p.flash - dt * 7);
    this.lastFlash = p.flash;
    this.flashV = Math.max(p.flash, this.flashV - dt * 9);
    this.pulse.value.set(this.flashV*(G.ui?.settings?.flash ?? 1),p.telegraph);
    const seated = a === 'sit' || (a === 'talk' && this.resident === 'pilgrim');
    const mode: HumanoidMode = p.dead >= 0 ? 'dead' : a === 'stagger' ? 'stagger' : a === 'ride' || p.mounted ? 'ride' : seated ? 'sit' : 'ground';
    if (mode !== this.lastMode) { this.lastMode = mode; d.modeT = 0; } else d.modeT += dt;
    d.mode = mode;
    if (mode === 'dead') d.modeT = p.dead;
    d.speed = mode === 'ride' ? 0 : p.speed;
    d.turn = p.turn ?? 0;
    d.moveX = p.strafe; d.moveF = Math.sqrt(Math.max(0, 1 - p.strafe * p.strafe));
    d.aimPitch = p.aimPitch; d.lookYaw = p.aimYaw; d.lookPitch = p.aimPitch;
    d.weapon = this.cls ?? this.idle;
    d.armed = this.cls ? (RANGED.has(this.cls) ? 'ranged' : 'melee') : 'none';
    const clip = mode === 'dead' ? undefined : ACT_CLIP[a];
    if (clip) {
      d.action = clip[0];
      d.actionT = clip[1] === 'phase' ? 1 + p.actionT * 2 : clip[1] === 'loop' ? this.actTime % 4 : p.actionT;
    } else { d.action = null; d.actionT = 0; }
    if (this.resident) poseResident(this.resident, d, p, this.body.outfit.seed);
    else if (this.traveler||p.task==='set_pin'||p.task==='lead_camel') poseTraveler(d,p,this.body.outfit.seed,this.leftPorter);
    else if (this.banner) {
      const loaded = p.gesture === 'windup';
      d.expression = { attention: p.dead < 0 ? .94 : 0, voice: 0,
        brow: p.opening ? .12 : loaded ? -.93 : -.42, squint: p.dead >= 0 ? 1 : loaded ? .31 : .13 };
    }
    this.anim.update(dt, d);
    if(this.banner)this.banner.update(p,this.body,this.anim,this.weapon!,this.root,this.scale);
    else if(p.mounted&&p.dead<0)this.anim.sitOnCamel(1,this.scale);
    this.pennant?.update(dt,p.mounted);
    this.key?.update(p);
    if (this.resident === 'fenn' && a === 'work' && p.gesture === 'pour_cups') pourWater(this.anim, d.actionT);
    this.traveler?.update(p, dt);
    this.fieldProp?.update(p);
    // the sand takes the body
    const k = p.dead > 2.3 ? Math.min(1, (p.dead - 2.3) / 1.6) : 0;
    this.inner.position.y = -k * k * 0.7 * this.scale;
    this.body.mesh.castShadow = k < 0.4;
  }

  point(name: string, out: THREE.Vector3): boolean {
    const b = this.body.bones;
    if (name === 'head' || name === 'weak') { b.head.getWorldPosition(out); out.y += 0.08 * this.scale; return true; }
    if (name === 'muzzle' && this.weapon) { out.set(0, 0.03, RANGED.has(this.cls!) ? -1.1 : -0.7); this.weapon.localToWorld(out); return true; }
    if (name === 'tool_tip' || name === 'tool_base') return !!this.traveler?.workTip(out, name === 'tool_base');
    if (name === 'hand_r' || name === 'handR') { b.handR.getWorldPosition(out); return true; }
    if (name === 'hand_l' || name === 'handL') { b.handL.getWorldPosition(out); return true; }
    b.chest.getWorldPosition(out);
    return name === 'center' || name === 'back';
  }

  dispose(): void {
    this.traveler?.dispose();
    this.fieldProp?.dispose();
    this.key?.dispose();
    this.pennant?.dispose();
    this.body.dispose();
    this.root.removeFromParent();
  }
}

// ---------------------------------------------------------------------------------------------
// Who wears what
// ---------------------------------------------------------------------------------------------

type OutfitPatch = Partial<Omit<Outfit, 'colors'>> & { colors?: Partial<Outfit['colors']> };
function outfit(base: Outfit, patch: OutfitPatch = {}): Outfit {
  return { ...base, ...patch, colors: { ...base.colors, ...(patch.colors ?? {}) } };
}
const O = OUTFITS as Record<string, Outfit>;

const ENEMY: Record<string, { o: () => Outfit; w: string; scale?: number; offhand?: boolean; aura?: number }> = {
  raider: { o: () => O.raider, w: 'scimitar' },
  raider_duelist: { o: () => outfit(O.raider, { seed: 12, pauldron: 'left', colors: { tunic: 0x2a2224, trim: 0xc9a25a, scarf: 0xc9a25a, cloak: 0x7a1a16 } }), w: 'daggers', offhand: true, scale: 1.05 },
  marksman: { o: () => outfit(O.raider, { seed: 22, head: 'hood', goggles: true, pauldron: 'left', skirt: 0.4, build: 1.0, colors: { tunic: 0x4a3a2c, head: 0x5a2a22, cloak: 0x3a2a22 } }), w: 'rifle' },
  marksman_deadeye: { o: () => outfit(O.raider, { seed: 23, head: 'hood', goggles: true, pauldron: 'none', skirt: 0.5, build: 1.0, colors: { tunic: 0x2a2a30, head: 0x1c1c22, scarf: 0xd8cdb8, cloak: 0x1c1c22 } }), w: 'rifle', scale: 1.05 },
  deadeye_vane: { o: () => outfit(O.raider, { seed: 24, head: 'hood', goggles: true, pauldron: 'left', skirt: 0.55, build: 1.02, colors: { tunic: 0x1c1c22, head: 0x8f1f1a, scarf: 0xc9a25a, cloak: 0x8f1f1a, metal: 0xc9a25a } }), w: 'rifle', scale: 1.2 },
  rider: { o: () => outfit(O.raider, { seed: 32, skirt: 0.3, colors: { scarf: 0xb8562a } }), w: 'lance' },
  rider_gilded: { o: () => outfit(O.raider, { seed: 33, colors: { tunic: 0x6a4a1a, metal: 0xd8b04a, head: 0xd8b04a, scarf: 0xf0e0b0, cloak: 0x8a6a2a } }), w: 'lance', scale: 1.05 },
  captain_rusk: { o: () => outfit(O.raider, {
    seed: 34, build: 1.18, skirt: .285,
    captain: { jaw: .036, cheeks: .055, nose: 1.19, mouth: 1.08, brow: 2.3, eyes: .865,
      weathering: .92, hair: 0x32201e, iris: 0x90501f, scar: 1 },
    colors: { tunic: 0x39313a, trousers: 0x362930, wraps: 0x724439, leather: 0x4c2f24,
      metal: 0xb58145, head: 0x383534, skin: 0x9e5e40, scarf: 0xb82d19, cloak: 0x9e201c, trim: 0xe2a654 },
  }), w: 'lance', scale: 1.22 },
  bonepicker: { o: () => outfit(O.pilgrim, { seed: 42, build: 1.0, head: 'wrap', goggles: true, pauldron: 'left', skirt: 0.3, bracers: true, colors: { tunic: 0x8a7a66, trim: 0xe6dcc4, trousers: 0x4a4038, wraps: 0xd8cdb4, leather: 0x3a2c22, scarf: 0x5a4a3c, head: 0xe6dcc4, metal: 0xe6dcc4, cloak: 0x5a4a3c } }), w: 'club' },
  bonepicker_elder: { o: () => outfit(O.pilgrim, { seed: 43, build: 1.1, head: 'helm', goggles: false, pauldron: 'both', skirt: 0.5, bracers: true, colors: { tunic: 0x5a4a44, trim: 0xf0e8d8, trousers: 0x3a302c, wraps: 0xe6dcc4, leather: 0x2a1e18, scarf: 0x7a2a22, head: 0xf0e8d8, metal: 0xf0e8d8, cloak: 0x3a2a26 } }), w: 'club', scale: 1.12 },
  cantor: { o: () => outfit(O.pilgrim, { seed: 52, build: 1.12, head: 'hood', veil: true, goggles: false, skirt: 0.78, pauldron: 'both', bracers: true, colors: { tunic: 0x2c4250, trim: 0x9af0e0, trousers: 0x1c2830, wraps: 0x34485a, leather: 0x1a2026, scarf: 0x9af0e0, head: 0x22323e, metal: 0xc9a25a, cloak: 0x24343f } }), w: 'staff', scale: 1.4, aura: 0x9af0e0 },
};

const NPC_LOOK: Record<string, { o: () => Outfit; idle: string; w?: string }> = {
  caravaner: { o: () => outfit(O.drover, { seed: 61, head: 'turban', veil: false, goggles: false, pack: false, colors: { tunic: 0x2f5a5c, scarf: 0xd9952a, head: 0xe6dcc8, cloak: 0x24406a, trim: 0xc9a25a } }), idle: 'pose:hips' },
  warden: { o: () => outfit(O.guard, { seed: 62, veil: false, skirt: 0.45, colors: { scarf: 0x8f1f1a } }), idle: 'pose:belt', w: 'spear' },
  crafter: { o: () => outfit(O.villager, { seed: 63, build: 0.92, skirt: 0.55, bracers: true, colors: { tunic: 0x5a4636, trim: 0x2a1e16, scarf: 0x8a7a5c, head: 0x9a9488, cloak: 0x3a2a20, leather: 0x2a1a10 } }), idle: 'pose:hold' },
  smith: { o: () => outfit(O.villager, { seed: 64, build: 1.2, head: 'wrap', skirt: 0.3, mantle: false, bracers: true, colors: { tunic: 0x3a2c26, trim: 0x1c1512, scarf: 0x8f3a1a, head: 0x8f3a1a, leather: 0x1f1512, trousers: 0x2a2420 } }), idle: 'pose:crossed' },
  merchant: { o: () => outfit(O.villager, { seed: 65, colors: { tunic: 0xd8cdb8, scarf: 0x3a6a9a, head: 0x3a6a9a, cloak: 0x2a4a7a, trim: 0xc9a25a } }), idle: 'pose:hold' },
  drover: { o: () => O.drover, idle: 'pose:hips' },
  scholar: { o: () => outfit(O.pilgrim, { seed: 67, veil: false, head: 'turban', skirt: 0.7, colors: { tunic: 0x2a3458, scarf: 0xc9a25a, head: 0xe4dfd2, cloak: 0x1e2644, trim: 0xc9a25a } }), idle: 'pose:behind' },
  hermit: { o: () => outfit(O.pilgrim, { seed: 68, build: 0.9, veil: false, skirt: 0.66, colors: { tunic: 0x6a5a4a, scarf: 0x8a3a2a, head: 0x4a3a30, cloak: 0x4a3a30, trim: 0xe6dcc4 } }), idle: 'pose:hold' },
  saltcutter: { o: () => outfit(O.villager, { seed: 69, build: 1.08, head: 'wrap', goggles: true, veil: true, skirt: 0.3, bracers: true, colors: { tunic: 0xe8e4dc, scarf: 0xb8c4cc, head: 0xe8e4dc, cloak: 0xc8c4bc, trousers: 0x8a8478, trim: 0x6a8a9a } }), idle: 'pose:hips' },
  raider: { o: () => outfit(O.raider, { seed: 70, head: 'wrap', veil: false, pauldron: 'none', mantle: false, colors: { scarf: 0x6a5a48, head: 0x6a5a48, tunic: 0x4a3a30 } }), idle: 'pose:crossed' },
  pilgrim: { o: () => O.pilgrim, idle: 'pose:hold' },
  villager: { o: () => O.villager, idle: 'pose:hips' },
};

const KIND_WEAPON: Record<string, string | null> = { raider: 'scimitar', guard: 'spear', drover: null, pilgrim: null, villager: null };
const KIND_IDLE = ['pose:hips', 'pose:belt', 'pose:crossed', 'pose:behind'];
const TINTS = [0, 0.04, -0.05, 0.09];
function vary(base: Outfit, seed: number): Outfit {
  const k = ((seed % 4) + 4) % 4;
  if (k === 0) return base;
  const sh = (c: number) => _c.set(c).offsetHSL(TINTS[k], k === 2 ? -0.08 : 0.04, k === 3 ? -0.05 : 0.03).getHex();
  return outfit(base, { seed: base.seed * 10 + k, build: base.build * (k === 1 ? 0.95 : k === 2 ? 1.06 : 1), colors: { tunic: sh(base.colors.tunic), scarf: sh(base.colors.scarf), head: sh(base.colors.head), cloak: sh(base.colors.cloak) } });
}

/** A notice board (the bounty board is listed among the townsfolk). */
class BoardVisual implements CreatureVisual {
  readonly root = new THREE.Group();
  readonly pose = makePose();
  readonly radius = 0.8;
  readonly height = 2.2;
  constructor() {
    const p = new Parts();
    p.box(0.1, 2.2, 0.1, WOOD, -0.75, 1.1, 0).box(0.1, 2.2, 0.1, WOOD, 0.75, 1.1, 0).box(1.6, 1.0, 0.05, 0x8a6a44, 0, 1.45, 0).box(1.8, 0.08, 0.3, 0x5a3a22, 0, 2.2, 0, 0, 0, 0.03);
    const cols = [0xe8dcc0, 0xd8c8a0, 0xf0e8d4, 0xc8b890, 0xe8dcc0];
    for (let i = 0; i < 5; i++) p.box(0.24, 0.32, 0.01, cols[i], -0.56 + i * 0.28, 1.5 + ((i * 7) % 3) * 0.07 - 0.07, -0.032, 0, 0, ((i * 5) % 3 - 1) * 0.07);
    p.box(0.05, 0.05, 0.02, RED, -0.56, 1.66, -0.04).box(0.05, 0.05, 0.02, RED, 0.28, 1.7, -0.04);
    const m = new THREE.Mesh(p.build(), atmo(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
    m.castShadow = true; m.receiveShadow = true;
    this.root.add(m);
  }
  update() {}
  point(_n: string, out: THREE.Vector3) { this.root.getWorldPosition(out); out.y += 1.5; return false; }
  dispose() { this.root.removeFromParent(); }
}

export function makeHumanEnemy(id: string, opts: { rare?: boolean; elite?: boolean; scale?: number } = {}): CreatureVisual | null {
  let e = ENEMY[id];
  if (!e) return null;
  if (opts.rare) {
    const r = id === 'raider' ? 'raider_duelist' : id === 'marksman' ? 'marksman_deadeye' : id === 'rider' ? 'rider_gilded' : id === 'bonepicker' ? 'bonepicker_elder' : id;
    e = ENEMY[r] ?? e;
  }
  return new HumanVisual(e.o(), { captain:id==='captain_rusk', weapon: e.w, scale: (e.scale ?? 1) * (opts.scale ?? 1), offhand: e.offhand, aura: e.aura });
}

export function makeNpc(id: string): CreatureVisual | null {
  if (id === 'board') return new BoardVisual();
  const def = NPCS.find((n) => n.id === id);
  const look = NPC_LOOK[def?.look ?? 'villager'] ?? NPC_LOOK.villager;
  const costume = look.o();
  const person = residentLook(id, costume);
  return new HumanVisual(person?.outfit ?? costume, {
    passer:true, weapon: id === 'rahe' ? null : look.w ?? null, idle: person?.idle ?? look.idle,
    resident: person ? id : undefined, traveler: person?.tools,
  });
}

export function makeHumanKind(kind: string, seed: number, appearance?: WalkerAppearance): CreatureVisual | null {
  const base = O[kind] ?? O.villager;
  const idle = KIND_IDLE[((seed | 0) % 4 + 4) % 4];
  if (appearance) {
    return new HumanVisual(travelerOutfit(base, seed, appearance), { idle, traveler: appearance, passer:true });
  }
  return new HumanVisual(vary(base, seed | 0), { passer:kind!=='raider', weapon: KIND_WEAPON[kind] ?? null, idle });
}

// ---------------------------------------------------------------------------------------------
// The player's weapons: in hand, slung on the back / hip, and held up to the eye in first person
// ---------------------------------------------------------------------------------------------

const REACH: Record<string, [number, number]> = {
  scimitar: [.224, -.845], daggers: [.045, -.368], spear: [0, -1.734],
  maul: [0, -1.1], whip: [0, -0.21], bow: [-0.14, -0.66],
};
interface Sockets { body: HumanoidBody; handR: THREE.Object3D; handL: THREE.Object3D; tipR: THREE.Object3D; tipL: THREE.Object3D; back: THREE.Object3D; hip: THREE.Object3D }
const FWD = new THREE.Vector3(0, 0, -1), BACK = new THREE.Vector3(0, 0, 1), _d2 = new THREE.Vector3();
const _v = new THREE.Vector3();
const SLING: Record<string, [number, number, number, number, number, number]> = {
  // position on the back socket, direction the tip points
  scimitar: [0.16, 0.2, 0.05, -0.5, -0.86, 0], daggers: [0.1, -0.2, 0.03, -0.6, -0.8, 0], spear: [0.12, -0.2, 0.06, 0.16, 0.98, 0],
  maul: [0.1, -0.15, 0.07, 0.3, 0.95, 0], bow: [-0.04, -0.02, 0.07, 0.3, 0.95, 0], rifle: [-0.1, -0.25, 0.08, -0.35, 0.93, 0], repeater: [-0.08, -0.05, 0.1, -0.5, -0.86, 0],
};
/** First-person hold: position (portrait x is scaled in), rotation. */
const VIEW: Record<string, { p: [number, number, number]; r: [number, number, number]; ads: [number, number, number] }> = {
  rifle: { p: [0.1, -0.115, -0.29], r: [0.02, 0.05, 0], ads: [0, -0.0725, -0.3] },
  repeater: { p: [0.12, -0.17, -0.38], r: [0.02, 0.06, 0], ads: [0, -0.178, -0.36] },
  bow: { p: [0.075, -0.2, -0.5], r: [-Math.PI / 2, 0.16, -0.52], ads: [0.03, -0.14, -0.47] },
};

export class PlayerWeapons {
  private meshes = new Map<string, THREE.Mesh>();
  private coil = makeWeapon('whipcoil');
  private view = new THREE.Group();
  private viewHold = new THREE.Group();
  private courierEye?: CourierEye;
  private readonly worldCuff: CourierCuff;
  private alternateArms?: { r: THREE.Mesh; l: THREE.Mesh };
  private viewBow?: THREE.Mesh;
  private adsK = 0;
  private kick = 0;
  private lastShotT = 1;
  private swayX = 0;
  private swayY = 0;
  private lastYaw = 0;
  private lastPitch = 0;
  private bob = 0;
  private arrow: THREE.Mesh;
  private trigHands = new Map<string, THREE.Mesh | null>();
  private strA: THREE.Mesh;
  private strB: THREE.Mesh;
  private nockT = 0;

  constructor(private rig: Sockets) {
    rig.hip.add(this.coil);
    this.coil.rotation.set(0, 0, 0.2);
    this.worldCuff = new CourierCuff(rig.body.bones.foreL, rig.body.material);
    this.view.name = 'courier-eye';
    this.view.add(this.viewHold);
    this.viewHold.rotation.order = 'ZYX';
    // The bow's arrow and the two-part string.
    this.arrow = viewArrow();
    this.arrow.name = 'Courier • drawn';
    this.arrow.rotation.x = Math.PI / 2;
    const sg = new THREE.BoxGeometry(0.0018, 0.0018, 1);
    const sm = new THREE.MeshBasicMaterial({ color: 0xe8dcc0 });
    this.strA = new THREE.Mesh(sg, sm); this.strB = new THREE.Mesh(sg, sm);
    this.viewHold.add(this.arrow, this.strA, this.strB);
    this.view.visible = false;
    G.scene.add(this.view);
  }

  private get(cls: string, itemId?: string | null, left=false): THREE.Mesh {
    const rarity = Math.min(3, RARITY_RANK[ITEMS[itemId ?? '']?.rarity ?? 'common'] ?? 0);
    const key = `${cls}:${rarity}${left?':left':''}`;
    let m = this.meshes.get(key);
    if (!m) { m = makeWeapon(cls, rarity); this.meshes.set(key, m); }
    return m;
  }
  private put(m: THREE.Mesh, parent: THREE.Object3D) {
    if (m.parent !== parent) { parent.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.setScalar(1); }
    m.visible = true;
  }
  private sling(m: THREE.Mesh, cls: string) {
    const s = SLING[cls] ?? SLING.scimitar;
    if (m.parent !== this.rig.back) {
      this.rig.back.add(m);
      m.position.set(s[0], s[1], s[2]);
      m.quaternion.setFromUnitVectors(FWD, _v.set(s[3], s[4], s[5]).normalize());
      m.scale.setScalar(1);
    }
    m.visible = true;
  }

  /** Call after the camera is final. */
  update(dt: number) {
    const c = G.combat as any, eq = G.rpg?.equipped as Record<string, string | null> | undefined;
    if (!c || !eq) return;
    const melee: string | null = eq.melee ? ITEMS[eq.melee]?.weapon?.cls ?? null : null;
    const ranged: string | null = eq.ranged ? ITEMS[eq.ranged]?.weapon?.cls ?? null : null;
    const unarmed=G.titleActive || G.uzur?.state==='heart';
    const act = (unarmed?null:c.action) as { anim: string; t: number } | null;
    const stance: string = unarmed ? 'none' : c.stance;
    const fp = unarmed ? 0 : G.cam?.fpBlend ?? 0;
    const inHand: string | null = stance === 'none' ? (act && act.anim === 'holster' ? c.weaponClass : null) : stance === 'whip' ? 'whip' : c.weaponClass;
    const r = REACH[inHand ?? ''];
    const drawnLeft = inHand === 'bow';
    this.rig.tipR.position.set(0, drawnLeft?0:r?.[0] ?? 0, drawnLeft?0:r?.[1] ?? 0);
    const pair=drawnLeft || inHand==='daggers';
    this.rig.tipL.position.set(0, pair?r![0]:0, pair?r![1]:0);
    for (const m of this.meshes.values()) m.visible = false;
    const firstPerson = fp > 0.6 && !!inHand && !!VIEW[inHand];
    this.worldCuff.mesh.visible = !(firstPerson && drawnLeft);
    this.worldCuff.update(dt);
    if (melee) { const m = this.get(melee, eq.melee); if (inHand === melee) this.put(m, this.rig.handR); else this.sling(m, melee); }
    if (this.viewBow) this.viewBow.visible = false;
    if (ranged) {
      if (inHand === ranged && firstPerson) {
        const held = drawnLeft ? (this.viewBow ??= makeViewWeapon('bowfp', false)!) : this.get(ranged + 'fp');
        this.put(held, this.viewHold);
      } else {
        const held = this.get(ranged, eq.ranged);
        if (inHand === ranged) this.put(held, drawnLeft ? this.rig.handL : this.rig.handR);
        else this.sling(held, ranged);
      }
    }
    if (inHand === 'whip') this.put(this.get('whip', eq.whip), this.rig.handR);
    this.coil.visible = !!eq.whip && inHand !== 'whip' && fp < 0.8;
    if (inHand === 'daggers' && fp < .8) this.put(this.get('daggers',eq.melee,true),this.rig.handL);
    if (fp >= 0.82 && !firstPerson) for (const m of this.meshes.values()) m.visible = false;

    this.view.visible = firstPerson;
    if (!firstPerson) {
      this.courierEye?.cuff.reset();
      return;
    }
    const bow = inHand === 'bow';
    const V = VIEW[inHand!], cam = G.camera as THREE.PerspectiveCamera, camRig = G.cam;
    const portrait = cam.aspect < 1;
    this.adsK += (Math.min(1, +c.ads || 0) - this.adsK) * Math.min(1, dt * 18);
    // recoil from the firing clips
    const firing = !!act && /fire|release|storm/.test(act.anim);
    if (firing && act!.t < this.lastShotT) this.kick = 1;
    this.lastShotT = firing ? act!.t : 1;
    this.kick = Math.max(0, this.kick - dt * 7);
    // sway: lag behind the look, bob with the stride
    const dy = camRig.yaw - this.lastYaw, dp = camRig.pitch - this.lastPitch;
    this.lastYaw = camRig.yaw; this.lastPitch = camRig.pitch;
    this.swayX += (Math.max(-0.05, Math.min(0.05, dy * 0.6)) - this.swayX) * Math.min(1, dt * 9);
    this.swayY += (Math.max(-0.04, Math.min(0.04, dp * 0.6)) - this.swayY) * Math.min(1, dt * 9);
    const sp = G.motor ? Math.hypot(G.motor.vel.x, G.motor.vel.z) : 0;
    this.bob += dt * (2 + sp * 1.6);
    const bobA = Math.min(1, sp / 5) * (1 - this.adsK * 0.8) * 0.007;
    const k = this.adsK, e = k * k * (3 - 2 * k);
    const px = V.p[0], drawn = bow ? Math.min(1, c.charge ?? 0) : 0;
    // the viewmodel gets its own wider lens, or a portrait phone's narrow view makes it fill the screen
    const hHalf = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect);
    const lens = Math.min(1, Math.tan(hHalf) / Math.tan(portrait ? 0.56 : 0.5));
    this.view.scale.set(lens, lens, 1);
    this.view.position.copy(cam.position);
    this.view.quaternion.copy(cam.quaternion);
    const h = this.viewHold;
    h.position.set(
      px + (V.ads[0] - px) * e + this.swayX + Math.sin(this.bob) * bobA,
      V.p[1] + (V.ads[1] - V.p[1]) * e + this.swayY + Math.abs(Math.cos(this.bob)) * bobA - (1 - fp) * 0.3,
      V.p[2] + (V.ads[2] - V.p[2]) * e + this.kick * 0.05 + drawn * 0.03,
    );
    h.rotation.set(V.r[0] * (bow ? 1 : 1 - e) + this.kick * (bow ? 0 : 0.09) - this.swayY * 2, V.r[1] * (1 - e * (bow ? 0.5 : 1)) + this.swayX * 2.5, V.r[2] * (1 - e * 0.5));
    // bow: nock the arrow, bend the string to the drawing hand
    this.arrow.visible = this.strA.visible = this.strB.visible = bow;
    h.updateMatrix();
    if (bow) {
      this.nockT = firing ? 0 : Math.min(1, this.nockT + dt * 2.6);
      // The infinite quiver uses -1. Only zero is empty.
      const hasArrow = this.nockT > 0.45 && c.ammo !== 0;
      const nockY = BOW_STRING.y - 0.006 - drawn * 0.2 + (firing ? Math.sin(Math.min(1, act!.t * 14) * 9) * 0.012 * (1 - Math.min(1, act!.t * 5)) : 0);
      this.arrow.visible = hasArrow;
      this.arrow.position.set(0.014, nockY + (1 - Math.min(1, (this.nockT - 0.45) * 4)) * -0.25, 0);
      for (const sgn of [-1, 1]) {
        const m = sgn < 0 ? this.strA : this.strB, dy = BOW_STRING.y - nockY, dz = BOW_STRING.z * sgn;
        m.position.set(0, (nockY + BOW_STRING.y) / 2, dz / 2);
        m.scale.z = Math.hypot(dy, dz);
        m.rotation.x = -Math.atan2(dy, dz);
      }
      if (!this.courierEye) {
        this.courierEye = new CourierEye(this.rig.body);
        this.view.add(this.courierEye.body.group);
      }
      this.courierEye.body.group.visible = true;
      // As the string returns, the fingers peel away with the world release clip.
      const release = firing ? Math.sin(Math.PI * Math.min(1, act!.t / 0.28)) : 0;
      this.courierEye.pose(h.matrix, nockY, release);
      if (this.alternateArms) this.alternateArms.r.visible = this.alternateArms.l.visible = false;
      for (const t of this.trigHands.values()) if (t) t.visible = false;
    } else {
      if (this.courierEye) {
        this.courierEye.body.group.visible = false;
        this.courierEye.cuff.reset();
      }
      this.placeAlternateArms(inHand!, h, e);
    }
    this.view.updateMatrixWorld(true);
    if (bow) this.courierEye?.cuff.update(dt);
  }

  private placeAlternateArms(cls: string, h: THREE.Group, e: number) {
    if (!this.alternateArms) {
      this.alternateArms = { r: viewArm(), l: viewArm() };
      this.view.add(this.alternateArms.r, this.alternateArms.l);
    }
    // the trigger hand lets go of the view as the sights come up: at that range it would fill the screen
    if (!this.trigHands.has(cls)) {
      const t = viewTrigHand(cls);
      this.trigHands.set(cls, t);
      if (t) h.add(t);
    }
    const trig = this.trigHands.get(cls) ?? null, dropY = -0.07 * e, dropZ = 0.14 * e;
    for (const t of this.trigHands.values()) if (t) t.visible = t === trig && e < 0.96;
    if (trig) trig.position.set(0, dropY, dropZ);
    const { r, l } = this.alternateArms;
    r.visible = e < 0.96;
    l.visible = true;
    // forearms: from the wrists back to elbows off the bottom corners
    const A = VIEW_ARMS[cls];
    _v.set(A.r[0], A.r[1] + dropY, A.r[2] + dropZ).applyMatrix4(h.matrix);
    r.position.copy(_v);
    r.quaternion.setFromUnitVectors(BACK, _d2.set(A.er[0] - _v.x, A.er[1] - _v.y, A.er[2] - _v.z).normalize());
    _v.set(A.l[0], A.l[1], A.l[2]).applyMatrix4(h.matrix);
    l.position.copy(_v);
    l.quaternion.setFromUnitVectors(BACK, _d2.set(A.el[0] - _v.x, A.el[1] - _v.y, A.el[2] - _v.z).normalize());
  }
}
