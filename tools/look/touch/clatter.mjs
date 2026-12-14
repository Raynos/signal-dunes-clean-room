// Real-time, two-contact version of the wake mastery test. The bowl,
// equipment and initial lock are prepared once. Every command after that
// is a Chromium touch contact, including the downward flick on Dodge.
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay } from './phone.mjs';

const [origin='http://127.0.0.1:5462/', out='shots/cut', views='pl', rounds='1', approach='together']=process.argv.slice(2);
const directory=resolve(out),session='sd-break-'+process.pid;
let phone,page;

function prepare(lefty) {
  const {rpg:r,cam,combat,spawner,cheat,ui,motor}=G;
  cheat.jump('main_03_first_voice:report');
  G.quests.track('main_03_first_voice',false);
  spawner.reset();
  spawner.setSuppressed(true);
  cheat.level(5);
  Object.assign(ui.settings,{lefty});
  ui.applySettings(false);
  for (const id of ['scimitar_saltsteel','bow_horn','whip_drover','garb_saltcutter']) {
    if(!r.hasItem(id))r.addItem(id);
    r.equip(id);
  }
  r.heal(r.maxHp);
  combat.setStance('melee',true);
  motor.teleport(-222,G.terrain.heightAt(-222,136)+.08,136,0);
  cam.cine.active=false;cam.cine.blend=0;cam.shotT=0;
  cam.snap(0,-.23);
  G.bounties.accept('old_clatter');
  const h=ui.hud;
  h.bannerQ.length=0;h.bannerT=0;h.currentNotice=null;
  h.banner.classList.remove('go');h.rootF.set('has-banner',false);
  h.toasts.textContent='';h.loot.textContent='';
  return {level:r.level,hp:r.hp};
}

function begin(){
  const {stage,events,spawner,combat,input,motor:m,time:t}=G;
  const e=spawner.spawnGroup('old_clatter',1,-222,128,0,{aggro:true,level:5,tag:'duel',leash:80})[0];
  e.yaw=Math.PI;
  if(!combat.lockOn(e))throw Error('Lock failed');
  const s=window.pass={start:t.now,trace:[],moves:[],dive:0,boost:0,offer:0,jumps:0,latch:0,hits:0,broken:0};
  function note(what){s.moves.push([+(t.now-s.start).toFixed(4),what]);}
  s.contacts=[];
  for(const kind of ['pointerdown','pointerup','pointercancel','touchstart']){
    document.addEventListener(kind,event=>{
      const p=event.touches?.[0]??event;
      s.contacts.push([+(t.now-s.start).toFixed(3),kind,p.clientX,p.clientY,
        event.target?.closest?.('button')?.className??event.target?.className,event.isTrusted]);
    },true);
  }
  events.on('player:jump',()=>{s.jumps++;note('jump');});
  events.on('player:dodge',()=>note('dodge'));
  events.on('player:grapple',a=>{if(a.phase==='latch')s.latch++;note(a.phase);});
  events.on('combat:hit',h=>{
    if(h.target===G.player)s.hits+=h.amount;
    note([h.target===G.player?'hurt':'strike',h.zone,h.amount,h.weak]);
  });
  stage.update.push(dt=>{
    if(dt<=0 || t.now-s.start>8)return;
    if(!s.dive && e.atk?.id==='shell_cut' && e.atkPh===2){s.dive=t.now;note('cut');}
    if(!s.boost && m.fromWake){s.boost=t.now;note('ride');}
    if(!s.offer && combat.lashHint==='Shell seam' && s.jumps===2){s.offer=t.now;note('offer');}
    if(!s.broken && e.pose.broken){s.broken=e.pose.broken;note('break');}
    const held=['jump','slide','dash','alt','attack'].filter(k=>input.held(k));
    s.trace.push({at:t.now-s.start,dt,phase:e.atkPh,action:e.pose.beat,state:m.state,held,
      move:[input.move.x,input.move.y],air:m.pos.y-G.terrain.heightAt(m.pos.x,m.pos.z),feet:m.pos.toArray(),
      speed:m.speed,hint:combat.lashHint,lock:combat.lockTarget===e,device:input.device});
  });
  return e.name;
}

