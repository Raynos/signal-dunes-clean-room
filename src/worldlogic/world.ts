// Scripted world: registers every fixed interactable (quest objects, rest points, shop counters,
// the bounty board, dungeon hand-offs, found-quest triggers), and plays the world side of story
// cues and happenings (spire charging and ignition, quakes, the Glassfall seeds).

import { G } from '../core/g';
import { POI, PLAY_HALF } from '../world/zone';
import { saveGame } from '../rpg/save';
import { LOST_CAMELS } from '../mounts/data';
import type { Interactables, InteractDef } from './interact';
import type { QuestGate } from './questGate';
import type { Weather } from './weather';
import type { Discovery } from './discovery';
import {
  BOARD_SITE, DUNGEON_SITES, FOUND_SITES, QUEST_SITES, REST_SITES, SHOP_SITES, type SiteDef,
} from './sites';
import { NPC } from '../world/cast';
import { groundY, hasItem, settle } from './util';

const SPIRE_IDS = ['spire_erg', 'spire_wormgrave', 'spire_glass', 'spire_redwall'];

interface Seed {
  id: string;
  x: number;
  z: number;
  at: number;
  live: boolean;
}

export class WorldScript {
  /** The happening running now, for props (roadblock, glass seeds, smoke). */
  happening: { id: string; x: number; z: number } | null = null;
  private seeds: Seed[] = [];
  private seedT = 0;
  private chargeT = 0;
  private charging: string | null = null;
  private offs: (() => void)[] = [];

  constructor(
    private interact: Interactables,
    private gate: QuestGate,
    private weather: Weather,
    private discovery: Discovery,
  ) {
    this.registerAll();
    const ev = G.events;
    if (!ev) return;
    this.offs.push(ev.on('story:cue', (p) => this.onCue(p.id, p.arg)));
    this.offs.push(ev.on('world:spire', (p) => this.onSpire(p.id, p.lit)));
    this.offs.push(ev.on('world:happening', (p) => this.onHappening(p.id, p.phase)));
  }

  dispose(): void {
    for (const f of this.offs) f();
    this.offs.length = 0;
  }

  // -------------------------------------------------------------------------------------------
  // Registration
  // -------------------------------------------------------------------------------------------

  private site(s: SiteDef, extra: Partial<InteractDef> = {}): void {
    let x = s.x, z = s.z;
    if (s.settle) {
      const p = settle(x, z, s.settle);
      x = p.x;
      z = p.z;
    }
    const gate = this.gate;
    const id = s.id;
    const item = s.item;
    const starts = s.starts;
    const gated = s.gate !== 'none';
    const enabled = extra.enabled ?? (starts
      ? () => !!G.quests?.canStart?.(starts)
      : gated
        ? (item ? () => gate.wants(id) && hasItem(item) : () => gate.wants(id))
        : undefined);
    this.interact.add({
      id, kind: s.kind, x, z, y: s.y, radius: s.r ?? 2.4, prompt: s.prompt, group: gated ? 'quest' : 'world',
      enabled,
      onUse: extra.onUse ?? (() => this.onUseSite(s, x, z)),
    });
  }

  private registerAll(): void {
    for (const s of QUEST_SITES) this.site(s);
    for (const s of FOUND_SITES) this.site(s);
    for (const s of REST_SITES) this.site(s, { onUse: () => this.rest(s) });
    for (const s of DUNGEON_SITES) {
      if (s.kind === 'dungeon_enter') {
        this.site(s, {
          enabled: () => !!G.story?.has?.('sink_open'),
          onUse: () => { G.dungeon?.enter?.(); },
        });
      } else this.site(s, { onUse: () => { G.dungeon?.exit?.(); } });
    }
    this.site(BOARD_SITE, { onUse: () => { G.dialog?.start?.('board'); } });
    // Counters stand at the vendor's right hand, so facing picks between counter and vendor.
    for (const sh of SHOP_SITES) {
      const n = NPC[sh.npc];
      if (!n) continue;
      const rx = Math.cos(n.yaw), rz = -Math.sin(n.yaw);
      const fx = -Math.sin(n.yaw), fz = -Math.cos(n.yaw);
      const shop = sh.shop;
      this.interact.add({
        id: `shop_${shop}`, kind: 'shop', group: 'world', x: n.x + rx * 1.8 + fx * 0.8, z: n.z + rz * 1.8 + fz * 0.8, radius: 2.2,
        prompt: `Trade: ${sh.name}`,
        onUse: () => { G.events?.emit('shop:open', { shop }); },
      });
    }
    // Imra's lost camels are found through the mount system; stand-ins only when it is missing.
    if (!G.camels) {
      for (const l of LOST_CAMELS) this.site({ id: l.id, kind: 'camel', prompt: `Calm ${l.name}`, x: l.x, z: l.z, r: 3 });
    }
  }

