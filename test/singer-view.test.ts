import { beforeAll, expect, it } from 'vitest';
import { DoubleSide,MeshBasicMaterial,Raycaster,Line3, PerspectiveCamera, Vector3 } from 'three';
import { G } from '../src/core/g';
import { singerFooting } from '../src/mounts/singerFrame';
import { SingerRig } from '../src/render/singerRig';
import { Camels } from '../src/mounts/camels';
import { CAMEL_TUNING } from '../src/mounts/camel';
import { Singer } from '../src/mounts/singer';
import { CameraRig } from '../src/entities/cameraRig';
import { Story } from '../src/quests/story';
import { addHazard, hazardCount } from '../src/enemies/hazards';
import { fireAt } from '../src/enemies/shots';
import { tokensHeld, tryToken } from '../src/enemies/tokens';
import { Duel } from './duel';
import { buildWorld } from './world';

beforeAll(buildWorld,120000);

// The last three markers from the landscape touch journey drove the body
// into a dive behind the rider. Begin on the measured eastbound heading.
it.each([
  [2.17,'ride',30],[.46,'ride',30],[1.6,'aim',30],
  [2.17,'leap',30],[1.6,'bowLeap',30],[1.6,'dive',60],
] as const)('clears the fourth Undertow descent at aspect %f, %s, %i Hz', (aspect,action,hz) => {
  const d=new Duel(-192.495,27.326,8,undefined,hz);
  const singer=G.singer=new Singer();
  G.story=new Story();
  G.dungeon={inside:false};
  let hooked=false;
  G.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer')hooked=true;});
  try {
    d.rpg.addItem('singer_hook');
    d.frame(2);
    G.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    d.until(()=>hooked,20);
    d.tap('alt');d.frame(Math.ceil(.45*hz));d.tap('jump');
    d.until(()=>singer.riding,4);
    const seeded=singer as unknown as {placeHead(x:number,z:number,yaw:number,deep:boolean):void; speed:number; rideBreachT:number};
    seeded.placeHead(-39.9,201.4,-2.014,false);
    seeded.speed=15;
    seeded.rideBreachT=action==='dive'?25:.52;
    G.camera=new PerspectiveCamera(52,aspect,.12,2000);
    const eye=G.camera.position, rig=G.cam=new CameraRig();
    G.input.consumeLook=()=>({yaw:0,pitch:0});
    rig.setMode('mount');rig.yaw=-2.014;rig.pitch=-.46;
    const p=d.motor.pos, head=singer.headPos;
    d.walk(0,1);
    const t=singer.tuning;
    const bodyRig=new SingerRig(singer.segments,t.length/(t.segments-1),t.riderSeg,new MeshBasicMaterial({side:DoubleSide}));
    const {mesh}=bodyRig,ray=new Raycaster();
    const line=new Line3(),focus=new Vector3(),v=new Vector3();
    let worst=100,blocked=0,inside=0,low=100,worstBody=100,under=0,crest=-Infinity;
    let hits=0,screen=0,delta=0,last=-.46;
    let crouched=0,safe=0,minSeat=100,drop=0,peak=0;
    const scale=hz/30, leap=action==='leap'||action==='bowLeap';
    for(let tick=0;tick<250*scale;tick++){
      const i=tick/scale;
      if(leap&&i===108)d.hold('jump',true);
      if(leap&&i===130)d.hold('jump',false);
      if(action==='dive'&&i===18)d.tap('slide');
      if((action==='aim'&&(i===14||i===109||i===142))||(action==='bowLeap'&&(i===18||i===98)))d.tap('swap');
      const previous=p.y;
      const goal=[26,163];
      d.aim.set(goal[0]+p.x-head.x,p.y+1.55,goal[1]+p.z-head.z);
      const yaw=rig.yaw,pitch=rig.pitch;
      d.frame();
      rig.yaw=yaw;rig.pitch=pitch;
      if(action==='aim'&&i===109)expect(rig.mode).toBe('first');
      if(action==='aim'&&i===142)expect(rig.mode).toBe('mount');
      if(action==='bowLeap'&&i>99&&i<=140)expect(rig.mode).toBe('first');
      if(action==='bowLeap'&&i===141)d.tap('swap');
      if(action==='bowLeap'&&i===143)expect(rig.mode).toBe('third');
      rig.update(d.dt);
      if(i<12)continue;
      if(!singer.riding)d.walk(0,0);
      if(singer.riderDucked){
        crouched++;
        if(singer.riderInvulnerable)safe++;
        const seat=singerFooting(singer.segments[t.riderSeg],singer.bank,v);
        minSeat=Math.min(minSeat,p.y-seat.y);
        drop=Math.max(drop,previous-p.y);
      }
      crest=Math.max(crest,p.y);
      if(p.y<low)low=p.y;
      if(eye.y<G.terrain.heightAt(eye.x,eye.z)+.2)under++;
      focus.copy(p).y+=1.3;
      line.set(focus,eye);
      const theta=Math.asin(rig.aimDir.y);
      if(Math.abs(theta-last)>.064&&process.env.SINGER_TRACE)console.log('step',i,+last.toFixed(3),+theta.toFixed(3));
      delta=Math.max(delta,Math.abs(theta-last));
      if(singer.riding && rig.fpBlend===0)peak=Math.max(peak,Math.abs(theta-last));
      last=theta;
      if(action==='aim'&&rig.fpBlend===1)expect(theta).toBeCloseTo(rig.pitch,5);
      if(rig.fpBlend===0)screen=Math.max(screen,Math.abs(v.copy(focus).project(G.camera).y));
      if((i>=90&&i<=211&&i%6===0)||(action==='dive'&&i>=18&&i<=66&&i%10===0)){
        bodyRig.update(singer.segments,singer.bank,singer.mouthOpen,tick*d.dt,eye,true);
        mesh.updateMatrixWorld(true);
        mesh.skeleton.update();
        ray.far=focus.distanceTo(eye);
        ray.set(eye,v.subVectors(focus,eye).normalize());
        const contact=ray.intersectObjects([mesh],false)[0];
        if(contact){
          if(process.env.SINGER_TRACE)console.log('hit',i,contact.distance,ray.far-contact.distance,theta);
          hits++;
        }
      }
      let gap=100,body=100;
      for(const s of singer.segments){
        gap=Math.min(gap,eye.distanceTo(s.pos)-s.radius);
        const a=line.closestPointToPointParameter(s.pos,true);
        if(a>.12)body=Math.min(body,line.at(a,v).distanceTo(s.pos)-s.radius);
      }
      if(gap<0)inside++;
      if(body<0)blocked++;
      worstBody=Math.min(worstBody,body);
      worst=Math.min(worst,gap);
      if(process.env.SINGER_TRACE && (i%15===0||body<0&&i%4===0))
        console.log('view',i,...[...head.toArray(),...p.toArray(),...eye.toArray(),gap,body,Math.asin(rig.aimDir.y)].map(x=>Math.round(x*100)/100));
    }
    if(process.env.SINGER_TRACE)console.log({worst,blocked,inside,worstBody,under,crest,low,screen,delta,hits,peak,crouched,safe,minSeat,drop});
    if(action==='dive'){
      expect(minSeat).toBeGreaterThan(-.001);
      expect(drop).toBeLessThan(1);
      expect(crouched).toBeGreaterThanOrEqual(hz*1.6-1);
      expect(crouched).toBeLessThanOrEqual(hz*1.6);
      expect(safe).toBeGreaterThanOrEqual(hz*1.5-1);
      expect(safe).toBeLessThanOrEqual(hz*1.5);
    }else expect(crest-low).toBeGreaterThan(20);
    expect(singer.riding).toBe(!leap);
    expect(inside).toBe(0);
    expect(under).toBe(0);
    expect(blocked).toBe(0);
    expect(hits).toBe(0);
    expect(peak).toBeLessThan(3/hz);
    expect(screen).toBeLessThan(.75);
  } finally {
    singer.dispose();
    d.close();
    G.singer=G.dungeon=G.story=undefined;
  }
},30000);

