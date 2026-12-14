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

function seedCombatRolls(r){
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
}

// Play from eight metres out. No operator camera, pose setters or immunity. Only the loadout,
// initial placement, selected actor, weather and isolation from roaming packs are fixtures.
// Step in the fight with the same button edges sent by the onscreen controls.
MEDIA_SHOTS.push({
  id:'play/clatter',hour:'golden',shake:true,keep:true,
  sequence:[22,57,80,96,107,116,124,137,156,175,192,228,268,313,351,384,410,433,481,531,572],
  async setup(M,A) {
    const {rpg:r,input:i,cam,combat:c,player,stage,time,events}=A.g;
    seedCombatRolls(r);
    if(this.reel)A.level(5,false);else r.grantXp(4150);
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
    if (this.surf) driveBank(this,A.g);
    else stage.update.push(dt=>{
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

// Compare posed vertices with the near triangles, including interpolated
// pressure in the track map. A collision height alone misses the visual gap.
function boots(g) {
  const geom=g.playerRig.body.mesh, attrs=geom.geometry.attributes;
  const v=g.motor.pos.clone();
  const left={side:'L',min:100}, right={side:'R',min:100};
  const tr=g.terrainMesh.trackRect;
  const tex=g.tracks.texture.image, n=tex.width;
  const depth=g.terrainMesh.material.uniforms.uTrackDepth?.value??.22;
  function pressure(x,z) {
    const u=((x-tr.x)/tr.z+.5)*n-.5, w=((z-tr.y)/tr.z+.5)*n-.5;
    const a=Math.floor(u), b=Math.floor(w);
    const i=a+n*b, data=tex.data;
    if(a<0||b<0||a>=n-1||b>=n-1)return 0;
    return ((1-w+b)*((1-u+a)*data[i]+(u-a)*data[i+1])+
      (w-b)*((1-u+a)*data[i+n]+(u-a)*data[i+n+1]))/255;
  }
  function field(x,z) { return g.terrain.heightAt(x,z)-pressure(x,z)*depth; }
  function plane(x,z) {
    const a=Math.floor(x*2)*.5, b=Math.floor(z*2)*.5, u=2*(x-a), w=2*(z-b);
    const p=field(a+.5,b),q=field(a,b+.5);
    return u+w<1 ? field(a,b)*(1-u-w)+p*u+q*w :
      field(a+.5,b+.5)*(u+w-1)+p*(1-w)+q*(1-u);
  }
  for(let i=0;i<attrs.position.count;i++) {
    if(attrs.position.getY(i)>.130)continue;
    geom.getVertexPosition(i,v).applyMatrix4(geom.matrixWorld);
    const foot=attrs.position.getX(i)<0 ? left : right;
    const base=g.terrain.heightAt(v.x,v.z);
    const floor=plane(v.x,v.z);
    if(v.y-floor<foot.min)Object.assign(foot,{min:v.y-floor,base,floor,x:v.x,y:v.y,z:v.z});
  }
  return {feet:[left,right],state:g.motor.state,y:g.motor.pos.y,depth};
}

// The two fights keep the chase camera, collision and live lock tracking.
// Only starting gear, encounter state and the logical input script are staged.
function duelKit(A,level) {
  A.level(level,false);
  const r=A.g.rpg;
  for(const id of ['scimitar_saltsteel','bow_horn','whip_drover','garb_saltcutter']){
    r.addItem(id);r.equip(id);
  }
  r.heal(r.maxHp);
}
// Where a new light matters most, from the moving camera to the moving
// head. Enclose the cage and its cap in a short capsule. Keep the extrema
// of the whole interval, including the ticks between photographed poses.
function gateClearance(g,r,start){
  const wicks=[];
  g.scene.traverse(o=>{
    for(const w of o.userData.oilWicks??[]){
      if(Math.abs(w.z+2)>7 || w.x<177 || w.x>203)continue;
      if(wicks.some(p=>Math.hypot(p.x-w.x,p.z-w.z)<.01))continue;
      wicks.push(w);
    }
  });
  const lamps=wicks.map(p=>({
    point:r.pos.clone().set(p.x,p.y,p.z),
    lo:p.y-.242,hi:p.y+.327,
  }));
  const result={lamps:lamps.length,samples:0,covered:0,closest:99,frame:null};
  const head=r.pos.clone(),ray=head.clone(),pin=head.clone();
  g.stage.late.push(()=>{
    if(!r.visual?.body || r.dead)return;
    const eye=g.camera.position;
    r.visual.body.bones.head.getWorldPosition(head);
    ray.subVectors(head,eye);
    const across=ray.x**2+ray.z**2;
    let nearest=99;
    for(const {point:p,lo,hi} of lamps){
      // Closest of the infinite cylinder and either end cap.
      for(const y of [null,lo,hi]){
        const t=((p.x-eye.x)*ray.x+(p.z-eye.z)*ray.z+(y===null?0:(y-eye.y)*ray.y))/
          Math.max(.00001,y===null?across:ray.lengthSq());
        pin.copy(eye).addScaledVector(ray,Math.min(1,Math.max(0,t)));
        nearest=Math.min(nearest,Math.hypot(pin.x-p.x,pin.z-p.z,Math.max(lo-pin.y,0,pin.y-hi))-.196);
      }
    }
    result.samples++;
    if(nearest<=0)result.covered++;
    if(nearest<result.closest){
      result.closest=nearest;
      result.frame=g.time.frame-start;
    }
  });
  return result;
}

// The low, standing answer at the west gate in the night rematch.
// Run to the foot of the post, keep the captain locked and wait for
// his exposed saddle. All movement after staging uses the input API.
MEDIA_SHOTS.push({
  id:'play/redGate',hour:'night',story:'main_07_hollow_banner:rusk',shake:true,keep:true,
  sequence:[15,60,102,162,184,202,214,218,227,238,242,249,255,263,268,278,294,318,357,401,443,512],
  async setup(M,A){
    const g=A.g,c=g.combat,m=g.motor,i=g.input;
    if(!this.reel){A.story(this.story);g.singer.dismiss();}
    A.level(15,false);
    for(const id of ['scimitar_longsignal','bow_banner','whip_thundercrack','garb_bannerbreaker']){
      g.rpg.addItem(id);g.rpg.equip(id);
    }
    g.rpg.heal(g.rpg.maxHp);
    if(this.reel)seedCombatRolls(g.rpg);
    const x=175,z=-3.7,yaw=-Math.PI/2;
    A.place(x,z,yaw,g.terrain.heightAt(x,z)+.08);
    g.cam.snap(yaw,-.04);
    const r=this.rider=A.spawn('captain_rusk',190,-2,{level:12,yaw:Math.PI/2,aggro:true,rank:'elite',leash:34,tag:this.reel?'gate':'memory_rusk'});
    this.start=g.time.frame;
    const calls=this.calls=[];
    if(!this.reel){
      clearReelSetupNotices(g);
      this.lights=gateClearance(g,r,this.start);
    }
    let lock=false,braced=false,pulled=false;
    g.events.on('fx:spawn',ev=>{
      if(/^rusk|sand_burst|slide_stop/.test(ev.kind))calls.push([g.time.frame-this.start,ev.kind,ev.y]);
    });
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const frame=g.time.frame-this.start;
      if(!lock)lock=c.lockOn(r);
      const dx=(this.reel?185.5:181.04)-m.pos.x,dz=(this.reel?-5.6:-6.43)-m.pos.z;
      const len=Math.hypot(dx,dz),yaw=g.cam.yaw;
      if(len<.17&&!braced){braced=true;calls.push([frame,'brace']);}
      const scale=braced||frame<24?0:Math.min(1,len/.64)/Math.max(.01,len);
      i.virtualMove(scale*(dx*Math.cos(yaw)-dz*Math.sin(yaw)),scale*(-dx*Math.sin(yaw)-dz*Math.cos(yaw)));
      const cast=!pulled&&r.mounted&&c.lashHint==='Unseat';
      if(cast){calls.push([frame,'Unseat']);pulled=true;}
      i.virtualPress('alt',cast);
    });
    await M.frames(4);
  },
  async take(frame,M,A){
    const g=A.g,e=this.rider,n=frame-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    return {clock:g.time.now,action:e.atk?.id,beat:e.pose.beat,stage:e.atkPh,rider:e.pos,
      camel:e.mounted,foot:e.groundY,fall:e.bs.fall,cuirass:e.lashSocket,player:g.motor.pos,
      view:[g.cam.yaw,g.cam.pitch],arm:g.cam.arm.reach,eye:g.camera.position,calls:this.calls,lights:this.lights};
  },
});

MEDIA_SHOTS.push({
  id:'play/gate',hour:'golden',shake:true,keep:true,
  sequence:[18,36,52,94,145,194,242,315,372,412,444,464,477,488,501,516,530,573,614,677,721],
  async setup(M,A) {
    const g=A.g,m=g.motor,i=g.input,c=g.combat;
    duelKit(A,10);
    const x=176.9,z=-1.1;
    const high=g.grapplePoints.list.find(p=>p.src==='pass' && p.pos.z<0);
    if(!high)throw Error('Missing west gate shelf');
    const yaw=A.face(x,z,high.pos.x,high.pos.z);
    A.place(x,z,yaw,g.terrain.heightAt(x,z)+.08);
    g.cam.snap(yaw,.32);
    const e=this.rider=A.spawn('captain_rusk',190,-2,{yaw:Math.PI/2,level:10,aggro:true,rank:'elite'});
    this.start=g.time.frame;
    this.calls=[];
    let hooked=false,roof=false,cast=false;
    g.events.on('player:grapple',ev=>this.calls.push([g.time.frame-this.start,ev.phase]));
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      const up=!hooked && n>6 && c.lashHint==='Ledge' && c.grappleCandidate?.distanceTo(high.pos)<.2;
      if(up){this.calls.push([n,c.lashHint]);hooked=true;}
      if(!roof && hooked && m.grounded && Math.abs(m.pos.y-(high.pos.y-.16))<.2){
        roof=true;
        this.calls.push([n,'roof',c.lockOn(e)]);
      }
      const jump=roof && e.mounted && e.atk?.id==='rusk_hook' && e.atkPh===2 && e.tdist<7.4;
      const pull=jump && !m.grounded && !cast && c.lashHint==='Unseat';
      if(pull){this.calls.push([n,c.lashHint]);cast=true;}
      i.virtualPress('alt',!!(up||pull));
      i.virtualPress('jump',!!jump);
      i.virtualMove(jump?-.92:0,jump?.6:!e.mounted&&e.tdist>2.75?1:0);
      i.virtualPress('attack',!e.mounted && e.tdist<=3 && n%12===0);
    });
    await M.frames(4);
  },
  async take(f,M,A) {
    const g=A.g,e=this.rider,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    return {clock:g.time.now,action:e.atk?.id,stage:e.atkPh,t:e.atkT,rider:e.pos,
      mounted:e.mounted,tip:e.bs.tip,cross:e.bs.crossing,hp:e.hp,player:g.motor.pos,
      life:g.rpg.hp,state:g.motor.state,grip:g.combat.lashHint,casts:this.calls,
      flag:g.story.has('rusk_unseated')};
  }
});

for(const [phase,id] of [[1,'play/choir'],[2,'play/echo'],[3,'play/silence']]) MEDIA_SHOTS.push({
  id,hour:'night',shake:true,keep:true,
  sequence:[43,126,189,221,252,280,296,309,322,336,352,367,390,412,448,485,512,558],
  async setup(M,A){
    const g=A.g,d=g.dungeon,i=g.input,c=g.combat;
    duelKit(A,12);
    if(!d.beginCantorMemory())throw Error('Chamber unavailable');
    const a=d.layout.arena,e=this.cantor=d.cantor;
    const close=phase===3&&new URLSearchParams(location.search).has('closeDervish');
    const x=close?e.pos.x:a.x+2,z=close?e.pos.z+2.8:a.z-3;
    A.place(x,z,A.face(x,z,e.pos.x,e.pos.z),a.y+.06);
    this.start=g.time.frame;
    e.checkpointPhase=phase;
    e.awaken();
    this.tells=[];
    g.events.on('fx:spawn',ev=>{
      if(ev.kind.startsWith('cantor_'))this.tells.push([g.time.frame-this.start,ev.kind]);
    });
    let cast=false;
    g.stage.update.push(dt=>{
      if(dt<=0 || !e.engaged)return;
      const n=g.time.frame-this.start;
      if(e.state==='fight' && c.lockTarget!==e)c.lockOn(e);
      const jump=e.attack==='hymn_ring' && (e.stage===1&&e.progress>1.5 || e.stage===2);
      const pull=e.attack==='choir_beam'&& e.stage===1 && e.progress>1.8 && !cast && c.lashHint==='Free arm';
      if(pull){this.tells.push([n,'cast']);cast=true;}
      if(close){
        const spin=e.silent&&!cast;
        if(spin){this.tells.push([n,'spin']);cast=true;}
        i.virtualPress('skill1',spin);
      }
      i.virtualPress('jump',!!jump);
      i.virtualMove(jump?.25:0,jump?.78:0);
      i.virtualPress('alt',!!pull);
    });
    await M.frames(4);
  },
  async take(f,M,A) {
    const g=A.g,e=this.cantor,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    return {clock:g.time.now,state:g.motor.state,hero:g.motor.pos,hp:g.rpg.hp,actor:e.pos,
      distance:Math.hypot(e.pos.x-g.motor.pos.x,e.pos.z-g.motor.pos.z),skill:g.combat.action?.id,
      phase:e.phase,action:e.attack,stage:e.stage,t:e.progress,counter:e.counter,chord:e.score.chord,
      baton:e.score.baton,arm:e.score.arm,chest:e.score.chest,open:e.open,hint:g.combat.lashHint,tells:this.tells};
  }
});

// The advancing edge and both grips are live. The fixed review lens is
// offset toward the courier's right so a thrust has depth in the frame.
MEDIA_SHOTS.push({
  id:'proof/blade',hour:'dawn',hud:false,
  sequence:['scimitar-5','scimitar-7','scimitar-8','scimitar-9','scimitar-11','scimitar-15','scimitar-24','daggers-3','daggers-4','daggers-5','daggers-6','daggers-9','daggers-15',
    'spear-6','spear-8','spear-9','spear-11','spear-15','spear-22','maul-17','maul-20','maul-21','maul-22','maul-23','maul-24','maul-25','maul-26','maul-30','maul-35','maul-52'],
  async setup(M,A) {
    A.level(15,false);
    A.place(4,230,0);
    await M.frames(6);
  },
  async take(key,M,A) {
    const [kit,beat]=key.split('-'),g=A.g,i=g.input,r=g.rpg;
    if(kit!==this.kit) {
      if(this.kit)await M.step(46);
      this.kit=kit;
      const id={scimitar:'scimitar_saltsteel',daggers:'daggers_sister',spear:'spear_reed',maul:'maul_dunebreaker'}[kit];
      r.addItem(id);r.equip(id);
      A.place(4,230,0);
      const p=g.motor.pos;
      M.cam({pos:[p.x+3.85,p.y+1.73,p.z-2.35],at:[p.x,p.y+(kit==='maul'?1.353:.94),p.z-1.15],fov:kit==='maul'?49:46});
      await M.step(27);
      this.start=g.time.frame;
      i.virtualPress('attack',true);
      await M.step(1);
      i.virtualPress('attack',false);
    }
    const n=Number(beat)-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const a=g.combat.action,m=g.scene.getObjectByName('Stroke • held edges');
    const v=g.motor.pos.clone();
    return {actor:g.motor.pos,id:a?.id,kit:g.combat.weaponClass,clock:a?.t,live:m?.visible,
      drawn:m?.visible?m.geometry.drawRange.count/3:0,
      tips:[g.playerRig.tipR,g.playerRig.tipL].map(p=>p.getWorldPosition(v).toArray())};
  }
});

// Equal camera and body. Compare the ground and the hands with one and
// four lit spires, including the exact hit and the fade after it.
for(const count of [1,4]) MEDIA_SHOTS.push({
  id:count===1?'play/chord':'play/refrain',hour:'golden',shake:true,keep:true,
  sequence:[16,25,36,45,51,53,55,58,62,68,74,85,105,130],
  async setup(M,A){
    const g=A.g,i=g.input;
    const flags=new URLSearchParams(location.search);
    if(flags.has('plainSignal')){
      g.render.post.bloomEnabled=false;
      g.ui.settings.flash=0;
    }
    duelKit(A,12);
    for(const id of ['spire_erg','spire_wormgrave','spire_glass','spire_redwall'].slice(0,count)){
      g.events.emit('world:spire',{id,lit:true});
    }
    g.rpg.unlockUltimate();
    const x=-222,z=139;
    A.place(x,z,0,g.terrain.heightAt(x,z)+.08);
    g.cam.snap(0,-.34);
    this.source=A.spawn('bonepicker',x+2,z-6,{yaw:Math.PI,level:12,rank:'rare'});
    this.start=g.time.frame;
    this.hits=[];
    g.events.on('combat:hit',e=>{if(e.attacker===g.player)this.hits.push([g.time.frame-this.start,e.amount]);});
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      if(flags.has('bowSignal'))i.virtualPress('swap',n===2||n===12);
      i.virtualPress('skill3',n===18);
    });
    await M.frames(4);
  },
  async take(f,M,A){
    const g=A.g,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const mesh=g.fx.chord.mesh;
    return {voice:g.rpg.spiresLit,stance:g.combat.stance,action:g.combat.action,player:g.motor.pos,hits:this.hits,
      hp:this.source.hp,visible:mesh.visible,tris:mesh.visible?mesh.geometry.drawRange.count/3:0,
      bloom:g.render.post.bloomEnabled,flash:g.ui.settings.flash};
  }
});

// Keep a whole reversing ring in frame by hopping away from the source at
// release. The dive fixture steps out of the pass before crossing the burn.
for(const indoors of [true,false]) MEDIA_SHOTS.push({
  id:indoors?'play/discord':'play/static',hour:indoors?'night':'golden',shake:true,keep:true,
  sequence:[25,58,78,94,105,116,128,140,152,164,176,188,200,212,233,260,298],
  async setup(M,A){
    const g=A.g,i=g.input;
    // Optional stress view for contact shapes with flash and bloom off.
    if(new URLSearchParams(location.search).has('plainSignal')){
      g.render.post.bloomEnabled=false;
      g.ui.settings.flash=0;
    }
    duelKit(A,12);
    if(indoors){
      const d=g.dungeon;
      if(!d.beginCantorMemory())throw Error('Chamber unavailable');
      d.state.spawned.stair=true;
    }
    const x=indoors?63.8:-222,z=indoors?136.9:139;
    const sx=indoors?59:-222,sz=indoors?136.9:126,y=indoors?-54:undefined;
    const yaw=A.face(x,z,sx,sz);
    A.place(x,z,yaw,indoors?y+.06:null);
    g.cam.snap(yaw,-.26);
    const e=this.source=A.spawn(indoors?'echo_discord':'kite_storm',sx,sz,{
      yaw:yaw+Math.PI,level:12,y,tag:indoors?'uc_stair':'media',rank:'rare',
    });
    this.start=g.time.frame;
    g.combat.lockOn(e);
    let launch=null;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const t=e.atkPh===2?e.atkT:-1;
      if(indoors){
        i.virtualMove(0,t>=0 && t<.94?-1:0);
        i.virtualPress('jump',t>.25 && t<.65);
      }else{
        const step=e.atkPh===1 && e.atkLocked || t>=0 && t<.26;
        if(t>.93 && launch===null)launch=g.time.now;
        const elapsed=launch===null?-1:g.time.now-launch,cross=elapsed>=0 && elapsed<1.32;
        i.virtualMove(step?1:cross?-Math.cos(g.cam.yaw):0,cross?Math.sin(g.cam.yaw):0);
        i.virtualPress('jump',cross && elapsed>.286 && elapsed<.84);
      }
    });
    await M.frames(4);
  },
  async take(f,M,A){
    const g=A.g,e=this.source,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const mesh=g.fx.groundShock.mesh;
    return {action:e.atk?.id,phase:e.atkPh,t:e.atkT,source:e.pos,player:g.motor.pos,
      hp:g.rpg.hp,state:g.motor.state,visible:mesh.visible,tris:mesh.geometry.drawRange.count/3,
      bloom:g.render.post.bloomEnabled,flash:g.ui.settings.flash};
  }
});

// Isolate the slivers at one contact, including their actual instancing.
MEDIA_SHOTS.push({
  id:'proof/strikeLight',hour:'dawn',sequence:['quiet','hit','arc','fall','gone','muted'],
  async setup(M,A){
    const g=A.g;
    A.place(14,232);
    const y=g.terrain.heightAt(5,226);
    M.cam({pos:[6.9,y+1.95,228.25],at:[5,y+1.3,226],fov:51});
    this.contact=()=>g.fx.sparks(5,y+1.3,226,26,4.1,2.3,.74,7);
    await M.frames(15);
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='muted')g.ui.settings.flash=0;
    if(key==='hit'||key==='muted')this.contact();
    await M.step(({quiet:2,hit:2,arc:3,fall:6,gone:17,muted:2})[key]);
    return {count:g.fx.glow.geo.instanceCount,flash:g.ui.settings.flash};
  }
});

// Real draw, full charge and release from the road. The second release
// uses the accessibility setting with flashes off. Keep the normal eye.
MEDIA_SHOTS.push({
  id:'play/singShot',hour:'dusk',keep:true,
  sequence:['draw','loose',1,2,4,6,10,13,19,'late','partial','muted','follow'],
  async setup(M,A) {
    const g=A.g;
    A.clear();
    duelKit(A,15);
    A.place(4,230,0);
    g.cam.snap(0,.26);
    g.combat.setStance('ranged',true);
    g.input.virtualPress('alt',true);
    this.shot=[];
    g.events.on('combat:shoot',e=>this.shot.push([g.time.frame,e.charged]));
    await M.frames(45);
    this.draw=async (n,start=false)=>{
      g.input.virtualPress('attack',true);
      if(start)await M.until(()=>g.combat.charge>=n,140);
      else for(let i=0;i<90&&g.combat.charge<n;i++)await M.step(1);
      if(g.combat.charge<n)throw Error('No draw');
    };
    await this.draw(1,true);
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='late'||key==='partial'||key==='muted'){
      await M.step(33);
      if(key==='muted')g.ui.settings.flash=0;
      await this.draw(key==='partial'?.39:1);
      if(key==='late')await M.step(21);
    }
    const latest=()=>g.fx.shots.filter(k=>k.on&&!k.hostile).sort((a,b)=>a.age-b.age)[0];
    if(key==='follow'){
      await M.step(5);
      const s=latest(),at=s.mesh.position;
      g.paused=true;
      const eye=at.clone().add(new g.THREE.Vector3(M.v==='p'?2.8:1.25,.45,.65));
      M.cam({pos:eye.toArray(),at:at.toArray(),fov:49});
      g.stage.late.push(()=>{g.scene.getObjectByName('courier-eye').visible=false;});
      await M.step(1);
    }else if(key!=='draw' && typeof key==='string') {
      g.input.virtualPress('attack',false);
      await M.step(1);
      this.start=g.time.frame;
    }else if(typeof key==='number'){
      const n=key-(g.time.frame-this.start);
      if(n>0)await M.step(n);
    }
    const s=latest(),p=s?.mesh.position.clone();
    const drawn=g.scene.getObjectByName('Courier • drawn')?.visible;
    if(key==='draw'&&!drawn)throw Error('Empty quiver on full draw');
    if(key==='loose'&&(!s?.on||drawn))throw Error('No handoff to flight');
    return {drawn,draw:g.combat.charge,shot:this.shot.map(s=>s.slice()),when:g.time.frame,
      kind:s?.kind,elapsed:s?.age,origin:g.cam.aimOrigin,eye:g.camera.position,center:p?.clone().project(g.camera),position:p,
      active:g.fx.rings.filter(r=>r.on).length,screen:g.ui.settings.flash,anim:g.combat.action?.anim};
  },
});

// Reconstruct the instants from the two played breaches. Keep the
// horizontal course and compare the observed look with an open angle.
// Freeze the limb at the original obstruction to isolate its recoil.
MEDIA_SHOTS.push({
  id:'proof/breach',hour:'golden',keep:true,
  sequence:['wrist','look-up','shoulder','look-out','chest','look-ahead'],
  async setup(M,A){
    const g=A.g,u=g.uzur;
    this.pass=await import('/test/breachArc.ts');
    A.place(5,-184);
    g.rpg.grantXp(999999);
    g.rpg.addItem('bow_banner');g.rpg.equip('bow_banner');
    g.combat.setStance('ranged',true);
    u.restore({state:'awake',broken:[],x:70,z:-157,yaw:1.86});
    u.startFight();
    await M.frames(4);
    g.singer.suspended=true;
    g.motor.setExternal(true);
    g.paused=true;
  },
  async take(key,M,A){
    const g=A.g,T=g.THREE,s=g.singer,m=g.motor,u=g.uzur;
    const i=Math.floor(this.sequence.indexOf(key)/2);
    const f=this.pass.arcs[i];
    if(!key.startsWith('look')){
      u.move=i===0?'plant':'slump';
      u.moveT=2;
      this.result=this.pass.arc(u,s,f,60);
      u.place();u.syncRig();
      m.pos.copy(this.result.feet);
      m.yaw=s.heading;
      g.stage.focus.copy(m.pos);
      g.cam.fpBlend=1;
      for(let j=0;j<20;j++)g.playerRig.update(1/60);
    }
    const {feet,ground,lead,gap}=this.result;
    const pitch=key.startsWith('look')?.12:f.pitch;
    const yaw=key.startsWith('look')?s.heading:f.yaw;
    const dir=new T.Vector3(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch));
    const eye=feet.clone().add(new T.Vector3(.1*dir.x,1.63,.1*dir.z));
    M.cam({pos:eye.toArray(),at:eye.clone().add(dir).toArray(),fov:M.v==='p'?66:48});
    await M.step(8);
    return {feet,ground,lead,gap,eye};
  },
});

// A full-weight recoil during the vent at +153.363 s. Hold the aim
// fixed at normal eye height in both views. Continue the unrecorded
// part of the tail along the tangent of the sixth segment.
MEDIA_SHOTS.push({
  id:'proof/vent',hour:'golden',keep:true,
  sequence:['closed','open','cross','lift'],
  async setup(M,A){
    const g=A.g,u=g.uzur;
    this.row=(await import('/test/saddle-vent.json')).default[3];
    const r=this.row;
    A.place(r.p[0],r.p[2]);
    g.rpg.grantXp(999999);
    g.rpg.addItem('bow_banner');g.rpg.equip('bow_banner');
    g.combat.setStance('ranged',true);
    u.restore({state:'awake',broken:u.cores.slice(0,4).map(c=>c.def.id),
      x:r.root[0],z:r.root[2],yaw:r.angles[1]});
    u.startFight();
    await M.frames(4);
    g.singer.suspended=true;
    g.motor.setExternal(true);
    u.phase=2;u.move=r.move;u.moveT=0;
    g.paused=true;
  },
  async take(key,M,A){
    const g=A.g,T=g.THREE,u=g.uzur,m=g.motor,s=g.singer,r=this.row;
    const lifted=key==='open'||key==='lift',side=key==='cross'||key==='lift';
    s.mode='riding';s.speed=r.speed;s.bank=r.bank;
    s.headPos.fromArray(r.head);
    s.segments.forEach(({pos,dir},i)=>{
      const last=s.segments[i-1];
      if(i<r.sections.length)pos.fromArray(r.sections[i]);
      else pos.copy(last.pos).addScaledVector(last.dir,-s.segLen);
      if(last)dir.subVectors(last.pos,pos).normalize();
    });
    s.segments[0].dir.copy(s.segments[1].dir);
    s.heading=Math.atan2(-s.segments[0].dir.x,-s.segments[0].dir.z);
    m.pos.fromArray(r.p);m.yaw=s.heading;
    g.stage.focus.copy(m.pos);
    [u.pitch,u.yaw,u.roll]=r.angles;
    u.root.fromArray(r.root);
    Object.assign(u.final,structuredClone(r.pose));
    if(lifted)u.final.armR[2]=.12;
    u.skel.applyPose(u.final);
    u.place();
    if(lifted){
      u.recoil.reset();
      u.recoil.weight[1]=1;
      u.recoil.solve(u.skel,u.final,m.pos,s.headPos,1/60);
      u.place();
    }
    u.syncCores();u.syncRig();
    g.cam.fpBlend=side?0:1;
    for(let j=0;j<15;j++)g.playerRig.update(1/60);
    const dir=new T.Vector3(0,0,-1).applyQuaternion(new T.Quaternion().fromArray(r.q));
    const eye=m.pos.clone().add(new T.Vector3(.1*dir.x,1.63,.1*dir.z));
    if(side){
      const from=m.pos.clone().add(new T.Vector3(-18,4,16));
      M.cam({pos:from.toArray(),at:m.pos.clone().add(new T.Vector3(3,2,3)).toArray(),fov:57});
    }else M.cam({pos:eye.toArray(),at:eye.clone().add(dir).toArray(),fov:M.v==='p'?66:r.fov});
    await M.step(5);
    return {t:r.t,feet:m.pos,elbow:u.skel.point('foreR',0,0,0,new T.Vector3()),eye,dir,lifted};
  },
});

// Same right-rib landing and eye from the desktop memory at +112.712 s.
// Compare the recorded wake to the turn under the moving weight, then look
// alongside the passing dorsal plates. Only the local pose is reconstructed.
MEDIA_SHOTS.push({
  id:'proof/underpass',hour:'golden',keep:true,
  sequence:['cross','landing','under','tail'],
  async setup(M,A){
    const g=A.g,u=g.uzur,s=g.singer;
    this.rows=(await import('/test/right-rib.json')).default;
    const r=this.rows[0];
    A.place(r.p.x,r.p.z);
    u.restore({state:'awake',broken:u.cores.filter(c=>c.index!==4).map(c=>c.def.id),
      x:r.root.x,z:r.root.z,yaw:r.angles[1]});
    u.startFight();
    await M.frames(3);
    g.paused=true;
    s.mode='boss';
    u.phase=2;
    u.move='slump';
    u.moveT=3.253;
  },
  async take(key,M,A){
    const g=A.g,T=g.THREE,u=g.uzur,s=g.singer,m=g.motor;
    const r=this.rows[key==='tail'?3:0];
    [u.pitch,u.yaw,u.roll]=r.angles;
    u.root.copy(r.root);Object.assign(u.final,r.pose);
    u.skel.applyPose(u.final);
    u.place();u.syncRig();
    u.shoulder.update(1/60);
    const b=u.shoulder.find('rib_r');
    m.plantFeet(new T.Vector3().copy(r.p),u.shoulder.normal,-.36);
    u.shoulder.update(1/60);
    for(let i=0;i<15;i++)g.playerRig.update(1/60);
    g.stage.focus.copy(m.pos);
    s.bank=r.bank;
    s.segments.forEach(({pos},i)=>pos.fromArray(r.loc[i]));
    s.headPos.copy(s.segments[0].pos);
    s.segments[0].dir.fromArray(r.head);
    s.underpass.reset();
    if(key!=='cross'){
      s.underpass.release();
      s.underpass.apply(s.segments,s.segLen,u.shoulder,true,1);
    }
    s.segments.forEach(({pos,dir},i)=>{if(i)dir.subVectors(s.segments[i-1].pos,pos).normalize();});
    const eye=new T.Vector3().copy(r.e);
    const dir=new T.Vector3(0,0,-1).applyQuaternion(new T.Quaternion().fromArray(r.q));
    if(key==='under'||key==='tail') {
      const from=b.centre.clone().add(new T.Vector3(-13,-3,-11));
      M.cam({pos:from.toArray(),at:b.centre.clone().add(new T.Vector3(0,-2,0)).toArray(),fov:53});
    }else M.cam({pos:eye.toArray(),at:eye.add(dir).toArray(),fov:r.f});
    await M.step(4);
    return {t:r.t,bed:b.centre,feet:m.pos,back:s.segments[10].pos,eye:g.camera.position};
  },
});