  private onUseSite(s: SiteDef, x: number, z: number): boolean {
    if (s.setFlag) G.story?.set?.(s.setFlag, true);
    const y = s.y ?? groundY(x, z);
    const fx = (kind: string, scale = 1, dy = 1) => G.events?.emit('fx:spawn', { kind, x, y: y + dy, z, scale });
    switch (s.kind) {
      case 'spire': fx('signal', 2, 3); break;
      case 'spire_conductor': fx('spark', 1.5, 1.2); break;
      case 'take': case 'cut': case 'harvest': fx('pickup', 1, 0.6); break;
      case 'burn': fx('ember', 2, 2); fx('explosion', 0.6, 1); break;
      case 'caller': fx('dust_ring', 1.5, 0.1); G.events?.emit('camera:shake', { amount: 0.15, duration: 0.5 }); break;
      case 'chime': fx('signal', 0.6, 1.2); break;
      case 'cache': fx('pickup', 1.2, 0.5); break;
      case 'gate': fx('stone_chips', 1, 1.2); break;
      default: break;
    }
    return true;
  }

  /** Rest: full health and waterskin, save, and (via world:interact kind) the respawn point. */
  rest(s: SiteDef): boolean {
    const r = G.rpg;
    if (r) {
      if (typeof r.setHp === 'function') r.setHp(r.maxHp);
      r.refillWaterskin?.();
      G.events?.emit('rpg:stats', {});
    }
    G.events?.emit('ui:toast', { text: 'You rest a while. Water and wounds seen to. The game is saved.', kind: 'info' });
    G.events?.emit('fx:spawn', { kind: 'heal', x: s.x, y: groundY(s.x, s.z) + 1, z: s.z });
    // Save after the respawn point moves (world:interact is emitted after onUse returns).
    queueMicrotask(() => { try { saveGame(); } catch { /* storage may be missing */ } });
    return true;
  }

  // -------------------------------------------------------------------------------------------
  // Story cues
  // -------------------------------------------------------------------------------------------

  private poiFx(poi: string, kind: string, scale: number, dy = 2): void {
    const p = POI[poi];
    if (p) G.events?.emit('fx:spawn', { kind, x: p.x, y: groundY(p.x, p.z) + dy, z: p.z, scale });
  }

  private shake(amount: number, duration: number): void {
    G.events?.emit('camera:shake', { amount, duration });
  }

  private onCue(id: string, arg?: string): void {
    if (id.startsWith('spire_charge:')) {
      this.charging = id.slice('spire_charge:'.length);
      this.chargeT = 0;
      this.poiFx(this.charging, 'signal', 1.5, 4);
      return;
    }
    switch (id) {
      case 'watchpost_view':
        // Four dark needles on the horizon: they go on the map.
        for (const s of SPIRE_IDS) { const p = POI[s]; if (p) this.discovery.reveal(p.x, p.z, 30); }
        break;
      case 'first_sight': {
        const p = POI.first_sight;
        this.discovery.reveal(p.x, p.z - 60, 150);
        break;
      }
      case 'lightning_strike': {
        const p = POI[arg ?? 'spire_glass'] ?? POI.spire_glass;
        this.weather.strike(p.x, p.z, true);
        this.shake(0.6, 0.8);
        break;
      }
      case 'four_voices':
        for (const s of SPIRE_IDS) this.poiFx(s, 'signal', 3, 20);
        this.shake(0.3, 1.5);
        break;
      case 'sink_opens':
        this.poiFx('the_sink', 'sand_burst', 4, 0);
        this.poiFx('the_sink', 'dust_ring', 4, 0);
        this.shake(0.5, 2.5);
        break;
      case 'undercroft_quake':
        this.shake(0.7, 4);
        break;
      case 'sleeper_wakes':
        this.shake(1, 5);
        this.poiFx('the_sleeper', 'sand_burst', 8, 0);
        break;
      case 'mountain_breath':
        this.shake(0.35, 3);
        this.poiFx('listeners', 'signal', 1.5, 2);
        break;
      case 'banner_burns': {
        const s = QUEST_SITES.find((q) => q.id === 'kestrel_banner')!;
        G.events?.emit('fx:spawn', { kind: 'ember', x: s.x, y: groundY(s.x, s.z) + 4, z: s.z, scale: 3 });
        break;
      }
      case 'pulpit_gate_open':
        G.story?.set?.('pulpit_gate_open', true);
        break;
      default:
        break;
    }
  }

