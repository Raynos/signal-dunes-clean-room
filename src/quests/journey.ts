import { G } from '../core/g';
import type { InputDevice } from '../core/contracts';
import { requestSave } from '../rpg/save';

export interface JourneySummary {
  level: number;
  elapsed: number;
  deaths: number;
  roadSaves: number;
  shards: number;
  tablets: number;
  vistas: number;
  caches: number;
  hunts: number;
  sideStories: number;
  oldSalt: boolean;
}

type Lesson = 'move' | 'attack' | 'dodge' | 'lock' | 'drink' | 'lash' | 'draw' | 'holster';
const FINAL = 'main_10_long_signal';
const LESSONS: Record<Lesson, Record<InputDevice, string>> = {
  move: { kbm: 'WASD to move • Mouse to look', gamepad: 'Left stick to move • Right stick to look', touch: 'Left stick to move • Drag on the right to look' },
  attack: { kbm: 'Left click to cut. Start with one skitter.', gamepad: 'RT to cut. Start with one skitter.', touch: 'Tap the blade to cut. Start with one skitter.' },
  dodge: { kbm: 'Tap Shift across the attack when it rears.', gamepad: 'Tap B across the attack when it rears.', touch: 'Tap Dodge across the attack when it rears.' },
  lock: { kbm: 'Press T to keep the skitter in view.', gamepad: 'Click the right stick to keep the skitter in view.', touch: 'Tap a skitter to keep it in view.' },
  drink: { kbm: 'Press H to drink when you’re hurt.', gamepad: 'D-pad up to drink when you’re hurt.', touch: 'Tap the waterskin to drink when you’re hurt.' },
  lash: { kbm: 'Frame the load loop and press right click to lash it.', gamepad: 'Frame the load loop and press LT to lash it.', touch: 'Frame the load loop, then tap the lash.' },
  draw: { kbm: 'Tab to draw the bow. Hold left click, aim, and release.', gamepad: 'D-pad right draws the bow. Hold RT, aim, and release.', touch: 'Tap Swap to draw the bow. Hold the arrow, aim, and release.' },
  holster: { kbm: 'Tab to put the bow away and look around.', gamepad: 'D-pad right to put the bow away.', touch: 'Tap Swap to put the bow away and look around.' },
};

/** Records this expedition, and pays attention to lessons the player has already used. */
export class Journey {
  elapsed = 0;
  deaths = 0;
  private lessons = new Set<Lesson>();
  private mountedDistance = 0;
  private introT = 1;
  private completion: JourneySummary | null = null;
  private oldSaltQueued = false;
  private x = NaN;
  private z = NaN;

  constructor() {
    G.events?.on('player:died', () => {
      if (G.trials?.current) return;
      this.deaths++;
      requestSave();
    });
    G.events?.on('singer:hook', ({ phase }) => {
      if ((phase === 'call' || phase === 'riding') && G.story?.has('sleeper_awake') && !G.story?.has('sleeper_defeated')) G.story.set('singer_finale_called');
    });
    G.events?.on('story:flag', ({ flag, value }) => {
      if (flag === 'caravans_return' && value && G.story?.has('game_complete')) this.oldSaltQueued = true;
    });
    G.events?.on('quest:completed', ({ id }) => {
      if (id !== FINAL || this.completion) return;
      this.completion = this.summary();
      G.events?.emit('story:cue', { id: 'journey_completed' });
      requestSave();
    });
  }

  summary(): JourneySummary {
    const inventory = G.collectibles?.counts?.();
    const quests = G.quests?.journal?.();
    return {
      level: Number(G.rpg?.level) || 1,
      elapsed: this.elapsed,
      deaths: this.deaths,
      roadSaves: Math.max(0, Number(G.story?.get?.('caravans_saved')) || 0) + Number(!!G.story?.has('intercept_saved')),
      shards: inventory?.shard.have ?? 0,
      tablets: inventory?.tablet.have ?? 0,
      vistas: inventory?.vista.have ?? 0,
      caches: inventory?.cache.have ?? 0,
      hunts: G.bounties?.list?.().filter((b: { kind: string; state: string }) => b.kind === 'elite' && b.state === 'done').length ?? 0,
      sideStories: quests?.byKind?.side?.completed.length ?? 0,
      oldSalt: !!G.story?.has('caravans_return'),
    };
  }

  get completed(): JourneySummary | null { return this.completion; }

  get raceBest(): number | null { return Number(G.story?.get('dry_run_best')) || null; }

  retryRace(): boolean {
    if (G.quests?.currentStep('side_dry_run')?.id !== 'mount' || !G.story?.has('dry_run_retry') || G.player?.alive === false) return false;
    const did = !!G.camels?.restartRace?.();
    if (did) G.story?.set('dry_run_retry', false);
    return did;
  }