// The real enemy that interrupted R1's ride. The marksman's bolt and a
// delayed area are already committed on the call tick. A new event pack
// tries to pull aggro and the player tries to lock a rival at each beat.
it.each([30,60])('keeps the Gilt Finback off a real catch, dive, breach and landing at %i Hz',hz=>{
  const d=new Duel(-192.495,27.326,8,undefined,hz);
  const p=d.motor.pos;
  const old={singer:G.singer,story:G.story,dungeon:G.dungeon};
  const s=G.singer=new Singer();
  G.story=new Story();
  G.dungeon={inside:false};
  let ready=false;
  G.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer')ready=true;});
  G.cam.punch=()=>{};
  try {
    d.rpg.addItem('singer_hook');
    d.frame(2);
    const archer=d.spawn({id:'marksman',level:7,x:p.x-4,z:p.z+2});
    const fin=d.spawn({id:'burrower_gilt',level:7,x:p.x+7,z:p.z-1});
    expect(fin.name).toBe('Gilt Finback');
    fin.aggro();
    archer.aggro();
    expect(fin.inCombat).toBe(true);
    expect(d.combat.lockOn(archer)).toBe(true);
    expect(tryToken(archer,'ranged')).toBe(true);
    fireAt(archer,p.x-4,p.y+1,p.z,p.x,p.y+1,p.z,
      {kind:'bolt',speed:19,gravity:0,mult:1,dmgKind:'pierce'});
    addHazard({src:archer,shape:'circle',x:p.x,z:p.z,r:4,delay:.32,life:1,mult:1,kind:'shock',knockback:0,stagger:0,fxKind:'shock'});
    expect(hazardCount()).toBe(1);
    expect(G.projectiles.live).toBe(1);
    G.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    d.frame();
    expect(s.mode).toBe('called');
    expect(hazardCount()).toBe(0);
    expect(G.projectiles.live).toBe(0);
    expect(d.combat.lockTarget?.name).toBeUndefined();
    const probe=(beat:string)=>{
      const pack=d.spawner.spawnGroup('raider',1,p.x-2,p.z+2,0,{aggro:true,tag:'hap_ambush'});
      expect(pack.length,beat).toBe(1);
      const rival=pack[0];
      d.aim.copy(rival.pos).y+=1;
      fin.aggro();
      d.tap('lock');d.frame();
      expect(G.threats?.safe,beat).toBe(true);
      expect(tokensHeld(),beat).toBe(0);
      expect(fin.inCombat||rival.inCombat,beat).toBe(false);
      expect(fin.hitPlayer(1,'slash',3,.3),beat).toBe(false);
      expect(d.combat.lockTarget?.name,beat).toBeUndefined();
      expect(d.combat.lockOn(rival),beat).toBe(false);
      expect(d.received,beat).toBe(0);
    };
    probe('call');
    d.until(()=>ready,20);
    d.tap('alt');d.frame();
    expect(s.mode).toBe('hooked');
    probe('hook');
    d.frame(Math.ceil(.37*hz));d.tap('jump');d.frame();
    expect(s.mode).toBe('climb');
    probe('haul');
    d.until(()=>s.riding,4);
    probe('ride');
    d.tap('slide');d.frame();
    expect(s.riderInvulnerable).toBe(true);
    probe('dive');
    d.until(()=>!s.riderDucked,2);
    d.until(()=>s.headPos.y>G.terrain.heightAt(s.headPos.x,s.headPos.z)+1,2);
    probe('breach');
    d.hold('jump',true);
    d.until(()=>!s.riding,1.5);
    d.hold('jump',false);
    probe('release');
    d.until(()=>d.motor.grounded,4);
    probe('landing');
    d.until(()=>!G.threats?.safe,3);
    const rival=d.spawn({id:'raider',x:p.x-2,z:p.z-2});
    rival.aggro();
    expect(rival.inCombat).toBe(true);
    expect(d.combat.lockOn(rival)).toBe(true);
    expect(rival.hitPlayer(1,'slash',3,.3)).toBe(true);
  }finally{
    s.dispose();
    d.close();
    Object.assign(G,old);
  }
},30000);

