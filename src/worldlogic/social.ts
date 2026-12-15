import * as THREE from 'three';
import { G } from '../core/g';
import { mulberry32 } from '../core/math';
import { bearingName, POI, WIND_DIR } from '../world/zone';
import { ROAD_CAMPS } from '../mounts/data';
import { raycastWorld } from '../core/physics';
import { requestSave } from '../rpg/save';
import type { Interactable, Interactables } from './interact';
import type { Routes } from './routes';
import { standNear, Walker, type WalkerDef } from './walkers';
import { ORUN_WRECK, ORUN_WRECK_PATH, WRECK_WATCH } from '../world/wreckOpening';

interface Stop { x: number; z: number; name: string; job: string; pause: number }
const stop = (x: number, z: number, name: string, job: string, pause: number): Stop => ({ x, z, name, job, pause });
const POOL = stop(-13, 28, 'Well-Pool', 'refilling', 23);
const GATE = stop(-3, 57, 'Salt Road gate', 'watching the road', 14);
const PILGRIM = stop(-24, -66, 'Pilgrim Road', 'looking at the ridge', 16);
const BONE = stop(-73, 11, 'Bone Road', 'checking a trace', 12);
const RED = stop(55, 15, 'Red Road', 'checking a lead rope', 13);
const SHADE = stop(-8, 10, 'Lastwater shade', 'resting', 30);

