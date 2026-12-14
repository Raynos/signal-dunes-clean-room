import { parseArgs } from 'node:util';
import { opening, firstRoad } from './opening.mjs';
import { watchRam } from './ram-view.mjs';
import { Finale } from './finale.mjs';
import { Desktop, delay, distance, bearing, angle } from './desktop.mjs';
const {values:o}=parseArgs({options:{
  url:{type:'string',default:'http://127.0.0.1:5473/'},
  out:{type:'string',default:'shots/desktop-journey'},
  session:{type:'string',default:'signal-dunes-desktop'},
  until:{type:'string',default:'warden'},
  seconds:{type:'string',default:'300'},
  'ram-view':{type:'boolean'},memory:{type:'string'},opening:{type:'boolean'},fresh:{type:'boolean'},reload:{type:'boolean'},
}});
if(o.memory){
  if(o.fresh||o.opening||!['rusk','cantor','uzur','relay'].includes(o.memory))throw Error('A memory needs an earned completion and rusk, cantor, uzur or relay.');
  o.reload=true;
}
let d=await Desktop.open(o);
if(o.opening)d=await opening(d,o);
const firstCheck=o.opening?firstRoad(d).then(()=>null,e=>e):null;
const finale=new Finale(d);
const drain=o['ram-view']?await watchRam(d):null;
let stopping=false,entered=false,mounted=false,uzurStart;
process.on('SIGINT',()=>{stopping=true;});
const waypoints=raw=>raw.map(([x,z])=>({x,z}));
const shoulder=waypoints([[-156,78],[-154,76],[-152,78],[-152,83],[-152,90],[-152,96],[-154,98],[-154,106],[-154,115],[-154,124],[-160,130]]);
const cairns=waypoints([[-128,116],[-126,125],[-128,133],[-130.7,141.9],[-138,150],[-149,162],[-164,179]]);
const tiers={
  melee:[['scimitar_saltsteel',3],['scimitar_tulwar',6],['scimitar_duskfang',10],['scimitar_shamshir',12]],
  ranged:[['bow_kitewing',6],['bow_banner',8]],
  whip:[['whip_ninebraid',4],['whip_singergut',8],['whip_thundercrack',11]],
  garb:[['garb_saltcutter',3],['garb_bonepicker',6],['garb_bannerbreaker',9]],
};
const flights={
  stair:[[79,-38,126.5],[81,-38,138],[76,-38,144],[52,-54,144]],
  loft:[[45,-54,146.5],[48,-54,149],[70,-68,149]],
  cantor:[[83,-68,156],[89,-68,161],[89,-77,172],[88,-77,174],[86,-77,174],[74,-86,174]],
};
const landings=new Map();
const circle=Array.from({length:10},(_,i)=>({x:-128+17*Math.sin(i*Math.PI/5),z:-118+17*Math.cos(i*Math.PI/5)}));
let circling=-1,ringSide=1,shore=0,unseated=false;
let cantHp=Infinity,chorus='',seasoned=false;
let heartAt=0,milestone=0;
let recoverArch=false,launched=false,track,saving=false,bend=0,label='',progress=0,last,blocked=0,station=0;
try{
  while(!stopping&&d.wall<Number(o.seconds)){
    await delay(71);
    const s=await d.read();
    if(!s||s.title)continue;
    if(drain&&d.ready('ram-samples',1)){await drain(false);d.mark('ram-samples');}
    if(o.memory){
      if(!s.memory)throw Error('Continue from an earned completion before attempting a memory.');
      const {run,last}=s.memory;
      if(!run&&entered){
        await d.release();
        d.log('result',{last,records:s.memory.records},true);
        await delay(1450);
        break;
      }
      if(run?.id&&run.id!==o.memory)throw Error('A different memory began');
      if(run)entered=true;
      s.step=!run?'wall':run.stage==='handoff'?run.fight+'-handoff':
        run.fight==='uzur'?(s.finale?.state==='collapse'?'fall':(['pass','legs','chest','crown'][s.memory.phase]??'heart')):run.fight;
    }
    const progressKey=s.step==='hold'?Math.floor(s.objectiveProgress/10)*10:s.objectiveProgress;
    const thisLabel=[s.quest,s.step,s.objective,progressKey].join('/');
    if(label!==thisLabel){
      label=thisLabel;
      progress=d.wall;
      d.log('step',{label,sim:s.now,position:[s.x,s.y,s.z],hp:s.hp,level:s.level,water:s.water,equipment:s.equipment,checkpoint:s.saved},true);
      await d.shot(s.step??s.panel??'between');
      await d.checkpoint(s.step??s.panel??'between');
      d.mark('shot');
    }
    if(s.finale?.rings.length&&s.singer==='riding')d.log('band',{
      sim:s.now,hp:s.hp,safe:s.finale.safe,duck:s.singerDiving,hits:s.finale.hits,rings:s.finale.rings,
    });
    if(s.finale?.flight){
      d.log('flight',{sim:s.now,x:s.x,y:s.y,z:s.z,cam:s.cam,pitch:s.pitch,mode:s.mode,
        grip:s.grip?.id,arm:s.mountain.support,...s.finale.flight});
    }
    if(d.ready('record',.4)){d.log('frame',s);d.mark('record');}
    if(d.ready('shot',16)){await d.shot(s.step??'road');d.mark('shot');}
    if(s.step==='fall'){
      if(!heartAt)heartAt=s.now;
      if(s.now-heartAt>[.76,1.26,2.3,3,5.1,7.7,10.2][milestone]){
        await d.shot('home-'+(++milestone));
      }
    }
    if(s.panel==='death'){
      d.log('death',s,true);
      await d.shot('death-'+s.step);
      await d.checkpoint('death-'+s.step);
      break;
    }
    if(s.step===o.until||s.panel===o.until)break;
    if(s.complete===true&&!s.quest&&!o.memory){
      if(s.panel==='dialog'){
        const exit=s.choices.findIndex(c=>c.tag==='leave');
        await d.tap(exit<0?'Space':'Digit'+(1+exit));
        await delay(220);
        continue;
      }
      if(!s.panel&&o.until==='ending'&&d.wall-progress<3)continue;
      break;
    }
    if(o.until==='sheltered'&&s.wagon&&s.wagon.status!=='moving')break;
    if(s.panel){await modal(s);continue;}
    if(!s.canPlay||['fall','victory'].includes(s.step)){await d.release();continue;}
    if(!s.locked){
      await d.release();
      if(s.mode==='slide'&&s.hp<s.maxHp*.5&&!saving){
        saving=true;
        await d.move('KeyW','Space');
        if(s.water)await d.tap('KeyH',96);
      }else if(s.step==='razor'&&s.hp<s.maxHp*.35&&s.mode!=='external'&&!saving){
        saving=true;
        await d.move('KeyA','KeyW','ShiftLeft');
        await delay(114);
      }
      await d.point(640,400);
      await d.click();
      continue;
    }
    if(d.wall-progress>90){d.log('stall',{s},true);await d.shot('stall-'+s.step);break;}
    if(!o.memory&&!s.water&&s.hp<s.maxHp*(s.mountain ? (s.mountain.support ? .4 : .65) : .46)&&s.bag.includes('date_bread')&&d.ready('food',2)&&(s.singer==='riding'||!s.rider&&s.grounded)){
      await eat(s,'date_bread');
      continue;
    }
    if(s.water&&s.hp<s.maxHp*.6&&d.ready('KeyH',s.action==='drink'?2:.85))await d.tap('KeyH');
    if(s.action==='drink'&&!s.rider){
      await d.move('KeyW');
      continue;
    }
    if(!o.memory&&!s.inCombat&&!s.rider&&s.grounded&&s.bag.length&&await upgrade(s))continue;
    if(last&&distance(s,last)<.038&&d.held.has('KeyW')&&s.mode==='ground')blocked++;
    else blocked=Math.max(0,blocked-2);
    last=s;
    if(blocked>12&&d.ready('Space',1.35)){
      d.log('stuck',{x:s.x,y:s.y,z:s.z,step:s.step,next:s.route?.next},true);
      await d.tap('Space');blocked=0;
    }
    if(o.memory)await memory(s);
    else await road(s);
  }
  if(firstCheck){
    const fault=await firstCheck;
    if(fault)throw fault;
  }
  const state=await d.read();
  d.log('stop',state,true);
  await d.shot('stop-'+(state.step??state.panel??'open'));
  await d.checkpoint('stop-'+(state.step??state.panel??'open'));
}finally{try{await d.pause();if(drain)await drain(true);}finally{d.page.close();}}