// Vertebrae, eye and aim from the live keyboard relay at
// +195.777, +211.306 and +229.485 s. Reconstruct the local skin only.
// The camera turns around the same eye to inspect the two edges of the crest.
MEDIA_SHOTS.push({
  id:'proof/saddleSight',hour:'golden',keep:true,
  sequence:['fold','rise','rim','open','bank','low','turn','lean','lip','up','chase'],
  poses:[
    {eye:[45.545,8.826,-112.29],aim:[-0.945,-0.139,-0.295],feet:[45.639,6.413,-112.261],bank:-0.039,
      spine:[[46.38,-4.43,-111.95],[45.09,-1.47,-112.76],[43.79,1.5,-113.57],[42.48,4.46,-114.36],[41.16,7.42,-115.13],[39.83,10.38,-115.89],[38.42,13.3,-116.67],[36.75,16.03,-117.58],[34.62,18.34,-118.68],[31.88,19.5,-120.05],[28.91,19.09,-121.48],[26.11,17.84,-122.78],[23.59,16.01,-123.96],[21.35,13.79,-125.02],[19.32,11.34,-126.01],[17.45,8.75,-126.95],[15.71,6.05,-127.85],[14.09,3.27,-128.73],[12.56,0.44,-129.58],[11.0,-2.15,-130.46],[9.05,-3.94,-131.6],[6.36,-4.9,-133.2],[3.56,-5.03,-134.91],[0.79,-4.38,-136.62],[-1.94,-3.59,-138.36],[-4.66,-2.93,-140.17],[-7.39,-2.69,-142.07],[-10.06,-3.05,-144.02]]},
    {eye:[58.97,4.724,-1.784],aim:[-0.334,-0.139,-0.932],feet:[59.003,2.63,-1.691],bank:0.124,
      spine:[[59.96,-8.1,1.41],[59.11,-5.33,-0.24],[58.29,-2.72,-2.14],[57.5,-0.35,-4.35],[56.81,1.57,-6.97],[56.3,2.66,-10.06],[56.09,2.43,-13.35],[56.22,1.09,-16.39],[56.57,-0.94,-19.0],[57.06,-3.36,-21.23],[57.67,-5.58,-23.23],[58.82,-7.05,-25.87],[60.69,-7.77,-28.6],[63.02,-8.14,-30.95],[65.66,-8.26,-32.97],[68.39,-8.21,-34.89],[70.98,-8.19,-36.98],[73.34,-8.16,-39.33],[75.53,-8.13,-41.85],[77.56,-8.13,-44.49],[79.21,-8.14,-47.38],[80.42,-8.15,-50.48],[81.18,-8.18,-53.72],[81.48,-8.23,-57.04],[81.36,-8.3,-60.37],[80.85,-8.4,-63.66],[80.06,-8.55,-66.9],[79.07,-8.78,-70.07]]},
    {eye:[33.424,-1.07,-119.363],aim:[-0.77,-0.139,-0.622],feet:[33.501,-2.5,-119.3],bank:0.031,
      spine:[[25.48,-3.28,-126.55],[27.86,-4.38,-124.49],[30.22,-5.48,-122.41],[32.57,-6.54,-120.3],[34.95,-7.52,-118.18],[37.36,-8.32,-116.02],[39.81,-8.79,-113.82],[42.29,-8.88,-111.59],[44.76,-8.79,-109.36],[47.23,-8.65,-107.12],[49.68,-8.48,-104.87],[52.12,-8.29,-102.61],[54.55,-8.1,-100.33],[56.95,-7.93,-98.03],[59.32,-7.81,-95.68],[61.63,-7.72,-93.28],[63.86,-7.65,-90.8],[66.01,-7.6,-88.26],[68.16,-7.56,-85.71],[70.35,-7.52,-83.2],[72.5,-7.48,-80.65],[74.58,-7.45,-78.05],[76.67,-7.43,-75.45],[78.73,-7.42,-72.83],[80.8,-7.39,-70.22],[82.66,-7.34,-67.45],[84.33,-7.28,-64.57],[85.87,-7.21,-61.62]]},
  ],
  async setup(M,A){
    const g=A.g;
    A.place(45,-112);
    g.rpg.grantXp(999999);
    g.rpg.addItem('bow_horn');g.rpg.equip('bow_horn');
    g.combat.setStance('ranged',true);
    await M.frames(24);
    g.singer.suspended=true;
    g.motor.setExternal(true);
    g.singer.mode='riding';
  },
  async take(key,M,A){
    const g=A.g,T=g.THREE,s=g.singer;
    const [k,turn,pitch]=({
      fold:[0,0,0],rise:[0,0,.49],rim:[0,.57,.55],open:[0,.95,.49],
      bank:[1,0,0],low:[1,0,.18],turn:[1,.37,.36],lean:[1,.64,.43],
      lip:[2,0,0],up:[2,0,.56],chase:[2,0,.2],
    })[key];
    const {eye,aim,feet,bank,spine}=this.poses[k];
    const from=new T.Vector3(...eye),dir=new T.Vector3(...aim).normalize();
    const side=new T.Vector3().crossVectors(dir,new T.Vector3(0,1,0)).normalize();
    dir.applyAxisAngle(side,pitch).applyAxisAngle(new T.Vector3(0,1,0),turn);
    s.segments.forEach(({pos,dir},i)=>{
      const prev=s.segments[i-1];
      pos.fromArray(spine[i]);
      if(i)dir.subVectors(prev.pos,pos).normalize();
    });
    s.segments[0].dir.copy(s.segments[1].dir);
    s.headPos.copy(s.segments[0].pos);
    s.bank=bank;
    s.speed=16;
    s.heading=Math.atan2(-s.segments[0].dir.x,-s.segments[0].dir.z);
    g.motor.pos.fromArray(feet);
    const chase=key==='chase';
    if(chase){
      from.addScaledVector(dir,-22);from.y+=11;
      dir.fromArray(eye).sub(from).normalize();
      g.combat.setStance('melee',true);
    }
    g.cam.fpBlend=chase?0:1;
    M.cam({pos:from.toArray(),at:from.clone().add(dir).toArray(),fov:M.v==='p'?66:48});
    await M.step(26);
    const body=g.scene.getObjectByName('singer');
    const ray=new T.Raycaster(from,dir,0,30);
    const hits=ray.intersectObjects([body],false).map(h=>h.distance);
    const reach=new T.Vector3().crossVectors(dir,new T.Vector3(0,1,0)).normalize();
    const probes=[.36,1.5,3,6,9,12,15,22].map(height=>[-.5,0,.5].map(side=>{
      ray.ray.origin.copy(from).addScaledVector(reach,side);
      ray.ray.origin.y+=height;
      return +(ray.intersectObjects([body],false)[0]?.distance??30).toFixed(2);
    }));
    return {feet:g.motor.pos,fp:g.cam.fpBlend,eye:g.camera.position,hits,probes,stance:g.combat.stance};
  },
});

// Follow one embedded joint from the same angles at two scales.
// Damage and the lens are staged. Exposure, position and break are live.
MEDIA_SHOTS.push({
  id:'proof/mineral',hour:'golden',
  sequence:['opening','far','far-rock','joint','joint-rock','matte','strike','scar','muted','break','part','tumble','fall','spent','shut','rib','heart','heart-rock'],
  async setup(M,A){
    const g=A.g,u=g.uzur,T=g.THREE;
    g.rpg.grantXp(999999);
    A.place(-75,-81,0);
    this.restore=n=>{
      u.restore({state:'awake',broken:u.cores.slice(0,n).map(c=>c.def.id),x:-25,z:-137,yaw:Math.PI/2});
      u.startFight();
    };
    this.restore(0);
    this.look=(i,d,x,y)=>{
      const m=g.sleeperRig.cores[i].mesh, at=u.cores[i].center;
      const eye=new T.Vector3(x,y,-1).normalize().multiplyScalar(d*(M.v==='p'?1.47:1))
        .applyQuaternion(m.getWorldQuaternion(new T.Quaternion())).add(at);
      eye.y=Math.max(g.terrain.heightAt(eye.x,eye.z)+.85,eye.y);
      M.cam({pos:eye.toArray(),at:at.toArray(),fov:M.v==='p'?56:45});
    };
    if(!await M.until(()=>u.cores[0].exposed,100))throw Error('No exposed knuckle');
    await M.step(3);
  },
  async take(key,M,A){
    const g=A.g,u=g.uzur,i=key==='shut'?4:['heart','heart-rock','rib'].includes(key)?5:0;
    const c=u.cores[i],m=g.sleeperRig.cores[i].mesh;
    const hit=k=>c.takeDamage({attacker:g.player,kind:'pierce',amount:Math.round(c.maxHp*k),zone:'core'});
    if(key==='far')await M.step(48);
    if(key==='matte'){this.bloom=g.render.post.bloomEnabled;g.render.post.bloomEnabled=false;}
    if(key==='strike'){g.render.post.bloomEnabled=this.bloom;hit(.42);await M.step(2);}
    if(key==='scar')await M.step(20);
    if(key==='muted'){this.flash=g.ui.settings.flash;g.ui.settings.flash=0;hit(.11);await M.step(2);}
    if(key==='break'){g.ui.settings.flash=this.flash;await M.step(12);hit(2);await M.step(3);}
    if(key==='part')await M.step(4);
    if(key==='tumble')await M.step(8);
    if(key==='fall')await M.step(10);
    if(key==='spent')await M.step(131);
    if(key==='rib'){
      this.restore(5);
      await M.step(443);
      if(!c.exposed)throw Error('No rib opening');
    }
    if(key==='rib'){
      const bed=u.shoulder.find('rib_l'), eye=bed.centre.clone(); eye.y+=1.6;
      M.cam({pos:eye.toArray(),at:c.center.toArray(),fov:48});
    }else if(i>=4)this.look(i,27,i===4?-.21:.21,-.12);
    else if(key.startsWith('far'))this.look(i,99,-.35,-.11);
    else this.look(i,22,-.41,.12);
    const hide=key.endsWith('-rock'),original=m.children.map(part=>part.visible);
    if(hide)for(const part of m.children)part.visible=false;
    g.paused=true;
    await M.step(2);
    g.paused=false;
    if(hide)m.children.forEach((part,index)=>part.visible=original[index]);
    return {centre:c.center.toArray(),time:g.time.now,id:c.def.id,move:u.move,hp:c.hp,open:c.exposed,broken:c.broken,
      bloom:g.render.post.bloomEnabled,flash:g.ui.settings.flash};
  }
});

// Count courier pixels twice from the same camera, with and without
// the Singer. Measure just the skinned body, excluding gear, particles
// and loose cloth. This separates apparent size from occlusion.
async function crestMask(g,back){
  return silhouette(g,g.playerRig.body.mesh,back);
}

async function silhouette(g,rider,back,posed=false){
  const T=g.THREE,renderer=g.renderer;
  const sample=structuredClone(window.__sample);
  const w=innerWidth*2,h=innerHeight*2;
  const rt=new T.WebGLRenderTarget(w,h);
  const oldTarget=renderer.getRenderTarget(),oldShadow=renderer.shadowMap.enabled;
  const oldCamera=g.camera.layers.mask,oldBackground=g.scene.background;
  const clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha(),auto=renderer.autoClear;
  const objects=[rider,back],masks=objects.map(o=>o.layers.mask);
  const materials=objects.map(o=>o.material);
  // The colossus and its gems move on the GPU. Keep both vertex shaders
  // and their live palettes when drawing the two masks.
  const colors=materials.map((m,i)=>posed?new T.ShaderMaterial({
    vertexShader:m.vertexShader,defines:m.defines,uniforms:m.uniforms,side:m.side,
    fragmentShader:'void main(){gl_FragColor=vec4('+ (i?'0.':'1.') +');}',
  }):new T.MeshBasicMaterial({color:i?0:0xffffff,fog:false,toneMapped:false}));
  const pass=()=>{
    renderer.setRenderTarget(rt);
    renderer.render(g.scene,g.camera);
    return renderer.readRenderTargetPixelsAsync(rt,0,0,w,h,new Uint8Array(w*h*4));
  };
  let alone,both;
  try {
    renderer.shadowMap.enabled=false;
    renderer.setClearColor(0,0);
    renderer.autoClear=true;
    g.scene.background=null;
    g.camera.layers.set(27);
    rider.layers.set(27);
    rider.material=colors[0];
    alone=pass();
    back.layers.set(27);
    back.material=colors[1];
    both=pass();
  } finally {
    window.__sample=sample;
    objects.forEach((o,i)=>{o.layers.mask=masks[i];o.material=materials[i];});
    g.scene.background=oldBackground;
    g.camera.layers.mask=oldCamera;
    renderer.setRenderTarget(oldTarget);
    renderer.setClearColor(clear,alpha);
    renderer.shadowMap.enabled=oldShadow;
    renderer.autoClear=auto;
  }
  const extent=bytes=>{
    let n=0,y0=h,y1=-1;
    for(let i=0;i<bytes.length;i+=4)if(bytes[i]>127){
      const y=Math.floor(i/(w*4));
      n++;
      y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
    let centre=0;
    for(let y=h/2-10;y<h/2+10;y++)for(let x=w/2-10;x<w/2+10;x++)if(bytes[4*(y*w+x)]>127)centre++;
    return {area:n/4,height:n?(1+y1-y0)/2:0,centre:centre/400};
  };
  try {
    const total=extent(await alone),visible=extent(await both);
    if(!total.area)throw Error('Subject absent in measuring pass');
    return {total,visible,fraction:visible.area/total.area};
  } finally {
    rt.dispose();
    colors.forEach(c=>c.dispose());
  }
}

// A recorded fourth-gate approach, including the steep descent while the
// plated back is still above the rider. Keep the game's own follow camera.
MEDIA_SHOTS.push({
  id:'proof/crest',hour:'golden',story:'main_05_undertow:ride',keep:true,
  sequence:[61,145,190,214,232,255,278,305,339,363,397,426,473],
  async setup(M,A){
    const g=A.g,S=g.singer;
    await MEDIA_SHOTS.find(v=>v.id==='proof/undertow').setup.call(this,M,A);
    for(let i=0;i<30&&!S.riding;i++)await M.frames(12);
    if(!S.riding)throw Error('No saddle on the approach to the fourth gate');
    S.placeHead(-39.9,201.4,-2.014,false);
    S.speed=15;
    S.rideBreachT=.52;
    g.cam.snap(-2.014,-.46);
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      if(dt<=0||!S.riding)return;
      const angle=Math.atan2(S.headPos.x-26,S.headPos.z-163)-g.cam.yaw;
      g.input.virtualMove(-Math.sin(angle),Math.cos(angle));
    });
  },
  async take(key,M,A){
    const g=A.g;
    await M.step(Math.max(0,key+this.start-g.time.frame));
    const p=g.motor.pos,eye=g.camera.position;
    const S=g.singer, T=g.THREE;
    const body=g.scene.getObjectByName('singer');
    const h=p.clone();h.y+=1.3;
    const ray=new T.Raycaster(eye,h.clone().sub(eye).normalize(),0,h.distanceTo(eye));
    return {seat:p,head:S.headPos,eye,heading:S.heading,aim:g.cam.aimDir,rider:await crestMask(g,body),
      hit:ray.intersectObjects([body],false)[0]?.point,screen:h.project(g.camera)};
  },
});

// Free look from the road. At 60 Hz the exposed upper fault comes into
// profile just left of the summit on frame 200, before the first piece sinks.
for(const [id,x,z,pitch] of [
  ['proof/slabs',-71,-64,.314],['proof/slabs-low',76,-118,.683],['proof/slabs-side',-10,-215,.426],
]) MEDIA_SHOTS.push({
  id,hour:'golden',shake:true,keep:true,
  sequence:id==='proof/slabs'?[63,107,142,169,189,200,213,229,244,257,285,320,350,405]:[133,185,200,244,275,311],
  async setup(M,A){
    const g=A.g;
    A.place(x,z);
    g.cam.snap(Math.atan2(x-138,z+178),pitch);
    await M.frames(14);
    this.start=g.time.frame;
    g.uzur.wake();
    await M.frames(2);
  },
  async take(f,M,A){
    const g=A.g,s=g.sleeperRig;
    const n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    return {seconds:g.uzur.stateT,remaining:s.shell.filter(c=>!c.gone).length,hero:g.motor.pos,
      exterior:s.shell.reduce((n,c)=>n+c.mesh.geometry.index.count/3,0),
      interior:s.shell.reduce((n,c)=>n+c.inside.geometry.index.count/3,0),
      range:s.stone[1].mesh.geometry.drawRange};
  },
});

MEDIA_SHOTS.push({
  id:'proof/contact', hour:'dawn', story:'main_01_dead_air:imra',
  sequence:['heel','right','walk','trail','bank','uphill','downhill'],
  async setup(M,A) {
    A.place(4,230,A.face(4,230,10,205));
    M.cam({yaw:A.g.motor.yaw,pitch:-.1});
    await M.secs(1.5);
  },
  async take(key,M,A) {
    const g=A.g, p=g.motor.pos;
    function lens(x,z,h,y=.1,fov=46) {
      const a=p.x+x,b=p.z+z;
      M.cam({pos:[a,Math.max(g.terrain.heightAt(a,b)+.17,p.y+h),b],at:[p.x,p.y+y,p.z],fov});
    }
    if(key==='heel') lens(-.29,1,.22,.17,38);
    if(key==='right') lens(1.32,.35,.33,.2,33);
    if(key==='walk') {
      A.stick({x:0,y:1});
      await M.step(56);
      A.stick(null);
      lens(2,3,2,.3,55);
    }
    if(key==='trail') { await M.step(48); lens(-.4,.3,4.3,-.14,60); }
    if(key==='bank'||key==='uphill'||key==='downhill'){
      const yaw=key==='bank'?0:key==='uphill'?Math.PI/2:-Math.PI/2;
      A.place(-128,146,yaw);
      await M.step(56);
      lens(-.33,1.3,.38,.22);
    }
    await M.step(2);
    return boots(g);
  }
});

// Courier fittings at the actual dawn wreck. Extra close lenses show surfaces
// that the inventory and ordinary behind-the-player camera can hide.
MEDIA_SHOTS.push({
  id:'proof/courier', hour:'dawn', story:'main_01_dead_air:imra',
  sequence:['head','sun','shade','turn','hood','sleeves','hands','belt','boots','back','stride','recover'],
  async setup(M,A) {
    const g=A.g;
    A.place(4,230,0);
    A.clear();
    this.lens=(a,d,y,f=40,tx=0,ty=y,dip=0)=>{
      const p=g.playerRig.group.position;
      M.cam({pos:[p.x+tx+Math.sin(a)*d,p.y+y+dip,p.z-Math.cos(a)*d],
        at:[p.x+tx,p.y+ty,p.z],fov:f});
    };
    await M.step(54);
    this.lens(.22,3.3,1.2,35,0,.95);
    await M.step(2);
  },
  async take(key,M,A) {
    const g=A.g;
    switch (key) {
      case 'head': this.lens(0,.86,1.698,29); break;
      case 'sun': this.lens(.65,.81,1.69,30,0,1.68,.035); break;
      case 'shade':this.lens(-.62,.82,1.68,34); break;
      case 'turn': this.lens(1.48,.71,1.688,36); break;
      case 'hood': this.lens(2.65,1,1.631,36); break;
      case 'sleeves':this.lens(1.01,1.39,1.26,39); break;
      case 'hands':this.lens(.72,.64,.91,32,.27,.91,.04); break;
      case 'belt':this.lens(-.1,.94,.93,40); break;
      case 'boots':this.lens(-1.1,1.06,.20,34,0,.23,.087); break;
      case 'back':this.lens(2.96,2.95,1.17,40,0,1); break;
      case 'stride':
        A.stick({x:0,y:1});
        await M.step(32);
        this.lens(2.09,3.4,1.1,40,0,.9);
        break;
      case 'recover':
        A.stick(null);
        await M.step(42);
        this.lens(3.44,3.15,1.16,41,0,.92);
    }
    await M.step(1);
    return {...boots(g),triangles:g.playerRig.body.mesh.geometry.index.count/3};
  }
});

// The old seventh vertebra filled a close fight at +360.53 s.
// The opening two ground positions come from the desktop journey.
// The other angles inspect the rib tips, jaws, shelter and far skyline.
MEDIA_SHOTS.push({
  id:'proof/wormgrave',hour:'golden',keep:true,
  sequence:['picker','marrow','seam','avenue','rim','jaw','palate','hull','grave'],
  async setup(M,A){
    const g=A.g;
    A.story('main_04_bones:barbs');
    A.place(-149.35,-151.43,8.62);
    M.cam({yaw:8.62,pitch:-.24});
    g.combat.setStance('melee',true);
    this.guard=A.spawn('bonepicker',-152,-149.14,{level:5,yaw:-.83,aggro:false});
    await M.frames(3);
  },
  async take(key,M,A){
    const g=A.g,port=M.v==='p';
    const h=(x,z,up)=>[x,g.terrain.heightAt(x,z)+up,z];
    const spots={
      seam:[h(-147.6,-152.3,1.75),h(-150,-150,.26),port?55:40],
      avenue:[h(-164.6,-171.5,2.6),h(-136,-130,9),port?78:52],
      rim:[[-104.53,35.8,-196.54],h(-154,-158,6),port?51:34],
      jaw:[h(-160,-178,5),h(-182,-172,5),port?62:53],
      palate:[h(-182,-175,2.2),h(-179,-165,7),port?84:64],
      hull:[h(-67,-112,2.55),h(-52,-112,3.3),port?72:54],
      grave:[h(-135,-194,26),h(-158,-156,7),port?70:49],
    };
    if(key==='marrow'){
      A.place(-154.47,-154.06,A.face(-154.47,-154.06,-128,-118));
      M.cam({yaw:A.face(-154.47,-154.06,-128,-118),pitch:.026});
    }else if(spots[key]){
      const [pos,at,fov]=spots[key];
      M.cam({pos,at,fov});
    }
    await M.step(key==='marrow'?19:6);
    return {p:g.motor.pos,guard:this.guard?.pos,stance:g.combat.stance};
  },
});

// The directional change on the old southeast approach was less
// than a second before the player ran past the save at full speed.
MEDIA_SHOTS.push({
  id:'proof/wayfarer',hour:'golden',keep:true,
  sequence:['rise','crest','prompt','skin','spire'],
  async setup(M,A){
    A.story('main_03_first_voice:spire_fight');
    A.place(-138,150,A.face(-138,150,-149.4,160.2));
    await M.frames(9);
  },
  async take(key,M,A){
    const g=A.g,fire=g.interact.get('rest_erg_runout');
    const [x,z]=({rise:[-138,150],crest:[-144.5,155.8],prompt:[-149.15,158.35],
      skin:[-149.15,158.35],spire:[-149.4,160.2]})[key];
    const yaw=A.face(x,z,-153,163);
    A.place(x,z,yaw);
    if(key==='skin'){
      M.cam({pos:[fire.x-.53,fire.gy+.88,fire.z-3.24],
        at:[fire.x-1.19,fire.gy+.76,fire.z-.22],fov:M.v==='p'?59:48});
    }else M.cam({yaw,pitch:key==='prompt'?-.27:-.12});
    await M.step(22);
    const reached=g.worldState.ergRestReached,canRest=fire.enabled();
    if(key==='prompt'&&(!reached||!canRest))throw Error('Out of reach at the water flag');
    if(key==='rise'&&(reached||canRest))throw Error('Early rest below the ridge');
    return {reached,canRest,pos:g.motor.pos,fire:[fire.x,fire.gy,fire.z]};
  },
});

// The first frame at the western lip of the Roost stopped rendering
// during the portrait campaign. Trigger the public event here, look
// into its clearing, then let the flock turn with the game clock.
MEDIA_SHOTS.push({
  id:'proof/migration',hour:'golden',keep:true,
  sequence:['lip','clearing','turn','wing','shadow'],
  async setup(M,A){
    const g=A.g;
    A.story('main_04_bones:barbs');
    A.place(-104.618,-196.497,1.818,33.88);
    M.cam({yaw:1.818,pitch:-.14});
    await M.frames(3);
    g.happenings.enabled=true;
    if(!g.happenings.trigger('kite_migration'))throw Error('No clearing from the Roost');
    this.flock=g.scene.getObjectByName('Migrating carrion kites');
  },
  async take(key,M,A){
    const g=A.g,T=g.THREE;
    const active=g.happenings.active;
    if(active?.id!=='kite_migration')throw Error('Migration ended at '+key);
    const {x,z}=active.site,y=g.terrain.heightAt(x,z);
    if(key==='clearing'||key==='turn'){
      M.cam({pos:[x+45,y+12,z-12],at:[x,y+23,z],fov:M.v==='p'?63:38});
    }else if(key==='wing'||key==='shadow'){
      const m=new T.Matrix4(),pos=new T.Vector3();
      this.flock.children[key==='wing'?0:1].getMatrixAt(0,m);
      pos.setFromMatrixPosition(m);
      const offset=key==='wing'?new T.Vector3(4,1.3,1):new T.Vector3(2,6,-3);
      M.cam({pos:offset.add(pos).toArray(),at:pos.toArray(),fov:M.v==='p'?54:32});
    }
    await M.step(key==='turn'?117:3);
    if(!this.flock.visible)throw Error('No advance flock');
    return {frame:g.time.frame,elapsed:active.elapsed,site:active.site,parts:this.flock.children.map(c=>c.count)};
  },
});

// Isolate the real wagon, actor transforms and event reactions without
// setting the boss awake. The crossing uses its saved approach coordinates.
MEDIA_SHOTS.push({
  id:'proof/string', hour:'dawn',
  sequence:['team','axle','lead','release','shelter','road','wreck'],
  async setup(M,A) {
    const g=A.g;
    A.story('main_04_bones');
    A.place(24,141);
    g.happenings.enabled=true;
    if(!g.happenings.trigger('caravan_attack',{x:19,z:133}))throw Error('missing wagon event');
    await M.step(40);
    this.look=(px,py,pz,tx=0,ty=1,tz=0,fov=41)=>{
      const {x,z,tx:dx,tz:dz}=g.caravans.wagon.wheel;
      const y=g.terrain.heightAt(x,z);
      const at=(u,y,v)=>[x-dz*u+dx*v,y,z+dx*u+dz*v];
      M.cam({pos:at(px,y+py,pz),at:at(tx,y+ty,tz),fov});
    };
    this.look(6.5,2.7,6.6,0,1.17,1.73,39);
    await M.step(2);
  },
  async take(key,M,A) {
    const g=A.g, h=g.happenings;
    if(key==='team') this.look(-8,6,7,0,1,1,51);
    if(key==='axle')this.look(-3.95,1,.65,-1,.93,-.32,46);
    if(key==='lead')this.look(4.5,1.9,4,.86,1.2,4.38,47);
    if(key==='release'){
      h.caravan.stage='defend';
      h.caravan.cutTrace();
      this.look(4.5,1.9,4,.86,1.2,4.38,47);
    }
    if(key==='shelter') {
      g.quests.fail(h.active.questId);
      A.place(-15,-79);
      h.intercept={position:{x:-22,z:-86},site:{x:-22,z:-86},seconds:33,status:'moving',heading:Math.atan2(9,17),sheltered:false};
      await M.step(20);
      h.intercept.status='saved';h.intercept.sheltered=true;
      g.events.emit('story:cue',{id:'caravan_intercept_saved'});
      await M.step(85);
      this.look(6,2.4,7,0,1,2,48);
    }
    if(key==='road') {
      await M.step(240);
      this.look(-9,4,8,0,1,1,47);
    }
    if(key==='wreck') {
      h.intercept=null;
      A.place(24,141);
      const y=g.terrain.heightAt(19,133);
      M.cam({pos:[25,y+3,137],at:[19,y+.9,133],fov:44});
      await M.step(35);
    }
    await M.step(2);
    const c=g.caravans.list.find(c=>!!c.escort);
    const w=c?.escort;
    return {wheel:w?.wheel,roll:w?.distance,tucked:w?.shelter,lead:c?.members[0].actor?.pos,
      taken:c?.members.filter(m=>m.actor?.sitting).length,marks:h.aftermath.map(m=>m.outcome)};
  }
});

// Expression strip on a stopped actor. Run the actual animator with the
// conversation drive, including a blink between words.
MEDIA_SHOTS.push({
  id:'proof/attention',hour:'dawn',story:'main_01_dead_air:imra',
  sequence:['meet','dart','turn','blink','open','answer','rest'],
  async setup(M,A) {
    const g=A.g;
    A.place(4,230,0);
    A.clear();
    await M.step(16);
    g.paused=true;
    const rig=g.playerRig, p=rig.group.position;
    rig.anim.time=0;
    rig.anim.idleSeed=0;
    this.f=0;
    M.cam({pos:[p.x+.031,p.y+1.65,p.z-.87],at:[p.x,p.y+1.667,p.z],fov:M.v==='p'?36:21});
    await M.step(2);
  },
  async take(key,M,A) {
    const rig=A.g.playerRig;
    const end=({meet:63,dart:65,turn:124,blink:142,open:148,answer:167,rest:216})[key];
    for(;this.f<end;this.f++) {
      const talking=this.f>71&&this.f<179;
      rig.anim.update(1/60,{...rig.drive,action:talking?'n_talk':null,actionT:this.f/60,
        lookYaw:this.f<63||this.f>179?0:.56,lookPitch:talking?-.1:0});
    }
    await M.step(1);
    const b=rig.body.bones;
    return {lid:b.lidL.scale.y,iris:b.irisL.position.x,jaw:b.jaw.rotation.x,yaw:b.head.rotation.y};
  }
});

// Resume an actual ending checkpoint. Keep the game's camera, including its
// entry blend, and follow contact against the live crown rather than the root.
MEDIA_SHOTS.push({
  id:'proof/heart',hour:'golden',shake:true,keep:true,
  sequence:[18,32,48,62,72,76,84,110,147,184,208,238,290,354],
  async setup(M,A) {
    const g=A.g,u=g.uzur;
    this.start=g.time.frame;
    u.restore({state:'dead',broken:u.cores.map(c=>c.def.id),x:-25,z:-137,yaw:Math.PI/2,finish:{beat:'heart',t:0}});
    await M.frames(4);
  },
  async take(beat,M,A) {
    const g=A.g,u=g.uzur,rig=g.playerRig;
    const n=beat-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const r=u.ritual, b=rig.body.bones;
    const hand=rig.handR.getWorldPosition(r.palm.clone());
    const up=u.supportNormal;
    const local=p=>rig.group.worldToLocal(p.clone()).toArray();
    const point=k=>b[k].getWorldPosition(hand.clone());
    const pivots=['footL','footR','shinL','shinR','hips','chest','head','armR','foreR','handR'];
    return {state:u.state,t:u.stateT,feet:r.feet,socket:local(r.palm),up:local(up.clone().add(r.feet)),
      palm:local(hand),gap:r.palm.distanceTo(hand),screen:hand.clone().project(g.camera).toArray(),
      joints:Object.fromEntries(pivots.map(k=>[k,local(point(k))]))};
  }
});

// Follow each hand in situ on the third-person body. The bow's normal game
// view is first person. Here an external lens observes the posed actor.
MEDIA_SHOTS.push({
  id:'proof/grip',hour:'dawn',level:6,
  sequence:['open','side','closed','inside','bow','lowered'],
  async setup(M,A){
    const {rpg:r,playerRig:rig,combat:c}=A.g;
    A.place(4,230,0);
    for(const id of ['scimitar_saltsteel','bow_horn']){
      r.addItem(id);
      r.equip(id);
    }
    c.setStance('none',true);
    this.lens=(left,dx,dz,dy=0)=>{
      const p=(left?rig.handL:rig.handR).getWorldPosition(rig.group.position.clone());
      M.cam({pos:[p.x+dx,p.y+dy,p.z+dz],at:[p.x,p.y-.015,p.z],fov:31});
    };
    await M.step(54);
    this.lens(false,.47,-.22);
    await M.step(3);
  },
  async take(key,M,A){
    const {combat:c,playerRig:rig}=A.g;
    let left=false;
    if(key==='closed'||key==='bow'||key==='lowered') {
      c.setStance(key==='closed'?'melee':key==='bow'?'ranged':'none',true);
      await M.step(48);
    }
    if(key==='open') this.lens(false,.47,-.17,.06);
    if(key==='side') this.lens(false,.18,-.58,-.03);
    if(key==='closed') this.lens(false,.49,-.24,-.03);
    if(key==='inside')this.lens(false,.06,.5,-.08);
    if(key==='bow') { this.lens(true,-.53,-.24,-.04); left=true; }
    if(key==='lowered')this.lens(true,-.53,.28,-.1);
    await M.step(2);
    return {stance:c.stance,weapon:c.weaponClass,fp:A.g.cam.fpBlend,
      grip:(left?rig.body.bones.knuckleL:rig.body.bones.knuckleR).rotation.z};
  }
});

// Compare the dry, sanded, submerged and wet versions from the same lens.
// The locations are staged. No garment state is edited.
MEDIA_SHOTS.push({
  id:'proof/wear',hour:'dawn',
  sequence:['fresh','dust','pool','washed','other','damp'],
  async setup(M,A) {
    A.place(4,230,0);
    await M.frames(30);
    this.lens=()=>{
      const p=A.g.motor.pos;
      const h=A.g.playerRig.wear.state.w;
      if(h>.02) M.cam({pos:[p.x-1.73,p.y+h+1.28,p.z+1.94],at:[p.x,p.y+h+.43,p.z],fov:47});
      else M.cam({pos:[p.x+.74,p.y+.39,p.z+.87],at:[p.x,p.y+.39,p.z],fov:53});
    };
    this.lens();
  },
  async take(key,M,A) {
    const g=A.g;
    if(key==='dust'){
      M.cam({yaw:0,pitch:-.22});
      A.place(52,215,0);
      A.stick({x:0,y:1});
      await M.step(284);
      A.stick(null);
    }
    if(key==='other')A.place(212,-54,0);
    if(key==='pool'){
      // Pick the margin from the loaded terrain.
      let best=Infinity, x=-22,z=20;
      for(let i=15;i<47;i++) {
        const h=g.terrain.heightAt(-22+i*.2,20);
        if(Math.abs(-14.8-h)<best){best=Math.abs(-14.8-h); x=-22+i*.2;}
      }
      A.place(x,z,0);
    }
    if(['dust','damp','washed'].includes(key))A.place(4,230,0);
    await M.step(33);
    this.lens();
    await M.step(2);
    return {wear:g.playerRig.wear.state.toArray(),hero:g.motor.pos,surface:g.motor.surface};
  }
});

