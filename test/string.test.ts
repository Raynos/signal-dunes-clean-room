import { Vector3 } from 'three';
import { beforeAll, beforeEach, expect, test } from 'vitest';
import { buildWorld } from './world';
import { G } from '../src/core/g';
import { hashString } from '../src/core/math';
import { Events } from '../src/core/events';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { CaravanEvent } from '../src/quests/caravanEvent';
import { Happenings } from '../src/quests/happenings';
import { EVACUATION_WRECK } from '../src/quests/aftermath';
import { ActorManager } from '../src/entities/actor';
import { crossing } from '../src/render/passing';
import { RightOfWay } from '../src/mounts/rightOfWay';
import { Caravans } from '../src/mounts/caravans';
import { Camels } from '../src/mounts/camels';
import { isOpenGround } from '../src/core/openGround';
import { initWorldLogic, updateWorldLogic } from '../src/worldlogic';
import { Routes } from '../src/worldlogic/routes';
import { Interactables } from '../src/worldlogic/interact';
import { addStaticBox } from '../src/core/physics';

beforeAll(buildWorld,120000);
beforeEach(()=>{
  G.events=new Events();
  G.story=new Story();
  G.motor=null as any;
  G.camels=null;
  G.actors=new ActorManager();
  G.happenings=null;
  G.trials=null;
  G.uzur=null;
});

test('Patience answers a far-away whistle from the well and waits on dry, reachable ground', () => {
  G.story.set('unlock:camel');
  const x = -22.21, z = 26.39;
  G.motor = { pos:new Vector3(x,G.terrain.heightAt(x,z),z), vel:new Vector3(), state:'ground', yaw:2.266, speed:0 } as typeof G.motor;
  const previous = { camera:G.cam, routes:G.routes };
  G.cam = { yaw:2.266 } as typeof G.cam;
  G.routes = new Routes();
  const camels = new Camels();
  const patience = camels.owned!;
  patience.placeAt(-148.94,73.31,0);
  try {
    expect(camels.callMount()).toBe(true);
    for (let i=0; i<20 && !camels.called; i++) camels.update(1/60);
    expect(camels.called).toBe(patience);
    expect(Math.hypot(patience.pos.x - 16.43,patience.pos.z + 5.14)).toBeGreaterThan(2);
    for (let i=0;i<60*34 && camels.called;i++) {
      camels.update(1/60);
      G.actors.update(1/60);
    }
    expect(camels.called).toBeNull();
    expect(Math.hypot(patience.pos.x - x,patience.pos.z - z)).toBeLessThan(10);
    expect(G.terrain.surfaceAt(patience.pos.x,patience.pos.z)).not.toBe('water');
  } finally {
    camels.dispose();
    G.cam = previous.camera;
    G.routes = previous.routes;
  }
});

test('a nearby whistle leads Patience out of the pen without moving her spawn', () => {
  G.story.set('unlock:camel');
  const x = -8, z = 14;
  G.motor = { pos:new Vector3(x,G.terrain.heightAt(x,z),z), vel:new Vector3(), state:'ground', yaw:0, speed:0 } as typeof G.motor;
  const previous = G.routes;
  G.routes = new Routes();
  const camels = new Camels();
  const patience = camels.owned!;
  const start = patience.pos.clone();
  try {
    expect(camels.callMount()).toBe(true);
    expect(patience.pos).toEqual(start);
    let gate = false;
    for (let i=0;i<60*34 && camels.called;i++) {
      camels.update(1/60);
      G.actors.update(1/60);
      if (patience.pos.x < 19.65 && patience.pos.x > 19.15 && Math.abs(patience.pos.z - 4) < 1.6) gate = true;
    }
    expect(gate).toBe(true);
    expect(camels.called).toBeNull();
    expect(Math.hypot(patience.pos.x - x,patience.pos.z - z)).toBeLessThan(4);
  } finally {
    camels.dispose();
    G.routes = previous;
  }
});