async function eat(s,id){
  await d.release();
  d.mark('food');
  await d.tap('KeyI');
  await delay(240);
  if((await d.read()).panel!=='inventory')return false;
  const found=await d.scrollPack(id);
  await delay(160);
  const used=found&&await d.button('use',id);
  await delay(215);
  const after=await d.read();
  d.log('food',{id,found,used,before:s.hp,after:after.hp},true);
  if(after.panel==='inventory')await d.tap('Escape');
  return used;
}
async function upgrade(s){
  const items=[];
  for(const [slot,order] of Object.entries(tiers)){
    const index=order.findIndex(([id])=>id===s.equipment[slot]);
    const item=order.findLast(([id,level],i)=>i>index&&s.bag.includes(id)&&s.level>=level);
    if(item)items.push(item[0]);
  }
  if(!items.length||!d.ready('KeyI',6))return false;
  await d.release();
  await d.tap('KeyI');
  await delay(220);
  if((await d.read()).panel!=='inventory')return false;
  for(const id of items){
    if(!await d.scrollPack(id))throw Error('Missing pack item '+id);
    await delay(145);
    if(!await d.button('equip',id))throw Error('Invisible equip button '+id);
    await delay(198);
    const confirm=await d.read();
    d.log('equip',{id,equipment:confirm.equipment,level:confirm.level},true);
    if(!Object.values(confirm.equipment).includes(id))throw Error('Equip failed '+id);
  }
  await d.shot('equipped');
  await d.tap('Escape');
  return true;
}

async function modal(s){
  await d.release();
  if(s.panel==='dialog'){
    if(s.choices.length){
      const i=s.choices.findIndex(c=>c.tag==='quest');
      const j=s.choices.findIndex(c=>c.tag==='leave');
      const choice=o.memory?s.choices.findIndex(v=>v.label===s.memory.names[o.memory]):i>=0?i:j>=0?j:0;
      if(choice<0)throw Error('Memory option unavailable '+JSON.stringify(s.choices));
      d.log('choice',{all:s.choices,choice});
      await d.tap('Digit'+(1+choice));
    }else await d.tap('Space');
    await delay(200);
  }else if(s.panel==='pause'){
    if(!await d.button('close'))await d.tap('Escape');
  }else{
    await d.tap('Escape');
  }
  await delay(140);
}

async function head(s,target,precision=false,tilt=-.14){
  const origin=precision?s.aimOrigin:s;
  const yaw=angle(bearing(origin,target)-s.cam);
  const pitch=(precision&&Number.isFinite(target.y)?Math.atan2(target.y-origin.y,distance(origin,target))+tilt:tilt)-s.pitch;
  await d.look(yaw,pitch,s.keys);
  return {yaw,pitch};
}
async function walk(s,target,stop=1.15,extra=[]){
  const a=angle(bearing(s,target)-s.cam);
  const move=distance(s,target)>stop&&s.mode!=='grapple'&&Math.abs(a)<1.7;
  await d.move(...extra,move&&Math.cos(a)>.34&&'KeyW',move&&Math.sin(a)>.6&&'KeyA',move&&Math.sin(a)<-.6&&'KeyD');
}
async function use(){
  await d.release();
  if(d.ready('KeyF',.56))await d.tap('KeyF');
}
async function steer(s,p,stop=.52,extra=[]){
  await head(s,p);
  await walk(s,p,stop,extra);
}