type Help = 'water' | 'flank' | 'trail';
interface Adventurer extends WalkerDef { help: Help; hello: string; way: readonly Stop[] }
const PEOPLE: readonly Adventurer[] = [
  { id: 'orun', name: 'Orun Tarn', role: 'Retired outrider', kind: 'guard', seed: 4170, color: 0x42657c, kit: 'moon-blue cape, worn spear', pace: 1.83,
    wardrobe: { trim: 0xb89c70, head: 'wrap', garment: 'shawl', gear: 'spear' }, start: ORUN_WRECK, help: 'flank', way: [
      stop(ORUN_WRECK_PATH.x, ORUN_WRECK_PATH.z, 'Salt Road shoulder', 'checking the drift', 1),
      stop(20, 163, 'Salt Road saddle', 'watching the crossing', 35), GATE, POOL, RED,
    ], hello: 'I was on the string before Imra’s. I’ll watch the side you can’t see, if you want company.' },
  { id: 'mira', name: 'Mira of the Cups', role: 'Well runner', kind: 'villager', seed: 8385, color: 0x836c8a, kit: 'violet stole, water harness', pace: 2.19,
    wardrobe: { trim: 0xc4a78f, head: 'turban', garment: 'sash', gear: 'waterskin' }, start: { x: 11, z: 113 }, help: 'water', way: [GATE, POOL, SHADE, stop(29, 139, 'Salt Road Camp', 'leaving water', 18)], hello: 'My sister runs a stall. I run between people who forgot to take water. You look like my kind of customer.' },
  { id: 'jem', name: 'Jem Silt', role: 'Wayfinder', kind: 'pilgrim', seed: 1120, color: 0xc9956e, kit: 'split hood and chalkboard', pace: 1.94,
    wardrobe: { trim: 0x5f6467, head: 'hood', garment: 'jacket', gear: 'slate' }, start: { x: -2, z: 61 }, help: 'trail', way: [GATE, POOL, BONE, stop(-81, 62, 'Dry Sister', 'checking tracks', 22)], hello: 'Every road is two journeys. Let me know when you want the quieter one.' },
  { id: 'nara', name: 'Nara Reed', role: 'West-road scout', kind: 'guard', seed: 1963, color: 0x646c43, kit: 'reed-green shawl, bent spear', pace: 2.13,
    wardrobe: { trim: 0xb09f6a, head: 'wrap', garment: 'shawl', gear: 'spear' }, start: { x: -51, z: 10 }, help: 'flank', way: [BONE, POOL, stop(-119, 24, 'Bone Road Camp', 'watching the ribs', 32)], hello: 'I can keep one eye on the dunes while you keep yours on the quarry.' },
  { id: 'safi', name: 'Safi Copper', role: 'Glass salvager', kind: 'drover', seed: 4695, color: 0xbd773a, kit: 'copper visor and sample roll', pace: 1.87,
    wardrobe: { trim: 0xbe8258, head: 'hood', garment: 'jacket', gear: 'visor', veil: true }, start: { x: 46, z: 18 }, help: 'trail', way: [RED, stop(86, 75, 'Glass approach', 'reading strike scars', 18), POOL, SHADE], hello: 'A fresh branch is cloudy on top. Glass only gets clear once the heat has gone.' },
  { id: 'tavi', name: 'Tavi Moss', role: 'Track mender', kind: 'villager', seed: 1505, color: 0x5b785a, kit: 'green scarf and travel spade', pace: 1.69,
    wardrobe: { trim: 0xb99877, head: 'wrap', garment: 'jacket', gear: 'spade' }, start: { x: -15, z: -27 }, help: 'water', way: [PILGRIM, SHADE, POOL, GATE], hello: 'I mend the places where a wheel drops. I carry water for those who fall farther.' },
  { id: 'adel', name: 'Adel Flint', role: 'Gate runner', kind: 'guard', seed: 3928, color: 0xbb614a, kit: 'rust half-cloak and padded cuffs', pace: 2.22,
    wardrobe: { trim: 0x8a8d85, head: 'wrap', garment: 'shawl', gear: 'pouch' }, start: { x: 52, z: 10 }, help: 'flank', way: [RED, stop(99, 18, 'Red Road bend', 'checking the cairn', 18), GATE, POOL], hello: 'I used to carry the Banner’s orders. Now I carry word of which road is clear.' },
  { id: 'sava', name: 'Sava Line', role: 'Tablet finder', kind: 'pilgrim', seed: 2979, color: 0x62718a, kit: 'narrow indigo hood and rubbing paper', pace: 1.6,
    wardrobe: { trim: 0xc3a147, head: 'hood', garment: 'jacket', gear: 'rubbing' }, start: { x: -4, z: 20 }, help: 'trail', way: [SHADE, POOL, stop(51, 84, 'Sink approach', 'counting the survey stakes', 15), BONE], hello: 'I have a book of marks that all point somewhere. Most of the places look different now.' },
  { id: 'tessel', name: 'Tessel Furl', role: 'Bone-road porter', kind: 'drover', seed: 4025, color: 0x8a5066, kit: 'mulberry turban and rope basket', pace: 1.73,
    wardrobe: { trim: 0x9b7b48, head: 'turban', garment: 'sash', gear: 'basket' }, start: { x: -15, z: 31 }, help: 'water', way: [POOL, BONE, stop(-94, -38, 'Wormgrave trail', 'checking a water rack', 20), SHADE], hello: 'I bring things to people who can’t leave their posts. I know that feeling myself.' },
];

export const SOCIAL_REPLIES = [
  { id: 'road', label: 'Which road is clear?' }, { id: 'event', label: 'Where can I help?' },
  { id: 'well', label: 'Where can I get water?' }, { id: 'marks', label: 'Seen any new tracks?' },
  { id: 'weather', label: 'How does the sky look?' }, { id: 'company', label: 'Who’s out walking?' },
] as const;
export type ReplyId = typeof SOCIAL_REPLIES[number]['id'];
export interface SocialMessage { id: number; speaker: string; text: string; when: number; site?: { x: number; z: number; name: string; activeId?: string }; kind: 'report' | 'reply'; mark?: string }
export interface SocialPerson {
  id: string; name: string; role: string; status: string; kit: string; color: number;
  pos: THREE.Vector3; companion: boolean; known: boolean; actor: Walker;
}
interface Traveller { view: SocialPerson; def: Adventurer; stop: number; assigned: boolean; hold: number; check: number; tired: number; drinkT: number; emergency: string; pointed?: string; pointUntil: number }

