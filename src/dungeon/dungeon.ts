// THE UNDERCROFT runtime: static colliders from the layout, entering / leaving through the Sink
// (fade → teleport), rooms (quest-spawned or self-spawned groups), doors, the three chime chords,
// chests, the hidden vault, traps, checkpoints / kill plane, the Cantor's duel and save state.
//
// The quest (main_08_undercroft) drives spawns, chord order and door cues while it is active;
// outside the quest (replays, tests) the same rules run locally.

import * as THREE from 'three';
import { G } from '../core/g';
import { SLEEPER } from '../world/zone';
import { Actor } from '../entities/actor';
import { GROUPS_STATIC } from '../core/physics';
import { mulberry32 } from '../core/math';
import { trashHit } from '../rpg/enemyStats';
import { rollCache } from '../rpg/loot';
import { registerSave, requestSave } from '../rpg/save';
import { Cantor } from '../boss/cantor';
import { registerCantor } from '../boss/index';
import { HazardField } from '../boss/hazards';
import { P, fx, shakeAt, snapPlayer, telegraph } from '../boss/util';
import { UndercroftSignals } from './signals';
import { UNDERCROFT_LAYOUT, roomAt, type DoorSlot, type Room, type Shape, type TrapDef, type UndercroftLayout } from './layout';

const QUEST = 'main_08_undercroft';
const ESCAPE_QUEST = 'main_09_mountain_walks';
/** Quest steps whose completion clears / opens a room (for loads mid-quest). */
const ROOM_KILL_STEP: Record<string, string> = { hall: 'hall', stair: 'stair', loft: 'loft' };
const CHORD_STEP = ['chord1', 'chord2', 'chord3'];
const CHORD_ORDER: string[][] = [
  ['erg', 'marrow', 'glass', 'high'],
  ['high', 'glass', 'marrow', 'erg'],
  ['erg', 'marrow', 'glass', 'high', 'fifth'],
];
const CHORD_ROOM = ['hall', 'stair', 'loft'];
type CantorPhase = 1 | 2 | 3;
type Footing = { x: number; y: number; z: number; yaw: number };

export interface UndercroftState {
  doors: Record<string, boolean>;
  cleared: Record<string, boolean>;
  spawned: Record<string, boolean>;
  chests: Record<string, boolean>;
  chords: [boolean, boolean, boolean];
  cantorDead: boolean;
  cantorPhase: CantorPhase;
  visited: Record<string, boolean>;
}

const fresh = (): UndercroftState => ({
  doors: { door1: false, door2: false, door3: false, secret: false },
  cleared: {}, spawned: {}, chests: {}, chords: [false, false, false], cantorDead: false, cantorPhase: 1, visited: {},
});

/** Stand-in attacker for traps (hazards need an Actor). */
class UndercroftTraps extends Actor {
  kind = 'trap';
  constructor() {
    super();
    this.name = 'The Undercroft';
    this.level = 12;
    this.targetable = false;
  }
  update(): void {}
}

interface TrapRt {
  def: TrapDef;
  t: number;
  /** collapse: 0 intact, 1 shaking, 2 down. */
  st: number;
  col: any;
}

interface LocalInteract {
  id: string; kind: string; x: number; y: number; z: number; radius: number; prompt: string;
  enabled: () => boolean; onUse?: () => void | boolean;
}

const _v = new THREE.Vector3();

export class Undercroft {
  readonly layout: UndercroftLayout = UNDERCROFT_LAYOUT;
  state: UndercroftState = fresh();
  readonly signals = new UndercroftSignals(this.layout);
  get silence(): boolean { return this.signals.silence; }
  private cantorMemory = false;
  private loftReturn = false;
  private readonly memoryChords = [true, true, true];
  inside = false;
  room: Room | null = null;
  /** Chord strikes so far (local mode) per chord. */
  readonly chordProgress = [0, 0, 0];
  cantor: Cantor | null = null;
  readonly hazards = new HazardField();
  checkpoint: { x: number; y: number; z: number; yaw: number };
  /** 0..1 underground blend (atmosphere). */
  under = 0;
  /** Seconds the current transition has run; null = none. */
  private trans: { to: 'in' | 'out'; t: number; done: boolean; returnTo?: Footing } | null = null;
  private readonly trapActor = new UndercroftTraps();
  private readonly colliders = new Map<string, any>();
  private readonly doorCols = new Map<string, any>();
  private readonly traps: TrapRt[] = [];
  private readonly seenAlive: Record<string, boolean> = {};
  private readonly local: LocalInteract[] = [];
  private localPrompt: LocalInteract | null = null;
  private diedInside = false;
  private diedInFight = false;
  private surfaceSpot: { x: number; y: number; z: number; yaw: number } | null = null;
  private rng = mulberry32(0x0c0f);
  private built = false;
  private registered = false;
  private regCheckT = 0;
  private unsub: (() => void)[] = [];
  /** Telemetry for tests. */
  readonly log = { enters: 0, exits: 0, respawns: 0, killPlane: 0, chests: [] as string[], wrongNotes: 0, trapHits: 0 };