async function erg(s){
  const p=s.route?.next??s.pin;
  if(s.step==='mount'){
    if(s.camelTarget&&distance(s,s.camelTarget)<3.1)return use();
    return steer(s,s.camelTarget??p,1.15);
  }
  if(s.step==='spire_fight'&&s.z>114&&s.z<137&&s.x>-118&&s.y<25)recoverArch=true;
  if(s.step==='spire_fight'&&s.rider&&s.z>98&&s.z<140)recoverArch=true;
  if(recoverArch){
    if(s.x<-126){recoverArch=false;return use();}
    if(s.rider){
      const crossing={x:-130,z:Math.max(115,Math.min(124,s.z))};
      const look=await head(s,crossing);
      await d.move(Math.abs(look.yaw)<.48&&'KeyW');
      return;
    }
    if(s.camelTarget&&distance(s,s.camelTarget)<3.4)return use();
    if(s.camel&&distance(s,s.camel)<7)return steer(s,s.camel,.45);
    const hollow={x:-105.6,z:121};
    if(distance(s,hollow)>2.7)return steer(s,hollow,.3);
    await d.release();
    await head(s,{x:-80,z:113});
    if(d.ready('whistle',12))await d.tap('KeyF',632);
    return;
  }
  const approach=s.step==='spire_fight'&&s.y<30&&s.z<87;
  if(approach&&s.x>-132&&!s.rider){
    if(s.camelTarget&&distance(s,s.camelTarget)<3.4)return use();
    return steer(s,p,.55,['ShiftLeft']);
  }
  if(s.rider){
    if((s.step!=='razor'&&!approach)||distance(s,shoulder[0])<1.65)return use();
    if(s.x>=18.8&&s.x<30.2&&s.z>=-2.8&&s.z<10.2){
      // Ease off at the pen. A full-speed trot takes two metres to stop.
      const dz=Math.abs(s.z-4),align=dz>.84;
      const point=align?{x:21.8,z:4}:{x:16,z:4};
      const {yaw}=await head(s,point);
      const brake=align&&dz<.39+s.speed*s.speed/11.8&&s.speed>1.3;
      await d.move(!brake&&Math.abs(yaw)<.49&&'KeyW');
      return;
    }
    if(p)return steer(s,p?.name?.startsWith('Dismount')?shoulder[0]:p,.85,s.x<15&&distance(s,p)>11&&Math.abs(angle(bearing(s,p)-s.cam))<.4?['ShiftLeft']:[]);
  }
  if(s.step==='razor'||approach||station&&station<shoulder.length-1){
    if(!station&&s.x>-152&&s.x<-145&&s.y<-5&&s.z<81&&!bend)bend=s.z>70&&s.x<-149?2:1;
    if(bend){
      const aim=bend===1?{x:-149,z:70}:{x:-158,z:75};
      const close=s.enemy[0];
      if(close?.d<3.25&&s.skillReady&&d.ready('KeyQ',2))await d.tap('KeyQ');
      if(distance(s,aim)<1.8)bend=bend===1?2:0;
      else {
        await steer(s,aim,.2);
        if(bend===2&&Math.abs(angle(bearing(s,aim)-s.cam))<.32&&d.ready('ShiftLeft',1.18))await d.tap('ShiftLeft',115);
        return;
      }
    }
    if(station===0&&distance(s,shoulder[0])>13)return steer(s,p,.8);
    while(station<shoulder.length-1&&distance(s,shoulder[station])<1.37){
      d.log('shoulder',{station,x:s.x,z:s.z,y:s.y});
      station++;
      progress=d.wall;
    }
    return steer(s,shoulder[station],.46);
  }
  if(s.step==='surf'){
    const launch=s.requirement?.kind==='event'?{x:-138,z:124}:p;
    return steer(s,launch,.3,s.speed>3||s.mode==='slide'?['KeyC']:[]);
  }
  if(s.y>32&&s.x<-142&&s.z>118&&s.z<138)return steer(s,cairns[0],.3,['KeyC']);
  if(s.x>-114&&s.z>=123.5&&s.z<142)return steer(s,{x:-107,z:119},.25);
  const ray=s.enemy.find(a=>a.mode==='combat'&&a.d<25&&a.name==='Dune Ray');
  if(ray&&s.z>112&&s.x>-112&&s.mode==='ground')return hit(s,ray);
  if(s.stance==='ranged'){
    await d.release();
    if(d.ready('Tab',1.1))await d.tap('Tab');
    return;
  }
  const arch=s.grips.find(a=>a.src==='threadneedle');
  if(arch&&s.mode==='air'&&s.y>26)launched=true;
  if(arch&&!launched&&s.z<124&&s.x>-118&&s.y<31&&s.mode!=='air'){
    if(s.mode==='grapple'){
      if(s.z>109){
        await head(s,{x:-123,z:118});
        await d.move('KeyW');
        return;
      }
      await d.move('KeyD');
      if(s.y>=27){
        await d.tap('Space');
        launched=true;
        d.log('arch-kick',{x:s.x,y:s.y,z:s.z},true);
      }
      return;
    }
    if(!s.grip&&s.z>116&&s.x>-111)return steer(s,{x:-108.7,z:114},.1);
    await d.move();
    const look=await head(s,arch,true,0);
    if(s.grip?.src===arch.src&&Math.abs(look.yaw)<.17&&Math.abs(look.pitch)<.22&&d.ready('right',1.1)){
      await d.click('right');
      await d.move(s.z>109?'KeyA':'KeyD');
    }
    return;
  }
  if(s.x>-125&&s.z<127&&s.z>96){
    if(s.y>30.2&&s.x>-119){
      launched=true;
      const ledge={x:-121,z:117};
      const look=await head(s,ledge);
      await d.move(Math.abs(look.yaw)<.48&&'KeyW');
      if(s.grounded&&Math.abs(look.yaw)<.22&&d.ready('leap',1.6)){
        d.log('arch-leap',{x:s.x,y:s.y,z:s.z},true);
        await d.move('KeyW','ShiftLeft');
        await delay(170);
        await d.tap('Space',285);
      }
      return;
    }
    const to=s.mode==='air'&&s.y>23?{x:-123,z:118}:s.z<110.5?{x:-113.75,z:110.5}:s.x>-112&&s.z<117?{x:-113.75,z:117}:s.z<118.7&&s.x>-117?{x:-117,z:120.25}:{x:-126,z:125};
    await steer(s,to,.15);
    if(Math.abs(angle(bearing(s,to)-s.cam))<.4){
      if(s.mode==='slide'&&d.ready('Space',.44))await d.tap('Space');
      if(s.mode==='ground'&&d.ready('ShiftLeft',.81))await d.tap('ShiftLeft',124);
    }
    return;
  }
  const next=cairns.find(a=>a.z>s.z+1.3);
  return steer(s,next??p,.4);
}