  private teach(lesson: Lesson): boolean {
    if (this.lessons.has(lesson)) return false;
    this.lessons.add(lesson);
    const device = G.input?.device ?? 'kbm';
    const hud = G.ui?.hud;
    if (typeof hud?.lesson === 'function') hud.lesson(lesson);
    else G.events?.emit('ui:toast', { text: LESSONS[lesson][device], kind: 'info' });
    this.introT = 4.5;
    return true;
  }

  update(dt: number): void {
    if (G.trials?.current || G.paused || dt <= 0) return;
    this.elapsed += dt;
    const pos = G.motor?.pos;
    if (!pos || !G.input) return;
    const st = G.quests?.currentStep('main_01_dead_air')?.id;
    const town = G.quests?.currentStep('main_02_lastwater')?.id;
    this.mountedRide(pos.x, pos.z, dt);
    this.returnOldSalt();
    this.introT -= dt;
    if (this.introT > 0 || G.dialog?.isOpen || G.motor?.state === 'dead') return;
    if (st === 'wreck') {
      const d = Math.hypot(pos.x - 9, pos.z - 210);
      if (G.motor?.speed > 2) this.lessons.add('move');
      if (G.input.pressed('attack')) this.lessons.add('attack');
      if (G.input.pressed('lock')) this.lessons.add('lock');
      if (G.input.pressed('dash')) this.lessons.add('dodge');
      if (this.teach('move')) return;
      if (d < 29 && this.teach('attack')) return;
      if (d < 20 && G.combat?.inCombat && this.teach('dodge')) return;
      if (d < 20 && this.teach('lock')) return;
    }
    if ((st === 'first_sight' || st === 'last_well') && G.rpg?.countItem?.('waterskin')) this.teach('drink');
    if (town === 'load') this.teach('lash');
    if (town === 'practice') this.teach('draw');
    if (town === 'archivist' && G.combat?.stance === 'ranged') this.teach('holster');
  }

  private mountedRide(x: number, z: number, dt: number): void {
    if (G.story?.has('camel_first_ride')) return;
    const delta = Math.hypot(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    if (!G.camels?.riding || !Number.isFinite(delta) || delta > dt * 24 + 0.4) return;
    this.mountedDistance += delta;
    if (this.mountedDistance >= 35) {
      G.story?.set('camel_first_ride');
      requestSave();
    }
  }

  private returnOldSalt(): void {
    if (!this.oldSaltQueued || G.dialog?.isOpen || G.motor.state === 'dead') return;
    // A postgame Continue may start at a distant camp. The lead is
    // visible for only ten seconds, so wait for the player to meet Imra.
    const imra = G.npcs?.get?.('imra');
    if (!imra || G.motor.pos.distanceToSquared(imra.pos) > 4 * 4) return;
    this.oldSaltQueued = false;
    G.events?.emit('story:cue', { id: 'old_salt_reunion' });
    requestSave();
  }

  serialize(): unknown {
    return { elapsed: this.elapsed, deaths: this.deaths, lessons: [...this.lessons], mountedDistance: this.mountedDistance, completed: this.completion, oldSaltQueued: this.oldSaltQueued };
  }

  deserialize(data: unknown): void {
    this.reset();
    const d = data as any;
    this.elapsed = Number.isFinite(d?.elapsed) ? Math.max(0, d.elapsed) : 0;
    this.deaths = Number.isFinite(d?.deaths) ? Math.max(0, Math.floor(d.deaths)) : 0;
    this.mountedDistance = Number.isFinite(d?.mountedDistance) ? Math.max(0, Math.min(35, d.mountedDistance)) : 0;
    for (const l of Array.isArray(d?.lessons) ? d.lessons : []) if (Object.hasOwn(LESSONS, l)) this.lessons.add(l);
    this.oldSaltQueued = d?.oldSaltQueued === true && !!G.story?.has('game_complete') && !!G.story?.has('caravans_return');
    const s = d?.completed;
    if (s && Number.isFinite(s.elapsed) && Number.isFinite(s.level)) this.completion = { ...this.summary(), ...s };
    if (!this.completion && G.story?.has('game_complete')) this.completion = this.summary();
    // Old campaigns had already ridden Patience by the Razor.
    if (G.quests?.status('main_03_first_voice') === 'done' || G.quests?.stepIndex('main_03_first_voice') >= 2) {
      G.story?.set('camel_first_ride');
    }
    // Earlier campaigns stored the earned Pulpit gate step before Rusk had a persistent outcome.
    const banner = 'main_07_hollow_banner';
    if (G.quests?.status(banner) === 'done' || G.quests?.stepIndex(banner) >= 2) G.story?.set('rusk_defeated');
    if (G.story?.has('sleeper_awake') && G.singer?.riding) G.story?.set('singer_finale_called');
  }

  reset(): void {
    this.elapsed = 0;
    this.deaths = 0;
    this.lessons.clear();
    this.mountedDistance = 0;
    this.introT = 1;
    this.completion = null;
    this.oldSaltQueued = false;
    this.x = NaN;
    this.z = NaN;
  }
}