// Saddle and rider from the last mounted sample of the real
// three-fight relay at t=229.485. The cast came 1.03 seconds later.
// In the original trace a forward leap passed inside plate three.
it.each([30,60,120])('vaults the moving Singer in the relay at %i Hz',hz=>{
  const d=new Duel(33.5,-119.3,15,undefined,hz);
  const s=G.singer=new Singer(),m=d.motor;
  const seat=s.segments[s.tuning.riderSeg], p=m.pos;
  G.story=new Story();
  G.story.set('boss_active',true);
  G.cam=new CameraRig();
  s.setLeash({x:40,z:-117},170);
  const grip=new Vector3(34.7,30.01,-130.4);
  const target={active:true,grip,def:['rib'],visible:()=>true};
  G.uzur={shoulder:{beds:[target]}};
  try {
    // The held forward case keeps adding the actual air correction.
    // Immediate Jump release, full stick deflection, slow turns and
    // an uphill breach are independent of the prior ground jump.
    const cases=[
      {yaw:.87,grade:.339,speed:16,right:0,forward:1,want:1,real:true},
      {yaw:.87,grade:.339,speed:16,right:-1,forward:0,want:-1},
      {yaw:.87,grade:.339,speed:16,right:1,forward:0,want:1},
      {yaw:.87,grade:.339,speed:16,right:0,forward:0,want:1},
      {yaw:.87,grade:.339,speed:16,right:0,forward:0,want:-1,hidden:true},
      {yaw:0,grade:.88,speed:16,right:0,forward:1,want:-1},
      {yaw:0,grade:-.89,speed:16,right:0,forward:1,want:-1},
      {yaw:0,grade:0,speed:2,right:0,forward:1,want:-1},
    ];
    for(const c of cases){
      const {yaw,grade,speed,right,forward,want}=c;
      const label=JSON.stringify(c), axis=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
      seat.dir.set(-Math.sin(yaw),grade,-Math.cos(yaw)).normalize();
      seat.pos.set(32.57,c.real?-6.54:32,-120.3);
      const launch=singerFooting(seat,.031,new Vector3());
      target.visible=()=>!c.hidden && yaw>0;
      s.mode='riding';s.heading=yaw;s.speed=speed;
      (s as any).vy=c.real?5.42:0;
      m.setExternal(true);
      p.copy(launch);
      G.cam.yaw=yaw;
      d.walk(right,forward);
      s.dismiss('leap');
      expect(m.vel.dot(axis)*want,label).toBeGreaterThan(8.5);
      expect(m.vel.y).toBeLessThanOrEqual(17);
      const out=new Vector3(), q=new Vector3();
      let separation=Infinity,late=Infinity;
      for(let f=1;f<=hz;f++) {
        m.update(d.dt,yaw);
        out.subVectors(p,seat.pos);
        const gap=q.copy(out).addScaledVector(seat.dir,-out.dot(seat.dir)).length()-seat.radius;
        if(f>=hz*.15)separation=Math.min(separation,gap);
        if(f>=hz*.78)late=Math.min(late,q.subVectors(p,launch).dot(axis)*want);
      }
      if(process.env.SINGER_TRACE)console.log(label,separation,late,p.toArray());
      expect(separation,label).toBeGreaterThan(.17);
      if(c.real){
        // The steep sand bank cuts the arc at .73 s. Trace the cast
        // against the body where it swam at +1.03 in the old run.
        expect(m.state).toBe('slide');
        const line=new Line3(p.clone().add(new Vector3(0,1.45,0)),grip);
        for(const row of [[20.92,-1.76,-130.36],[23.44,-2.44,-128.28],[25.86,-3.45,-126.22]]){
          const body=new Vector3(...row);
          expect(line.closestPointToPoint(body,true,q).distanceTo(body)).toBeGreaterThan(5.25);
        }
      }else expect(late,label).toBeGreaterThan(4.85);
    }
  } finally {
    s.dispose();d.close();
    G.story=G.uzur=G.singer=undefined;
  }
},30000);