async function hit(s,foe){
  const r=distance(s,foe);
  const w=s.warnings.find(a=>(a.d<5||a.source===foe.id&&/swoop|dive/.test(foe.beat))&&a.remaining<.31);
  if(w&&d.ready('ShiftLeft',1.04)&&s.grounded){
    await d.release();
    await d.move('KeyD');
    await d.tap('ShiftLeft',124);
    return;
  }
  const flying=/kite|ray/i.test(foe.name);
  const shoot=flying||foe.codes?.includes('golem')&&r>3.2||r>(s.stance==='ranged'?6:12)&&r<35||Math.abs(foe.y-s.y)>4;
  if((s.stance==='ranged')!==shoot&&s.grounded){
    await d.release();
    if(d.ready('Tab',1.18))await d.tap('Tab');
    return;
  }
  const target={...(foe.aimPoint??foe)};
  if(track?.id!==foe.id||foe.hp!==track.hp)track={id:foe.id,shots:0,hp:foe.hp};
  const age=s.now-track.time;
  if(shoot&&age>.025&&age<.22&&foe.d>4.5){
    const horizon=.05+Math.min(26,r)/72;
    for(const k of ['x','y','z'])target[k]+=Math.max(-2.5,Math.min(2.5,horizon*(foe[k]-track[k])/age));
  }
  Object.assign(track,{time:s.now,x:foe.x,y:foe.y,z:foe.z});
  const aim=await head(s,target,shoot,shoot?.00053*r:-.24);
  if(shoot){
    await walk(s,foe,flying?23:Math.max(4,22-track.shots*3.8));
    if(d.mouse==='left'&&(s.drawCharge>=1||d.ready('left',1.12))){
      track.shots++;
      d.log('arrow',{id:foe.id,r,hp:foe.hp,q:s.drawCharge});
      await d.pointer(null);
    }else if(r<32&&Math.abs(aim.yaw)<.14&&Math.abs(aim.pitch)<.11&&d.ready('left',1.14))await d.pointer('left');
  }else{
    if(d.mouse)await d.pointer(null);
    await walk(s,foe,2.15);
    if(r<3.3&&s.skillReady&&d.ready('KeyQ',2))await d.tap('KeyQ');
    else if(r<3.62&&Math.abs(aim.yaw)<.6&&d.ready('left',.35))await d.click('left',82);
  }
}

async function climb(s,stage,massif){
  if(s.mode==='grapple'||/grapple/.test(s.action??''))return d.release();
  if(s.stance==='ranged'){
    if(d.ready('Tab',1))await d.tap('Tab');
    return;
  }
  const valid=src=>src===massif||src?.startsWith(stage+'_');
  // d measures horizontal reach. A nearby rim can be a whole cliff
  // above the lash limit. Keep following the road to a lower deck.
  const target=s.grips.filter(a=>valid(a.src)&&a.y>s.y+1.35&&a.y-s.y<=34&&a.d<14.1).sort((a,b)=>Math.round(a.y)-Math.round(b.y)||a.d-b.d)[0];
  if(target?.d<14.1){
    const aim=await head(s,target,true,0);
    if(valid(s.grip?.src)&&s.grip.y>s.y+1.15&&d.ready('right',1.11)){
      d.log('climb',{x:s.x,y:s.y,z:s.z,target:s.grip},true);
      await d.release();
      await d.click('right');
      progress=d.wall;
    }else if(s.grounded&&Math.abs(aim.pitch)<.24)await walk(s,target,2.4);
    else await d.release();
    return;
  }
  const g=s.route?.next??s.pin;
  if(g)return steer(s,g,.61,distance(s,g)>7?['ShiftLeft']:[]);
}
async function barbs(s){
  if(s.prompt?.id?.startsWith('rib_nest_'))return use();
  const nest=s.nests.sort((a,b)=>distance(s,a)-distance(s,b))[0];
  const threat=s.enemy.find(e=>e.d<11&&e.mode==='combat');
  if(threat)return hit(s,threat);
  if(nest){
    const q=await d.page.eval(`G.routes?.routeTo(${JSON.stringify({x:nest.x,z:nest.z,name:'Barb nest'})})?.next`);
    const goal=q??nest;
    return steer(s,goal,.69,s.y<4&&distance(s,goal)>10?['ShiftLeft']:[]);
  }
  const hunter=s.enemy.find(e=>e.tag==='ms04_rib'||e.codes.includes('kite')||e.codes.includes('bonepicker'));
  if(hunter)return hit(s,hunter);
  if(s.pin)return steer(s,s.route?.next??s.pin);
}
async function marrow(s){
  if(s.step==='marrow'){
    if(s.prompt?.id===s.requirement?.id&&s.prompt)return use();
    return steer(s,s.route?.next??s.pin,.56,s.y<9&&distance(s,s.route?.next??s.pin)>9?['ShiftLeft']:[]);
  }
  if(!s.pin)return d.release();
  if(s.action==='signal_burst')return d.release();
  const clustered=s.enemy.filter(e=>e.mode==='combat'&&e.d<10);
  if(s.burst.ready&&clustered.length>=3&&s.grounded&&!s.action&&d.ready('KeyR',2)){
    await d.release();
    d.log('marrow-burst',{sim:s.now,hp:s.hp,spires:s.burst.spires,targets:clustered.map(e=>[e.id,e.name,e.hp,e.d])},true);
    await d.tap('KeyR',108);
    return;
  }
  if(distance(s,s.pin)>21.8)return steer(s,s.pin,2,['ShiftLeft']);
  const turn=s.warnings.find(w=>['dive','charge','javelin','leap'].includes(w.kind)&&w.remaining<.29);
  if(turn&&d.ready('reverse',1.6)){
    ringSide*=-1;
    d.mark('reverse');
    circling=-1;
    d.log('reverse',{x:s.x,z:s.z,warning:turn.kind,hp:s.hp});
  }
  if(circling===-1)circling=circle.reduce((i,p,j)=>distance(s,p)<distance(s,circle[i])?j:i,0);
  if(distance(s,circle[circling])<3.7)circling=(circling+circle.length+ringSide)%circle.length;
  const target=circle[circling];
  const danger=s.warnings.find(w=>w.remaining<.35&&(w.d<10||w.kind==='dive'||w.kind==='charge'));
  const close=s.enemy.find(e=>e.d<3.2&&e.mode==='combat');
  if(close&&s.skillReady&&s.stance==='melee'&&d.ready('KeyQ',3)&&!danger)await d.tap('KeyQ');
  if(turn)return steer(s,target);
  if(danger&&d.ready('ShiftLeft',1.2)&&s.grounded){
    await steer(s,target);
    await d.tap('ShiftLeft',100);
  }else await steer(s,target,.5,['ShiftLeft']);
}