const sqDist = (a: { x: number; z: number }, b: { x: number; z: number }) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const point = (p: { x: number; z: number; name: string }) => ({ x: p.x, z: p.z, name: p.name });
const markKey = (p: Interactable) => `${p.id}@${p.x},${p.z}`;

/** The zone channel is a diary of physical neighbors and events in this local simulation. */
export class DesertSocial {
  readonly people: readonly SocialPerson[];
  readonly messages: SocialMessage[] = [];
  readonly replies = SOCIAL_REPLIES;
  unread = 0;
  version = 0;
  private readonly travelers: Traveller[];
  private readonly places = new Map<Stop, THREE.Vector3>();
  private readonly known = new Set<string>();
  private rng = mulberry32(44308);
  private now = 0;
  private reportAt = 47;
  private reportCursor = 0;
  private nextMessage = 1;
  private tick = 0;
  private readonly lastReply = new Map<ReplyId, number>();
  private lastReport = '';
  private eventNotice: { id: string; result: string; x: number; z: number; name: string; awayAt: number } | null = null;

  constructor(private readonly interact: Interactables, private readonly routes: Routes) {
    this.travelers = PEOPLE.map((def, i) => {
      const actor = new Walker(def);
      const view: SocialPerson = { id: def.id, name: def.name, role: def.role, status: 'On the road', kit: def.kit, color: def.color, pos: actor.pos, companion: false, known: false, actor };
      this.interact.add({ id: `traveler_${def.id}`, kind: 'npc', group: 'social', x: actor.pos.x, z: actor.pos.z, y: actor.pos.y,
        radius: 2.65, prompt: `Talk to ${def.name}`, enabled: () => !this.quiet(), onUse: () => this.meet(def.id),
      });
      return { view, def, stop: 0, assigned: false, hold: 0, check: i * 0.18, tired: 0, drinkT: 0, emergency: '', pointUntil: 0 };
    });
    this.people = this.travelers.map((w) => w.view);
    G.events?.on('world:happening', ({ id, phase, name }) => {
      const a = G.happenings?.active;
      const site = a?.site ?? G.happenings?.aftermath?.find((e: { id: string }) => e.id === id)?.site;
      if (site) this.eventNotice = { id, result: phase, x: site.x, z: site.z, name, awayAt: this.now + (phase === 'start' ? 180 : 90) };
      // The normal interval can exceed the entire approach deadline.
      if (id === 'caravan_attack' && phase === 'start' && a && !this.quiet()) this.report();
    });
  }

  get party(): readonly SocialPerson[] { return this.people.filter((p) => p.companion); }

  markRead(): void { if (this.unread) { this.unread = 0; this.version++; } }

  meet(id: string): boolean {
    const t = this.travelers.find((w) => w.def.id === id);
    const player = G.motor?.pos;
    if (!t || !player || sqDist(t.view.pos, player) > 3.8 ** 2 || Math.abs(t.view.pos.y - player.y) > 3 || this.quiet()) return false;
    this.meetInPassing(t);
    const actor = t.view.actor;
    actor.yaw = Math.atan2(actor.pos.x - player.x, actor.pos.z - player.z);
    actor.root.rotation.y = actor.yaw;
    actor.gesture = 'greet';
    actor.stance = 'talk';
    t.check = 0;
    const text = t.tired > 0 ? 'The road won that round. I’ll stay here until it quiets down.' : t.view.companion ? 'I’ve still got your road. Where next?' : t.def.hello;
    return !!G.dialog?.startLocal?.(id, t.view.name, t.view.role, text, [
      { text: t.view.companion ? 'See you at the well.' : 'Walk with me for a while.', tag: 'quest', run: () => this.shareRoad(t) },
      { text: 'Ride well.', tag: 'leave' },
    ]);
  }

