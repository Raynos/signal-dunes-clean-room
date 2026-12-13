import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { Scene, Vector3 } from 'three';
import { makeCamel } from '../src/render/creatures/camel';
import { QB } from '../src/render/creatures/quad';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { addStaticBox, initPhysics } from '../src/core/physics';
import { TerrainData } from '../src/world/height';
import { Camel, CAMEL_HOOF, type HoofListener } from '../src/mounts/camel';
import { Tracks } from '../src/render/tracks';
import { Camels } from '../src/mounts/camels';

beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  await initPhysics();
  addStaticBox(0,1,-4,20,1,.1);
  G.physics.step();
},30000);

beforeEach(()=>{
  G.events=new Events();
  G.camels={onImpact:Camels.prototype.onImpact,throwRider:vi.fn()};
});

function ride(x=0,z=20,dx=0,dz=-1){
  const c=new Camel({seed:7001,x,z,yaw:Math.atan2(-dx,-dz),role:'owned',name:'Patience'});
  c.playerRiding=true;
  c.state='player';
  G.camels.mounted=c;
  return c;
}

it.each([30,60,120])('outruns a runner at a trot and gathers into a gallop without changing road traffic at %i Hz',hz=>{
  for(const player of [true,false]){
    const c=ride(35,38);
    c.playerRiding=player;
    c.state=player?'player':'enemy';
    c.steer(0,-1,2);
    for(let i=0;i<hz*3;i++)c.update(1/hz);
    expect(c.speed).toBeCloseTo(player?7.5:5.5,5);
    expect(c.gait).toBe(2);
    expect(c.stamina).toBe(1);
    c.steer(0,-1,3);
    c.update(1/hz);
    expect(c.gather).toBeGreaterThan(0);
    for(let i=0;i<hz*2;i++)c.update(1/hz);
    expect(c.speed).toBeCloseTo(11.5,5);
    expect(c.stamina).toBeLessThan(1);
    expect(c.gait).toBe(3);
  }
});

it.each([30,60,120])('keeps the tangential velocity along a rail at %i Hz',hz=>{
  const c=ride(-17,1,.976,-.218);
  c.speed=11.5;
  c.steer(.976,-.218,3);
  let min=12;
  for(let i=0;i<2.6*hz;i++){
    c.update(1/hz);
    min=Math.min(min,c.speed);
    expect(c.pos.z).toBeGreaterThan(-3.34);
  }
  if(process.env.ROAD_TRACE)console.log('rail',hz,c.pos.toArray(),c.lastImpact,min);
  expect(c.lastImpact).toBeGreaterThan(2);
  expect(min).toBeGreaterThan(10);
  expect(c.pos.x).toBeGreaterThan(10);
  expect(G.camels.throwRider).not.toHaveBeenCalled();
});

it.each([30,60,120])('braces at a wall, turns away and reserves the unseat for a heavy combat hit at %i Hz',hz=>{
  const c=ride(0,6);
  c.speed=11.5;
  c.steer(0,-1,3);
  for(let i=0;i<hz*4;i++)c.update(1/hz);
  expect(c.lastImpact).toBeGreaterThan(10);
  expect(c.pos.z).toBeGreaterThan(-3.34);
  expect(c.pos.z).toBeLessThan(-2.12);
  expect(c.currentAction).not.toBe('stagger');
  c.steer(0,1,2);
  for(let i=0;i<3*hz;i++)c.update(1/hz);
  if(process.env.ROAD_TRACE)console.log('wall',hz,c.pos.toArray(),c.lastImpact,c.speed);
  expect(c.pos.z).toBeGreaterThan(3);
  expect(c.speed).toBeCloseTo(7.5,5);
  c.takeDamage({attacker:null,amount:1,kind:'blunt'});
  expect(G.camels.throwRider).not.toHaveBeenCalled();
  c.takeDamage({attacker:null,amount:41,kind:'blunt'});
  expect(G.camels.throwRider).toHaveBeenCalledTimes(1);
});