// Repeat the unassisted steep grapple view from under a raised arm.
// Restore and initial placement are staged. Use the real third-person camera.
for(const phase of [2,3])MEDIA_SHOTS.push({
  id:'proof/'+(phase===2?'rib':'elbow'),hour:'golden',keep:true,
  sequence:['pitch','throw','fly','cross','arrive','land','stand'],
  async setup(M,A){
    const g=A.g,u=g.uzur,s=this.side??(phase===2?-1:1);
    g.rpg.grantXp(999999);
    g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
    u.restore({state:'awake',broken:u.cores.filter((c,i)=>i<4||i===(s<0?4:5)||phase===3).map(c=>c.def.id),
      x:-25,z:-137,yaw:Math.PI/2});
    u.startFight();
    let ready=0;
    this.pull=[];
    g.events.on('player:grapple',e=>this.pull.push([g.time.frame,e.phase]));
    this.bed=u.shoulder.find((phase===2?'rib':'elbow')+'_'+(s<0?'l':'r'));
    g.stage.update.push(dt=>{
      if(!dt||this.cast||u.move!==(phase===2?'vent':'kneel')||u.moveT<1.02)return;
      const b=this.bed;
      if(!ready){
        const p=u.skel.point('chest',s*(phase===2?19:77),phase===2?42:44,-29.5,b.centre.clone());
        g.motor.teleport(p.x,g.terrain.heightAt(p.x,p.z)+.14,p.z);
      }
      ready+=dt;
      const d=b.grip.clone().sub(g.motor.pos); d.y-=1.5;
      g.cam.snap(Math.atan2(-d.x,-d.z),Math.asin(d.y/d.length()));
    });
    if(!await M.until(()=>ready>(phase===2?.72:.69),840))throw Error('no steep pull');
  },
  async take(key,M,A){
    const g=A.g,u=g.uzur,b=this.bed,r=g.playerRig.body.bones;
    if(key==='throw'){
      this.cast=true;
      A.hold('alt',true);await M.step(5);A.hold('alt',false);
    }
    if(key==='fly')await M.step(14);
    if(key==='cross'||key==='arrive')await M.step(key==='cross'?19:30);
    if(key==='land')for(let n=0;n<86&&!u.supportId;n++)await M.step(1);
    if(key==='stand')await M.step(19);
    const pos=k=>r[k].getWorldPosition(g.motor.pos.clone()).project(g.camera).toArray();
    return {target:b.grip.clone().project(g.camera).toArray(),actor:g.motor.pos,
      skeleton:['hips','armL','armR','head','chest'].map(pos),yaw:g.cam.yaw,pitch:g.cam.pitch,
      pos:g.camera.position,boom:g.cam.boom,ground:g.motor.grounded,state:g.motor.state,hp:g.player.hp,
      move:u.move,t:u.moveT,pull:this.pull,support:u.supportId,hint:g.combat.lashHint};
  },
});

// Board each loose rib through the ordinary cast. The look input is
// guided. Count how much of the gem the breastplate conceals, then
// follow a real release. Retain both HUD and clean exposures.
for(const side of [-1,1])MEDIA_SHOTS.push({
  id:'proof/heart-'+(side<0?'left':'right'),hour:'golden',keep:true,side,
  sequence:['arrival','draw','centre','air','impact','reset','drain','seal','fuel'],
  async setup(M,A){
    const g=A.g,u=g.uzur;
    const pull=M.shots.find(s=>s.id==='proof/rib');
    await pull.setup.call(this,M,A);
    g.rpg.addItem('bow_horn');g.rpg.equip('bow_horn');
    this.core=u.cores[side<0?5:4];
    this.ends=[];
    g.events.on('fx:projectileEnd',o=>this.ends.push([o.hit,o.x,o.y,o.z]));
    this.cast=true;
    A.hold('alt',true);await M.frames(5);A.hold('alt',false);
    if(!await M.until(()=>u.onBoard,150))throw Error('No catch on '+this.bed.id);
    await M.frames(17);
    clearReelSetupNotices(g);
    g.stage.update.push(()=>{
      const dir=this.core.center.clone().sub(g.cam.aimOrigin);
      dir.y+=this.lift??0;
      g.cam.yaw=Math.atan2(-dir.x,-dir.z);
      g.cam.pitch=Math.asin(dir.y/dir.length());
    });
    await M.frames(26);
  },
  async take(key,M,A){
    const g=A.g,u=g.uzur,c=this.core;
    if(key==='draw'){
      g.combat.setStance('ranged',true);
      await M.step(26);
      A.hold('alt',true);await M.step(5);A.hold('alt',false);
      A.hold('attack',true);
      this.lift=1.1;await M.step(57);
    }
    if(key==='centre'){this.lift=0;await M.step(7);}
    if(key==='air'){A.hold('attack',false);await M.step(12);}
    if(key==='impact')await M.step(13);
    if(key==='reset')await M.step(18);
    if(key==='drain')await M.step(Math.max(1,Math.round((13.22-u.moveT)*60)));
    if(key==='seal')await M.step(33);
    if(key==='fuel')await M.step(95);
    const rig=g.sleeperRig;
    const seen=key==='draw'||key==='centre'
      ?await silhouette(g,rig.cores[c.index].facets,rig.stone[0].mesh,true):undefined;
    return {at:g.cam.aimOrigin,core:c.center,proj:c.center.clone().project(g.camera),move:u.move,t:u.moveT,
      on:u.supportId,stance:g.combat.stance,ads:g.combat.ads,charge:g.combat.charge,hp:c.hp,aim:g.combat.aim.target?.name,
      seen,pressure:rig.cores[c.index].pressure,open:c.exposed,source:u.sweep.source,
      ends:this.ends,device:g.input.device,player:g.player.hp};
  }
});

// Both sockets are still whole. Use the approach from the sand and
// follow one full draw to each side without changing the starting spot.
for(const escape of [false,true])MEDIA_SHOTS.push({
  id:escape?'proof/heart-escape':'proof/heart-floor',hour:'golden',keep:true,
  sequence:['stand','left','one','right','two','rise','hang','fall','spent'],
  async setup(M,A){
    const g=A.g,u=g.uzur;
    g.rpg.grantXp(999999);
    g.rpg.addItem('bow_horn');g.rpg.equip('bow_horn');
    A.place(-75,-81,0);
    u.restore({state:'awake',broken:u.cores.slice(0,4).map(c=>c.def.id),x:-25,z:-137,yaw:Math.PI/2});
    u.startFight();
    if(!await M.until(()=>u.move==='vent'&&u.moveT>.5,540))throw Error('No chest opening');
    const p=u.skel.point('chest',0,44,-29.5,g.motor.pos.clone());
    g.motor.teleport(p.x,g.terrain.heightAt(p.x,p.z)+.12,p.z);
    this.points=[];
    g.events.on('fx:projectileEnd',e=>this.points.push(e.hit));
    let call=-1;
    g.events.on('fx:spawn',e=>{if(e.kind==='uzur_rockfall')call=g.time.frame;});
    const T=g.THREE,ray=new T.Raycaster(),hits=[],sight=new T.Vector3();
    this.fall=[];
    g.stage.late.push(()=>{
      const eye=g.camera.position,drop=u.loose;
      if(!drop||!g.cam.fpBlend||!u.hazards.list.length)return;
      const seen=[];
      const falling=drop.stone.filter(m=>m.visible);
      let gap=99,nearest=99;
      for(const m of falling){
        m.updateWorldMatrix(true,false);
        gap=Math.min(gap,m.position.distanceTo(eye));
      }
      for(const x of [-.13,0,.13])for(const y of [-.16,0,.16]){
        ray.set(eye,sight.set(x,y,-1).applyQuaternion(g.camera.quaternion).normalize());
        hits.length=0;
        for(const m of falling)m.raycast(ray,hits);
        for(const h of hits)nearest=Math.min(nearest,h.distance);
        seen.push(hits.length>0);
      }
      const h=u.hazards.list.filter(h=>h.fxKind==='stone_chips').sort((a,b)=>Math.hypot(a.x-eye.x,a.z-eye.z)-Math.hypot(b.x-eye.x,b.z-eye.z))[0];
      this.fall.push([g.time.frame,u.moveT,gap,nearest,seen.filter(Boolean).length,seen[4],h&&h.t/h.delay,h&&Math.hypot(h.x-eye.x,h.z-eye.z),g.player.hp]);
    });
    g.stage.update.push(()=>{
      if(escape&&call>=0){
        const since=g.time.frame-call;
        const run=since>=14&&since<96;
        g.input.virtualMove(run?1:0,0);
        g.input.virtualPress('dash',run);
      }
      const dir=u.cores[4].center.clone().lerp(u.cores[5].center,this.side??.5).sub(g.cam.aimOrigin);
      if(g.input.device!=='touch')dir.y+=dir.lengthSq()*.000945;
      g.cam.yaw=Math.atan2(-dir.x,-dir.z);
      g.cam.pitch=Math.asin(dir.y/dir.length());
    });
    clearReelSetupNotices(g);
    await M.frames(40);
  },
  async take(key,M,A){
    const g=A.g,u=g.uzur;
    if(key==='left'){
      this.side=0;
      g.combat.setStance('ranged',true);
      await M.step(26);
      A.hold('alt',true);await M.step(5);A.hold('alt',false);
    }
    if(key==='left'||key==='right'){
      this.side=key==='left'?0:1;
      A.hold('attack',true);await M.step(57);
    }
    if(key==='one'||key==='two'){
      A.hold('attack',false);await M.step(43);
    }
    if(key==='rise')await M.step(17);
    if(key==='hang')await M.step(34);
    if(key==='fall')await M.step(32);
    if(key==='spent'){
      g.combat.setStance('melee',true);this.side=.5;await M.step(25);
    }
    return {at:g.motor.pos,t:u.moveT,move:u.move,ground:g.motor.grounded,on:u.supportId,charge:g.combat.charge,
      hp:u.cores.slice(4).map(c=>c.hp),fall:this.fall.splice(0),ends:this.points,device:g.input.device,player:g.player.hp};
  }
});

// Through the same equip path as the Pack. The starting level and kit are
// provided by this fitting, which keeps the light and the stance fixed.
{
  const suits=['wraps','saltcutter','bonepicker','bannerbreaker','signalkeeper'];
  MEDIA_SHOTS.push({
    id:'proof/garb',hour:'dawn',story:'main_01_dead_air:imra',
    sequence:suits.flatMap(s=>[s+'-front',s+'-back',s+'-side']),
    async setup(M,A){
      const g=A.g;
      A.place(4,230,0);
      A.clear();
      g.rpg.grantXp(999999);
      for (const suit of suits.slice(1))g.rpg.addItem('garb_'+suit);
      await M.step(64);
    },
    async take(key,M,A){
      const [name,facing]=key.split('-'), id='garb_'+name, g=A.g;
      if(facing==='front'&&g.rpg.inventory.equipped.garb!==id)g.rpg.equip(id);
      const angle=facing==='front'?-.26:facing==='back'?3.41:1.22;
      const p=g.playerRig.group.position, dist=facing==='side'?1.36:2.44;
      const at=facing==='side'?1.15:.99;
      M.cam({pos:[p.x+Math.sin(angle)*dist,p.y+at+.077,p.z-Math.cos(angle)*dist],
        at:[p.x,p.y+at,p.z],fov:43});
      await M.step(2);
      const on=g.rpg.inventory.equipped.garb;
      if((on||'garb_wraps')!==id)throw Error('expected '+id+' equipped, got '+on);
      return {id,triangleCount:g.playerRig.body.mesh.geometry.index.count/3};
    }
  });
}

// The last breach sees the far side of the pan. The high lens shows the edge of
// the playable survey, the other three test the same surface underfoot.
MEDIA_SHOTS.push({
  id:'proof/brine', hour:'noon', story:'main_06_third_voice:conductors',
  sequence:['breach','arrival','farm','pan','crust','east'],
  async setup(M,A) {
    A.place(97,157,-1.22);
    A.clear();
    await M.step(12);
  },
  async take(key,M,A) {
    const shots={
      breach:[[12,49,178],[154,-10,163],M.v==='p'?69:48],
      arrival:[[73,3,136],[155,-12,165],51],
      farm:[[89,-11,111],[121,-9,145],56],
      pan:[[148,-13,132],[192,-13,168],46],
      crust:[[137,-14.18,135],[140,-15,137],52],
      east:[[234,-13,200],[307,-14,216],48],
    };
    const [pos,at,fov]=shots[key];
    const g=A.g;
    A.place(pos[0],pos[2]+5,A.face(pos[0],pos[2],at[0],at[2]));
    M.cam({pos,at,fov});
    await M.step(5);
    return {pos,at,y:g.terrain.heightAt(pos[0],pos[2]),fov};
  }
});

// The creature approaches, catches and tows an equipped hero. Keep the
// real modes, then freeze the ride for a turntable around one bend.
MEDIA_SHOTS.push({
  id:'proof/undertow',hour:'golden',story:'main_05_undertow:ride',
  sequence:['hook','climb','camera','top','feet','cheek','gill','song','tail'],
  async setup(M,A){
    const g=A.g,S=g.singer;
    A.story(this.story);
    A.clear();g.cheat.mounts();A.god(true);
    const [x,z]=this.origin??[-190.8,30.38];
    A.place(x,z,0);
    await M.frames(2);
    if(!g.rpg.hasItem('singer_hook'))g.rpg.addItem('singer_hook');
    S.rideable=true;
    g.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    if(S.mode!=='called')throw Error('rejected Caller');
    const attempts={};
    for(let i=0;i<220;i++) {
      await M.frames(15);
      const result=S.tryHook(g.motor.pos);
      attempts[result]=1+(attempts[result]||0);
      if(result==='hooked')break;
    }
    if(S.mode!=='hooked')throw Error('no tow '+S.mode+' '+JSON.stringify([attempts,g.motor.pos,S.headPos]));
    await M.frames(this.lead??32);
  },
  async take(key,M,A){
    const g=A.g,S=g.singer, rider=g.motor.pos;
    if(key==='climb') {
      for(let i=0;i<100&&S.mode==='hooked';i++)await M.step(1);
      await M.step(34);
      if(S.mode!=='climb')throw Error('no ascent');
    }
    if(key==='camera') {
      await M.step(123);
      if(S.mode!=='riding')throw Error('no ride');
      g.paused=true;
    }
    function frame(k,side,y,ahead,ty,forward,fov) {
      const seg=S.segments[k], p=seg.pos, d=seg.dir;
      const at=p.clone().addScaledVector(d,forward);
      at.y+=ty;
      const r=at.clone().set(-d.z,0,d.x).normalize();
      const eye=p.clone().addScaledVector(r,side).addScaledVector(d,ahead);
      eye.y=Math.max(eye.y+y,g.terrain.heightAt(eye.x,eye.z)+.95);
      M.cam({pos:eye.toArray(),at:at.toArray(),fov:M.v==='p'?fov*1.43:fov});
    }
    if(key==='top') frame(3,5.1,13,-13,3.5,3.1,46);
    if(key==='feet') {
      const dir=S.segments[3].dir.clone();
      const side=dir.clone().set(-dir.z,0,dir.x).normalize();
      const up=side.clone().cross(dir).normalize();
      const eye=rider.clone().addScaledVector(side,.53).addScaledVector(dir,2.23).addScaledVector(up,2.18);
      M.cam({pos:eye.toArray(),at:rider.clone().addScaledVector(up,.78).toArray(),fov:44});
    }
    if(key==='cheek') frame(0,-12,4.3,11,1.4,.58,41);
    if(key==='gill') frame(4,17,2.7,2.4,1.7,0,38);
    if(key==='song') {S.mouthOpen=1;S.song=1;frame(0,3,2.7,16,1.,0,52);}
    if(key==='tail') frame(13,-42,28,-22,2.6,-2,52);
    await M.step(1);
    const m=g.scene.getObjectByName('singer');
    return {mode:S.mode,on:S.hasPlayer,bank:S.bank,tri:m.geometry.index.count/3,
      pos:rider.toArray(),song:S.song,open:S.mouthOpen,eye:g.camera.position.toArray()};
  }
});

// The camera arm tests collision. These rays separately test the rendered
// dressing, including harmless ground trim which has no physics collider.
for(const [id,origin] of [['towpath',[-190.8,30.38]],['caller',[-196,30]]]) {
  MEDIA_SHOTS.push({
    id:'proof/'+id, origin,lead:1,hour:'golden',story:'main_05_undertow:ride',
    sequence:[2,10,20,29,36,44,57,72,89,105,121,140,159,180],
    setup:MEDIA_SHOTS.find(s=>s.id==='proof/undertow').setup,
    async take(key,M,A){
      const g=A.g, T=g.THREE, e=g.camera.position, m=g.motor.pos;
      const meshes=[];
      g.scene.traverseVisible(o=>{if(o.isMesh&&/^(sites|wilds|heights|trail|erg):/.test(o.name))meshes.push(o)});
      const ray=new T.Raycaster(), v=new T.Vector3(), n=new T.Vector3();
      const samples=[];
      for(let i=(this.prev??1)+1;i<=key;i++){
        await M.step(1);
        const sample={frame:i,mode:g.singer.mode,boom:g.cam.boom,tilt:g.cam.arm.raise};
        let worst=-Infinity;
        for(let j=1;j<48;j++){
          const t=j/48;
          const y=m.y+.13+(e.y-m.y-.13)*t;
          worst=Math.max(worst,g.terrain.heightAt(m.x+(e.x-m.x)*t,m.z+(e.z-m.z)*t)-y);
        }
        sample.bank=worst;
        for(const [name,height] of [['foot',.13],['belt',.92],['head',1.59]]){
          v.set(m.x,m.y+height,m.z);
          n.subVectors(v,e);
          ray.far=n.length()-.06;
          ray.set(e,n.normalize());
          const hit=ray.intersectObjects(meshes,false)[0];
          if(hit) sample[name]=[hit.object.name,...hit.point.toArray()];
          if(name==='foot') sample.y=v.project(g.camera).y;
        }
        samples.push(sample);
      }
      this.prev=key;
      return {samples,eye:e.toArray(),feet:m.toArray(),boom:g.cam.boom,meshes:meshes.map(o=>o.name)};
    },
  });
}

// Recreate the two exterior cameras that lost the road during live touch
// play. Use the clock between keys, with the same wind, then run past dusk.
MEDIA_SHOTS.push({
  id:'proof/narrows', env:false, story:'main_07_hollow_banner:kesh',
  sequence:['shelf','road','dusk','midnight','fire','noon'],
  async setup(M,A) {
    A.story(this.story);
    A.clear();
    A._mood=A._weather=null;
    A.g.weather.preview=null;
    A.g.weather.deserialize({hour:19.270586,story:{kind:'wind',intensity:.3}});
    await M.frames(3);
  },
  async take(key,M,A) {
    const g=A.g, w=g.weather, shelf=key==='shelf';
    const hour=({shelf:19.270586,road:19.314468,dusk:18.7,midnight:0,fire:22,noon:12})[key];
    const h=shelf ? [166.0479,-10.6648,79.827] : [171.9918,-14.2872,88.1258];
    const pos=shelf ? [170.4265,-8.2474,81.1974] : [172.8926,-12.0508,92.6469];
    const yaw=shelf?1.1473:.07709, pitch=shelf?-.14:-.10;
    w.deserialize({hour,story:{kind:'wind',intensity:.3}});
    A.place(h[0],h[2],yaw,h[1]);
    const at=[pos[0]-Math.sin(yaw),pos[1]+Math.tan(pitch),pos[2]-Math.cos(yaw)];
    if(key==='fire')M.cam({pos:[167.55,-12.69,89.63],at:[171.6,-13.75,86.7],fov:56});
    else M.cam({pos,at,fov:M.v==='p'?66:52});
    await M.step(12);
    if(g.dungeon.inside||w.preview||w.kind!=='wind')throw Error('lost the clock '+JSON.stringify([key,w.base,w.preview,w.kind,g.dungeon.inside]));
    return {hour:w.hour,night:w.night,base:w.base,wind:w.intensity,
      eye:g.camera.position.toArray(),hero:g.motor.pos.toArray(),under:g.U?.uUnderground.value};
  },
});

// Looking into the pitch and across its edges, then back to the first
// campsite. Positions use the actual terrain rather than a display floor.
MEDIA_SHOTS.push({
  id:'proof/shelter',env:false,story:'main_07_hollow_banner:kesh',
  sequence:['fork','stitched','mat','coal','evening','night','caravan','camp'],
  async setup(M,A){
    A.story(this.story); A.clear(); A.god(true);
    A._mood=A._weather=null;
    A.g.weather.preview=null;
    await M.frames(2);
  },
  async take(key,M,A){
    const g=A.g,w=g.weather;
    const [hour,x,z,hero,p,q,fov]=({
      fork:[10,171.6,86.7,[-1.6,1],[-.7,1.47,-1.2],[2.25,.72,3.35],46],
      stitched:[14,171.6,86.7,[-1.7,.9],[.02,1.27,4.33],[2.3,.89,3.97],43],
      mat:[16,171.6,86.7,[-1.7,.9],[.1,1.8,-.42],[.75,.04,1.35],59],
      coal:[22,171.6,86.7,[1.33,.3],[-1.62,.79,.82],[0,.32,0],45],
      evening:[18.54,171.6,86.7,[.3,1.41],[-3.4,1.1,-2.8],[.7,.96,1.54],44],
      night:[22,171.6,86.7,[.3,1.41],[-3.4,1.1,-2.8],[.7,.96,1.54],44],
      caravan:[8,4,216,[.75,-1.58],[1.12,1.92,4.3],[-1.5,1.17,-.54],47],
      camp:[11,4,216,[.75,-1.58],[-1.4,1.15,2.31],[-4.29,1.13,-1.2],52]
    })[key];
    const at=([dx,dy,dz])=>[x+dx,g.terrain.heightAt(x+dx,z+dz)+dy,z+dz];
    w.deserialize({hour,story:{kind:'wind',intensity:.3}});
    A.place(x+hero[0],z+hero[1],A.face(x+hero[0],z+hero[1],x,z));
    const eye=at(p), target=at(q);
    M.cam({pos:eye,at:target,fov:M.v==='p'?fov*1.36:fov});
    await M.step(8);
    return {eye,target,hour:w.hour,hero:g.motor.pos.toArray()};
  },
});

// Approach on foot, read the two catch points and inspect the way back.
// Leave the road empty here. proof/roadlight puts both actors into it.
MEDIA_SHOTS.push({
  id:'proof/red-arch',story:'main_07_hollow_banner:rusk',hour:'golden',
  sequence:['bend','post','bottom','thread','under','rope','foot','street','east','return',
    'lift','ring','two','closed','light','subarch','moon','night','storm'],
  async setup(M,A) {
    A.story(this.story);
    A.clear();A.god(true);A.level(11);
    A.place(171,-4,-Math.PI/2);
    await M.frames(16);
  },
  async take(key,M,A) {
    const g=A.g;
    const views={
      bend:[155,2.7,-9,180,3,-2,53],
      post:[174,1.81,-2.74,181,2.73,-7.35,49],
      bottom:[179.1,1.64,-3.74,181,2.69,-6.55,56],
      thread:[178.03,1.65,-1.84,180.5,1.65,-2.5,44],
      under:[177,1.58,-2.25,191,9,-2,63],
      rope:[179.75,5.21,-6.41,191,9,-2,63],
      foot:[186.21,1.34,-2.47,191,.85,1.37,57],
      street:[184,.91,-2.3,198,1.62,-2,58],
      east:[194,1.76,-3.67,200,2.77,2.27,53],
      return:[212,1.75,-3.07,187,3.25,-2,51],
      lift:[202.27,4.63,.03,200,3.1,3.14,46],
      ring:[181,5.18,-7.71,181,3.74,-6.39,58],
      two:[185,1.71,-.65,152,2.4,-12,43],
      closed:[227,2.01,-1.39,246,4.1,0,49],
    };
    const refer={light:'post',subarch:'under',moon:'street',night:'east',storm:'return'};
    if(key==='light')await A.hour('night');
    if(key==='storm')await A.hour('storm');
    const [x,h,z,tx,ty,tz,fov]=views[refer[key]??key];
    const y=g.terrain.heightAt(x,z),floor=g.terrain.heightAt(tx,tz);
    A.place(x-4,z,-Math.PI/2);
    const pos=[x,y+h,z],at=[tx,floor+ty,tz];
    M.cam({pos,at,fov:M.v==='p'?fov*1.39:fov});
    await M.step(9);
    const wicks=[];
    g.scene.traverse(o=>{
      for(const lamp of o.userData.oilWicks??[]){
        if(lamp.x>168&&lamp.x<213&&Math.abs(lamp.z)<15)wicks.push(lamp.toArray());
      }
    });
    return {pos,at,hour:g.weather.base,wicks};
  },
});

// Same two silhouettes on the red road, held across the evening keys.
// Use local lights and emitters, keep the sky under control and verify
// that a blue shoulder does not disappear against shaded red sandstone.
MEDIA_SHOTS.push({
  id:'proof/roadlight', story:'main_07_hollow_banner:rusk',hour:'golden',
  sequence:['dawn','noon','golden','dusk','night','storm'],
  async setup(M,A) {
    A.story(this.story);
    A.clear();A.god(true);
    A.level(11);
    A.place(183,-2,-Math.PI/2);
    A.spawn('captain_rusk',188,-2,{level:11,aggro:false,yaw:Math.PI/2});
    await M.frames(4);
  },
  async take(key,M,A) {
    await A.hour(key);
    M.cam({yaw:-Math.PI*.5,pitch:-.07});
    await M.step(4);
    const g=A.g;
    if(g.weather.base!==key)throw Error('wrong key');
    return {mood:g.weather.base,hero:g.motor.pos.toArray()};
  },
});

// Replay the physical rope transition. Start looking west at the rope
// and leave the camera to the game all the way through the emerging shot.
MEDIA_SHOTS.push({
  id:'proof/supply',hour:'golden',shake:true,keep:true,story:'main_09_mountain_walks:climb_out',
  sequence:[24,46,68,113,191,247,319,449,559,648],
  async setup(M,A) {
    const g=A.g;
    A.level(15);
    A.story(this.story);
    const rope=g.dungeon.layout.points.exit_shortcut;
    A.place(rope.x+1.7,rope.z,Math.PI/2,rope.y+.06);
    g.cam.snap(Math.PI/2,-.11);
    await M.frames(24);
    if(!g.dungeon.inside)throw Error('Not in the supply passage');
    if(!g.dungeon.exit())throw Error('Rope not available');
    this.start=g.time.frame;
  },
  async take(key,M,A) {
    const g=A.g;
    await M.step(Math.max(0,key-g.time.frame+this.start));
    const pos=g.motor.pos,root=g.uzur.root;
    const summit=pos.clone().set(root.x,root.y+146,root.z).project(g.camera);
    return {angle:[g.cam.yaw,g.cam.pitch],inside:g.dungeon.inside,pos:pos.toArray(),state:g.uzur.state,
      age:g.uzur.stateT,stage:g.quests.stepIndex('main_09_mountain_walks'),summit:summit.toArray(),
      root:[root.x,root.y,root.z],eye:g.camera.position.toArray(),cine:g.cam.cine.active};
  }
});

// Eastern retry, original save. The cliff-safe bow turns the other
// way. Rotate the launch point with the elbow and keep the same 1.28 s
// lead on its first rise.
// Let the first roar lift the landing by a further twenty metres. Record
// how close the camera came even on frames between the exposures.
MEDIA_SHOTS.push({
  id:'proof/roar',hour:'golden',keep:true,
  sequence:['pull',20,38,60,76,86,94,101,108,114,131,145,156,'stand','turn'],
  async setup(M,A){
    const g=A.g,u=g.uzur,m=g.motor;
    g.rpg.grantXp(999999);
    g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
    u.restore({state:'awake',broken:u.cores.map(c=>c.def.id),
      x:16.759464,z:-131.916284,yaw:2.042179});
    u.startFight();
    if(!await M.until(()=>u.move==='enter3' && u.moveT>=5.22,1260))throw Error('no rise');
    const b=this.b=u.shoulder.find('elbow_r');
    m.teleport(-83.97,g.terrain.heightAt(-83.97,-169.86)+.08,-169.86);
    let aiming=true;
    g.stage.update.push(()=>{
      if(!aiming)return;
      const d=b.grip.clone().sub(m.pos);d.y-=1.5;
      g.cam.snap(Math.atan2(-d.x,-d.z),Math.asin(d.y/d.length()));
    });
    await M.frames(11);
    const launch=[m.pos.clone(),b.grip.clone(),b.visible(),g.combat.lashHint,g.cam.pitch,g.cam.mode,u.move,u.moveT];
    this.release=[];
    g.events.on('player:grapple',e=>this.release.push([g.time.frame,e.phase]));
    this.y=b.landing.y;
    this.min=99;this.gap=99;this.samples=0;
    g.stage.late.push(()=>{
      if(m.state!=='grapple')return;
      const edge=g.camera.position.clone().sub(m.pos);
      edge.y-=Math.min(1.72,Math.max(edge.y,.22));
      this.gap=Math.min(this.gap,edge.length());
      this.min=Math.min(this.min,g.cam.boom);this.samples++;
    });
    A.hold('alt',true);await M.frames(5);A.hold('alt',false);
    aiming=false;
    if(!await M.until(()=>m.state==='grapple',48))throw Error('missed '+JSON.stringify({launch,cast:this.release,state:m.state,stance:g.combat.stance,reason:g.combat.lashHint}));
    this.start=g.time.frame;
  },
  async take(key,M,A){
    const g=A.g,u=g.uzur;
    if(typeof key==='number')await M.step(Math.max(0,key-g.time.frame+this.start));
    if(key==='stand') {
      for(let n=0;n<120&&!u.onBoard;n++)await M.step(1);
      if(!u.onBoard)throw Error('lost landing');
    }
    if(key==='turn')await M.step(21);
    return {height:this.b.landing.y-this.y,support:u.supportId,move:u.move,t:u.moveT,pitch:g.cam.pitch,
      pos:g.camera.position,actor:g.motor.pos,boom:g.cam.boom,min:this.min,clearance:this.gap,samples:this.samples,
      target:this.b.grip.clone().project(g.camera).toArray(),pull:this.release};
  }
});

// A guided return to the jam under Threadneedle seen on the first earned
// keyboard run. Hold the original view first, then make a full yaw sweep.
MEDIA_SHOTS.push({
  id:'proof/threadneedle',hour:'golden',story:'main_03_first_voice:spire_fight',
  sequence:[0,1,2,3,4,5,6,7,8,9,10,11,12],
  async setup(M,A){
    const g=A.g;
    this.start=-3.803354531;this.pitch=-.14018669;
    A.place(-117.9629674,103.0962053,.5896627,11.91325025);
    A.clear();
    A.god(true);
    M.cam({yaw:this.start,pitch:this.pitch});
    this.roll=[];
    g.stage.late.push(()=>{
      const eye=g.camera.position, p=g.motor.pos;
      const d=Math.hypot(eye.x-p.x,eye.z-p.z,Math.max(0,p.y+.22-eye.y,eye.y-p.y-1.82));
      this.roll.push([g.cam.boom,d,g.camera.rotation.x,g.cam.yaw,g.playerRig.handR.visible,eye.x,eye.y,eye.z]);
    });
    await M.step(28);
  },
  async take(i,M,A) {
    const g=A.g;
    if(i>0) for(let j=1;j<=9;j++){
      M.hold.yaw=this.start+(i-1+j/9)*Math.PI/6;
      await M.step(1);
    }
    return {hero:g.motor.pos,state:g.motor.state,roll:this.roll.splice(0)};
  }
});

// Inspect the mask, hand bearings and the worn socket at actual height.
// The game camera lives in play/choir, these are stopped assembly views.
MEDIA_SHOTS.push({
  id:'proof/mask',hour:'night',keep:true,
  sequence:['mask','front','back','hand','hem','dais','wall','socket'],
  async setup(M,A){
    const shot=MEDIA_SHOTS.find(s=>s.id==='play/choir');
    await shot.setup.call(this,M,A);
    await M.step(39);
    A.g.paused=true;
  },
  async take(key,M,A){
    const e=this.cantor,a=e.pos,T=A.g.THREE;
    const project=(u,v,w)=>new T.Vector3(u,v,w).applyAxisAngle(new T.Vector3(0,1,0),e.yaw).add(a).toArray();
    const frame=(pos,at,fov)=>M.cam({pos,at,fov});
    if(key==='mask')frame(project(.36,3.51,-2.21),project(.02,3.556,-.15),36);
    if(key==='front')frame(project(0,1.97,-6),project(0,2.157,0),47);
    if(key==='back')frame(project(2.152,1.73,4.91),project(0,2.2,0),52);
    if(key==='hand'){
      const hand=e.score.wrist[3];
      frame([hand.x+.42,hand.y+.42,hand.z-1.16],[hand.x,hand.y,hand.z],35);
    }
    if(key==='hem')frame(project(.341,.452,-3.321),project(0,.732,-.21),37);
    if(key==='dais')frame([62.573,-84.678,168.932],[64,-85.234,170],48);
    if(key==='wall')frame([60,-82.365,166],[64,-80.358,175.4],72);
    if(key==='socket')frame([64.959,-84.773,173.566],[64,-84.803,175.39],52);
    await M.step(2);
    return {actor:e.pos,yaw:e.yaw,baton:e.score.baton,wrist:e.score.wrist[3]};
  }
});

