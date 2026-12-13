import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  url:{type:'string',default:'http://127.0.0.1:5474/'}, save:{type:'string'}, speaker:{type:'string',default:'nettle'},
  session:{type:'string',default:'dunes-dialogue-framing'}, out:{type:'string',default:'shots/dialogue-framing'},
  layout:{type:'string',default:'portrait'}, 'also-rotate':{type:'boolean'}, strict:{type:'boolean'},
} });
if (!values.save || !['portrait','landscape','desktop'].includes(values.layout)) throw Error('Use an earned checkpoint and a supported layout.');
const directory=resolve(values.out), url=new URL(values.url), desk=values.layout==='desktop';
url.searchParams.set('tier',desk?'desktop':'phone');
if (desk) url.searchParams.set('pointer','free');
const phone=await Phone.attach({session:values.session,directory,profile:resolve(directory,'profile')});
const page=phone.page, npc=JSON.stringify(values.speaker);
const report={speaker:values.speaker,frames:[]};
const state=()=>page.eval(`(() => {
  const npc=${npc}, actor=G.npcs.get(npc) ?? G.social.people.find(p=>p.id===npc)?.actor;
  if(!actor) return null;
  const p=G.motor.pos, a=actor.pos;
  return {x:p.x,y:p.y,z:p.z,target:{x:a.x,y:a.y,z:a.z},yaw:G.cam.yaw,pitch:G.cam.pitch,near:G.interact.nearest?.id,
    options:G.interact.alternatives().map(p=>p.id),look:G.input.settings.touchSensitivity*G.input.lookScale,
    panel:G.ui.panel,speaker:G.dialog.npcId,mode:G.motor.state,health:G.rpg.hp};
})()`);
const targetIds=[`npc_${values.speaker}`,`traveler_${values.speaker}`];
const planar=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

try {
  if (desk) {
    await page.send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await page.viewport(1440,900,1);phone.w=1440;phone.h=900;
  } else await phone.rotate(values.layout);
  await page.open(new URL('signal/OFL.txt',url).href);
  if(await page.eval(`!!localStorage.getItem('signal-dunes.save.v2')`)) throw Error('Use an empty proof profile.');
  await page.eval(`localStorage.setItem('signal-dunes.save.v2',${JSON.stringify(readFileSync(values.save,'utf8'))})`);
  await phone.open(url.href);
  if(desk) await key('Enter','Enter',13,45,'\r');
  else if(!await phone.act('continue')) throw Error('No Continue for this earned save.');
  await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
  await approach();
  await phone.waitFor(`G.ui.panel==='dialog' && G.dialog.npcId===${npc}`);
  await capture('opening');
  if(values['also-rotate']&&!desk){
    await phone.rotate(values.layout==='portrait'?'landscape':'portrait');
    await capture('rotated');
  }
  if(values.strict && report.frames.some(frame=>frame.faces.some(face=>!face.front||face.y>frame.panelTop-13||face.x<24||face.x>frame.width-24))) {
    throw Error('A speaker head leaves the live dialogue frame.');
  }
} catch(e) {
  report.failure=String(e);
  report.blocker=await state().catch(()=>null);
  await phone.screenshot('dialogue-blocker').catch(()=>{});
  throw e;
} finally {
  writeFileSync(resolve(directory,'dialogue-framing.json'),JSON.stringify({...report,exceptions:phone.audioWarnings},null,2));
  await phone.release().catch(()=>{});
  phone.page.close();await closeSession(values.session);
}

async function key(code,key,windowsVirtualKeyCode,ms=55,text){
  const p={code,key,windowsVirtualKeyCode};
  await page.send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',...p,text});
  await delay(ms);
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',...p});
}

async function turn(difference,s){
  if(!desk) return phone.look(difference,0,s.look);
  const dx=-Math.max(-1.3,Math.min(1.3,difference))/.0022;
  const count=Math.ceil(Math.abs(dx)/22);
  const move=x=>page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y:435,button:'none',buttons:0});
  // A menu resets the initial mouse sample. Whole turns stay within the central field.
  await move(720-dx/2);
  for(let i=1;i<=count;i++){await delay(17);await move(720-dx/2+dx*i/count);}
}

async function approach(){
  for(let n=0;n<52;n++){
    const s=await state();
    if(!s)throw Error('The speaker is absent.');
    if(s.panel==='dialog')return;
    if(targetIds.includes(s.near)){
      await phone.screenshot('approach');
      if(desk)await key('KeyF','f',70);
      else await phone.tap('.sd-ui .w-prompt.on');
      return;
    }
    if(!desk&&s.options.some(id=>targetIds.includes(id))){
      if(await phone.tap('.sd-ui .w-prompt.on[data-gesture="context"]',undefined,500)){
        for(const id of targetIds)if(await phone.tap(`.scr.on [data-act="context-use"][data-arg="${id}"]`))return;
        await phone.act('close');
      }
    }
    const path=await page.eval(`G.routes.walk(G.motor.pos,${JSON.stringify(s.target)})`);
    const next=path.find(p=>planar(s,p)>1.6)??s.target;
    const d=wrapped(Math.atan2(s.x-next.x,s.z-next.z)-s.yaw);
    if(Math.abs(d)>.10){await turn(d,s);continue;}
    const ms=Math.max(110,Math.min(570,planar(s,next)*135));
    if(desk)await key('KeyW','w',87,ms);
    else await phone.walk(0,1,ms);
  }
  throw Error('The native path did not reach the speaker.');
}

async function capture(name){
  await delay(890);
  const frame=await page.eval(`(() => {
    const actor=G.npcs.get(${npc}) ?? G.social.people.find(p=>p.id===${npc})?.actor;
    const camera=G.camera, head=G.playerRig.body.bones.head;
    const panel=document.querySelector('.scr.on .dbox').getBoundingClientRect();
    const point=(x)=>{const v=x.clone().project(camera);return {x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2,front:v.z>-1&&v.z<1,world:x.toArray()}};
    const map=(bone,feet,height)=>bone ? bone.localToWorld(feet.clone().set(0,.081,-.063)) : feet.clone().add(feet.clone().set(0,height*.91,0));
    return {width:innerWidth,height:innerHeight,panelTop:panel.top,headroom:panel.top/innerHeight,
      faces:[point(map(head,G.motor.pos,1.8)),point(map(actor.body?.root?.getObjectByName('head') ?? actor.root.getObjectByName('head'),actor.pos,actor.height))],
      camera:camera.position.toArray(),player:G.motor.pos.toArray(),npc:actor.pos.toArray(),fov:camera.fov,distance:G.cam.boom,
      lens:G.cam.dialogue?.debug ?? null,choice:document.querySelector('.dbox.pick')!==null};
  })()`);
  report.frames.push({name,...frame});
  await phone.screenshot(name);
}
