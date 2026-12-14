// Audio director: listens to the event bus and plays the right sounds, music and ambience, so
// gameplay systems get sound for free just by emitting their events.
//
// Boot:      installAudioDirector()     (creates G.audio if missing; safe to call twice)
// Per frame: directorUpdate(dt)          (also runs G.audio.update(dt))
// Music:     the director resolves a state from game context (combat, boss, Singer, dungeon,
//            storm, town...). director.pinMusic(state) overrides it; pinMusic(null) releases.

import { G } from '../core/g';
import type { ActorRef, Vec3Like } from '../core/events';
import type { LoopHandle, MusicState } from '../core/contracts';
import { BIOMES, DUNGEON, POI, POOL, TOWN } from '../world/zone';
import { BOSSES, ELITES, ENEMY, ENEMIES, WEAPON, enemyBase } from '../world/cast';
import type { EnemyDef, WeaponClass } from '../world/cast';
import { AudioEngine } from './audio';
import type { ReverbSpace } from './audio';
import { ROAD_VOICES, VOICE_SPIRE, spireVoice, type RoadVoice } from './voices';
import { FieldAudio } from './fieldAudio';
import { LIFE_WARM, LifeAudio } from './lifeAudio';
import type { Camel, HoofListener } from '../mounts/camel';
import { MOUNTAIN_WARM, mountainCue } from './mountainAudio';
import { signalBurstSound } from './signalSounds';
import { bellStrike, cantorDecision, spireMechanism, voiceName, type VoiceCue } from './voiceMechanisms';
import type { CaptionCue } from '../ui/hud';

// ---------------------------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------------------------

const S = {
  installed: false,
  t: 0,
  inCombat: false,
  combatEnded: -99,
  elites: new Set<number>(),
  bossPhase: -1,
  bossFinal: false,
  bossWakeUntil: -1,
  wakeMuteUntil: -1,
  heartAt: -1,
  fallAt: -1,
  victoryFrom: -1,
  victoryUntil: -1,
  cantorQuietUntil: -1,
  riding: 'none' as 'none' | 'camel' | 'singer' | 'boss',
  happening: '' as string,
  weather: 'clear' as string,
  weatherI: 0,
  mood: 'day',
  grappleRelease: -99,
  spireIgnited: new Map<string, number>(),
  spireCues: [] as VoiceCue[],
  weaponCls: '' as WeaponClass | '',
  holstered: true,
  ambTimer: 0,
  musicTimer: 0,
  thunderTimer: 8,
  lastMusic: '' as MusicState | '',
  phrase: null as { state: MusicState; until: number } | null,
  slide: null as LoopHandle | null,
  rumble: null as LoopHandle | null,
  beam: null as LoopHandle | null,
  singerSurge: false,
  singerDive: false,
  burrows: new Map<number, LoopHandle>(),
  lastShot: new Map<number, { cls: string; t: number }>(),
  baseCache: new Map<number, string>(),
  warned: new Set<string>(),
};

const amb = { wind: 0, storm: 0, town: 0, cave: 0, water: 0, night: 0, heat: 0 };
const field = new FieldAudio();
const life = new LifeAudio();
const bells = new WeakSet<object>();

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

function warnOnce(k: string, err: unknown) {
  if (S.warned.has(k)) return;
  S.warned.add(k);
  console.warn('[audio-director]', k, err);
}

function engine(): AudioEngine | null {
  return G.audio instanceof AudioEngine ? G.audio : null;
}

