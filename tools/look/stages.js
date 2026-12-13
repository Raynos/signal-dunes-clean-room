// Added V2 proof lenses. Keep the inherited gallery and all its camera marks unchanged.
// These first views isolate the articulated model and its landmarks. A separate live
// attempt below uses regular simulation, including unmodified camera and player input.
MEDIA_SHOTS.push({
  id: 'proof/shell', hour: 'golden',
  sequence: ['left','rear','mask','rake','grip','brace','opening','missing','cut','dive','flash'],
  async setup(M,A) {
    const g=A.g, x=-222,z=128;
    A.place(x,z+8);
    await M.frames(4);
    const e=g.spawner.spawnElite('old_clatter');
    if (!e?.visual) throw Error('Missing shell');
    this.e=e;
    const v=e.visual, origin=e.pos;
    e.root.rotation.set(0,Math.PI,0);
    e.root.position.copy(origin);
    const h=origin.y;
    g.paused=true;
    this.pose=(beat,action,actionT,side=1,opening=0,broken=0,buried=0,flash=0)=>{
      Object.assign(v.pose,{beat,action,actionT,side,opening,broken,buried,flash,power:.7,telegraph:action==='windup'?actionT:0});
      for (let i=0;i<12;i++) v.update(1/60);
      if(flash){v.pose.flash=flash;v.update(1/60);}
      e.root.updateMatrixWorld(true);
    };
    this.look=(a,d=6,y=1.52,fov=39,aim=1.16)=>{
      const r=d*(M.v==='p'?1.75:1);
      const px=origin.x+r*Math.sin(a),pz=origin.z+r*Math.cos(a);
      const py=Math.max(A.g.terrain.heightAt(px,pz)+.94,h+y);
      M.cam({pos:[px,py,pz],at:[origin.x,h+aim,origin.z],fov:M.v==='p'?fov*1.35:fov});
    };
    this.pose(undefined,'idle',0);
    this.look(-.12,6.4,1.2);
    await M.frames(4);
  },
  async take(key,M,A) {
    const body=this.e.visual;
    if(key==='left') this.look(-1.02,6,2.15);
    if(key==='rear') this.look(2.54,6.6,4);
    if(key==='mask') this.look(-.07,3.73,1.3,32,1.35);
    if(key==='rake') { this.look(-.32,7,1.4);this.pose('shell_rake','windup',.9); }
    if(key==='grip') { this.look(-.64,6,2.35);this.pose('shell_rake','block',.48,1,1); }
    if(key==='brace') { this.look(-.81,7,2.52,43,1.48);this.pose('shell_buckle','windup',.84,1,1); }
    if(key==='opening') { this.look(-1.18,5.3,2.5);this.pose('shell_rake','block',.5,1,1); }
    if(key==='missing') this.pose('shell_break','down',.49,1,1,2);
    if(key==='cut') { this.look(-.32,7,1.4);this.pose('shell_cut','burrow',.81,1,0,0,.33); }
    if(key==='dive') this.pose('shell_cut','charge',.42,1,0,0,.42);
    if(key==='flash') this.pose(undefined,'idle',0,1,0,0,0,1);
    await M.step(2);
    const o=this.e.pos.clone(), points={};
    for(const k of ['plate_l','plate_r','claw_l','claw_r']) if(body.point(k,o)) points[k]=o.toArray();
    return {points,root:this.e.pos,pose:body.pose};
  },
});

// Play from eight metres out. No operator camera, pose setters or immunity. Only the loadout,
// initial placement, selected actor, weather and isolation from roaming packs are fixtures.
// Step in the fight with the same button edges sent by the onscreen controls.
MEDIA_SHOTS.push({
  id:'play/clatter',hour:'golden',shake:true,keep:true,
  sequence:[22,57,80,96,107,116,124,137,156,175,192,228,268,313,351,384,410,433,481,531,572],
  async setup(M,A) {
    const {rpg:r,input:i,cam,combat:c,player,stage,time,events}=A.g;
    // Rpg normally seeds its combat roll with Date.now. Give it the same
    // independent mulberry32 stream on all lenses, separate from visual RNG.
    let seed=0x51c1a7;
    r.rng=()=>{
      seed=(seed+0x6d2b79f5)>>>0;
      let x=seed;
      x=Math.imul(x^(x>>>15),x|1);
      x^=x+Math.imul(x^(x>>>7),x|61);
      return ((x^(x>>>14))>>>0)/4294967296;
    };
    r.grantXp(4150);
    for(const id of ['scimitar_saltsteel','bow_horn','whip_drover','garb_saltcutter']) {
      r.addItem(id);
      r.equip(id);
    }
    r.heal(r.maxHp);
    const m=A.g.motor;
    A.place(-222,136);
    cam.snap(0,-.23);
    const e=A.spawn('old_clatter',-222,128,{yaw:Math.PI,level:5,aggro:true});
    if(!e?.visual) throw Error('No Clatter');
    c.lockOn(e);
    this.start=time.frame;
    this.enemy=e;
    this.hits=[];
    this.latch=[];
    events.on('combat:hit', h => this.hits.push([time.frame-this.start,h.target===player?'player':'enemy',h.amount,h.zone,h.weak]));
    events.on('player:grapple', h => this.latch.push([time.frame-this.start,h.phase]));
    let cast=false, passed=false;
    this.choices=[];
    this.prompts=[];
    stage.update.push(dt=>{
      if(dt<=0)return;
      const key=e.atk?.id,phase=e.atkPh,cut=key==='shell_cut',dist=e.pos.distanceTo(m.pos);
      const wait=phase===1 && e.actT>.44;
      if(cut && phase===2) passed=true;
      const jump=cut && phase===2;
      if (c.lashHint && this.prompts.at(-1)?.[1]!==c.lashHint) this.prompts.push([time.frame-this.start,c.lashHint,c.action?.anim]);
      const lash=phase===3 && e.atkT<1 && !cast && ['Shell seam','Caught claw'].includes(c.lashHint);
      if(lash)this.choices.push([time.frame-this.start,c.lashHint]);
      if(phase===1)cast=false;
      if(lash)cast=true;
      i.virtualMove(0,!passed||phase===2||cut&&phase===3&&e.atkT<.54?0:wait?(cut?0:-1):dist>3.12?1:0);
      i.virtualPress('jump',!!jump);
      const holdAttack = (cut||key==='shell_rake') && (phase<3 || e.atkT<.53);
      i.virtualPress('attack',!holdAttack&&!wait&&dist<3.95&&time.frame%5===0);
      i.virtualPress('alt',!!lash);
    });
    await M.frames(4);
  },
  async take(f,M,A) {
    const g=A.g,e=this.enemy;
    const n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    if(e._despawned || !e.root.parent)throw Error('Hunt streamed out of proof');
    const v=e.pos.clone();
    const point=k=>e.visual.point(k,v)?v.project(g.camera).toArray():null;
    return {action:e.pose.beat,sim:g.time.now,hero:g.motor.pos,state:g.motor.state,hp:g.rpg.hp,level:g.rpg.level,
      boss:e.pos,hpBoss:e.hp,side:e.pose.side,broken:e.pose.broken,
      phase:e.atkPh,clock:e.pose.actionT,hits:this.hits,latches:this.latch,casts:this.choices,hints:this.prompts,
      zones:['claw_l','claw_r','plate_l','plate_r','head'].map(point)};
  },
});
