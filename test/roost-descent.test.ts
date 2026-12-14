import { beforeAll, expect, it } from 'vitest';
import { G } from '../src/core/g';
import { findOpenGround, groundBelow, isOpenGround } from '../src/core/openGround';
import { Camel } from '../src/mounts/camel';
import { Camels } from '../src/mounts/camels';
import { Actor } from '../src/entities/actor';
import { HAPPENINGS } from '../src/quests/content/happenings';
import { Story } from '../src/quests/story';
import { PULPIT_HOIST } from '../src/world/pulpitHoist';
import { ERG_ACCESS, GLASS_ACCESS, HIGH_ACCESS, MARROW_ACCESS, MARROW_BONE_LINE, SPIRE_OUTER_KEY_REACH, SPIRE_PLATFORM_RISE, spireBase } from '../src/world/spireAccess';
import { ROOST_LEE_AZIMUTH, ROOST_LEE_DECKS, ROOST_LEE_LIP, ROOST_LEE_TOE } from '../src/world/roostDescent';
import { ERG_KEYWAY, POI } from '../src/world/zone';
import { Interactables } from '../src/worldlogic/interact';
import { PulpitHoist } from '../src/worldlogic/pulpitHoist';
import { KESH_REST, QUEST_SITES, REST_SITES } from '../src/worldlogic/sites';
import { settle } from '../src/worldlogic/util';
import { routeInstruction } from '../src/ui/guidance';
import { Routes } from '../src/worldlogic/routes';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

it.each([30,60,120])('guides a courier from the eastern lash landing across the Roost at %i Hz',hz=>{
  // Last grounded position after the portrait pilot caught the rim.
  const duel=new Duel(-83.3116,-191.7758,5,[],hz,22,33.9956);
  try {
    const ysolde={x:-92,y:33.971,z:-198,near:2.65,name:'Speak with Kite-Mother Ysolde'};
    const fire={x:-89,y:34,z:-195,near:2.6,name:'Rest at the Roost'};
    const chart=new Routes();
    const start=duel.motor.pos.clone();
    expect(chart.routeTo(fire)?.blocked).toBe(false);
    expect(chart.routeTo(ysolde)?.blocked).toBe(false);
    for(const to of [ysolde,fire]){
      for(let n=0;n<6*hz&&duel.motor.pos.distanceTo(to)>to.near-.3;n++){
        const route=chart.routeTo(to)!;
        expect(route.blocked).toBe(false);
        const next=route.next;
        expect(next.y).toBeGreaterThan(31);
        duel.aim.set(next.x,next.y+1.1,next.z);
        duel.walk(0,1);
        duel.frame(1);
      }
      expect(duel.motor.pos.distanceTo(to)).toBeLessThan(to.near);
      expect(duel.motor.grounded).toBe(true);
    }
    expect(duel.motor.pos.distanceTo(start)).toBeGreaterThan(4);
  }finally{duel.close();}
});