function play(id: string, pos?: Vec3Like | null, vol = 1, pitch?: number, delay?: number) {
  const a = G.audio;
  if (!a) return;
  if (pos && Number.isFinite(pos.x)) a.play(id, { x: pos.x, y: pos.y, z: pos.z, vol, pitch, delay });
  else a.play(id, { vol, pitch, delay });
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const isPlayer = (a: ActorRef | null | undefined) => !!a && a.kind === 'player';

const NAME_TO_ID = new Map<string, string>();
for (const e of ENEMIES) {
  NAME_TO_ID.set(e.name, e.id);
  NAME_TO_ID.set(e.rare.name, e.rare.id);
}
for (const e of ELITES) NAME_TO_ID.set(e.name, e.id);

/** Base enemy id (skitter, golem, ...), a boss id, or '' for anything else. Cached per actor. */
function baseId(a: ActorRef | null | undefined): string {
  if (!a) return '';
  const hit = S.baseCache.get(a.id);
  if (hit !== undefined) return hit;
  const any = a as any;
  let out = '';
  const cands = [any.enemyId, any.eliteId, any.bossId, any.defId, any.baseId, a.kind, NAME_TO_ID.get(a.name)];
  for (const c of cands) {
    if (typeof c !== 'string' || !c) continue;
    if ((BOSSES as any)[c]) {
      out = c;
      break;
    }
    const b = enemyBase(c);
    if (b) {
      out = b.id;
      break;
    }
  }
  if (!out && typeof a.kind === 'string') {
    const k = a.kind.toLowerCase();
    if (k.includes('sleeper') || k === 'boss') out = 'sleeper';
    else if (k.includes('cantor')) out = 'cantor';
  }
  if (S.baseCache.size > 600) S.baseCache.clear();
  S.baseCache.set(a.id, out);
  return out;
}

function def(a: ActorRef | null | undefined): EnemyDef | undefined {
  const id = baseId(a);
  return id ? ENEMY[id] : undefined;
}

function isBoss(a: ActorRef | null | undefined): boolean {
  const id = baseId(a);
  return id === 'sleeper' || id === 'cantor' || (a as any)?.rank === 'boss';
}

function isElite(a: ActorRef): boolean {
  const any = a as any;
  if (any.rank === 'elite' || any.rank === 'boss') return true;
  return typeof any.eliteId === 'string' || ELITES.some((e) => e.name === a.name);
}

function weaponClass(w: string): WeaponClass | '' {
  return WEAPON[w]?.cls ?? '';
}

type Mat = 'flesh' | 'chitin' | 'stone' | 'glass' | 'armor';
const MAT_BY_ID: Record<string, Mat> = {
  skitter: 'chitin', glassling: 'glass', torspawn: 'stone', jackal: 'flesh', burrower: 'chitin', kite: 'flesh',
  duneray: 'flesh', bonepicker: 'flesh', golem: 'glass', raider: 'armor', marksman: 'flesh', rider: 'armor',
  warden: 'armor', echo: 'glass', strider: 'stone', sleeper: 'stone', cantor: 'armor',
};
const MAT_BY_ARCH: Record<string, Mat> = {
  crawler: 'chitin', hound: 'flesh', burrower: 'chitin', flyer: 'flesh', humanoid: 'flesh', shooter: 'flesh',
  rider: 'armor', brute: 'stone', caster: 'glass', charger: 'flesh',
};
function material(a: ActorRef): Mat {
  const id = baseId(a);
  if (MAT_BY_ID[id]) return MAT_BY_ID[id];
  const d = def(a);
  if (d && MAT_BY_ARCH[d.archetype]) return MAT_BY_ARCH[d.archetype];
  if (a.kind === 'singer') return 'stone';
  return 'flesh';
}

const DEATH_BY_ID: Record<string, string[]> = {
  skitter: ['skitter_die'], glassling: ['glass_shatter'], torspawn: ['rock_break', 'torspawn_grind'],
  jackal: ['jackal_die'], burrower: ['burrower_die'], kite: ['kite_die'], duneray: ['ray_die'],
  bonepicker: ['human_die'], raider: ['human_die'], marksman: ['human_die'], rider: ['human_die', 'camel_bellow'],
  golem: ['golem_shatter'], warden: ['warden_clank', 'rock_break'], echo: ['echo_pulse', 'glass_shatter'],
  strider: ['strider_die'],
};
const DEATH_BY_ARCH: Record<string, string[]> = {
  crawler: ['skitter_die'], hound: ['jackal_die'], burrower: ['burrower_die'], flyer: ['kite_die'],
  humanoid: ['human_die'], shooter: ['human_die'], rider: ['human_die'], brute: ['rock_break'], caster: ['glass_shatter'],
  charger: ['strider_die'],
};
const BARK_BY_ID: Record<string, string> = {
  skitter: 'skitter_chitter', glassling: 'glass_tinkle', torspawn: 'torspawn_grind', jackal: 'jackal_growl',
  kite: 'kite_screech', duneray: 'ray_cry', bonepicker: 'human_shout', raider: 'human_shout', marksman: 'human_shout',
  rider: 'human_shout', golem: 'golem_groan', warden: 'warden_clank', echo: 'echo_pulse', strider: 'strider_snort',
};
const BARK_BY_ARCH: Record<string, string> = {
  crawler: 'skitter_chitter', hound: 'jackal_growl', flyer: 'kite_screech', humanoid: 'human_shout', shooter: 'human_shout',
  rider: 'human_shout', brute: 'golem_groan', caster: 'echo_pulse', charger: 'strider_snort',
};

function swingFor(cls: string, heavy: boolean, combo: number): string {
  switch (cls) {
    case 'spear': return heavy ? 'swing_heavy' : 'swing_spear';
    case 'daggers': return heavy ? 'swing_light' : 'swing_daggers';
    case 'maul': return 'swing_maul';
    case 'scimitar': return heavy || combo >= 2 ? 'swing_heavy' : 'swing_light';
    default: return heavy ? 'swing_heavy' : 'swing_light';
  }
}

function playerPos(): Vec3Like | null {
  const m = G.motor;
  return m && m.pos ? m.pos : null;
}

function caption(text: string, pos?: Vec3Like, cue?: CaptionCue) {
  G.ui?.hud?.caption?.(text, pos, cue);
}

function warmSignalBurst() {
  const burst = G.rpg?.signalBurst;
  if (!burst?.unlocked) return;
  engine()?.prewarmSounds([signalBurstSound('gather', burst.radius), signalBurstSound('burst', burst.radius)]);
}

function inDungeon(): boolean {
  if (typeof G.inDungeon === 'boolean') return G.inDungeon;
  if (typeof G.inDungeon === 'function') {
    try {
      return !!G.inDungeon();
    } catch {
      return false;
    }
  }
  const p = playerPos();
  if (!p) return false;
  const { min, max } = DUNGEON;
  return p.x > min.x && p.x < max.x && p.z > min.z && p.z < max.z && p.y > min.y - 2 && p.y < max.y + 2;
}

function streetSoundBusy(): boolean {
  return S.inCombat || !!G.boss?.active || S.t < S.victoryFrom || S.t < S.bossWakeUntil || !!G.dialog?.isOpen || S.riding === 'singer';
}

function biomeAt(x: number, z: number): string {
  let best = 'road';
  let bestD = Infinity;
  for (const b of Object.values(BIOMES)) {
    const d = Math.hypot(x - b.x, z - b.z) / b.r;
    if (d < 1 && d < bestD) {
      bestD = d;
      best = b.id;
    }
  }
  return best;
}

/** A spot `dist` metres from the listener at a random bearing (distant ambience, thunder). */
function around(dist: number): Vec3Like {
  const L = engine()?.listener ?? playerPos() ?? { x: 0, y: 0, z: 0 };
  const a = Math.random() * Math.PI * 2;
  return { x: L.x + Math.cos(a) * dist, y: L.y + 30, z: L.z + Math.sin(a) * dist };
}

function spireIgnite(id: string) {
  if (S.t - (S.spireIgnited.get(id) ?? -99) < 5) return;
  S.spireIgnited.set(id, S.t);
  const point = POI[id];
  const ground = point ? G.terrain?.heightAt(point.x, point.z) ?? playerPos()?.y ?? 0 : 0;
  const cues = spireMechanism(id, ground);
  if (!cues.length) { play('spire_ignite', point ? { x: point.x, y: ground, z: point.z } : null, .9); return; }
  engine()?.prewarmSounds(cues.map(cue => cue.sound));
  engine()?.focusCue(4.9);
  for (const cue of cues) S.spireCues.push({ ...cue, at: S.t + cue.at });
  S.spireCues.sort((a, b) => a.at - b.at);
}

function physicalVoices() {
  while (S.spireCues[0]?.at <= S.t) {
    const cue = S.spireCues.shift()!;
    play(cue.sound, cue, cue.volume, 1);
    if (cue.text) caption(cue.text, cue, 'signal');
  }
  const note = G.dungeon?.signals?.note;
  if (note && !bells.has(note)) {
    bells.add(note);
    const cue = bellStrike(note);
    if (cue?.sound) play(cue.sound, cue, 1, 1);
    if (cue?.text) caption(cue.text, cue, 'signal');
  }
}

function mountainside(): Vec3Like | null {
  return G.uzur?.root ?? null;
}

function beginWake() {
  if (S.bossWakeUntil > S.t) return;
  S.bossWakeUntil = S.t + 42;
  S.wakeMuteUntil = S.t + .82;
  S.heartAt = S.fallAt = S.victoryFrom = S.victoryUntil = -1;
  engine()?.prewarmSounds(MOUNTAIN_WARM);
  engine()?.setSilence(true);
  resolveMusic(true);
}

function mountain(e: Vec3Like & { kind: string; scale?: number }): void {
  switch (e.kind) {
    case 'uzur_wake': beginWake(); return;
    case 'uzur_heart':
      if (S.heartAt >= 0) return;
      S.heartAt = S.t;
      S.victoryFrom = S.t + 19;
      S.victoryUntil = S.victoryFrom + 60;
      S.beam = stopLoop(S.beam, .065);
      S.rumble = stopLoop(S.rumble, .24);
      engine()?.focusCue(4.1);
      resolveMusic(true);
      break;
    case 'uzur_fall':
      if (S.fallAt >= 0) return;
      S.fallAt = S.t;
      S.victoryFrom = S.t + 15;
      S.victoryUntil = S.victoryFrom + 60;
      resolveMusic(true);
      break;
    case 'uzur_settle':
      S.victoryFrom = S.t + 8;
      S.victoryUntil = S.victoryFrom + 60;
      resolveMusic(true);
      break;
    case 'uzur_vent':
    case 'uzur_rockfall':
    case 'uzur_lift':
      engine()?.focusCue(clamp((e.scale ?? 1) * .68, .72, 3.4));
      break;
  }
  const cue = mountainCue(e.kind, e.scale);
  if (!cue) return;
  const [id, text, pitch, vol] = cue;
  play(id, e, vol, pitch);
  if (text) {
    const storyShot = e.kind === 'uzur_heart' || e.kind === 'uzur_fall' || S.t < S.bossWakeUntil;
    // The warning encircles the player. A compass bearing to the old
    // footprint can flip sides on the very step that clears the fall.
    caption(text, e.kind==='uzur_rockfall'?undefined:e, storyShot ? 'scene' : 'danger');
  }
}

function stopLoop(h: LoopHandle | null, fade = 0.4): null {
  if (h) h.stop(fade);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Install
// ---------------------------------------------------------------------------------------------

export function installAudioDirector(): void {
  if (S.installed) return;
  if (!G.events) {
    warnOnce('noevents', 'G.events missing: install the director after the event bus');
    return;
  }
  S.installed = true;
  if (!G.audio) G.audio = new AudioEngine();
  const on = G.events.on.bind(G.events);
  const hoof: HoofListener = (camel, foot, power, surface, x, y, z) => {
    const pos = {x, y, z};
    const hard = surface === 'road' || surface === 'rock' || surface === 'salt' || surface === 'scree';
    const close = camel.playerRiding ? 1 : .78;
    if(surface==='water'){
      play('step_water',pos,close*clamp(power,.58,1.14),.69+(foot-1.5)*.049);
      return;
    }
    play(hard ? 'hoof_hard' : 'hoof_soft', pos, close * clamp(power * .74, .42, 1.1), 1 + (foot - 1.5) * .052);
  };
  G.camels?.onHoof?.push(hoof);
  G.camels?.onWhistle?.push((camel: Camel | null) => {
    play('camel_whistle', playerPos());
    if (camel) {
      play('camel_grunt', camel.pos, .65, 1.05, .28);
      caption('A camel answers', camel.pos);
    }
  });

  // --- player movement ---------------------------------------------------------------------
  on('player:footstep', (e) => {
    const sp = clamp(e.speed / 9, 0, 1);
    play('step_' + (e.surface || 'sand'), e, 0.35 + 0.65 * sp);
    if (e.speed > 7 && Math.random() < 0.15) play('cloth', e, 0.4);
  });
  on('player:jump', (e) => {
    play('jump', playerPos(), e.double ? 0.8 : 1, e.double ? 1.15 : 1);
    if (e.double) play('cloth', null, 0.6);
    else play('hero_effort', playerPos(), .62, 1.14);
  });
  on('player:land', (e) => {
    const p = playerPos();
    // Surface entry sounds first. The boot on the bed has a quiet,
    // lower contact without a second splash or the dry grit.
    if (e.surface==='water'){
      if(e.impact>1.2)play('step_water',p,.29,.73);
      return;
    }
    if (S.t - S.grappleRelease < 1.5) play('grapple_land', p);
    else if (e.impact > 9) play('land_hard', p, clamp(e.impact / 16, 0.6, 1.2));
    else if (e.impact > 2) play('land_soft', p, clamp(e.impact / 8, 0.4, 1));
    if (e.impact > 8) play('hero_effort', p, .81, .92, .06);
    play('step_' + (e.surface || 'sand'), p, clamp(0.4 + e.impact / 10, 0.4, 1));
  });
  on('player:dodge', () => play('dodge', playerPos()));
  on('player:slide', (e) => {
    if (e.active) {
      play('slide_start', playerPos());
      S.slide = G.audio?.loop('slide_loop', 'dir:slide', { vol: 0.3 }) ?? null;
    } else S.slide = stopLoop(S.slide, 0.3);
  });
  on('player:wakeCatch', ({ gain }) => play('wake_catch', playerPos(), .92, .98 + gain * .01));
  on('player:launch', (e) => play('launch', playerPos(), clamp(0.4 + e.speed / 25, 0.4, 1.2)));
  on('player:grapple', (e) => {
    if (e.phase === 'throw') {
      play('whip_throw', playerPos());
      play('whip_crack', e, 0.8, 1, 0.14);
    } else if (e.phase === 'latch') play('whip_latch', e);
    else if (e.phase === 'pull') play('grapple_zip', playerPos());
    else {
      S.grappleRelease = S.t;
      play('cloth', playerPos(), 0.7);
    }
  });
  on('player:died', () => {
    play('player_death');
    S.slide = stopLoop(S.slide);
    S.beam = stopLoop(S.beam, .085);
  });
  on('player:respawn', () => play('respawn'));

  // --- combat ------------------------------------------------------------------------------
  on('combat:swing', (e) => {
    const p = e.attacker.pos;
    if (isPlayer(e.attacker)) {
      if (e.weapon === 'signal_burst') return;
      const cls = weaponClass(e.weapon);
      if (cls === 'whip') {
        play('whip_throw', p);
        play('whip_crack', p, 1, 1, 0.14);
        return;
      }
      play(swingFor(cls, !!e.heavy, e.combo), p);
      if (e.heavy) play('hero_effort', p, .96, .95);
      return;
    }
    enemySwing(e.attacker, e.weapon, !!e.heavy);
  });
  on('combat:shoot', (e) => {
    const a = e.attacker;
    const p = a.pos;
    let cls: string = weaponClass(e.weapon);
    if (!cls) {
      const d = def(a);
      const w = e.weapon.toLowerCase();
      cls = w.includes('rifle') || w.includes('jezail') || d?.archetype === 'shooter' ? 'rifle'
        : w.includes('javelin') || w.includes('spear') ? 'javelin'
        : d?.archetype === 'caster' ? 'pulse' : 'bow';
    }
    S.lastShot.set(a.id, { cls, t: S.t });
    const ch = clamp(e.charged ?? 1, 0.3, 1);
    switch (cls) {
      case 'rifle':
        play('rifle_shot', p);
        if (isPlayer(a)) {
          play('rifle_bolt', p, 0.8, 1, 0.55);
          engine()?.duckMusic(0.5);
        }
        break;
      case 'repeater': play('repeater_shot', p); break;
      case 'javelin': play('swing_spear', p, 1, 0.8); break;
      case 'pulse': play('echo_pulse', p); break;
      default:
        play('bow_release', p, 0.6 + 0.4 * ch);
        play('arrow_fly', p, 0.5 * ch, 1, 0.04);
    }
  });
  on('combat:hit', (e) => {
    const pos = { x: e.x, y: e.y, z: e.z };
    const ranged = e.kind === 'arrow' || e.kind === 'bullet';
    const byPlayer = isPlayer(e.attacker);
    if (isPlayer(e.target)) {
      if (e.blocked) {
        play('block', pos);
        return;
      }
      play('player_hurt', null, clamp(0.6 + e.amount / 40, 0.6, 1.1));
      if (baseId(e.attacker) === 'strider') play('strider_hit', pos);
      else if (e.kind === 'bullet') play('hit_flesh', pos, 0.6);
      return;
    }
    if (e.blocked) {
      play(e.kind === 'bullet' ? 'ricochet' : 'block', pos);
      if (byPlayer && ranged) play('hit_marker');
      return;
    }
    const vol = clamp(0.65 + e.amount / 80, 0.65, 1.2);
    if (isBoss(e.target) && e.weak) play('boss_core_hit', pos);
    else {
      const mat = material(e.target);
      play('hit_' + mat, pos, vol);
      if (baseId(e.target) === 'golem') play('hit_stone', pos, 0.5);
      if (e.weak && (mat === 'armor' || mat === 'stone' || mat === 'chitin') && !e.killed) play('armor_sheds', pos, .62);
    }
    if (e.kind === 'arrow') play('arrow_hit', pos, 0.7);
    if (e.crit || e.weak) play('hit_crit', pos, e.crit ? 1 : 0.6);
    if (byPlayer && ranged) play('hit_marker');
    if (byPlayer && e.killed) play('kill_confirm', null, 1, 1, 0.04);
  });
  on('combat:miss', (e) => {
    const s = S.lastShot.get(e.attacker.id);
    if (!s || S.t - s.t > 2.5) return;
    const hard = e.surface === 'rock' || e.surface === 'scree' || e.surface === 'road';
    if (s.cls === 'rifle' || s.cls === 'repeater') {
      if (hard) play('ricochet', e);
      else play('step_' + (e.surface ?? 'sand'), e, 1, 0.6);
    } else if (s.cls === 'bow' || s.cls === 'javelin') play(hard ? 'hit_stone' : 'arrow_stick', e, hard ? 0.4 : 0.8);
  });
  on('combat:state', (e) => {
    if (S.inCombat && !e.inCombat) {
      S.combatEnded = S.t;
      S.elites.clear();
    }
    S.inCombat = e.inCombat;
    resolveMusic(true);
  });
  on('actor:aggro', (e) => {
    const a = e.actor;
    if (isElite(a)) {
      S.elites.add(a.id);
      resolveMusic(true);
    }
    const id = baseId(a);
    const d = def(a);
    if (id === 'burrower' || d?.archetype === 'burrower') {
      if (!S.burrows.has(a.id)) {
        const h = G.audio?.loop('burrower_rumble', 'dir:burrow:' + a.id, { x: a.pos.x, y: a.pos.y, z: a.pos.z, vol: 0.9 });
        if (h) S.burrows.set(a.id, h);
      }
      return;
    }
    if (id === 'jackal' && ((a as any).rank === 'rare' || a.name === ENEMY.jackal.rare.name)) {
      play('jackal_howl', a.pos);
      return;
    }
    const bark = BARK_BY_ID[id] ?? (d ? BARK_BY_ARCH[d.archetype] : undefined);
    if (bark) play(bark, a.pos, isElite(a) ? 1.2 : 1, isElite(a) ? 0.85 : 1);
    if (id === 'rider' || d?.archetype === 'rider') play('camel_grunt', a.pos, 0.8, 1, 0.2);
  });
  on('actor:died', (e) => {
    const a = e.actor;
    S.elites.delete(a.id);
    const h = S.burrows.get(a.id);
    if (h) {
      h.stop(0.5);
      S.burrows.delete(a.id);
    }
    S.lastShot.delete(a.id);
    if (baseId(a) === 'cantor') {
      play('cantor_fall', a.pos);
      caption('The baton falls to stone', a.pos, 'signal');
      return;
    }
    if (isBoss(a)) return; // boss:defeated carries the mountain's death
    const id = baseId(a);
    const d = def(a);
    const list = DEATH_BY_ID[id] ?? (d ? DEATH_BY_ARCH[d.archetype] : a.kind === 'camel' ? ['camel_bellow'] : undefined);
    if (list) list.forEach((s, i) => play(s, a.pos, i ? 0.7 : 1, isElite(a) ? 0.85 : 1, i * 0.08));
    if (id === 'torspawn' && (a as any).rank === 'rare') play('slam', a.pos, 0.8);
  });

  // --- rpg / quests ------------------------------------------------------------------------
  on('rpg:xp', (e) => {
    if (e.amount > 0 && !S.inCombat) play('xp_tick', null, .55);
  });
  on('rpg:levelup', () => play('level_up'));
  on('rpg:loot', (e) => {
    const r = (e.rarity || '').toLowerCase();
    if (/gold|coin/.test(e.itemId)) play('coin');
    else play(r === 'epic' || r === 'legend' || r === 'legendary' ? 'loot_epic' : r === 'rare' ? 'loot_rare' : 'loot_common');
  });
  on('rpg:gold', (e) => play(e.amount < 0 ? 'ui_buy' : 'coin'));
  on('rpg:equip', (e) => {
    if (!e.itemId) { play('kit_fastener', null, .68, .92); return; }
    const id = e.itemId;
    const cls = weaponClass(id);
    const tone = /glass|mirr|signal|prism/.test(id) ? 'kit_glass'
      : cls === 'bow' || cls === 'whip' || e.slot === 'cloak' || e.slot === 'boots' ? 'kit_fastener'
        : cls || /iron|ward|strata|steel/.test(id) ? 'kit_metal' : 'kit_fastener';
    const level = WEAPON[id]?.level ?? 1;
    play(tone, null, .95, 1.06 - Math.min(.21, level * .014));
  });
  on('rpg:weapon', (e) => {
    const cls = e.itemId ? weaponClass(e.itemId) : '';
    const wasHolstered = S.holstered;
    S.weaponCls = cls;
    S.holstered = e.holstered;
    const p = playerPos();
    if (e.holstered && !wasHolstered) play('holster', p);
    else if (!e.holstered) {
      if (cls === 'rifle' || cls === 'repeater') play('rifle_bolt', p, 0.6);
      else if (cls === 'bow') play('cloth', p, 0.7);
      else play('draw_blade', p);
    }
  });
  on('quest:started', (e) => play(e.kind === 'happening' ? 'happening_horn' : 'quest_accept'));
  on('quest:progress', () => play('quest_progress'));
  on('quest:step', () => play('quest_progress'));
  on('quest:completed', () => play('quest_complete'));
  on('quest:failed', () => play('ui_error', null, 1, 0.8));
  // A story action can lead the movement or weather that earns a score.
  // Never pin the mixer until the next quest action. A player may spend
  // an hour hunting between hearing the Singer and reporting to Onnoway.
  on('story:music', ({ state }) => {
    const length = state === 'singer' ? 12 : state === 'combat' ? 5 : state === 'storm' ? 4 : 0;
    S.phrase = length ? { state, until: S.t + length } : null;
    // The live phase, wake, Heart and settling dust own the boss timeline.
    resolveMusic(true);
  });
  on('story:jump', () => {
    S.spireCues.length = 0;
    S.spireIgnited.clear();
    S.phrase = null;
    resolveMusic(true);
  });
  on('story:cue', (e) => {
    if (e.id === 'sleeper_wakes') {
      beginWake();
    } else if (e.id === 'brask_strike') {
      if (!G.titleActive && !G.paused && !inDungeon() && !streetSoundBusy()) life.braskStrike();
    } else if (e.id === 'uc_fifth_silence') {
      engine()?.setSilence(true);
    } else if (e.id.startsWith('spire_ignite')) {
      const id = e.arg ?? e.id.split(':')[1] ?? '';
      spireIgnite(id);
    } else if (e.id.startsWith('spire_charge')) play('spire_charge');
    else if (e.id === 'great_mural' || e.id === 'heart_taken') engine()?.focusCue(3.2);
  });

  // --- world -------------------------------------------------------------------------------
  on('world:discover', (e) => {
    play('discover');
    if (e.kind === 'spire' || e.kind === 'vista') play('signal_ping', null, 0.5, 1, 0.3);
  });
  on('world:collect', (e) => {
    const k = e.kind.toLowerCase();
    if (k.includes('shard')) play('shard_pickup');
    else if (k.includes('cache') || k.includes('chest')) play('cache_open');
    else play('loot_common');
  });
  on('world:interact', (e) => {
    const k = e.kind.toLowerCase();
    const p = playerPos();
    if (k.includes('door') || k.includes('gate')) play('door_grind', p);
    else if (k.includes('switch') || k.includes('lever')) play('switch_click', p);
    else if (k.includes('cache') || k.includes('chest')) play('cache_open');
    else if (k.includes('caller') || k.includes('thump')) play('caller_thump', p);
    else if (k.includes('spire') && !spireVoice(e.id)) play('spire_charge', p);
  });
  on('world:spire', (e) => {
    if (!e.lit) return;
    spireIgnite(e.id);
    warmSignalBurst();
  });
  on('world:happening', (e) => {
    if (e.phase === 'start') {
      S.happening = e.name || e.id;
      play('happening_horn');
    } else S.happening = '';
    resolveMusic(true);
  });
  on('world:weather', (e) => {
    S.weather = e.kind;
    S.weatherI = clamp(e.intensity, 0, 1);
    if (e.kind === 'lightning' && !G.titleActive && S.t >= S.victoryFrom && S.t >= S.bossWakeUntil) {
      const near = e.intensity > 0.6;
      const p = around(near ? 60 + Math.random() * 90 : 300 + Math.random() * 400);
      if (near) play('lightning_strike', p);
      play(near ? 'thunder_near' : 'thunder_far', p);
    }
  });
  on('world:timeOfDay', (e) => {
    S.mood = (e.mood || 'day').toLowerCase();
  });
  on('player:area', (e) => {
    if (e.biome === 'oasis') engine()?.prewarmSounds(LIFE_WARM);
  });
  on('dialog:open', () => {
    play('ui_open', null, .68);
    engine()?.focusCue(2.3);
  });
  on('dialog:close', () => play('ui_close', null, 0.8));
  on('shop:open', () => {
    play('ui_open');
  });
  on('shop:close', () => play('ui_close'));
  on('ui:open', (e) => {
    play(e.panel ? 'ui_open' : 'ui_close');
    if (!e.panel && !G.titleActive) warmSignalBurst();
    const muffle = !!e.panel && e.panel !== 'dialog' && e.panel !== 'shop';
    engine()?.setPaused(muffle && !G.titleActive);
  });
  on('game:pause', (e) => engine()?.setPaused(e.paused && !G.titleActive));

  on('fx:spawn', (e) => {
    if (e.kind.startsWith('uzur_')) { mountain(e); return; }
    switch (e.kind) {
      case 'pool_entry':
        play('land_water',e,clamp((e.scale??.7)*1.17,.3,1.13));
        break;
      case 'prism_arc':
      case 'echo_cord': {
        const isPrism = e.kind === 'prism_arc';
        if (e.tx === undefined || e.ty === undefined || e.tz === undefined || e.y - e.ty < (isPrism ? 11 : 6)) break;
        const pos = { x: e.tx, y: e.ty, z: e.tz };
        play(isPrism ? 'prism_ground' : 'listener_answer', pos);
        caption(isPrism ? 'Lightning striking the grounded glass' : 'A Listener answers', pos);
        break;
      }
      case 'rusk_snap':
        play(e.kind,e);
        caption('A snap high at Rusk’s shoulder',e,'danger');
        break;
      case 'rusk_stamp':
        play(e.kind,e);
        caption('A heel stamp in the grit',e,'danger');
        break;
      case 'rusk_spent':
        play(e.kind,e);
        caption('Rusk stumbles',e,'danger');
        break;
      case 'rusk_fall':
        play('rusk_fall', e);
        break;
      case 'rusk_land':
        play('rusk_land', e);
        caption('Rusk hits the ground', e, 'danger');
        break;
      case 'chitin':
        if (e.scale === 1.9 && e.dy === 1 && e.dx !== undefined) caption('A shell plate snaps and falls', e, 'danger');
        break;
      case 'signal_gather':
        play(signalBurstSound('gather', e.scale ?? 8), e);
        caption(e.scale === 8 ? 'A Voice gathers' : 'The Voices gather');
        break;
      case 'signal_burst':
        play(signalBurstSound('burst', e.scale ?? 8), e);
        caption('The Signal rings out');
        break;
      case 'cantor_erg': case 'cantor_marrow': case 'cantor_glass': case 'cantor_high': {
        const voice=e.kind.slice(7) as RoadVoice;
        const finalPhrase=G.dungeon?.cantor?.attack === 'crescendo';
        const source=finalPhrase ? (voice === 'high' ? 'the baton' : 'a hand') : 'the pillar';
        play(`voice_${voice}`, e, .91);
        caption(`${voiceName(voice)} rings from ${source}`, e, 'danger');
        break;
      }
      case 'cantor_hymn':
        play('cantor_baton', e);
        caption('The Cantor raises the baton', e, 'danger');
        break;
      case 'cantor_shift':
        play('tell_prism', e, .71, .84);
        caption('The echo crosses the chamber', e, 'danger');
        break;
      case 'cantor_silence':
        S.cantorQuietUntil = S.t + clamp(e.scale ?? 4.2, 1, 8);
        engine()?.setQuietRoom(true);
        caption('The chest opens in the silence', e, 'danger');
        break;
    }
  });

  // --- mounts, the Singer ------------------------------------------------------------------
  on('mount:on', (e) => {
    S.riding = e.kind;
    if (e.kind === 'camel') {
      play('camel_grunt', playerPos());
    } else if (e.kind === 'singer') {
      S.rumble = G.audio?.loop('singer_rumble', 'dir:singer', { vol: 0.8 }) ?? null;
      play('singer_song', null, 0.8);
    }
    resolveMusic(true);
  });
  on('mount:off', (e) => {
    S.riding = 'none';
    S.rumble = stopLoop(S.rumble, 1.5);
    if (e.thrown) {
      play('land_hard', playerPos());
      if (e.kind === 'camel') play('camel_bellow', playerPos());
    } else play('cloth', playerPos());
    resolveMusic(true);
  });
  on('singer:breach', (e) => {
    play('singer_breach', e, clamp(0.6 + e.size * 0.2, 0.6, 1.3));
    play('singer_song', e, 0.8, clamp(1.15 - e.size * 0.1, 0.8, 1.15), 0.8);
  });
  on('singer:hook', (e) => {
    const p = playerPos();
    switch (e.phase) {
      case 'call': play('caller_thump', p); break;
      case 'hooked': play('singer_hook', p); break;
      case 'climb':
        play('whip_pull', p);
        play('cloth', p, 0.8, 1, 0.2);
        break;
      case 'riding':
        if (!S.rumble) S.rumble = G.audio?.loop('singer_rumble', 'dir:singer', { vol: 0.8 }) ?? null;
        S.riding = 'singer';
        resolveMusic(true);
        break;
      case 'lost':
        S.rumble = stopLoop(S.rumble, 2);
        if (S.riding === 'singer') S.riding = 'none';
        play('singer_dive', p);
        resolveMusic(true);
        break;
    }
  });

  // --- boss --------------------------------------------------------------------------------
  on('boss:phase', (e) => {
    const name = (e.name || '').toLowerCase();
    if (name.includes('wake')) beginWake();
    else if (e.phase <= 0) {
      S.bossPhase = S.bossWakeUntil = S.wakeMuteUntil = -1;
      S.bossFinal = false;
      S.beam = stopLoop(S.beam, .08);
    } else {
      S.bossPhase = e.phase;
      S.bossFinal = name.includes('final') || name.includes('last') || e.phase >= 3;
      S.bossWakeUntil = -1;
      if (!G.dungeon?.cantor?.engaged) {
        engine()?.prewarmSounds(MOUNTAIN_WARM);
        play('boss_groan', mountainside(), .62);
      }
    }
    resolveMusic(true);
  });
  on('boss:stomp', (e) => {
    play('uzur_front', e, clamp(e.power, .36, 1.2), .91);
    caption('A heavy footfall', e);
  });
  on('boss:core', (e) => {
    // The actual fracture uses fx:spawn at the moving crystal. Do not replay it at a HUD core.
    if (e.broken) return;
    const cores: { id: string; pos: Vec3Like }[] = G.boss?.cores ?? [];
    play('boss_core_hit', cores.find(c => c.id === e.id)?.pos ?? playerPos());
  });
  on('boss:beam', (e) => {
    if (!e.on) { S.beam = stopLoop(S.beam, .085); return; }
    const ground = { x: e.tx, y: e.ty + .33, z: e.tz };
    if (!S.beam) {
      const cantor = G.dungeon?.cantor?.engaged;
      S.beam = G.audio?.loop(cantor ? 'boss_beam' : 'uzur_sweep', 'director:sweep', { ...ground, vol: cantor ? .49 : .75 }) ?? null;
      engine()?.focusCue(.94);
      caption(cantor ? 'The Cantor sweeps its beam' : 'A sweep cuts the ground', ground, 'danger');
    } else S.beam.setPos(ground.x, ground.y, ground.z);
  });
  on('boss:defeated', () => {
    S.beam = stopLoop(S.beam, .086);
    S.bossPhase = -1;
    S.bossFinal = false;
    if (S.victoryUntil < S.t) {
      S.victoryFrom = S.t + 15;
      S.victoryUntil = S.victoryFrom + 60;
    }
    resolveMusic(true);
  });
}

/** Non-player attacks by archetype. */
function enemySwing(a: ActorRef, weapon: string, heavy: boolean) {
  const p = a.pos;
  const id = baseId(a);
  const d = def(a);
  const w = (weapon || '').toLowerCase();
  if (id === 'sleeper' || id === 'cantor') {
    const cue = id === 'cantor' ? cantorDecision(w) : undefined;
    if (cue) {
      play(cue[0], p);
      caption(cue[1], p, 'danger');
    }
    return;
  }
  switch (id || d?.archetype) {
    case 'glassling': play('skitter_attack', p, 1, 1.2); play('glass_tinkle', p, 0.6); return;
    case 'torspawn': play('torspawn_grind', p); play('swing_heavy', p, 0.8, 0.7); return;
    case 'duneray': play('ray_swoop', p); return;
    case 'golem': play(heavy ? 'golem_slam' : 'swing_heavy', p, 1, heavy ? 1 : 0.7); if (!heavy) play('golem_groan', p, 0.5); return;
    case 'warden': play(heavy ? 'warden_charge' : 'swing_maul', p); return;
    case 'strider':
    case 'charger':
      if (w.includes('paw')) play('strider_paw', p);
      else if (heavy || w.includes('charge')) play('strider_charge', p);
      else play('swing_heavy', p, 1, 0.7);
      return;
  }
  switch (d?.archetype) {
    case 'crawler': play('skitter_attack', p); return;
    case 'hound': play('jackal_yip', p); return;
    case 'burrower': play('burrower_erupt', p); return;
    case 'flyer': play('kite_dive', p); return;
    case 'caster': play('echo_pulse', p); return;
    case 'brute': play(heavy ? 'slam' : 'swing_heavy', p); return;
    case 'rider': play('swing_spear', p, 1, 0.9); return;
  }
  const cls = weaponClass(weapon);
  play(swingFor(cls || (w.includes('spear') || w.includes('lance') ? 'spear' : ''), heavy, 0), p);
  if (Math.random() < 0.35) play('human_grunt', p, 0.8);
}

// ---------------------------------------------------------------------------------------------
// Music resolution
// ---------------------------------------------------------------------------------------------

function wantedMusic(): [MusicState, number] {
  const t = S.t;
  if (G.titleActive) return ['title', 1.25];
  if (t < S.victoryFrom) return ['none', .12];
  if (t < S.victoryUntil && !S.inCombat) return ['victory', 3];
  if (t < S.bossWakeUntil) return ['boss_wake', .14];
  const cantor = G.dungeon?.cantor;
  if (cantor?.engaged) return [cantor.phase >= 3 ? 'boss_final' : 'boss', .75];
  if (G.boss?.active) {
    // The second movement begins as the chest opens, including on Continue.
    const final = G.boss.id === 'sleeper' ? G.boss.phase >= 2 : S.bossFinal;
    return [final ? 'boss_final' : 'boss', 1.2];
  }
  if (S.riding === 'singer') return ['singer', 4];
  if (S.inCombat || t - S.combatEnded < 4) {
    const elite = S.elites.size > 0 || (!!S.happening && S.inCombat);
    return [elite ? 'elite' : 'combat', S.inCombat ? 0.6 : 4];
  }
  if (inDungeon()) return ['dungeon', 4];
  if (S.phrase && t < S.phrase.until) return [S.phrase.state, 1.25];
  if ((S.weather === 'storm' || S.weather === 'lightning') && S.weatherI > 0.45) return ['storm', 4];
  if (/storm/i.test(S.happening)) return ['storm', 4];
  const p = playerPos();
  if (p && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < TOWN.r + 6) return ['town', 4];
  return ['explore', 5];
}

function resolveMusic(force = false) {
  try {
    const [state, fade] = wantedMusic();
    const e = engine();
    if (e) {
      const p = playerPos();
      let voices = 0;
      ROAD_VOICES.forEach((voice, i) => {
        if (G.story?.has?.(`spire_lit:${VOICE_SPIRE[voice]}`)) voices |= 1 << i;
      });
      const cantor = G.dungeon?.cantor;
      const legs = (G.uzur?.cores ?? []).slice(0, 4) as { broken: boolean }[];
      e.setScoreScene({
        biome: p ? biomeAt(p.x, p.z) : 'road', voices,
        room: G.dungeon?.room?.id ?? '', cantor: !!cantor?.engaged, cantorPhase: cantor?.phase ?? 0,
        encounter: G.threats?.duel?.eliteId ?? '', legsBroken: legs.reduce((mask, leg, i) => leg.broken ? mask | (1 << i) : mask, 0),
      });
    }
    if (!force && state === S.lastMusic) return;
    S.lastMusic = state;
    if (e) e.setAutoMusic(state, fade);
    else if (G.audio && G.audio.music !== state) G.audio.setMusic(state, fade);
  } catch (err) {
    warnOnce('music', err);
  }
}

// ---------------------------------------------------------------------------------------------
// Per frame
// ---------------------------------------------------------------------------------------------

const WIND_BASE: Record<string, number> = { oasis: 0.2, erg: 0.6, wormgrave: 0.5, glass: 0.35, redwall: 0.45, sleeper: 0.55, road: 0.4 };
const HEAT_BASE: Record<string, number> = { oasis: 0.1, erg: 0.4, wormgrave: 0.15, glass: 0.7, redwall: 0.3, sleeper: 0.1, road: 0.25 };
const WATER_SPOTS: [number, number][] = [[POOL.x, POOL.z], [POI.dry_sister.x, POI.dry_sister.z], [POI.mirror_pool.x, POI.mirror_pool.z]];

function updateAmbience() {
  const a = G.audio;
  const p = playerPos();
  if (!a || !p) return;
  const dun = !G.titleActive && inDungeon();
  const biome = biomeAt(p.x, p.z);
  const m = S.mood;
  const night = m.includes('night') ? 0.8 : /dusk|dawn|evening|twilight/.test(m) ? 0.35 : 0;
  const stormy = S.weather === 'storm' || S.weather === 'lightning' ? S.weatherI : 0;
  if (G.titleActive) {
    amb.wind = .31;
    amb.storm = amb.town = amb.water = amb.night = amb.heat = amb.cave = 0;
  } else if (S.t < S.victoryFrom) {
    amb.wind = .12;
    amb.storm = amb.town = amb.water = amb.night = amb.heat = amb.cave = 0;
  } else if (dun) {
    amb.wind = 0;
    amb.storm = 0;
    amb.town = 0;
    amb.water = 0;
    amb.night = 0;
    amb.heat = 0;
    amb.cave = 1;
  } else {
    const alt = clamp((p.y - 5) / 40, 0, 0.3);
    amb.wind = clamp((WIND_BASE[biome] ?? 0.4) + alt + (S.weather === 'wind' ? 0.35 * S.weatherI : 0) + 0.3 * stormy, 0, 1);
    amb.storm = stormy;
    amb.town = .46 * (1 - smooth(22, 67, Math.hypot(p.x - TOWN.x, p.z - TOWN.z)));
    let w = 0;
    for (const [x, z] of WATER_SPOTS) w = Math.max(w, 1 - smooth(6, 30, Math.hypot(p.x - x, p.z - z)));
    amb.water = w;
    amb.night = night;
    amb.heat = night > 0.5 ? 0 : (HEAT_BASE[biome] ?? 0.2) * (1 - stormy) * (1 - night);
    amb.cave = 0;
  }
  a.setAmbience(amb);
  const e = engine();
  if (e) {
    const space: ReverbSpace = dun ? 'cave' : biome === 'redwall' ? 'canyon' : 'open';
    e.setSpace(space, 3);
  }
}

let lastBurrowCheck = 0;

/** Call once per frame. Drives listener, loops, ambience, music resolution; runs G.audio.update. */
export function directorUpdate(dt: number): void {
  const a = G.audio;
  if (!a) return;
  try {
    if (!(dt > 0) || !Number.isFinite(dt)) dt = 0;
    if (dt > 0.25) dt = 0.25;
    S.t += dt;
    const cantorPause = G.dungeon?.cantor?.silent ?? S.t < S.cantorQuietUntil;
    const silent = !G.titleActive && (!!G.dungeon?.silence || S.t < S.wakeMuteUntil);
    engine()?.setSilence(silent);
    engine()?.setQuietRoom(!G.titleActive && cantorPause);
    const m = G.motor;

    // Listener: at the player's head when we have one, facing the camera's view yaw.
    const yaw = G.cam?.yaw ?? m?.yaw ?? 0;
    if (m && m.pos) a.setListener(m.pos.x, m.pos.y + 1.6, m.pos.z, yaw);
    else if (G.camera) a.setListener(G.camera.position.x, G.camera.position.y, G.camera.position.z, yaw);
    if (!G.titleActive) physicalVoices();

    if (m?.pos && !G.titleActive && !G.paused && !silent) {
      field.update(m.pos, G.threats?.warnings ?? [], G.wakes?.list ?? []);
      if (!inDungeon()) life.update(dt, m.pos, streetSoundBusy());
    }

    if (S.slide && m) {
      const sp = m.speed || 0;
      S.slide.set(clamp(0.25 + sp / 16, 0, 1.2), 0.75 + clamp(sp / 25, 0, 0.7));
    }
    const singer = G.singer;
    if (S.rumble && S.riding === 'singer' && singer?.headPos) {
      const p = singer.headPos;
      const speed = singer.speed ?? 12;
      S.rumble.setPos(p.x, p.y, p.z);
      S.rumble.set(clamp(.45 + speed * .036, .4, 1.1), singer.riderDucked ? .69 : .77 + speed * .014);
      if (singer.surging && !S.singerSurge) play('singer_surge', p);
      if (singer.riderDucked && !S.singerDive) play('singer_dive', p, .83);
      S.singerSurge = !!singer.surging;
      S.singerDive = !!singer.riderDucked;
    } else S.singerSurge = S.singerDive = false;

    // Burrowers: their rumble follows the fin under the sand.
    if (S.burrows.size && S.t - lastBurrowCheck > 0.1) {
      lastBurrowCheck = S.t;
      for (const [id, h] of S.burrows) {
        const act = G.actors?.get?.(id);
        if (!act || !act.alive) {
          h.stop(0.6);
          S.burrows.delete(id);
        } else h.setPos(act.pos.x, act.pos.y, act.pos.z);
      }
    }

    // Bow draw creak (no event for it: read the input while a bow is out).
    if (S.weaponCls === 'bow' && !S.holstered && G.input?.gameplayEnabled && G.input.pressed('attack')) play('bow_draw', playerPos(), 0.8);

    S.ambTimer -= dt;
    if (S.ambTimer <= 0) {
      S.ambTimer = 0.25;
      updateAmbience();
    }
    S.musicTimer -= dt;
    if (S.musicTimer <= 0) {
      S.musicTimer = 0.25;
      resolveMusic(false);
    }

    // Storm thunder bed.
    const stormy = S.weather === 'storm' || S.weather === 'lightning' ? S.weatherI : 0;
    if (stormy > .4 && !G.titleActive && !inDungeon() && S.t >= S.victoryFrom && S.t >= S.bossWakeUntil) {
      S.thunderTimer -= dt;
      if (S.thunderTimer <= 0) {
        S.thunderTimer = 12 + Math.random() * 25 * (1.4 - stormy);
        if (Math.random() < 0.2 * stormy) {
          const p = around(80 + Math.random() * 120);
          play('lightning_strike', p, 0.8);
          play('thunder_near', p);
        } else play('thunder_far', around(300 + Math.random() * 500));
      }
    }

    a.update(dt);
  } catch (err) {
    warnOnce('update', err);
  }
}

/** Director controls for the rest of the game. */
export const director = {
  /** Force a music state (e.g. 'title' on the title screen); null hands control back to the director. */
  pinMusic(state: MusicState | null, fade = 2): void {
    const e = engine();
    if (e) e.pinMusic(state, fade);
    else if (G.audio) G.audio.setMusic(state ?? 'none', fade);
    if (state === null) resolveMusic(true);
  },
  /** Re-evaluate music now (after teleports, cutscenes). */
  refresh(): void {
    resolveMusic(true);
    updateAmbience();
  },
  /** Debug view of the director's inputs. */
  get state() {
    return { ...S, burrows: S.burrows.size, wanted: wantedMusic()[0] };
  },
};
