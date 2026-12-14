// Collectibles: Signal Shards, Echo Tablets, Vistas and buried Caches. The world builder spawns
// pickups from `list()` and calls `collect(id)` on touch; vistas are also detected here by
// standing on them. Assigned to `G.collectibles`.

import { G } from '../core/g';
import { hashString } from '../core/math';
import { POI } from '../world/zone';
import type { CollectibleDef, CollectKind } from './types';
import { CACHE_LOOT, COLLECTIBLES, COLLECT_MILESTONES } from './content/collectibles';
import { TABLETS, type Tablet } from './content/lore';
import { addGold, emit, grantRewards, grantXp, inv, playerLevel, playerPos, toast } from './runtime';
import { cacheXp, shardXp, tabletXp, vistaXp } from './xp';

export interface CollectibleView extends CollectibleDef {
  found: boolean;
}

const KIND_LABEL: Record<CollectKind, string> = {
  shard: 'Signal Shard', tablet: 'Echo Tablet', vista: 'Vista', cache: 'Cache',
};

export interface VistaAnnotation { vista: string; name: string; x: number; z: number; clue: string }
const VISTA_ROUTES: Record<string, { to: string; clue: string }> = {
  vista_first_sight: { to: 'lastwater', clue: 'Follow the bright road down the gap to the well.' },
  vista_razor_crest: { to: 'threadneedle', clue: 'The low bank leads beneath Threadneedle. The straight fall is the faster line.' },
  vista_mirror: { to: 'spire_glass', clue: 'Black glass forks all turn toward the third spire.' },
  vista_pulpit: { to: 'mirror_pool', clue: 'Look for the three palms in the cut of the northern mesa.' },
  vista_farseer: { to: 'the_sink', clue: 'The dark hollow south of the road marks the first stair.' },
  vista_lastwater_rock: { to: 'the_hull', clue: 'The Bone Road’s northeast shoulder goes past a dry wreck.' },
  vista_skull_brow: { to: 'rib_walk', clue: 'The small ledges on the skull’s east side lead down between the ribs.' },
  vista_kite_perch: { to: 'spire_wormgrave', clue: 'Keep the three long ribs between you and the low ash.' },
};
const PHRASE = [
  { voice: 'Erg', tablets: [3, 4] },
  { voice: 'Marrow', tablets: [5, 6, 7] },
  { voice: 'Glass', tablets: [8, 10] },
  { voice: 'High', tablets: [2, 9, 11] },
  { voice: 'Heart', tablets: [12] },
];

export class Collectibles {
  private defs = new Map<string, CollectibleDef>();
  private found = new Set<string>();
  private milestones = new Set<string>();
  private timer = 0;
  private unsub: (() => void) | null = null;

  constructor(defs: CollectibleDef[] = COLLECTIBLES) {
    for (const d of defs) this.defs.set(d.id, d);
    // A vista on a POI also counts when the world reports the POI discovered.
    this.unsub = G.events?.on('world:discover', (p) => {
      for (const d of this.defs.values()) {
        if (d.kind === 'vista' && d.ref === p.poi && !d.minY && !d.minAbove) this.collect(d.id);
      }
    }) ?? null;
  }

  dispose(): void {
    this.unsub?.();
  }

  def(id: string): CollectibleDef | undefined {
    return this.defs.get(id);
  }

  /** Everything, with positions, for the world builder and the map. */
  list(kind?: CollectKind): CollectibleView[] {
    const out: CollectibleView[] = [];
    for (const d of this.defs.values()) if (!kind || d.kind === kind) out.push({ ...d, found: this.found.has(d.id) });
    return out;
  }

  isFound(id: string): boolean {
    return this.found.has(id);
  }

  counts(): Record<CollectKind, { have: number; total: number }> {
    const c = { shard: { have: 0, total: 0 }, tablet: { have: 0, total: 0 }, vista: { have: 0, total: 0 }, cache: { have: 0, total: 0 } };
    for (const d of this.defs.values()) {
      c[d.kind].total++;
      if (this.found.has(d.id)) c[d.kind].have++;
    }
    return c;
  }

  /** The lore text for a tablet collectible id (or its number). */
  tablet(idOrN: string | number): Tablet | undefined {
    const n = typeof idOrN === 'number' ? idOrN : Number(this.defs.get(idOrN)?.ref);
    return TABLETS.find((t) => t.n === n);
  }

  vistaRoutes(): VistaAnnotation[] {
    return Object.entries(VISTA_ROUTES).flatMap(([vista, key]) => {
      if (!this.found.has(vista)) return [];
      const p = POI[key.to];
      return [{ vista, name: p.name, x: p.x, z: p.z, clue: key.clue }];
    });
  }

