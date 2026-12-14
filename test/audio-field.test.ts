import { describe, expect, it, vi } from 'vitest';
import { threatTell, wakePoint } from '../src/audio/fieldAudio';
import { FIELD_SOUNDS } from '../src/audio/fieldSounds';
import { crossedBeat, LifeAudio } from '../src/audio/lifeAudio';
import { SFX, renderRecipe } from '../src/audio/sfx';
import { signalBurstSound } from '../src/audio/signalSounds';
import { G } from '../src/core/g';
import { BRASK_ANVIL, BRASK_FURNACE } from '../src/world/townTrades';

function activity(data: Float32Array, sampleRate: number) {
  let velocity = 0;
  let pressure = 0;
  for (let i = 1; i < data.length; i++) {
    velocity += Math.abs(data[i] - data[i - 1]);
    pressure += Math.abs(data[i]);
  }
  return velocity * sampleRate / pressure;
}

describe('positional battle audio', () => {
  it('assigns distinct authored tells to hunt decisions and ordinary creatures', () => {
    const ids = ['axle_cut', 'shell_cut', 'fin_charge', 'rusk_pass', 'rusk_feint', 'stoop', 'pack_pounce', 'charge', 'prism_charge', 'deadeye_glint', 'listener_pulse', 'pulses', 'ring'];
    const tells = ids.map((id) => threatTell(id));
    expect(new Set(tells.map(([sound]) => sound)).size).toBe(ids.length);
    for (const [sound, caption, range] of tells) {
      expect(SFX[sound].focus).toBeGreaterThan(.4);
      expect(SFX[sound].far).toBe(range);
      expect(caption.length).toBeGreaterThan(10);
    }
    expect(threatTell('leap','hound')[0]).toBe('tell_hound');
    expect(threatTell('bite', 'crawler')[0]).toBe('tell_claw');
    expect(threatTell('cut1', 'humanoid')[0]).toBe('tell_human');
    expect(threatTell('pulses', 'caster')[1]).toContain('three notes');
    expect(threatTell('ring', 'caster')[1]).toContain('across the floor');
  });

  it('gives the high cloth crack and the low heel different attacks on either variation',()=>{
    for(const n of [0,1]){
      const crack=renderRecipe('rusk_snap',n)!;
      const heel=renderRecipe('rusk_stamp',n)!;
      const onset=(c:typeof heel)=>c.data.subarray(0,Math.ceil(.075*c.sr));
      expect(activity(onset(crack),crack.sr)).toBeGreaterThan(activity(onset(heel),heel.sr)*1.8);
      expect(Math.max(...onset(heel))).toBeGreaterThan(.45);
      expect(Math.max(...onset(crack))).toBeGreaterThan(.45);
    }
  });

  it('announces a caught crest before the shortest tested hop and clears space for the jump', () => {
    const { data, sr } = renderRecipe('wake_catch', 0)!;
    const peak = (a: number, b: number) => Math.max(...data.subarray(Math.round(a * sr), Math.round(b * sr)));
    expect(peak(0, .022)).toBeGreaterThan(.5);
    expect(peak(.058, .081)).toBeGreaterThan(.5);
    expect(peak(.19, .25)).toBeLessThan(.17);
  });

  it('reads position and height from the actual curved wake geometry', () => {
    const wake = { rows: 1, step: 2, cols: 2,
      base: new Float32Array([0, 0, 0, 5, 1, 2, 0, 0, 0, 0, 0, 0, 6, 4, 3, 0, 0, 0]),
      rise: new Float32Array([0, .5, .2, 0, 1.5, .4]),
    };
    expect(wakePoint(wake, -1)).toEqual({ x: 5, y: 1.5, z: 2 });
    expect(wakePoint(wake, 2)).toEqual({ x: 6, y: 5.5, z: 3 });
    expect(wakePoint(wake, 80)).toEqual(wakePoint(wake, 2));
  });

  it('renders a sharper wake edge than the settled shoulder and finite one-shot cues', () => {
    const edge = renderRecipe('wake_edge', 0)!;
    const lee = renderRecipe('wake_lee', 0)!;
    expect(activity(edge.data, edge.sr)).toBeGreaterThan(activity(lee.data, lee.sr) * 1.7);
    for (const id of Object.keys(FIELD_SOUNDS)) {
      const { data } = renderRecipe(id, 0)!;
      expect(data.some((v) => !Number.isFinite(v))).toBe(false);
      expect(data.some((v) => Math.abs(v) >= .85)).toBe(true);
    }
  });

  it('builds one gathering and release pair for each earned Voice', () => {
    const radii = [8, 10, 12, 15];
    const releaseLengths = radii.map((radius) => {
      const gather = renderRecipe(signalBurstSound('gather', radius), 0)!;
      const burst = renderRecipe(signalBurstSound('burst', radius), 0)!;
      expect(gather.data.length / gather.sr).toBeCloseTo(.55, 3);
      for (const cue of [gather, burst]) {
        expect(cue.data.every(Number.isFinite)).toBe(true);
        expect(cue.data.some((value) => Math.abs(value) >= .85)).toBe(true);
      }
      return burst.data.length / burst.sr;
    });
    expect(new Set(releaseLengths).size).toBe(4);
    expect(releaseLengths).toEqual([...releaseLengths].sort((a, b) => a - b));
  });
});

describe('anchored work', () => {
  it('cues a working pose once on its accented beat, including a phase wrap', () => {
    expect(crossedBeat(.33, .52, .45)).toBe(true);
    expect(crossedBeat(.52, .68, .45)).toBe(false);
    expect(crossedBeat(.45, .45, .45)).toBe(false);
    expect(crossedBeat(.81, .13, .92)).toBe(true);
    expect(crossedBeat(.81, .13, .45)).toBe(false);
  });

  it('rings the anvil at its striking face without replaying the old pose beat', () => {
    const play = vi.fn();
    const heightAt = vi.fn(() => 12);
    const keep = { audio: G.audio, terrain: G.terrain, npcs: G.npcs };
    const smith = { id: 5, task: 'tend_forge', pos: { x: 6.08, y: 12, z: 29.7 }, body: { pose: { actionT: .54 } } };
    Object.assign(G, { audio: { play }, terrain: { heightAt }, npcs: { get: (id: string) => id === 'brask' ? smith : null } });
    try {
      const life = new LifeAudio();
      life.update(.16, smith.pos, false);
      smith.body.pose.actionT = .65;
      life.update(.16, smith.pos, false);
      expect(play.mock.calls.filter(([id]) => id === 'work_anvil')).toHaveLength(0);
      life.braskStrike();
      expect(heightAt).toHaveBeenCalledWith(BRASK_FURNACE.x, BRASK_FURNACE.z);
      expect(play.mock.calls.filter(([id]) => id === 'work_anvil')).toEqual([['work_anvil', {
        x: BRASK_ANVIL.strikeX, y: 12 + BRASK_ANVIL.surface, z: BRASK_ANVIL.strikeZ, vol: 1.02,
      }]]);
    } finally {
      Object.assign(G, keep);
    }
  });
});