// Each plate is lit by its actual room. Only the viewpoint and chord
// progression are supplied. The balance moves on the game clock.
for(const [index,step] of ['chord1','chord2','chord3','heart'].entries())MEDIA_SHOTS.push({
  id:'proof/bell'+(index+1),hour:'night',story:'main_08_undercroft:'+step,
  sequence:['wide','line','mouth','case','casting','crown','release','lower'],
  async setup(M,A) {
    const g=A.g,d=g.dungeon;
    const l=d.layout;
    const i=index,h=l.chimes.find(v=>v.chord===i+1&&v.order===1)??l.points.heart;
    this.bell=h;
    this.stop=d.signals.counterweight.stops[i];
    A.god(true);
    A.clear();
    if(index<3)d.state.cleared[h.room]=true;
    A.place(h.x+1.73,h.z+(index===2?3.22:-2.7),Math.PI,h.y+.05);
    d.signals.counterweight.set(index);
    for(let j=0;j<3;j++)d.state.chords[j]=j<index;
    await M.step(65);
    A.clear();
    await M.step(3);
    g.paused=true;
  },
  async take(k,M,A) {
    const g=A.g,d=g.dungeon,w=d.signals.counterweight;
    const spot=this.stop;
    const point=(a,h,dist)=>[spot.x-Math.sin(spot.yaw)*dist+Math.cos(spot.yaw)*a,spot.y+h,spot.z-Math.cos(spot.yaw)*dist-Math.sin(spot.yaw)*a];
    const {x,y,z}=this.bell;
    const b=(a,h,dist)=>[x+a,y+h,z-dist];
    const set=(pos,at,fov)=>M.cam({pos,at,fov});
    if(k==='wide'){
      const back=[-10.1,-7.1,-9.28,8.42][index];
      set(b(index===2?3.91:2,2.07,back),b(index===2?4:2,3.26,.05),index===1?76:71);
    }
    if(k==='line')set(b(-1.66,1.22,index===2?-3.1:3.1),b(.4,1.97,0),59);
    if(k==='mouth')set(b(.41,1.18,1.25),b(0,1.38,0),55);
    if(k==='crown'){
      const eye=[[69,-34,106],[62,-48,138],[74,-64,160],[68,-75,169]][index];
      const at=[[59.86,-27,110.32],[50.94,-33,131.95],[64.14,-52,157.37],[56.37,-52,166.52]][index];
      set(eye,at,68);
    }
    if(k==='case')set(point(1.12,-1.39,6),point(0,.94,.1),53);
    if(k==='casting')set(point(-.4,-.42,2.555),point(0,-.083,0),46);
    if(k==='release'||k==='lower'){
      if(index<3)d.state.chords[index]=true;
      g.paused=false;
      await M.step(k==='release'?31:204);
      g.paused=true;
      set(point(0,0,2.7),point(0,0,0),52);
    }
    await M.step(2);
    return {x:w.x,y:w.y,z:w.z,station:w.station,travel:w.travel,room:d.room?.id};
  }
});

// Start with the previous galleries cleared. Feed only the five ordered
// interaction events. Observe the live progression, swing and door.
MEDIA_SHOTS.push({
  id:'proof/hollow',hour:'night',keep:true,sequence:['rest','erg','marrow','glass','high','throat','fifth','after'],
  async setup(M,A){
    A.story('main_08_undercroft:chord3');
    A.god(true);
    const d=A.g.dungeon;
    d.state.cleared.loft=true;
    d.state.chords[0]=d.state.chords[1]=true;
    d.state.chords[2]=false;
    d.signals.counterweight.set(2);
    A.place(73.26,156.2,0,-67.92);
    await M.step(55);
    A.clear();
    this.slots=d.layout.chimes.filter(c=>c.chord===3);
  },
  async take(key,M,A){
    const g=A.g,d=g.dungeon;
    const close=key==='throat'||key==='fifth';
    const s=this.slots.find(c=>c.voice===key);
    if(s)g.events.emit('world:interact',{id:s.id,kind:'chime',x:s.x,y:s.y,z:s.z});
    M.cam(close?{pos:[76.54,-67.19,153.97],at:[77.62,-67.76,152.08],fov:47}:
      {pos:[78.48,-66.47,158.5],at:[71.63,-66.21,152],fov:67});
    await M.step(key==='after'?215:18);
    return {count:d.chordProgress[2],note:d.signals.note,solved:d.state.chords[2],stage:d.signals.counterweight.station,
      task:g.quests.currentStep('main_08_undercroft')?.id};
  }
});

// Approach from Threadneedle and turn on the first Voice touch route's
// recorded XZ. Resolve Y on the current solids, with normal settling.
MEDIA_SHOTS.push({
  id:'proof/keyway',hour:'noon',story:'main_03_first_voice:light',
  sequence:['bank','hand','turn','step','clear','return','side','road'],
  async setup(M,A){
    A.clear(); A.god(true);
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='bank'||key==='hand') {
      const r=key==='bank'?8.73:4.65,a=2.35619;
      A.place(-176+r*Math.sin(a),196+r*Math.cos(a),a);
      M.cam({yaw:a,pitch:key==='bank'?-.14:-.26});
      await M.step(62);
    } else if(key==='turn'){
      A.place(-174.4466,197.5027,-3.0741,null,35.5);
      M.cam({yaw:-3.0741,pitch:-.26});
      await M.step(47);
    } else {
      for(let i=0;i<15;i++) {
        M.hold.yaw+=Math.PI/45;
        await M.step(1);
      }
    }
    return {hero:g.motor.pos.toArray(),eye:g.camera.position.toArray(),yaw:g.cam.yaw,boom:g.cam.boom,
      state:g.motor.state,ground:g.motor.grounded};
  }
});

// Stopped mechanism inspection against the same skyline, before and
// after the story bit. The player view lives in proof/keyway.
for (const [part,id,story] of [
  ['erg','spire_erg','main_03_first_voice:light'],
  ['marrow','spire_wormgrave','main_04_bones:marrow'],
  ['glass','spire_glass','main_06_third_voice:conductors'],
  ['high','spire_redwall','main_07_hollow_banner:climb'],
]) MEDIA_SHOTS.push({
  id:'proof/voice-'+part,hour:'golden',story,
  sequence:['road','seal','key','rise','ring','sky','light','out'],
  async setup(M,A){
    const { ERG_ACCESS, SPIRE_ACCESSES,spireBase }=await import('/src/world/spireAccess.ts');
    const site=[ERG_ACCESS,...SPIRE_ACCESSES].find(v=>v.centre.id===id);
    const {x,z}=site.centre,a=site.face;
    this.h=spireBase(site,A.g.terrain.heightAt(x,z))+.4;
    this.pt=(side,y,r)=>[x+Math.sin(a)*r+Math.cos(a)*side,this.h+y,z+Math.cos(a)*r-Math.sin(a)*side];
    A.g.story.set('spire_lit:'+id,false);
    A.clear();A.god(true);
    const p=this.pt(.9,2.5,5.54);
    A.place(p[0],p[2],a,null,p[1]+2.41);
    await M.step(89);
  },
  async take(key,M,A){
    const g=A.g;
    const lens=(x,y,z,h,w,angle)=>M.cam({pos:this.pt(x,y,z),at:this.pt(0,h,w),fov:angle});
    const portrait=g.camera.aspect<.8;
    if(key==='key')g.story.set('spire_lit:'+id,true);
    if(key==='road')lens(-.8,4.71,15.9,6.4,2.1,portrait?78:45);
    if(['seal','key','rise'].includes(key))lens(-1.38,3.73,6.35,3.15,3.24,portrait?73:40);
    if(key==='ring')lens(7.2,20.43,10.5,17.5,0,portrait?89:61);
    if(key==='sky')lens(4.61,33.5,7.48,31.3,0,portrait?72:58);
    if(key==='light')lens(-2.6,4.58,10.61,4.06,2.38,portrait?82:57);
    if(key==='out')lens(14.5,21.8,37.6,16.7,0,portrait?64:51);
    await M.step(key==='key'?23:key==='rise'?36:key==='ring'?31:key==='sky'?46:key==='light'?82:4);
    return {id,signal:g.story.spireLit(id),at:g.camera.position.toArray(),height:this.h};
  }
});

// A pry and a burrower's real pass share this event. Hold the same lens
// over the buried track, then restore the portrait route's landing.
MEDIA_SHOTS.push({
  id:'proof/bed',hour:'golden',story:'main_03_first_voice:light',
  sequence:['bank','hand','wake','bare','grazing','boot','turn'],
  async setup(M,A) {
    const g=A.g,{ ERG_ACCESS:site,SPIRE_PLATFORM_RISE }=await import('/src/world/spireAccess.ts');
    const {x,z}=site.centre,a=site.face;
    A.story(this.story);
    this.y=g.terrain.heightAt(x,z)+SPIRE_PLATFORM_RISE;
    this.pt=(u,y,r)=>[x+Math.sin(a)*r+Math.cos(a)*u,this.y+y,z+Math.cos(a)*r-Math.sin(a)*u];
    A.clear(); A.god(true);
    g.story.set('spire_lit:spire_erg',false);
    g.story.set('erg_foundation_exposed',false);
    A.place(-169.43,195.24,a,null,this.y+2);
    await M.step(74);
  },
  async take(key,M,A) {
    const g=A.g, portrait=g.camera.aspect<.8;
    if(key==='bank') M.cam({pos:this.pt(-1.24,2.1,9.1),at:this.pt(0,.78,4.85),fov:portrait?68:47});
    if(key==='hand') M.cam({pos:this.pt(-.45,2.3,6.58),at:this.pt(0,.08,5.48),fov:portrait?79:44});
    if(key==='wake') g.events.emit('world:interact',{id:'erg_foundation',kind:'foundation'});
    if(key==='grazing') M.cam({pos:this.pt(-2,.47,6.23),at:this.pt(.28,.09,5.39),fov:portrait?66:44});
    if(key==='boot') {
      A.place(-171.1431,193.0373,-4.19569,null,this.y+2.13);
      M.cam({yaw:-4.19569,pitch:-.14});
    }
    if(key==='turn') M.cam({yaw:-4.03,pitch:-.61});
    await M.step(key==='bare'||key==='boot'?86:key==='wake'?8:16);
    const data={hero:g.motor.pos.toArray(),eye:g.camera.position.toArray(),ground:g.motor.grounded,step:g.quests.currentStep('main_03_first_voice')?.id,opened:g.story.has('erg_foundation_exposed')};
    if(key==='bare'&&!data.opened)throw Error('Did not open the keyway '+JSON.stringify(data));
    if(key==='bank') {
      data.level=this.y;
      data.terrain=[-1,-.75,-.5,-.25,0,.25,.5,.75,1].map(u=>Array.from({length:10},(_,j)=>{
        const [x,,z]=this.pt(u,0,4.5+j*.2);
        return Math.round((g.terrain.heightAt(x,z)-this.y)*100);
      }));
    }
    return data;
  }
});

// Fitting at real scale in Redwall. Hold each sample and compare the
// visible crest, grip and reaching shoulder to the encounter's local rig.
// play/gate keeps the chase camera and the actual time between these poses.
MEDIA_SHOTS.push({
  id:'proof/rusk',hour:'noon',
  sequence:['wait','profile','crown','tack','bridle','chest','fly','before','turn','straight','catch','stand','stare','guard','feint','high','low','swept','miss','heel','return','open','hit','back','eyes','shoulder','visor','belt','seat-key','down','taken'],
  async setup(M,A){
    A.clear(); A.god(true);
    const g=A.g;
    const { RuskPose }=await import('/src/combat/duelPose.ts');
    this.rig=new RuskPose();
    A.place(173,1.61,-Math.PI/2);
    const e=this.e=A.spawn('captain_rusk',190,-2,{level:10,aggro:false,yaw:Math.PI/2,rank:'elite'});
    await M.frames(32);
    if(!e.visual?.body||!e.bs.camel?.body)throw Error('Missing rider or camel');
    const c=this.c=e.bs.camel;
    this.base=c.pos.clone();
    g.paused=true;
    c.root.position.copy(c.pos);
    c.root.rotation.set(0,Math.PI/2,0);
    c.root.updateMatrixWorld(true);
    e.root.rotation.set(0,Math.PI/2,0);
    const at=(x,y,z)=>[this.base.x+z,this.base.y+y,this.base.z-x];
    this.look=(u,y,r,h,w,v,side=0)=>{
      const portrait=g.camera.aspect<.8;
      M.cam({pos:at(u,y,r),at:at(side,h,w),fov:portrait?v[1]:v[0]});
    };
    this.seat=c.saddlePoint(e.pos.clone());
  },
  async take(key,M,A){
    const e=this.e,c=this.c,vis=e.visual;
    const foot=['stand','stare','guard','feint','high','low','swept','miss','heel','return','open','hit','back','eyes','shoulder','visor','belt','down','taken'].includes(key);
    c.root.visible=!foot;
    e.root.position.copy(foot?this.base:this.seat);
    const [beat,gesture,t,open=0]=({
      before:['hook','windup',.49],turn:['hook','windup',.78],straight:['pass','active',.5],catch:['hook','recover',.17,1],
      stand:['return',null,0],stare:['return',null,0],guard:['return','windup',.86],feint:['feint','windup',.41],
      high:['feint','windup',.9],low:['heel','windup',.87],
      swept:['feint','recover',.21,1],miss:['heel','recover',.21,1],
      heel:['heel','active',.32],return:['return','active',.58],open:['return','recover',.54,1],hit:['return','recover',.48,1]
    })[key]??[null,null,0];
    const action=key==='down'?'down':!foot?'ride':gesture==='windup'?'windup':gesture==='active'?'attack2':'idle';
    Object.assign(vis.pose,{action,actionT:t,gesture,progress:t,beat:beat?'rusk_'+beat:undefined,side:1,opening:open,overreach:key==='swept'||key==='miss',
      aimPitch:-.1,aimYaw:0,flash:0,dead:key==='taken'?.84:-1,mounted:!foot,speed:0,telegraph:gesture==='windup'?t:0,power:1});
    for(let n=0;n<36;n++)vis.update(1/60);
    if(key==='hit'){vis.pose.flash=1;vis.update(1/60);}
    e.root.updateMatrixWorld(true);
    if(key==='wait')this.look(2.41,1.83,-6.56,2.36,-.09,[49,67]);
    if(key==='profile')this.look(6.28,2.14,-.85,2.28,-.58,[54,92]);
    if(key==='crown')this.look(.69,2.994,-1.42,2.928,-.13,[39,72]);
    if(key==='bridle')this.look(1.08,2.276,-2.14,2.23,-1.32,[38,66]);
    if(key==='chest')this.look(-1.64,1.48,-2.12,1.55,-.569,[47,76]);
    if(key==='fly')this.look(1.83,3.365,1.46,3.302,1.19,[41,72]);
    if(key==='tack')this.look(-2.17,2.14,-2.93,1.8,-.62,[47,81]);
    if(['before','turn','straight','catch'].includes(key))this.look(4.63,1.55,-4.1,1.974,-.89,[47,79]);
    if(foot)this.look(3.837,1.24,-4.83,1.26,-.834,[39,67]);
    if(['high','low','swept','miss'].includes(key))this.look(3.65,1.42,-4.91,1.39,-.92,[40,88],key==='high'?1.42:key==='swept'?-.67:.136);
    if(key==='stare')this.look(.53,1.994,-1.26,1.942,-.13,[36,73]);
    if(key==='back')this.look(-1.47,1.98,2.51,1.61,.038,[41,76]);
    if(key==='eyes')this.look(.19,2.02,-.716,2.02,-.115,[35,61]);
    if(key==='shoulder')this.look(-1.21,1.91,-1.24,1.74,-.08,[39,71]);
    if(key==='visor')this.look(.119,1.87,-2.37,1.81,-.17,[38,66]);
    if(key==='stand'||key==='guard'||key==='hit')this.look(.951,1.31,-3.52,1.27,.02,[43,77]);
    if(key==='return')this.look(5.78,1.563,-1.79,1.151,-1.47,[38,81]);
    await M.step(3);
    const casting=vis.root.getObjectByName('Pulpit Key');
    if(!casting||casting.visible===(key==='taken'))throw Error('Missing or duplicate key at '+key);
    if(['belt','seat-key','down','taken'].includes(key)){
      const pt=(x,y,z)=>casting.localToWorld(e.pos.clone().set(x,y,z)).toArray();
      M.cam({pos:pt(-.119,-.021,-.68),at:pt(0,-.051,0),fov:A.g.camera.aspect<.8?68:32});
      await M.step(2);
    }
    const rig=this.rig.solve(vis.pose);
    const joint=k=>e.root.worldToLocal(vis.body.bones[k].getWorldPosition(e.pos.clone()));
    const grip=e.root.worldToLocal(vis.weapon.getWorldPosition(e.pos.clone()));
    const tip=e.root.worldToLocal(vis.weapon.localToWorld(e.pos.clone().set(0,0,-(vis.weapon.userData.reach??2.24))));
    return {mounted:!foot,keyOnBelt:casting.visible,phase:gesture,t:t,height:joint('hips').y,shoulder:joint('armR').distanceTo(rig.shoulderR),
      face:joint('head').distanceTo(rig.weak),grip:grip.distanceTo(rig.grip),tip:tip.distanceTo(rig.tip),
      shown:tip.toArray(),sim:rig.tip.toArray(),eye:A.g.camera.position.toArray()};
  }
});

// Check the player's own seat. The turn and hop use the regular mount
// action. Compare the pelvis to the top of the moving cushion all the way.
MEDIA_SHOTS.push({
  id:'proof/seat',hour:'noon',story:'main_04_bones',
  sequence:['side','back','belt','flank','roll','bridle','eye','lift','step','trot','lope','reach','far','sun','stop'],
  async setup(M,A){
    const g=A.g,a=A.face(-60,14,-120,20);
    this.c=await MS.camel(M,A,-60,14,a);
    this.n=0;
    this.drive=false;
    this.h=[];
    const v=g.motor.pos.clone(),h=v.clone();
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const c=this.c;
      if(this.drive)A.stick(this.n<148?{x:0,y:1}:null);
      if(this.drive&&this.n===31)g.input.virtualPress('dash',true);
      if(this.drive&&this.n===141)g.input.virtualPress('dash',false);
      if(this.drive)this.n++;
      if(c.body?.point('saddle',v)&&this.drive) {
        g.playerRig.body.bones.hips.getWorldPosition(h);
        this.h.push([this.n,h.y-v.y,h.x-v.x,h.z-v.z,c.speed]);
      }
    });
    M.cam({yaw:a,pitch:-.11}); await M.frames(8);
  },
  async take(key,M,A){
    const g=A.g,c=this.c;
    const a=c.yaw,f=c.pos;
    const at=(x,y,z)=>[f.x+Math.sin(a)*z+Math.cos(a)*x,f.y+y,f.z+Math.cos(a)*z-Math.sin(a)*x];
    const lens=(x,y,z,h,v,w)=>M.cam({pos:at(x,y,z),at:at(0,h,v),fov:g.camera.aspect<.8?w*1.65:w});
    if(key==='side')lens(5.2,1.79,-.63,1.94,-.2,51);
    // Stay inside the newly dressed western gatepost.
    if(key==='back')lens(-2.68,2.51,2.22,1.91,.05,61);
    if(key==='bridle')lens(1.08,2.276,-2.14,2.23,-1.32,38);
    if(key==='eye')lens(-.718,2.501,-1.535,2.36,-1.32,36);
    if(key==='belt')lens(-2.5,2,.21,2,.08,37);
    if(key==='flank')lens(2.14,1.51,.223,1.427,.022,31);
    if(key==='roll')lens(1.209,2.13,1.65,1.968,.53,33);
    if(key==='lift'){this.drive=true;this.h=[];}
    if(this.drive)M.cam({yaw:a,pitch:-.15});
    await M.step(this.drive?key==='stop'?62:24:6);
    const top=g.motor.pos.clone(),hips=g.playerRig.body.bones.hips.getWorldPosition(top.clone());
    c.body.point('saddle',top);
    const info={hero:g.motor.pos.toArray(),mounted:g.camels.riding,eye:g.camera.position.toArray(),
      cushion:top.toArray(),hip:hips.toArray(),gap:hips.y-top.y,delta:this.h.slice()};
    this.h=[];
    return info;
  }
});

// Regular steer, dash and brake under an independent camera. Re-measure
// the actual pad pivots after skinning as well as the marks from the road.
MEDIA_SHOTS.push({
  id:'proof/pads',hour:'golden',story:'main_04_bones',
  sequence:['stance','start','walk','pace','run','load','brace','dust','print','settle'],
  async setup(M,A){
    const g=A.g, heading=A.face(-60,14,-120,20);
    this.c=await MS.camel(M,A,-60,14,heading);
    this.time=0;
    this.drive=false;
    this.stamps=[];
    this.samples=[];
    const c=this.c;
    M.cam({yaw:heading,pitch:-.185});await M.frames(2);
    // The actor updates before this script's input callback.
    g.events.on('camel:step',p=>{if(this.drive)this.stamps.push({t:this.time+1,...p});});
    g.stage.update.push(dt=>{
      if(dt<=0 || !this.drive)return;
      this.time++;
      const turn=g.cam.yaw-heading;
      A.stick(this.time<173?{x:Math.sin(turn),y:Math.cos(turn)}:null);
      if(this.time===84)g.input.virtualPress('dash',true);
      if(this.time===173)g.input.virtualPress('dash',false);
    });
    const v=c.pos.clone();
    g.stage.late.push(()=>{
      const p=c.body?.pose.steps;
      if(!this.drive || !p)return;
      const toes=['fore left','fore right','hind left','hind right'].map((name,i)=>{
        const b=c.body.root.getObjectByName(name),f=p.pads[i];
        b.localToWorld(v.set(0,-.069,0));
        return [v.x,v.y,v.z,f.wx,f.wy,f.wz,+f.contact,+f.landed,f.lift];
      });
      this.samples.push([this.time,c.speed,c.yaw,c.pitch,+c.skidding,toes]);
    });
  },
  async take(key,M,A){
    const c=this.c,p=c.pos;
    const lens=(x,y,z)=>()=>[p.x+Math.cos(c.yaw)*x+Math.sin(c.yaw)*z,p.y+y,p.z-Math.sin(c.yaw)*x+Math.cos(c.yaw)*z];
    const side=key==='run'||key==='brace';
    const print=key==='print',near=key==='stance';
    const fov=A.g.camera.aspect<.8?68:42;
    M.cam(near?{pos:lens(.96,.21,-1.13),at:lens(.07,.19,-.53),fov}
      :print?{pos:lens(-1.7,3.05,5.7),at:lens(0,.05,2.74),fov}
      :side?{pos:lens(5.89,.94,.11),at:lens(0,1.44,-.04),fov}
      :{pos:lens(2.81,.59,-.48),at:lens(0,.825,.0),fov});
    if(!near)this.drive=true;
    const times={stance:0,start:29,walk:48,pace:83,run:151,load:169,brace:181,dust:199,print:244,settle:292};
    await M.step(Math.max(4,times[key]-this.time));
    return {t:this.time,speed:c.speed,position:p.toArray(),yaw:c.yaw,footsteps:this.stamps.splice(0),feet:this.samples.splice(0)};
  }
});

// A real under-sand patrol moves in from the rider's left. The test camera
// holds on both ears. No pose setters or direct motion of the source.
MEDIA_SHOTS.push({
  id:'proof/listen',hour:'golden',story:'main_04_bones',sequence:['quiet','flick','listen','release','wide'],
  async setup(M,A){
    this.c=await MS.camel(M,A,-60,14,0);
    const {x,y,z}=this.c.pos;
    const target=this.c.pos.clone();
    this.c.body.point('head',target);
    this.focus=target.toArray();
    M.cam({pos:[x+.08,target.y+.236,target.z+.69],at:[target.x,target.y+.052,target.z+.16],fov:A.g.camera.aspect<.8?64:38});
    await M.frames(4);
  },
  async take(key,M,A){
    const c=this.c,{x,y,z}=c.pos;
    if(key==='flick') this.fin=A.spawn('burrower',x-16,z-6,{level:5,yaw:-Math.PI/2,aggro:false});
    if(key==='wide')M.cam({pos:[x-2,y+4.18,z+2],at:[x-8,y+1,z-4],fov:71});
    let n=0;
    if(key==='flick')while(n<40 && Math.abs(c.body.pose.listening)<.68){await M.step(1); n++;}
    else await M.step(key==='quiet'?2:key==='listen'?10:key==='release'?23:5);
    const e=this.fin;
    return {cue:c.body.pose.listening,focus:this.focus,pitch:c.pitch,yaw:c.yaw,frames:n,eye:A.g.camera.position.toArray(),at:c.pos.toArray(),
      mounted:c.playerRiding,source:e&&{id:e.id,position:e.pos.toArray(),buried:e.buried,speed:e.vel.length()}};
  }
});

// Mount, draw, aim, put away, turn onto the road, step off, turn
// back into the saddle, then jump clear. Only the loadout and opening
// position are staged. Keep the real chase and first person transitions.
MEDIA_SHOTS.push({
  id:'play/post',hour:'golden',story:'main_04_bones',keep:true,
  sequence:[28,45,73,103,142,181,224,258,288,351,376,392,408,428,458,524,548,553,570,602,651,693,741],
  async setup(M,A){
    const g=A.g,i=g.input;
    A.clear();
    duelKit(A,10);
    g.cheat.mounts();
    const a=A.face(-67,13,-127,26);
    const c=this.c=g.camels.owned;
    A.place(-67,13,a);
    c.placeAt(-67+Math.cos(a)*1.5,13-Math.sin(a)*1.5,a);
    g.cam.snap(a,-.125);
    this.start=g.time.frame;
    this.events=[];
    for(const name of ['mount:on','mount:off','combat:shoot','camera:mode'])
      g.events.on(name,ev=>this.events.push([g.time.frame-this.start,name,ev.mode]));
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      i.virtualPress('interact',n===10||n===355||n===381||n===662||n===711);
      i.virtualPress('swap',n===77||n===110||(n>=172&&n<217)||n===608||n===637);
      i.virtualPress('attack',n>137&&n<162);
      A.stick(n>=198&&n<284?{x:n<248?-.39:.61,y:1}:n>422&&n<510?{x:0,y:1}:null);
      i.virtualPress('dash',n>=220&&n<267);
      i.virtualPress('jump',n>=522&&n<553);
    });
    await M.frames(21);
  },
  async take(frame,M,A){
    const g=A.g,c=this.c,rig=g.playerRig;
    const dn=frame-(g.time.frame-this.start);
    if(dn>0)await M.step(dn);
    const v=c.pos.clone(),head=rig.body.bones.head.localToWorld(v.set(0,.083,-.079));
    const low=c.pos.clone().project(g.camera);
    const eye=head.distanceTo(g.camera.position),crown=head.project(g.camera).toArray();
    return {time:g.time.frame-this.start,mounted:g.camels.phase,motor:g.motor.state,speed:c.speed,
      mode:g.cam.mode,stance:g.combat.stance,fp:g.cam.fpBlend,head:crown,step:low.y,eye,
      loops:rig.reins?.mesh.visible,events:this.events.splice(0),pos:g.motor.pos.toArray()};
  }
});

// Side-on fitting of the normal hop, grounded step and leap. Measure
// every frame too. The aim, camera and input test lives at play/post.
MEDIA_SHOTS.push({
  id:'proof/vault',hour:'golden',story:'main_04_bones',
  sequence:[6,17,21,25,28,32,43,64,67,69,72,75,79,85,123,146,148,151,157,169,190,220],
  async setup(M,A) {
    const g=A.g,i=g.input;
    A.clear(); g.cheat.mounts();
    const a=A.face(-67,13,-127,26);
    const c=this.c=g.camels.owned;
    A.place(-67,13,a);
    c.placeAt(-67+Math.cos(a)*1.5,13-Math.sin(a)*1.5,a);
    const at=(x,y,z)=>[c.pos.x+Math.sin(a)*z+Math.cos(a)*x,c.pos.y+y,c.pos.z+Math.cos(a)*z-Math.sin(a)*x];
    M.cam({pos:at(-5.54,2.14,4.81),at:at(-.6,1.75,.12),fov:45});
    this.start=g.time.frame;
    this.trail=[];
    const b=g.playerRig.body.bones,v=c.pos.clone();
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      i.virtualPress('interact',n===10||n===65||n===90);
      i.virtualPress('jump',n===146);
      this.trail.push([n,...b.hips.getWorldPosition(v).toArray(),...b.footL.getWorldPosition(v).toArray(),...b.footR.getWorldPosition(v).toArray(),g.camels.phase]);
    });
    await M.frames(4);
  },
  async take(frame,M,A) {
    const dn=frame-(A.g.time.frame-this.start);
    if(dn>0)await M.step(dn);
    return {n:frame,trail:this.trail.splice(0),status:A.g.motor.state,phase:A.g.camels.phase};
  }
});

// Progress journal. Production geometry, lights and sky. Compose a
// landscape with the courier to the right and a clear left horizon.
for(const hour of ['dawn','golden','dusk']) MEDIA_SHOTS.push({
  id:'journal/'+hour,hour,story:'main_03_first_voice',hud:false,
  sequence:['sight','rim','sand','razor','trail','ridge','salt','red','cross','sunset'],
  async setup(M,A){
    A.clear();
    A.god(true);
    A.place(16,185,0);
    await M.step(30);
  },
  async take(key,M,A) {
    const [x,z,tx,tz,d,h,rise,fov,look]=({
      sight:[20,180,138,-178,3.17,.98,1.3,42,.35],
      rim:[24,176,79,-118,4.2,1.6,1.37,37,.71],
      sand:[-168,140,-102,106,3.2,1.64,1.24,41,.56],
      razor:[-168,140,-102,106,4.52,1.52,1.04,43,.56],
      trail:[-168,140,-94,74,5.18,1.53,1.02,44,.75],
      cross:[-165,138,-118,101,4.32,1.68,1.04,43,.52],
      red:[131,-5,186,-1,4.1,.88,1.35,42,.51],
      ridge:[-161,156,-212,114,3.2,1.64,1.23,38,.47],
      salt:[-99,-64,-49,-127,4.1,1.1,1.23,40,.89],
      sunset:[-168,140,-108,156,3.84,1.39,1.13,43,.91],
    })[key];
    const a=A.face(x,z,tx,tz),c=Math.cos(a),s=Math.sin(a),p=A.g.motor.pos;
    A.place(x,z,a+look);
    await M.step(36);
    const side=-d*Math.tan(fov*Math.PI/360)*.72;
    const eye=[p.x+s*d+c*side,p.y+h,p.z+c*d-s*side];
    const at=[p.x+c*side,p.y+rise,p.z-s*side];
    M.cam({pos:eye,at,fov});
    await M.step(12);
    return {key,eye,at,fov,hero:p.toArray()};
  }
});

// The same mounted eye checks the windward turn in day, sand and darkness.
MEDIA_SHOTS.push({
  id:'proof/razor-waymarks',hour:'noon',story:'main_03_first_voice:razor',
  sequence:['day','storm-before','storm','night','landing'],
  async setup(M,A) {
    const g=A.g;
    A.clear();
    g.cheat.mounts();
    const yaw=A.face(-152.2,42.8,-164,49);
    const c=this.c=g.camels.owned;
    A.place(-152.2,42.8,yaw);
    c.placeAt(-152.2,42.8,yaw);
    if(!g.camels.startMount(c))throw Error('Could not stage the mounted eye');
    this.waymarks=['Bone Road gate stake','Bone Road camp and low-sand pennants','Razor windward stakes']
      .map(name=>g.scene.getObjectByName(name)).filter(Boolean);
    M.cam({yaw,pitch:-.06});
    await M.frames(42);
  },
  async take(key,M,A) {
    for(const mesh of this.waymarks)mesh.visible=key!=='storm-before';
    const storm=key.startsWith('storm');
    await A.hour(storm?'dusk':key==='night'||key==='landing'?'night':'noon');
    await A.weather(storm?{kind:'storm',intensity:.73}:'clear');
    if(key==='landing'){
      this.c.placeAt(-161.6,67.9,A.face(-161.6,67.9,-157.08,75.1));
      M.cam({yaw:this.c.yaw,pitch:-.08});
    }
    await M.step(38);
    const g=A.g;
    const pin=g.quests.getWaypoints().find(p=>p.kind==='main');
    const turn=pin&&g.routes.routeTo({...pin,name:pin.label,id:pin.questId});
    return {weather:g.weather.kind,night:g.weather.night,waymarks:this.waymarks.length,next:turn?.next,camel:this.c.pos.toArray()};
  }
});

