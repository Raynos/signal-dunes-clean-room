// Ten seconds of input after each checkpoint. Never pose a body or
// override the actual gameplay camera during a crossing.
function run(M,g,frame,start) {
  const count=frame-(g.time.frame-start);
  if(count<0)throw Error('Passed '+frame+' before capture');
  if(count>0)return M.step(count);
}
// Light the same hour under normal story conditions. A preview suppresses
// the Glass lightning and the storm that should arrive as the peak rises.
function resumeSky(A,hour) {
  A._weather=A._mood=null;
  const w=A.g.weather;
  w.preview=w.override=null;
  w.hour=hour;
  w.apply(0);
}
const cradle={
  id:'reel/cradle',hour:'golden',keep:true,shake:true,
  sequence:[0,14,28,48,82,110,140,190,240,295,350,420,483,543,600],
  async setup(M,A){
    const g=A.g,s=g.singer,i=g.input;
    A.level(9,false);
    A.story('main_05_undertow:hook');
    if(!g.rpg.hasItem('singer_hook'))g.rpg.addItem('singer_hook');
    if(!g.rpg.hasItem('singer_caller'))g.rpg.addItem('singer_caller');
    if(!g.rpg.hasItem('whip_drover'))g.rpg.addItem('whip_drover');
    g.rpg.equip('whip_drover');
    const x=-190.8,z=30.38,yaw=A.face(x,z,-196,30);
    resumeSky(A,17.1);
    A.place(x,z,yaw);
    g.cam.snap(yaw,-.114);
    await M.frames(30);
    clearReelSetupNotices(g);
    const modes=this.modes=[];
    g.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer'&&this.start===undefined)this.start=g.time.frame;});
    s.rideable=true;
    g.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    if(!await M.freezeWhen(()=>this.start!==undefined,1200))throw Error('No hook prompt at Cradle');
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      if(f>600)return;
      const mode=s.mode;
      if(mode!==modes.at(-1)?.[1])modes.push([f,mode]);
      const ride=mode==='riding';
      i.virtualPress('alt',mode==='called'&&f===8);
      i.virtualPress('jump',mode==='hooked'&&f===46);
      i.virtualPress('dash',ride&&f>178&&f<283);
      i.virtualPress('slide',ride&&f===274);
      if(ride){
        const desired=A.face(g.motor.pos.x,g.motor.pos.z,-137,47)-g.cam.yaw;
        i.virtualMove(-Math.sin(desired),Math.cos(desired));
      }
      if(s.ballistic){
        const h=s.headPos;
        this.launch??={frame:f,head:h.toArray(),ground:g.terrain.heightAt(h.x,h.z),speed:s.speed,yaw:s.heading,vy:s.vy,kick:s.breachKick};
        this.apex=Math.max(this.apex??-Infinity,h.y-g.terrain.heightAt(h.x,h.z));
        const p=g.motor.pos;
        this.seat=Math.max(this.seat??0,p.y-g.terrain.heightAt(p.x,p.z));
      }
    });
  },
  async take(frame,M,A){
    const g=A.g,s=g.singer;
    await run(M,g,frame,this.start);
    if(frame===600&&(!s.riding||!(this.apex>5)||!(this.seat>9)))throw Error('The dive never cleared the dune '+JSON.stringify({launch:this.launch,apex:this.apex,seat:this.seat,mode:s.mode}));
    return {frame,state:s.mode,air:s.ballistic,dive:s.diveT,launch:this.launch,apex:this.apex,seat:this.seat,turn:s.heading,
      rider:g.motor.pos.toArray(),head:s.headPos.toArray(),modes:this.modes,step:g.quests.currentStep('main_05_undertow')?.id};
  },
};

