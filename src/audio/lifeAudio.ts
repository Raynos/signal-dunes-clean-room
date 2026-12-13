import { Vector3 } from 'three';
import { G } from '../core/g';
import type { Vec3Like } from '../core/events';
import { BRASK_ANVIL, BRASK_FURNACE } from '../world/townTrades';
import { POI, TOWN } from '../world/zone';

type WorkCue = readonly [sound: string, beat: number, volume: number];
const pour: WorkCue = ['work_pour', .45, .81];
const ceramic: WorkCue = ['work_ceramic', .64, .86];
const rope: WorkCue = ['work_rope', .48, .75];
const brush: WorkCue = ['work_brush', .42, .74];
const skin: WorkCue = ['work_skin', .52, .77];
const lamp: WorkCue = ['work_lamp', .52, .75];
const writing: WorkCue = ['work_quill', .58, .84];

const TASKS: Record<string, WorkCue> = {
  pour_cups: pour, fill_jug: pour, deliver_water: pour, offer_water: ceramic, pour_evacuation: pour,
  set_jug: ceramic, stack_empty: ceramic, sort_buckets: ceramic,
  polish_lamp: lamp, trim_lamp: lamp,
  braid_lash: rope, test_knot: rope, tie_evacuation: rope, splice_kite: rope, check_trace: rope, check_names: writing,
  scratch_name: writing, take_count: writing, copy_wall: writing, mending: rope, mend_trace: rope, mend_skin: skin,
  reel_kite: ['work_reel', .36, .93], brush_camel: brush, calm_camel: brush, lead_evacuation: skin, load_evacuation: skin,
};

const CAST = ['brask', 'hask', 'fenn', 'nettle', 'rahe', 'onnoway', 'imra'] as const;
const TERRITORY = [
  ['threadneedle', 'land_erg', 57, 5.8], ['rib_walk', 'land_marrow', 58, 6.7],
  ['fulgur_forest', 'land_glass', 52, 7.2], ['the_narrows', 'land_high', 56, 6.1],
] as const;

export const LIFE_WARM = ['work_pour', 'work_anvil', 'drover_bell', ...TERRITORY.map((s) => s[1])];

interface Worker {
  id: number;
  task: string;
  pos: Vec3Like;
  path?: { moving: boolean; pace: number };
  body?: { pose?: { actionT: number }; point?(name: string, out: Vector3): boolean };
}

interface Delivery { pos: Vec3Like; state: string; progress: number; visible: boolean }

export function crossedBeat(last: number, phase: number, beat: number): boolean {
  return last <= phase ? beat > last && beat <= phase : beat > last || beat <= phase;
}

const dist = (a: Vec3Like, b: Vec3Like) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

export class LifeAudio {
  private source = new Vector3();
  private tick = 0;
  private roadTime = 0;
  private delivery = '';
  private deliveryPhase = 0;
  private tasks = new Map<number, { task: string; phase: number; step: number; x: number; z: number }>();
  private lastTerritory = new Map<string, number>();
  private lastAnimal = 0;

  braskStrike() {
    const { strikeX: x, strikeZ: z, surface } = BRASK_ANVIL;
    const y = G.terrain.heightAt(BRASK_FURNACE.x, BRASK_FURNACE.z) + surface;
    G.audio.play('work_anvil', { x, y, z, vol: 1.02 });
  }

  update(dt: number, listener: Vec3Like, busy: boolean) {
    this.roadTime += dt;
    this.tick -= dt;
    if (this.tick > 0 || busy) return;
    this.tick = .145;
    const here = this.roadTime;

    if (Math.hypot(listener.x - TOWN.x, listener.z - TOWN.z) < TOWN.r + 18) {
      for (const actor of G.life?.people ?? []) this.worker(actor, listener);
      for (const id of CAST) {
        if (G.dialog?.npcId === id) continue;
        const actor = G.npcs?.get?.(id);
        if (actor) this.worker(actor, listener);
      }
      this.porters(G.life?.delivery, listener);
      if (here > this.lastAnimal) {
        this.lastAnimal = here + 13;
        const camels: Worker[] = G.camels?.list ?? [];
        const camel = camels.find((c) => c !== G.camels?.mounted && dist(c.pos, listener) < 29);
        if (camel) G.audio.play('camel_grunt', { ...camel.pos, y: camel.pos.y + 1.4, vol: .41, pitch: .92 });
      }
    }

    for (const [site, sound, range, wait] of TERRITORY) {
      const point = POI[site];
      const d = Math.hypot(point.x - listener.x, point.z - listener.z);
      if (d > range || here < (this.lastTerritory.get(site) ?? 0)) continue;
      const y = (G.terrain?.heightAt?.(point.x, point.z) ?? listener.y) + 1.8;
      G.audio.play(sound, { x: point.x, y, z: point.z, vol: G.weather?.intensity > .5 ? .85 : .65 });
      this.lastTerritory.set(site, here + wait + d * .062);
    }
  }

  private worker(actor: Worker, listener: Vec3Like) {
    if (dist(actor.pos, listener) > 35) return;
    const moving = !!actor.path?.moving;
    const task = moving ? 'walking' : actor.task;
    const phase = actor.body?.pose?.actionT ?? 0;
    const last = this.tasks.get(actor.id);
    this.tasks.set(actor.id, { task, phase, step: last?.step ?? 0, x: actor.pos.x, z: actor.pos.z });
    if (!last || last.task !== task) return;
    if (moving) {
      if (this.roadTime < last.step || dist(actor.pos, listener) > 18 || Math.hypot(actor.pos.x - last.x, actor.pos.z - last.z) < .032) return;
      this.tasks.get(actor.id)!.step = this.roadTime + .39 + (actor.id % 9) * .014;
      const surface = G.terrain?.surfaceAt?.(actor.pos.x, actor.pos.z) ?? 'road';
      G.audio.play(`step_${surface}`, { ...actor.pos, vol: .45, pitch: .9 + (actor.id % 6) * .035 });
      return;
    }
    const cue = TASKS[task];
    if (!cue || !crossedBeat(last.phase, phase, cue[1])) return;
    if (!actor.body?.point?.('hand_r', this.source)) this.source.set(actor.pos.x, actor.pos.y + 1.1, actor.pos.z);
    G.audio.play(cue[0], { x: this.source.x, y: this.source.y, z: this.source.z, vol: cue[2] });
  }

  private porters(delivery: Delivery | undefined, listener: Vec3Like) {
    if (!delivery?.visible || dist(delivery.pos, listener) > 36) {
      this.delivery = '';
      return;
    }
    const prev = this.delivery;
    const phase = this.deliveryPhase;
    this.delivery = delivery.state;
    this.deliveryPhase = delivery.progress;
    if (delivery.state === 'pouring' && crossedBeat(prev === 'pouring' ? phase : 0, delivery.progress, .24)) {
      G.audio.play('work_pour', { ...delivery.pos, vol: .92 });
    } else if (delivery.state !== prev && (delivery.state === 'stacking' || delivery.state === 'receiving')) {
      G.audio.play('work_skin', { ...delivery.pos, vol: .73 });
    }
  }
}