// The same looking-up eye before and after the marked haulway, then its actual landings.
MEDIA_SHOTS.push({
  id:'proof/erg-haulway',hour:'golden',story:'main_03_first_voice:spire_fight',
  sequence:['wash-before','wash','shelf','sling','tally','descent'],
  async setup(M,A) {
    A.clear();
    this.haul=A.g.scene.getObjectByName('Erg haulway');
    if(!this.haul)throw Error('Missing Erg haulway');
    await M.frames(3);
  },
  async take(key,M,A) {
    const view={
      wash:[[-199.9,226,1.65],[-193.3,210.5,2.85],59],
      shelf:[[-196.2,209.1,1.68],[-184.3,202.2,4.35],52],
      sling:[[-189.6,203.2,2.34],[-184.3,201.57,4.12],55],
      tally:[[-167.2,202.85,1.2],[-164.8,201.14,.84],45],
      descent:[[-171.9,201.25,1.68],[-179.9,216.2,1.42],59],
    };
    this.haul.visible=key!=='wash-before';
    const [eye,at,fov]=view[key==='wash-before'?'wash':key];
    const read=([x,z,lift])=>[x,A.g.terrain.heightAt(x,z)+lift,z];
    const span=Math.hypot(eye[0]-at[0],eye[1]-at[1]);
    const hold=key==='descent'?0:4.2/span;
    A.place(eye[0]+(eye[0]-at[0])*hold,eye[1]+(eye[1]-at[1])*hold,A.face(eye[0],eye[1],at[0],at[1]));
    M.cam({pos:read(eye),at:read(at),fov});
    await M.step(12);
    return {key,eye:read(eye),at:read(at),fov,tris:this.haul.children[0]?.geometry.index.count/3};
  },
});

// Onnoway’s archive recorded from the same street, shelf and reading mark.
MEDIA_SHOTS.push({
  id:'proof/onnoway-archive', hour:'golden', keep:true,
  sequence:['arrival','court','door','desk','old-wall','rubbings','new-wall','night'],
  async setup(M,A) {
    A.story('main_02_lastwater:archivist');
    A.place(-12.22,-2.77,A.face(-12.22,-2.77,-16,-6));
    M.cam({yaw:A.face(-12.22,-2.77,-16,-6),pitch:-.105});
    await M.step(34);
  },
  async take(key,M,A) {
    const views={
      court:[[-13.07,-11.22,-3.79],[-16.7,-11.04,-8.44],57],
      door:[[-19.56,-11.23,-5.45],[-17.05,-11.34,-9.48],58],
      desk:[[-12.61,-11.22,-6.54],[-14.37,-11.95,-8.46],51],
      'old-wall':[[-18.47,-11.26,-6.52],[-17.95,-11.43,-9.36],55],
      rubbings:[[-17.69,-11.21,-5.47],[-16.02,-11.51,-8.06],54],
      'new-wall':[[-13.15,-11.22,-5.48],[-15.13,-11.54,-8.10],55],
      night:[[-13.07,-11.22,-3.79],[-16.7,-11.04,-8.44],57],
    };
    if(key==='rubbings'){
      for(let i=1;i<=12;i++) A.g.collectibles.collect('tablet_'+String(i).padStart(2,'0'));
      A.story('side_rubbings:twelve');
      A.g.cheat.complete('side_rubbings');
    }
    if(key==='new-wall'){
      A.g.story.set('sleeper_defeated');
      for(const id of ['spire_erg','spire_wormgrave','spire_glass','spire_redwall']) A.g.story.set('spire_lit:'+id);
      A.g.story.set('game_complete');
    }
    if(key==='night')await A.hour('night');
    if(key!=='arrival'){
      const [pos,at,fov]=views[key];
      M.cam({pos,at,fov});
    }
    await M.step(key==='rubbings'?66:key==='night'?128:32);
    const g=A.g, per=g.npcs.get('onnoway');
    return { courier:g.motor.pos.toArray(),per:per?.pos.toArray(),task:per?.task,
      tablets:g.collectibles.counts().tablet.have, newWall:g.story.has('game_complete') };
  },
});

// The same last steps before Rahe, then both sides of the public front.
MEDIA_SHOTS.push({
  id:'proof/warden-hall', hour:'golden', keep:true,
  sequence:['arrival','tally','porch','east','west','return','night','ledger'],
  async setup(M,A) {
    A.story('main_02_lastwater:warden');
    A.place(-8,14,A.face(-8,14,-4,4));
    M.cam({yaw:A.face(-8,14,-4,4),pitch:-.08});
    await M.step(36);
  },
  async take(key,M,A) {
    const views={
      tally:[[-4.83,-11.21,7.19],[-3.81,-11.67,3.59],49],
      porch:[[2.33,-11.07,6.64],[-1.4,-10.84,-.34],58],
      east:[[7.56,-11.23,2.74],[2.01,-10.10,-3.2],58],
      west:[[-10.09,-11.27,3.82],[-3.44,-10.75,-.12],55],
      return:[[-3.08,-11.19,.01],[-7.19,-12.15,9.27],57],
      night:[[-5.52,-11.22,8.72],[-2.8,-11.48,1.33],58],
      ledger:[[-4.21,-11.51,1.47],[-3.48,-11.83,-.75],54],
    };
    if(key==='night') await A.hour('night');
    if(key==='ledger') await A.hour('golden');
    if(key==='tally'){
      A.place(-4.98,7.51,A.face(-4.98,7.51,-4,4));
      A.g.events.emit('story:cue',{id:'rahe_counts'});
    }
    if(key!=='arrival'){
      const [pos,at,fov]=views[key];
      M.cam({pos,at,fov});
    }
    await M.step(key==='night'?132:24);
    const g=A.g, rahe=g.npcs.get('rahe'), p=g.motor.pos;
    return {courier:p.toArray(), rahe:rahe?.pos.toArray(), task:rahe?.task, counting:g.life.opening.counting,
      bayu:g.life.people.find(w=>w.def.id==='bayu')?.pos.toArray()};
  },
});

// The first street turn, then working height at the two racks and the practice eye.
MEDIA_SHOTS.push({
  id:'proof/nettle-shop', hour:'golden',
  sequence:['approach','alley','counter','range','working','hands','night','night-work','range-live'],
  async setup(M,A) {
    A.clear();
    A.place(-23.21045,3.14912,.757139,-12.95273);
    M.cam({yaw:.757139,pitch:-.06});
    await M.step(28);
  },
  async take(key,M,A) {
    const marks={
      alley:[[-19.41,-11.1,6.37],[-23.65,-11.56,2.9],55],
      counter:[[-25.15,-11.12,3.85],[-22.12,-11.95,.31],56],
      range:[[-28.98,-11.09,3.39],[-26.81,-10.87,-.98],54],
      working:[[-26.39,-11.32,2.35],[-23.92,-11.75,2.05],48],
      hands:[[-22.96,-11.39,.69],[-24.11,-11.72,1.98],51],
      'night-work':[[-26.65,-11.39,3.64],[-24.60,-11.65,3.36],55],
      'range-live':[[-28.98,-11.09,3.39],[-26.81,-10.87,-.98],54],
      night:[[-25.15,-11.12,3.85],[-22.12,-11.90,.31],56],
    };
    if(key==='night')await A.hour('night');
    if(key==='range-live'){
      await A.hour('golden');
      A.story('main_02_lastwater:load');
      A.place(-22.79046,3.84154,.757139,-12.94789);
    }
    if(key!=='approach'){
      const [pos,at,fov]=marks[key];
      M.cam({pos,at,fov});
    }
    if(key==='night-work')await M.step(180);
    else await M.step(key==='night'?108:24);
    const a=A.g.npcs.get('nettle');
    const load=A.g.worldState.lesson.load;
    return { pos:A.g.motor.pos.toArray(),camera:A.g.camera.position.toArray(),nettle:a?.pos.toArray(),task:a?.task,
      braid:A.g.scene.getObjectByName('Nettle’s working braid')?.visible,
      load:{active:load.active,caught:load.caught,pos:load.pos.toArray()} };
  },
});

// Perimeter assembly, including the closing sightline of the real slide.
MEDIA_SHOTS.push({
  id:'proof/perimeter',hour:'noon',story:'main_02_lastwater:brask',
  sequence:['slide','east-inner','east-outer','south-inner','south-outer','south-foot','west-inner','night'],
  async setup(M,A) {
    A.clear();
    A.place(19.90857,-8.44072,-1.77,-12.97513);
    await MS.lens(M,A,[14.90155,-9.67603,-9.05370],[33.60714,-15.65634,-5.26730],{fov:57.72075});
  },
  async take(key,M,A) {
    const marks={
      slide:[[14.90155,-9.67603,-9.05370],[33.60714,-15.65634,-5.26730],57.72075],
      'east-inner':[[24.8,-10.24,-3.63],[36.2,-10.25,-3.22],55],
      'east-outer':[[47.7,-9.45,-8.63],[36.35,-10.48,-5.73],60],
      'south-inner':[[-9.1,-9.77,48.2],[-2,-10.17,59.52],57],
      'south-outer':[[-1.6,-8.81,72.1],[-4.6,-10.82,59.4],57],
      'south-foot':[[3.2,-11.28,66.5],[.35,-9.8,59.88],58],
      'west-inner':[[-41.3,-9.61,29.21],[-56.98,-11.2,32.2],57],
      night:[[-9.1,-9.77,48.2],[-2,-10.17,59.52],57],
    };
    if(key==='night')await A.hour('night');
    const [pos,at,fov]=marks[key];
    M.cam({pos,at,fov});
    await M.step(26);
    return {pos,at,fov};
  }
});

// One walk around the market palm and the light under it. Include a
// reverse view of the stall and a wide orbit away from the target view.
MEDIA_SHOTS.push({
  id:'proof/grove',hour:'golden',story:'main_02_lastwater',
  sequence:['step','bank','trunk','spray','bend','higher','down','reverse','across','bird'],
  async setup(M,A) {
    await MS.lens(M,A,[-4,3,34],[-28,1,16],{fov:50});
    this.height=A.g.terrain.heightAt(-12.8,24.6);
  },
  async take(key,M,A) {
    const shots={
      step:[[-9.16,1.68,22.1],[-22,1.26,20],55],
      bank:[[-10.035,1.65,25.53],[-13.4,2.8,24.6],61],
      trunk:[[-11.8,1.68,24.97],[-12.82,1.53,24.59],42],
      spray:[[-10.9,2.61,26.5],[-13.5,7.57,24.91],54],
      bend:[[-10.9,2.61,26.5],[-13.5,7.57,24.91],54],
      higher:[[-11.21,7.38,25.1],[-13.57,7.48,24.94],53],
      down:[[-18,9.93,22.3],[-13,4.9,24.6],65],
      reverse:[[-17,1.14,15.68],[-7,1.66,27.2],57],
      across:[[-28,1.12,20],[-9.6,1.65,26.2],51],
      bird:[[-4,18.16,10],[-21,2,20],59],
    };
    const [p,t,f]=shots[key];
    const eye=([x,y,z])=>[x,this.height+y,z];
    const pos=eye(p),at=eye(t),fov=f*(M.v==='p'?1.35:1);
    M.cam({pos,at,fov});await M.step(key==='bend'?42:4);
    const a=A.g;
    return {pos,at,fov,ground:a.terrain.heightAt(p[0],p[2]),time:a.time.frame};
  },
});

// A portrait player walking to Tamsin met a brass lantern as wide as
// half the display. Keep the game lens and cutaway enabled for the test.
MEDIA_SHOTS.push({
  id:'proof/lantern',hour:'noon',story:'main_02_lastwater:warden',keep:true,
  sequence:['south','approach','lamp','pass','door'],
  async setup(M,A) {
    A.story('main_02_lastwater:warden');
    const g=A.g,t=18/29;
    const x=3.8-t*14.4,z=19.4-t*14;
    const y=g.terrain.heightAt(3.8,19.4)*(1-t)+g.terrain.heightAt(-10.6,5.4)*t+
      4.4-(.35+Math.hypot(14.4,14)*.035)*Math.sin(t*Math.PI)-.21;
    this.lamp=g.motor.pos.clone().set(x,y,z);
    this.yaw=A.face(x,z,-4,4);
    let px=x+.67,pz=z-4.6;
    this.pitch=-.302;
    // Starting marks only. Centre the original obstacle at the height
    // of the normal follow boom and let the player walk past on camera.
    for(let j=0;j<4;j++){
      A.place(px,pz,this.yaw,g.terrain.heightAt(px,pz)+.03);
      M.cam({yaw:this.yaw,pitch:this.pitch});
      await M.step(12);
      const eye=g.camera.position;
      px+=x-eye.x+Math.sin(this.yaw)*.39-.046;
      pz+=z-eye.z+Math.cos(this.yaw)*.39;
      this.pitch+=(eye.y-y-.12)/5;
    }
    this.start=g.motor.pos.clone().setX(px).setZ(pz);
  },
  async take(key,M,A) {
    const g=A.g,d={south:-2.5,approach:-.54,lamp:0,pass:.34,door:1.08}[key],origin=this.start;
    const x=origin.x-Math.sin(this.yaw)*d,z=origin.z-Math.cos(this.yaw)*d;
    A.place(x,z,this.yaw,g.terrain.heightAt(x,z)+.03);
    M.cam({yaw:this.yaw,pitch:this.pitch});
    await M.step(14);
    return {origin:g.motor.pos.toArray(),eye:g.camera.position.toArray(),target:this.lamp.toArray(),
      range:this.lamp.distanceTo(g.camera.position),uv:this.lamp.clone().project(g.camera).toArray(),pitch:this.pitch};
  },
});

// Look along the steps, turn into the stall lights and look away. The
// reflection draw, surface, sun and culling all run in the ordinary game.
MEDIA_SHOTS.push({
  id:'proof/water',hour:'golden',story:'main_02_lastwater',
  sequence:['step','breeze','low','rim','glass','lamps','noon','dry'],
  async setup(M,A){
    await MS.lens(M,A,[-4,3,34],[-28,1,16],{fov:50});
    const pools=[];
    A.g.scene.traverse(m=>{if(m.name==='water')pools.push(m);});
    this.pool=pools.find(p=>p.geometry.getAttribute('position').getX(0)===-22);
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='lamps')await A.hour('night');
    if(key==='noon')await A.hour('noon');
    const terrace=[[-10.76,2.48,21.31],[-24,.22,20],46];
    const jug=[[-26,1.08,13.27],[-11.5,1.64,27.81],45];
    const shots={step:terrace,breeze:terrace,low:[[-14,.33,21],[-32,.8,17],48],
      rim:[[-16.54,1,20.74],[-13.5,.06,21],48],glass:jug,lamps:jug,noon:terrace,
      dry:[[-11.32,2.94,23.5],[8,7,31],50]};
    const [p,a,f]=shots[key];
    const level=this.pool.geometry.getAttribute('position').getY(0);
    const h=([x,y,z])=>[x,y+level,z];
    M.cam({pos:h(p),at:h(a),fov:f*(M.v==='p'?1.27:1)});
    await M.step(key==='breeze'?23:5);
    const u=this.pool.material.uniforms;
    const rt=u.uReflection.value;
    return {level,pos:h(p),at:h(a),reach:u.uReach.value,now:g.time.now,tex:rt?[rt.image.width,rt.image.height]:null};
  }
});

// Contacts come from the motor after the starting drop. Keep the same
// held eye for a clean comparison with the water at rest.
MEDIA_SHOTS.push({
  id:'proof/wade',hour:'golden',story:'main_02_lastwater',
  sequence:['air','entry','crest','spread','still','walk','heels','leave'],
  async setup(M,A){
    const g=A.g;
    const pools=[];
    g.scene.traverse(m=>{if(m.waves)pools.push(m);});
    this.pool=pools.find(m=>m.waves.x===-22);
    this.waves=this.pool.waves;
    this.evt=[];
    this.mark=g.time.frame;
    g.events.on('fx:spawn',e=>{
      if(e.kind==='pool_entry')this.evt.push([g.time.frame-this.mark,e.kind,e.y,e.scale,...g.motor.pos.toArray()]);
    });
    for(const id of ['player:footstep','player:land'])g.events.on(id,e=>{
      this.evt.push([g.time.frame-this.mark,id,e.surface,e.speed??e.impact,...g.motor.pos.toArray()]);
    });
    await MS.lens(M,A,[-4,3,34],[-28,1,16],{fov:50});
    this.evt.length=0;
  },
  async take(key,M,A){
    const g=A.g,m=g.motor,w=this.waves,p=m.pos,y=w.level;
    if(key==='air'){
      A.place(-14.76,22.55,Math.PI/2,y+2.6);
      M.cam({pos:[-13.92,y+1.98,17.35],at:[-14.76,y+.2,22.55],fov:41});
      await M.step(2);
    }
    if(key==='entry'){
      for(let i=0;i<84&&!w.hits;i++)await M.step(1);
      await M.step(1);
    }
    if(key==='crest')await M.step(7);
    if(key==='spread')await M.step(20);
    if(key==='still')await M.step(225);
    if(key==='walk'){
      A.stick({x:0,y:1});
      await M.step(28);
    }
    if(key==='heels'){
      await M.step(32);
      A.stick(null);
      M.cam({pos:[p.x+1.3,y+1.95,p.z-3],at:[p.x,y+.1,p.z],fov:55});
      await M.step(3);
    }
    if(key==='leave')await M.step(81);
    return {steps:this.evt.splice(0),player:p.toArray(),ground:g.terrain.heightAt(p.x,p.z),
      bodies:this.pool.userData.reflectedBodies,active:w.active,hits:w.hits,brushes:w.brushes,version:w.map.version,level:y,state:m.state,surface:m.surface};
  }
});

// Lastwater's sand run. The first two angles retrace the walk from
// Patience to Brask. Include the crest, the way down and the way out.
MEDIA_SHOTS.push({
  id:'proof/chute',hour:'noon',story:'main_02_lastwater:brask',
  sequence:['pen','yard','south','foot','crest','lip','track','toe','north','dawn'],
  async setup(M,A){
    await MS.lens(M,A,[18,3,4],[-28,6,-14],{fov:54});
  },
  async take(key,M,A){
    const pen=[[25.3,-10.68,10.9],[-22,1.8,-15],49];
    const marks={
      pen,yard:[[17.7,-10.82,4.35],[-23,1,-15],56],
      south:[[-6,-10.72,-4.5],[-16,4.5,-17],64],
      foot:[[10.5,-11.31,-14.28],[-9,-2.72,-19],66],
      crest:[[-35.2,16,-10.1],[-26,14.7,-16],62],
      lip:[[-30.64,16.45,-13.18],[-24.1,13.6,-16.9],62],
      track:[[-23,14.5,-17],[-9,1.34,-19],67],
      toe:[[-3.1,-3.9,-19.51],[9,-12.36,-14.7],64],
      north:[[-7,3,-39.3],[-17,3,-21],61],
      dawn:pen,
    };
    if(key==='dawn')await A.hour('dawn');
    const [pos,at,f]=marks[key],fov=f*(M.v==='p'?1.37:1);
    M.cam({pos,at,fov});await M.step(5);
    return {pos,at,fov};
  },
});

// Start on the summit. Hold down the stick and surf, then let go in
// the runout. No ground corrections, snaps or directed camera moves.
MEDIA_SHOTS.push({
  id:'proof/sand-run',hour:'noon',story:'main_02_lastwater:brask',keep:true,
  sequence:[9,42,63,87,109,131,159,190,217,251,294,340],
  async setup(M,A) {
    const g=A.g;
    A.clear();
    A.story(this.story);
    const a=A.face(-31.1,-13.16,-26.8,-15.48);
    A.place(-31.1,-13.16,a,14.42);
    g.cam.snap(a,-.28);
    await M.step(20);
    this.start=g.time.frame;
    this.trail=[];
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const p=g.motor.pos,frame=g.time.frame-this.start;
      const [x,z]=p.x<-28?[-26.8,-15.48]:p.x<-24?[-22.4,-17.39]:
        p.x<-18?[-13,-19.16]:p.x<-9?[-5,-19.12]:p.x<0?[4,-17.44]:[12,-14];
      const angle=Math.atan2(p.x-x,p.z-z)-g.cam.yaw;
      const k=frame<=295&&p.x<9.66?1:0;
      g.input.virtualMove(-Math.sin(angle)*k,Math.cos(angle)*k);
      g.input.virtualPress('slide',frame>27&&p.x<7&&frame<=285);
      this.trail.push([frame,...p.toArray(),g.motor.state,g.motor.speed,g.motor.surface,g.motor.grounded,g.cam.pitch,g.cam.yaw]);
    });
  },
  async take(n,M,A){
    const g=A.g;
    await M.step(Math.max(0,this.start+n-g.time.frame));
    return {n,trail:this.trail.splice(0),pos:g.motor.pos,eye:g.camera.position};
  }
});

// West of Lastwater. Start the Kettle String on its outbound leg, put
// the courier in that lane and let a drover and two pack animals pass.
MEDIA_SHOTS.push({
  id:'proof/passing',hour:'night',story:'main_03_first_voice:razor',keep:true,
  sequence:['drover','first','eye','pack','head','past','crossing','aside'],
  async setup(M,A){
    const g=A.g;
    A.story('main_03_first_voice:razor');
    const train=this.train=g.caravans.list.find(c=>c.id==='kettle');
    train.ambush({x:-53,z:9.92});
    train.resume();
    train.v=1.5;
    const q=train.sample(train.s+7,{});
    const yaw=this.yaw=Math.atan2(-q.tx,-q.tz);
    A.place(q.x,q.z,yaw,g.terrain.heightAt(q.x,q.z)+.04);
    M.cam({yaw,pitch:-.094});
    await M.step(16);
    if(!train.members[0].actor)throw Error('No lead on the west road');
  },
  async take(key,M,A){
    const g=A.g,train=this.train;
    const d={drover:60,first:29,eye:37,pack:34,head:35,past:29,crossing:37,aside:24}[key];
    if(key==='drover') M.cam({yaw:this.yaw,pitch:-.094});
    if(key==='crossing') M.cam({yaw:this.yaw+.89,pitch:-.15});
    if(key==='aside') M.cam({yaw:this.yaw+1.93,pitch:-.13});
    await M.step(d);
    const p=g.motor.pos;
    const markers=train.members.map(m=>({id:m.index,kind:m.kind,
      position:[m.x,m.y,m.z],speed:m.speed,
      relative:p.clone().set(m.x,m.y+1.26,m.z).project(g.camera).toArray()}));
    return {p:p.toArray(),yaw:this.yaw,markers};
  }
});

// A reverse view from the same road puts the full pack train, palms,
// near guards and a second string behind the crowded arch in one frame.
MEDIA_SHOTS.push({
  id:'proof/west-arch',hour:'night',story:'main_03_first_voice:razor',keep:true,
  sequence:['arch','right','left','town','day'],
  async setup(M,A){
    const g=A.g;
    A.story('main_03_first_voice:razor');
    const train=g.caravans.list.find(c=>c.id==='kettle');
    train.ambush({x:-53,z:9.92});
    train.resume();
    train.v=1.5;
    const q=train.sample(train.s+2.1,{});
    const yaw=this.yaw=Math.atan2(-q.tx,-q.tz);
    A.place(q.x,q.z,yaw,g.terrain.heightAt(q.x,q.z)+.04);
    M.cam({yaw,pitch:-.094});
    await M.step(16);
  },
  async take(key,M,A){
    if(key==='day') await A.hour('golden');
    const angle={arch:0,right:-.37,left:.23,town:-.08,day:-.08}[key];
    M.cam({yaw:this.yaw+Math.PI+angle,pitch:-.125});
    await M.step(key==='arch'?4:20);
    return {p:A.g.motor.pos.toArray()};
  },
});

// The lip of the well and its working edge. Keep the loading step,
// shadowed ground, low reed fan and nearest foot rings in the frame.
MEDIA_SHOTS.push({
  id:'proof/bank',hour:'golden',story:'main_02_lastwater',
  sequence:['climb','waterline','fan','gust','pots','drink','shade','sun','night'],
  async setup(M,A) {
    await MS.lens(M,A,[-4,3,34],[-28,1,16],{fov:50});
  },
  async take(key,M,A) {
    const g=A.g;
    if(key==='shade')await A.hour('noon');
    if(key==='night')await A.hour('night');
    const fan=[[-11.7,1.04,24.34],[-14.46,1.03,26.53],56];
    const step=[[-15.16,1.28,20.29],[-11.4,.45,18.56],57];
    const street=[[-6.8,2.93,31.93],[-14.5,1.97,26.7],56];
    const shots={
      climb:step,waterline:[[-13.45,.33,17.3],[-12.15,.08,18.61],51],
      fan,gust:fan,pots:[[-8.74,2.03,30.53],[-9.67,1.46,31.25],51],
      drink:[[-10.84,2.77,28.36],[-12,2.06,29.37],53],
      shade:street,sun:[[-24,2.34,13],[-12,1.12,23],62],night:street,
    };
    const [p,a,f]=shots[key],level=([x,y,z])=>[x,y-14.1,z];
    const pos=level(p),at=level(a),fov=f*(M.v==='p'?1.34:1);
    M.cam({pos,at,fov});await M.step(key==='gust'?53:4);
    return {pos,at,fov,eyeHeight:pos[1]-g.terrain.heightAt(p[0],p[2]),now:g.time.now};
  },
});

// A whole serving cycle from the customer's eye. Observe the live worker,
// attachment and cup. The stage owns the camera, never the job or the hand.
MEDIA_SHOTS.push({
  id:'proof/pour', hour:'golden', story:'main_02_lastwater',
  sequence:['reach','lift','turn','tip','pour','stop','lower','cup','reverse','lamp','night-pour','waterline','rest'],
  async setup(M,A) {
    await MS.lens(M,A,[-11.01,-11.27,28.21],[-11.93,-11.82,29.75],{fov:42,abs:true,hero:[-9,27]});
    this.y=A.g.terrain.heightAt(-12,29.9);
  },
  async take(key,M,A) {
    const g=A.g, a=g.npcs.get('fenn');
    const held=a.body.traveler.prop;
    const v=a.pos.clone(), axis=a.pos.clone(), w=a.pos.clone();
    const rail=g.scene.getObjectByName('lastwater:fenn-serve');
    const small=t=>Math.round(t*10000)/10000;
    const phase=()=>((a.body.pose.taskTime??0)/2.8+.291)%1;
    const survey=()=>{
      const engaged=a.body.point('tool_tip',v);
      held.localToWorld(axis.set(0,0,0));
      const dx=v.x+11.95,dz=v.z-29.714;
      let clearance=10;
      const p=held.geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        held.localToWorld(w.fromBufferAttribute(p,i));
        if((w.x+11.95)**2+(w.z-29.714)**2<.171**2)clearance=Math.min(clearance,w.y-this.y-1.066);
      }
      const t=a.body.body.bones.handR.getWorldPosition(w).toArray();
      return [phase(),Number(engaged),v.x,v.y,v.z,axis.x,axis.y,axis.z,v.y-axis.y,Math.hypot(dx,dz),
        clearance,Number(rail.visible),...t].map(small);
    };
    if(key==='lamp')await A.hour('night');
    const turn=key==='reverse', close=key==='cup';
    if(turn) M.cam({pos:[-13.35,-11.53,29.1],at:[-11.98,-11.76,29.77],fov:47});
    if(close) M.cam({pos:[-11.46,-11.86,29.11],at:[-11.95,-11.91,29.74],fov:38});
    if(key==='lamp')M.cam({pos:[-9.31,-11.19,27.8],at:[-12,-11.59,29.72],fov:50});
    if(key==='night-pour')M.cam({pos:[-11.43,-11.48,28.01],at:[-12,-11.73,29.74],fov:42});
    if(key==='waterline'||key==='rest')M.cam({pos:[-11.66,-11.47,29.39],at:[-11.95,-11.97,29.714],fov:39});
    const target=[.012,.194,.341,.404,.545,.688,.817,.526,.51,.49,.57,.596,.534][this.sequence.indexOf(key)];
    const trace=[];
    for(let i=0;i<170;i++){
      await M.step(1);
      trace.push(survey());
      if(((phase()+1-target)%1)<.0061)break;
    }
    const {U}=await import('/src/render/atmosphere.ts');
    return {task:a.body.pose.task,base:this.y,stance:a.pos.toArray(),yaw:a.yaw,trace,
      lamps:U.uHearth.value.slice(2,2+U.uOilCount.value).map(p=>p.toArray())};
  },
});

// Fixed placements to inspect all three groundings. Exercise the real key,
// lever, 2.4 second connection, weather strike and quest completion.
for(const [index,side] of ['west','east','south'].entries())MEDIA_SHOTS.push({
  id:'proof/ground-'+side,hour:'dusk',keep:true,story:'main_06_third_voice:strike',
  sequence:['key','lever','half','reach','flare','wind','across'],
  async setup(M,A){
    const g=A.g;
    A.story(this.story);A.clear();A.god(true);
    if(g.singer.mode==='called')g.singer.dismiss();
    for(let j=1;j<=3;j++)g.story.set('set:glass_conductor_'+j);
    if(!g.rpg.hasItem('voice_key_glass'))g.rpg.addItem('voice_key_glass');
    const {GLASS_ACCESS,GLASS_CONDUCTOR_TIP}=await import('/src/world/spireAccess.ts');
    const {x,z}=GLASS_ACCESS.centre, socket=GLASS_ACCESS.socket;
    A.place(socket.x,socket.z,A.face(socket.x,socket.z,x,z));
    await M.step(18);
    if(!g.interact.use('spire_glass'))throw Error('Key refused');
    const site=g.interact.get('ground_'+side+'_conductor');
    const a=this.angle=Math.atan2(site.x-x,site.z-z);
    this.tip=[site.x,g.terrain.heightAt(site.x,site.z)+GLASS_CONDUCTOR_TIP,site.z];
    this.place=[site.x+1.9*Math.sin(a)-1.34*Math.cos(a),site.z+1.9*Math.cos(a)+1.34*Math.sin(a)];
    A.place(...this.place,a);
    g.cam.snap(a,.24);
    await M.step(24);
    this.strokes=[];
    this.off=g.events.on('fx:spawn',e=>{if(e.kind==='sky_fork')this.strokes.push([e.x,e.y,e.z]);});
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='lever'&&!g.interact.use('ground_'+side+'_conductor'))throw Error('Lever refused');
    if(key==='across'){
      const p=g.motor.pos,x=p.x-Math.sin(this.angle+.13)*63,z=p.z-Math.cos(this.angle+.13)*63;
      g.weather.strike(x,z,false);
    }
    await M.step(({key:1,lever:5,half:66,reach:67,flare:10,wind:30,across:4})[key]);
    const via=g.story.get('glass_grounded_via'),grounded=g.story.has('glass_grounded');
    if(key==='across')this.off();
    if(key==='flare'&&(!grounded||g.quests.status('main_06_third_voice')!=='done'||via!==index+1||!this.strokes.some(s=>s.every((n,i)=>Math.abs(n-this.tip[i])<.001))))
      throw Error('Strike missed the '+side+' conductor');
    return {side,via,grounded,tip:this.tip,strokes:this.strokes.slice(),status:g.quests.status('main_06_third_voice')};
  },
});

// Use the real load hook to set the same colliders as a player returning
// with the Heart. A raw cantorDead assignment only opens the visible door.
function restoreKeeperRoom(g){
  g.dungeon.load({...g.dungeon.state,cantorDead:true,chords:[true,true,true],
    doors:{door1:true,door2:true,door3:true},cleared:{hall:true,stair:true,loft:true}});
}

// Walk through the open supply door from the Cantor's side. Test both
// the legibility of the rope across the room and the real use prompt.
MEDIA_SHOTS.push({
  id:'proof/keeper-walk',hour:'golden',keep:true,story:'main_09_mountain_walks:climb_out',
  sequence:[0,26,52,78,106,135,160,190,225,270,320],
  async setup(M,A){
    const g=A.g;
    A.level(15,false);A.story(this.story);
    restoreKeeperRoom(g);
    const {exit_shortcut:p,supply_door:d}=g.dungeon.layout.points;
    A.place(d.x+4.6,d.z,Math.PI/2,d.y+.06);
    g.cam.snap(Math.PI/2,-.04);
    await M.frames(38);
    if(!g.dungeon.inside)throw Error('Missing Cantor chamber');
    if(!await M.freezeWhen(()=>true,6))throw Error('Cannot pause at door');
    this.start=g.time.frame;this.rope=p;this.stop=undefined;
    g.stage.update.push(dt=>{
      const f=g.time.frame-this.start;
      if(dt<=0||f>320)return;
      const pos=g.motor.pos;
      if(pos.x<p.x+2.15)this.stop??=f;
      const a=A.face(pos.x,pos.z,p.x+1,p.z)-g.cam.yaw;
      const k=this.stop===undefined?1:0;
      g.input.virtualMove(-Math.sin(a)*k,Math.cos(a)*k);
      const age=f-this.stop;
      g.input.virtualPress('interact',age>=20&&age<25);
    });
  },
  async take(t,M,A){
    const g=A.g;
    await M.step(Math.max(0,t-g.time.frame+this.start));
    const pos=g.motor.pos,inside=g.dungeon.inside;
    if(t===320&&(inside||!this.stop||!g.story.has('undercroft_escaped_with_heart')))
      throw Error('Failed supply crossing at '+pos.toArray().join(', '));
    return {pos:pos.toArray(),inside,stop:this.stop,state:g.uzur.state,age:g.uzur.stateT};
  }
});