  private shareRoad(t: Traveller): void {
    if (t.tired > 0) return;
    if (!t.view.companion && this.party.length >= 2) {
      this.post(t.view.name, 'You have enough eyes with you now. I’ll meet the three of you at the well.', 'reply', point(POOL));
      return;
    }
    t.view.companion = t.view.actor.companion = !t.view.companion;
    t.check = 0;
    t.assigned = false;
    t.view.actor.path.stop();
    this.version++;
    requestSave();
  }

  private meetInPassing(t: Traveller): void {
    if (t.view.known) return;
    t.view.known = true;
    this.known.add(t.def.id);
    this.version++;
    requestSave();
  }

  private quiet(): boolean {
    return !!G.trials?.current || !!G.dungeon?.inside || !!G.story?.has('boss_active') ||
      (!!G.story?.has('sleeper_awake') && !G.story?.has('sleeper_defeated')) || !!G.dungeon?.silence;
  }

  private post(speaker: string, text: string, kind: SocialMessage['kind'], site?: SocialMessage['site'], mark?: string): boolean {
    const newest = this.messages.at(-1);
    if (newest?.text === text && newest.speaker === speaker && newest.kind === kind && newest.mark === mark) return false;
    this.messages.push({ id: this.nextMessage++, speaker, text, kind, site, mark, when: this.now });
    if (this.messages.length > 12) this.messages.shift();
    this.unread = Math.min(12, this.unread + 1);
    this.version++;
    return true;
  }

  // Use the settled fire, not the nominal camp centre. These are public
  // stops, so a weather report cannot expose a hidden pool or a quest site.
  private waterStop(p: { x: number; z: number }) {
    let nearest: SocialMessage['site'];
    let best = Infinity;
    const consider = (id: string, name: string) => {
      const fire = this.interact.get(id);
      if (!fire || (fire.enabled && !fire.enabled())) return;
      const d = sqDist(p, fire);
      if (d >= best) return;
      nearest = { x: fire.x, z: fire.z, name };
      best = d;
    };
    consider('rest_lastwater', 'Kettle House');
    for (const camp of ROAD_CAMPS) consider('rest_' + camp.id, camp.name);
    return nearest;
  }

  get stormGuidance(): string | undefined {
    const p = G.motor?.pos;
    if (!p || G.weather?.kind !== 'storm') return;
    const stop = this.waterStop(p);
    if (!stop) return;
    const distance = Math.round(Math.sqrt(sqDist(p, stop)));
    return distance < 3 ? stop.name : `${stop.name} · ${distance} m ${bearingName(stop.x - p.x, stop.z - p.z)}`;
  }