async function hook(s){
  await d.release();
  if(s.singer==='hooked'){
    d.log('haul',{x:s.x,z:s.z},true);
    return d.tap('Space',128);
  }
  if(s.singer==='climb'||s.singer==='riding')return;
  if(s.stance==='ranged'&&d.ready('Tab',1.1))return d.tap('Tab');
  if(s.singerPrompt==='Hook the Singer'&&d.ready('right',.4)){
    d.log('hook',{x:s.x,z:s.z},true);
    await d.click('right');
    await d.shot('catch');
    return;
  }
  if(!s.singerPassHere&&s.singer!=='called'&&/Caller/i.test(s.overlay)&&d.ready('KeyF',12)){
    d.log('call',{x:s.x,z:s.z},true);
    return d.tap('KeyF',1100);
  }
  if(s.singerHead)await head(s,s.singerHead);
}

async function ride(s){
  if(s.step==='cradle'||s.step==='saltcutters'&&!s.rider){
    const p=s.route?.next??s.pin;
    if(s.mode==='slide'&&s.speed<3.4&&d.ready('Space',.65)){
      await steer(s,p);
      await d.tap('Space',113);
      return;
    }
    if(p)return steer(s,p,.64,distance(s,p)>5?['ShiftLeft']:[]);
    return;
  }
  if(s.step==='caller'){
    if(s.prompt?.id==='cradle_caller')return use();
    return steer(s,s.route?.next??s.pin,.45);
  }
  if(s.singer!=='riding')return hook(s);
  if(s.step==='hook'){
    if(s.z< -46)shore=1;
    const berth=shore?{x:-196,z:30}:{x:-163,z:-86};
    const err=angle(bearing(s.singerHead,berth)-s.cam);
    await d.look(err,-.25-s.pitch,s.keys);
    await d.move(Math.cos(err)>.34?'KeyW':Math.cos(err)<-.34&&'KeyS',
      Math.sin(err)>.5?'KeyA':Math.sin(err)<-.5&&'KeyD');
    return;
  }
  if(s.step==='saltcutters'){
    await d.release();
    return d.tap('Space',880);
  }
  if(!s.pin)return d.release();
  // The channel guide already offsets its bearing from saddle to head.
  if(s.route?.next&&s.route.next.name!==s.pin.label&&!s.route.blocked){
    await head(s,s.route.next,false,-.28);
    return d.move('KeyW');
  }
  // Older crossings had only a pin at the edge of the rock below Razor.
  const first=s.pin.x===-150;
  const post=first?{x:-168,z:72}:s.pin;
  const r=distance(s,post);
  await head(s,post,false,-.28);
  const turn=Math.abs(angle(bearing(s.singerHead,post)-s.singerHeading));
  const extras=!first&&r>42&&turn<.53?['ShiftLeft']:[];
  if(!first&&turn<.45&&r>48&&!s.singerDiving&&d.ready('KeyC',15)){
    d.log('dive',{x:s.x,z:s.z});
    await d.tap('KeyC',130);
  }
  const err=angle(bearing(s.singerHead,post)-s.cam);
  await d.move(Math.cos(err)>.34?'KeyW':Math.cos(err)<-.34&&'KeyS',
    Math.sin(err)>.55?'KeyA':Math.sin(err)<-.55&&'KeyD',...extras);
}

async function glass(s){
  if(s.step==='cores'&&s.z<133&&s.x<104&&s.hp<s.maxHp&&s.prompt?.id==='rest_saltcutters')return use();
  const goal=s.route?.next??s.pin;
  const wanted=s.requirement?.id;
  const nearby=s.enemy.find(e=>e.d<5&&e.mode==='combat'&&!e.codes.includes('golem'));
  const sentinel=s.enemy.find(e=>e.codes.includes('golem')&&e.tag==='ms06_golems')??
    s.enemy.find(e=>e.codes.includes('golem')&&e.rank!=='elite');
  if(s.step==='cores'&&sentinel){
    const smash=s.warnings.find(w=>['slam','sweep'].includes(w.kind)&&w.remaining<.63&&w.d<8);
    if(smash&&s.grounded&&d.ready('ShiftLeft',1.04)){
      await d.release();
      await d.move('KeyS','KeyD');
      return d.tap('ShiftLeft',170);
    }
    if(nearby)return hit(s,nearby);
    if(sentinel.d<6.8&&!sentinel.open){
      await head(s,sentinel);
      await d.move('KeyS','KeyA');
      if(d.ready('ShiftLeft',1.2))await d.tap('ShiftLeft',128);
      return;
    }
    return hit(s,sentinel);
  }
  if(nearby&&s.inCombat&&!s.prompt)return hit(s,nearby);
  if(s.prompt&&(s.prompt.id===wanted||s.prompt.id==='npc_'+s.requirement?.npc||
    s.step==='strike'&&s.requirement?.kind==='flag'&&s.prompt.id.startsWith('ground_')))return use();
  if(!goal)return d.release();
  if(s.step==='strike'&&wanted==='spire_glass'&&distance(s,s.pin)<9){
    await steer(s,s.pin);
    if(s.grounded&&d.ready('Space',1.18))await d.tap('Space',176);
    return;
  }
  return steer(s,goal,.55,distance(s,goal)>10?['ShiftLeft']:[]);
}

