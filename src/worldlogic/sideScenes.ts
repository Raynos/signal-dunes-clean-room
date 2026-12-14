import { G } from '../core/g';
import { POI } from '../world/zone';
import { EVACUATION_WRECK, type Aftermath } from '../quests/aftermath';
import { CaravanEvent } from '../quests/caravanEvent';
import type { Interactables } from './interact';
import type { Routes } from './routes';
import { standNear, Walker, type WalkerDef } from './walkers';

export interface SideScene {
  id: string;
  quest: string;
  x: number; z: number;
  model: string;
  description: string;
  active: boolean;
}

// Match the sound origin, read radius and visible objects to clear ground
// beside the Pilgrim’s tent and the two survey crates.
const BELL = { x: 62.4, z: -144.2 };
const RUBBING = { x: 56.3, z: -215.2 };

const SCENES: readonly Omit<SideScene, 'active'>[] = [
  { id: 'hask_race_notes', quest: 'side_dry_run', x: 19.08, z: 6.45, model: 'race_notches', description: 'Fresh timing marks are cut into Hask’s rail.' },
  { id: 'nettle_braid_sample', quest: 'side_gut_and_glass', x: -23.8, z: 0.3, model: 'braided_fall', description: 'Nettle has hung the new braid under her awning.' },
  { id: 'brask_stock_stamp', quest: 'side_proving', x: 7.2, z: 23.3, model: 'proved_jezail', description: 'Brask has stamped the proved barrel.' },
  { id: 'hull_full_cistern', quest: 'side_water_run', x: -52, z: -110, model: 'full_cistern', description: 'The Hull’s cistern has water again.' },
  { id: 'imra_lead_rope', quest: 'side_lost_string', x: -16.1, z: 52.15, model: 'old_salt_trace', description: 'The repaired trace is hanging at the gate.' },
  { id: 'onnoway_rubbing_board', quest: 'side_rubbings', x: -15.8, z: -7.4, model: 'rubbing_wall', description: 'A long rubbing joins the marks from the twelve tablets.' },
  { id: 'jun_tally', quest: 'side_cutters', x: 103.8, z: 129.1, model: 'cutter_spear_rack', description: 'Two tools are at work. Ilo’s place is laid out by the lamp.' },
  { id: 'kesh_changed_flag', quest: 'side_hole_in_flag', x: 170.4, z: 83.8, model: 'plain_flag', description: 'Kesh has raised an undyed flag above his fire.' },
  { id: 'ysolde_restored_nests', quest: 'side_kite_eggs', x: -91.3, z: -197, model: 'aerie_nest', description: 'Ysolde has lined a place for the returned eggs.' },
  { id: 'pilgrim_bell', quest: 'side_vigil', ...BELL, model: 'vigil_bell', description: 'The bell’s echo can be heard among the standing stones.' },
  { id: 'rahe_courier_name', quest: 'found_sealed_letter', x: -1, z: 3, model: 'courier_ledger', description: 'Rahe wrote Mardin’s name in the ledger with a full line to himself.' },
  { id: 'surveyor_scar', quest: 'found_survey', ...RUBBING, model: 'survey_rubbing', description: 'The two surveys line up against the new scar.' },
];

const CUTTERS: readonly WalkerDef[] = [
  { id: 'bram', name: 'Bram', role: 'Saltcutter', kind: 'drover', seed: 1804, color: 0xb8a58a, kit: 'felt cuffs and a wooden lever', pace: 1.62,
    wardrobe: { trim: 0x666671, head: 'wrap', garment: 'jacket', gear: 'lever' }, start: { x: 132, z: 180 } },
  { id: 'suni', name: 'Suni', role: 'Saltcutter', kind: 'villager', seed: 2805, color: 0xa7726e, kit: 'red mask and wrapped hands', pace: 1.82,
    wardrobe: { trim: 0x985841, head: 'wrap', garment: 'jacket', gear: 'pouch', veil: true }, start: { x: 96, z: 170 } },
];
const HOUSEHOLD: readonly WalkerDef[] = [
  { id: 'luma', name: 'Luma', role: 'Hull household', kind: 'villager', seed: 6108, color: 0x9a7b4f, kit: 'ocher headwrap, goatskin cup', pace: 1.69,
    wardrobe: { trim: 0x85523c, head: 'turban', garment: 'sash', gear: 'cup' }, start: { x: -81, z: 62 } },
  { id: 'enn', name: 'Enn', role: 'Hull household', kind: 'drover', seed: 7518, color: 0x858c77, kit: 'reed bundle and wet scarf', pace: 1.6,
    wardrobe: { trim: 0x705d39, head: 'wrap', garment: 'sash', gear: 'reeds' }, start: { x: -86, z: 57 } },
];
const DROVERS = [
  { id: 'salek', name: 'Salek', role: 'Lead drover', kind: 'drover', seed: 8289, color: 0x5a738e, kit: 'sun-faded indigo headcloth and torn lead trace', pace: 1.71,
    wardrobe: { trim: 0xa79873, head: 'wrap', garment: 'shawl', gear: 'trace' } },
  { id: 'nadi', name: 'Nadi', role: 'Wagon mechanic', kind: 'villager', seed: 8973, color: 0xb18a4b, kit: 'ochre sash, copper shears and a rag at the knee', pace: 1.79,
    wardrobe: { trim: 0x7f553f, head: 'turban', garment: 'apron', gear: 'shears' } },
] as const;