  reply(id: ReplyId): boolean {
    if (this.quiet() || this.now - (this.lastReply.get(id) ?? -10) < 1.2) return false;
    const p = G.motor?.pos;
    if (!p) return false;
    this.lastReply.set(id, this.now);
    const event = G.happenings?.active;
    const here = this.travelers.reduce((a, b) => sqDist(p, a.view.pos) < sqDist(p, b.view.pos) ? a : b);
    const road = this.routes.levelBand(p.x, p.z);
    switch (id) {
      case 'road': {
        const diversion = G.happenings?.active?.id === 'raider_toll';
        return this.post('Adel Flint', diversion ? 'The tollmen are on the Red Road. Go by south gate until the flag comes down.' : `The gates are open. ${road.biome === 'road' ? road.name + ' is where you’re standing.' : 'Hold to the stones on the Salt Road.'}`, 'reply', point(GATE));
      }
      case 'event': {
        if (event) return this.post('Nara Reed', `${event.name}. I’ve marked where the call came from.`, 'reply', { ...event.site, name: event.name, activeId: event.id });
        const rescue = this.interact.list.find(e => e.kind === 'after_event' &&
          e.id.startsWith('after_caravan_') && (e.enabled?.() ?? true));
        if (rescue) return this.post('Mira of the Cups', `Salek and Nadi are still out there. ${rescue.prompt}.`,
          'reply', { x: rescue.x, z: rescue.z, name: rescue.prompt }, markKey(rescue));
        return this.post('Nara Reed', 'No call in the air. Hask can always use another set of hands by the pen.', 'reply', { x: 16, z: 6, name: 'Hask’s pen' });
      }
      case 'well': {
        const stop = this.waterStop(p);
        if (!stop) return this.post('Mira of the Cups', 'Dalia Fenn has water at the Well-Pool.', 'reply', point(POOL));
        const service = stop.name === 'Kettle House' ? 'The beds are open day and night.' : 'Look for the fire by the tethered camel.';
        return this.post('Mira of the Cups', `Rest at the ${stop.name} to fill your skin. ${service}`, 'reply', stop);
      }
      case 'marks': {
        for (const t of this.travelers) {
          if (t.def.help !== 'trail' || t.tired > 0 || sqDist(t.view.pos, p) > 30 ** 2) continue;
          const mark = this.trailMark(t, p);
          if (mark) return this.postMark(t, mark, 'reply');
        }
        return this.post('Jem Silt', G.story?.has('spire_lit:spire_erg') ? 'The buried keyway is showing at the Erg Spire. A Singer came up beside it.' : 'The tracks west of the Salt Road go toward Dry Sister. Look for the line of damp sand.', 'reply', point(G.story?.has('spire_lit:spire_erg') ? POI.spire_erg : POI.dry_sister));
      }
      case 'weather': {
        const sky = G.weather;
        if (sky?.kind === 'lightning') return this.post('Safi Copper', 'The lightning is running the Flats. Watch the forks before crossing.', 'reply', point(POI.mirror_heart));
        if (sky?.kind === 'storm') {
          const stop = this.waterStop(p);
          const call = stop && sqDist(p, stop) > 9
            ? `I marked the ${stop.name}, ${Math.round(Math.sqrt(sqDist(p, stop)))} m ${bearingName(stop.x - p.x, stop.z - p.z)} of you.`
            : 'Keep your back to the grit.';
          return this.post('Safi Copper', `The storm hides the road. ${call}`, 'reply', stop ?? point(POOL));
        }
        return this.post('Safi Copper', sky?.night > 0.55 ? 'The well lamps are lit. Give the animals a little room by the gate.' : 'Dry air, wind to the east. Fill up before you leave the walls.', 'reply', point(POOL));
      }
      case 'company': return this.post(here.view.name, `I’m ${here.view.status.toLowerCase()}. I’m the closest one to you now.`, 'reply', { ...here.view.pos, name: here.view.name });
      default: return false;
    }
  }

  private report(): void {
    const e = G.happenings?.active;
    const notice = this.eventNotice && this.eventNotice.awayAt > this.now ? this.eventNotice : null;
    if (e && this.lastReport !== e.id) {
      const text = e.id === 'caravan_attack' ? 'Two cuts in the smoke. Salek’s lead camel is caught. Cut the trace and help Nadi brace the wheel.' : `${e.name}. You can find it at the mark; that’s where the call came from.`;
      this.post(e.id === 'caravan_attack' ? 'Adel Flint' : 'Nara Reed', text, 'report', { ...e.site, name: e.name, activeId: e.id });
      this.lastReport = e.id;
      return;
    }
    if (notice && notice.result !== 'start' && this.lastReport !== `${notice.id}:${notice.result}`) {
      this.post('Mira of the Cups', notice.result === 'end' ? `I saw the road after ${notice.name.toLowerCase()}. It’s clear where the call was.` : 'The call has gone quiet. Keep an eye out for anyone walking home.', 'report', notice);
      this.lastReport = `${notice.id}:${notice.result}`;
      return;
    }
    const choices = this.travelers.filter((w) => !w.view.companion && w.tired <= 0);
    if (!choices.length) return;
    const t = choices[this.reportCursor++ % choices.length];
    const target = t.def.way[t.stop % t.def.way.length];
    const site = { x: t.view.pos.x, z: t.view.pos.z, name: t.view.name };
    const text = sqDist(t.view.pos, target) < 9 ** 2
      ? `I’m by ${target.name}, ${target.job}. Wave if you’re near.`
      : `I’m on my way to ${target.name}. That’s my position on the Chart.`;
    this.post(t.view.name, text, 'report', site);
  }