async function redwall(s){
  const guide=s.route?.next??s.pin;
  if(s.step==='kesh'){
    const fire={x:171.6,z:86.7};
    if(s.saved!=='rest_kesh'&&distance(s,fire)<15){
      if(s.prompt?.id==='rest_kesh')return use();
      if(distance(s,fire)<3&&s.inCombat){
        const foe=s.enemy.find(e=>e.mode==='combat'&&e.d<5);
        if(foe)return hit(s,foe);
      }
      return steer(s,fire,.66);
    }
    if(s.prompt?.id==='npc_kesh')return use();
    return steer(s,guide,.5,distance(s,guide)>6?['ShiftLeft']:[]);
  }
  if(s.step==='rusk'){
    const yard={x:188,z:-4.9};
    const rusk=s.enemy.find(e=>e.codes.includes('captain_rusk')||e.name==='Captain Rusk');
    if(!rusk||distance(s,yard)>19)return steer(s,guide??yard,.5,['ShiftLeft']);
    if(rusk.mounted&&rusk.mode!=='combat')return steer(s,yard,.6,['ShiftLeft']);
    if(s.stance==='whip')return d.move();
    if(s.stance!=='melee'){
      await d.release();
      if(d.ready('Tab',1.05))await d.tap('Tab');
      return;
    }
    if(!rusk.mounted&&!unseated){
      unseated=true;
      const credited=await d.page.eval('G.story.has("rusk_unseated")');
      d.log('unseated',{x:s.x,z:s.z,credited,health:rusk.hp,hp:s.hp},true);
      await d.shot('unseated');
    }
    if(!s.lock)await head(s,rusk.aimPoint??rusk,true,0);
    if(s.lock!==rusk.id&&d.ready('KeyT',.84)&&Math.abs(angle(bearing(s,rusk)-s.cam))<.38){
      await d.tap('KeyT');
      return;
    }
    if(rusk.mounted&&s.lashHint==='Unseat'&&s.grip?.actor===rusk.id&&d.ready('right',1.15)){
      d.log('pull',{x:s.x,z:s.z,d:rusk.d,hp:s.hp},true);
      await d.release();
      return d.click('right',86);
    }
    const warning=s.warnings.find(w=>w.source===rusk.id);
    if(rusk.mounted){
      const flank={x:Math.min(193,Math.max(181,s.x)),z:s.z< -2?-6.9:2.9};
      await walk(s,flank,.6);
      if(warning?.remaining<.36&&Math.abs(s.z+2)<2.1&&d.ready('ShiftLeft',1.34)){
        await d.move('KeyD');
        await d.tap('ShiftLeft',114);
      }
      return;
    }
    if(warning?.remaining<.26&&rusk.d<6.5&&d.ready('ShiftLeft',1.12)){
      await d.release();
      if(rusk.beat==='rusk_heel'&&d.ready('Space',1))return d.tap('Space',274);
      await d.move('KeyA');
      return d.tap('ShiftLeft',140);
    }
    await walk(s,rusk,2);
    if(rusk.d<3.1&&s.skillReady&&d.ready('KeyQ',2)&&!warning)await d.tap('KeyQ');
    else if(rusk.d<3.55&&(!warning||warning.remaining>.65)&&d.ready('left',.36))await d.click('left',78);
    return;
  }
  if(s.step==='climb'){
    if(s.grounded&&s.y>54)return steer(s,s.pin,.6,['ShiftLeft']);
    return climb(s,'pulpit','mesa_pulpit');
  }
  if(s.step==='light'&&distance(s,s.pin)<9){
    if(s.prompt?.id==='spire_redwall')return use();
    return steer(s,s.pin,.6);
  }
  if(s.prompt&&s.prompt.id===s.requirement?.id)return use();
  const danger=s.enemy.find(e=>e.mode==='combat'&&e.d<4.7);
  if(danger)return hit(s,danger);
  if(guide)return steer(s,guide,.52,distance(s,guide)>8?['ShiftLeft']:[]);
}

async function descend(s){
  if(s.mode==='external'||s.saved==='rest_pulpit_delivery'||s.y<39)return d.release();
  if(s.burst.ready&&s.enemy.some(e=>e.tag==='ms07_pulpit'&&e.d<14)&&d.ready('KeyR',3)){
    await d.release();
    d.log('fourth-voice',{x:s.x,y:s.y,z:s.z,enemies:s.enemy.filter(e=>e.d<16).map(e=>[e.name,e.hp,e.d]),equipment:s.equipment},true);
    await d.tap('KeyR',117);
    return;
  }
  if(s.action==='signal_burst'){
    if(s.burst.left&&d.ready('echo',2)){
      d.mark('echo');
      d.log('echo',{...s.burst,hp:s.hp},true);
      await d.shot('echo');
    }
    return;
  }
  const close=s.enemy.find(e=>e.tag==='ms07_pulpit'&&e.d<5.5&&e.mode==='combat');
  if(close)return hit(s,close);
  if(s.prompt?.id==='pulpit_windlass')return use();
  if(s.windlass)return steer(s,s.windlass,.42,distance(s,s.windlass)>7?['ShiftLeft']:[]);
}
async function stride(s,heading){
  const a=angle(heading-s.cam);
  await d.move(Math.cos(a)>.36?'KeyW':Math.cos(a)<-.36&&'KeyS',
    Math.sin(a)>.51?'KeyA':Math.sin(a)<-.51&&'KeyD');
}