MEDIA_SHOTS.push({
  id:'proof/keeper-mark',hour:'golden',keep:true,story:'main_09_mountain_walks:climb_out',
  sequence:['room','read','rim'],
  async setup(M,A){
    const g=A.g;
    A.level(15,false);A.story(this.story);
    restoreKeeperRoom(g);
    const p=g.dungeon.layout.points.supply_bed;
    A.place(p.x+.77,p.z+1.316,.18,p.y+.06);
    g.cam.snap(.18,-.275);
    await M.frames(55);
    clearReelSetupNotices(g);
    this.found=false;
    this.off=g.events.on('ui:toast',e=>{if(e.text?.includes('fine blue dust'))this.found=true;});
  },
  async take(key,M,A){
    const g=A.g;
    if(key==='read'){
      g.input.virtualPress('interact',true);
      await M.step(3);
      g.input.virtualPress('interact',false);
      await M.step(18);
      this.off();
      if(!this.found)throw Error('Keeper mark missed at '+g.motor.pos.toArray().join(', '));
    }else if(key==='rim'){
      const p=g.dungeon.layout.points.exit_rope;
      A.place(p.x+.78,p.z+1.7,.21,p.y+.06);
      g.cam.snap(.21,-.12);
      await M.step(37);
    }
    return {found:this.found,pos:g.motor.pos.toArray(),inside:g.dungeon.inside};
  }
});

// Ordinary lens at the Sink. The rope ends in the landing beneath the
// sand. Sample the west rim on the return and both approaches in daylight.
MEDIA_SHOTS.push({
  id:'proof/sink-rim',hour:'noon',keep:true,story:'main_08_undercroft:descend',
  sequence:['rim','road','lip','floor','west'],
  async setup(M,A){
    A.level(14,false);A.story(this.story);
    if(A.g.singer.mode==='called')A.g.singer.dismiss();
    clearReelSetupNotices(A.g);
  },
  async take(key,M,A){
    const g=A.g,spot=g.dungeon.surface();
    const [x,z,tx,tz,pitch]={
      rim:[spot.x,spot.z,64,96,-.46],road:[64,75,64,96,-.39],
      lip:[65,86,64,96,-.58],floor:[64,92,64,96,-.47],west:[53.25,96,55,101,.12],
    }[key];
    const yaw=A.face(x,z,tx,tz);
    A.place(x,z,yaw);g.cam.snap(yaw,pitch);
    await M.step(28);
    return {pos:g.motor.pos.toArray(),inside:g.dungeon.inside,under:g.U.uUnderground.value};
  }
});

// Continuous input down the north bank through the real descent prompt.
// Check that the gallery and its lighting come on only past the crossing.
MEDIA_SHOTS.push({
  id:'proof/sink-step',hour:'noon',keep:true,story:'main_08_undercroft:descend',
  sequence:[0,30,60,90,120,145,170,194,220,248,290,345],
  async setup(M,A){
    const g=A.g;
    A.level(14,false);A.story(this.story);
    if(g.singer.mode==='called')g.singer.dismiss();
    A.place(64,75,Math.PI);g.cam.snap(Math.PI,-.32);
    await M.frames(38);
    clearReelSetupNotices(g);
    if(!await M.freezeWhen(()=>true,6))throw Error('North rim checkpoint unavailable');
    this.start=g.time.frame;
    const halls=g.scene.getObjectByName('Undercroft • halls')?.parent;
    if(!halls)throw Error('Missing hall mesh');
    this.halls=halls;
    this.arrive=this.enter=undefined;
    this.prompts=[];
    g.events.on('ui:prompt',e=>this.prompts.push([g.time.frame-this.start,e.text]));
    g.stage.update.push(dt=>{
      const f=g.time.frame-this.start;
      if(dt<=0||f>345)return;
      if(g.dungeon.inside)this.enter??=f;
      const pos=g.motor.pos;
      const d=Math.hypot(pos.x-65,pos.z-96);
      if(d<1.85&&g.motor.speed<8)this.arrive??=f;
      const a=A.face(pos.x,pos.z,65,96)-g.cam.yaw;
      const brake=pos.z>87&&pos.z<96&&g.motor.speed>10&&g.motor.state==='slide';
      const k=this.arrive!==undefined?0:brake?-1:1;
      g.input.virtualMove(-Math.sin(a)*k,Math.cos(a)*k);
      const t=f-this.arrive;
      g.input.virtualPress('interact',t>=46&&t<53);
    });
  },
  async take(t,M,A){
    const g=A.g;
    const n=t-g.time.frame+this.start;
    if(n>0)await M.step(n);
    const y=g.motor.pos.y,inside=g.dungeon.inside,under=g.U.uUnderground.value,draw=this.halls.visible;
    const info={t,pos:g.motor.pos.toArray(),inside,under,draw,arrive:this.arrive,enter:this.enter,
      prompt:this.prompts,open:g.story.has('sink_open'),step:g.motor.state,speed:g.motor.speed,active:g.interact.nearest?.id};
    if(draw!==inside||(!this.enter&&!inside&&y< -21&&under>.01)||t===345&&(!this.enter||!inside||under<.94))
      throw Error('Surface to stair mismatch '+JSON.stringify(info));
    return info;
  }
});

// Two chapter saves, one north-bank mark. Test both sides of the
// four-Voice threshold without touching either render switch.
MEDIA_SHOTS.push({
  id:'proof/sink-seal',hour:'golden',keep:true,sequence:['buried','dust','exposed','east'],
  async setup(M,A){ A.level(14,false); },
  async take(key,M,A){
    const g=A.g,open=key!=='buried';
    if(key==='buried'||key==='dust')A.story(open?'main_08_undercroft:descend':'main_07_hollow_banner:climb');
    if(g.singer.mode==='called')g.singer.dismiss();
    if(key==='exposed')await M.step(164);
    const [x,z]=key==='east'?[68,96.5]:[65,91.4];
    const yaw=A.face(x,z,65,96.5);
    A.place(x,z,yaw);g.cam.snap(yaw,-.627);
    await M.step(18);
    const cover=g.scene.getObjectByName('Sink • open stair');
    const sand=g.terrainMesh.material.uniforms.uSinkOpen.value;
    const gate=g.interact.get('sink_descend');
    if(cover?.visible!==open||!!sand!==open||!!gate.enabled()!==open)throw Error('Sink surface and route disagree at '+key);
    return {open,sand,cover:cover.visible,inside:g.dungeon.inside,pos:g.motor.pos.toArray()};
  }
});

// Isolate the turn, the glare of an impact and the release on defeat.
// These are staged comparisons. Contact is injected at a known tick, and
// does not count as a combat clear. The intervening attacks run normally.
for(const role of ['warden','warden_gilded','echo','echo_discord'])MEDIA_SHOTS.push({
  id:'proof/watch-'+role.replace('_','-'),hour:'night',keep:true,
  sequence:[20,43,69,88,112,140,158,192,215,242,255,279,300,302,305,309,316,330,348,371],
  async setup(M,A){
    duelKit(A,12);
    const g=A.g, d=g.dungeon;
    const bell=role.startsWith('echo'), rare=role.includes('_');
    if(!d.beginCantorMemory())throw Error('Gallery unavailable');
    d.state.spawned.stair=true;
    const x=63.8,z=136.9,y=-54,sx=bell?58.3:57;
    const yaw=A.face(x,z,sx,z);
    A.place(x,z,yaw,y+.06);
    g.cam.snap(yaw,-.09);
    const e=this.guard=A.spawn(role,sx,z,{yaw:yaw+Math.PI,level:12,y,aggro:true,
      tag:'uc_stair',rank:rare?'rare':'normal'});
    this.start=g.time.frame;
    this.calls=[];
    g.combat.lockOn(e);
    g.events.on('fx:spawn',ev=>this.calls.push([g.time.frame-this.start,ev.kind,ev.scale]));
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      g.input.virtualMove(n>63&&n<=135?.75:n>164&&n<=192?-.65:0,0);
      if(n===300)e.takeDamage({attacker:g.player,amount:100000,kind:'arrow'});
    });
    await M.frames(4);
  },
  async take(f,M,A){
    const g=A.g,e=this.guard,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    if(f>=302&&e.alive)throw Error('Missed staged contact');
    const b=e.visual;
    return {action:e.atk?.id,phase:e.atkPh,t:e.atkT,pose:e.pose.action,open:e.pose.opening,
      bearing:e.pose.side,alive:e.alive,source:e.pos,player:g.motor.pos,
      tris:b?.mesh?.geometry.index.count/3,calls:this.calls.slice(-3)};
  },
});

// Material and pose studies on the stair. The moving takes above verify
// the same models under the ordinary camera and enemy clock.
for(const role of ['echo','echo_discord','warden','warden_gilded'])MEDIA_SHOTS.push({
  id:'proof/close-'+role.replace('_','-'),hour:'night',
  sequence:role.startsWith('echo')?['orbit','ring','volley','side','release','rest']:
    ['duty','face','left','right','close','lift','open','reverse','rush','knee'],
  async setup(M,A){
    const g=A.g,d=g.dungeon;
    d.state.spawned.stair=true;
    A.place(69,132,0,-53.96);
    await M.step(77);
    A.clear();
    const e=this.e=A.spawn(role,59,135,{y:-54,yaw:Math.PI,
      tag:'uc_stair',level:12,rank:role.includes('_')?'rare':'normal'});
    if(!e?.visual)throw Error('Guard missing');
    g.paused=true;
    e.root.position.set(59,-54,135);
    e.root.rotation.set(0,Math.PI,0);
    this.view=(a,r,y,aim,fov=39)=>{
      const back=M.v==='p'?r*1.96:r;
      M.cam({pos:[59+Math.sin(a)*back,y-54,135+Math.cos(a)*back],
        at:[59,aim-54,135],fov:M.v==='p'?fov*1.32:fov});
    };
    this.view(-.12,5.84,1.9,1.72);
    await M.step(3);
  },
  async take(key,M,A){
    const e=this.e,v=e.visual;
    const note=role.startsWith('echo'),open=key==='open'||key==='knee';
    const action=note?key==='rest'||key==='release'?'die':key==='orbit'?'idle':'cast':
      key==='lift'?'windup':key==='rush'?'charge':key==='knee'?'down':'idle';
    const beat=note?key==='ring'?'echo_ring':key==='volley'||key==='side'?'echo_pulses':undefined:
      role==='warden'?undefined:open?'ward_lower':'ward_guard';
    const telegraph=action==='windup'||action==='cast'?.78:0;
    const side=note?(e.rare?-1:1):key==='left'?-.62:key==='right'?.62:0;
    Object.assign(v.pose,{action,actionT:.83,telegraph,side,beat,dead:key==='rest'?1:key==='release'?.19:-1,
      power:e.rare?.35:.25,altitude:note&&key!=='rest'?1.3:0,opening:note?+!!beat:+open});
    for(let j=0;j<27;j++)v.update(1/60);
    e.root.updateMatrixWorld(true);
    if(note) {
      if(key==='rest')this.view(.42,2.7,1.93,.19,40);
      else this.view(key==='side'?1.24:-.26,3.23,key==='ring'?3.53:2.18,e.rare?2.5:2.3,40);
    }else{
      if(key==='face')this.view(-.25,2.3,2.38,2.48,35);
      else if(key==='close')this.view(.24,2.9,1.47,1.79,44);
      else this.view(key==='reverse'?2.57:key==='lift'?.45:.16,key==='lift'?6.7:5.8,
        key==='knee'?.95:1.38,key==='lift'?2.05:key==='knee'?.95:1.55);
    }
    await M.step(2);
    return {pose:beat,action,side,tris:v.mesh.geometry.index.count/3};
  },
});

// Look out from the foot of the Loft staircase. Keep the quest's own
// spawn positions, AI, weapons and ordinary chase camera for this pass.
MEDIA_SHOTS.push({
  id:'play/loft',hour:'night',keep:true,shake:true,
  sequence:[8,36,64,90,117,145,172,210,241,270,312,350],
  async setup(M,A){
    const g=A.g,d=g.dungeon,i=g.input;
    const x=71.85,z=148.52,yaw=A.face(x,z,68,157);
    A.place(x,z,yaw,-67.92);
    g.cam.snap(yaw,-.26);
    g.quests.deserialize({v:2,quests:[{id:'main_08_undercroft',stepId:'loft',status:'active'}]});
    d.state.chords[0]=d.state.chords[1]=true;
    d.state.cleared.hall=d.state.cleared.stair=true;
    d.signals.counterweight.set(2);
    duelKit(A,13);
    const group=this.group=g.spawner.scripted.filter(e=>e.tag==='uc_loft'&&e.alive);
    if(group.length!==5)throw Error('Expected a full Loft, found '+group.length);
    clearReelSetupNotices(g);
    this.start=g.time.frame;
    const e=group.find(e=>e.enemyId==='warden_gilded');
    if(!e)throw Error('No Gilded Warden');
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      if(f>=33&&f<110&&!g.combat.lockTarget)g.combat.lockOn(e);
      i.virtualMove(f>102&&f<181?1:0,f<85?1:f>180&&f<208?.85:0);
      i.virtualPress('dash',f>=110&&f<119);
      i.virtualPress('attack',f>74&&f%29<8);
      i.virtualPress('skill1',f>=195&&f<200);
    });
    await M.frames(4);
  },
  async take(f,M,A){
    const g=A.g,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    return {action:g.combat.action,player:g.motor.pos,hp:g.rpg.hp,room:g.dungeon.room?.id,
      lift:g.dungeon.signals.rackHeight(2,!!g.dungeon.state.cleared.loft),
      safe:g.threats.safe,boss:g.boss?.active,dialog:g.dialog?.isOpen,cleared:g.dungeon.state.cleared.loft,
      lock:g.combat.lockTarget?.enemyId,guards:this.group.map(e=>[e.enemyId,e.pos,e.hp,e.atk?.id,e.atkPh,e.mode])};
  }
});

// A four-kill Continue, with one hit point supplied to the last sentry.
// The single attack, last defeat, rack release and caption run in game.
MEDIA_SHOTS.push({
  id:'proof/loft-release',hour:'night',keep:true,
  sequence:[8,24,38,46,54,61,68,75,81,90,96,108,122,158],
  async setup(M,A){
    const g=A.g,d=g.dungeon;
    A.place(64,159.52,0,-67.92);
    g.cam.snap(0,.085);
    g.quests.deserialize({v:2,quests:[{
      id:'main_08_undercroft',stepId:'loft',status:'active',prog:[4],
      fallen:{'uc_loft:warden':1,'uc_loft:echo':3},
    }]});
    d.state.chords[0]=d.state.chords[1]=true;
    d.state.cleared.hall=d.state.cleared.stair=true;
    d.signals.counterweight.set(2);
    duelKit(A,13);
    const group=g.spawner.scripted.filter(e=>e.tag==='uc_loft'&&e.alive);
    if(group.length!==1||group[0].enemyId!=='warden_gilded')throw Error('Unexpected Continue');
    this.last=group[0];this.last.hp=1;
    clearReelSetupNotices(g);
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      g.input.virtualPress('attack',f>21&&f<30);
    });
    await M.frames(4);
  },
  async take(f,M,A){
    const g=A.g,n=f-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const d=g.dungeon;
    return {stance:g.combat.stance,action:g.combat.action,hp:this.last.hp,clear:!!d.state.cleared.loft,
      step:g.quests.currentStep('main_08_undercroft').id,height:d.signals.rackHeight(2,!!d.state.cleared.loft)};
  }
});

// Walk through the hanging bells, looking down the axis of the beam.
// Start with a cleared room. Strike each socket through its own prompt.
for(const chord of [1,2,3]) MEDIA_SHOTS.push({
  id:'play/chimes-'+chord,hour:'night',keep:true,
  sequence:[0,18,33,48,64,80,96,112,128,144,160,178,196,216,236,258,280],
  async setup(M,A){
    const g=A.g,d=g.dungeon,i=g.input;
    const row=this.row=d.layout.chimes.filter(c=>c.chord===chord);
    if(!row.length)throw Error('No sockets');
    A.story('main_08_undercroft:chord'+chord);
    for(let k=0;k<3;k++){
      d.state.chords[k]=k<chord-1;
      d.state.cleared[['hall','stair','loft'][k]]=k<chord;
    }
    d.signals.counterweight.set(chord-1);
    const {x,y,z}=row[0],yaw=-Math.PI/2;
    A.place(x-1.22,z,yaw,y+.08);
    g.cam.snap(yaw,-.14);
    await M.frames(32);
    A.clear();
    clearReelSetupNotices(g);
    this.start=g.time.frame+2;
    const struck=this.struck=[];
    g.events.on('world:interact',({id})=>{
      if(id.startsWith('uc_chime_'))struck.push([g.time.frame-this.start,id]);
    });
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start,p=g.motor.pos;
      const target=row[struck.length];
      i.virtualPress('interact',!!target&&Math.hypot(target.x-p.x,target.z-p.z)<1.04);
      i.virtualMove(0,f>0 && p.x<row.at(-1).x+1.14?.72:0);
    });
  },
  async take(frame,M,A){
    const g=A.g,d=g.dungeon,n=frame-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const h=g.motor.pos.clone();h.y+=1.36;
    if(M.hold || g.view.on) throw Error('A chime needs the free gameplay orbit');
    if(frame===this.sequence.at(-1) && (!d.state.chords[chord-1] ||
      this.struck.length!==this.row.length || this.struck.some(([,id],k)=>id!==this.row[k].id))) {
      throw Error('Missed a chime in gallery '+chord);
    }
    return {frame,player:g.motor.pos,eye:g.camera.position,screen:h.project(g.camera),
      notes:this.struck,armed:d.chimeEnabled(chord-1),complete:d.state.chords[chord-1],
      progress:d.chordProgress[chord-1],room:d.room?.id,hold:!!M.hold||!!g.view.on,
      next:g.quests.currentStep('main_08_undercroft')?.id};
  }
});

// Angles from the portrait journey. The body settles on the current
// floor and the unheld orbit chooses the eye, including arm compression.
MEDIA_SHOTS.push({
  id:'proof/loft-axis',hour:'night',keep:true,
  sequence:['first','second','third','fourth','empty','leaving','reverse','side'],
  async setup(M,A){
    A.story('main_08_undercroft:chord3');
    const d=A.g.dungeon;
    d.state.cleared.loft=true;
    d.state.chords[0]=d.state.chords[1]=true;
    d.state.chords[2]=false;
    d.signals.counterweight.set(2);
    this.row=d.layout.chimes.filter(c=>c.chord===3);
    A.place(61.84,151.88,-2.273,-67.92);
    await M.frames(40);
    A.clear();
    clearReelSetupNotices(A.g);
  },
  async take(beat,M,A){
    const g=A.g,d=g.dungeon;
    const [x,z,yaw]={
      first:[61.842,151.877,-2.273], second:[67.009,152.044,-1.703],
      third:[70.176,151.876,-1.632], fourth:[73.27,151.949,-1.615],
      empty:[77.308,151.975,-1.595], leaving:[78.6,152.01,-1.66],
      reverse:[69.8,152.04,1.65], side:[69.81,158.74,0],
    }[beat];
    A.place(x,z,yaw,-67.92);
    g.cam.snap(yaw,-.14);
    const ix=this.sequence.indexOf(beat);
    await M.step(14);
    const s=this.row[ix];
    if(s)g.events.emit('world:interact',{id:s.id,kind:'chime',x:s.x,y:s.y,z:s.z});
    await M.step(10);
    return {player:g.motor.pos,eye:g.camera.position,hold:!!M.hold||!!g.view.on,
      progress:d.chordProgress[2],complete:d.state.chords[2]};
  }
});

// Look down both arms of the market, with the live courier and walkers.
// The plan view is for spotting leaks at the bank. Use reel/market for play.
MEDIA_SHOTS.push({
  id:'proof/square',hour:'golden',story:'main_03_first_voice:report',
  sequence:['load','turn','cord','edge','trade','plan','guide','board','notices','zenith','lamps','nightboard','return'],
  async setup(M,A) {
    await MS.lens(M,A,[-8.2,3,28],[-9,2,16],{fov:54,hero:[-8,20]});
  },
  async take(key,M,A) {
    const g=A.g;
    if(key==='zenith')await A.hour('noon');
    if(key==='lamps')await A.hour('night');
    const road=[[-7.94,1.78,26.15],[-5.4,.94,14.2],63];
    const shots={
      load:[[-7.36,.92,24.67],[-7.14,.34,23.49],49],
      turn:road,cord:[[-7.24,1.91,26.82],[-8.74,2.26,25.38],50],
      edge:[[-10.36,1.44,19.64],[-4.2,.55,13.4],57],
      trade:[[.04,1.96,8.66],[-8.24,.49,18.2],64],
      guide:[[-2.85,1.58,11.34],[-1.16,1.84,9.25],49],
      board:[[1.68,1.48,15.14],[2,1.33,12],54],
      notices:[[2.75,1.57,9.14],[2.05,1.39,12],57],
      nightboard:[[1.68,1.48,15.14],[2,1.33,12],54],
      plan:[[-4.71,4.78,15.88],[-4.61,.01,14.33],81],
      zenith:road,lamps:road,return:[[-5.2,1.9,8.24],[-7.14,1.3,23.7],60],
    };
    const [p,a,f]=shots[key], level=([x,y,z])=>[x,y+g.terrain.heightAt(x,z),z];
    const pos=level(p),at=level(a),fov=f*(M.v==='p'?1.24:1);
    M.cam({pos,at,fov});await M.step(4);
    return {pos,at,fov,hero:g.motor.pos.toArray()};
  },
});

// Board state proof. The kill is staged with an oversized hit, so these
// frames are only evidence for the posters and the reward transaction.
MEDIA_SHOTS.push({
  id:'proof/posted',hour:'night',story:'main_03_first_voice:report',
  sequence:['offered','active','ready','done'],
  async setup(M,A){
    A.level(5,false);
    await MS.lens(M,A,[2.12,1.47,13.4],[2,1.42,12],{fov:53,hero:[2,14.51]});
  },
  async take(key,M,A){
    const g=A.g,id='old_clatter',board=g.bounties;
    if(key==='active'&&!board.accept(id)) throw Error('Cannot take Clatter notice');
    if(key==='ready'){
      const e=g.spawner.spawnElite(id);
      e.takeDamage({attacker:g.player,kind:'arrow',amount:100000});
    }
    if(key==='done'&&(!board.turnIn(id)||board.turnIn(id)))throw Error('Payment count');
    const y=g.terrain.heightAt(2,12);
    const pos=[2.14,y+1.42,13.32],at=[2,y+1.48,12],fov=M.v==='p'?64:57;
    M.cam({pos,at,fov});
    await M.step(34);
    const state=board.list().find(b=>b.id===id)?.state;
    const post=g.scene.getObjectByName('Lastwater • witness notices');
    if(state!==key||!post?.visible)throw Error('Expected '+key+' got '+state+' visible '+post?.visible);
    return {pos,at,fov,state,version:post.material.map.version};
  },
});

// Start at the recorded head position above the hollow. Flat incoming
// trail, estimated vertical speed, held turn and live landing at 60 Hz.
MEDIA_SHOTS.push({
  id:'proof/southern-swell',hour:'noon',story:'main_05_undertow:ride',keep:true,
  sequence:[57,81,102,123,147,169,183,197,211,225,240,260,280,306,328,357],
  async setup(M,A){
    const g=A.g,s=g.singer;
    await MEDIA_SHOTS.find(v=>v.id==='proof/undertow').setup.call(this,M,A);
    for(let i=0;i<30&&!s.riding;i++)await M.frames(12);
    if(!s.riding)throw Error('No saddle over the southern swells');
    s.placeHead(9.976,158.841,-2.1185,false);
    s.headPos.y=3.825;s.trailY.fill(3.825);
    s.speed=15.4;s.stamina=0;
    s.vy=-2.5;s.yawRate=-.18;
    s.ballistic=true;s.breachApexH=14;
    s.rideBreachT=20;s.roadLeapCd=5;
    g.cam.snap(-2.028,-.1833);
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      if(dt<=0||!s.riding)return;
      const angle=Math.atan2(g.motor.pos.x+36,g.motor.pos.z-182)-g.cam.yaw;
      g.input.virtualMove(-Math.sin(angle),Math.cos(angle));
      g.input.virtualPress('dash',true);
    });
  },
  async take(key,M,A){
    const g=A.g,s=g.singer, eye=g.camera.position, p=g.motor.pos;
    await M.step(Math.max(0,key+this.start-g.time.frame));
    const seat=s.backPoint(s.tuning.riderSeg,p.clone());
    const ground=g.terrain.heightAt(seat.x,seat.z);
    return {feet:p,seat,gap:p.distanceTo(seat),aboveSand:seat.y-ground,
      head:s.headPos,eye,aim:g.cam.aimDir,altitude:eye.y-g.terrain.heightAt(eye.x,eye.z)};
  }
});

// Same route as the headless comparison, with the real camera, time scale,
// input queue and collision. Keep the crossing in frame on both sides of
// impact. Log the input and footing either side of the first crosscut.
MEDIA_SHOTS.push({
  id:'play/gate-step',hour:'golden',keep:true,shake:true,
  sequence:[212,223,232,240,250,273,318,411,470,503,508,513,518,523,528,531,534,537,540,545,552,565,578,602,680,787,814,839,851,856,863,870,875,880,885,890,898,911,928,945],
  async setup(M,A){
    const g=A.g,m=g.motor,i=g.input,c=g.combat;
    A.story('main_07_hollow_banner:rusk');
    g.singer.dismiss();
    A.level(11,false);
    seedCombatRolls(g.rpg);
    for(const id of ['scimitar_tulwar','garb_bonepicker','bow_kitewing','whip_ninebraid']){
      g.rpg.addItem(id);g.rpg.equip(id);
    }
    g.rpg.heal(g.rpg.maxHp);
    const x=183,z=-5,yaw=A.face(x,z,190,-2);
    A.place(x,z,yaw,g.terrain.heightAt(x,z)+.08);
    g.cam.snap(yaw,-.04);
    const e=this.rider=A.spawn('captain_rusk',190,-2,{yaw:Math.PI/2,aggro:true,rank:'elite',leash:34});
    const start=this.start=g.time.frame,calls=this.calls=[];
    clearReelSetupNotices(g);
    let lock=false,last='',mounted=true,pulled=false;
    let high=-10,low=-10;
    this.lights=gateClearance(g,e,start);
    this.contacts=[];
    const pin=m.pos.clone(),line=pin.clone(),point=pin.clone();
    g.events.on('fx:spawn',ev=>{
      if(/^rusk/.test(ev.kind))calls.push([g.time.frame-start,ev.kind]);
      if(ev.kind==='rusk_snap')high=g.time.now;
      if(ev.kind==='rusk_stamp')low=g.time.now;
    });
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      if(!lock)lock=c.lockOn(e);
      const f=g.time.frame-start,dist=m.pos.distanceTo(e.pos);
      const wind=e.atkPh===1,active=e.atkPh===2,beat=e.atk?.id;
      if(active && (beat==='rusk_feint'||beat==='rusk_heel')) {
        // The previous display frame is complete at this point. Find
        // the closest approach to the actual head or either boot.
        const {grip,tip}=e.bs;
        const bones=g.playerRig.body.bones;
        line.subVectors(tip,grip);
        let clearance=Infinity;
        for(const joint of beat==='rusk_feint'?['head']:['footL','footR']){
          pin.set(0,joint==='head'?.085:-.04,0);
          bones[joint].localToWorld(pin);
          const t=point.subVectors(pin,grip).dot(line)/line.lengthSq();
          point.copy(grip).addScaledVector(line,Math.max(0,Math.min(1,t)));
          clearance=Math.min(clearance,point.distanceTo(pin));
        }
        this.contacts.push([f-1,beat,+e.atkT.toFixed(3),m.state,+clearance.toFixed(3)]);
      }
      if(beat==='rusk_feint' && ((wind&&e.actT>.87)||active)) {
        calls.push([f,e.atkPh,+e.actT.toFixed(2),m.state,+m.speed.toFixed(2),+e.tdist.toFixed(2),
          +e.tdy.toFixed(2),+(e.tdx*e.fwdX+e.tdz*e.fwdZ).toFixed(2),i.held('slide'),e.atkHit,e.bs.crossing]);
      }
      const phase=beat+'-'+e.atkPh;
      if(last!==phase||mounted!==e.mounted){
        calls.push([f,phase,e.mounted,m.state,e.bs.crossing]);last=phase;mounted=e.mounted;
      }
      const attack=!e.mounted&&!wind&&!active;
      // Start a short slide or jump about 210 ms after the audible
      // accent. Each response ends on its own clock, even after a miss.
      const sinceHigh=g.time.now-high,sinceLow=g.time.now-low;
      const slide=sinceHigh>=.21&&sinceHigh<.53;
      const jump=sinceLow>=.21&&sinceLow<.39;
      i.virtualMove(0,slide||attack&&dist>2.75?1:0);
      const cast=e.mounted&&!pulled&&c.lashHint==='Unseat';
      if(cast){pulled=true;calls.push([f,c.lashHint]);}
      i.virtualPress('alt',cast);
      i.virtualPress('slide',slide);
      i.virtualPress('jump',jump);
      i.virtualPress('attack',attack&&dist<3.4&&f%8===0);
    });
    await M.frames(4);
  },
  async take(frame,M,A){
    const g=A.g,e=this.rider,n=frame-(g.time.frame-this.start);
    if(n>0)await M.step(n);
    const screen=v=>v.clone().project(g.camera).toArray().slice(0,2);
    return {frame,clock:g.time.now,action:e.atk?.id,stage:e.atkPh,t:e.actT,hp:e.hp,max:e.maxHp,
      crossing:e.bs.crossing,rider:e.pos,player:g.motor.pos,life:g.rpg.hp,state:g.motor.state,
      arm:g.cam.arm.reach,eye:g.camera.position,face:screen(e.visual.body.bones.head.getWorldPosition(e.pos.clone())),
      tip:screen(e.bs.tip),calls:this.calls,contacts:this.contacts,lights:this.lights};
  },
});

// Inspect the painted toll on both cut faces and the contact with the
// travelling line. Fixed views, separate from the actual duel above.
MEDIA_SHOTS.push({
  id:'proof/toll',hour:'golden',
  sequence:['loaded','taken','shoe','loft','kneel','pass','lantern','coals'],
  async setup(M,A){
    A.clear();A.god(true);
    A.place(190,-2,-Math.PI/2);
    await M.frames(9);
  },
  async take(key,M,A){
    const g=A.g,portrait=g.camera.aspect<.8;
    const [from,to,fov]=({
      loaded:[[182.39,1.53,-5.75],[182.81,2.37,1.65],36],
      taken:[[199.07,-1.51,1.49],[198.83,-1.26,-7.57],31],
      shoe:[[184.1,-3.27,-3.05],[182.71,-3.58,-6.49],35],
      loft:[[179.67,1.88,-7.93],[181,-.52,-6.82],52],
      kneel:[[184.8,-3.37,-4.34],[182.47,-.59,1.45],61],
      pass:[[176.15,-2.64,-2.45],[188.71,-1.39,-2.13],58],
      lantern:[[183.86,-2.83,-2.5],[180.97,-2.22,-6.13],48],
      coals:[[198.05,-2.89,-1.2],[200.44,-2.06,2.65],53],
    })[key];
    if(key==='lantern')await A.hour('night');
    M.cam({pos:from,at:to,fov:portrait?fov*1.68:fov});
    await M.step(6);
    return {key,sky:g.weather.base};
  }
});