it('preserves the camel leap speed when releasing the dismount hold',()=>{
  const d=new Duel(15,5),m=d.motor;
  G.story=new Story();
  G.story.set('unlock:camel');
  const camels=G.camels=new Camels();
  try{
    expect(camels.restartRace()).toBe(true);
    camels.dismount('leap');
    expect(m.state).toBe('air');
    m.update(d.dt,0);
    expect(m.vel.y).toBeCloseTo(CAMEL_TUNING.leapUp-m.tuning.gravityUp*d.dt,4);
  }finally{
    camels.dispose();d.close();
    G.story=G.camels=undefined;
  }
});

// At 114.860 in the rematch the rider came back across the fourth
// plate on a low rib cast. Move the Singer on that measured tangent
// through the whole transfer, measuring the tube and both crest rows.
it.each([30,60,120])('lifts a low return cast over the Singer at %i Hz',hz=>{
  const d=new Duel(-2.6,-119.21,15,undefined,hz);
  const s=G.singer=new Singer(),m=d.motor,feet=m.pos;
  const plate=new Vector3(6.42,6.76,-112.64),dir=new Vector3(.14,.28,.95).normalize();
  const landing=new Vector3(11.44,7.06,-113.88);
  const v=new Vector3(),q=new Vector3();
  const t=s.tuning;
  const interval=t.length/(t.segments-1);
  const rig=new SingerRig(s.segments,interval,t.riderSeg,new MeshBasicMaterial({side:DoubleSide}));
  G.camera=new PerspectiveCamera(52,hz===30?.46:hz===60?1.6:2.17,.12,2000);
  const ray=new Raycaster(),cam=G.cam=new CameraRig();
  const eye=G.camera.position,spine=new Vector3(),line=new Vector3();
  G.input.consumeLook=()=>({pitch:0,yaw:0});
  G.uzur={shoulder:{transfer:{landing}}};
  try {
    s.mode='boss';s.bank=.035;s.surfaced=.5;
    const advance=(elapsed:number)=>{
      for(const [i,seg] of s.segments.entries()){
        seg.pos.copy(plate).addScaledVector(dir,(elapsed-.516)*12.8-(i-4)*interval);
        seg.dir.copy(dir);
      }
    };
    advance(0);
    m.teleport(-2.60,11.50,-119.21);
    m.vel.set(-8,-6,5);
    cam.snap(-1.934,-.38);
    cam.update(d.dt);
    expect(m.startGrapple(landing,{popUp:.61,follow:true})).toBe(true);
    let lowest=Infinity,peak=0,closest=Infinity,hits=0,obscured=0,kick=0,prev=0;
    for(let i=1;i<=2*hz&&m.state==='grapple';i++){
      advance(i*d.dt);
      m.update(d.dt,0);
      v.subVectors(feet,plate);
      const radial=q.copy(v).addScaledVector(dir,-v.dot(dir)).length()-t.radius;
      lowest=Math.min(lowest,radial);
      peak=Math.max(peak,feet.y);
      closest=Math.min(closest,feet.distanceTo(landing));
      cam.update(d.dt);
      const theta=Math.asin(cam.aimDir.y);
      if(i>1)kick=Math.max(kick,Math.abs(theta-prev));
      prev=theta;
      if(i%Math.floor(hz/30)===0){
        rig.update(s.segments,s.bank,0,i/hz,eye,false);
        rig.mesh.updateMatrixWorld(true);
        rig.mesh.skeleton.update();
        spine.copy(feet).y+=1.39;
        ray.set(spine,line.subVectors(feet,spine).normalize());
        ray.far=1.49;
        if(ray.intersectObject(rig.mesh,false).length)hits++;
        ray.set(eye,line.subVectors(spine,eye).normalize());
        ray.far=eye.distanceTo(spine);
        if(ray.intersectObject(rig.mesh,false).length)obscured++;
      }
      if(process.env.SINGER_TRACE && hz===30)console.log('path',i,feet.toArray().map(n=>n.toFixed(2)).join(),eye.toArray().map(n=>n.toFixed(2)).join(),radial.toFixed(3),theta.toFixed(3),hits,obscured);
    }
    if(process.env.SINGER_TRACE)console.log('crest',hz,lowest,peak,closest,hits,obscured,kick,feet.toArray());
    expect(closest).toBeLessThan(1.25);
    expect(lowest).toBeGreaterThan(.20);
    expect(hits).toBe(0);
    expect(obscured).toBe(0);
    expect(kick).toBeLessThan(3.4/hz);
    expect(peak).toBeLessThan(16);
    expect(m.rescues).toBe(0);
  }finally{
    rig.mesh.skeleton.dispose();s.dispose();d.close();G.uzur=G.singer=undefined;
  }
},30000);