  constructor() {
    const e = this.layout.points.entry;
    this.checkpoint = { x: e.x, y: e.y, z: e.z, yaw: e.yaw };
  }

  // -------------------------------------------------------------------------------------------
  // Boot
  // -------------------------------------------------------------------------------------------

  init(): void {
    this.buildColliders();
    for (const t of this.layout.traps) this.traps.push({ def: t, t: 0, st: 0, col: null });
    const plate = this.traps.find((t) => t.def.kind === 'collapse');
    if (plate) plate.col = this.addBox(`trap_${plate.def.id}`, plate.def.x, plate.def.y - 0.5, plate.def.z, plate.def.hx ?? 2, 0.5, plate.def.hz ?? 2, 0, 0);
    this.registerInteracts();
    const ev = G.events;
    if (ev) {
      this.unsub.push(ev.on('story:cue', (c) => this.onCue(c.id, c.arg)));
      this.unsub.push(ev.on('world:interact', (e) => this.onInteract(e.id)));
      this.unsub.push(ev.on('player:died', () => this.onPlayerDied()));
      this.unsub.push(ev.on('player:respawn', () => this.onPlayerRespawn()));
      this.unsub.push(ev.on('actor:spawned', (e) => this.onSpawned(e.actor as unknown as Actor)));
      this.unsub.push(ev.on('boss:phase', ({ phase }) => this.saveCantorPhase(phase)));
    }
    try {
      registerSave('undercroft', {
        save: () => ({ ...this.state, reading: this.signals.serialize() }),
        load: (d: any) => this.load(d),
        reset: () => this.load(null),
      });
    } catch (err) {
      console.warn('[dungeon] save hook failed', err);
    }
    this.syncDoors();
  }

  dispose(): void {
    for (const u of this.unsub) u();
    this.unsub.length = 0;
  }

  private load(d: (Partial<UndercroftState> & { reading?: unknown }) | null): void {
    const s = fresh();
    if (d) {
      Object.assign(s.doors, d.doors ?? {});
      Object.assign(s.cleared, d.cleared ?? {});
      Object.assign(s.spawned, d.spawned ?? {});
      Object.assign(s.chests, d.chests ?? {});
      Object.assign(s.visited, d.visited ?? {});
      if (Array.isArray(d.chords)) s.chords = [!!d.chords[0], !!d.chords[1], !!d.chords[2]];
      s.cantorDead = !!d.cantorDead;
      if (!s.cantorDead && (d.cantorPhase === 2 || d.cantorPhase === 3)) s.cantorPhase = d.cantorPhase;
    }
    if (this.cantor) { this.cantor.remove = true; this.cantor = null; registerCantor(null); }
    this.cantorMemory = false;
    this.loftReturn = false;
    this.trans = null;
    this.setInside(false);
    this.hazards.clear();
    this.checkpoint = { ...this.layout.points.entry };
    this.state = s;
    for (const key of Object.keys(this.seenAlive)) delete this.seenAlive[key];
    this.signals.load(d?.reading);
    this.signals.counterweight.set(s.chords.filter(Boolean).length);
    this.syncDoors();
  }

  private addBox(id: string, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, yaw: number, pitch: number): any {
    const R = G.RAPIER, W = G.physics;
    if (!R || !W) return null;
    try {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
      const desc = R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
        .setCollisionGroups(GROUPS_STATIC);
      const c = W.createCollider(desc);
      this.colliders.set(id, c);
      return c;
    } catch (err) {
      console.warn('[dungeon] collider failed', id, err);
      return null;
    }
  }

  private buildColliders(): void {
    if (this.built) return;
    this.built = true;
    const R = G.RAPIER, W = G.physics;
    for (const s of this.layout.shapes as Shape[]) {
      if (!s.solid) continue;
      if (s.kind === 'box') this.addBox(s.id, s.cx, s.cy, s.cz, s.hx, s.hy, s.hz, s.yaw, s.pitch);
      else if (R && W) {
        try {
          const c = W.createCollider(R.ColliderDesc.cylinder(s.hh, s.r).setTranslation(s.cx, s.cy, s.cz).setCollisionGroups(GROUPS_STATIC));
          this.colliders.set(s.id, c);
        } catch (err) {
          console.warn('[dungeon] collider failed', s.id, err);
        }
      }
    }
    for (const d of this.layout.doors) {
      const along = d.yaw === 0;
      const c = this.addBox(`door_${d.id}`, d.x, d.y + d.h / 2, d.z, along ? d.w / 2 : d.thick / 2, d.h / 2, along ? d.thick / 2 : d.w / 2, 0, 0);
      this.doorCols.set(d.id, c);
    }
  }

  private syncDoors(): void {
    for (const d of this.layout.doors) {
      const c = this.doorCols.get(d.id);
      const open = this.doorOpen(d);
      try { c?.setEnabled(!open); } catch { /* ignore */ }
    }
  }