export class SideScenes {
  readonly markers: SideScene[] = SCENES.map((s) => ({ ...s, active: false }));
  readonly people: Walker[] = [];
  private elapsed = 0;
  private tick = 0;
  private started = new Set<string>();
  private roadCamp = '';
  private roadCrew: Walker[] = [];
  private roadHome = false;
  private roadRetry = 0;

  constructor(private readonly interact: Interactables, private readonly routes: Routes) {
    this.register();
    G.events?.on('world:interact', ({ id }) => {
      if (id === 'cutter_bram' || id === 'cutter_suni') G.story?.set(`found:${id}`);
      if (id === 'hull_cistern') G.story?.set('hull_cistern_full');
    });
  }

  private register(): void {
    this.interact.add({ id: 'hull_water', kind: 'water', group: 'world', x: -52, z: -110, radius: 3, prompt: 'Refill at the Hull’s cistern',
      enabled: () => !!G.story?.has('hull_cistern_full') || !!G.quests?.isDone('side_water_run'),
      onUse: () => { G.rpg?.refillWaterskin(); return true; },
    });
    this.interact.add({ id: 'ysolde_clutch', kind: 'read', group: 'world', x: -91.3, z: -197, radius: 1.65, prompt: 'Listen at the nest',
      enabled: () => !!G.quests?.isDone('side_kite_eggs'),
      onUse: () => this.read(G.story?.has('sleeper_defeated') ? 'Three light taps. A pause. One last knock from the darkest shell.' : 'A warm hollow in the straw. Two pairs of blue shells shift as the ground hums.'),
    });
    this.interact.add({ id: 'kesh_hem', kind: 'read', group: 'world', x: 170.4, z: 83.8, radius: 1.9, prompt: 'Look at the plain cloth',
      enabled: () => !!G.quests?.isDone('side_hole_in_flag'),
      onUse: () => this.read(G.story?.has('sleeper_defeated') ? 'Small footprints run from the road to the fire. A child’s handprint stains the hem.' : 'A row of small stitches. The last one pulls the corner out of square.'),
    });
    this.interact.add({ id: 'ring_vigil_bell', kind: 'bell', group: 'world', ...BELL, radius: 2.7, prompt: 'Ring the Pilgrim’s bell',
      enabled: () => !!G.rpg?.hasItem('listening_bell'), onUse: () => this.bell(),
    });
    this.interact.add({ id: 'courier_ledger', kind: 'read', group: 'world', x: -1, z: 3, radius: 2.6, prompt: 'Read Mardin’s name in the ledger',
      enabled: () => !!G.quests?.isDone('found_sealed_letter'), onUse: () => this.read('Mardin. Twenty years old. Held the Red Road post through three storms.'),
    });
    this.interact.add({ id: 'survey_rubbing', kind: 'read', group: 'world', ...RUBBING, radius: 2.8, prompt: 'Lay the survey rubbing over its stakes',
      enabled: () => !!G.quests?.isDone('found_survey'), onUse: () => this.read(G.story?.has('sleeper_defeated') ? 'The three stakes align with the mountain’s old shadow. The rock face lies farther south now.' : 'The two rubbings agree on the stakes. The rock has drifted forty paces.'),
    });
    this.interact.add({ id: 'onnoway_voice_fragment', kind: 'read', group: 'world', x: -16.7, z: -7.4, radius: 2.5, prompt: 'Play the Voices from your rubbings',
      enabled: () => (G.collectibles?.counts?.().tablet.have ?? 0) >= 4, onUse: () => !!G.collectibles?.playVoices?.(),
    });
  }

  private read(text: string): boolean { G.events?.emit('ui:toast', { text, kind: 'info' }); return true; }