// Four real credits on the ride out. Match the phone's held stick and
// camera-relative controls. Re-read the next bearing at 480 ms intervals.
MEDIA_SHOTS.push({
  id:'play/salt-run',hour:'golden',keep:true,shake:true,
  sequence:[0,49,95,151,207,255,315,375,435,495,555,615,675,735,795,855,915,975,1035,1095,1155,1215,1275,1335,1395,1455,1515,1575,1635,1695],
  async setup(M,A){
    const g=A.g,s=g.singer,i=g.input,quest='main_05_undertow';
    A.level(8,false);
    A.story(quest+':hook');
    for(const id of ['singer_hook','singer_caller','whip_drover'])if(!g.rpg.hasItem(id))g.rpg.addItem(id);
    g.rpg.equip('whip_drover');
    const x=-192.12,z=28.01,yaw=A.face(x,z,-196,30);
    A.place(x,z,yaw);
    g.cam.snap(yaw,-.114);
    await M.frames(30);
    clearReelSetupNotices(g);
    g.events.on('ui:prompt',e=>{if(e.text==='Hook the Singer')this.start??=g.time.frame;});
    g.events.emit('story:cue',{id:'singer_call',arg:'singers_cradle'});
    if(!await M.freezeWhen(()=>this.start!==undefined,1200))throw Error('Missed hook');
    const changes=this.changes=[],h=s.headPos,foot=h.clone();
    this.margin=Infinity;
    // Measure the line as well as the cloth. At the bridge a 29 m
    // length of hemp can pass close even with both ends out of sight.
    const cloth=g.scene.children.filter(m=>m.name.startsWith('Salt road • silk '));
    if(cloth.length!==6)throw Error('Missing wind kites');
    this.closest={camera:Infinity,rider:Infinity,head:Infinity};
    const samples={camera:g.camera.position,rider:g.motor.pos,head:h};
    const a=foot.clone(),b=foot.clone(),c=foot.clone();
    g.stage.late.push(()=>{
      if(this.finished||!s.riding)return;
      for(const mesh of cloth){
        if(mesh.position.distanceToSquared(h)>70**2)continue;
        const geo=mesh.geometry,xyz=geo.attributes.position,index=geo.index.array;
        for(const [key,world] of Object.entries(samples)){
          c.copy(world).sub(mesh.position);
          let closest=this.closest[key]**2;
          for(let j=0;j<index.length;j++){
            a.fromBufferAttribute(xyz,index[j]).sub(c);
            b.fromBufferAttribute(xyz,index[j%3===2?j-2:j+1]).sub(c).sub(a);
            const u=Math.min(1,Math.max(0,-a.dot(b)/(b.lengthSq()||1)));
            closest=Math.min(closest,a.addScaledVector(b,u).lengthSq());
          }
          this.closest[key]=Math.sqrt(closest);
        }
      }
    });
    this.gap=0;
    this.flips=0;
    let next=0,surge=false;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      i.virtualPress('alt',s.mode==='called'&&f===8);
      i.virtualPress('jump',s.mode==='hooked'&&f===36);
      if(!s.riding)return;
      if(s.surging!==surge){surge=s.surging;this.flips++;}
      this.margin=Math.min(this.margin,s.nav.rideClear(h.x,h.z));
      const step=g.quests.currentStep(quest)?.id;
      if(step==='saltcutters'){
        this.finished??=f;
        i.virtualMove(0,0);
        i.virtualPress('dash',false);
        return;
      }
      if(step!=='ride')return;
      this.ride??=f;
      s.backPoint(s.tuning.riderSeg,foot);
      if(foot.y>g.terrain.heightAt(foot.x,foot.z)+9)this.surfaced=true;
      if(this.surfaced)this.gap=Math.max(this.gap,g.motor.pos.distanceTo(foot));
      i.virtualPress('slide',this.ride===f);
      if(f<next)return;
      const p=g.motor.pos,turn=g.routes.tracked().next;
      const bearing=A.face(p.x,p.z,turn.x,turn.z)-g.cam.yaw;
      i.virtualMove(-Math.sin(bearing),Math.cos(bearing));
      i.virtualPress('dash',Math.hypot(turn.x-p.x,turn.z-p.z)>40);
      next=f+29;
      if(changes.at(-1)?.[1]!==turn.name)changes.push([f,turn.name]);
    });
  },
  async take(frame,M,A){
    const g=A.g,s=g.singer;
    await M.step(Math.max(0,this.start+frame-g.time.frame));
    if(frame===this.sequence.at(-1)){
      if(!this.finished||this.finished-this.ride>24*60)throw Error('Missed the shore');
      const {camera,rider,head}=this.closest;
      if(camera<2||rider<2||head<3.6)throw Error('Silk too close '+JSON.stringify(this.closest));
      if(!this.surfaced||this.gap>.001)throw Error('Separated from the Singer by '+this.gap);
      if(this.margin<8||this.flips>24)throw Error('Unsafe turn or repeated Surge');
    }
    return {frame,step:g.quests.currentStep('main_05_undertow')?.id,rider:g.motor.pos.toArray(),head:s.headPos.toArray(),gap:this.gap,closest:{...this.closest},
      start:this.ride,end:this.finished,margin:this.margin,changes:this.changes,surge:s.surging,flips:this.flips,stamina:s.stamina,
      yaw:g.cam.yaw,heading:s.heading};
  }
});

// The cloth flies on foot and in ordinary weather as well as on the ride.
// Keep the vantage points independent of the moving kite.
MEDIA_SHOTS.push({
  id:'proof/salt-silk',hour:'golden',keep:true,
  sequence:['bow','seam','lift','shelter','dusk'],
  async setup(M,A){
    A.clear();A.god(true);A.place(-157,161,-Math.PI/2);
    await M.frames(7);
  },
  async take(key,M,A){
    const g=A.g;
    const [pos,at,fov]=({
      bow:[[-167,61,171],[-152,67,167],34],
      seam:[[-164,64,165],[-151,68,167],47],
      lift:[[-158,69,146],[-146,65,167],41],
      shelter:[[-189,55,125],[-174,61,124],44],
      dusk:[[-180,60,143],[-143,62,163],36],
    })[key];
    if(key==='dusk')await A.hour('dusk');
    M.cam({pos,at,fov:g.camera.aspect<.8?fov*1.81:fov});
    await M.step(key==='seam'?51:6);
    return {key,sky:g.weather.base};
  }
});

// Hold a full tank through recovery without releasing the pad. Suppress
// the two random launches so the timer can run out on a single reach.
MEDIA_SHOTS.push({
  id:'play/one-breath',hour:'golden',story:'main_05_undertow:ride',keep:true,
  sequence:[16,95,181,276,302,316,372,416,445,480,540,599,635,662,768,855],
  async setup(M,A){
    const g=A.g,s=g.singer;
    await MEDIA_SHOTS.find(v=>v.id==='proof/undertow').setup.call(this,M,A);
    for(let i=0;i<30&&!s.riding;i++)await M.frames(12);
    if(!s.riding)throw Error('Missed seat');
    s.placeHead(-190,30,Math.PI,false);
    s.rideBreachT=s.roadLeapCd=25;
    g.cam.snap(Math.PI,-.14);
    this.start=g.time.frame;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const elapsed=g.time.frame-this.start;
      g.input.virtualPress('dash',elapsed<465);
      g.input.virtualPress('slide',elapsed===468);
      g.input.virtualPress('jump',elapsed>575&&elapsed<646);
    });
  },
  async take(frame,M,A){
    const g=A.g,s=g.singer;
    await M.step(Math.max(0,this.start+frame-g.time.frame));
    const read=key=>{
      const el=document.querySelector('.btn.b-'+key);
      return {label:el.getAttribute('aria-label'),state:el.getAttribute('aria-description'),
        timer:el.querySelector('.cdn').textContent,visible:el.getBoundingClientRect().width>0,
        arc:Number(el.style.getPropertyValue('--cd'))};
    };
    const dash=read('dodge'),slide=read('slide');
    if(s.riding){
      if(!dash.visible||!slide.visible||Math.abs(dash.arc-s.stamina)>.0051)throw Error('Missing breath');
      for(const [pad,wait] of [[dash,s.surgeRecovery],[slide,s.diveRecovery]]){
        const label=wait>0?'Recovering':s.canDrive?'Ready':'Needs sand';
        if(pad.state!==label||pad.timer!==(wait>0?(Math.ceil(wait*10)/10).toFixed(1):''))throw Error('Wrong recovery '+JSON.stringify({frame,pad,wait,label}));
      }
    }else if(s.hasPlayer||dash.state||slide.state||dash.timer||slide.timer||dash.label==='Surge'||slide.label==='Dive'){
      throw Error('Riding controls after leap');
    }
    if(frame===316&&!s.surgeRecovery)throw Error('No recovery');
    if(frame===445&&!s.surging)throw Error('Held press failed to resume');
    if(frame===480&&!s.riderDucked)throw Error('No dive');
    if(frame===855&&(s.hasPlayer||s.diveRecovery))throw Error('Did not recover on foot');
    return {frame,dash,slide,riding:s.riding,surging:s.surging,stamina:s.stamina,wait:s.diveRecovery};
  }
});

// No glowing post-process or camera flash to carry the edge on bright sand.
MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/clatter'),
  id:'proof/noon-cut',hour:'noon',
  sequence:[57,80,96,107,116,124,137,156,175,192,228],
  async setup(M,A){
    const g=A.g;
    g.ui.settings.flash=0;
    g.render.post.bloomEnabled=false;
    await MEDIA_SHOTS.find(s=>s.id==='play/clatter').setup.call(this,M,A);
  },
  async take(key,M,A){
    const g=A.g;
    const sample=await MEDIA_SHOTS.find(s=>s.id==='play/clatter').take.call(this,key,M,A);
    if(g.render.post.bloomEnabled||g.ui.settings.flash!==0)throw Error('Reduced effects reset');
    return {...sample,bloom:false,flash:0};
  },
});

// Stand still on the tongue, with a second control on open sand. Greyfin's
// first track is harmless both times. Only the real fin stops at the rock.
for(const shelf of [true,false])MEDIA_SHOTS.push({
  id:shelf?'play/hard-tongue':'play/fin-fork',hour:'noon',shake:true,keep:true,
  sequence:[26,50,70,83,95,107,115,123,131,141,154,171,198,224],
  async setup(M,A){
    const g=A.g;
    seedCombatRolls(g.rpg);
    A.level(7,false);
    g.rpg.heal(g.rpg.maxHp);
    const x=shelf?-64:-56,z=shelf?203:196,yaw=A.face(x,z,-64,196);
    A.place(x,z,yaw,shelf?g.terrain.heightAt(x,z)+1.13:null);
    g.cam.snap(yaw,-.26);
    await M.frames(16);
    this.marks=[];
    this.hits=[];
    this.start=g.time.frame;
    g.events.on('fx:telegraph',e=>{if(e.shape==='line')this.marks.push({...e,frame:g.time.frame-this.start});});
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.hits.push([g.time.frame-this.start,h.amount]);});
    const e=A.spawn('greyfin',-64,196,{yaw:shelf?Math.PI:-Math.PI/2,level:7,aggro:true});
    if(!e?.visual)throw Error('Greyfin missing');
    this.enemy=e;
    await M.frames(4);
    if(!g.combat.lockOn(e))throw Error('Cannot track Greyfin during a charge');
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const tracks=g.wakes.list.map(w=>({kind:w.cut.kind,tip:w.tip,length:w.length,clip:w.clipped,age:w.age}));
    if(frame===115){
      const real=tracks.find(w=>w.kind==='fin'),echo=tracks.find(w=>w.kind==='echo');
      if(!real||!echo||real.clip!==shelf||echo.clip||this.marks.length!==1||
        Math.abs(real.length+.84-this.marks[0].r)>.001||Math.abs(3.66-this.marks[0].w)>.001||
        (shelf?echo.length-real.length<2:Math.abs(echo.length-real.length)>.001))throw Error('Track mismatch');
    }
    if(frame===224&&(e.bs.turn!==shelf||!e.weak?.active||this.hits.length!==(shelf?0:1)))throw Error('Wrong bank or opening');
    const maw=e.pos.clone();
    const socket=e.visual.point('maw',maw);
    if(frame===224&&(!socket||maw.distanceTo(e.weak.center)>.002))throw Error('Jaw left its volume');
    return {frame,phase:e.atkPh,turn:e.bs.turn,jaw:e.weak?.active,maw:maw.toArray(),tracks,marks:this.marks,lock:g.combat.lockTarget===e,
      hp:g.rpg.hp,hits:this.hits,feet:g.motor.pos.toArray(),boss:e.pos.toArray()};
  },
});

// Around the moment of contact on the ordinary gameplay camera. Hold the
// same input as play/clatter. Keep the terrain and the player on one clock.
MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/clatter'),
  id:'proof/rolling',sequence:[118,123,128,132,136,140,144,148,152,156,160,164,168,172,176,180,185,190,200,222],
  async take(frame,M,A){
    const sample=await MEDIA_SHOTS.find(s=>s.id==='play/clatter').take.call(this,frame,M,A);
    const g=A.g,w=g.wakes.list.find(w=>w.cut.kind==='shell');
    const p=g.motor.pos;
    return {...sample,air:p.y-g.terrain.heightAt(p.x,p.z),front:w&&{age:w.age,
      tip:w.tip,height:w.frontHeight,distance:(p.x-w.cut.x)*w.dx+(p.z-w.cut.z)*w.dz-w.tip}};
  },
});

// This variation clears the front, catches the bank on the way back down
// and takes a second jump. Drive only from the cut, the boost and the
// offer. The first approach and the original ten-second route are shared.
function driveBank(shot,g) {
  const {stage,input,events,time,combat,motor}=g;
  const e=shot.enemy,track=shot.track=[];
  let cut=Infinity,hop=Infinity,offer=Infinity,cast=Infinity,strike=Infinity,jumps=0,released=Infinity;
  const early=shot.steer;
  events.on('player:grapple',e=>{if(e.phase==='release')released=time.now;});
  const note=(what)=>track.push([time.frame-shot.start,what]);
  events.on('player:wakeCatch',()=>{note('ride');hop=time.now+(early ? .183:.163);});
  events.on('player:jump',()=>{note('jump');jumps++;});
  stage.update.push(dt=>{
    if(dt<=0)return;
    if(e.atk?.id==='shell_cut' && e.atkPh===2 && cut===Infinity) {cut=time.now;note('cut');}
    const t=time.now, age=t-cut;
    const slide=age>=(early ? .45:.424) && t<hop;
    const steer=early&&age>=.33&&age<.42;
    input.virtualMove(0,(steer||slide)&&!motor.fromWake?-1:0);
    input.virtualPress('slide',slide);
    input.virtualPress('jump',(age>=(early ? .15:.123)&&age<.417)||(t>=hop&&t-hop<.053));
    if(combat.lashHint==='Shell seam' && jumps===2 && offer===Infinity){offer=t;note('offer');}
    if(t-offer>=(early ? .216:.12) && cast===Infinity){cast=t;shot.choices.push([time.frame-shot.start,combat.lashHint]);}
    input.virtualPress('alt',cast===t||(early&&t>cast&&t-cast<.081));
    if((early?t-released>=.15:t-cast>=.49) && strike===Infinity)strike=t;
    input.virtualPress('attack',t===strike);
  });
}

MEDIA_SHOTS.push({
  id:'play/back-cut',hour:'golden',shake:true,keep:true,
  sequence:[97,120,133,146,153,157,161,165,169,173,181,188,197,204,219,226,236,249,274],
  async setup(M,A){
    A.story('main_03_first_voice:report');
    A.g.quests.track('main_03_first_voice',false);
    this.reel=true;
    this.surf=true;
    await MEDIA_SHOTS.find(s=>s.id==='play/clatter').setup.call(this,M,A);
    if(!A.g.bounties.accept('old_clatter'))throw Error('Notice unavailable');
    clearReelSetupNotices(A.g);
  },
  async take(frame,M,A){
    const sample=await MEDIA_SHOTS.find(s=>s.id==='play/clatter').take.call(this,frame,M,A);
    const g=A.g,m=g.motor,b=document.querySelector('.b-jump'),box=b.getBoundingClientRect();
    const ready=b.classList.contains('wake');
    const caption=document.querySelector('.w-caption:not([hidden])');
    const target=document.querySelector('.w-target.on');
    if(caption&&target) {
      const a=caption.getBoundingClientRect(),b=target.getBoundingClientRect();
      if(a.left<b.right && b.left<a.right && a.top<b.bottom && b.top<a.bottom)throw Error('Caption covers the lock at '+frame);
    }
    if(ready!==m.canHopWake||ready!==(b.getAttribute('aria-label')==='Wake jump'))throw Error('Jump cue out of step at '+frame);
    if(ready)this.sawCue=true;
    if(frame===274&&(!this.sawCue||ready||sample.broken!==2||sample.hits.some(h=>h[1]==='player')||
      this.track.map(t=>t[1]).join()!=='cut,jump,ride,jump,offer'))throw Error('Wake route failed '+JSON.stringify(this.track));
    return {...sample,frame,ready,caption:caption?.textContent,track:this.track,jump:b.getAttribute('aria-label'),pad:[box.x,box.y,box.width,box.height],
      air:m.pos.y-g.terrain.heightAt(m.pos.x,m.pos.z),hint:g.combat.lashHint};
  },
});

MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/back-cut'),
  id:'play/long-cut',steer:true,
  sequence:[146,154,160,164,168,172,176,180,184,188,192,196,200,206,210,215,220,225,230,238,246,256,274],
});

// Approach Clatter from the eastern bank. No lock until the animal notices
// the player. Leave the handoff to the ordinary fight camera.
// The later fixture puts the spire-lighting breach and the hunt onto
// the same clock. Normal travel from the spire takes time.
for(const breach of [false,true])MEDIA_SHOTS.push({
  id:breach?'play/late-scrape':'play/scrape',hour:'golden',shake:true,keep:true,
  sequence:[12,60,84,100,117,134,150,165,190,210,237,265,288,312,347,374,395],
  async setup(M,A){
    const g=A.g;
    A.story(breach?'main_03_first_voice:report':'main_03_first_voice:razor');
    g.quests.track('main_03_first_voice',false);
    seedCombatRolls(g.rpg);
    A.level(5);
    const x=-195,z=131,yaw=A.face(x,z,-222,128);
    A.place(x,z,yaw);
    g.cam.snap(yaw,-.205);
    g.spawner.setSuppressed(false);
    await M.frames(14);
    const e=g.spawner.spawnElite('old_clatter');
    if(!e?.visual)throw Error('No Old Clatter');
    // Both are ordinary spawn headings. Face away for the quiet approach
    // and toward the path for the breach that can compete with the tell.
    e.yaw=breach?-2.11:1.17;
    this.enemy=e;
    this.crossed=false;
    this.jump=false;
    if(!g.bounties.accept('old_clatter'))throw Error('No notice');
    clearReelSetupNotices(g);
    this.start=g.time.frame;
    this.hits=[];
    g.events.on('combat:hit',e=>{if(e.target===g.player)this.hits.push([g.time.frame-this.start,e.amount]);});
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const run=g.motor.pos.x>-215.91;
      g.input.virtualMove(0,run?.76:0);
      if(e.mode==='combat' && !g.combat.lockTarget)g.combat.lockOn(e);
      const cut=e.atk?.id==='shell_cut'&&e.atkPh===2;
      g.input.virtualPress('jump',cut);
      if(cut&&!g.motor.grounded)this.jump=true;
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const at=(x,z,y=0)=>e.pos.clone().set(x,g.terrain.heightAt(x,z)+y,z).project(g.camera).toArray();
    const w=g.singer;
    const scavenger=g.scene.getObjectByName('Scavenger at the pannier');
    if(!e.alive || !e.root.parent)throw Error('Hunt streamed out');
    const small=scavenger?.visible?scavenger.position.clone().project(g.camera):null;
    if(small && frame>=134 && small.z<1 && small.z>0 && Math.abs(small.x)<.9 && Math.abs(small.y)<.75)this.crossed=true;
    if(frame===395 && (!this.crossed || !this.jump || this.hits.length || g.combat.lockTarget!==e || g.threats.duel!==e))
      throw Error('Scrape handoff failed '+JSON.stringify({mode:e.mode,attack:e.atk?.id,
        locked:g.combat.lockTarget?.name,duel:g.threats.duel?.name,hits:this.hits,scavenger:this.crossed,jump:this.jump}));
    return {frame,hit:this.hits,feet:g.motor.pos,enemy:e.pos,mode:e.mode,attack:e.atk?.id,locked:g.combat.lockTarget===e,
      scavenger:small?.toArray()??null,jump:this.jump,
      yaw:e.yaw,face:e.tyaw,radius:e.aggroR,dist:e.tdist,rise:e.tdy,duel:g.threats.duel?.name,
      singer:{mode:w.mode,head:w.headPos,heading:w.heading,depth:w.depthGoal},
      shell:at(e.pos.x,e.pos.z,1),retry:at(-205,130),satchel:at(-207.4,127.52,.31),salt:at(-215,132,.12)};
  }
});

// Study the joins in the fallen pack. Return to play/scrape for scale and
// visibility while walking into the hunt.
MEDIA_SHOTS.push({
  id:'proof/pannier',hour:'golden',sequence:['near','lid','hill','low','trail'],
  async setup(M,A){
    A.place(-202,133);
    await M.frames(6);
    A.g.paused=true;
  },
  async take(key,M,A){
    const g=A.g,x=-207.4,z=127.52,y=g.terrain.heightAt(x,z);
    const [dx,dy,dz,u,h,v,fov]={
      near:[2.51,2.08,.63,0,.29,0,35],
      lid:[.88,3.3,-.02,0,.36,0,31],
      hill:[1.65,1.81,-1.9,0,.37,0,34],
      low:[-2.86,.44,.82,0,.32,0,34],
      trail:[.43,3.71,3.33,-1.31,-.38,.34,34],
    }[key];
    M.cam({pos:[x+dx,y+dy,z+dz],at:[x+u,y+h,z+v],fov});
    await M.step(2);
    return {x,z,y};
  }
});

// The four actual members of the opening quest, before the first strike.
// No teleport, levelling, weather override or reset of the road population.
const atAxle=g=>g.actors.list.filter(a=>a.tag==='ms01_skitters'&&a.alive)
  .sort((a,b)=>a.pos.distanceToSquared(g.motor.pos)-b.pos.distanceToSquared(g.motor.pos));
MEDIA_SHOTS.push({
  id:'play/axle',natural:true,keep:true,shake:true,
  sequence:[1,42,74,96,120,138,154,169,185,202,217,236,250,264,274,283,295,306,316,326,338,357,378,412],
  async setup(M,A){
    const g=A.g;
    if(!await M.until(()=>atAxle(g).length===4,90))throw Error('Missing pack');
    this.start=g.time.frame;
    this.hits=[];
    this.alerts=[];
    seedCombatRolls(g.rpg);
    g.events.on('combat:hit',({target,amount,attacker})=>{
      if(target===g.player)this.hits.push([g.time.frame-this.start,amount,attacker?.id]);
    });
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      const enter=f>=42 && g.motor.pos.z>217.6;
      g.input.virtualMove(enter && this.bank?.395:0,enter?.72:0);
      const pack=atAxle(g), e=pack.find(e=>e.mode==='combat');
      if(!this.free && e&&!g.combat.lockTarget)g.combat.lockOn(e);
      const active=pack.find(e=>e.atkPh===1);
      if(this.hop){
        if(pack.some(e=>e.atkPh===2 && e.atk?.id==='axle_cut'))this.rush??=f;
        g.input.virtualPress('jump',f-this.rush>=5 && f-this.rush<22);
      }
      if(active){
        const p=active.pos.clone();
        p.y+=.31;
        p.project(g.camera);
        this.alerts.push([f,active.id,g.combat.lockTarget?.id,p.x,p.y,p.z,active.atk?.id]);
      }
    });
  },
  async take(frame,M,A) {
    const g=A.g;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const pack=atAxle(g);
    if(frame===42 && (this.hits.length || pack.some(e=>e.mode!=='idle')))throw Error('Hostile before leaving spawn');
    if(frame===306 && !pack.some(e=>e.mode==='combat'))throw Error('No approach');
    return {frame,hp:g.rpg.hp,hits:this.hits,feet:g.motor.pos,locked:g.combat.lockTarget?.id,
      alerts:this.alerts.splice(0),rush:this.rush,tracks:g.wakes.list.map(w=>[w.cut.source,w.cut.kind,w.length,w.tip]),
      pack:pack.map(e=>({id:e.id,pos:e.pos,yaw:e.yaw,mode:e.mode,attack:e.atk?.id,
        phase:e.atkPh,act:e.pose.action,t:e.pose.actionT,tele:e.pose.telegraph}))};
  }
});

// Leave the camera untouched, with no target request.
MEDIA_SHOTS.push({...MEDIA_SHOTS.find(s=>s.id==='play/axle'),id:'play/loose-axle',free:true});
for(const hop of [false,true])MEDIA_SHOTS.push({...MEDIA_SHOTS.find(s=>s.id==='play/axle'),
  id:'play/'+(hop?'hop-rut':'first-rut'),free:true,bank:true,hop});

MEDIA_SHOTS.push({
  id:'proof/scavenger',natural:true,hud:false,
  sequence:['side','mouth','back','brow','crowd'],
  async setup(M,A){
    const g=A.g;
    if(!await M.until(()=>atAxle(g).length===4,90))throw Error('Missing pack');
    this.subject=atAxle(g)[0];
    g.paused=true;
  },
  async take(key,M,A){
    const e=this.subject;
    const [side,y,forward,look,focus,fov]={
      side:[1.47,.83,1.12,.26,0,32],mouth:[.37,.27,1.43,.25,.22,30],
      back:[-.73,.95,-1.34,.31,-.1,33],brow:[-.11,1.03,1.54,.29,.16,32],crowd:[-.41,1.31,3.13,.36,0,49],
    }[key];
    const local=(x,y,d)=>[e.pos.x+x*Math.cos(e.yaw)-d*Math.sin(e.yaw),e.pos.y+y,
      e.pos.z-x*Math.sin(e.yaw)-d*Math.cos(e.yaw)];
    M.cam({pos:local(side,y,forward),at:local(0,look,focus),fov});
    await M.step(2);
    return {key,pos:e.pos,yaw:e.yaw,act:e.pose.action,t:e.pose.actionT};
  },
});

// Hold the bind, the elbow lifts and the two open sockets on the same salt.
// Use reel/glass for the real aim, mark, falling hand and response.
MEDIA_SHOTS.push({
  id:'proof/tyrant',hour:'noon',hud:false,
  sequence:['body','crown','jaw','rear','knuckle','rise','left','right','base','rare'],
  async setup(M,A){
    const g=A.g;
    A.level(11,false);
    A.story('main_06_third_voice:cores');
    if(g.singer.mode==='called')g.singer.dismiss();
    A.place(208,225,0);
    await M.frames(6);
    this.actor=A.spawn('prism_tyrant',208,210,{level:11,rank:'elite',yaw:Math.PI});
    g.paused=true;
    if(!this.actor?.visual)throw Error('No stormglass skin');
  },
  async take(key,M,A){
    if(key==='base'||key==='rare'){
      this.actor.root.visible=false;
      this.actor=A.spawn(key==='base'?'golem':'golem_stormheart',208,210,
        {level:11,rare:key==='rare',yaw:Math.PI});
    }
    const e=this.actor,v=e.visual;
    const [a,d,h,aim,fov,pan=0,side=0,open=0]={
      body:[-.21,8.8,2.3,2.47,36],crown:[-.53,4.1,4.24,4.02,34],
      jaw:[.11,3.3,3.24,3.56,32],rear:[2.26,8.4,6.43,2.36,42],
      knuckle:[-.36,3.8,1.66,1.69,31,-1.39],
      rise:[.31,11,1.15,3.34,41,0,1],
      left:[-.64,5.72,2.22,2.75,39,-.14,-1,1],
      right:[.64,5.72,2.22,2.75,39,.14,1,1],
      base:[.49,7.4,1.2,1.79,34],rare:[-.49,7.7,1.2,1.98,35],
    }[key];
    e.root.rotation.set(0,Math.PI,0);
    e.root.position.copy(e.pos);
    const loaded=side!==0 && !open;
    Object.assign(v.pose,{beat:side?'prism_charge':undefined,action:loaded?'windup':'idle',actionT:loaded?.73:0,
      side,opening:open,telegraph:loaded?.73:0,power:e.isElite?.91:e.rare?.35:0,aimPitch:0,aimYaw:0});
    for(let i=0;i<24;i++)v.update(1/60);
    e.root.updateMatrixWorld(true);
    const view=M.v==='p'?1.59:1, px=e.pos.x+pan, y=e.pos.y, pz=e.pos.z;
    M.cam({pos:[px+d*view*Math.sin(a),y+h,pz+d*view*Math.cos(a)],at:[px,y+aim,pz],fov:M.v==='p'?fov*1.41:fov});
    await M.step(2);
    return {key,id:e.enemyId,pos:e.pos,side,open,triangles:v.mesh.geometry.index.count/3};
  }
});

// Take a hit on purpose. The overhead take follows the same simulation
// with its camera lifted to check the edges of both committed lanes.
for(const above of [false,true])MEDIA_SHOTS.push({
  id:above?'proof/fused':'play/stand-glass',hour:'noon',keep:true,shake:!above,
  sequence:[91,120,153,157,165,172,178,186,206,232,276,314,400,465,528],
  async setup(M,A){
    const g=A.g;
    A.level(11,false);
    A.story('main_06_third_voice:cores');
    if(g.singer.mode==='called')g.singer.dismiss();
    A._weather=A._mood=null;
    g.weather.override=g.weather.preview=null;
    g.weather.hour=12;g.weather.apply(0);
    A.place(208,217,0);g.cam.snap(0,-.1);
    await M.frames(35);
    const hits=this.hits=[],fuses=this.fuses=[];
    this.target=A.spawn('prism_tyrant',208,210,{level:11,rank:'elite',aggro:true,yaw:Math.PI});
    if(!await M.freezeWhen(()=>true,6))throw Error('No Tyrant at the salt mark');
    this.start=g.time.frame;
    g.events.on('combat:hit',h=>{
      if(h.target===g.player)hits.push([g.time.frame-this.start,h.amount]);
    });
    g.events.on('fx:spawn',e=>{
      if(e.kind==='prism_fuse'||e.kind==='prism_fork')
        fuses.push([g.time.frame-this.start,e.kind,e.x,e.z,e.tx,e.tz]);
    });
    if(above){
      const y=g.terrain.heightAt(208,217);
      M.cam({pos:[215,y+11,219],at:[206,y,215.3],fov:52});
    }
  },
  async take(frame,M,A){
    const g=A.g,e=this.target;
    const n=frame+this.start-g.time.frame;
    if(n>0)await M.step(n);
    const m=g.fx.fusedSalt.mesh;
    if(frame===528 && (this.hits.length!==1||this.fuses.length!==2||m.visible))throw Error('Unexpected scar timing '+JSON.stringify({hits:this.hits,paths:this.fuses,visible:m.visible,age:g.fx.fusedSalt.age,phase:e.atkPh,health:g.player.hp}));
    return {frame,hits:this.hits,paths:this.fuses,mark:e.bs.joint.toArray(),endpoint:e.bs.tip.toArray(),
      origin:e.bs.origin.toArray(),health:g.player.hp,triangles:m.visible?m.geometry.drawRange.count/3:0};
  }
});

// Repeat the clockwise retreat from R42 on every viewport. Only select
// the pack's initial circling direction. Keep the AI, collisions and lock.
MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/axle'),id:'proof/axle-turn',
  sequence:[250,283,306,326,338,350,357,364,378,397,412],
  async setup(M,A){
    await MEDIA_SHOTS.find(s=>s.id==='play/axle').setup.call(this,M,A);
    const g=A.g;
    for(const e of atAxle(g))e.bs.ringDir=-1;
    this.orbit=[];
    g.stage.late.push(()=>{
      const f=g.time.frame-this.start,e=g.combat.lockTarget;
      if(f<295||!e)return;
      const body=g.motor.pos.clone(),face=e.pos.clone();
      body.y+=1.05;face.y+=.31;
      const span=g.camera.position.distanceTo(body);
      body.project(g.camera);face.project(g.camera);
      this.orbit.push([f,e.id,span,body.x,body.y,face.x,face.y]);
    });
  },
  async take(frame,M,A){
    const sample=await MEDIA_SHOTS.find(s=>s.id==='play/axle').take.call(this,frame,M,A);
    return {...sample,orbit:this.orbit.splice(0)};
  },
});