test('both talk routes reject a solid wall and admit the speaker over a low counter', () => {
  const interaction = new Interactables();
  const x = -50, z = 9, y = G.terrain.heightAt(x,z) + 12;
  G.motor = { pos:new Vector3(x,y,z), yaw:0 } as typeof G.motor;
  let called = false;
  const speaker = interaction.add({ id:'speaker', kind:'npc', x, z:z-2.1, y, radius:2.8,
    prompt:'Talk', requiredTalk:()=>true, onUse:()=>{ called=true; } });
  const box = addStaticBox(x,y+0.37,z-1.03,.8,.37,.15);
  const wall = addStaticBox(x,y+1.37,z-1.03,.8,.64,.15);
  try {
    G.physics.step();
    expect(interaction.pick()).toBeNull();
    expect(interaction.useNearby(speaker.id)).toBe(false);
    expect(called).toBe(false);
    wall.setEnabled(false);
    G.physics.step();
    expect(interaction.pick()).toBe(speaker);
    expect(interaction.useNearby(speaker.id)).toBe(true);
    expect(called).toBe(true);
  } finally {
    G.physics.removeCollider(box,true);
    G.physics.removeCollider(wall,true);
  }
});

test('the last rope follows a loan, its return and the rescued camel on reload',()=>{
  const m=new Camels(), p=new Vector3();
  G.story.set('sleeper_defeated');
  G.events.emit('story:cue',{id:'epilogue_borrowed_camel'});
  const loan=m.storyLead!;
  expect(m.canRide(loan)).toBe(false);
  expect(m.getLeadHalter(p)).toBe(true);
  expect(Math.hypot(p.x+11.25,p.z-51.45)).toBeLessThan(1.7);
  for(let i=-3;i<=3;i++)for(let j=-5;j<=5;j++) {
    const x=loan.pos.x+i*.4,z=loan.pos.z+j*.4;
    expect(isOpenGround(x,G.terrain.heightAt(x,z),z)).toBe(true);
  }
  const stray=m.spawn({x:-68,z:121,role:'stray',seed:hashString('lost_camel_oldsalt')});
  stray.playerRiding=true;
  G.story.set('caravans_return');
  G.events.emit('story:cue',{id:'old_salt_reunion'});
  expect(stray.remove).toBeFalsy();
  expect(m.storyLead).toBe(loan);
  stray.playerRiding=false;
  m.update(.51);
  expect(loan.remove&&stray.remove).toBe(true);
  const salt=m.storyLead!;
  expect(salt.displayName).toBe('Old Salt');
  G.events.emit('story:cue',{id:'epilogue_old_salt'});
  expect(m.storyLead).toBe(salt);
  const save=m.saveState();
  expect(save?.x).toBeCloseTo(m.owned!.pos.x,2);
  m.dispose();
  const fresh=new Camels();
  fresh.loadState(save);
  fresh.update(.51);
  expect(fresh.storyLead?.seed).toBe(salt.seed);
  expect(fresh.list.filter(c=>c.seed===salt.seed)).toHaveLength(1);
  fresh.resetState();
  expect(fresh.getLeadHalter(p)).toBe(false);
  fresh.dispose();
});

test('the actual string carries the wagon, shelters and waits for a clear road',()=>{
  const strings=new Caravans();
  G.motor={pos:new Vector3(-13,0,-69)} as any;
  G.events.emit('story:cue',{id:'caravan_attacked',arg:'19,133'});
  const c=strings.list.find(q=>q.underAttack)!;
  expect(c.escort?.wheel.x).toBeCloseTo(19);
  const run={position:{x:-13,z:-69},site:{x:-22,z:-86},heading:Math.atan2(9,17),seconds:62,
    status:'moving',sheltered:false};
  G.happenings={intercept:run,aftermath:[]};
  G.story.set('sleeper_awake');
  G.events.emit('story:cue',{id:'caravan_intercept'});
  for(let i=0;i<=170;i++){
    run.position.x=-13-9*i/170;run.position.z=-69-17*i/170;
    strings.update(.1);
    expect(c.escort?.wheel.x).toBeCloseTo(run.position.x,4);
    expect(c.escort?.wheel.z).toBeCloseTo(run.position.z,4);
    expect(Math.hypot(c.x-run.position.x,c.z-run.position.z)).toBeCloseTo(3.45,3);
  }
  expect(c.escort!.distance).toBeCloseTo(Math.hypot(9,17),3);
  expect(strings.list.filter(q=>q.instantiated)).toEqual([c]);
  run.sheltered=true;
  run.status='saved';
  G.events.emit('story:cue',{id:'caravan_intercept_saved'});
  for(let i=0;i<90;i++)strings.update(.1);
  expect(c.members.filter(m=>(m.actor as any)?.sitting)).toHaveLength(2);
  expect(c.escort?.released).toBe(false);
  G.story.set('sleeper_defeated');
  for(let i=0;i<100;i++)strings.update(.1);
  expect(c.escort?.released).toBe(true);
  expect(c.members.filter(m=>(m.actor as any)?.sitting)).toHaveLength(0);
  expect(c.escort!.distance).toBeGreaterThan(20);
  strings.dispose();
});