  private bell(): boolean {
    const {x, z} = BELL, y = G.terrain?.heightAt?.(x, z) ?? 0;
    G.audio?.play('town_chime', { x, y: y + 1.1, z, vol: 0.8 });
    if (!G.story?.has('sleeper_defeated')) G.audio?.play('town_chime', { x: 101, z: -150, y: y + 6, vol: 0.6, delay: 1.1, pitch: 0.56 });
    return this.read(G.story?.has('sleeper_defeated') ? 'The sound goes out across the scar and thins to wind.' : 'The bell rings once. Far away, the slope sends one low note back.');
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.tick -= dt;
    if (this.tick > 0) return;
    this.tick = 1;
    const q = G.quests;
    if (!q) return;
    for (const mark of this.markers) mark.active = q.isDone(mark.quest) || (mark.id === 'hull_full_cistern' && G.story?.has('hull_cistern_full')) || (mark.id === 'imra_lead_rope' && G.story?.has('caravans_return'));
    for (const d of CUTTERS) {
      const found = !!G.story?.has(`found:cutter_${d.id}`);
      if (!found && !q.isActive('side_cutters') && !q.isDone('side_cutters')) continue;
      const a = this.aliveAt(d);
      if ((q.isDone('side_cutters') || q.currentStep('side_cutters')?.id === 'tally') && !this.started.has(d.id)) {
        const alreadyHome = this.elapsed < 3 && q.isDone('side_cutters');
        const to = standNear(99 + (d.id === 'suni' ? 2 : 0), 131, 5);
        if (alreadyHome) a.pos.copy(to);
        else a.path.start(a, to, this.routes);
        this.started.add(d.id);
      }
      a.stance = a.path.moving ? 'idle' : found || q.isDone('side_cutters') ? 'work' : 'sit';
      a.gesture = a.path.moving ? 'carry_tools' : found ? 'work_salt' : 'rest';
    }
    if (q.isDone('side_water_run')) for (const d of HOUSEHOLD) {
      const a = this.aliveAt(d);
      a.task = 'water the seedlings'; a.gesture = 'pour_cups'; a.stance = 'work';
      a.facing = POI.dry_sister;
    }
    this.survivors();
  }

  private survivors(): void {
    const aftermath = (G.happenings?.aftermath ?? []) as Aftermath[];
    const lost = aftermath.find((a) => a.id === EVACUATION_WRECK && a.outcome === 'lost') ??
      aftermath.find((a) => a.id === 'caravan_attack' && a.outcome === 'lost');
    const shelter = lost?.markers.find((m) => m.kind === 'survivors');
    const home = CaravanEvent.shadeSpot;
    const p = G.motor?.pos;
    if (shelter) {
      const key = `${shelter.x},${shelter.z}`;
      if (key === this.roadCamp || !p || Math.hypot(shelter.x - p.x, shelter.z - p.z) > 115) return;
      this.clearCrew();
      this.roadCamp = key;
      this.roadHome = false;
      this.makeCrew(shelter);
      return;
    }
    if (!this.roadCrew.length && G.story?.has('caravan_rescued_once')) {
      this.roadHome = true;
      this.makeCrew({ x: home.x, z: home.z + 1.2 });
    }
    this.roadCamp = '';
    this.roadHome = true;
    this.roadRetry--;
    for (const [i, a] of this.roadCrew.entries()) {
      const to = standNear(home.x + (i - 0.5) * 1.9, home.z + 1.2, 3);
      if (!a.path.moving && this.roadRetry <= 0 && a.pos.distanceTo(to) > 2.8) {
        if (!a.path.start(a, to, this.routes)) {
          const t = Math.min(1, 27 / a.pos.distanceTo(to));
          const leg = standNear(a.pos.x + (to.x - a.pos.x) * t, a.pos.z + (to.z - a.pos.z) * t, 9);
          if (a.pos.distanceTo(leg) > 5) a.path.start(a, leg, this.routes);
        }
        this.roadRetry = 3;
      }
      a.task = a.path.moving ? 'return_to_shade' : i === 0 ? 'mend_trace' : 'patch_canopy';
      a.gesture = a.path.moving ? 'carry_tools' : a.task;
      a.stance = a.path.moving ? 'idle' : 'work';
    }
  }

  private makeCrew(site: { x: number; z: number }): void {
    this.roadCrew = DROVERS.map((d, i) => {
      const start = standNear(site.x + (i - 0.5) * 1.9, site.z, 2.6);
      const a = this.aliveAt({ ...d, start });
      a.task = this.roadHome ? 'patch_canopy' : i === 0 ? 'rest_hurt' : 'bind_injury';
      a.gesture = a.task;
      a.stance = this.roadHome ? 'work' : 'sit';
      a.speed = 1.4 + i * 0.12;
      return a;
    });
  }

  private clearCrew(): void {
    for (const a of this.roadCrew) {
      a.remove = true;
      const i = this.people.indexOf(a);
      if (i >= 0) this.people.splice(i, 1);
    }
    this.roadCrew = [];
    this.roadRetry = 0;
  }

  private aliveAt(d: WalkerDef): Walker {
    const present = this.people.find((p) => p.def.id === d.id && !p.remove);
    if (present) return present;
    const actor = new Walker(d);
    this.people.push(actor);
    return actor;
  }

  reset(): void {
    this.clearCrew();
    this.roadCamp = '';
    this.roadHome = false;
    for (const p of this.people) p.remove = true;
    this.people.length = 0;
    this.started.clear();
    this.elapsed = 0;
    this.tick = 0;
    for (const mark of this.markers) mark.active = false;
  }
}
