import { describe, expect, it } from 'vitest';
import { skillGesture, slideGesture } from '../src/core/inputGestures';
import { distinctPins } from '../src/ui/guidance';
import { enqueueNotice, isEssentialPrompt, threatBand, touchPads, type Notice } from '../src/ui/hudPolicy';

const ready = { danger: true, ride: null, singerFight: false, whip: true, bow: true, ranged: false, skill: true, water: true, call: true, context: false } as const;

describe('touch action prompts', () => {
  it('keeps a reachable quest action and required talk usable during combat', () => {
    const speaker = { prompt: 'Talk to Jun Marrow', group: 'npc', requiredTalk: () => true };
    const conductor = { prompt: 'Set a charged core', group: 'quest' };
    const rest = { prompt: 'Rest at the Saltcutter Camp', group: 'world' };
    expect(isEssentialPrompt('interact', speaker.prompt, speaker)).toBe(true);
    expect(isEssentialPrompt('interact', conductor.prompt, conductor)).toBe(true);
    expect(isEssentialPrompt('interact', rest.prompt, rest)).toBe(false);
    expect(isEssentialPrompt('interact', rest.prompt, speaker)).toBe(false);
    expect(isEssentialPrompt('jump', 'Climb', rest)).toBe(true);
  });
});

describe('touch combat and guidance', () => {
  it('keeps the attack, evasion and jump pads within the seven-pad combat limit', () => {
    expect([...touchPads(ready)].sort()).toEqual(['alt', 'attack', 'dodge', 'heal', 'jump', 'skill1', 'swap']);
    expect(touchPads({ ...ready, context: true }).has('swap')).toBe(false);
    expect([...touchPads({ ...ready, ride: 'singer' })]).toEqual(['dodge', 'jump', 'slide']);
    expect([...touchPads({ ...ready, ride: 'singer', singerFight: true })]).toEqual(['dodge', 'jump', 'slide', 'attack', 'swap', 'heal']);
    expect([...touchPads({ ...ready, ride: 'singer', singerFight: true, ranged: true })]).toEqual(['dodge', 'jump', 'slide', 'attack', 'swap', 'alt', 'heal']);
    expect([...touchPads({ ...ready, ride: 'camel' })]).toEqual(['dodge', 'jump', 'dismount']);
    expect(touchPads({ ...ready, danger: false, bow: false }).has('slide')).toBe(true);
  });

  it('mirrors the skill fan, rejects release outside, and reserves slide for a down flick', () => {
    expect(skillGesture(2, 1, false)).toBe('skill1');
    expect(skillGesture(-24, -32, false)).toBe('skill2');
    expect(skillGesture(24, -32, true)).toBe('skill2');
    expect(skillGesture(26, -24, false)).toBe('skill3');
    expect(skillGesture(0, 32, false)).toBeNull();
    expect(skillGesture(0, -165, false)).toBeNull();
    expect(slideGesture(2, 18)).toBe(true);
    expect(slideGesture(24, 22)).toBe(false);
  });

  it('retains one primary destination where quest markers coincide', () => {
    const side = { x: 0, z: 1, label: 'Vendor', questId: 'side', kind: 'side' };
    const main = { x: 0, z: 2, label: 'Talk to the vendor', questId: 'main', kind: 'main' };
    expect(distinctPins([side, main], 4)).toEqual([main]);
    expect(distinctPins([side, { ...main, y: -12 }], 4)).toHaveLength(2);
  });

  it('folds repeated notices and gives a warning precedence over rewards', () => {
    const queue: Notice[] = [];
    enqueueNotice(queue, { title: 'Horn Bow', kind: 'loot' });
    enqueueNotice(queue, { title: 'Horn Bow', kind: 'loot' });
    enqueueNotice(queue, { title: 'Dodge as the attack comes', kind: 'tip' });
    expect(queue.map((n) => [n.kind, n.count])).toEqual([['tip', undefined], ['loot', 2]]);
    expect(threatBand(-3)).toBe('trivial');
    expect(threatBand(2)).toBe('higher');
    expect(threatBand(3)).toBe('danger');
  });
});