// Take the same place across the rib twice. Either let the answer through
// or tap the actual lash button while the raised throat is offered.
for(const cut of [false,true])MEDIA_SHOTS.push({
  id:cut?'play/short-howl':'play/long-howl',hour:'golden',shake:true,keep:true,
  sequence:[12,39,53,68,84,92,96,102,120,143,163,179,208,238,252,270],
  async setup(M,A){
    const g=A.g,x=-202.5,z=-196;
    seedCombatRolls(g.rpg);
    A.level(8,false);
    g.rpg.heal(g.rpg.maxHp);
    if(!g.rpg.equipped.whip){g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');}
    const yaw=A.face(x,z,-206,-206);
    A.place(x,z,yaw);
    g.cam.snap(yaw,-.14);
    await M.frames(16);
    this.start=g.time.frame;
    const e=this.enemy=A.spawn('marrowjaw',-206,-206,{yaw:Math.PI,level:8,aggro:true});
    if(!e?.visual)throw Error('Marrowjaw missing');
    await M.frames(3);
    if(!g.combat.lockOn(e))throw Error('No lock');
    this.events=[];
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.events.push([g.time.frame-this.start,h.amount,h.attacker?.id]);});
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const n=g.time.frame-this.start;
      if(e.busy==='howl')this.began??=n;
      if(g.combat.lashHint==='Silence')this.offer??=n;
      const press=cut&&!this.tap&&this.offer&&n-this.offer>=36&&g.combat.lashHint==='Silence';
      if(press)this.tap=n;
      g.input.virtualPress('alt',!!press);
      if(e.exposedT>0)this.cutAt??=n;
      if(e.buffT>0)this.answered??=n;
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const pack=(e.bs.listeners??[]).map(h=>({p:h.pos.toArray(),beat:h.pose.beat,act:h.pose.action,
      back:h.bs.backoff,side:h.bs.side,atk:h.atk?.id}));
    if(frame===120 && (cut ? !this.cutAt || !pack.every(h=>h.back>2) : !pack.some(h=>h.beat==='pack_answer')))throw Error('Wrong pack response '+JSON.stringify(pack));
    if(frame===270 && (cut ? this.answered || this.events.length : !this.answered))throw Error('Wrong call outcome');
    return {frame,pack,hp:g.rpg.hp,hint:g.combat.lashHint,hits:this.events,call:this.began,offer:this.offer,
      tap:this.tap,cut:this.cutAt,answer:this.answered,busy:e.busy,side:e.pose.side,mouth:e.weak?.center.toArray(),
      pose:e.pose.action,signal:e.pose.beat,pos:e.pos.toArray()};
  },
});

// Let the descent fix the old footprint before taking the eye socket.
for(const swing of [true,false])MEDIA_SHOTS.push({
  id:swing?'play/through-eye':'play/under-eye',hour:'golden',keep:true,shake:true,
  sequence:[8,32,57,77,93,105,117,130,146,161,177,192,207,224,242,265,290],
  async setup(M,A) {
    const g=A.g;
    seedCombatRolls(g.rpg);
    A.level(9,false);
    g.rpg.heal(g.rpg.maxHp);
    g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
    A.place(-182,-157,0);
    g.cam.snap(0,.24);
    await M.frames(14);
    this.start=g.time.frame;
    const e=this.enemy=A.spawn('mother_carrion',-182,-172,{level:9,aggro:true});
    if(!e?.visual)throw Error('Missing kite');
    this.hits=[];this.state=[];this.high=0;
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.hits.push([g.time.frame-this.start,h.amount]);});
    g.events.on('player:grapple',ev=>this.state.push([g.time.frame-this.start,ev.phase]));
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      if(e.bs.cast.alpha>.22)this.lock??=f;
      const ok=g.combat.lashHint==='Eye socket';
      if(ok)this.offer??=f;
      const pull=swing&&ok&&!this.pull&&this.lock&&f>=this.lock+18;
      if(pull)this.pull=f;
      g.input.virtualPress('alt',!!pull);
      const p=g.motor.pos;
      this.high=Math.max(this.high,p.y-g.terrain.heightAt(p.x,p.z));
    });
    this.closest=Infinity;
    this.eye=Infinity;
    g.stage.late.push(()=>{
      const f=g.time.frame-this.start;
      if(!swing||f<120||f>169)return;
      const mesh=e.visual.mesh,p=g.motor.pos,q=p.clone();
      mesh.updateWorldMatrix(true,true);
      for(let i=0;i<mesh.geometry.attributes.position.count;i++){
        mesh.getVertexPosition(i,q).applyMatrix4(mesh.matrixWorld);
        const ht=Math.max(p.y+.16-q.y,q.y-p.y-1.61,0);
        this.closest=Math.min(this.closest,Math.hypot(q.x-p.x,ht,q.z-p.z));
        this.eye=Math.min(this.eye,q.distanceTo(g.camera.position));
      }
    });
  },
  async take(frame,M,A) {
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    if(frame===290 && (swing ? this.hits.length || this.high<5.6 || this.closest<.4 || this.eye<.31 || !this.state.some(s=>s[1]==='latch')
      : this.hits.length!==1))throw Error('Eye crossing failed '+JSON.stringify([this.hits,this.state,this.high]));
    return {frame,closest:this.closest,eye:this.eye,at:g.motor.pos.toArray(),hp:g.rpg.hp,grip:g.combat.lashHint,
      pull:this.pull,offer:this.offer,lock:this.lock,hits:this.hits,state:this.state,top:this.high,
      pos:e.pos.toArray(),alt:e.altitude,phase:e.atkPh,shadow:{...e.bs.cast},weak:e.weak?.active};
  },
});

// Start just outside the middle salt pillar. Cut across the run only
// after it is underway. The charge chooses the side of the break.
for(const side of [-1,1])MEDIA_SHOTS.push({
  id:side<0?'play/west-horn':'play/east-horn',hour:'golden',keep:true,shake:true,
  sequence:[12,34,59,77,94,106,116,124,133,141,151,158,160,164,170,181,191,204,213,250,300],
  async setup(M,A){
    const g=A.g,x=118+side*1.7,z=94.5;
    seedCombatRolls(g.rpg);
    A.level(10,false);
    g.rpg.heal(g.rpg.maxHp);
    const yaw=A.face(x,z,118,84);
    A.place(x,z,yaw);
    g.cam.snap(yaw,-.21);
    await M.frames(16);
    this.start=g.time.frame;
    const e=this.enemy=A.spawn('old_longhorn',118,84,{yaw:Math.PI,level:10,aggro:true});
    if(!e?.visual)throw Error('Missing Longhorn');
    await M.frames(3);
    if(!g.combat.lockOn(e))throw Error('No lock');
    this.hits=[];
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.hits.push([g.time.frame-this.start,h.amount]);});
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      if(e.atkPh===2)this.run??=f;
      if(e.pose.broken)this.snap??=f;
      g.input.virtualMove(e.atkPh===2?side:0,0);
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const bones=e.visual.bones;
    const xyz=name=>bones.find(b=>b.name===name).getWorldPosition(e.pos.clone());
    const severed=xyz(side<0?'westTip':'eastTip'), intact=xyz(side<0?'eastTip':'westTip');
    if(frame===300&&(!this.snap||this.hits.length||e.pose.side!==side||!e.weak?.active||severed.distanceTo(intact)<1.3))
      throw Error('Unexpected break or impact '+JSON.stringify([this.snap,e.pose.side,this.hits]));
    return {frame,hp:g.rpg.hp,hits:this.hits,phase:e.atkPh,action:e.pose.action,run:this.run,snap:this.snap,
      severed:severed.toArray(),intact:intact.toArray(),
      broken:e.pose.broken,side:e.pose.side,at:g.motor.pos.toArray(),pos:e.pos.toArray(),
      weak:e.weak?.active,opening:e.weak?.center.toArray()};
  },
});

// Vane's two glints. Follow the grip from the approach, wait underneath,
// or stay in the open lane. Start all three on foot with the same health.
for(const path of ['high','shaded','open'])MEDIA_SHOTS.push({
  id:'play/'+path+'-rim',hour:'golden',keep:true,shake:true,
  sequence:[9,23,38,49,73,89,102,111,120,124,133,145,155,164,169,181,190,214,263,301,332],
  async setup(M,A){
    const g=A.g;
    const high=path==='high',walk=path==='shaded';
    const x=walk?206.3:path==='open'?214:208,z=walk?71.51:high?73:68;
    seedCombatRolls(g.rpg);
    A.level(12,false);g.rpg.heal(g.rpg.maxHp);
    g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
    const hook=g.grapplePoints.list.find(p=>p.src==='rim_shade');
    const yaw=high?A.face(x,z,hook.pos.x,hook.pos.z)-.146:walk?-.495:A.face(x,z,214,60);
    A.place(x,z,yaw);g.cam.snap(yaw,high?.21:-.17);
    await M.frames(14);
    this.start=g.time.frame;
    this.glints=[];this.hits=[];this.state=[];this.high=0;this.bells=[];this.lengths=[];
    g.events.on('fx:telegraph',t=>{if(t.shape==='line')this.lengths.push(t.r);});
    g.events.on('fx:spawn',p=>{
      if(p.kind==='glint')this.glints.push(g.time.frame-this.start);
      if(p.kind==='shade_chime')this.bells.push(g.time.frame-this.start);
    });
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.hits.push([g.time.frame-this.start,h.amount]);});
    g.events.on('player:grapple',ev=>this.state.push([g.time.frame-this.start,ev.phase]));
    const e=this.enemy=A.spawn('deadeye_vane',214,60,{level:12,aggro:true});
    if(!e?.visual)throw Error('Missing Vane');
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      const ok=g.combat.lashHint==='Ledge';
      if(ok)this.offer??=f;
      const cast=high&&ok&&!this.pull&&e.atkPh===1&&e.actT>.65;
      if(cast)this.pull=f;
      if(e.atkPh===2)this.release??=f;
      if(e.weak?.active)this.weak??=f;
      g.input.virtualMove(0,walk&&this.glints.length&&f>this.glints[0]+12&&g.motor.pos.z>68.48?.82:0);
      g.input.virtualPress('alt',!!cast);
      this.high=Math.max(this.high,g.motor.pos.y-hook.pos.y);
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    if(frame===332 && (this.glints.length!==2||this.weak<=this.release||!this.weak||
        this.hits.length!==+(path==='open') || e.bs.shots!==+(path!=='shaded') ||
        this.bells.length!==+(path==='shaded') || this.lengths.length!==1 ||
        (path==='shaded'&&this.lengths[0]>9.5) || (path==='high'&&(!this.pull||this.high<.16))))
      throw Error('Crossing failed '+JSON.stringify([this.glints,this.hits,this.weak,this.lengths,this.bells,this.pull,this.high,e.bs]));
    return {frame,hp:g.rpg.hp,at:g.motor.pos.toArray(),grip:g.combat.lashHint,offer:this.offer,
      lengths:this.lengths,bells:this.bells,glints:this.glints,hits:this.hits,shots:e.bs.shots,cover:e.bs.covered,behind:e.bs.behind,
      phase:e.atkPh,release:this.release,weak:this.weak,side:e.bs.side,relocate:e.bs.relocT,
      pull:this.pull,pos:e.pos.toArray(),high:this.high,state:this.state};
  },
});

// The three seats share one committed contact. Leave it on the last call.
for(const move of [true,false])MEDIA_SHOTS.push({
  id:move?'play/leave-chord':'play/stand-chord',hour:'golden',keep:true,shake:true,
  sequence:[12,38,68,86,101,115,126,137,151,180,196,211,226,239,251,266,279,291,305,325,356,397],
  async setup(M,A){
    const g=A.g;
    seedCombatRolls(g.rpg);
    A.level(14,false);g.rpg.heal(g.rpg.maxHp);
    const yaw=A.face(70,-148,62,-148);
    A.place(70,-148,yaw);
    g.cam.snap(yaw,-.13);
    await M.frames(14);
    this.start=g.time.frame;
    this.calls=[];this.replies=[];this.hits=[];
    g.events.on('combat:hit',h=>{if(h.target===g.player)this.hits.push([g.time.frame-this.start,h.amount]);});
    const e=this.enemy=A.spawn('heartstone',62,-148,{level:14,yaw:-Math.PI/2,aggro:true});
    if(!e?.visual)throw Error('Missing Heartstone');
    await M.frames(2);
    if(!g.combat.lockOn(e))throw Error('No lock');
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start,s=e.bs;
      if(s.stage>this.calls.length)this.calls.push([f,s.order[s.stage-1]]);
      if(s.fired>this.replies.length)this.replies.push([f,s.order[s.fired-1]]);
      if(e.weak?.active)this.weak??=f;
      g.input.virtualMove(move&&s.stage===3&&f<this.calls[2][0]+35?1:0,0);
    });
  },
  async take(frame,M,A){
    const g=A.g,e=this.enemy,s=e.bs;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const bones=e.visual.bones;
    const up=[0,1,2].filter(i=>bones.find(b=>b.name==='bell'+i).scale.y>.1);
    const core=bones.find(b=>b.name==='heart');
    const height=core.scale.y;
    const centre=core.getWorldPosition(e.pos.clone());
    if(up.length!==s.stage-s.fired||height>.1!==!!e.weak?.active||
        e.weak?.active&&centre.distanceTo(e.weak.center)>.001)throw Error('Chord drifted at '+frame);
    if(frame===397 && (this.replies.length!==3||this.weak<=this.replies[2][0]||!this.weak||
        this.hits.length!==+!move||this.replies.some(([f,n],j)=>n===5||n!==this.calls[j][1]||f<this.calls[j][0])))
      throw Error('Bad chord '+JSON.stringify([this.replies,this.weak,this.calls,this.hits]));
    return {frame,hp:g.rpg.hp,at:g.motor.pos.toArray(),hits:this.hits,calls:this.calls,replies:this.replies,up,height,
      x:e.pos.x,z:e.pos.z,stage:s.stage,fired:s.fired,phase:e.atkPh,mark:s.tip.toArray(),
      weak:this.weak,opening:e.weak?.center.toArray()};
  },
});

// Staged inspection views, separate from the locked approach above.
for(const close of [true,false])MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/stand-chord'),
  id:close?'proof/heart-crown':'proof/listener-row',shake:false,
  sequence:[34,82,97,109,119,133,151,184,200,245,283,330],
  async setup(M,A){
    await MEDIA_SHOTS.find(s=>s.id==='play/stand-chord').setup.call(this,M,A);
    const e=this.enemy,p=e.bs.posts[1];
    M.cam(close?{pos:[68,e.groundY+2.22,-145.77],at:[62,e.groundY+1.66,-148],fov:38}:
      {pos:[74,p.y+5.31,-155],at:[p.x,p.y+5.24,p.z+1.1],fov:39});
  },
});

// A scripted call for help starts the public event. Only press Interact
// when the picked prompt is the trace or the axle. Keep the full timer.
for(const help of [true,false])MEDIA_SHOTS.push({
  id:help?'play/cut-trace':'play/leave-wagon',hour:'golden',keep:true,shake:true,
  sequence:[12,34,45,56,69,92,113,140,180,222,259,305,362,390,415,445,525,655,855,1200,1560,1990,2360,2780,3200,3600,4010,4390,4720,4920],
  async setup(M,A){
    const g=A.g;
    A.story('main_04_bones');
    seedCombatRolls(g.rpg);
    A.level(5);
    const x=22.4,z=127.64,yaw=A.face(x,z,18.3,129.1);
    A.place(x,z,yaw);g.cam.snap(yaw,-.18);
    await M.frames(21);
    g.happenings.enabled=true;
    this.start=g.time.frame;
    this.cues=[];this.actions=[];this.way=0;
    g.events.on('story:cue',q=>{
      if(q.id.startsWith('caravan_'))this.cues.push([g.time.frame-this.start,q.id]);
    });
    g.events.on('world:interact',q=>this.actions.push([g.time.frame-this.start,q.id]));
    if(!g.happenings.trigger('caravan_attack',{x:19,z:133}))throw Error('No call for help');
    this.storyId=()=>g.quests.getTracker().find(q=>q.kind==='main')?.questId;
    this.initial=this.storyId();
    this.cart=g.happenings.caravan;
    const route=[[20.35,126.61],[18.21,124.92],[14.62,126.31],[15.91,132.16]];
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start,p=g.motor.pos,c=this.cart,near=g.interact.nearest?.id;
      const target=help?route[this.way]:[27,92];
      let walk=false,angle=0;
      if(target&&(help?(this.way===0||f>140):f>80)){
        const [x,z]=target;
        if(Math.hypot(x-p.x,z-p.z)<.67)this.way++;
        else {
          angle=A.face(p.x,p.z,x,z)-g.cam.yaw;
          walk=true;
        }
      }
      const alt=help&&((c.traceSnagged&&near==='caravan_snag'&&f>44)
        ||(!c.traceSnagged&&near==='caravan_wheel'&&c.condition<88));
      g.input.virtualPress('interact',alt);
      let x=19,z=132,d=Infinity;
      if(help&&c.repairs&&f>525&&g.happenings.caravan){
        for(const unit of g.actors.list){
          if(!unit.alive||unit.faction!=='hostile'||!unit.tag?.startsWith('hap_caravan_attack'))continue;
          const q=Math.hypot(unit.pos.x-p.x,unit.pos.z-p.z);
          if(q<d&&Math.hypot(unit.pos.x-19,unit.pos.z-133)<20){x=unit.pos.x;z=unit.pos.z;d=q;}
        }
        walk=d<19&&d>2.33;
        angle=A.face(p.x,p.z,x,z)-g.cam.yaw;
        g.input.virtualPress('attack',d<3.37&&f%10===0);
        g.input.virtualPress('skill1',d<3.5&&f%113===0);
        g.input.virtualPress('heal',g.rpg.hp<g.rpg.maxHp*.64&&f%45===0);
      }
      if(help&&f>45){
        const a=A.face(p.x,p.z,x,z)-g.cam.yaw;
        g.input.virtualLook(Math.max(-.051,Math.min(.051,Math.atan2(Math.sin(a),Math.cos(a))*.14)),0);
      }
      const k=walk?.86:0;
      g.input.virtualMove(-Math.sin(angle)*k,Math.cos(angle)*k);
    });
  },
  async take(frame,M,A){
    const g=A.g,c=this.cart;
    const n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const company=g.caravans.list.find(c=>!!c.escort), w=company?.escort;
    if(frame===4920) {
      const saved=g.happenings.aftermath[0]?.outcome;
      if(this.initial!=='main_04_bones'||this.storyId()!==this.initial||
          (help?(saved!=='saved'||c.traceSnagged||!c.repairs||!w||w.distance<=2):saved!=='lost'||w))
        throw Error('Rescue failed '+JSON.stringify([this.initial,this.storyId(),saved,c.condition,this.actions,this.cues,w?.distance]));
    }
    return {frame,hp:g.rpg.hp,at:g.motor.pos.toArray(),act:this.actions,cues:this.cues,near:g.interact.nearest?.id,
      stage:c.stage,condition:c.condition,side:c.flank,trace:c.traceSnagged,pins:c.repairs,progress:this.way,braced:c.braced,
      wheel:w&&[w.wheel.x,w.wheel.z,w.distance],lead:company&&[company.members[0].x,company.members[0].z],
      aftermath:g.happenings.aftermath[0]?.outcome,active:g.happenings.active?.id,initial:this.initial,tracked:this.storyId()};
  },
});

// Walk toward the actual find, press only on its live prompt, then
// leave and pass over the same patch again. Shards work on contact.
for(const [id,name,x,z] of [['cache_01','cache-lee',-30,150],['tablet_02','first-rubbing',20,168],
  ['shard_24','salt-shard',102,104]])MEDIA_SHOTS.push({
  id:'play/'+name,hour:'golden',keep:true,
  sequence:[8,42,88,126,155,181,201,225,245,269,285,309,330,368,428,470,510,545],
  async setup(M,A){
    const g=A.g;
    A.story('main_03_first_voice');
    A.place(x,z+18,0);g.cam.snap(0,-.18);
    await M.frames(12);
    this.start=g.time.frame;
    this.bag=[];this.uses=[];
    this.before=g.rpg.gold;
    g.events.on('world:collect',p=>this.bag.push([g.time.frame-this.start,p.id]));
    g.events.on('world:interact',p=>this.uses.push([g.time.frame-this.start,p.id]));
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start,p=g.motor.pos;
      const sought=g.interact.get(id)??{x,z};
      if(g.interact.nearest?.id===id)this.offer??=f;
      const target=f<276?sought:f<384?{x,z:z+9}:sought;
      const a=A.face(p.x,p.z,target.x,target.z)-g.cam.yaw;
      const k=Math.hypot(target.x-p.x,target.z-p.z)>.99?.8:0;
      g.input.virtualMove(-Math.sin(a)*k,Math.cos(a)*k);
      g.input.virtualPress('interact',!!this.offer&&f===this.offer+19);
    });
  },
  async take(frame,M,A){
    const g=A.g,n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const found=g.collectibles.isFound(id),art=g.scene.getObjectByName(id)?.visible;
    if(frame===545&&(!found||art||this.bag.filter(q=>q[1]===id).length!==1||
        this.uses.length!==(id.startsWith('shard')?0:1)))throw Error('Missing find '+JSON.stringify([id,found,art,g.motor.pos,this.offer,this.bag,this.uses]));
    return {frame,at:g.motor.pos.toArray(),nearest:g.interact.nearest?.id,offer:this.offer,bag:this.bag,uses:this.uses,
      registered:g.interact.has(id),gold:g.rpg.gold-this.before,found,art};
  },
});

// In a dedicated profile, photograph a plain cast, earn four contract
// colours twice with prepared hit events and proof, then load the next
// page through Continue. Never set the knot counter or board records.
for(const saved of [false,true])MEDIA_SHOTS.push({
  id:saved?'play/returned-cord':'play/plain-cord',titleCard:saved,restoreProfile:saved,hour:'golden',keep:true,
  sequence:[12,25,31,36,40,46,50,56,61,69,75,88,111,123,144,190],
  async setup(M,A){
    const g=A.g;
    if(saved){
      const button=document.querySelector('.scr.title.on [data-act="continue"]');
      if(!button||g.story.get('lash_knots')!==8||Object.keys(g.bounties.records).length!==4)throw Error('Continue lost the thread '+JSON.stringify([!!button,g.story.get('lash_knots'),Object.keys(g.bounties.records),location.search,localStorage.getItem('signal-dunes.save.v2')?.length,document.querySelector('.scr.title.on')?.textContent.slice(-100)]));
      button.click();
      await M.frames(8);
      g.happenings.enabled=false;g.spawner.setSuppressed(true);A.clear();
    }else{
      A.level(12,false);
      g.rpg.addItem('whip_drover');g.rpg.equip('whip_drover');
    }
    A.place(-182,-157,0);g.cam.snap(0,.24);
    await M.frames(17);
    clearReelSetupNotices(g);
    this.start=g.time.frame;
    this.ties=0;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start;
      const press=!this.cast&&f>=19&&g.combat.lashHint==='Eye socket';
      if(press)this.cast=f;
      g.input.virtualPress('alt',!!press);
    });
  },
  async take(frame,M,A){
    const g=A.g,n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const knot=g.scene.getObjectByName('Lastwater • mastery knots');
    const shown=knot?.parent.visible&&knot.visible;
    const ties=shown?knot.geometry.drawRange.count/(21*5*6):0;
    this.ties=Math.max(this.ties,ties);
    if(frame===144){
      if(!this.cast||this.ties!==(saved?8:0))throw Error('Bad throw '+JSON.stringify([this.cast,this.ties,knot?.visible,g.combat.lashHint]));
      if(!saved){
        const b=g.bounties,pos=g.motor.pos;
        for(let pass=0;pass<2;pass++)for(const [id,enemyId] of [['r_striders','strider'],['r_glass','glassling'],['r_banner','raider'],['r_feathers','kite']]){
          const c=b.def(id),gold=g.rpg.gold;
          b.offers=[id];
          if(!b.accept(id))throw Error('Notice '+id);
          b.update(10-pass);
          const target={id:12561,kind:'enemy',name:enemyId,enemyId,pos,level:11};
          const aim=id==='r_glass'||id==='r_feathers';
          if(!aim)g.events.emit('combat:evaded',{attacker:target});
          g.events.emit('combat:hit',{attacker:g.player,target,amount:1,weak:aim,crit:false,killed:false,
            x:pos.x,y:pos.y,z:pos.z,kind:aim?'arrow':'slash'});
          g.rpg.addItem(c.turnIn.item,c.turnIn.count);
          if(!b.turnIn(id)||b.records[id].stamps!==pass+1||(pass&&g.rpg.gold!==gold))throw Error('Claim '+id);
        }
        const {saveGame}=await import('/src/rpg/save.ts');
        if(!saveGame())throw Error('Could not save claim');
      }
    }
    if(frame===190){
      clearReelSetupNotices(g);
      g.ui.open('bounties');
      const tag=document.querySelector('.lash-ledger summary');
      tag?.click();
      await M.step(8);
      if(!tag?.closest('details')?.open||document.querySelectorAll('.lash-ledger li').length!==4)throw Error('Missing knot list');
    }
    return {frame,ties,cast:this.cast,max:this.ties,at:g.motor.pos.toArray(),knots:g.story.get('lash_knots'),records:g.bounties.records};
  },
});

// A dismount, a real menu retry, then player steering all the way to
// Hask. The physics owns the camel and the objective owns gate credit.
MEDIA_SHOTS.push({
  id:'play/dry-run',hour:'golden',keep:true,
  sequence:[16,86,174,338,486,682,798,936,1096,1243,1432,1646,1855,2117,2332,2568,2822,3155,3680,4040,4240,4460,4680,5120],
  async setup(M,A){
    const g=A.g;
    const id=this.idRun='side_dry_run';
    A.story('main_04_bones');
    A.level(6,false);
    g.story.set('unlock:camel');g.story.set('camel_first_ride');
    if(!g.quests.start(id)||!g.camels.restartRace())throw Error('Start');
    await M.frames(15);
    g.input.virtualPress('interact',true);await M.frames(1);g.input.virtualPress('interact',false);
    await M.frames(24);
    if(g.quests.currentStep(id)?.id!=='mount'||!g.story.has('dry_run_retry'))throw Error('Dismount');
    g.ui.open('pause');await M.frames(4);
    const retry=document.querySelector('.scr.on [data-act="retry-race"]');
    if(!retry)throw Error('Missing retry');
    retry.click();await M.frames(9);
    if(!g.camels.riding||g.quests.currentStep(id)?.id!=='run')throw Error('Still at pen');
    clearReelSetupNotices(g);
    const course=this.line=[[16,4],[5,4],[-5,1],[-11,-5],[-24,-6],[-34,8],[-47,12],[-60,15],[-72,44],
      [-80,55],[-95,54],[-106,52],[-112,54],[-118,64],[-125,71],[-134,82],[-128,91],
      [-120,94],[-111,103],[-111,110],[-103,102],[-89,90],[-63,88],[-45,75],[-20,70],[0,70],[-3,56],[-5,42],[-3,28],[-4,14],[2,9],[12,7],[16,6]];
    this.snap=[];this.i=0;this.start=g.time.frame;
    g.stage.update.push(dt=>{
      if(dt<=0)return;
      const f=g.time.frame-this.start,p=g.motor.pos;
      const row=g.quests.currentStep(id)?.id;
      let at=course[this.i];
      if(at&&Math.hypot(at[0]-p.x,at[1]-p.z)<(this.i<6?1.45:this.i<11?4:this.i<21?2.4:this.i>24?1.75:4.2))at=course[++this.i];
      if(f%120===0)this.snap.push([f,this.i,+p.x.toFixed(1),+p.z.toFixed(1),+p.y.toFixed(1),+g.motor.speed.toFixed(1)]);
      if(!at||row!=='run'||f<60){g.input.virtualMove(0,0);g.input.virtualPress('dash',false);return;}
      const a=A.face(p.x,p.z,...at)-g.cam.yaw;
      const k=this.i<1?.44:this.i>=11&&this.i<21?.68:1;
      g.input.virtualMove(-Math.sin(a)*k,Math.cos(a)*k);
      g.input.virtualPress('dash',this.i>=6&&(this.i<10||this.i>=21&&this.i<24));
    });
  },
  async take(frame,M,A){
    const g=A.g,n=this.start+frame-g.time.frame;
    if(n>0)await M.step(n);
    const row=g.quests.getTracker().find(r=>r.questId===this.idRun);
    const hud=g.ui.hud;
    if(frame===5120&&(!g.camels.riding||g.quests.currentStep(this.idRun)?.id!=='paid'||
      !(g.journey.raceBest>0&&g.journey.raceBest<100)||!hud.tracker.textContent.includes('Roost')))
      throw Error('Finish '+JSON.stringify([g.motor.pos,g.journey.raceBest,hud.tracker.textContent,this.i]));
    return {frame,turn:hud.route?.next,i:this.i,at:g.motor.pos.toArray(),hp:g.rpg.hp,ride:g.camels.riding,step:g.quests.currentStep(this.idRun)?.id,
      gates:row?.objectives[0]?.have,time:row?.timeLeft,visible:g.ui.hud.tracker.textContent,mark:g.journey.raceBest,snap:this.snap};
  },
});

// Audit the rendered world matrices against the live interaction coordinates.
// A finished marker list is a placement fixture. It proves no quest completions.
MEDIA_SHOTS.push({
  id:'proof/keepsakes', hour:'golden',
  sequence:['aerie_nest','plain_flag','courier_ledger','race_notches','vigil_bell','survey_rubbing','braided_fall','cutter_spear_rack','old_salt_trace','full_cistern','proved_jezail'],
  async setup(M,A) {
    const g=A.g;
    A.clear();
    const save=g.quests.serialize();
    for(const {quest:id} of g.sideScenes.markers){
      const q=g.quests.def(id);
      save.quests.push({id,stepId:q.steps.at(-1).id,status:'done',runs:1});
    }
    g.quests.deserialize(save);
    await M.step(95);
  },
  async take(key,M,A) {
    const g=A.g, {x,z,active}=g.sideScenes.markers.find(m=>m.model===key);
    const mesh=g.scene.getObjectByName(key),y=g.terrain.heightAt(x,z)+.061;
    A.place(x+3,z-4,0);
    const [dx,h,dz,focus]=({
      aerie_nest:[1.23,1.47,.87,.22],plain_flag:[2.7,1.55,3.4,1.81],vigil_bell:[2.4,1.46,3.6,1.59],
      full_cistern:[2.7,2.62,2.9,.55],race_notches:[-2.16,1.34,1.15,.83],
    })[key]??[1.68,1.55,1.88,.82];
    M.cam({pos:[x+dx,y+h,z+dz],at:[x,y+focus,z],fov:M.v==='p'?78:47});
    await M.step(10);
    const at=mesh.getWorldPosition(g.motor.pos.clone());
    const gap=at.distanceTo(g.motor.pos.clone().set(x,y,z));
    if(!active || !mesh.visible || gap>.001) throw Error('Misplaced '+key+' by '+gap);
    return {active,visible:mesh.visible,at:at.toArray(),wanted:[x,y,z],gap};
  },
});

MEDIA_SHOTS.push({
  id:'proof/landmark-approaches', hour:'noon',
  sequence:['aerie_nest','plain_flag','courier_ledger','race_notches','vigil_bell','survey_rubbing','braided_fall','cutter_spear_rack','old_salt_trace','full_cistern','proved_jezail'],
  async setup(M,A) {
    await MEDIA_SHOTS.find(s=>s.id==='proof/keepsakes').setup(M,A);
  },
  async take(key,M,A) {
    const g=A.g,m=g.sideScenes.markers.find(m=>m.model===key),{x,z}=m;
    const y=g.terrain.heightAt(x,z);
    A.place(x+4,z-4,0);
    M.cam({pos:[x,y+11,z+.01],at:[x,y,z],fov:54});
    await M.step(11);
    return {pos:[x,y,z],mesh:g.scene.getObjectByName(key).visible};
  }
});

// Sweep a full circle through the manual look channel. Keep the opening
// pack, target selection, recoil and the arm's normal collision response.
for (const sign of [-1,1]) MEDIA_SHOTS.push({
  ...MEDIA_SHOTS.find(s=>s.id==='play/axle'),id:'proof/axle-'+(sign<0?'left':'right'),
  sequence:Array.from({length:18},(_,i)=>295+20*i),
  async setup(M,A){
    await MEDIA_SHOTS.find(s=>s.id==='play/axle').setup.call(this,M,A);
    const g=A.g, {QUERY_WORLD,raycastWorld}=await import('/src/core/physics.ts');
    const lens=new g.RAPIER.Ball(.22), span=240, start=296, trace=this.trace=[];
    for(const e of atAxle(g))e.bs.ringDir=-1;
    g.stage.update.push(dt=>{
      const f=g.time.frame-this.start;
      if(dt>0 && f>=start && f<start+span) g.input.virtualLook(sign*2*Math.PI/span,0);
    });
    g.stage.late.push(()=>{
      const f=g.time.frame-this.start,cam=g.camera,eye=cam.position,e=g.combat.lockTarget;
      if(f<start-1)return;
      const point=(base,h)=>{
        const p=base.clone();p.y+=h;
        const ray=p.clone().sub(eye),d=ray.length();ray.normalize();
        const solid=raycastWorld(eye.x,eye.y,eye.z,ray.x,ray.y,ray.z,d-.1).hit;
        p.project(cam);
        return [p.x,p.y,p.z,solid];
      };
      trace.push({f,yaw:g.cam.yaw,stance:g.combat.stance,height:e?.height,lock:e?.id??null,span:eye.distanceTo(g.motor.pos),
        solid:!!g.physics.intersectionWithShape(eye,cam.quaternion,lens,undefined,QUERY_WORLD),
        body:point(g.motor.pos,1.05),head:point(g.motor.pos,1.55),shell:e?point(e.pos,.31):null});
    });
  },
  async take(frame,M,A){
    const sample=await MEDIA_SHOTS.find(s=>s.id==='play/axle').take.call(this,frame,M,A);
    return {...sample,orbit:this.trace.splice(0)};
  },
});