async function until(condition,limit=4000){
  const end=Date.now()+limit;
  while(Date.now()<end){
    if(await page.eval('Boolean('+condition+')'))return;
    await delay(6);
  }
  throw Error('No '+condition);
}

async function take(tag,v,n){
  const lefty=n%2===1,portrait=v==='p';
  await phone.rotate(portrait?'portrait':'landscape');
  await phone.open(new URL('?fresh&tier=phone&res=1&pass='+tag,origin).href);
  await page.eval('('+prepare+')('+lefty+')');
  await phone.waitFor('G.input.gameplayEnabled && !G.cam.cine.active && G.motor.grounded');
  await delay(360);
  await page.eval('('+begin+')()');
  let failure='',controls={};
  try {
    await until('document.querySelector(".b-dodge.on")');
    const [stick,jump,dodge,lash,attack]=await Promise.all([
      '[data-touch="move"]','.b-jump.on','.b-dodge.on','.b-alt.on','.b-attack.on',
    ].map(selector=>phone.point(selector)));
    if(!stick||!jump||!dodge||!lash||!attack)throw Error('Missing pad '+JSON.stringify({stick,jump,dodge,lash,attack}));
    controls={stick,jump,dodge,lash,attack};
    await until('pass.dive && G.time.now-pass.dive>=.104');
    const l={id:1,x:stick.x,y:stick.y},r={id:2,x:dodge.x,y:dodge.y};
    if(approach==='steer'){
      const j={id:2,x:jump.x,y:jump.y};
      await phone.start([l,j]);
      await delay(144);
      await phone.move([{...l,y:l.y+(stick.radius||56)},j]);
      await delay(96);
      await phone.release();
    } else await phone.press(jump,268);
    await until('pass.dive && G.time.now-pass.dive>=.394');
    await phone.start([l,r]);
    await delay(15);
    await phone.move([{...l,y:l.y+(stick.radius||56)},{...r,y:r.y+24}]);
    await until('pass.boost || G.time.now-pass.dive>.81');
    await phone.release();
    await until('pass.boost && G.time.now-pass.boost>=.135',600);
    await phone.press(jump,48);
    await until('pass.offer && G.time.now-pass.offer>=.092',850);
    await phone.press(lash,54);
    await until('pass.latch',650);
    await delay(295);
    await phone.press(attack,70);
    await until('pass.broken',980);
  } catch(e) { failure=e.message; }
  await phone.release();
  await phone.screenshot(tag);
  await delay(280);
  const {trace,...result}=await page.eval('window.pass');
  const down=result.contacts.filter(c=>c[1]==='pointerdown');
  const cue=down.some(c=>c[5] && /\bb-jump\b/.test(c[4]) && /\bwake\b/.test(c[4]));
  const ok=result.jumps===2&&!!result.boost&&result.latch===1&&result.broken===2&&!result.hits&&cue;
  const row={tag,lefty,approach,ok,cue,controls,failure,...result,trace,warnings:phone.audioWarnings.slice()};
  writeFileSync(resolve(directory,tag+'.json'),JSON.stringify(row));
  console.log(tag,JSON.stringify({ok,failure,moves:result.moves,inputs:[...new Set(trace.flatMap(t=>t.held))]}));
  return row;
}

const rows=[];
for(let i=0;i<Number(rounds);i++)for(const v of views){
  const tag=v+i,room=session+'-'+tag;
  phone=await Phone.attach({session:room,directory});
  page=phone.page;
  try {
    rows.push(await take(tag,v,i));
  } finally {
    await phone.release();
    phone.page.close();
    await closeSession(room);
  }
}
if(rows.some(r=>!r.ok||r.failure||r.warnings.length))process.exitCode=1;