it.each([30, 60])('crosses the real west hoist decks from the Roost at %i Hz', hz => {
  const origin = { x: -90.24, z: -194.16 };
  const y = groundBelow(origin.x, 36, origin.z, 3)!.y;
  const duel = new Duel(origin.x, origin.z, 6, [], hz, 22, y);
  const turns = new Routes();
  const rib = { x: POI.rib_walk.x, z: POI.rib_walk.z, name: 'Rib Walk', near: 12 };
  const landings: { y: number; impact: number }[] = [];
  G.events.on('player:land', ({ impact }) => landings.push({ y: duel.motor.pos.y, impact }));
  try {
    const route = turns.routeTo(rib)!;
    expect(route.blocked).toBe(false);
    expect(route.next).toMatchObject({ ...ROOST_LEE_LIP, name: 'Take the marked west descent' });
    for (const deck of ROOST_LEE_DECKS) {
      for (const lateral of [-1.6, 0, 1.6]) {
        const x = deck.x + Math.cos(ROOST_LEE_AZIMUTH) * lateral;
        const z = deck.z - Math.sin(ROOST_LEE_AZIMUTH) * lateral;
        expect(groundBelow(x, deck.y + 0.4, z, 0.8)?.y).toBeCloseTo(deck.y, 2);
        expect(isOpenGround(x, deck.y + 0.02, z)).toBe(true);
      }
    }
    const course = [...route.path.slice(0, 5)];
    for (const target of course) {
      duel.aim.set(target.x, target.y + 1.1, target.z);
      duel.walk(0, 1);
      duel.until(() => (Math.hypot(duel.motor.pos.x - target.x, duel.motor.pos.z - target.z) < 0.92 &&
        Math.abs(duel.motor.pos.y - target.y) < 1.5 && duel.motor.grounded) || !duel.player.alive, 14);
      expect(duel.player.alive).toBe(true);
    }
    expect(duel.rpg.hp).toBe(duel.rpg.maxHp);
    for (const { y } of ROOST_LEE_DECKS) expect(landings.some(land => Math.abs(land.y - y) < 1)).toBe(true);
    expect(landings.some(land => land.y < 0 && land.impact > 10)).toBe(true);
    expect(duel.motor.pos.distanceTo({ ...ROOST_LEE_TOE, y: G.terrain.heightAt(ROOST_LEE_TOE.x, ROOST_LEE_TOE.z) })).toBeLessThan(2);
    expect(turns.routeTo(rib)?.blocked).toBe(false);
  } finally {
    duel.close();
  }
}, 30_000);

it('keeps the dry route from the hoist and climbs the real lantern stair to the Marrow socket', () => {
  const { x, z } = ROOST_LEE_TOE;
  const duel = new Duel(x, z, 6, []);
  const routes = new Routes();
  const marrow = { x: POI.spire_wormgrave.x, z: POI.spire_wormgrave.z, name: 'Marrow Spire' };
  const marker = { ...MARROW_ACCESS.socket, name: 'Marrow socket', near: MARROW_ACCESS.socket.radius };
  try {
    const approach = routes.routeTo({ ...marrow, near: 26 })!;
    expect(approach.blocked).toBe(false);
    expect(approach.path.map(p => p.name)).toContain('Follow the dry shoulder toward Marrow');
    expect(Math.hypot(approach.path.at(-1)!.x - marrow.x, approach.path.at(-1)!.z - marrow.z)).toBeLessThan(26);
    expect(routes.routeTo(marrow)?.final.near).toBeUndefined();
    expect(routes.routeTo({ ...marrow, near: 26 })?.final.near).toBe(26);
    for (const [x, z] of MARROW_BONE_LINE.slice(0, 4)) {
      duel.aim.set(x, G.terrain.heightAt(x, z) + 1.5, z);
      duel.walk(0, 1);
      duel.until(() => Math.hypot(duel.motor.pos.x - x, duel.motor.pos.z - z) < 0.85, 9);
    }
    const foot = MARROW_ACCESS.foot;
    duel.motor.teleport(foot.x, G.terrain.heightAt(foot.x, foot.z), foot.z);
    const stair = routes.routeTo(marker)!;
    expect(stair.blocked).toBe(false);
    expect(stair.next).toMatchObject({ ...MARROW_ACCESS.top, name: 'Climb the lantern stair to the socket' });
    duel.aim.set(marker.x, stair.next.y + 1, marker.z);
    duel.walk(0, 1);
    for (let i = 0; i < 240 && Math.hypot(duel.motor.pos.x - marker.x, duel.motor.pos.z - marker.z) >= marker.radius; i++) duel.frame();
    expect(Math.hypot(duel.motor.pos.x - marker.x, duel.motor.pos.z - marker.z), JSON.stringify(duel.motor.pos)).toBeLessThan(marker.radius);
    expect(duel.motor.pos.y).toBeCloseTo(stair.next.y, 1);
    expect(duel.motor.grounded && isOpenGround(duel.motor.pos.x, duel.motor.pos.y, duel.motor.pos.z)).toBe(true);
    expect(duel.rpg.hp).toBe(duel.rpg.maxHp);
  } finally { duel.close(); }
}, 30_000);