test.each([30,60,120])('a cut moves the team and its pin prompt together at %i Hz',hz=>{
  const s=new Caravans(),site={x:19,z:133};
  G.interact=new Interactables();
  G.motor={pos:new Vector3(23,G.terrain.heightAt(23,128),128)} as typeof G.motor;
  G.events.emit('story:cue',{id:'caravan_attacked',arg:'19,133'});
  const c=new CaravanEvent(site);
  G.happenings={caravan:c,aftermath:[]};
  c.update(50,'reach');
  c.update(1/hz,'defend');
  s.update(1/hz);
  const w=s.wagon!,company=s.list.find(q=>q.underAttack)!;
  const start={...w.wheel},first=[company.x,company.z];
  const pin=G.interact.get('caravan_wheel')!;
  const at={...pin};
  expect(G.interact.use('caravan_snag')).toBe(true);
  expect(G.interact.use('caravan_snag')).toBe(false);
  let before=0;
  for(let j=0;j<2*hz;j++){
    c.update(1/hz,'defend');
    s.update(1/hz);
    const d=Math.hypot(w.wheel.x-start.x,w.wheel.z-start.z);
    expect(d).toBeGreaterThanOrEqual(before-1e-5);
    expect(d-before).toBeLessThan(1.24/hz);
    expect(Math.hypot(pin.x-at.x,pin.z-at.z)).toBeCloseTo(d,5);
    expect(Math.hypot(company.x-first[0],company.z-first[1])).toBeCloseTo(d,5);
    before=d;
  }
  expect(before).toBeCloseTo(1.16,5);
  expect(w.distance).toBeCloseTo(1.16,5);
  expect(G.interact.use(pin.id)).toBe(true);
  expect(c.braced).toBe(10);
  expect(G.interact.use(pin.id)).toBe(false);
  c.update(9.98,'defend');
  expect(c.braced).toBeCloseTo(.02);
  c.update(.1,'defend');
  expect(c.braced).toBe(0);
  G.events.emit('story:cue',{id:'caravan_saved',arg:'19,133'});
  c.finish();
  G.happenings.caravan=null;
  expect(G.interact.has(pin.id)).toBe(false);
  s.update(1/hz);
  expect(w.distance).toBeCloseTo(1.16,5);
  expect(company.escort).toBe(w);
  s.dispose();
});

test('a broken axle cannot walk away on the next caravan tick',()=>{
  const strings=new Caravans();
  G.motor={pos:new Vector3(19,0,133)} as any;
  G.events.emit('story:cue',{id:'caravan_attacked',arg:'19,133'});
  const c=strings.list.find(q=>q.underAttack)!;
  strings.update(.2);
  expect(c.instantiated).toBe(true);
  G.events.emit('story:cue',{id:'caravan_grounded',arg:'19,133'});
  G.happenings={aftermath:[{id:'caravan_attack',outcome:'lost'}]};
  for(let i=0;i<80;i++)strings.update(.1);
  expect(c.instantiated).toBe(false);
  expect(strings.wagon).toBeNull();
  expect(c.members.every(m=>m.actor===null)).toBe(true);
  strings.dispose();
});