// A Cradle pass travels along the back of the courier when she looks
// west across the ravine. Check the whole prompt, including the pan out.
it.each([[390/844,60],[844/390,30]])('clears the passing flank before the first Hook, aspect %f at %i Hz',(aspect,hz)=>{
  const d=new Duel(-190.8,30.38,9,undefined,hz),s=G.singer=new Singer();
  G.story=new Story();
  G.dungeon={inside:false};
  G.camera=new PerspectiveCamera(52,aspect,.12,2000);
  const rig=G.cam=new CameraRig(),p=d.motor.pos;
  G.input.consumeLook=()=>({yaw:0,pitch:0});
  let ready=false;
  G.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer')ready=true;});
  try{
    d.rpg.addItem('singer_hook');
    const yaw=Math.atan2(5.2,.38);
    rig.snap(yaw,-.114);
    d.aim.copy(p).add(new Vector3(-5.2,.95,-.38));
    d.frame(4);
    G.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    let min=100,nearest=100,frames=0;
    for(let i=0;i<20*hz;i++){
      if(ready&&frames++===Math.ceil(hz*.14))d.tap('alt');
      d.frame();
      rig.update(d.dt);
      const gap=Math.min(...s.segments.map(k=>G.camera.position.distanceTo(k.pos)-k.radius));
      min=Math.min(min,gap);
      if(ready)nearest=Math.min(nearest,gap);
      if(frames>hz*.45)break;
    }
    expect(s.mode).toBe('hooked');
    if(process.env.SINGER_TRACE)console.log('Cradle',aspect,min,nearest);
    expect(nearest).toBeGreaterThan(.12);
    expect(min).toBeGreaterThan(.12);
  }finally{s.dispose();d.close();G.singer=G.story=G.dungeon=undefined;}
});