it.each([GLASS_ACCESS, HIGH_ACCESS])('walks the lantern stair to $centre.name and preserves the usable dais', access => {
  const { x, z } = access.foot;
  const duel = new Duel(x, z, 11, []);
  const routes = new Routes();
  const { centre, socket } = access;
  const summit = spireBase(access, G.terrain.heightAt(centre.x, centre.z)) + SPIRE_PLATFORM_RISE;
  const key = { x: centre.x, z: centre.z, y: summit - SPIRE_PLATFORM_RISE, name: centre.name, near: SPIRE_OUTER_KEY_REACH };
  try {
    const route = routes.routeTo(key)!;
    expect(route.blocked).toBe(false);
    expect(route.next).toMatchObject({ ...access.top, name: 'Climb the lantern stair to the socket' });
    duel.aim.set(socket.x, summit + 1.2, socket.z);
    duel.walk(0, 1);
    duel.until(() => Math.hypot(duel.motor.pos.x - centre.x, duel.motor.pos.z - centre.z) < key.near, 10);
    expect(Math.abs(duel.motor.pos.y - summit)).toBeLessThan(0.45);
    expect(duel.motor.grounded && duel.rpg.hp === duel.rpg.maxHp).toBe(true);
    const off = routes.routeTo({ x: x + 1.5, z: z + 0.5, name: 'Beyond the dais' })!;
    expect(off.path[0].name).toBe('Leave by the lantern stair');
  } finally { duel.close(); }
}, 30_000);

it('places the migration off the Marrow route and starts the flock only in its own clearing', () => {
  const def = HAPPENINGS.find(h => h.id === 'kite_migration')!;
  const site = def.site(ROOST_LEE_TOE, 6, () => 0.5)!;
  expect(Math.hypot(site.x - ROOST_LEE_TOE.x, site.z - ROOST_LEE_TOE.z)).toBeGreaterThan(65);
  const [approach, swarm] = def.build(site, 6).steps;
  expect(approach.onStart?.every(a => a.do !== 'spawn')).toBe(true);
  expect(approach.objectives[0]).toMatchObject({ type: 'reach', at: { ...site, r: 32 } });
  expect(swarm.onStart?.filter(a => a.do === 'spawn').map(a => a.aggro)).toEqual([false, false]);
});

it.each([30,60,120])('keeps a live chase outside the talus at %i Hz', hz => {
  const duel=new Duel(150,-8.9,13,[],hz,12);
  try{
    for(let x=142;x<=152;x+=.5){
      const c=new Camel({x,z:-12,yaw:0,seed:3001,role:'enemy'});
      c.state='enemy';
      c.speed=11.5;
      c.steer(0,-1,3);
      let furthest=c.pos.z;
      for(let i=0;i<hz*2;i++){
        c.update(1/hz);
        furthest=Math.min(furthest,c.pos.z);
      }
      expect(furthest,'pass at x='+x).toBeLessThan(-13);
      expect(furthest,'passed through the footing at x='+x).toBeGreaterThan(-22.5);
    }
  }finally{duel.close();}
});

