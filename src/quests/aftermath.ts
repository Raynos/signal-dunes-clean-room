import { G } from '../core/g';
import { PLAY_HALF, TOWN } from '../world/zone';
import { requestSave } from '../rpg/save';
import { CaravanEvent, type RoadOutcome } from './caravanEvent';
import type { Site } from './content/happenings';
import { emit, inv } from './runtime';

export type EventOutcome = RoadOutcome | 'cleared' | 'passed';
export interface GlassResidue extends Site { harvested: boolean }
export interface Aftermath {
  id: string;
  name: string;
  site: Site;
  outcome: EventOutcome;
  seconds: number;
  /** Distinct residual object, live when `salvage` or marked survivors remain. */
  detail: string;
  markers: { x: number; z: number; name: string; kind: string }[];
  recovery: number;
  glass?: GlassResidue[];
}

export const EVACUATION_WRECK = 'caravan_intercept';
const LIFETIME: Record<string, number> = { caravan_attack: 520, [EVACUATION_WRECK]: 520,
  sandstorm_front: 165, singer_surfaces: 105, kite_migration: 270, glassfall: 220, raider_toll: 180 };
const AFTER: Record<string, readonly [success: string, other: string, prop: string, prompt: string, item: string]> = {
  sandstorm_front: ['Rare tracks leave the lee of the wall.', 'The lee of the wall is still sheltered.', 'rare_tracks', 'Read the tracks after the storm', ''],
  singer_surfaces: ['A new crest marks the moving crossing.', 'The breach left a polished shell scale.', 'singer_wake', 'Trace the new Singer bank', ''],
  kite_migration: ['The high roost is empty for a while.', 'Shed feathers tangle in the ribs.', 'fallen_feather', 'Collect a feather snagged on the bone', 'kite_feather'],
  glassfall: ['A path of cooling glass remains.', 'Cold shards lie where the forks ended.', 'cool_glass', 'Salvage the cloudy lightning-glass', 'glass_shard'],
  raider_toll: ['Charred toll planks stand off the Red Road.', 'Wheel ruts mark the diversion around the toll.', 'toll_rut', 'Read the wheel ruts at the old toll', ''],
};
const SIGNAL = (id: string, site: Site) => emit('story:cue', { id, arg: `${site.x},${site.z}` });
const clamp = (n: number) => Math.max(-PLAY_HALF + 3, Math.min(PLAY_HALF - 3, n));
const markerId = (id: string) => `after_${id}`;

export class RoadAftermaths {
  readonly list: Aftermath[] = [];

  add(id: string, name: string, site: Site, outcome: EventOutcome, show = true, residue?: readonly GlassResidue[]): Aftermath {
    this.remove(id);
    const a: Aftermath = { id, name, site: { ...site }, outcome, seconds: LIFETIME[id] ?? 180, detail: '', markers: [], recovery: 0 };
    if (id === 'glassfall' && Array.isArray(residue)) {
      a.glass = residue.slice(0, 7).filter(p => Number.isFinite(p?.x) && Number.isFinite(p?.z) &&
        Math.hypot(p.x - site.x, p.z - site.z) < 38 && Math.abs(p.x) < PLAY_HALF && Math.abs(p.z) < PLAY_HALF)
        .map(({ x, z, harvested }) => ({ x, z, harvested: harvested === true }));
    }
    this.list.unshift(a);
    this.rebuild(a);
    if (show) requestSave();
    return a;
  }

  private rebuild(a: Aftermath): void {
    this.clearPrompts(a.id);
    if (a.id === 'caravan_attack' || a.id === EVACUATION_WRECK) { this.caravan(a); return; }
    const entry = AFTER[a.id];
    if (!entry) return;
    const [success, other, prop, prompt, item] = entry;
    a.detail = a.outcome === 'cleared' ? success : other;
    a.markers = [{ ...a.site, name: a.detail, kind: prop }];
    const glass = a.glass;
    const salvage = glass?.find(p => !p.harvested);
    if (glass) a.markers = glass.map(({ x, z, harvested }) => ({ x, z, name: a.detail, kind: harvested ? 'glass_scar' : prop }));
    if (a.recovery > 0) return;
    if (glass && !salvage) return;
    this.prompt(markerId(a.id), salvage ?? a.site, prompt, () => {
      if (item) inv.give(item, 1, true);
      else G.discovery?.reveal?.(a.site.x, a.site.z, 28);
      a.recovery = 1;
      if (salvage) {
        salvage.harvested = true;
        this.rebuild(a);
      }
      emit('ui:toast', { text: a.detail, kind: item ? 'loot' : 'info' });
      SIGNAL(`after_${prop}`, salvage ?? a.site);
      this.clearPrompts(a.id);
      requestSave();
      return true;
    });
  }