async function cantor(s){
  const c=s.cantor,target=s.enemy.find(e=>e.id===c.id);
  const value=[c.phase,c.state,c.attack,s.choir.counter,c.silence>0].join('/');
  if(value!==chorus){
    chorus=value;
    d.log('cantor',{phrase:value,sim:s.now,life:target?.hp,hp:s.hp,water:s.water,swings:s.choir.swings,breaths:s.choir.breaths,d:target?.d},true);
    if((s.choir.counter||c.silence>0||c.state==='transition')&&d.ready('ticket',2)){
      await d.shot(s.choir.counter??(c.silence?'silence':'phase'+c.phase));
      d.mark('ticket');
    }
  }
  if(!target||['awaken','transition'].includes(c.state)||s.mode==='grapple')return d.release();
  if(target.hp<cantHp){cantHp=target.hp;progress=d.wall;}
  if(s.stance==='ranged'){
    if(d.ready('Tab',.8))await d.tap('Tab');
    return;
  }
  const yaw=bearing(s,target);
  if(!s.lock)await head(s,target.aimPoint,true,0);
  if(s.lock!==target.id&&d.ready('KeyT',1.2)&&Math.abs(angle(yaw-s.cam))<.32){
    await d.tap('KeyT');
    return;
  }
  const ring=c.rings.find(t=>t>.01&&t<.35);
  const hymn=c.attack==='hymn_ring';
  const close=hymn&&c.stage===1&&target.d<4.8&&c.windupLeft<.24;
  if(s.grounded&&(close||Number.isFinite(ring))&&d.ready('evade',.92)){
    d.log('hymn-jump',{in:ring??c.windupLeft,d:target.d},true);
    d.mark('evade');
    if(distance(s,s.choir.baton)>.85)await stride(s,bearing(s,s.choir.baton));
    else await d.move();
    return d.tap('Space',215);
  }
  if(hymn&&(c.stage===1&&c.windupLeft<.9||!s.grounded&&c.stage>=2)){
    if(distance(s,s.choir.baton)>.75)return stride(s,bearing(s,s.choir.baton));
    return d.release();
  }
  if(c.aisle&&s.grip?.id==='cantor_hand_'+c.id&&!s.action&&d.ready('right',1.15)){
    d.log('hand',{sim:s.now,x:s.x,z:s.z,d:target.d},true);
    await d.release();
    return d.click('right',101);
  }
  if(c.aisle&&!c.aisle.safe){
    const {x,alternate,min,max}=c.aisle;
    const i=Math.round((s.x-x)/10.8);
    const lane=[alternate,x+(i-1)*10.8,x+i*10.8,x+(i+1)*10.8].filter(p=>Number.isFinite(p)&&p>=min&&p<=max).sort((a,b)=>Math.abs(a-s.x)-Math.abs(b-s.x))[0];
    if(lane!==undefined)return stride(s,bearing(s,{x:lane,z:s.z}));
  }
  if(c.aisle&&c.stage<3)return d.release();
  const step=c.attack==='tempo_step',sweep=['quad_slash','baton_sweep'].includes(c.attack);
  if((step||sweep)&&target.d<(step?14.5:6.4)&&c.stage===1&&c.windupLeft<.57){
    await stride(s,yaw+(step?Math.PI/2:Math.PI));
    if(s.grounded&&d.ready('evade',1)){
      d.mark('evade');
      await d.tap('ShiftLeft',148);
    }
    return;
  }
  if(sweep&&c.stage===2&&target.d<6.4)return stride(s,yaw+Math.PI);
  if(c.phase===3&&!c.silence){
    if(c.attack==='crescendo')return walk(s,target,2.25);
    return d.release();
  }
  await walk(s,target,2.2);
  if(s.action==='signal_burst')return;
  if(c.silence>1.1&&target.d<4.5&&s.burst.ready&&d.ready('KeyR',2)){
    d.log('silent-burst',{d:target.d,sim:s.now,life:target.hp},true);
    return d.tap('KeyR',112);
  }
  if(target.d<3.55&&(!c.windupLeft||c.windupLeft>1)){
    if(s.skillReady&&d.ready('KeyQ',2.5)&&c.stage!==1)return d.tap('KeyQ',87);
    if(d.ready('left',.32))await d.click('left',72);
  }
}
async function undercroft(s){
  if(s.mode==='external')return d.release();
  if(s.step==='tremor'&&s.y>39)return descend(s);
  if(s.step==='tremor'&&s.prompt?.id==='npc_onnoway')return use();
  if(s.step==='sink'&&s.saved!=='rest_lastwater'&&s.x<14&&s.z<10){
    if(s.prompt?.id==='rest_lastwater')return use();
    const bed=await d.page.eval("(()=>{const b=G.interact.get('rest_lastwater');return G.routes.routeTo({x:b.x,y:b.gy,z:b.z,name:b.prompt,near:b.radius})?.next})()");
    if(bed)return steer(s,bed,.53);
  }
  if(!s.inside&&s.prompt?.id===(s.reachedLanding?'sink_resume':'sink_descend'))return use();
  if(s.inside){
    if((s.step==='chord2'&&s.hp<s.maxHp*.89)||(s.step==='chord3'&&s.hp<s.maxHp*.99)){
      await d.release();
      return;
    }
    if(s.prompt?.id===s.requirement?.id&&s.prompt)return use();
    if(s.step==='climb_out'&&['uc_shortcut','uc_exit'].includes(s.prompt?.id))return use();
    if(s.cantor)return cantor(s);
    if(!seasoned&&s.step==='cantor'&&s.y< -76&&s.grounded&&s.bag.includes('salt_cake')&&d.ready('food',1.3)){
      seasoned=await eat(s,'salt_cake');
      return;
    }
    const flight=flights[s.step];
    if(flight&&s.y>flight.at(-1)[1]+1.13){
      let k=landings.get(s.step)??0;
      while(k<flight.length){
        const [x,y,z]=flight[k],target={x,y,z};
        if(distance(s,target)>1.07||Math.abs(s.y-y)>1.49){
          await head(s,target,false,y<s.y-1.2?-.33:-.16);
          await walk(s,target,.3);
          return;
        }
        landings.set(s.step,++k);
      }
    }
    const foe=s.enemy.find(e=>e.tag==='uc_'+s.step);
    if(foe){
      if(s.step==='loft'&&s.burst.ready&&s.enemy.filter(e=>e.tag==='uc_loft'&&e.d<14).length>=3){
        await d.release();
        await d.tap('KeyR',111);
        d.log('loft-burst',{x:s.x,y:s.y,z:s.z,hp:s.hp},true);
        return;
      }
      if(s.action==='signal_burst')return d.move();
      return hit(s,foe);
    }
  }
  const goal=s.route?.next??s.pin;
  if(!goal)return d.release();
  return steer(s,goal,.52,distance(s,goal)>7?['ShiftLeft']:[]);
}
async function callFinale(s){
  if(s.step==='climb_out')return undercroft(s);
  if(s.singer==='riding')return d.release();
  if(s.singerPassHere||['hooked','climb','called'].includes(s.singer)||s.singerPrompt==='Hook the Singer')return hook(s);
  const bank={x:30.9,z:110.03};
  if(s.canCall&&s.grounded&&!s.prompt&&distance(s,bank)<1.6){
    await d.release();
    if(d.ready('KeyF',3)){
      d.log('caller',{sim:s.now,x:s.x,z:s.z,watch:s.wagon?.seconds},true);
      await d.shot('caller');
      await d.tap('KeyF',1140);
    }
    return;
  }
  return steer(s,bank,.31);
}
async function memory(s){
  const {run,wall,next}=s.memory;
  if(!run){
    if(s.prompt?.id===wall.id)return use();
    const side=s.prompt?.id==='npc_onnoway'&&distance(s,wall)<2.65;
    const goal=side?{x:wall.x+.7,z:wall.z-.85}:next||wall;
    return steer(s,goal,.47);
  }
  if(run.stage==='handoff')return d.release();
  if(run.fight==='rusk')return redwall(s);
  if(run.fight==='cantor')return s.cantor?cantor(s):d.release();
  if(s.singer==='riding')mounted=true;
  uzurStart??=run.elapsed;
  if(!mounted&&run.elapsed-uzurStart<21)return hook(s);
  if(!s.mountain)return d.release();
  if(await finale.update(s))progress=d.wall;
}