it('leaves the foot of the Pulpit clear after a live chase to the rim', () => {
  const { board, landing, useId } = PULPIT_HOIST;
  const duel = new Duel(165,-16,13,[],30,498);
  const before = { story:G.story, interact:G.interact, camels:G.camels, worldState:G.worldState };
  const interact = G.interact = new Interactables();
  G.camels = new Camels();
  G.story = new Story();
  G.story.set('spire_lit:spire_redwall');
  const hoist = new PulpitHoist(interact);
  G.worldState = { pulpitHoist: hoist } as typeof G.worldState;
  duel.beforeActors = dt => hoist.update(dt);
  try {
    // Positions, original turns and patrol IDs from the portrait climb.
    const patrol = [
      [duel.spawn({id:'raider',x:159.38,z:-19.81,pointId:'rai_rw_1'}),132.46,-7.51],
      [duel.spawn({id:'raider',x:165.20,z:-21.43,pointId:'rai_rw_1'}),131.38,-8.33],
      [duel.spawn({id:'rider',x:140.6,z:2.6,pointId:'rdr_rd_1'}),136.44,19.66],
    ] as const;
    duel.frame(2);
    for(const [e,x,z] of patrol){
      Object.assign(e.home,{x,z});
      e.aggro(false);
      expect(e.mode).toBe('combat');
    }
    expect(patrol[2][0].externalMove).toBe(true);
    // Give the patrol six seconds on the marked gate approach
    // before the rider gains the rim.
    const rider=patrol[2][0];
    duel.motor.teleport(150,G.terrain.heightAt(150,-8.9),-8.9);
    duel.frame(180);
    const received=duel.received;
    const y=groundBelow(board.x,board.y+1.1,board.z,3)!.y;
    duel.motor.teleport(board.x,y,board.z);
    duel.frame(30*2);
    expect(patrol.some(([e])=>e.mode==='combat')).toBe(true);
    duel.frame(30*15);
    for(const [e] of patrol){
      expect(e.mode,e.pointId).not.toBe('combat');
      expect(Math.hypot(e.pos.x-e.home.x,e.pos.z-e.home.z),e.pointId).toBeLessThan(29);
      expect(Math.hypot(e.pos.x-landing.x,e.pos.z-landing.z),e.pointId).toBeGreaterThan(14);
    }
    expect(interact.useNearby(useId)).toBe(true);
    duel.frame(30*6);
    expect(hoist.inTransit).toBe(true);
    // The descent crosses the Lancer's sightline. A new alarm while
    // on the rope must not drag him back to the landing.
    rider.aggro(false);
    expect(rider.mode).not.toBe('combat');
    duel.frame(30*3);
    expect(Math.hypot(duel.motor.pos.x-landing.x,duel.motor.pos.z-landing.z)).toBeLessThan(2.65);
    expect(duel.received).toBe(received);
    expect(G.threats.landingGrace).toBeGreaterThan(0);
    duel.frame(30*2);
    expect(G.threats.landingGrace).toBe(0);
    rider.aggro(false);
    expect(rider.mode).toBe('combat');
  } finally { duel.close(); Object.assign(G,before); }
},30_000);