test.each([true, false])('a saved string restores its holder with shelter %s and only returns once', (sheltered) => {
  const road = G.happenings = new Happenings(new QuestSystem());
  G.story.set('sleeper_awake');
  const site = { x: -22, z: -86 };
  G.motor = { pos: new Vector3(site.x, G.terrain.heightAt(site.x, site.z), site.z) } as typeof G.motor;
  road.deserialize({ intercept: { site, position: site, status: 'saved', seconds: 10, sheltered, returned: false } });
  const strings = new Caravans();
  strings.update(0.43);
  const first = strings.wagon!;
  expect(first.run).toBe(road.intercept);
  expect(first.shelter > 0).toBe(sheltered);
  expect(road.aftermath).toEqual([]);
  G.story.set('sleeper_defeated');
  G.trials = { current: { id: 'rusk' } };
  strings.update(15);
  expect(first.released).toBe(false);
  G.trials = null;
  for (let i = 0; i < 1300 && !road.intercept?.returned; i++) strings.update(0.25);
  expect(first.released).toBe(true);
  expect(road.intercept?.returned).toBe(true);
  expect(G.story.has('intercept_returned')).toBe(true);
  strings.dispose();
  const data = structuredClone(road.serialize());
  road.deserialize(data);
  const continued = new Caravans();
  continued.update(0.25);
  expect(continued.wagon).toBeNull();
  expect(road.aftermath).toEqual([]);
  continued.dispose();
});

test('a missed evacuation restores the visible wreck without restoring its live holder', () => {
  const road = G.happenings = new Happenings(new QuestSystem());
  G.motor = { pos: new Vector3(-22, 0, -86) } as typeof G.motor;
  const before = new Caravans();
  G.story.set('sleeper_awake');
  before.update(0.25);
  expect(before.wagon?.run?.status).toBe('moving');
  road.update(62);
  expect(before.wagon).toBeNull();
  expect(road.aftermath[0]).toMatchObject({ id: EVACUATION_WRECK, outcome: 'lost' });
  before.dispose();
  road.deserialize(structuredClone(road.serialize()));
  const continued = new Caravans();
  continued.update(0.25);
  expect(continued.wagon).toBeNull();
  expect(road.aftermath[0].markers).toContainEqual(expect.objectContaining({ x: -22, z: -86, kind: 'wrecked_wagon' }));
  continued.dispose();
});

test('the prompt and the same interact press agree between Hask and Patience at the gate', () => {
  G.story.set('unlock:camel');
  G.quests = new QuestSystem();
  G.quests.register(MAIN_QUEST);
  const camels = G.camels = new Camels();
  const motor = {
    pos: new Vector3(19.38, G.terrain.heightAt(19.38, 3.9), 3.9), vel: new Vector3(), yaw: 0, state: 'ground',
    setExternal(on: boolean) { this.state = on ? 'external' : 'ground'; },
  };
  G.motor = motor as unknown as typeof G.motor;
  let pressed = false;
  G.input = { pressed: () => pressed, held: () => false, consume: () => { pressed = false; } } as unknown as typeof G.input;
  const w = initWorldLogic();
  w.npcs.get('hask')!.placeAt(19.8, 3.2, 0);
  const talk = w.interact.get('npc_hask')!;
  Object.assign(talk, { x: 19.8, z: 3.2, gy: G.terrain.heightAt(19.8, 3.2) });
  let conversations = 0, required = false;
  talk.requiredTalk = () => required;
  talk.onUse = () => { conversations++; };
  const prompts: (string | null)[] = [];
  G.events.on('ui:prompt', ({ text }) => prompts.push(text));
  const tick = (press = false) => { pressed = press; updateWorldLogic(1 / 60); camels.update(1 / 60); };
  try {
    expect(camels.target).toBe(camels.owned);
    tick();
    expect(prompts.at(-1)).toBe(talk.prompt);
    tick(true);
    expect(conversations).toBe(1);
    expect(camels.riding).toBe(false);
    G.quests.deserialize({ v: 2, quests: [{ id: 'main_03_first_voice', stepId: 'mount', status: 'active' }] });
    required = true;
    tick(true);
    expect(prompts.at(-1)).toBe(talk.prompt);
    expect(conversations).toBe(2);
    expect(camels.riding).toBe(false);
    required = false;
    tick();
    expect(prompts.at(-1)).toBe('Ride Patience');
    tick(true);
    expect(conversations).toBe(2);
    expect(camels.mounted).toBe(camels.owned);
    tick();
    expect(prompts.at(-1)).toBeNull();
  } finally {
    camels.dispose();
  }
});

