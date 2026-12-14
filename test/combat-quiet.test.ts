import { Scene } from 'three';
import { afterEach, beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { attack } from '../src/enemies/brains/common';
import { retainContact } from '../src/enemies/tokens';
import { roomAt } from '../src/dungeon/layout';
import { TerrainData } from '../src/world/height';
import { Duel } from './duel';

let d: Duel;
beforeAll(async () => {
  G.scene = new Scene();
  G.terrain = new TerrainData();
  await initPhysics();
  addStaticBox(65,-69,150,55,1,55);
  addStaticBox(60,-65,147,1,3,2);
  G.physics.step();
});
afterEach(() => {
  d.close();
  G.dungeon = G.dialog = undefined;
});

function loft(x=65, z=157.1, y=-68) {
  G.dungeon = { inside:true, room:roomAt(65,-68,147.4) };
  d = new Duel(65,147.4,13,[],30,22,-68);
  d.frame(3);
  const e = d.spawn({id:'echo',x,y,z,tag:'uc_loft',scripted:true,level:12});
  e.aggro();
  expect(e.mode).toBe('combat');
  // Stretch a reservation past two quiet windows. No incoming hits
  // should renew combat and the Echo can be interrupted at any time.
  expect(e.startAttack(attack({id:'pulses',windup:21,active:.6,recover:.6,token:'ranged',noHit:true}))).toBe(true);
  d.rpg.damage(100);
  return e;
}

it.each(['interrupt','return','death','despawn','dialogue','room'])('ends a live attack only after %s and six quiet seconds', cause => {
  const e=loft(), hp=d.rpg.hp;
  const events:boolean[]=[];
  G.events.on('combat:state',p=>events.push(p.inCombat));
  d.frame(360);
  expect(d.combat.inCombat).toBe(true);
  expect(d.rpg.hp).toBe(hp);
  expect(G.threats.pressing).toBe(true);
  e.cooldown=20;
  if(cause==='interrupt')e.interruptAttack();
  if(cause==='return')e.startReturn();
  if(cause==='death')e.forceKill();
  if(cause==='despawn')e.despawn();
  if(cause==='dialogue')G.dialog={isOpen:true};
  if(cause==='room')G.dungeon.room=roomAt(68,-54,142);
  expect(G.threats.pressing).toBe(false);
  d.frame(155);
  expect(d.rpg.hp).toBe(hp);
  d.frame(60);
  expect(events).toEqual([false]);
  expect(d.rpg.hp).toBeGreaterThan(hp);
});

it('keeps the last pulse in flight active after an interrupted cast',()=>{
  const e=loft(), hp=d.rpg.hp;
  const pulse=retainContact(e,'ranged')!;
  d.frame(160);
  e.interruptAttack();
  e.cooldown=30;
  d.frame(215);
  expect(d.rpg.hp).toBe(hp);
  pulse.finish();
  d.frame(210);
  expect(d.rpg.hp).toBeGreaterThan(hp);
});

it.each([[55,147.4,-68],[65,173,-68],[65,157,-60]])('allows respite behind stone, beyond the fight or below a shelf at %s %s %s', (x,z,y)=>{
  const e=loft(x,z,y);
  expect(G.threats.pressing).toBe(false);
  expect(e.atkPh).toBe(1);
});


it('restores health on Rise without carrying the previous threat onto the landing',()=>{
  const e=loft();
  d.frame(240);
  expect(d.combat.inCombat).toBe(true);
  d.rpg.damage(d.rpg.hp);
  d.frame();
  expect(d.player.alive).toBe(false);
  expect(e.atk).toBeNull();
  expect(G.threats.pressing).toBe(false);
  d.player.respawn();
  expect(d.rpg.hp).toBe(d.rpg.maxHp);
  expect(G.threats.pressing).toBe(false);
  expect(e.atk).toBeNull();
  d.motor.teleport(33,-68,147.4,0);
  d.frame(215);
  expect(d.combat.inCombat).toBe(false);
});

it('keeps the actual Echo cadence live across a string of clean misses',()=>{
  const e=loft();
  e.interruptAttack();
  const hp=d.rpg.hp;
  d.player.invulnTime=19;
  let pulses=0;
  G.events.on('combat:shoot',ev=>{
    if(ev.weapon!=='echo_pulse')return;
    expect(e.pose.beat).toBe('echo_pulses');
    expect(e.pose.opening).toBeGreaterThan(.88);
    pulses++;
  });
  d.frame(520);
  expect(pulses).toBeGreaterThanOrEqual(3);
  expect(d.received).toBe(0);
  expect(d.combat.inCombat).toBe(true);
  expect(d.rpg.hp).toBe(hp);
});

it.each(['kbm','touch'] as const)('keeps the reticle clear when stone hides the target in the Choir Loft on %s',device=>{
  const echo=loft(55,147.4);
  d.rpg.addItem('bow_horn');
  d.rpg.equip('bow_horn');
  d.combat.setStance('ranged',true);
  expect(d.combat.stance).toBe('ranged');
  G.input.device=device;
  echo.aimPoint(d.aim);
  d.frame();
  expect(d.combat.softTarget?.id).toBeUndefined();
  d.motor.teleport(65,-68,155,0);
  echo.aimPoint(d.aim);
  d.frame();
  expect(d.combat.softTarget?.id).toBe(echo.id);
  d.motor.teleport(65,-68,147.4,0);
  echo.aimPoint(d.aim);
  d.frame();
  expect(d.combat.softTarget?.id).toBeUndefined();
});

it.each(['warden','warden_gilded','echo'])('holds the next %s at its post behind the Choir door', id => {
  G.dungeon = { inside:true, room:roomAt(52,-54,145.6) };
  d = new Duel(65,147.4,13,[],30,22,-68);
  const [e] = d.spawner.spawnGroup(id,1,65,154,0,{ y:-68, level:12, tag:'uc_loft', aggro:true });
  d.frame(150);
  expect(e.mode).toBe('idle');
  expect(G.threats.warnings).toHaveLength(0);
  expect(d.received).toBe(0);
  G.dungeon.room = roomAt(65,-68,147.4);
  d.until(() => e.mode === 'combat',2);
  d.until(() => !!e.atk,7);
  G.dungeon.room = roomAt(52,-54,145.6);
  d.frame(2);
  expect(e.atk).toBeNull();
  expect(G.threats.warnings).toHaveLength(0);
  expect(e.mode).not.toBe('combat');
});