it('takes the High Spire windlass down its checked arc and keeps an interrupted trip at a stable stop', () => {
  const { board, landing, upperStop, lowerStop, useId } = PULPIT_HOIST;
  const y = groundBelow(board.x, board.y + 1.1, board.z, 3)!.y;
  const duel = new Duel(board.x, board.z, 11, [], 30, 22, y);
  const before = { story: G.story, interact: G.interact, discovery: G.discovery };
  const interact = G.interact = new Interactables();
  G.story = new Story();
  for (const site of REST_SITES.filter(s => s.id === upperStop || s.id === lowerStop)) {
    interact.add({ ...site, radius: site.r!, enabled: () => false });
  }
  const hoist = new PulpitHoist(interact);
  const save = duel.player.restSave();
  duel.beforeActors = dt => hoist.update(dt);
  try {
    duel.frame(5);
    expect(interact.useNearby(useId)).toBe(false);
    G.story.set('spire_lit:spire_redwall');
    const routes = new Routes(), onnoway = { x: -8, z: 14, name: 'Return to Onnoway' };
    const high = HIGH_ACCESS.centre, step = HIGH_ACCESS.keyLanding;
    duel.motor.teleport(step.x, spireBase(HIGH_ACCESS, G.terrain.heightAt(high.x, high.z)) + SPIRE_PLATFORM_RISE, step.z);
    expect(routes.routeTo(onnoway)?.path.map(node => node.name)).toContain('Ride the Banner windlass down');
    duel.motor.teleport(board.x, y, board.z);
    duel.frame(2);
    const route = routes.routeTo(onnoway)!;
    expect(route.next).toMatchObject({ name: 'Ride the Banner windlass down' });
    expect(interact.useNearby(useId)).toBe(true);
    duel.frame(113);
    expect(duel.motor.state).toBe('external');
    expect(duel.motor.pos.y).toBeGreaterThan(10);
    expect(duel.motor.pos.y).toBeLessThan(y - 4);
    const interrupted = save.save();
    expect(interrupted).toMatchObject({ stop: upperStop });
    // Boot has a fresh motor and no in-flight carriage before applying the saved stop.
    duel.motor.setExternal(false);
    duel.motor.teleport(6, G.terrain.heightAt(6, 226), 226);
    duel.frame();
    save.load(interrupted, { sameWorld: false });
    duel.frame(4);
    expect(duel.motor.grounded && isOpenGround(duel.motor.pos.x, duel.motor.pos.y, duel.motor.pos.z)).toBe(true);
    expect(Math.hypot(duel.motor.pos.x - board.x, duel.motor.pos.z - board.z)).toBeLessThan(1.35);
    expect(interact.useNearby(useId)).toBe(true);
    const patrol = new class extends Actor {
      readonly kind = 'enemy';
      update(): void { /* The patrol stays on the delivery point for this transit. */ }
    }();
    patrol.pos.set(landing.x, G.terrain.heightAt(landing.x, landing.z), landing.z);
    G.actors.add(patrol);
    duel.frame(240);
    expect(hoist.inTransit).toBe(true);
    expect(duel.motor.pos.y).toBeLessThan(0);
    expect(save.save()).toMatchObject({ stop: upperStop });
    duel.frame(110);
    expect(duel.motor.pos.y).toBeGreaterThan(20);
    expect(duel.motor.pos.y).toBeLessThan(y - 4);
    duel.until(() => !hoist.inTransit, 10);
    expect(duel.motor.pos.y).toBeCloseTo(y, 1);
    expect(save.save()).toMatchObject({ stop: upperStop });
    patrol.remove = true;
    duel.frame(2);
    expect(interact.useNearby(useId)).toBe(true);
    duel.until(() => duel.motor.state !== 'external', 10);
    expect(Math.hypot(duel.motor.pos.x - landing.x, duel.motor.pos.z - landing.z)).toBeLessThan(2.65);
    expect(duel.motor.grounded && duel.rpg.hp === duel.rpg.maxHp).toBe(true);
    const delivered = save.save();
    expect(delivered).toMatchObject({ stop: lowerStop });
    save.load(delivered, { sameWorld: false });
    expect(isOpenGround(duel.motor.pos.x, duel.motor.pos.y, duel.motor.pos.z)).toBe(true);
    expect(Math.hypot(duel.motor.pos.x - landing.x, duel.motor.pos.z - landing.z)).toBeLessThan(2.65);
  } finally {
    duel.close();
    Object.assign(G, before);
  }
}, 30_000);

it('keeps every campfire outside the rock shells and reaches Kesh from the open south lane', () => {
  for (const fire of REST_SITES.filter(site => site.kind === 'campfire')) {
    const { x, z } = G.interact?.get?.(fire.id) ?? settle(fire.x, fire.z, fire.settle ?? 0);
    const surface = G.terrain.heightAt(x, z);
    const top = groundBelow(x, surface + 75, z, 80)!;
    expect(top.y - surface, fire.id).toBeLessThan(2.8);
    expect(findOpenGround(x, surface, z, fire.r, 1.5), fire.id).not.toBeNull();
  }
  const approach = { x: 171.8, z: 94 };
  const duel = new Duel(approach.x, approach.z, 11, []);
  try {
    const fire = { ...KESH_REST, name: KESH_REST.prompt, near: KESH_REST.r };
    expect(new Routes().routeTo(fire)?.blocked).toBe(false);
    duel.aim.set(fire.x, G.terrain.heightAt(fire.x, fire.z) + 1.2, fire.z);
    duel.walk(0, 1);
    duel.until(() => Math.hypot(duel.motor.pos.x - fire.x, duel.motor.pos.z - fire.z) < fire.r! - 0.3, 5);
    expect(duel.motor.grounded && duel.rpg.hp === duel.rpg.maxHp).toBe(true);
  } finally { duel.close(); }
}, 30_000);