test.each([30,60,120])('the moving Kettle String parts around the courier at the west gate (%i Hz)',hz=>{
  const fleet=new Caravans(), convoy=fleet.list.find(c=>c.id==='kettle')!;
  convoy.ambush({x:-53,z:9.92});
  convoy.resume();
  convoy.v=1.5;
  const {x,z}=convoy.sample(convoy.s+7,{x:0,z:0,tx:0,tz:0});
  const p=new Vector3(x,G.terrain.heightAt(x,z),z);
  G.motor={pos:p} as typeof G.motor;
  const before=p.clone();
  const near=convoy.members.map(()=>Infinity);
  let speed=0,maxOffset=0;
  try{
    for(let i=0;i<24*hz;i++){
      convoy.update(1/hz);
      for(const [j,m] of convoy.members.entries()){
        const d=Math.hypot(m.x-x,m.z-z);
        near[j]=Math.min(near[j],d);
        if(d<5){
          speed=Math.max(speed,m.speed);
          maxOffset=Math.max(maxOffset,Math.abs(m.passing.offset));
          if(!m.actor || m.actor.pos.x!==m.x || m.actor.pos.z!==m.z)throw Error('body left route');
        }
      }
    }
    expect(p).toEqual(before);
    expect(maxOffset).toBeCloseTo(1.51,1);
    expect(speed).toBeLessThan(2.6);
    for(const [j,m] of convoy.members.entries()){
      expect(near[j],m.kind+j).toBeGreaterThan(m.kind==='camel'?1.32:.90);
      expect(near[j],m.kind+j).toBeLessThan(3);
      expect(Math.abs(m.passing.offset)).toBeLessThan(.005);
    }
  }finally{fleet.dispose();}
});

test('a low gate pier disqualifies the chosen shoulder, and a person on the roof needs no detour',()=>{
  const x=-65,z=8.9,y=G.terrain.heightAt(x,z);
  G.motor={pos:new Vector3(x,y,z)} as typeof G.motor;
  const lane={x,z,tx:0,tz:-1};
  const side=new RightOfWay();
  const wall=addStaticBox(x-1.39,y+.5,z,.11,.5,1);
  try{
    G.physics.step();
    for(let i=0;i<120;i++)side.step(lane,0,true,1.5,1/60);
    expect(side.offset).toBeGreaterThan(1.4);
    G.motor.pos.y+=5;
    for(let i=0;i<180;i++)side.step(lane,0,true,1.5,1/60);
    expect(side.offset).toBe(0);
    G.motor.pos.y-=5;
    wall.setEnabled(false);
    G.physics.step();
    for(let i=0;i<120;i++)side.step(lane,0,true,1.5,1/60);
    expect(side.offset).toBeLessThan(-1.4);
  }finally{G.physics.removeCollider(wall,true);}
});

test.each([30,60,120])('a pack animal holds its line until a running pass clears the nose (%i Hz)',hz=>{
  const side=new RightOfWay();
  const lane={x:0,z:0,tx:.28,tz:-.96};
  const pos=new Vector3(),vel=new Vector3(lane.tx*6.4,0,lane.tz*6.4);
  G.motor={pos,vel} as typeof G.motor;
  let nose=Infinity,pack=Infinity,peak=0,closest=Infinity;
  for(let i=0;i<6*hz;i++){
    const t=i/hz,s=t*1.5;
    lane.x=11.1+lane.tx*s;
    lane.z=203.45+lane.tz*s;
    const along=t*(6.4-1.5)-8;
    pos.x=lane.x+along*lane.tx;
    pos.z=lane.z+along*lane.tz;
    pos.y=G.terrain.heightAt(pos.x,pos.z);
    const prev=side.offset;
    const x=side.step(lane,0,true,1.5,1/hz);
    peak=Math.max(peak,Math.abs(x-prev)*hz);
    closest=Math.min(closest,Math.hypot(along,x));
    if(along>=3.6 && along<6.4){
      // An animal rejoining early turns its neck across the travel line,
      // even before the packs are close. Include the full muzzle length.
      nose=Math.min(nose,Math.abs(x-1.63*Math.sin(side.turn)));
      pack=Math.min(pack,Math.abs(x));
    }
  }
  expect(closest).toBeGreaterThan(1.22);
  expect(nose).toBeGreaterThan(1.33);
  expect(pack).toBeGreaterThan(1.38);
  expect(peak).toBeLessThan(1.3);
  expect(side.offset).toBe(0);
});