  private onSpire(id: string, lit: boolean): void {
    if (!lit) return;
    if (this.charging === id) this.charging = null;
    this.poiFx(id, 'signal', 4, 6);
    this.poiFx(id, 'shock', 2, 0);
    this.shake(0.45, 1.2);
    const p = POI[id];
    if (p) this.discovery.reveal(p.x, p.z, 60);
  }

  // -------------------------------------------------------------------------------------------
  // Happenings
  // -------------------------------------------------------------------------------------------

  private onHappening(id: string, phase: 'start' | 'end' | 'fail'): void {
    if (phase === 'start') {
      const a = G.happenings?.active;
      const site = a?.site ?? (G.motor ? { x: G.motor.pos.x, z: G.motor.pos.z } : { x: 0, z: 0 });
      this.happening = { id, x: site.x, z: site.z };
      if (id === 'glassfall') this.startGlassfall(site.x, site.z);
    } else {
      this.happening = null;
      if (id === 'glassfall') this.endGlassfall();
    }
  }

  /** Lightning seeds glass on the salt around the site, one strike at a time. */
  private startGlassfall(x: number, z: number): void {
    this.endGlassfall();
    this.weather.strikeSite = { x, z };
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const r = 10 + Math.random() * 18;
      let sx = Math.max(-PLAY_HALF + 4, Math.min(PLAY_HALF - 4, x + Math.sin(a) * r));
      let sz = Math.max(-PLAY_HALF + 4, Math.min(PLAY_HALF - 4, z + Math.cos(a) * r));
      const p = settle(sx, sz, 10, 0.35);
      sx = p.x;
      sz = p.z;
      this.seeds.push({ id: `glassfall_seed_${i + 1}`, x: sx, z: sz, at: 2 + i * 4.5, live: false });
    }
    this.seedT = 0;
  }

  private endGlassfall(): void {
    for (const s of this.seeds) this.interact.remove(s.id);
    this.seeds.length = 0;
    this.weather.strikeSite = null;
  }

  update(dt: number): void {
    if (this.seeds.length) {
      this.seedT += dt;
      for (const s of this.seeds) {
        if (s.live || this.seedT < s.at) continue;
        s.live = true;
        this.weather.strike(s.x, s.z, false);
        G.events?.emit('fx:spawn', { kind: 'glass_shards', x: s.x, y: groundY(s.x, s.z) + 0.5, z: s.z, scale: 1.4 });
        const sid = s.id;
        this.interact.add({
          id: sid, kind: 'harvest', group: 'happening', x: s.x, z: s.z, radius: 2.4, prompt: 'Harvest the lightning-glass',
          enabled: () => this.gate.wants(sid), once: true,
          onUse: () => { G.events?.emit('fx:spawn', { kind: 'glass_shards', x: s.x, y: groundY(s.x, s.z) + 0.5, z: s.z }); },
        });
      }
    }
    // The Marrow Spire hums while it is held.
    if (this.charging) {
      this.chargeT += dt;
      if (this.chargeT >= 2.5) {
        this.chargeT = 0;
        this.poiFx(this.charging, 'signal', 1.2, 3 + Math.random() * 12);
      }
    }
  }

  /** Glassfall seeds currently on the ground (props agent / tests). */
  get glassSeeds(): readonly Seed[] {
    return this.seeds;
  }
}