  private caravan(a: Aftermath): void {
    const start = a.site;
    if (a.outcome === 'saved' || a.outcome === 'rescued' || a.outcome === 'resumed') {
      const home = CaravanEvent.shadeSpot;
      a.detail = a.outcome === 'saved' ? 'The patched wagon is bound for Lastwater.' : a.outcome === 'rescued' ? 'The survivors are under the repaired shade.' : 'The roads are open and the stragglers are home.';
      a.markers = [{ ...home, name: a.detail, kind: 'repaired_shade' }];
      if (a.outcome === 'rescued') a.markers.push({ ...start, name: 'Pulled off the road', kind: 'cleared_trail' });
      return;
    }
    if (a.outcome === 'evacuation') {
      a.detail = 'This string has joined Lastwater’s evacuation.';
      a.markers = [{ ...CaravanEvent.shadeSpot, name: a.detail, kind: 'evacuation' }];
      return;
    }
    if (a.outcome === 'ignored') {
      a.detail = 'The road crew will reach the empty harness on its next round.';
      a.markers = [{ ...start, name: 'Empty harness', kind: 'abandoned_harness' }];
      return;
    }
    const d = Math.hypot(TOWN.x - start.x, TOWN.z - start.z) || 1;
    const dx = (TOWN.x - start.x) / d, dz = (TOWN.z - start.z) / d;
    const at = (along: number, side: number) => ({ x: clamp(start.x + dx * along - dz * side), z: clamp(start.z + dz * along + dx * side) });
    const jars = [at(4.8, 3.5), at(11, 8), at(18, 10)];
    const blocked = at(16, 8.5);
    const shelter = at(23, 12);
    a.detail = a.recovery >= 2 ? 'Lead the survivors through the cleared trail.' : 'Follow the broken jars to shelter.';
    a.markers = [
      { ...start, name: 'Empty harness and broken axle', kind: 'wrecked_wagon' },
      ...jars.map((j, i) => ({ ...j, name: `Trail jar ${i + 1}`, kind: 'broken_jar' })),
      { ...blocked, name: a.recovery < 2 ? 'Clogged trail' : 'Cleared trail', kind: a.recovery < 2 ? 'blocked_trail' : 'cleared_trail' },
      { ...shelter, name: 'Sheltering drovers', kind: 'survivors' },
    ];
    if (a.recovery === 0) this.prompt(`${markerId(a.id)}_0`, jars[0], 'Check the broken jars for tracks', () => {
      a.recovery = 1;
      SIGNAL('caravan_tracks_found', shelter);
      G.discovery?.reveal?.(shelter.x, shelter.z, 30);
      this.rebuild(a);
      requestSave();
      return true;
    });
    if (a.recovery === 1) this.prompt(`${markerId(a.id)}_1`, blocked, 'Drag the broken trace out of the trail', () => {
      a.recovery = 2;
      SIGNAL('caravan_trail_cleared', blocked);
      this.rebuild(a);
      requestSave();
      return true;
    });
    if (a.recovery === 2) this.prompt(`${markerId(a.id)}_2`, shelter, 'Help the drovers take the road home', () => {
      a.outcome = 'rescued';
      a.recovery = 3;
      G.story?.inc('caravans_saved');
      G.story?.set('caravan_rescued_once');
      G.story?.set('caravan_shade_repaired');
      if (a.id === EVACUATION_WRECK) G.story?.set('intercept_rescued');
      emit('ui:toast', { text: 'Salek and Nadi can walk. They’ll follow the cart trail back to Lastwater.', kind: 'quest' });
      SIGNAL('caravan_rescued', shelter);
      SIGNAL('caravan_saved', start);
      this.rebuild(a);
      requestSave();
      return true;
    });
  }

  update(dt: number): void {
    for (const a of this.list) {
      if (a.id === EVACUATION_WRECK && a.outcome === 'lost') continue;
      a.seconds -= dt;
      if (a.id !== 'caravan_attack') continue;
      if ((a.outcome === 'ignored' && a.seconds < 350) || (a.outcome === 'lost' && a.seconds < 120)) {
        a.outcome = 'resumed';
        SIGNAL('caravan_road_reopened', a.site);
        this.rebuild(a);
        requestSave();
      }
    }
    if (this.list.some((a) => a.seconds <= 0)) {
      for (const a of [...this.list]) if (a.seconds <= 0) this.remove(a.id);
    }
  }

  sync(): void { for (const a of this.list) this.rebuild(a); }

  private prompt(id: string, site: Site, prompt: string, use: () => boolean): void {
    G.interact?.add?.({ id, ...site, kind: 'after_event', group: 'happening', radius: 2.8, prompt, enabled: () => !G.story?.has('boss_active') && !G.trials?.current, onUse: use });
  }

  private clearPrompts(id: string): void {
    G.interact?.remove?.(markerId(id));
    for (let i = 0; i < 3; i++) G.interact?.remove?.(`${markerId(id)}_${i}`);
  }

  private remove(id: string): void {
    const i = this.list.findIndex((a) => a.id === id);
    if (i < 0) return;
    this.list.splice(i, 1);
    this.clearPrompts(id);
  }

  reset(): void { for (const a of [...this.list]) this.remove(a.id); }

  serialize(): unknown { return this.list.map((a) => ({ ...a, markers: undefined })); }

  deserialize(raw: unknown): void {
    this.reset();
    if (!Array.isArray(raw)) return;
    for (const a of raw.slice(0, Object.keys(LIFETIME).length).reverse()) {
      const id = a?.id === 'caravan_attack' && a.name === 'Evacuation Wagon' ? EVACUATION_WRECK : a?.id;
      if (!Object.hasOwn(LIFETIME, id) || typeof a.name !== 'string' || !Number.isFinite(a.site?.x) || !Number.isFinite(a.site?.z)) continue;
      if (!['saved', 'lost', 'ignored', 'resumed', 'rescued', 'evacuation', 'cleared', 'passed'].includes(a.outcome)) continue;
      if (!Number.isFinite(a.seconds) || a.seconds <= 0) continue;
      const next = this.add(id, a.name, { x: clamp(a.site.x), z: clamp(a.site.z) }, a.outcome, false, a.glass);
      next.seconds = Math.min(a.seconds, LIFETIME[id]);
      next.recovery = Math.floor(bounded(a.recovery, 0, 3));
      this.rebuild(next);
    }
  }
}

function bounded(n: unknown, min: number, max: number): number {
  return Math.min(max, Math.max(min, Number(n) || 0));
}