// From the Wreck, reel/wreck at 60 Hz. The courier first leaves the cart
// after 4 seconds. Linear interpolation at these turns reconstructs both
// positions through that pass to within 5 cm. Each row is tick, feet, eye.
test('the packs give room to the courier and the view through First Sight',()=>{
  const path=[
    [240,11.995,-2.818,209.775,7.976,1.237,213.064],
    [241,11.995,-2.818,209.774,7.976,1.237,213.064],
    [244,11.978,-2.831,209.681,8.377,0.895,213.589],
    [246,11.952,-2.847,209.543,8.701,0.727,213.827],
    [249,11.894,-2.886,209.236,9.244,0.532,213.992],
    [253,11.81,-2.939,208.799,10.025,0.359,214],
    [258,11.706,-3.003,208.254,11.085,0.218,213.756],
    [261,11.644,-3.041,207.927,11.744,0.155,213.477],
    [263,11.602,-3.067,207.709,12.123,0.119,213.242],
    [267,11.52,-3.114,207.286,12.548,0.057,212.756],
    [271,11.438,-3.16,206.863,12.723,0.001,212.282],
    [273,11.443,-3.185,206.654,12.227,-0.025,212.165],
    [276,11.538,-3.23,206.347,11.548,-0.067,211.909],
    [279,11.642,-3.276,206.04,11.088,-0.111,211.575],
    [283,11.781,-3.336,205.631,10.825,-0.171,211.113],
    [288,11.954,-3.411,205.119,10.771,-0.245,210.559],
    [300,12.369,-3.603,203.89,11.047,-0.433,209.301],
    [331,13.436,-4.119,200.712,12.115,-0.943,206.125],
    [334,13.49,-4.169,200.392,12.532,-0.993,205.881],
    [337,13.544,-4.219,200.072,12.796,-1.043,205.594],
    [345,13.686,-4.357,199.218,13.167,-1.179,204.766],
    [348,13.739,-4.409,198.898,12.898,-1.458,204.425],
    [351,13.792,-4.46,198.577,12.761,-1.656,204.079],
    [355,13.863,-4.529,198.151,12.694,-1.841,203.627],
    [361,13.969,-4.632,197.51,12.712,-2.027,202.967],
    [429,15.136,-5.903,190.238,13.818,-3.346,195.679],
    [485,15.03,-6.894,184.177,13.718,-4.344,189.614],
    [488,15.023,-6.934,183.928,13.71,-4.394,189.328],
    [492,15.019,-6.959,183.77,13.702,-4.445,189.093],
    [497,15.019,-6.961,183.762,13.699,-4.477,189.023],
    [600,15.019,-6.961,183.76,13.698,-4.499,189.013]
  ];
  const pos=new Vector3(),vel=new Vector3(),eye=new Vector3(),prev=new Vector3();
  G.motor={pos,vel} as typeof G.motor;
  const line=new Caravans(), kettle=line.list.find(c=>c.id==='kettle')!;
  let idx=1,peak=0,footing=Infinity,room=Infinity;
  try{
    for(let f=-31;f<=600;f++){
      if(f>path[idx][0])idx++;
      const a=path[idx-1],b=path[idx],w=Math.max(0,(f-a[0])/(b[0]-a[0]));
      const at=(k:number)=>a[k]+(b[k]-a[k])*w;
      prev.copy(pos);
      pos.set(at(1),at(2),at(3));
      eye.set(at(4),at(5),at(6));
      vel.subVectors(pos,prev).multiplyScalar(60);
      kettle.update(1/60);
      if(f<240)continue;
      for(const m of kettle.members){
        if(m.kind!=='camel')continue;
        const {x,y,z,yaw}=m,dx=-Math.sin(yaw),dz=-Math.cos(yaw);
        const chest=crossing(eye,pos,x,y+1.55,z,.94);
        const rump=crossing(eye,pos,x-dx*.66,y+1.29,z-dz*.66,.68);
        const head=crossing(eye,pos,x+dx*1.29,y+2.10,z+dz*1.29,.58);
        peak=Math.max(peak,chest,rump,head);
        footing=Math.min(footing,Math.hypot(pos.x-x,pos.z-z));
        room=Math.min(room,Math.hypot(eye.x-x,eye.z-z));
      }
    }
    if(process.env.DUEL_TRACE)console.log('First Sight',peak,footing,room);
    expect(footing).toBeGreaterThan(1.15);
    expect(room).toBeGreaterThan(1.1);
    expect(peak).toBeLessThan(.6);
  }finally{line.dispose();}
});
