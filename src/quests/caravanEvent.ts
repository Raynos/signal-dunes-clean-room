import { smoothstep } from '../core/math';
import { G } from '../core/g';
import { bearingName, POI, TOWN } from '../world/zone';
import type { Site } from './content/happenings';
import { emit } from './runtime';

export type RoadOutcome = 'saved' | 'lost' | 'ignored' | 'resumed' | 'rescued' | 'evacuation';
export interface CaravanParticipant { id: string; name: string; task: string }

const NAMES = ['left flank', 'rear wheel', 'right flank', 'lead traces'] as const;
const PRESSURE_START = [1.2, 19, 37, 55];
const TOWN_REPAIR = { x: -11, z: 46 };
const freezeNames = [{ id: 'drover', name: 'Salek', task: 'holding the lead' }, { id: 'mechanic', name: 'Nadi', task: 'patching the wagon' }];
const dist = (a: Site, b: Site) => Math.hypot(a.x - b.x, a.z - b.z);

function wagonOffset(site: Site, advance: number, side: number): Site {
  const d = dist(site, TOWN) || 1;
  const x = (TOWN.x - site.x) / d, z = (TOWN.z - site.z) / d;
  return { x: site.x + advance * x - side * z, z: site.z + advance * z + side * x };
}

export function caravanFlanks(site: Site): Site[] {
  return [wagonOffset(site, 1, -12), wagonOffset(site, -11, 0), wagonOffset(site, 1, 12), wagonOffset(site, 11, 0)];
}

/** The 75-second approach and 70-second defense share one wagon and its surviving harness. */
export class CaravanEvent {
  condition = 100;
  stage: 'approach' | 'defend' = 'approach';
  flank: typeof NAMES[number] = NAMES[0];
  flankBearing = '';
  flankPoint: Site;
  timeToWave = 0;
  arrived = false;
  traceSnagged = true;
  traceAge = -1;
  // After the rope parts the team takes up the slack. The axle and
  // its use point travel together before the drovers can set off.
  get draw(){return 1.16*smoothstep(.13,1.57,this.traceAge);}
  get braced(){return Math.max(0,this.repairSafe);}
  repairs = 0;
  readonly participants: CaravanParticipant[] = freezeNames.map((x) => ({ ...x }));
  private readonly flanks: Site[];
  private elapsed = 0;
  private defense = 0;
  private wave = -1;
  private threatened = -1;
  private repairSafe = 0;
  private registration = false;
  private witnessCheck = 0;
  private readonly trace: Site;
  private readonly wheel: Site;

  constructor(readonly site: Site) {
    this.trace = wagonOffset(site, 5.5, 1.9);
    this.wheel = wagonOffset(site, -0.6, -2.2);
    this.flanks = caravanFlanks(site);
    this.flankPoint = this.flanks[0];
    this.setFlank(0);
    this.register();
    this.announce();
  }

  private register(): void {
    if (this.registration || !G.interact) return;
    this.registration = true;
    G.interact.add({
      id: 'caravan_snag', kind: 'cut', group: 'happening', ...this.trace, radius: 2.9, prompt: 'Cut the snagged lead trace',
      enabled: () => this.stage === 'defend' && this.traceSnagged,
      onUse: () => this.cutTrace(),
    });
    G.interact.add({
      id: 'caravan_wheel', kind: 'repair', group: 'happening', ...this.wheel, radius: 2.5, prompt: 'Brace the wheel while Nadi sets the pin',
      enabled: () => this.stage === 'defend' && this.condition < 94 && this.repairs < 3 && this.repairSafe <= 0,
      onUse: () => this.repair(),
    });
  }

  private announce(): void {
    const { x, z } = this.site;
    const y = G.terrain?.heightAt?.(x, z) ?? 0;
    G.audio?.play('happening_horn', { x, y: y + 3, z, vol: 0.9 });
    emit('story:cue', { id: 'caravan_signal', arg: `${x},${z}` });
  }

  cutTrace(): boolean {
    if (!this.traceSnagged || this.stage !== 'defend') return false;
    this.traceSnagged = false;
    this.traceAge = 0;
    this.sound(this.trace,'camel_whistle','Salek whistles the lead camel forward');
    this.condition = Math.min(100, this.condition + 8);
    this.participants[0].task = 'leading the camels clear';
    emit('story:cue', { id: 'caravan_cut_trace', arg: `${this.trace.x},${this.trace.z}` });
    return true;
  }