  update(dt: number): void {
    this.now += dt;
    this.tick += dt;
    if (this.tick < 0.33) return;
    const step = this.tick;
    this.tick = 0;
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const entry = this.messages[i];
      const call = entry.site?.activeId;
      if (this.now - entry.when <= 290 && (!call || call === G.happenings?.active?.id)
        && (!entry.mark || this.hasTrailMark(entry.mark))) continue;
      if (i >= this.messages.length - this.unread) this.unread--;
      this.messages.splice(i, 1);
      this.version++;
    }
    const quiet = this.quiet();
    if (this.now >= this.reportAt && !quiet && !G.dialog?.isOpen) {
      this.reportAt = this.now + 45 + this.rng() * 45;
      this.report();
    }
    for (const w of this.travelers) {
      this.move(w, step, quiet);
      const actor = w.view.actor;
      const it = this.interact.get(`traveler_${w.def.id}`);
      if (it) { it.x = actor.pos.x; it.y = it.gy = actor.pos.y; it.z = actor.pos.z; }
      if (!G.actors) actor.update(step);
    }
  }

  private move(t: Traveller, dt: number, quiet: boolean): void {
    const p = G.motor?.pos;
    const a = t.view.actor;
    if (G.dialog?.npcId === t.view.id) return;
    if (t.def.id === 'orun' && !t.view.companion && G.quests?.currentStep('main_01_dead_air')?.id === 'wreck') {
      if (a.path.moving) a.path.stop();
      a.facing = WRECK_WATCH;
      a.task = a.gesture = 'watch_string';
      t.view.status = 'Watching the wreck from the shoulder';
      return;
    }
    if (a.facing === WRECK_WATCH) a.facing = null;
    if (p && !quiet && sqDist(a.pos, p) < 7.5 ** 2 && Math.abs(a.pos.y - p.y) < 3) this.meetInPassing(t);
    if (!quiet && !t.view.companion && this.respond(t)) return;
    if (t.view.companion && p && !quiet && !G.singer?.riding) { this.follow(t, p, dt); return; }
    t.tired = Math.max(0, t.tired - dt);
    if (a.path.moving) return;
    const s = t.def.way[t.stop % t.def.way.length];
    if (t.assigned) {
      t.hold -= dt;
      a.task = s.job;
      a.gesture = s.job === 'refilling' ? 'drink_cup' : s.job === 'resting' ? 'rest' : 'look_road';
      a.stance = s.job === 'resting' ? 'sit' : s.job === 'refilling' ? 'work' : 'idle';
      t.view.status = `${s.name}, ${s.job}`;
      if (t.hold > 0) return;
      t.stop++;
      t.assigned = false;
      return;
    }
    t.check -= dt;
    if (t.check > 0) return;
    t.check = 1.5;
    const target = this.target(s);
    const ready = sqDist(a.pos, target) < 2.2 ** 2 || a.path.start(a, target, this.routes);
    a.speed = t.def.pace;
    t.assigned = ready;
    t.hold = ready ? s.pause : 0;
    if (!ready) { t.stop++; return; }
    a.task = 'travel'; a.gesture = ''; a.stance = 'idle';
    t.view.status = `Heading to ${s.name}`;
  }

  private respond(t: Traveller): boolean {
    const event = G.happenings?.active;
    const responder = t.def.id === 'adel' || t.def.id === 'mira';
    const a = t.view.actor;
    if (!responder || !event || event.id !== 'caravan_attack' || sqDist(t.view.pos, event.site) > 125 ** 2) {
      if (t.emergency) {
        t.emergency = '';
        t.assigned = false;
        t.check = 0;
        a.facing = null;
        a.path.stop();
      }
      return false;
    }
    // Take a position between the attackers and the cart. The runner
    // must reach each new side on foot before the wagon gains protection.
    const flank = t.def.id === 'adel' ? G.happenings.caravan?.flankPoint : undefined;
    const key = `${event.id}:${event.site.x},${event.site.z}:${flank?.x},${flank?.z}`;
    if (t.emergency !== key) {
      t.emergency = key;
      const x = event.site.x + (flank ? (flank.x - event.site.x) * .68 : -7);
      const z = event.site.z + (flank ? (flank.z - event.site.z) * .68 : 6);
      a.path.start(a, standNear(x, z, 4), this.routes);
      a.speed = 3.7;
    }
    if (a.path.moving) {
      a.stance = 'idle'; a.task = 'travel'; a.gesture = '';
      t.view.status = 'Hurrying to the stranded wagon';
      return true;
    }
    if (sqDist(a.pos, event.site) > 26 ** 2) return false;
    a.stance = t.def.id === 'adel' ? 'block' : 'work';
    a.gesture = t.def.id === 'adel' ? 'hold_flank' : 'offer_water';
    a.task = a.gesture;
    a.facing = flank ?? event.site;
    t.view.status = t.def.id === 'adel' ? 'Watching the wagon’s flank' : 'Passing water to the drovers';
    return true;
  }

  private follow(t: Traveller, p: { x: number; y: number; z: number }, dt: number): void {
    const a = t.view.actor;
    t.check -= dt;
    t.drinkT -= dt;
    const d = sqDist(a.pos, p);
    t.tired = Math.max(0, t.tired - dt);
    if (t.tired > 0) { t.view.status = 'Taking cover'; return; }
    const combat = !!G.combat?.inCombat;
    if (t.def.help === 'trail') {
      if (!combat && !G.dialog?.isOpen && d < 12 ** 2 && Math.abs(a.pos.y - p.y) < 5 && this.guide(t, p)) return;
      if (a.gesture === 'point_trail') { a.gesture = ''; a.stance = 'idle'; a.facing = null; }
    }
    if (d < 11 ** 2 && combat && t.def.help === 'flank') {
      a.task = 'holds the flank';
      a.gesture = 'hold_flank';
      a.facing = p;
      a.stance = 'block';
      t.view.status = 'Holding the flank';
      if ((G.actors?.inRadius(p.x, p.z, 8, (x) => x.faction === 'hostile' && x.targetable && x.rank === 'normal')?.length ?? 0) >= 5) {
        t.tired = 28;
        a.path.start(a, this.target(POOL), this.routes);
        this.post(t.view.name, 'Too many on this side. I’m falling back. Meet me when the road is clear.', 'report');
      }
      return;
    }
    if (d < 7 ** 2 && t.def.help === 'water' && t.drinkT <= 0 && G.rpg?.hp > 0 && G.rpg.hp / G.rpg.maxHp < 0.38) {
      G.rpg.heal(G.rpg.maxHp * 0.18);
      t.drinkT = 110;
      a.gesture = 'offer_water';
      a.stance = 'work';
      this.post(t.view.name, 'Take my spare skin. I’ll refill it when we’re back at the well.', 'report');
    }
    if (d > 7 ** 2 && d < 115 ** 2 && t.check <= 0) {
      t.check = 2.5;
      const offset = t.def.seed % 2 === 0 ? 3.2 : -3.2;
      const to = standNear(p.x + WIND_DIR[0] * offset, p.z + WIND_DIR[1] * offset + 3.5, 3);
      a.path.start(a, to, this.routes);
      a.speed = 3.35;
      a.gesture = '';
      a.stance = 'idle';
    }
    if (d > 115 ** 2 && t.check <= 0) {
      t.check = 5;
      t.view.companion = a.companion = false;
      t.assigned = false;
      this.post(t.view.name, 'I’ve lost sight of you. I’ll be at the well between rounds.', 'report', point(POOL));
    }
    t.view.status = a.path.moving ? 'Walking with you' : 'Keeping watch nearby';
  }

  private hasTrailMark(key: string): boolean {
    return this.interact.list.some(p => p.kind === 'after_event' && markKey(p) === key && (p.enabled?.() ?? true));
  }

  private trailMark(t: Traveller, player: { x: number; y: number; z: number }): Interactable | null {
    let nearest: Interactable | null = null;
    let best = 48 ** 2;
    for (const mark of this.interact.list) {
      if (mark.kind !== 'after_event' || mark.enabled?.() === false || Math.abs(mark.gy - player.y) > 9) continue;
      const distance = sqDist(player, mark);
      if (distance >= best || sqDist(t.view.pos, mark) > 30 ** 2) continue;
      const from = t.view.pos;
      const dy = mark.gy + .8 - (from.y + 1.6);
      const dx = mark.x - from.x, dz = mark.z - from.z;
      const length = Math.hypot(dx, dy, dz);
      if (length > 2 && G.physics && raycastWorld(from.x, from.y + 1.6, from.z, dx / length, dy / length, dz / length, length - 0.6).hit) continue;
      nearest = mark;
      best = distance;
    }
    return nearest;
  }

  private postMark(t: Traveller, mark: Interactable, kind: SocialMessage['kind']): boolean {
    return this.post(t.view.name, `Look there. ${mark.prompt}.`, kind,
      { x: mark.x, z: mark.z, name: mark.prompt }, markKey(mark));
  }

  private guide(t: Traveller, player: { x: number; y: number; z: number }): boolean {
    const a = t.view.actor;
    const mark = this.trailMark(t, player);
    const key = mark ? markKey(mark) : undefined;
    if (mark && key !== t.pointed) {
      t.pointed = key;
      t.pointUntil = this.now + 3.2;
      a.path.stop();
      a.gesture = 'point_trail';
      a.task = 'points out the trail';
      a.stance = 'talk';
      a.facing = mark;
      t.view.status = 'Pointing out the trail';
      this.postMark(t, mark, 'report');
    }
    return !!mark && key === t.pointed && this.now < t.pointUntil;
  }

  private target(s: Stop): THREE.Vector3 {
    let p = this.places.get(s);
    if (!p) { p = standNear(s.x, s.z, 5); this.places.set(s, p); }
    return p;
  }

  serialize(): unknown { return { met: [...this.known], companions: this.party.map((p) => p.id) }; }
  deserialize(data: unknown): void {
    this.reset();
    const d = data as { met?: string[]; companions?: string[] } | null;
    for (const t of this.travelers) {
      const met = Array.isArray(d?.met) && d.met.includes(t.view.id);
      if (met) this.known.add(t.view.id);
      t.view.known = met;
      t.view.actor.companion = t.view.companion = met && Array.isArray(d?.companions) && d.companions.slice(0, 2).includes(t.view.id);
    }
  }
  reset(): void {
    this.known.clear();
    this.messages.length = 0;
    this.unread = this.now = this.reportCursor = this.tick = 0;
    this.reportAt = 47;
    this.lastReply.clear();
    this.lastReport = '';
    this.eventNotice = null;
    for (const t of this.travelers) {
      t.view.actor.reset();
      t.view.status = 'On the road';
      t.view.known = t.view.actor.companion = t.view.companion = t.assigned = false;
      t.stop = t.hold = t.check = t.tired = t.drinkT = t.pointUntil = 0;
      t.pointed = undefined;
      t.emergency = '';
    }
    this.version++;
  }
}