it('exposes the Erg socket at the head of the worn keyway and rescues the old buried camera position', () => {
  const { centre, socket } = ERG_ACCESS;
  const y = G.terrain.heightAt(centre.x, centre.z);
  const x = -174.4466, z = 197.5027;
  expect(isOpenGround(x, 32.1771, z)).toBe(false);
  const rescue = findOpenGround(x, 32.1771, z, 4, 3)!;
  expect(rescue).not.toBeNull();
  expect(isOpenGround(rescue.x, rescue.y, rescue.z)).toBe(true);
  const step = groundBelow(centre.x, y + 3.4, centre.z + 2.7, 2);
  expect(step?.y).toBeCloseTo(y + 2.5, 2);
  const { pry, bed } = ERG_KEYWAY;
  const socketDef = QUEST_SITES.find(s => s.id === centre.id)!;
  expect(socketDef).toMatchObject({ x: socket.x, z: socket.z, r: socket.radius });
  const range = Math.hypot(pry.x-socket.x, pry.z-socket.z);
  expect(range).toBeLessThan(socket.radius);
  expect(range).toBeGreaterThan(1.2);
  expect((socket.x-centre.x)*(bed.z-centre.z)-(socket.z-centre.z)*(bed.x-centre.x)).toBeCloseTo(0);
  const duel = new Duel(-169.82, 189.83, 4, []);
  try {
    duel.aim.set(socket.x, y + 2.7, socket.z);
    duel.walk(0, 1);
    const gap = () => Math.hypot(duel.motor.pos.x-socket.x, duel.motor.pos.z-socket.z);
    duel.until(() => gap() < 2.5, 4);
    expect(gap()).toBeLessThan(2.5);
    expect(duel.motor.grounded).toBe(true);
    duel.frame(60);
    expect(gap()).toBeGreaterThan(.7);
    expect(duel.player.alive).toBe(true);
  } finally { duel.close(); }
}, 30_000);

it.each(['earned','marrow','hold','unseen','before','after','trial','other road','closer camp','occupied','gone'] as const)(
  'returns the Rib Walk or Marrow to the earned summit only when it is open and nearer (%s)', condition => {
    const before = { story:G.story, quests:G.quests, interact:G.interact, discovery:G.discovery, trials:G.trials };
    const spire = condition === 'marrow' || condition === 'hold';
    const retry = spire || condition === 'earned';
    const duel = spire ? new Duel(-116,-110,6,[],60) : new Duel(-142.46,condition === 'other road' ? -42 : -143.82,6,[],60);
    try {
      const player = duel.player;
      const def = REST_SITES.find(site => site.id === 'rest_roost')!;
      const interact = G.interact = new Interactables();
      const fire = interact.add({ ...def, radius:def.r! });
      G.story = new Story();
      G.discovery = { isFound:(id:string) => id === 'kite_roost' && condition !== 'unseen' };
      const step = spire ? condition : condition === 'before' ? 'roost' : condition === 'after' ? undefined : 'barbs';
      G.quests = { currentStep:() => step && ({id:step}) };
      if (condition === 'trial') G.trials = { current:'replay' };
      if (condition === 'gone') interact.remove(fire.id);
      if (condition === 'occupied') {
        const brute = new class extends Actor {
          readonly kind = 'enemy';
          update() {}
        }();
        brute.pos.set(fire.x,fire.gy,fire.z);
        G.actors.add(brute);
      }
      duel.frame(2);
      if (condition === 'closer camp') player.setRespawn(-144,-150);
      else player.setRespawn(-148.44,159.40);
      const rest = player.restSave(), saved = rest.save(), checkpoint = player.respawnPoint.clone();
      const hit = { attacker:null, amount:10000, kind:'fall' as const, premitigated:true };
      player.takeDamage(hit);
      expect(player.alive).toBe(false);
      expect(player.retryPlace).toBe(retry ? 'the Roost' : undefined);
      if (!retry) return;
      player.respawn();
      expect(player.retryPlace).toBeUndefined();
      expect(player.respawnPoint).toEqual(checkpoint);
      expect(rest.save()).toEqual(saved);
      expect(G.story.has('visited_rest:rest_roost')).toBe(false);
      duel.frame(32);
      const {x,y,z} = duel.motor.pos;
      expect(Math.hypot(x-fire.x,z-fire.z)).toBeLessThan(fire.radius+.01);
      expect(y).toBeGreaterThan(31);
      expect(isOpenGround(x,y,z)).toBe(true);
      expect(duel.motor.grounded).toBe(true);
      expect(duel.motor.rescues).toBe(0);
      expect(duel.rpg.hp).toBe(duel.rpg.maxHp);
    } finally {
      duel.close();
      Object.assign(G,before);
    }
  });

