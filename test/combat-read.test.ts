import { expect, it } from 'vitest';
import type { AttackDef, Enemy } from '../src/enemies/enemy';
import type { BossView, BossCoreView } from '../src/boss';
import { readAttack, type AttackRead } from '../src/ui/attackRead';
import { bossRead } from '../src/ui/bossRead';
import { bossRetryHint } from '../src/entities/player';
import { coversAim } from '../src/ui/guidance';
import { RUSK_HIGH, RUSK_LOW } from '../src/combat/duelPose';

const out: AttackRead = { phase: '', label: '', fill: 0 };
it('clears both pin and distance from the draw ring at different UI scales', () => {
  for (const rem of [7, 10, 14]) {
    expect(coversAim(0, 0, rem)).toBe(true);
    expect(coversAim(0, -5 * rem, rem)).toBe(true);
    expect(coversAim(0, 5 * rem, rem)).toBe(false);
    expect(coversAim(6 * rem, 0, rem)).toBe(false);
  }
});

it('gives a different retry cue for each live movement and none after the fight', () => {
  for (const [id, cues] of [['cantor', ['ring','beam','silence']], ['sleeper', ['limb','cores','crown']]] as const) {
    cues.forEach((cue, i) => {
      const boss = { active:true, id, phase:i+1 };
      expect(bossRetryHint(boss)).toContain(cue);
      expect(bossRetryHint({...boss, active:false})).toBeUndefined();
    });
  }
});
function foe(id: string, time = 0): Partial<Enemy> {
  return {
    atk: { id, recover: 3 } as AttackDef, atkPh: 1, atkT: time, atkSpeed: 1.5,
    alive: true, windupDur: () => 2, mounted: false, saddleOpen: true, recoverOverride: NaN,
  };
}

it.each([['rusk_feint', RUSK_HIGH, 'High snap'], ['rusk_heel', RUSK_LOW, 'Heel stamp']] as const)(
  'waits for the visible accent of %s', (id, threshold, answer) => {
    const e = foe(id, 2 * threshold - .001);
    readAttack(out, e, true);
    expect(out.label).toBe('Two steps');
    e.atkT = 2 * threshold;
    readAttack(out, e, true);
    expect(out).toEqual({phase:'windup', label:answer, fill:threshold});
    readAttack(out, e, false);
    expect(out.label).toBe('');
  });

it('follows the actual telegraph, damage and recovery clocks and clears a canceled move', () => {
  const e = foe('shell_cut', .8);
  readAttack(out, e, true);
  expect(out).toEqual({phase:'windup',label:'Bank rising',fill:.4});
  e.atkPh = 2;
  readAttack(out, e, true);
  expect(out).toMatchObject({phase:'active',fill:1});
  e.atkPh = 3;
  readAttack(out, e, true);
  expect(out.phase).toBe('');
  e.weak = { active:true } as Enemy['weak'];
  readAttack(out, e, true);
  expect(out).toEqual({phase:'opening',label:'Seam exposed',fill:.6});
  e.recoverOverride = 1;
  readAttack(out, e, true);
  expect(out.fill).toBeCloseTo(.2);
  e.atk = null;
  readAttack(out, e, true);
  expect(out).toEqual({phase:'',label:'',fill:0});
});

it('allows a saddle cue only for a mounted target and a real opening', () => {
  const e = foe('rusk_pass');
  e.mounted = true;
  e.atkPh = 2;
  readAttack(out, e, true);
  expect(out).toEqual({phase:'active',label:'Saddle exposed',fill:1});
  e.saddleOpen = false;
  readAttack(out, e, true);
  expect(out.label).toBe('Riding charge');
  e.atkPh = 3;
  e.saddleOpen = true;
  readAttack(out, e, true);
  expect(out.label).toBe('Saddle exposed');
  e.saddleOpen = false;
  readAttack(out, e, true);
  expect(out.phase).toBe('');
});

it('distinguishes the closed fifth voice from its damage window', () => {
  const b = { id:'cantor',phase:3,open:false } as BossView;
  expect(bossRead(b,true)).toBe('Sealed');
  b.open = true;
  expect(bossRead(b,true)).toBe('Silence · Open');
  expect(bossRead(b,false)).toBe('Fifth Voice');
});

it('counts the current set of cores after a restore and retires it at the crown', () => {
  const cores = ['leg_fl','leg_fr','leg_bl','leg_br','chest_l','chest_r'].map((id,i) =>
    ({id,broken:i<5,exposed:false}) as BossCoreView);
  const b = {id:'sleeper',phase:2,cores} as BossView;
  expect(bossRead(b,true)).toBe('Chest · 1/2');
  cores[5].exposed = true;
  expect(bossRead(b,true)).toBe('Open · 1/2');
  b.phase = 3;
  expect(bossRead(b,true)).toBe('Climb to crown');
  b.atCrown = true;
  expect(bossRead(b,true)).toBe('Plant the Heart');
  b.planted = true;
  b.phase = 4;
  expect(bossRead(b,true)).toBe('Heart planted');
});
