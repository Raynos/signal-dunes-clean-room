// Ten seconds of play. Only the opening kit, weather, encounter and start
// position are staged. The same frame clock drives HUD and clean captures.
function reelEvents(row,sample,keys){
  // The parent scenarios log their own 4-frame settle and 2-frame exposure.
  // Use the same origin as the controls when reporting the actual take.
  const offset=row.raw.start-row.start;
  for(const key of keys)sample[key]=sample[key].map(([f,...rest])=>[f+offset,...rest]);
  return sample;
}

export const BOSS_REEL=[
  {
    id:'reel/clatter',hour:'golden',keep:true,shake:true,
    frames:{rush:0,track:68,crest:114,lunge:132,jump:150,lip:168,seam:184,catch:202,
      break:214,plate:232,fall:253,sand:282,belly:315,rake:535,end:600},
    async setup(M,A){
      A.story('main_03_first_voice:report');
      A.g.quests.track('main_03_first_voice',false);
      this.raw=Object.create(M.shots.find(s=>s.id==='play/clatter'));
      this.raw.reel=true;
      await this.raw.setup(M,A);
      if(!A.g.bounties?.accept('old_clatter'))throw Error('Notice unavailable');
      A.hideClutter();
      A.g.ui.hud.log?.replaceChildren();
      this.start=A.g.time.frame+2;
    },
    async take(key,M,A){
      const n=this.frames[key]+this.start-this.raw.start;
      const sample=reelEvents(this,await this.raw.take(n,M,A),['hits','latches','casts','hints']);
      const e=this.raw.enemy,g=A.g;
      const plate=e.visual.root.getObjectByName('Detached nacre · shield_r');
      const at=plate?.visible?g.motor.pos.clone().set(1.266,1.641,.282).applyMatrix4(plate.matrixWorld):null;
      return {...sample,frame:g.time.frame-this.start,plate:at,screen:at?.clone().project(g.camera),wake:g.wakes.heightAt(g.motor.pos.x,g.motor.pos.z),
        grip:g.combat.lashHint,pieces:e.bs.broken,air:g.motor.pos.y-g.terrain.heightAt(g.motor.pos.x,g.motor.pos.z)};
    }
  },
  {
    id:'reel/gate',hour:'noon',keep:true,shake:true,
    frames:{road:0,mark:54,post:101,pass:151,commit:176,draw:192,cast:203,
      pull:215,flight:228,land:241,sand:251,duel:357,heel:443,counter:529,end:600},
    async setup(M,A){
      const g=A.g;
      A.story('main_07_hollow_banner:rusk');
      // Advancing through Undertow leaves a freshly called Singer on its way to the old rendezvous.
      g.singer.dismiss();
      this.raw=Object.create(M.shots.find(s=>s.id==='play/redGate'));
      this.raw.reel=true;
      await this.raw.setup(M,A);
      const e=this.raw.rider;
      let landing=0,evaded=false;
      g.stage.update.push(dt=>{
        if(dt<=0||e.mounted)return;
        if(!landing && !e.bs.fall)landing=g.time.frame;
        if(!landing)return;
        const t=g.time.frame-landing;
        const go=t>26 && e.tdist>2.8;
        const roll=!evaded && e.atkPh===1 && e.actT>.82;
        if(roll)evaded=true;
        g.input.virtualMove(roll?-1:0,go?1:0);
        g.input.virtualPress('dash',roll);
        g.input.virtualPress('attack',t>34 && e.atkPh!==1 && e.tdist<=3.2 && t%12===0);
      });
      A.hideClutter();
      A.g.ui.hud.log?.replaceChildren();
      this.start=g.time.frame+2;
    },
    async take(key,M,A){
      const n=this.frames[key]+this.start-this.raw.start;
      const {beat:actorBeat,...sample}=reelEvents(this,await this.raw.take(n,M,A),['calls']);
      const e=this.raw.rider,g=A.g;
      return {...sample,actorBeat,frame:g.time.frame-this.start,hp:g.rpg.hp,hpBoss:e.hp,mode:e.mode,
        threat:g.threats.eligible(e),safe:g.threats.safe,singer:g.singer.mode,optional:g.story.has('rusk_unseated')};
    }
  },
  {
    id:'reel/shoulder',hour:'golden',keep:true,shake:true,
    frames:{below:0,hand:28,turn:55,rim:81,read:145,cast:188,fold:246,
      lift:286,ledge:331,high:371,catch:405,saddle:436,ridge:468,crown:535,end:600},
    async setup(M,A){
      const g=A.g,u=g.uzur,m=g.motor,c=g.combat,i=g.input;
      A.story('main_10_long_signal:crown');
      A.level(15,false);
      g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
      g.singer.dismiss();
      u.restore({state:'awake',broken:u.cores.map(c=>c.def.id),
        x:-128,z:-183,yaw:-2.816});
      u.startFight();
      if(!await M.until(()=>u.move==='enter3' && u.moveT>=4.01,1260))throw Error('missing lift');
      const b=u.shoulder.find('band_l');
      const town=this.town=m.pos.clone().set(0,g.terrain.heightAt(0,0)+7,0);
      const run=b.centre.clone().sub(town);
      const at=b.centre.clone().addScaledVector(run.projectOnPlane(u.shoulder.normal).normalize(),-4.45);
      const look=v=>Math.atan2(v.x,v.z);
      m.teleport(at.x,at.y+.095,at.z);
      if(!await M.until(()=>u.supportId===b.id,45))throw Error('no initial band');
      const wrist=u.skel.point('handL',0,-10,-3,m.pos.clone());
      const dir=m.pos.clone().sub(wrist.lerp(town,.35));
      m.yaw=look(dir);
      g.cam.snap(look(dir),Math.atan2(-dir.y-1.5,Math.hypot(dir.x,dir.z)));
      await M.frames(7);
      A.hideClutter();
      A.g.ui.hud.log?.replaceChildren();
      this.start=g.time.frame+2;
      const targets={band_l:'shoulder_l',shoulder_l:'saddle_l',saddle_l:'gap'};
      const log=this.log=[];
      let next=0,held=0;
      g.events.on('player:grapple',ev=>log.push([g.time.frame-this.start,ev.phase]));
      g.stage.update.push(dt=>{
        const f=g.time.frame-this.start;
        if(dt<=0)return;
        if(f<90)i.virtualMove(0,f>42&&f<82?-.87:0);
        if(f<90)return;
        i.virtualPress('alt',f<held);
        if(u.supportId==='gap'){
          const dx=u.crown.x-m.pos.x,dz=u.crown.z-m.pos.z;
          const k=Math.hypot(dx,dz),yaw=g.cam.yaw;
          const amt=k>1.15?Math.min(.73,k*.4)/k:0;
          i.virtualMove(amt*(dx*Math.cos(yaw)-dz*Math.sin(yaw)),amt*(-dx*Math.sin(yaw)-dz*Math.cos(yaw)));
          i.virtualLook(0,Math.max(-dt,Math.min(dt,(-.62-g.cam.pitch)*.16)));
          return;
        }
        const id=targets[u.supportId];
        if(!id||m.state==='grapple')return;
        const t=u.shoulder.find(id);
        const v=dir.subVectors(t.grip,g.cam.aimOrigin);
        const angle=Math.atan2(-v.x,-v.z)-g.cam.yaw;
        const yaw=Math.atan2(Math.sin(angle),Math.cos(angle));
        const pitch=Math.atan2(v.y,Math.hypot(v.x,v.z))-g.cam.pitch;
        const step=(delta,speed)=>Math.min(speed*dt,Math.max(-speed*dt,delta*.24));
        i.virtualLook(step(yaw,2.55),f>=116?step(pitch,1.94):0);
        if(f>=next&&f>166&&Math.abs(yaw)<.18&&c.grappleCandidate?.distanceTo(t.grip)<.18){
          log.push([f,'cast',id]);
          next=f+(id==='shoulder_l'?156:88);held=f+5;i.virtualPress('alt',true);
        }
      });
    },
    async take(key,M,A){
      const g=A.g,u=g.uzur;
      const n=this.frames[key]+this.start-g.time.frame;
      if(n>0)await M.step(n);
      const joints={};
      for(const bone of ['armL','foreL','handL','head']){
        const v=u.skel.point(bone,0,bone==='handL'?-9:0,0,g.motor.pos.clone());
        joints[bone]={at:v,screen:v.clone().project(g.camera)};
      }
      return {frame:g.time.frame-this.start,clock:g.time.now,hp:g.rpg.hp,actor:g.motor.pos,joints,
        move:u.move,phase:u.moveT,foot:u.supportId,grip:g.combat.lashHint,log:this.log,root:u.root,heading:u.yaw,
        town:this.town.clone().project(g.camera),crown:u.shoulder.find('gap').grip.clone().project(g.camera),
        mode:g.motor.state,rescues:g.motor.rescues,ready:u.crownReachable(),prompt:g.ui.hud.promptText};
    }
  },
];
for(const entry of BOSS_REEL)entry.sequence=Object.keys(entry.frames);