  private sound(p:Site,name:string,caption:string){
    const at={x:p.x,y:(G.terrain?.heightAt?.(p.x,p.z)??0)+1,z:p.z};
    G.audio?.play(name,{...at,vol:.87});
    G.ui?.hud?.caption?.(caption,at,'signal');
  }

  repair(): boolean {
    if (this.stage !== 'defend' || this.condition >= 94 || this.repairs >= 3 || this.repairSafe > 0) return false;
    this.repairs++;
    this.condition = Math.min(100, this.condition + 17);
    this.repairSafe = 10;
    this.sound(this.wheel,'work_anvil','Nadi drives the pin home');
    this.participants[1].task = 'seating a new wheel pin';
    emit('story:cue', { id: 'caravan_wheel_braced', arg: `${this.wheel.x},${this.wheel.z}` });
    return true;
  }

  private setFlank(i: number): void {
    this.flank = NAMES[i];
    this.flankPoint = this.flanks[i];
    this.flankBearing = bearingName(this.flankPoint.x - this.site.x, this.flankPoint.z - this.site.z);
  }

  update(dt: number, step: string): void {
    this.register();
    this.elapsed += dt;
    if (step !== 'defend') {
      this.condition = Math.max(60, 100 - this.elapsed * 0.48);
      this.timeToWave = Math.max(0, 75 - this.elapsed);
      return;
    }
    if (this.stage !== 'defend') {
      this.stage = 'defend';
      this.arrived = true;
      this.participants.push({ id: 'player', name: 'You', task: 'holding the wagon' });
    }
    this.defense += dt;
    if(this.traceAge>=0&&this.traceAge<1.57){
      this.traceAge+=dt;
      Object.assign(this.wheel,wagonOffset(this.site,-.6+this.draw,-2.2));
      const handle=G.interact?.get?.('caravan_wheel');
      if(handle){
        Object.assign(handle,this.wheel);
        handle.gy=G.terrain?.heightAt?.(handle.x,handle.z)??handle.gy;
      }
    }
    this.repairSafe -= dt;
    const next = PRESSURE_START.findIndex((t) => t > this.defense);
    const wave = next === -1 ? PRESSURE_START.length - 1 : next - 1;
    this.timeToWave = next < 0 ? 0 : PRESSURE_START[next] - this.defense;
    if (next >= 0 && this.timeToWave <= 3 && this.threatened !== next) {
      this.threatened = next;
      this.setFlank(next);
      emit('story:cue', { id: 'caravan_flank', arg: `${this.flankPoint.x},${this.flankPoint.z}` });
    }
    if (wave !== this.wave) {
      this.wave = wave;
      this.participants[1].task = 'patching the wagon';
      if (wave >= 0) this.setFlank(wave);
    }
    const p = G.motor?.pos;
    const playerFlank = !!p && dist(p, this.flankPoint) < 8;
    const caughtPressure = wave >= 0 && this.defense - PRESSURE_START[wave] < 9;
    if (caughtPressure && !playerFlank && this.repairSafe <= 0) {
      let alive = 0;
      for (const a of G.actors?.list ?? []) {
        const tag = (a as typeof a & { tag?: string }).tag;
        if (a.alive && a.faction === 'hostile' && tag?.startsWith('hap_caravan_attack') && dist(a.pos, this.site) < 24 && ++alive >= 3) break;
      }
      const help = G.social?.people?.find((p: { id: string }) => p.id === 'adel');
      const supported = help && dist(help.pos, this.flankPoint) < 8.5;
      this.condition = Math.max(0, this.condition - (this.traceSnagged ? 1.4 : 0.8) * Math.max(0, alive - Number(!!supported)) * dt);
    }
    this.witnessCheck -= dt;
    if (this.witnessCheck <= 0) {
      this.witnessCheck = 0.25;
      this.participants.splice(3);
      for (const ally of G.social?.people ?? []) {
        if (dist(ally.pos, this.site) < 16) this.participants.push({ id: ally.id, name: ally.name, task: ally.status });
      }
    }
    if(this.repairSafe>0)this.participants[1].task='holding the braced wheel';
    else if(this.repairs)this.participants[1].task='patching the wagon';
    this.participants[2].task = playerFlank ? `watching ${this.flank}` : 'holding the wagon';
    if (this.condition <= 0) G.story?.set('happening_caravan_lost', true);
  }

  finish(): void {
    G.interact?.remove?.('caravan_snag');
    G.interact?.remove?.('caravan_wheel');
  }

  static shadeSpot = TOWN_REPAIR;
  static rescueSpot = { x: POI.lastwater.x - 2, z: 48 };
}
