import { beforeEach, describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Actor, ActorManager } from '../src/entities/actor';
import { LashAim } from '../src/combat/lash';
import { Combat } from '../src/combat/combat';
import { GrapplePoints } from '../src/combat/grapplePoints';
import { Rpg } from '../src/rpg/rpg';
import { totalXpForLevel } from '../src/rpg/stats';

const hand = new THREE.Vector3(0, 1.5, 0), aim = new THREE.Vector3();
class Rider extends Actor {
  kind = 'rider';
  mounted = true;
  update() {}
}
let rider: Rider;
let lip: ReturnType<GrapplePoints['add']>;
let lash: LashAim;
let combat: Combat;
let down = '', up = '', held = '';
const tick = (n = 1) => {
  for (let i = 0; i < n; i++) {
    G.time.frame++;
    G.time.now += G.time.dt;
    combat.update(G.time.dt);
    down = up = '';
  }
};
beforeEach(() => {
  G.time = { now: 0, dt: 1 / 60, scale: 1, rawDt: 1 / 60, frame: 0, real: 0 };
  G.scene = new THREE.Scene();
  G.events = new Events();
  G.actors = new ActorManager();
  rider = new Rider();
  rider.height = 3;
  rider.pos.set(0, 0, -8);
  G.actors.add(rider);
  G.grapplePoints = new GrapplePoints();
  lip = G.grapplePoints.add(0, 7, -8, 'rim');
  lash = new LashAim();
  G.rpg = new Rpg();
  G.rpg.grantXp(totalXpForLevel(5));
  for (const id of ['bow_horn', 'whip_drover']) {
    G.rpg.addItem(id);
    G.rpg.equip(id);
  }
  G.motor = { pos: new THREE.Vector3(), intent: { x: 0, z: 0 }, yaw: 0, speed: 0, state: 'ground', moveScale: 1, lunge() {}, startGrapple() { return true; } } as any;
  G.player = new Rider();
  G.player.faction = 'player';
  down = up = held = '';
  G.input = {
    device: 'kbm', gameplayEnabled: true, pressed: (a: string) => down === a, consume: () => { down = ''; },
    held: (a: string) => held === a, released: (a: string) => up === a, holdTime: () => 0,
  } as any;
  G.combat = combat = new Combat();
});
const select = (point: THREE.Vector3) => lash.select(hand, hand, aim.copy(point).sub(hand).normalize(), rider, 6.5, 10, 14);