// Leaving a dive with downward velocity used to fire the apex cue while
// the head was still under the sand, then return immediately to the spring.
it.each([30,60,120])('drives through a descending launch before the apex, %i Hz',hz=>{
  const d=new Duel(208,217,10,undefined,hz),s=G.singer=new Singer();
  const slow=G.slowMo;
  try{
    const g=G.terrain.heightAt(208,217);
    const t=s.tuning;
    s.mode='riding';
    s['placeHead'](208,217,0,false);
    s['depthGoal']='dive';
    s.headPos.y=g-t.headRadius*t.diveDepth-.3;
    s['vy']=-7;
    s.speed=s['targetSpeed']=0;
    const apices:number[]=[];
    G.slowMo=()=>apices.push(s.headPos.y-g);
    s['startBreach'](t.diveLaunch,true);
    s['moveHead'](d.dt);
    expect(s['vy']).toBeLessThan(0);
    expect(s['ballistic']).toBe(true);
    expect(apices).toEqual([]);
    for(let i=0;i<hz*8&&s['ballistic'];i++)s['moveHead'](d.dt);
    expect(apices).toHaveLength(1);
    expect(apices[0]).toBeGreaterThan(t.diveLaunch-.5);
    expect(s['ballistic']).toBe(false);
  }finally{G.slowMo=slow;s.dispose();d.close();G.singer=undefined;}
});