it.each([30,60,120])('lowers the neck before the rear brace and releases both at %i Hz',hz=>{
  const c=ride(35,38);
  const v=makeCamel({seed:7001});
  c.body=v;
  c.root.add(v.root);
  try {
    c.speed=11.5;
    c.steer(0,-1,3);
    for(let i=0;i<hz;i++)c.update(1/hz);
    c.steer(0,0,0);
    const muzzle=new Vector3();
    const neck=()=>v.bones[QB.neck1].rotation.x+v.bones[QB.neck2].rotation.x+v.bones[QB.neck3].rotation.x;
    let low=0,early=0,late=0;
    for(let i=0;i<hz*2;i++){
      c.update(1/hz);
      v.root.updateWorldMatrix(true,true);
      v.point('muzzle',muzzle);
      if(i/hz<.13){
        early=Math.max(c.pitch,early);
        low=Math.min(neck(),low);
      } else late=Math.max(late,c.pitch);
    }
    expect(low).toBeLessThan(-.15);
    expect(early).toBeLessThan(.055);
    expect(late).toBeGreaterThan(.1);
    expect(c.speed).toBe(0);
    expect(c.body.pose.brake).toBe(0);
    expect(Math.abs(neck())).toBeLessThan(.03);
    expect(muzzle.y-c.pos.y).toBeGreaterThan(1.96);
  } finally {c.dispose();}
});

it('makes the pad, sound source and print agree and settles all four feet after a stop',()=>{
  const c=ride(35,38);
  const v=makeCamel({seed:7001});
  c.root.add(v.root); c.body=v;
  const surface=G.terrainMesh;
  G.terrainMesh={setTracks:vi.fn(),trackRect:{set:vi.fn()}};
  const tracks=new Tracks();
  const stamp=vi.spyOn(tracks,'stamp');
  const notes=new Map<number,Vector3>(), marks=new Map<number,Vector3>();
  const free=G.events.on('camel:step',e=>marks.set(e.foot,new Vector3(e.x,e.y,e.z)));
  const sound:HoofListener=(_c,foot,_strength,_surface,x,y,z)=>notes.set(foot,new Vector3(x,y,z));
  CAMEL_HOOF.push(sound);
  const toes=['fore left','fore right','hind left','hind right'].map(name=>v.bones.find(b=>b.name===name)!);
  let contacts=0, impression=0, furthest=0, settling=0;
  try{
    for(let frame=0;frame<360;frame++) {
      if(frame===0)c.steer(0,-1,2);
      if(frame===84)c.steer(0,-1,3);
      if(frame===186)c.steer(0,0,0);
      c.update(1/60);
      v.root.updateWorldMatrix(true,true);
      for(const [foot,pos] of notes){
        expect(marks.get(foot)?.distanceTo(pos)).toBeLessThan(1e-6);
        const below=toes[foot].localToWorld(new Vector3(0,-.069,0));
        furthest=Math.max(furthest,pos.distanceTo(below));
        if(stamp.mock.calls.some(([x,z])=>Math.hypot(x-pos.x,z-pos.z)<.05)) impression++;
        contacts++;
      }
      if(frame>210 && c.speed===0 && v.pose.steps) {
        settling++;
        const down=v.pose.steps.pads.filter(p=>p.lift<.001).length;
        expect(down).toBeGreaterThanOrEqual(2);
        if(settling>60)expect(down).toBe(4);
      }
      expect(marks.size).toBe(notes.size);
      marks.clear();
      notes.clear();
      stamp.mockClear();
    }
    expect(contacts).toBeGreaterThan(22);
    expect(settling).toBeGreaterThan(65);
    expect(impression).toBeGreaterThan(15);
    expect(furthest).toBeLessThan(.012);
  } finally {
    G.terrainMesh=surface;
    stamp.mockRestore();
    tracks.texture.dispose();
    CAMEL_HOOF.splice(CAMEL_HOOF.indexOf(sound),1);
    free();c.dispose();
  }
});
