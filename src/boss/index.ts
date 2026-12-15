// Boss systems entry: Uzur-Tor (always present at the Sleeper) and the Cantor (owned by the
// Undercroft, registered here while it exists). Exposes the HUD view `G.boss`.
//
// game.ts: `initBosses()` once after stage/actors/physics/quests; `updateBosses(dt)` every frame
// after the spawner and before `G.actors.update`.

import * as THREE from 'three';
import { G } from '../core/g';
import { registerSave } from '../rpg/save';
import type { Cantor } from './cantor';
import { UzurTor } from './uzurTor';

export interface BossCoreView {
  id: string;
  hpFrac: number;
  broken: boolean;
  /** Live world position (shared vector; read, do not keep). */
  pos: THREE.Vector3;
  exposed: boolean;
}

export interface BossView {
  active: boolean;
  /** 'cantor' | 'sleeper' | '' */
  id: string;
  phase: number;
  hpFrac: number;
  cores: BossCoreView[];
  name: string;
  title: string;
  open?: boolean;
  attack?: string;
  atCrown?: boolean;
  planted?: boolean;
}

const view: BossView = { active: false, id: '', phase: 0, hpFrac: 1, cores: [], name: '', title: '' };
let uzur: UzurTor | null = null;
let cantor: Cantor | null = null;
let uzurCores: BossCoreView[] = [];
const noCores: BossCoreView[] = [];

export function initBosses(): UzurTor {
  if (uzur) return uzur;
  uzur = new UzurTor();
  uzur.init();
  uzurCores = uzur.cores.map((c) => ({ id: c.def.id, hpFrac: 1, broken: false, pos: c.center, exposed: false }));
  G.uzur = uzur;
  G.boss = view;
  try {
    registerSave('uzur', {
      save: () => uzur!.serialize(),
      load: (d: any, ctx) => uzur!.restore(d, ctx.sameWorld),
      reset: () => { /* a fresh game keeps the dormant mountain */ },
    });
  } catch (err) {
    console.warn('[boss] save hook failed', err);
  }
  return uzur;
}

/** The dungeon registers its Cantor while the Undercroft is loaded (null to clear). */
export function registerCantor(c: Cantor | null): void {
  cantor = c;
}

export function updateBosses(dt: number): void {
  if (uzur) {
    try {
      uzur.update(dt);
    } catch (err) {
      console.error('[boss] uzur update failed', err);
    }
  }
  refreshView();
}

function refreshView(): void {
  const v = view;
  v.open = v.atCrown = v.planted = false;
  v.attack = undefined;
  if (cantor && cantor.engaged) {
    v.active = true;
    v.id = 'cantor';
    v.phase = cantor.phase;
    v.open = cantor.open && (cantor.state === 'fight' || cantor.state === 'stagger');
    v.attack = cantor.stage === 1 || cantor.stage === 2 ? cantor.attack : undefined;
    v.hpFrac = cantor.hpFrac;
    v.cores = noCores;
    v.name = cantor.name;
    v.title = cantor.title;
    return;
  }
  const u = uzur;
  if (u && (u.active || u.state === 'waking')) {
    v.active = u.active;
    v.id = 'sleeper';
    v.phase = u.phase;
    v.atCrown = u.crownReachable();
    v.planted = u.state === 'heart';
    v.hpFrac = u.hpFrac;
    for (let i = 0; i < uzurCores.length; i++) {
      const c = u.cores[i], o = uzurCores[i];
      o.hpFrac = c.frac;
      o.broken = c.broken;
      o.exposed = c.exposed;
    }
    v.cores = uzurCores;
    v.name = u.name;
    v.title = u.title;
    return;
  }
  v.active = false;
  v.id = '';
  v.phase = 0;
  v.cores = noCores;
}

export function getUzur(): UzurTor | null {
  return uzur;
}

export { UzurTor } from './uzurTor';
export { Cantor } from './cantor';
