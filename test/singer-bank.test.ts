import { afterAll, beforeAll, expect, it } from 'vitest';
import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { G } from '../src/core/g';
import { Singer } from '../src/mounts/singer';
import { singerFooting } from '../src/mounts/singerFrame';
import { CameraRig } from '../src/entities/cameraRig';
import { Duel } from './duel';
import { TerrainData } from '../src/world/height';
import { initPhysics, buildTerrainCollider } from '../src/core/physics';

beforeAll(async()=>{
  G.scene=new Scene();
  G.terrain=new TerrainData();
  G.terrain.build();
  await initPhysics();
  buildTerrainCollider(G.terrain);
},120000);
afterAll(()=>G.physics?.free());

// Recreate a crest on the second leg through open sand. Begin at the
// logged head position, carry a flat section over the hollow, then steer
// back towards the marker. Keep the actual spring, camera and trail.
it.each([30,60,120])('lands the saddle on the southern swells at %i Hz',hz=>{
  const d=new Duel(-192.495,27.326,8,undefined,hz);
  const s=G.singer=new Singer();
  try {
    d.motor.setExternal(true);
    s.mode='riding';
    s['placeHead'](9.976,158.841,-2.1185,false);
    s.headPos.y=3.825;
    s['trailY'].fill(3.825);
    s.speed=15.4;s.stamina=0;
    s['vy']=-2.5;s['yawRate']=-.18;
    s['ballistic']=true;s['breachApexH']=14;
    s['rideBreachT']=20;s['roadLeapCd']=5;
    G.camera=new PerspectiveCamera(52,402/874,.12,2000);
    G.input.consumeLook=()=>({yaw:0,pitch:0});
    const rig=G.cam=new CameraRig();
    rig.setMode('mount');rig.yaw=-2.028;rig.pitch=-.1833;
    const p=d.motor.pos,h=s.headPos,v=new Vector3(),eye=G.camera.position;
    d.walk(0,1);d.hold('dash',true);
    let at=0,gap=0,clear=100,low=100,minEye=100,inSand=0,rate=0,stretch=0,fold=0,drop=0;
    for(let tick=0;tick<6*hz;tick++){
      const prev=p.y,oldAim=rig.aimDir.y;
      d.aim.set(-36,p.y+1.55,182);
      const yaw=rig.yaw,pitch=rig.pitch;
      d.frame();
      rig.yaw=yaw;rig.pitch=pitch;rig.update(d.dt);
      if(tick<hz*.25)continue;
      const seat=singerFooting(s.segments[s.tuning.riderSeg],s.bank,v);
      const ground=G.terrain.heightAt(p.x,p.z);
      gap=Math.max(gap,p.distanceTo(seat));
      if(seat.y<ground+.05-1e-5)inSand++;
      clear=Math.min(clear,seat.y-ground);
      low=Math.min(low,h.y-G.terrain.heightAt(h.x,h.z));
      minEye=Math.min(minEye,eye.y-G.terrain.heightAt(eye.x,eye.z));
      const change=Math.abs(Math.asin(rig.aimDir.y)-Math.asin(oldAim))*hz;
      if(change>rate){rate=change;at=tick;}
      drop=Math.max(drop,Math.abs(p.y-prev)*hz);
      for(let i=1;i<8;i++){
        stretch=Math.max(stretch,s.segments[i-1].pos.distanceTo(s.segments[i].pos));
        fold=Math.max(fold,s.segments[i-1].dir.angleTo(s.segments[i].dir));
      }
      if(process.env.BANK_TRACE==='all'&&tick%(hz/5)===0)
        console.log(tick,...[h.x,h.y,h.z,s['vy'],p.x,p.y,p.z,seat.y-ground,p.y-seat.y].map(q=>Number(q.toFixed(2))));
    }
    if(process.env.BANK_TRACE)console.log(JSON.stringify({hz,at,gap,clear,low,minEye,inSand,rate,stretch,fold,drop,head:h.toArray()}));
    expect(s.riding).toBe(true);
    expect(inSand).toBe(0);
    expect(gap).toBeLessThan(1e-5);
    expect(clear).toBeGreaterThan(.75);
    expect(minEye).toBeGreaterThan(.2);
    expect(rate).toBeLessThan(3);
    expect(drop).toBeLessThan(26);
    expect(fold).toBeLessThan(.35);
    expect(stretch).toBeLessThan(3.37);
    // Empty at the crest. With no thrust in the air or during the
    // recovery the held turn ends about four metres shy of the old line.
    expect(Math.hypot(h.x-53.63,h.z-200.45)).toBeLessThan(.5);
  } finally {
    s.dispose();d.close();G.singer=undefined;
  }
},30000);