  doorOpen(d: DoorSlot | string): boolean {
    const id = typeof d === 'string' ? d : d.id;
    if (id === 'supply') return this.state.cantorDead && !this.cantorMemory;
    if (id === 'door3') {
      if (this.cantor?.engaged) return false;
      if (this.loftReturn) return true;
    }
    return !!this.state.doors[id];
  }

  // -------------------------------------------------------------------------------------------
  // Quest / story
  // -------------------------------------------------------------------------------------------

  questActive(): boolean {
    return !!G.quests?.isActive?.(QUEST);
  }

  private questDone(): boolean {
    return !!G.quests?.isDone?.(QUEST);
  }

  /** Quest is at or past this step id. */
  private questPast(stepId: string, strictly = true): boolean {
    const q = G.quests;
    if (!q) return false;
    if (q.isDone?.(QUEST)) return true;
    if (!q.isActive?.(QUEST)) return false;
    const cur = q.stepIndex(QUEST), at = q.stepIndexOf(QUEST, stepId);
    if (at < 0) return false;
    return strictly ? cur > at : cur >= at;
  }

  private onCue(id: string, arg?: string): void {
    if (id === 'uc_wrong_note') { this.log.wrongNotes++; this.signals.wrong(arg); }
    if (id === 'uc_fifth_silence') this.signals.holdSilence();
    if (id === 'uc_door' && arg) {
      const n = Number(arg);
      if (n >= 1 && n <= 3) {
        this.state.chords[n - 1] = true;
        this.state.doors[`door${n}`] = true;
        this.syncDoors();
        fx('signal', this.layout.doors[n - 1].x, this.layout.doors[n - 1].y + 2, this.layout.doors[n - 1].z, 2);
      }
    }
  }

  private onInteract(id: string): void {
    if (id.startsWith('uc_chime_')) this.strikeChime(id);
    else if (id.startsWith('uc_chest_')) this.openChest(id);
    else if (id === 'uc_secret_wall') this.openSecret();
  }

  private strikeChime(id: string): void {
    const m = /^uc_chime_(\d)_(\w+)$/.exec(id);
    if (!m) return;
    const n = Number(m[1]) - 1;
    const voice = m[2];
    this.signals.strike(id);
    if (this.state.chords[n]) return;
    // The quest checks order itself while it is on this chord step.
    if (this.questActive() && G.quests.currentStep?.(QUEST)?.id === CHORD_STEP[n]) return;
    if (this.questActive()) return;
    const order = CHORD_ORDER[n];
    if (order[this.chordProgress[n]] === voice) {
      this.chordProgress[n]++;
      if (this.chordProgress[n] >= order.length) {
        if (n === 2) G.events?.emit('story:cue', { id: 'uc_fifth_silence' });
        G.events?.emit('story:cue', { id: 'uc_door', arg: String(n + 1) });
      }
    } else {
      this.chordProgress[n] = order[0] === voice ? 1 : 0;
      G.events?.emit('story:cue', { id: 'uc_wrong_note', arg: id });
    }
  }

  private openChest(id: string): void {
    if (this.state.chests[id]) return;
    const def = this.layout.chests.find((c) => c.id === id);
    if (!def) return;
    this.state.chests[id] = true;
    this.log.chests.push(id);
    const rpg = G.rpg;
    const lvl = Math.max(12, rpg?.level ?? 12);
    const roll = rollCache(def.tier, this.rng, lvl, rpg?.stats?.goldFind ?? 1);
    const items = roll.drops.map((d) => ({ id: d.itemId, n: d.count }));
    for (const g of def.guaranteed) if (!items.some((i) => i.id === g)) items.push({ id: g, n: 1 });
    const pk = G.pickups;
    items.forEach((it, i) => {
      if (pk?.drop) pk.drop(it.id, it.n, def.x + Math.sin(i * 2.4) * 0.8 + 1.2, def.y + 0.6, def.z + Math.cos(i * 2.4) * 0.8);
      else rpg?.addItem?.(it.id, it.n);
    });
    if (roll.coin > 0) {
      if (pk?.drop) pk.drop('gold', roll.coin, def.x + 1.2, def.y + 0.6, def.z);
      else rpg?.addGold?.(roll.coin);
    }
    fx('signal', def.x, def.y + 1, def.z, 1.2);
    G.events?.emit('ui:toast', { text: def.tier === 'reliquary' ? 'The reliquary opens.' : 'A forgotten vault.', kind: 'loot' });
  }

  private openSecret(): void {
    if (this.state.doors.secret) return;
    this.state.doors.secret = true;
    this.syncDoors();
    const p = this.layout.points.secret_wall;
    fx('stone_chips', p.x, p.y + 2, p.z, 2);
    shakeAt(0.3, p.x, p.z, 20);
    G.events?.emit('ui:toast', { text: 'The wall was hollow.', kind: 'info' });
  }

  // -------------------------------------------------------------------------------------------
  // Interactables (G.interact when present; a local picker otherwise)
  // -------------------------------------------------------------------------------------------

