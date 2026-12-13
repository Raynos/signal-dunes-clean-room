// The visual factory gameplay asks for bodies (G.visuals). Real bodies come from the creature and
// humanoid modules; anything they do not cover yet gets a plain stand-in so the game still runs.

import { makeBeast } from './creatures/beasts';
import { makeCamel } from './creatures/camel';
import { makeHumanEnemy, makeHumanKind, makeNpc } from './humans';
import * as THREE from 'three';
import { G } from '../core/g';
import type { CreaturePose, CreatureVisual, VisualFactory, WalkerAppearance } from '../core/contracts';
import { atmo } from './atmosphere';

type EnemyOpts = { rare?: boolean; elite?: boolean; scale?: number };
type Maker<A extends unknown[]> = (...a: A) => CreatureVisual | null;

/** Makers are tried in order; the first non-null body wins. */
export const makers = {
  enemy: [] as Maker<[string, EnemyOpts]>[],
  npc: [] as Maker<[string]>[],
  humanoid: [] as Maker<[string, number, WalkerAppearance?]>[],
  camel: [] as Maker<[{ seed?: number; saddled?: boolean; packs?: boolean }]>[],
};

export function makePose(): CreaturePose {
  return {
    speed: 0, strafe: 0, action: 'idle', actionT: 0, buried: 0, altitude: 0, bank: 0, pitch: 0, aimYaw: 0, aimPitch: 0,
    flash: 0, telegraph: 0, dead: -1, power: 0, mounted: false,
  } as CreaturePose;
}

let standGeo: THREE.BufferGeometry | null = null;

/** A capsule that still reads the pose: flash, wind-up glow, burrow, flight, death. */
class StandIn implements CreatureVisual {
  readonly root = new THREE.Group();
  readonly pose = makePose();
  readonly radius = 0;
  readonly height = 0;
  private body: THREE.Mesh;
  private mat: THREE.MeshStandardMaterial;
  private h: number;

  constructor(color: number, r: number, h: number) {
    standGeo ??= new THREE.CapsuleGeometry(0.5, 1, 4, 10);
    this.mat = atmo(new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    this.body = new THREE.Mesh(standGeo, this.mat);
    this.body.scale.set(r * 2, h / 2, r * 2);
    this.body.castShadow = true;
    this.h = h;
    this.root.add(this.body);
  }
  update(dt: number) {
    const p = this.pose;
    p.flash = Math.max(0, p.flash - dt * 6);
    const dead = p.dead >= 0 ? Math.min(1, p.dead / 0.6) : 0;
    this.body.position.y = this.h * 0.5 + p.altitude - p.buried * this.h * 0.9 - dead * this.h * 0.35;
    this.body.rotation.x = dead * 1.4 + (p.action === 'charge' || p.action === 'swoop' ? 0.5 : 0);
    const wind = p.action === 'windup' || p.telegraph > 0 ? 1 + 0.12 * Math.sin(G.time.now * 30) * p.telegraph : 1;
    this.body.scale.y = (this.h / 2) * wind;
    const hit = p.flash * (G.ui?.settings?.flash ?? 1) * .32;
    this.mat.emissive.setRGB(hit + p.telegraph * .43, hit*.65 + p.telegraph * .11, hit*.2);
    this.root.visible = p.dead < 3.5;
  }
  point(name: string, out: THREE.Vector3): boolean {
    this.root.getWorldPosition(out);
    out.y += this.body.position.y + (name === 'head' ? this.h * 0.4 : 0);
    return name === 'center';
  }
  dispose() {
    this.mat.dispose();
  }
}

function hue(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, 0.45, 0.4).getHex();
}

function first<A extends unknown[]>(list: Maker<A>[], ...a: A): CreatureVisual | null {
  for (let i = 0; i < list.length; i++) {
    try {
      const v = list[i](...a);
      if (v) return v;
    } catch (err) {
      console.warn('[visuals] maker failed', a[0], err);
    }
  }
  return null;
}

let beastsRegistered = false;

export function installVisuals(): VisualFactory {
  if (!beastsRegistered) {
    beastsRegistered = true;
    makers.enemy.push((id: string, opts: any) => makeBeast(id, opts));
    makers.camel.push((opts: any) => makeCamel(opts));
    makers.enemy.push((id: string, opts: any) => makeHumanEnemy(id, opts));
    makers.npc.push((id: string) => makeNpc(id));
    makers.humanoid.push(makeHumanKind);
  }
  const f: VisualFactory = {
    enemy(id, opts = {}) {
      const s = (opts.scale ?? 1) * (opts.elite ? 1.5 : 1);
      return first(makers.enemy, id, opts) ?? new StandIn(hue(id), 0.5 * s, 1.5 * s);
    },
    npc(id) {
      return first(makers.npc, id) ?? new StandIn(0x8a7a5c, 0.3, 1.75);
    },
    humanoid(kind, seed, appearance) {
      return first(makers.humanoid, kind, seed, appearance) ?? new StandIn(0x7a6a52, 0.3, 1.75);
    },
    camel(opts = {}) {
      return first(makers.camel, opts) ?? new StandIn(0xb08a5a, 0.7, 2.1);
    },
  };
  G.visuals = f;
  return f;
}