it.each([30,60,120])('reaches the windlass on foot from the lit socket at %i Hz',hz=>{
  const { board, useId } = PULPIT_HOIST;
  const duel = new Duel(138.49083,-50.18599,13,[],hz,22,59.38365);
  const before = { story: G.story, interact: G.interact, discovery: G.discovery };
  const interact = G.interact = new Interactables();
  G.story = new Story();
  G.story.set('spire_lit:spire_redwall');
  G.story.set('pulpit_gate_open');
  const hoist = new PulpitHoist(interact);
  const chart = new Routes();
  const onnoway = { x:-16,z:-6,y:-12.975,near:2.65,name:'Speak with Per Onnoway' };
  const p=duel.motor.pos;
  const limit=20;
  try {
    duel.frame(3);
    for (let i=0;i<limit && p.y>51;i++) {
      const path=chart.routeTo(onnoway)!;
      const next=path.next, d=Math.hypot(p.x-next.x,p.z-next.z);
      const range=Math.hypot(p.x-board.x,p.z-board.z);
      expect(path.path.some(point => point.id === useId)).toBe(true);
      if (range <= board.radius && interact.useNearby(useId)) break;
      duel.aim.set(next.x,next.y+1,next.z);
      duel.walk(0, d < 2.6 ? .64 : 1);
      duel.hold('dash',d>8);
      duel.frame(Math.round(hz*Math.max(.135,Math.min(.725,d*.185))));
      duel.walk(0,0);
      duel.hold('dash',false);
      duel.frame(Math.max(2,Math.floor(hz*.09)));
    }
    expect(hoist.inTransit).toBe(true);
    expect(duel.player.alive).toBe(true);
    expect(p.y).toBeGreaterThan(56);
  } finally {
    duel.close();
    Object.assign(G, before);
  }
},30_000);

it('holds the windlass turn while guarded and boards while facing over the rim', () => {
  const { board, useId, dx, dz } = PULPIT_HOIST;
  const x = board.x + 1.45 * dx, z = board.z + 1.45 * dz;
  const duel = new Duel(x,z,13,[],60,22,board.y+.08);
  const before = { story:G.story, interact:G.interact, worldState:G.worldState };
  const interact = G.interact = new Interactables();
  const pulpitHoist = new PulpitHoist(interact);
  G.worldState = { pulpitHoist };
  G.story = new Story();
  G.story.set('spire_lit:spire_redwall');
  G.story.set('pulpit_gate_open');
  const chart = new Routes();
  const pin = { x:-16,z:-6,y:-12.975,near:2.65,name:'Speak with Per Onnoway',
    label:'Speak with Per Onnoway',kind:'main',questId:'main_08_undercroft' };
  try {
    const guard = duel.spawn({ id:'raider',tag:'ms07_pulpit',x:board.x - dx*4,z:board.z - dz*4,level:11,y:board.y });
    duel.frame(9);
    duel.motor.yaw = Math.atan2(-dx,-dz);
    const view = chart.routeTo(pin)!;
    expect(view.next.id).toBe(useId);
    expect(pulpitHoist.guarded).toBe(true);
    expect(routeInstruction(pin,{...view,blocked:true})).toBe('Drive the guards off the windlass');
    expect(interact.useNearby(useId)).toBe(false);
    guard.forceKill();
    expect(routeInstruction(pin,chart.routeTo(pin)!)).toBe('Ride the Banner windlass down');
    expect(interact.useNearby(useId)).toBe(true);
    expect(pulpitHoist.inTransit).toBe(true);
  } finally {
    duel.close();
    Object.assign(G,before);
  }
},30_000);