const glass={
  id:'reel/glass',hour:'noon',keep:true,shake:true,
  sequence:[0,36,68,101,126,150,165,177,182,190,225,240,270,310,390,501,600],
  async setup(M,A){
    const g=A.g, i=g.input;
    A.level(11,false);
    A.story('main_06_third_voice:cores');
    // Jumping past Undertow fires its approach cue without the dismount.
    if(g.singer.mode==='called')g.singer.dismiss();
    for(const id of ['scimitar_duskfang','garb_bonepicker','whip_drover']){
      if(!g.rpg.hasItem(id))g.rpg.addItem(id);
      g.rpg.equip(id);
    }
    g.rpg.heal(g.rpg.maxHp);
    resumeSky(A,12);
    A.place(208,217,0);g.cam.snap(0,-.1);
    await M.frames(35);
    clearReelSetupNotices(g);
    const events=this.events=[];
    g.events.on('fx:telegraph',p=>{
      if(p.shape==='circle'&&this.target?.atk?.id==='prism_charge'){
        this.commit=g.time.frame;
        events.push([this.commit-this.start,'fork',this.target.pose.side]);
      }
    });
    g.events.on('combat:hit',h=>{
      if(h.target===g.player||h.target===this.target)events.push([g.time.frame-this.start,
        h.target===g.player?'courier':'tyrant',h.amount,h.weak]);
    });
    const e=this.target=A.spawn('prism_tyrant',208,210,{level:11,rank:'elite',aggro:true,yaw:Math.PI});
    if(!await M.freezeWhen(()=>true,6))throw Error('Prism checkpoint unavailable');
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      const f=g.time.frame-this.start;
      if(dt<=0||f>600)return;
      const post=g.time.frame-(this.commit??Infinity),d=Math.hypot(g.motor.pos.x-e.pos.x,g.motor.pos.z-e.pos.z);
      const dodge=post>3&&e.atkPh===1,run=e.atkPh===2||e.weakOpen;
      i.virtualPress('lock',f===4);
      const x=dodge?e.pose.side:0;
      const z=run&&d>2.23?1:!dodge&&!run&&d<6?-.72:0;
      const a=A.face(g.motor.pos.x,g.motor.pos.z,e.pos.x,e.pos.z)-g.cam.yaw;
      i.virtualMove(x*Math.cos(a)-z*Math.sin(a),x*Math.sin(a)+z*Math.cos(a));
      i.virtualPress('attack',e.weakOpen&&d<3.34&&f%12===0);
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.target;
    await run(M,g,frame,this.start);
    if(frame===600){
      const fork=this.events.find(x=>x[1]==='fork');
      if(!fork||fork[0]>240||!this.events.some(x=>x[1]==='tyrant'&&x[3]&&x[0]>fork[0]))
        throw Error('Missing fork or weak hit on the unlit side');
      if(this.events.some(x=>x[1]==='courier'&&x[2]>0))throw Error('Caught by a branch');
    }
    return {frame,events:this.events,mode:e.mode,singer:g.singer.mode,hero:g.motor.pos.toArray(),arm:e.pose.side,enemy:e.pos.toArray(),
      hand:e.bs.hand.toArray(),joint:e.bs.joint.toArray(),branch:e.bs.tip.toArray(),chips:g.fx.fragments.mesh.count,cast:e.atkPh,open:e.weakOpen,health:g.player.hp};
  },
};

const sink={
  id:'reel/sink',hour:'golden',keep:true,shake:true,
  sequence:[0,15,34,65,102,132,184,240,296,355,419,444,451,461,475,489,504,528,565,600],
  async setup(M,A){
    const g=A.g;
    A.level(15,false);
    A.story('main_09_mountain_walks:climb_out');
    if(g.singer.mode==='called')g.singer.dismiss();
    restoreKeeperRoom(g);
    resumeSky(A,17.1);
    const rope=g.dungeon.layout.points.exit_shortcut;
    A.place(rope.x+1.7,rope.z,Math.PI/2,rope.y+.06);
    g.cam.snap(Math.PI/2,-.11);
    await M.frames(56);
    clearReelSetupNotices(g);
    if(!g.dungeon.inside)throw Error('Missing supply room');
    if(!await M.freezeWhen(()=>true,6))throw Error('Supply checkpoint unavailable');
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      const f=g.time.frame-this.start;
      if(dt>0&&f<=22)g.input.virtualPress('interact',f>=9&&f<=13);
    });
  },
  async take(frame,M,A){
    const g=A.g;
    await run(M,g,frame,this.start);
    const root=g.uzur.root,summit=g.motor.pos.clone().set(root.x,root.y+146,root.z).project(g.camera);
    if(frame===600&&(g.dungeon.inside||g.uzur.state!=='waking'||g.uzur.stateT<8||g.weather.kind!=='storm'))
      throw Error('The rope never led to the storm');
    return {frame,mouth:g.uzur.mouth.toArray(),cry:g.uzur.firstCry.toArray(),inside:g.dungeon.inside,sky:g.weather.base,weather:g.weather.kind,hero:g.motor.pos.toArray(),cine:g.cam.cine.active,
      state:g.uzur.state,age:g.uzur.stateT,summit:summit.toArray(),step:g.quests.currentStep('main_09_mountain_walks')?.id};
  },
};

export const CROSSINGS_REEL=[cradle,glass,sink];
