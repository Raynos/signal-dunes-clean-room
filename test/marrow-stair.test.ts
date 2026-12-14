import { afterEach, beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { raycastWorld } from '../src/core/physics';
import { MARROW_HOLD } from '../src/enemies/director';
import { enemies } from '../src/enemies/util';
import { tokenPeak } from '../src/enemies/tokens';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { MARROW_ACCESS } from '../src/world/spireAccess';
import { Duel } from './duel';
import { buildWorld } from './world';

const { face, centre } = MARROW_ACCESS;
const quest = MAIN_QUEST.find(q => q.id === 'main_04_bones')!;
const hold = quest.steps.find(s => s.id === 'hold')!.objectives[0];
if (hold.type !== 'defend') throw Error('Missing Marrow defence');
const { seconds, at } = hold;
const waves = hold.waves!;
let duel: Duel | undefined;
beforeAll(buildWorld, 120_000);
afterEach(() => { duel?.close(); duel = undefined; });

function spawn(d: Duel, w: typeof waves[number]) {
  return d.spawner.spawnGroup(w.enemy, w.count, w.origin!.x, w.origin!.z, w.r, {
    level: quest.level, rank: w.rank, tag: MARROW_HOLD, aggro: true,
  });
}

function ground(x: number, z: number) {
  return raycastWorld(x, 0, z, 0, -1, 0, 16).y;
}

it.each([30, 60, 120])('pursues a stationary courier on the far collar via the lanterns at %i Hz', hz => {
  // Far side of the upper step from the supervised touch run. On terrain
  // alone three attackers stood inside the plinth and missed every swing.
  const d = duel = new Duel(-130, -117.1, 6, [], hz, 22, -2.37);
  const group = spawn(d, waves[0]);
  const seen = new Set<number>(), crossed = new Set<number>();
  let heightError = 0, rise = 0, nearest = Infinity;
  const lastY = group.map(e => e.pos.y);
  for (let i = 0; i < hz*18 && d.received === 0; ++i) {
    d.frame();
    for (const [j,e] of group.entries()) {
      const {x,y,z} = e.pos, dx = x-centre.x, dz = z-centre.z;
      const r = Math.hypot(dx,dz);
      const along = dx*Math.sin(face) + dz*Math.cos(face);
      const lateral = dx*Math.cos(face) - dz*Math.sin(face);
      nearest = Math.min(nearest, r);
      if (along > 8 && along < 9 && Math.abs(lateral) < 1.53) seen.add(j);
      if (r < 6.55 && seen.has(j)) crossed.add(j);
      if (r < 13.3) {
        const delta = ground(x,z) - y;
        heightError = Math.max(heightError, e.bs.dropSpeed ? delta : Math.abs(delta));
      }
      rise = Math.max(rise, y-lastY[j]);
      lastY[j] = y;
    }
  }
  if (process.env.DUEL_TRACE) console.log('upper',hz,G.time.now,d.received,{seen,crossed,heightError,rise,nearest});
  expect(crossed.size).toBeGreaterThanOrEqual(2);
  expect(heightError).toBeLessThan(.11);
  expect(rise).toBeLessThan(.43);
  expect(nearest).toBeGreaterThan(2.1);
  expect(d.received).toBeGreaterThan(0);
  expect(G.time.now).toBeGreaterThan(4);
}, 30_000);

it('leaves an escape from the socket through seven waves with a reversal on the tell', () => {
  const x = centre.x + Math.sin(face) * 5.95;
  const z = centre.z + Math.cos(face) * 5.95;
  const d = duel = new Duel(x,z,6,[],30,22,ground(x,z)+.02);
  const ring = Array.from({length:12}, (_,i) => ({
    x: centre.x + 17*Math.sin(face+i*Math.PI/6),
    z: centre.z + 17*Math.cos(face+i*Math.PI/6),
  }));
  let wave = 0, index = 0, side = 1, nextTurn = 0, turns = 0, far = 0, near = 99, active = 0;
  const warnings = new Set<string>();
  for (let i = 0; i < seconds*30 && d.player.alive; ++i) {
    const p = d.motor.pos;
    while (wave < waves.length && waves[wave].at <= i/30) spawn(d,waves[wave++]);
    const danger = G.threats.warnings.find(w => ['dive','charge','javelin','leap'].includes(w.kind) && w.remaining < .28);
    if (danger && i >= nextTurn) {
      side *= -1;
      turns++;
      nextTurn = i+50;
      index = ring.reduce((k,q,n) => Math.hypot(p.x-q.x,p.z-q.z) < Math.hypot(p.x-ring[k].x,p.z-ring[k].z) ? n : k,0);
      d.hold('dash',false);
    }
    if (Math.hypot(p.x-ring[index].x,p.z-ring[index].z) < 3.7) index = (index+ring.length+side)%ring.length;
    d.aim.set(ring[index].x,p.y+1.1,ring[index].z);
    d.hold('dash',true);
    d.walk(0,1);
    d.frame();
    const r = Math.hypot(p.x-centre.x,p.z-centre.z);
    far = Math.max(far,r);
    if (i>90) near=Math.min(near,r);
    for (const w of G.threats.warnings) warnings.add(w.kind);
    active = Math.max(active,enemies.filter(e=>e.alive && e.mode === 'combat').length);
  }
  if (process.env.DUEL_TRACE) console.log('circuit',G.time.now,d.received,d.rpg.hp,turns,near,far,active,tokenPeak,warnings);
  expect(d.player.alive).toBe(true);
  expect(wave).toBe(waves.length);
  expect(turns).toBeGreaterThan(3);
  expect(active).toBe(5);
  expect(tokenPeak.total).toBe(2);
  expect(far).toBeLessThan(at.r);
  expect(near).toBeGreaterThan(7);
  expect(far).toBeGreaterThan(14);
  expect(warnings.has('charge')).toBe(true);
}, 30_000);

it.each([0, Math.PI/2, Math.PI, -Math.PI/2])('cannot hide on the open rim at %f', offset => {
  const r=5.67, x=centre.x+Math.sin(face+offset)*r,z=centre.z+Math.cos(face+offset)*r;
  const d=duel=new Duel(x,z,6,[],60,22,ground(x,z)+.01);
  spawn(d,waves[0]);
  for(let i=0;i<60*19 && d.received===0;++i)d.frame();
  expect(d.received).toBeGreaterThan(0);
},30000);

it('keeps the socket solid, then lets a pursuer drop off the landing', () => {
  const { top } = MARROW_ACCESS;
  const d = duel = new Duel(top.x,top.z,6,[],60,22,ground(top.x,top.z)+.02);
  const actor = d.spawn({ id:'bonepicker', x:top.x,z:top.z,tag:MARROW_HOLD,level:6 });
  const { socket } = MARROW_ACCESS;
  expect(actor.canStand(socket.x,socket.z,top.x,top.z)).toBe(false);
  const y = actor.pos.y;
  actor.applyMove(Math.cos(face)*3.9, -Math.sin(face)*3.9);
  const foot = ground(actor.pos.x,actor.pos.z);
  expect(y-foot).toBeGreaterThan(.5);
  actor.snapGround(1/60);
  expect(Math.abs(actor.pos.y-y)).toBeLessThan(.05);
  for (let i=0;i<60;i++) actor.snapGround(1/60);
  expect(actor.pos.y).toBeCloseTo(foot,1);
});
