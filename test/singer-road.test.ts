import { beforeAll, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { CameraRig } from '../src/entities/cameraRig';
import { singerFooting } from '../src/mounts/singerFrame';
import { G } from '../src/core/g';
import { UNDERTOW_MARKS } from '../src/world/undertow';
import { Singer } from '../src/mounts/singer';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { MAIN_QUEST } from '../src/quests/content/mainQuest';
import { Routes } from '../src/worldlogic/routes';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld, 120_000);

// In the touch run the compass updated, but a thumb kept its bearing
// for most of a second. Try a full four-mark ride at that cadence.
type Attempt={hz:number,delay:number,boost:boolean,dive:boolean,follow:boolean};
const rides:Attempt[]=[];
for(const hz of [30,60])for(const delay of [.22,.48,.72]){
  for(const boost of [false,true])rides.push({hz,delay,boost,dive:false,follow:false});
  if(delay>=.48)rides.push({hz,delay,boost:true,dive:true,follow:false});
}
// Also hold the control relative to a turning boom. This matches
// the touch pilot, whose camera keeps swinging while the thumb is down.
for(const hz of [30,60,120])for(const delay of [.22,.48,.72]){
  rides.push({hz,delay,boost:true,dive:true,follow:true});
}
it.each(rides)('holds the bearing $delay s at $hz Hz with surge $boost and dive $dive follow $follow',({hz,delay,boost,dive,follow})=>{
  const previous={camera:G.camera,singer:G.singer,story:G.story,quests:G.quests,dungeon:G.dungeon};
  const d=new Duel(-192.12,28.01,8,['whip_drover'],hz);
  G.cam.punch=()=>{};
  const s=G.singer=new Singer();
  G.story=new Story();
  const id='main_05_undertow';
  const q=G.quests=new QuestSystem(MAIN_QUEST.filter(m=>m.id===id));
  G.dungeon={inside:false};
  const routes=new Routes(),p=d.motor.pos;
  let hook=false;
  G.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer')hook=true;});
  try {
    q.deserialize({v:2,quests:[{id,status:'active',stepId:'hook',prog:[0,0]}]});
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    d.until(()=>hook,21);
    d.tap('alt');
    d.frame(Math.ceil(.45*hz));
    d.tap('jump');
    d.until(()=>s.riding,6);
    expect(q.currentStep(id)?.id).toBe('ride');
    let rig:CameraRig|undefined;
    if(follow){
      G.camera=new PerspectiveCamera(52,402/874,.12,2000);
      G.input.consumeLook=()=>({yaw:0,pitch:0});
      rig=G.cam=new CameraRig();
      rig.setMode('mount');rig.yaw=-2.89;rig.pitch=-.25;
    }
    const seat=new Vector3();
    let air=0,dry=-100,under=0,gap=0,at=0;
    const start=G.time.now;
    const visits:number[]=[];
    const course:number[][]=[];
    let held=0,dx=0,dz=0,clear=Infinity,flips=0;
    const seconds=()=>+(G.time.now-start).toFixed(2);
    d.walk(0,1);
    for(let i=0;i<70*hz&&q.currentStep(id)?.id==='ride';i++){
      if(i===0&&dive)d.tap('slide');
      if(i>=held){
        const route=routes.tracked()!;
        const next=route.next;
        dx=next.x-p.x;
        dz=next.z-p.z;
        if(rig){
          const bearing=Math.atan2(-dx,-dz)-rig.yaw;
          d.walk(-Math.sin(bearing),Math.cos(bearing));
        }
        d.hold('dash',boost&&Math.hypot(dx,dz)>40);
        held=i+Math.max(1,Math.round(hz*delay));
      }
      if(rig)d.aim.set(p.x-Math.sin(rig.yaw),p.y+1.55,p.z-Math.cos(rig.yaw));
      else d.aim.set(p.x+dx,p.y+1.55,p.z+dz);
      const was=s.surging;
      d.frame();
      rig?.update(d.dt);
      if(was!==s.surging)flips++;
      const foot=singerFooting(s.segments[s.tuning.riderSeg],s.bank,seat);
      const above=foot.y-G.terrain.heightAt(foot.x,foot.z);
      if (s['ballistic']&&i<hz*8)dry=Math.max(dry,s.headPos.y-G.terrain.heightAt(s.headPos.x,s.headPos.z));
      if(above>9)air++;
      if((!dive||air>0||i>6*hz)&&above<.05-1e-5){
        under++;
        if(.05-above>gap){gap=.05-above;at=i;}
      }
      q.update(d.dt);
      clear=Math.min(clear,s.nav.rideClear(s.headPos.x,s.headPos.z));
      const m=UNDERTOW_MARKS[visits.length];
      if(m&&Math.hypot(p.x-m.x,p.z-m.z)<=m.r)visits.push(seconds());
      if(i%Math.round(.5*hz)===0)course.push([Math.round(p.x),Math.round(p.z)]);
    }
    if(process.env.ROAD_TRACE)console.log('ride',JSON.stringify({hz,delay,boost,dive,clear,flips,visits,follow,air,dry,under,gap,at,seconds:seconds(),course}));
    expect(q.currentStep(id)?.id).toBe('saltcutters');
    expect(s.riding).toBe(true);
    expect(visits).toHaveLength(4);
    expect(clear).toBeGreaterThan(8);
    expect(flips).toBeLessThanOrEqual(boost ? 24 : 0);
    if (boost) expect(flips).toBeGreaterThan(0);
    expect(under).toBe(0);
    if (dive) expect(dry).toBeGreaterThan(5);
    expect(seconds()).toBeLessThan(24);
  } finally {
    q.dispose();
    s.dispose();
    d.close();
    Object.assign(G,previous);
  }
},30_000);