  private registerInteracts(): void {
    const L = this.layout;
    const pts = L.points;
    const add = (d: LocalInteract) => this.local.push(d);
    add({ id: 'uc_exit', kind: 'dungeon_exit', x: pts.exit_rope.x, y: pts.exit_rope.y, z: pts.exit_rope.z, radius: 3, prompt: 'Climb the rope to the surface', enabled: () => this.inside, onUse: () => { this.exit(); } });
    add({ id: 'uc_shortcut', kind: 'dungeon_exit', x: pts.exit_shortcut.x, y: pts.exit_shortcut.y, z: pts.exit_shortcut.z, radius: 3, prompt: 'Climb the keeper’s supply rope', enabled: () => this.state.cantorDead && !this.cantorMemory, onUse: () => { this.exit(); } });
    for (const [i, id] of ['hall', 'stair', 'loft'].entries()) {
      const p = pts[`clue_${id}`];
      add({ ...p, kind: 'read', radius: 2.8, prompt: ['Read the frieze and replay the Voices', 'Watch the echo climb in reverse', 'Read the five sockets'][i],
        enabled: () => this.state.cleared[id] && !this.cantorMemory, onUse: () => this.signals.replay(i + 1),
      });
    }
    add({ ...pts.supply_bed, kind: 'read', radius: 2, prompt: 'Read the keeper’s last mark',
      enabled: () => this.state.cantorDead && !this.cantorMemory,
      onUse: () => { G.events?.emit('ui:toast', { text: 'The bowl under the pillow is full of fine blue dust. The rope has been replaced many times.', kind: 'info' }); return true; },
    });
    for (const c of L.chests) add({ id: c.id, kind: 'chest', x: c.x, y: c.y, z: c.z, radius: 2.4, prompt: 'Open the chest', enabled: () => !this.cantorMemory && !this.state.chests[c.id] });
    const sw = pts.secret_wall;
    add({ id: 'uc_secret_wall', kind: 'secret', x: sw.x, y: sw.y, z: sw.z, radius: 2.6, prompt: 'Knock on the hollow wall', enabled: () => !this.state.doors.secret });
    for (const ch of L.chimes) {
      const n = ch.chord - 1;
      add({
        id: ch.id, kind: 'chime', x: ch.x, y: ch.y, z: ch.z, radius: 1.7,
        prompt: ch.voice === 'fifth' ? 'Strike the empty socket' : `Strike the ${ch.voice[0].toUpperCase()}${ch.voice.slice(1)} chime`,
        enabled: () => this.chimeEnabled(n),
      });
    }
    this.registerWorld();
  }

  /** (Re-)install our entries in G.interact (upsert by id; worldlogic may register after us). */
  private registerWorld(): void {
    const ia = G.interact;
    if (!ia?.add) return;
    const pts = this.layout.points;
    this.registered = true;
    for (const d of this.local) {
      const prev = ia.get?.(d.id);
      ia.add({
        id: d.id, kind: d.kind, x: d.x, y: d.y, z: d.z, radius: d.radius, prompt: d.prompt, enabled: d.enabled,
        // Keep an owner's handler (worldlogic) when it already registered this id.
        ...(d.onUse && !prev?.onUse ? { onUse: d.onUse } : {}),
        group: 'dungeon',
      });
    }
    // Worldlogic's uc_exit points at a different spot: ours replaces it (same id, upsert).
    ia.add({ id: 'uc_exit', kind: 'dungeon_exit', x: pts.exit_rope.x, y: pts.exit_rope.y, z: pts.exit_rope.z, radius: 3, prompt: 'Climb the rope to the surface', enabled: () => this.inside, onUse: () => { this.exit(); }, group: 'dungeon' });
  }

  chimeEnabled(n: number): boolean {
    if (this.state.chords[n]) return false;
    if (!this.state.cleared[CHORD_ROOM[n]]) return false;
    if (this.questActive()) return this.questPast(CHORD_STEP[n], false);
    return true;
  }

  /** Fallback picker when the world interact registry is absent (tests, minimal boots). */
  private localInteract(): void {
    if (G.interact) return;
    const sink = this.sinkEnterable() ? 1 : 0;
    let best: LocalInteract | null = null, bd = 1e9;
    if (P.has) {
      for (const d of this.local) {
        const dx = d.x - P.x, dz = d.z - P.z;
        const dist = Math.hypot(dx, dz);
        if (dist > d.radius || Math.abs(P.y - d.y) > 2.6) continue;
        if (!d.enabled()) continue;
        if (dist < bd) { bd = dist; best = d; }
      }
      const e = this.layout.points;
      void e;
    }
    if (best !== this.localPrompt) {
      this.localPrompt = best;
      G.events?.emit('ui:prompt', { text: best ? best.prompt : null, action: 'interact' });
    }
    const inp = G.input;
    if (best && inp?.pressed?.('interact')) {
      inp.consume?.('interact');
      const ok = best.onUse ? best.onUse() : true;
      if (ok !== false) G.events?.emit('world:interact', { id: best.id, kind: best.kind });
    }
    void sink;
  }