async function road(s){
  if(s.quest==='main_10_long_signal'&&s.mountain){
    if(await finale.update(s))progress=d.wall;
    return;
  }
  if(s.step==='epilogue'&&s.route?.blocked&&s.pin){
    if(s.mode==='slide'&&d.ready('Space',1.6))await d.tap('Space',181);
    const goal=s.route.next&&distance(s,s.route.next)>2?s.route.next:s.pin;
    return steer(s,goal,.75);
  }
  if(s.quest==='main_09_mountain_walks')return callFinale(s);
  if(s.quest==='main_08_undercroft')return undercroft(s);
  if(s.quest==='main_07_hollow_banner')return redwall(s);
  if(['mount','razor','surf'].includes(s.step)||s.step==='spire_fight'&&s.requirement?.kind==='reach')return erg(s);
  if(s.step==='light'&&s.quest==='main_03_first_voice'){
    if(s.prompt?.id==='spire_erg')return use();
    return steer(s,s.route?.final??s.pin,.35);
  }
  if(s.step==='report'&&s.quest==='main_03_first_voice'){
    const guide=s.route?.next??s.pin;
    if(s.rider){
      if(s.x>-41||s.z<38)return use();
      return steer(s,guide,.9,distance(s,guide)>13&&Math.abs(angle(bearing(s,guide)-s.cam))<.48?['ShiftLeft']:[]);
    }
    if(s.x<-48&&s.z>48){
      if(s.camelTarget&&distance(s,s.camelTarget)<3.5)return use();
      if(s.z<161&&s.z>148&&!s.inCombat&&!s.camelCalled&&d.ready('KeyF',20))await d.tap('KeyF',1020);
      if(s.camelCalled&&s.camel&&distance(s,s.camel)<30&&!s.inCombat)return steer(s,s.camel,2.3);
      return steer(s,guide,.63,distance(s,guide)>8?['ShiftLeft']:[]);
    }
  }
  if(s.step==='roost'||s.step==='barbs'&&s.requirement?.npc==='ysolde'&&s.y<32)return climb(s,'roost','kite_roost');
  if(['barbs','ysolde','marrow'].includes(s.step)&&s.y>31&&distance(s,{x:-89,z:-195})<10&&(s.saved!=='rest_roost'||s.water<3)){
    if(s.prompt?.id==='rest_roost')return use();
    return steer(s,{x:-89,z:-195},.46);
  }
  if(s.step==='barbs'&&s.requirement?.kind==='collect')return barbs(s);
  if(['marrow','hold'].includes(s.step)&&s.quest==='main_04_bones')return marrow(s);
  if(s.quest==='main_05_undertow')return ride(s);
  if(s.step==='jun'&&s.saved!=='rest_saltcutters'){
    if(s.prompt?.id==='rest_saltcutters')return use();
    return steer(s,{x:100,z:132},.56);
  }
  if(s.quest==='main_06_third_voice')return glass(s);
  const want=s.requirement;
  const tag=want?.kind==='kill'&&want.tag;
  const foe=s.enemy.find(a=>tag?a.tag===tag:want?.kind==='kill'&&[].concat(want.target).some(id=>a.codes.includes(id)))??
    s.enemy.find(a=>a.d<4.35&&a.mode==='combat'&&!s.prompt);
  if(s.step==='spire_fight'&&tag==='ms03_guard'&&s.saved!=='rest_erg_runout'&&s.water<3&&s.z<171){
    if(s.prompt?.id==='rest_erg_runout')return use();
    const ray=s.enemy.find(e=>e.mode==='combat'&&e.d<24&&e.tag==='hap_sandstorm_front');
    if(ray)return hit(s,ray);
    const fire={x:-150.4,z:159.3};
    if(distance(s,fire)>1.8||!s.inCombat)return steer(s,fire,.8);
  }
  const quarry=foe||tag&&s.high.find(a=>a.tag===tag);
  if(quarry&&s.level>=3)return hit(s,quarry);
  const practice=s.step==='practice'&&s.targets.length&&/^(hit|shoot)/i.test(s.objective);
  const ranged=practice&&s.objective.includes('kite');
  const post=practice&&s.targets.find(t=>t.flying===!!ranged);
  const ledge=s.step==='rock'&&s.y<4&&s.grips.find(a=>a.src==='lastwater_rock'&&a.d<13.5);
  const lash=ledge||s.step==='load'&&s.load;
  const guide=s.route?.next??s.pin;
  const across=post&&guide&&distance(s,post)>12&&distance(s,guide)>3.6;
  const target=foe||(across?guide:post)||lash||guide;
  if(!target){await d.release();return;}
  if((s.stance==='ranged')!==!!ranged&&d.ready('Tab',1.2)){await d.tap('Tab');return;}
  const dist=distance(s,target);
  if(!foe&&!lash&&!post&&s.prompt&&(
    s.prompt.id===want?.id||s.prompt.id.includes(want?.npc??'??')||
    s.selected&&distance(s.selected,target)<4&&!/^(traveler_|shop_|rest_|npc_)/.test(s.prompt.id)
  )){await use();return;}
  const look=await head(s,target,!!(lash||ranged&&!across),ranged?.00035*dist:lash?0:-.14);
  if(lash&&s.lashHint&&Math.abs(look.yaw)<.19&&Math.abs(look.pitch)<.35&&d.ready('right',1.3)){
    await d.click('right');
    return;
  }
  if(ranged&&!across){
    if(d.mouse==='left'&&d.ready('left',.84))await d.pointer(null);
    else if(dist<22&&Math.abs(look.yaw)<.053&&Math.abs(look.pitch)<.052&&d.ready('left',1.18))await d.pointer('left');
  }else{
    if(d.mouse)await d.pointer(null);
    if((foe||post)&&dist<(post?3.48:3.7)&&Math.abs(look.yaw)<.65&&d.ready('left',.35))await d.click('left',89);
  }
  const slide=s.step==='brask'&&s.route?.next?.name?.includes('chute')&&s.speed>1&&s.y>-12.25;
  await walk(s,target,across?1:ranged?11:ledge?7.3:lash?4.4:foe?2.23:post?2.1:1.14,slide?['KeyC']:[]);
}
