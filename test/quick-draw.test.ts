import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { Duel, ERG_KIT } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120000);

it.each([30,60,120])('draws the displayed stance and times both bow releases at %i Hz', hz => {
  const d = new Duel(-222,136,5,ERG_KIT,hz);
  const shots: string[] = [];
  G.events.on('fx:projectile', e => shots.push(e.kind));
  try {
    expect(d.combat.stance).toBe('none');
    d.tap('swap');
    d.frame();
    expect(d.combat.stance).toBe('ranged');
    d.hold('attack',true);
    d.until(() => d.combat.perfectDraw, 2);
    expect(d.combat.charge).toBe(1);
    d.hold('attack',false);
    d.frame();
    expect(shots).toEqual(['sung_arrow']);
    expect(d.combat.perfectDraw).toBe(false);
    d.hold('attack',true);
    d.until(() => d.combat.perfectDraw, 2);
    d.until(() => !d.combat.perfectDraw, .25);
    expect(d.combat.charge).toBe(1);
    d.hold('attack',false);
    d.frame();
    expect(shots).toEqual(['sung_arrow','arrow']);
    d.tap('swap');
    d.frame();
    expect(d.combat.stance).toBe('melee');
    d.hold('swap',true);
    d.frame(hz);
    d.hold('swap',false);
    d.frame();
    expect(d.combat.stance).toBe('none');
    d.tap('attack');
    d.frame();
    expect(d.combat.stance).toBe('melee');
  } finally { d.close(); }
});

it.each(['menu','dodge','swap'])('drops the ring and unspent charge on %s', reason => {
  const d = new Duel(-222,136);
  const shots: string[] = [];
  G.events.on('fx:projectile', e => shots.push(e.kind));
  try {
    d.tap('swap');
    d.hold('attack',true);
    d.until(() => d.combat.perfectDraw, 2);
    if (reason === 'menu') d.combat.cancelInput();
    else d.tap(reason === 'dodge' ? 'dash' : 'swap');
    d.frame();
    expect(d.combat.perfectDraw).toBe(false);
    d.hold('attack',false);
    d.frame(20);
    expect(shots).toEqual([]);
    expect(d.combat.charge).toBe(0);
  } finally { d.close(); }
});