  sinkEnterable(): boolean {
    const st = G.story;
    return !!(st?.has?.('sink_open') || this.questActive() || this.questDone());
  }

  // -------------------------------------------------------------------------------------------
  // Enter / exit
  // -------------------------------------------------------------------------------------------

  /** Climb down into the Sink (fade → teleport to the landing). `force` skips the story gate. */
  enter(force = false): boolean {
    if (this.trans || this.inside) return false;
    if (!force && !this.sinkEnterable()) return false;
    this.trans = { to: 'in', t: 0, done: false };
    G.events?.emit('ui:fade', { to: 1, dur: 0.45 });
    return true;
  }

  private carryingHeartToSurface(): boolean {
    return G.quests?.currentStep?.(ESCAPE_QUEST)?.id === 'climb_out';
  }

  /** A marked return line starts on reached, settled stone after a Continue. */
  resumePoint(): Footing | null {
    if (this.cantorMemory || this.inside || !this.sinkEnterable()) return null;
    if (this.state.cantorDead) {
      const { supply_door, exit_shortcut, heart } = this.layout.points;
      // Return to the actual reached floor. Leave the supply room clear of its bench and rope.
      if (this.carryingHeartToSurface()) return { x: supply_door.x - 4, y: exit_shortcut.y, z: exit_shortcut.z, yaw: exit_shortcut.yaw };
      return { x: heart.x, y: heart.y, z: heart.z + 2.7, yaw: heart.yaw + Math.PI };
    }
    if (this.state.cantorPhase > 1 && !this.state.cantorDead) {
      const r = this.layout.ramps.find((r) => r.id === 'ramp_flight2')!;
      return { x: r.x0 + 2.4, y: r.y0, z: r.z0, yaw: Math.PI / 2 };
    }
    const room = ['loft', 'stair', 'hall'].find((id) => this.state.visited[id] && this.state.cleared[id]);
    return room ? this.layout.rooms.find((r) => r.id === room)?.checkpoint ?? null : null;
  }

  resume(): boolean {
    const destination = this.resumePoint();
    if (!destination || !this.enter()) return false;
    if (this.trans) this.trans.returnTo = destination;
    return true;
  }

  /** Back up to the Sink rim. */
  exit(): boolean {
    if (this.trans || !this.inside) return false;
    this.trans = { to: 'out', t: 0, done: false };
    G.events?.emit('ui:fade', { to: 1, dur: 0.45 });
    return true;
  }

  private updateTransition(dt: number): void {
    const tr = this.trans;
    if (!tr) return;
    tr.t += dt;
    if (!tr.done && tr.t >= 0.5) {
      tr.done = true;
      const m = G.motor;
      if (tr.to === 'in') {
        const e = tr.returnTo ?? this.layout.points.entry;
        m?.teleport?.(e.x, e.y + 0.1, e.z, e.yaw);
        this.setInside(true);
        this.log.enters++;
        this.checkpoint = { x: e.x, y: e.y, z: e.z, yaw: e.yaw };
      } else {
        const s = this.surface();
        // Give the first view out of the supply passage to the mountain.
        // Turn once, under the rope fade, while the player has no reference
        // to the surface. Every look from that first frame belongs to them.
        const emerging=this.carryingHeartToSurface();
        const dx=SLEEPER.x-s.x,dz=SLEEPER.z-s.z;
        const yaw=emerging?Math.atan2(-dx,-dz):s.yaw;
        m?.teleport?.(s.x, s.y + 0.2, s.z, yaw);
        if(emerging){
          const angle=Math.atan2(SLEEPER.peakY*.48-s.y-1.6,Math.hypot(dx,dz));
          G.cam?.snap?.(yaw+.045,angle);
        }
        this.setInside(false);
        this.log.exits++;
        if (emerging) G.story?.set?.('undercroft_escaped_with_heart');
      }
      G.events?.emit('ui:fade', { to: 0, dur: 0.7 });
    }
    if (tr.t >= 1.3) this.trans = null;
  }