  voices(): { voice: string; learned: boolean }[] {
    return PHRASE.map((n) => ({ voice: n.voice, learned: n.voice === 'Heart' ? !!G.story?.has('sleeper_defeated') : n.tablets.some((t) => this.found.has(`tablet_${String(t).padStart(2, '0')}`)) }));
  }

  playVoices(): boolean {
    const learned = this.voices();
    if (!learned.some((p) => p.learned)) return false;
    const pos = G.motor?.pos;
    if (!pos) return false;
    PHRASE.forEach((note, i) => {
      if (learned[i].learned) G.audio?.play(`voice_${note.voice.toLowerCase()}`, { x: pos.x, y: pos.y + 1.35, z: pos.z, delay: i * 0.75, vol: 0.75 });
    });
    emit('story:cue', { id: 'rubbing_voice_fragment', arg: learned.map((p) => p.learned ? p.voice : 'hollow').join(',') });
    toast(learned.map((p) => p.learned ? p.voice : '…').join('  ·  '), 'info');
    return true;
  }

  collect(id: string): boolean {
    if (G.trials?.current) return false;
    const d = this.defs.get(id);
    if (!d || this.found.has(id)) return false;
    this.found.add(id);
    // A max-level find can give neither XP nor loot. The map, journal
    // and learned Voices still need to survive an immediate page hide.
    G.rpg?.requestSave?.();
    const lvl = playerLevel();
    const src = `collect:${d.kind}`;
    switch (d.kind) {
      case 'shard': grantXp(shardXp(lvl), src); break;
      case 'tablet': {
        grantXp(tabletXp(lvl), src);
        const t = this.tablet(id);
        if (t) emit('ui:banner', { title: t.title, sub: `Echo Tablet ${t.n} of ${TABLETS.length}`, kind: 'discover' });
        break;
      }
      case 'vista':
        grantXp(vistaXp(lvl), src);
        emit('ui:banner', { title: d.name, sub: 'Vista', kind: 'discover' });
        emit('story:cue', { id: 'vista', arg: d.id });
        if (d.id === 'vista_pulpit') G.discovery?.reveal?.(POI.mirror_pool.x, POI.mirror_pool.z, 18);
        break;
      case 'cache': {
        const tier = d.tier ?? 1;
        const loot = CACHE_LOOT[tier];
        const h = hashString(d.id);
        const gold = loot.gold[0] + (h % (loot.gold[1] - loot.gold[0] + 1));
        const item = loot.items[h % loot.items.length];
        grantXp(cacheXp(tier, lvl), src);
        addGold(gold);
        inv.give(item, 1);
        toast(`${d.name}: ${gold} marks`, 'loot');
        break;
      }
    }
    const c = this.counts()[d.kind];
    G.story?.set(`collect:${d.kind}`, c.have);
    G.story?.set(`found:${d.id}`, true);
    emit('world:collect', { id: d.id, kind: d.kind, have: c.have, total: c.total });
    if (d.kind !== 'cache' && d.kind !== 'vista') toast(`${KIND_LABEL[d.kind]} ${c.have}/${c.total}`, 'info');
    for (const m of COLLECT_MILESTONES) {
      const key = `${m.kind}:${m.count}`;
      if (m.kind === d.kind && c.have >= m.count && !this.milestones.has(key)) {
        this.milestones.add(key);
        emit('ui:banner', { title: m.title, sub: `${KIND_LABEL[m.kind]}s ${c.have}/${c.total}`, kind: 'discover' });
        grantRewards(m.rewards, `milestone:${key}`);
      }
    }
    return true;
  }

  update(dt: number): void {
    this.timer -= dt;
    if (this.timer > 0) return;
    this.timer = 0.5;
    const p = playerPos();
    if (!p) return;
    for (const d of this.defs.values()) {
      if (d.kind !== 'vista' || this.found.has(d.id)) continue;
      if (Math.hypot(p.x - d.x, p.z - d.z) > 12) continue;
      if (d.minY !== undefined && p.y < d.minY) continue;
      if (d.minAbove !== undefined) {
        const ground = G.terrain?.heightAt?.(d.x, d.z);
        if (typeof ground !== 'number' || p.y - ground < d.minAbove) continue;
      }
      this.collect(d.id);
    }
  }

  serialize(): unknown {
    return { v: 1, found: [...this.found], milestones: [...this.milestones] };
  }

  deserialize(data: unknown): void {
    const d = data as { found?: unknown; milestones?: unknown } | null;
    this.found = new Set((Array.isArray(d?.found) ? d!.found : []).map(String).filter((id: string) => this.defs.has(id)));
    this.milestones = new Set((Array.isArray(d?.milestones) ? d!.milestones : []).map(String));
    const c = this.counts();
    for (const k of Object.keys(c) as CollectKind[]) G.story?.set(`collect:${k}`, c[k].have);
  }

  reset(): void {
    this.found.clear();
    this.milestones.clear();
  }
}