describe('lash choice and release', () => {
  it('selects a centred ledge over a locked rider and the rider at body height', () => {
    expect(select(lip.pos)?.lip).toBe(lip);
    expect(select(rider.aimPoint(new THREE.Vector3()))?.label).toBe('Unseat');
  });
  it('can take a framed plate, resists jitter and rejects retired grips', () => {
    const pos = new THREE.Vector3(0, 2.2, -7);
    const remove = lash.add({ id: 'old', pos, label: 'Split plate' });
    lash.add({ id: 'new', pos: pos.clone().setX(0.24), label: 'Claw' });
    const choice = select(pos)!;
    expect(choice.label).toBe('Split plate');
    expect(select(pos.clone().setX(0.15))?.label).toBe('Split plate');
    remove();
    expect(lash.valid(choice)).toBe(false);
  });
  it('throws once upon release, aborting an unspent cast at a menu boundary', () => {
    let catches = 0;
    combat.addAnchor({ id: 'box', pos: new THREE.Vector3(0, 1.6, -5), label: 'Load', catch: () => { catches++; return true; } });
    tick();
    expect(combat.lashHint).toBe('Load');
    down = held = 'alt'; tick(8);
    expect(combat.whip.active).toBe(false);
    combat.cancelInput();
    held = ''; up = 'alt'; tick(30);
    expect(catches).toBe(0);
    down = up = 'alt'; tick(20);
    expect(catches).toBe(1);
  });
  it('separates the height at release from the joint at contact', () => {
    let airborne=true, exposed=true;
    const pos=new THREE.Vector3(0,2.2,-7);
    const remove=lash.add({id:'plate',label:'Plate',pos,jointOf:rider,
      available:()=>exposed,canThrow:()=>airborne});
    const shot=select(pos)!;
    expect(shot.label).toBe('Plate');
    airborne=false;
    expect(select(pos)?.label).not.toBe('Plate');
    expect(lash.valid(shot)).toBe(false);
    expect(lash.valid(shot,'flight')).toBe(true);
    exposed=false;
    expect(lash.valid(shot,'flight')).toBe(false);
    exposed=true;
    remove();
    expect(lash.valid(shot,'flight')).toBe(false);
  });
  it.each([
    ['tap',4,true],['hold',10,false],['retire',4,false],['steer',4,false],['cancel',4,false],['ground',4,false],
  ] as const)('checks the shown joint through a short press and landing · %s', (mode,frames,catchable) => {
    let catches=0, high=mode!=='ground', open=true;
    const pos=new THREE.Vector3(0,1.6,-5);
    combat.addAnchor({ id:'plate',pos,label:'Plate',canThrow:()=>high,available:()=>open,
      catch:()=>{ catches++;return true; } });
    tick();
    expect(combat.lashHint==='Plate').toBe(high);
    down=held='alt';
    tick();
    high=false;
    if(mode==='retire')open=false;
    if(mode==='steer')pos.x=22;
    if(mode==='cancel')combat.cancelInput();
    tick(frames-1);
    expect(combat.lashHint==='Plate').toBe(catchable);
    expect(catches).toBe(0);
    held=''; up='alt';
    tick(22);
    expect(catches).toBe(catchable?1:0);
    expect(combat.lashHint).not.toBe('Plate');
  });
  it('tracks the live grip through lift, even when it ceases to be a candidate for a new cast',()=>{
    const grip=new THREE.Vector3(0,1.6,-5);
    const landing=grip.clone().addScalar(.5);
    let exposed=true;
    (G.motor as any).startGrapple=(point:THREE.Vector3)=>{
      expect(point).toBe(landing);
      (G.motor as any).state='grapple';
      return true;
    };
    combat.addAnchor({id:'lift',pos:grip,landing,label:'Elbow',available:()=>exposed});
    tick();
    down=up='alt';
    tick(18);
    expect(combat.whip.phase).toBe('latched');
    exposed=false;
    for(let i=0;i<60;i++){
      tick();
      // Bosses move after combat and before the frame is drawn.
      grip.y+=.34;
      expect(combat.whip.tip.y).toBe(grip.y);
    }
    const last=grip.clone();
    (G.motor as any).state='ground';
    tick();
    expect(combat.whip.phase).toBe('recover');
    expect(combat.whip.tip.toArray()).toEqual(last.toArray());
    tick(18);
    expect(grip.toArray()).toEqual(last.toArray());
    expect(combat.whip.active).toBe(false);
  });
  it('toggles aim on each down edge, cancels on blur or stance change', () => {
    combat.setStance('ranged', true);
    tick(50);
    down = held = 'alt'; tick();
    held = ''; up = 'alt'; tick(28);
    expect(combat.ads).toBe(1);
    down = 'alt'; tick(28);
    expect(combat.ads).toBe(0);
    down = 'alt'; tick(28);
    combat.cancelInput();
    expect(combat.ads).toBe(0);
    down = 'alt'; tick(28);
    combat.setStance('melee');
    expect(combat.ads).toBe(0);
  });
  it('begins a light strike in one tick, with no attack after dialogue', () => {
    down = held = 'attack'; tick();
    expect(combat.action?.phase).toBe('windup');
    down = 'attack'; tick();
    G.events.emit('dialog:open', { npc: 'imra', node: 'hello' });
    held = ''; up = 'attack'; tick(24);
    expect(combat.action).toBeNull();
  });
});