// One press to dive. The trailing seat may cross the surface once on
// the push down, but cannot vanish again on the return from the apex.
it.each([30,60,120])('returns a commanded dive to a single surface ride at %i Hz',hz=>{
  const d=new Duel(-190,30,8,undefined,hz);
  const s=G.singer=new Singer();
  try {
    d.motor.setExternal(true);
    s.mode='riding';
    s['placeHead'](9.976,158.841,-2.1185,false);
    s.speed=15;s['rideBreachT']=22;s['roadLeapCd']=12;
    d.walk(0,1);
    const v=new Vector3(),p=d.motor.pos;
    let ducked=0,safe=0,air=false,min=100,peak=-100,under=0,returned=0;
    for(let tick=0;tick<10*hz;tick++){
      if(tick===Math.round(.6*hz))d.tap('slide');
      d.aim.set(-36,p.y+1.55,182);
      d.frame();
      const seat=singerFooting(s.segments[s.tuning.riderSeg],s.bank,v);
      const y=seat.y-G.terrain.heightAt(seat.x,seat.z);
      if(s.riderDucked)ducked++;
      if(s.riderInvulnerable)safe++;
      if(tick<Math.round(.6*hz))continue;
      peak=Math.max(peak,y);
      if(!s.riderDucked && s['vy']<0 && s['breachKick']===0 && y>8)air=true;
      if(!air){if(y<.05)under++;continue;}
      min=Math.min(min,y);
      if(p.distanceTo(seat)>.00001)returned++;
    }
    if(process.env.BANK_TRACE)console.log(JSON.stringify({hz,peak,min,under,returned,ducked,safe,head:s.headPos.toArray()}));
    expect(ducked).toBeGreaterThanOrEqual(hz*1.6-1);
    expect(safe).toBeGreaterThanOrEqual(hz*1.5-1);
    expect(safe).toBeLessThanOrEqual(hz*1.5);
    expect(air).toBe(true);
    expect(under).toBeGreaterThan(0);
    expect(s['ballistic']).toBe(false);
    expect(returned).toBe(0);
    expect(min).toBeGreaterThan(.75);
  } finally {
    s.dispose();d.close();G.singer=undefined;
  }
},30000);

// Keep a finger on the pad for a full depletion and recovery. A launch
// under the same press should not repeat the camera kick on touchdown.
it.each([30,60,120])('recovers one full breath with a held Surge at %i Hz', hz => {
  const d = new Duel(-190,30,8,undefined,hz);
  const s = G.singer = new Singer();
  let punches = 0;
  G.cam.punch = () => { punches++; };
  try {
    d.motor.setExternal(true);
    s.mode = 'riding';
    s['placeHead'](-190,30,Math.PI,false);
    s['rideBreachT'] = s['roadLeapCd'] = 25;
    d.hold('dash',true);
    let firstEmpty = 0, resumed = 0, rises = 0, reserve = 0;
    let lowReady = false, longestWait = 0;
    expect(s.canDrive).toBe(true);
    for (let tick = 0; tick < 8*hz; tick++) {
      const running = s.surging, before = s.stamina;
      d.frame();
      if (!running && s.surging) {
        rises++;
        if (firstEmpty) { resumed = tick; reserve = before; }
      }
      longestWait = Math.max(longestWait,s.surgeRecovery);
      if (s.surging && s.stamina > 0 && s.stamina < s.tuning.staminaResume && s.surgeRecovery === 0) lowReady = true;
      if (running && !s.surging && !firstEmpty) firstEmpty = tick;
    }
    expect(firstEmpty/hz).toBeCloseTo(5, 1);
    expect(lowReady).toBe(true);
    expect(longestWait).toBeCloseTo(s.tuning.staminaResume/s.tuning.staminaRegen,4);
    expect((resumed-firstEmpty)/hz).toBeCloseTo(s.tuning.staminaResume/s.tuning.staminaRegen,1);
    expect(reserve).toBeGreaterThanOrEqual(s.tuning.staminaResume);
    expect(rises).toBe(2);
    expect(punches).toBe(1);
    d.tap('slide');
    d.frame();
    expect(s.riderDucked).toBe(true);
    expect(s.surging).toBe(false);
    expect(s.canDrive).toBe(false);
    expect(s.diveRecovery).toBeCloseTo(s.tuning.diveCooldown+s.tuning.diveTime);
    d.until(() => s['ballistic'],3);
    expect(s.diveRecovery).toBeCloseTo(s.tuning.diveCooldown,1);
    expect(s.canDrive).toBe(false);
    expect(s.surging).toBe(false);
    let airborneThrust = 0;
    for (let i = 0; i < hz*5 && s['ballistic']; i++) {
      d.frame();
      if (s.surging) airborneThrust++;
    }
    expect(airborneThrust).toBe(0);
    d.frame();
    expect(s.surging).toBe(true);
    expect(s.canDrive).toBe(true);
    expect(s.surgeRecovery).toBe(0);
    expect(punches).toBe(1);
    d.hold('dash',false);
    d.frame();
    d.hold('dash',true);
    d.frame();
    expect(punches).toBe(2);
  } finally {
    s.dispose();d.close();G.singer=undefined;
  }
},30_000);

it('lets the next dive recover during a vault and the chase on foot',()=>{
  const d=new Duel(-190,30,8);
  G.cam.punch=()=>{};
  const s=G.singer=new Singer();
  try {
    d.motor.setExternal(true);
    s.mode='riding';
    s['placeHead'](-190,30,Math.PI,false);
    s['rideBreachT']=s['roadLeapCd']=25;
    d.tap('slide');
    d.frame();
    d.until(()=>s['ballistic'],3);
    d.hold('jump',true);
    d.until(()=>!s.hasPlayer,1);
    expect(s.hasPlayer).toBe(false);
    expect(s.diveRecovery).toBeGreaterThan(1);
    const left=s.diveRecovery;
    s.update(0);
    expect(s.diveRecovery).toBe(left);
    for(let i=0;i<60;i++)s.update(1/60);
    expect(s.diveRecovery).toBeCloseTo(left-1,5);
    for(let i=0;i<180;i++)s.update(1/60);
    expect(s.diveRecovery).toBe(0);
  } finally {
    s.dispose();d.close();G.singer=undefined;
  }
},30_000);