  /** A rim spot above the Sink's floor (ch9 wants you back above y -20 within 26 m). */
  surface(): { x: number; y: number; z: number; yaw: number } {
    if (this.surfaceSpot) return this.surfaceSpot;
    const s0 = this.layout.surface;
    const tr = G.terrain;
    let best = { x: s0.x, y: tr ? tr.heightAt(s0.x, s0.z) : -20, z: s0.z, yaw: s0.yaw };
    if (tr) {
      const cx = this.layout.points.entry.x, cz = 96;
      let bs = -1e9;
      for (let r = 12; r <= 22; r += 2) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
          const x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
          const h = tr.heightAt(x, z);
          const slope = tr.slopeAt ? tr.slopeAt(x, z) : 0;
          if (h < -18 || slope > 0.55) continue;
          const sc = -r - slope * 10 + (z > cz ? 3 : 0);
          if (sc > bs) { bs = sc; best = { x, y: h, z, yaw: Math.atan2(-(x - cx), -(z - cz)) + Math.PI }; }
        }
      }
    }
    this.surfaceSpot = best;
    return best;
  }

  private setInside(v: boolean): void {
    if (this.inside === v) return;
    this.inside = v;
    try { G.spawner?.setSuppressed?.(v); } catch { /* ignore */ }
    if (!v) {
      this.room = null;
      if (this.loftReturn) {
        this.loftReturn = false;
        this.syncDoors();
      }
      this.hazards.clear();
    }
  }

  // -------------------------------------------------------------------------------------------
  // Frame
  // -------------------------------------------------------------------------------------------

  update(dt: number): void {
    if (!(dt > 0)) return;
    snapPlayer();
    this.updateTransition(dt);
    // Inside test (also catches scripted teleports in/out).
    const B = this.layout.bounds;
    const inBox = P.has && P.x > B.min.x - 2 && P.x < B.max.x + 2 && P.z > B.min.z - 2 && P.z < B.max.z + 2 && P.y < -25.5 && P.y > B.min.y - 40;
    if (!this.trans) this.setInside(inBox);
    this.under += ((this.inside ? 1 : 0) - this.under) * (1 - Math.exp(-4 * dt));
    const U = G.U;
    if (U?.uUnderground) U.uUnderground.value = this.under;
    if (!this.cantorMemory && this.questDone() && !this.state.cantorDead) this.applyQuestDone();
    this.signals.update(dt, this.cantorMemory ? this.memoryChords : this.state.chords);
    this.syncChimeProgress();
    this.localInteract();
    this.regCheckT -= dt;
    if (this.regCheckT <= 0) {
      this.regCheckT = 3;
      const e = G.interact?.get?.('uc_chime_1_erg');
      if (G.interact && (!this.registered || (e && e.enabled !== this.local.find((d) => d.id === 'uc_chime_1_erg')?.enabled))) this.registerWorld();
    }
    if (!this.inside) return;
    this.room = roomAt(P.x, P.y, P.z, this.layout);
    if (this.room) {
      if (!this.state.visited[this.room.id]) {
        this.state.visited[this.room.id] = true;
        if (this.room.checkpoint && this.room.id !== 'landing' && !this.cantorMemory) requestSave();
      }
      if (this.room.checkpoint && P.alive) this.checkpoint = { ...this.room.checkpoint };
    }
    this.updateRooms();
    this.updateCantor(dt);
    this.updateTraps(dt);
    this.hazards.update(dt);
    // Kill plane.
    if (P.alive && P.y < B.min.y - 4) {
      this.log.killPlane++;
      this.toCheckpoint();
    }
  }

  private syncChimeProgress(): void {
    if (!this.questActive()) return;
    const idx = CHORD_STEP.indexOf(G.quests.currentStep(QUEST)?.id ?? '');
    if (idx < 0) return;
    let n = 0;
    while (G.quests.objectiveDone(QUEST, n)) n++;
    this.chordProgress[idx] = n;
  }

  /** A cleared Cantor can be fought with its original arena. The living gate state is captured separately. */
  beginCantorMemory(): boolean {
    if (this.cantorMemory || !G.motor) return false;
    this.cantorMemory = true;
    if (this.cantor) { this.cantor.remove = true; this.cantor = null; }
    this.state.cantorDead = false;
    this.signals.counterweight.set(3);
    this.state.doors.door3 = true;
    this.hazards.clear();
    this.trans = null;
    this.setInside(true);
    this.spawnCantor();
    this.syncDoors();
    const x = this.layout.arena.x, y = this.layout.arena.y, z = this.layout.arena.z - this.layout.arena.hd + 3;
    G.motor.teleport(x, y + 0.07, z, Math.PI);
    return true;
  }

  endCantorMemory(): void {
    if (!this.cantorMemory) return;
    this.cantorMemory = false;
    this.trans = null;
    if (this.cantor) { this.cantor.reset(); this.cantor.remove = true; this.cantor = null; }
    registerCantor(null);
    G.spawner?.despawnTag?.('uc_cantor_adds');
    this.hazards.clear();
    this.applyQuestDone();
    this.setInside(false);
    this.diedInside = false;
    this.diedInFight = false;
  }

  private applyQuestDone(): void {
    const s = this.state;
    s.doors.door1 = s.doors.door2 = s.doors.door3 = true;
    s.chords = [true, true, true];
    this.signals.counterweight.set(3);
    s.cleared.hall = s.cleared.stair = s.cleared.loft = true;
    s.cantorDead = true;
    this.syncDoors();
  }

  private updateRooms(): void {
    const sp = G.spawner;
    for (const r of this.layout.rooms) {
      if (!r.tag || this.state.cleared[r.id]) continue;
      const alive = sp?.countAlive ? sp.countAlive(r.tag) : 0;
      if (alive > 0) this.seenAlive[r.tag] = true;
      const killStep = ROOM_KILL_STEP[r.id];
      if (this.seenAlive[r.tag] && alive === 0) {
        this.state.cleared[r.id] = true;
        if (this.room === r) this.signals.lowerRack(CHORD_ROOM.indexOf(r.id));
        continue;
      }
      if (this.questActive() || this.questDone()) {
        if (killStep && this.questPast(killStep)) this.state.cleared[r.id] = true;
        continue;
      }
      // Local mode: spawn when the player walks in.
      if (!this.state.spawned[r.id] && this.room === r && r.groups && r.anchor) {
        this.state.spawned[r.id] = true;
        for (const g of r.groups) {
          try {
            sp?.spawnGroup?.(g.enemy, g.count, g.x ?? r.anchor.x, g.z ?? r.anchor.z, g.r, { y: r.anchor.y, level: g.level, tag: r.tag, aggro: true, rank: g.rank, leash: 60 });
          } catch (err) {
            console.warn('[dungeon] spawn failed', err);
          }
        }
        continue;
      }
      if (this.state.spawned[r.id] && alive === 0) this.state.cleared[r.id] = true;
    }
  }

  /** Quest or local spawns: keep Undercroft enemies inside their room, on its floor. */
  private onSpawned(a: Actor): void {
    const tag = (a as any).tag as string | undefined;
    if (!tag || !tag.startsWith('uc_')) return;
    const r = this.layout.rooms.find((rm) => rm.tag === tag) ?? (tag === 'uc_cantor_adds' ? this.layout.rooms.find((rm) => rm.id === 'chamber') : undefined);
    if (!r) return;
    const m = 1.8;
    let x = Math.min(r.max.x - m, Math.max(r.min.x + m, a.pos.x));
    let z = Math.min(r.max.z - m, Math.max(r.min.z + m, a.pos.z));
    // Off the ramps / galleries: only the main floor counts.
    if (r.id === 'stair') { x = Math.min(x, 73); z = Math.min(z, 140); }
    if (r.id === 'loft') { z = Math.max(z, 153); }
    if (r.id === 'chamber') { const A = this.layout.arena; x = Math.min(A.x + A.hw - m, Math.max(A.x - A.hw + m, x)); z = Math.min(A.z + A.hd - m, Math.max(A.z - A.hd + m, z)); }
    a.pos.set(x, r.floorY, z);
  }

  // --- the Cantor ----------------------------------------------------------------------------

  // A jump off the high landing can clear the parapet. Let the counterweight
  // raise the gate from below until the whole capsule is back on the balcony.
  // The third chord is still required for the fight and for a permanent opening.
  private updateLoftReturn(): void {
    const under = this.room?.id === 'chamber' && (P.y < -69.5 || P.z >= 163);
    const returning = !this.state.doors.door3 && !this.cantorMemory && !this.state.cantorDead &&
      (under || (this.loftReturn && P.z > 161 && P.x > 84));
    if (returning === this.loftReturn) return;
    this.loftReturn = returning;
    this.syncDoors();
    if (returning) {
      G.events?.emit('ui:toast', { text: 'The gate lifts from below. Climb the east stair back to the Choir Loft.', kind: 'info' });
    }
  }

  private updateCantor(dt: number): void {
    const s = this.state;
    this.updateLoftReturn();
    if (s.cantorDead) return;
    const rid = this.room?.id;
    if (!this.cantor && (rid === 'loft' || rid === 'chamber' || this.questPast('chord3', false))) this.spawnCantor();
    const c = this.cantor;
    if (!c) return;
    const A = this.layout.arena;
    if (s.doors.door3 && c.state === 'dormant' && P.alive && rid === 'chamber' && P.y < A.y + 3 &&
      Math.abs(P.x - A.x) < A.hw + 2 && Math.abs(P.z - A.z) < A.hd + 2) {
      c.awaken();
      this.syncDoors();
      shakeAt(0.4, c.pos.x, c.pos.z, 40);
    }
    void dt;
  }

  private spawnCantor(): void {
    const A = this.layout.arena;
    const c = new Cantor({ x: A.x, y: A.y, z: A.z, hw: A.hw, hd: A.hd, pillars: A.pillars });
    c.checkpointPhase = this.cantorMemory ? 1 : this.state.cantorPhase;
    const p = this.layout.points.cantor;
    c.pos.set(p.x, p.y, p.z);
    c.yaw = p.yaw;
    c.onDefeated = () => {
      this.state.cantorDead = true;
      if (!this.cantorMemory) this.state.cantorPhase = 1;
      this.syncDoors();
      registerCantor(null);
    };
    this.cantor = c;
    G.actors?.add(c);
    registerCantor(c);
  }

  private saveCantorPhase(phase: number): void {
    if (this.cantorMemory || !this.inside || this.state.cantorDead || (phase !== 2 && phase !== 3)) return;
    const c = this.cantor;
    if (!c?.engaged || c.checkpointPhase !== phase || this.state.cantorPhase >= phase) return;
    this.state.cantorPhase = phase;
    requestSave();
  }

  // --- traps ---------------------------------------------------------------------------------

  private updateTraps(dt: number): void {
    const sp = G.spawner;
    for (const t of this.traps) {
      const d = t.def;
      if (d.kind === 'collapse') { this.updatePlate(t, dt); continue; }
      const r = this.layout.rooms.find((rm) => rm.id === d.room);
      const fight = !!r?.tag && (sp?.countAlive ? sp.countAlive(r.tag) : 0) > 0;
      if (this.room?.id !== d.room || !fight || !P.alive) { t.t = Math.min(t.t, d.period * 0.5); continue; }
      t.t += dt;
      if (t.t < d.period) continue;
      t.t = 0;
      const dmg = trashHit(d.level) * d.units;
      if (d.kind === 'sound_ring') {
        telegraph('circle', d.x, d.z, 2, d.telegraph);
        telegraph('circle', d.x, d.z, d.r, d.telegraph + 0.3);
        this.hazards.add({
          shape: 'ring', x: d.x, z: d.z, floorY: d.y, r: d.r, r0: 1.4, w: 0.6, delay: d.telegraph, life: d.r / 9,
          src: this.trapActor, dmg, kind: 'shock', knockback: 3, stagger: 0.4, fxKind: 'shock', jumpable: true,
        });
      } else {
        const x = P.x + P.vx * 0.7, z = P.z + P.vz * 0.7;
        telegraph('circle', x, z, d.r, d.telegraph);
        this.hazards.add({
          shape: 'circle', x, z, floorY: d.y, r: d.r, delay: d.telegraph, life: 0, src: this.trapActor, dmg,
          kind: 'crush', knockback: 2, stagger: 0.6, fxKind: 'sand_burst', fxScale: 1.2, reach: 4,
        });
      }
    }
  }

  private updatePlate(t: TrapRt, dt: number): void {
    const d = t.def;
    const hx = d.hx ?? 2, hz = d.hz ?? 2;
    const on = P.alive && Math.abs(P.x - d.x) < hx + 0.2 && Math.abs(P.z - d.z) < hz + 0.2;
    if (t.st === 0) {
      if (on && Math.abs(P.y - d.y) < 0.6) {
        t.st = 1;
        t.t = 0;
        telegraph('circle', d.x, d.z, Math.max(hx, hz) * 1.4, d.period);
        fx('sand_puff', d.x, d.y, d.z, 1.5);
      }
    } else if (t.st === 1) {
      t.t += dt;
      if (t.t >= d.period) {
        t.st = 2;
        t.t = 0;
        try { t.col?.setEnabled(false); } catch { /* ignore */ }
        fx('stone_chips', d.x, d.y, d.z, 2);
        shakeAt(0.35, d.x, d.z, 20);
        if (d.units > 0) {
          this.hazards.add({
            shape: 'circle', x: d.x, z: d.z, floorY: d.y - (d.depth ?? 2.6), r: Math.max(hx, hz), delay: 0.35, life: 0,
            src: this.trapActor, dmg: trashHit(d.level) * d.units, kind: 'crush', stagger: 0.5, reach: 4,
          });
        }
      }
    } else {
      t.t += dt;
      // Rebuild once nobody is in the passage.
      if (t.t > 25 && this.room?.id !== 'passage') {
        t.st = 0;
        try { t.col?.setEnabled(true); } catch { /* ignore */ }
      }
    }
  }

  /** Collapse plate state for visuals: 0 intact, 1 shaking, 2 fallen. */
  plateState(): number {
    return this.traps.find((t) => t.def.kind === 'collapse')?.st ?? 0;
  }

  // --- death / respawn -----------------------------------------------------------------------

  private onPlayerDied(): void {
    if (this.cantorMemory) return;
    this.diedInside = this.inside;
    this.diedInFight = !!this.cantor?.engaged;
  }

  private onPlayerRespawn(): void {
    if (this.diedInFight && this.cantor) {
      this.cantor.reset();
      this.syncDoors();
    }
    this.diedInFight = false;
    if (!this.diedInside) return;
    this.diedInside = false;
    this.log.respawns++;
    this.toCheckpoint();
  }

  private toCheckpoint(): void {
    const c = this.checkpoint;
    this.hazards.clear();
    G.motor?.teleport?.(c.x, c.y + 0.1, c.z, c.yaw);
    this.setInside(true);
  }

  /** Door positions + open state for visuals (no allocation: read `state.doors`). */
  get doors(): DoorSlot[] {
    return this.layout.doors;
  }

  /** Lights with a live intensity multiplier (signal lights wake as chords complete). */
  lightLevel(i: number): number {
    const l = this.layout.lights[i];
    if (!l) return 0;
    if (l.kind !== 'signal') return 1;
    const n = CHORD_ROOM.indexOf(l.room);
    if (n >= 0) return this.state.chords[n] ? 1 : 0.25;
    return this.state.cantorDead ? 0.3 : 1;
  }
}

void _v;
