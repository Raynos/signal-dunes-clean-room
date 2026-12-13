import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from './phone.mjs';
import { hudMeasureScript } from './hud-measure.mjs';

const { values } = parseArgs({ options: {
  url:{type:'string',default:'http://127.0.0.1:5474/'}, save:{type:'string'}, speaker:{type:'string',default:'nettle'},
  session:{type:'string',default:'dunes-dialogue-framing'}, out:{type:'string',default:'shots/dialogue-framing'},
  layout:{type:'string',default:'portrait'}, 'also-rotate':{type:'boolean'}, large:{type:'boolean'},
  choices:{type:'boolean'}, 'exit-check':{type:'boolean'}, tight:{type:'boolean'}, strict:{type:'boolean'},
  'prompt-check':{type:'boolean'}, 'drag-context':{type:'boolean'}, nearby:{type:'boolean'}, short:{type:'boolean'}, lefty:{type:'boolean'}, pad:{type:'boolean'},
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
    panel:G.ui.panel,speaker:G.dialog.npcId,mode:G.motor.state,health:G.rpg.hp,grounded:G.motor.grounded};
})()`);
const targetIds=[`npc_${values.speaker}`,`traveler_${values.speaker}`];
const planar=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

try {
  if(values.pad) await page.initScript(`(() => {
    // A virtual standard pad exercises the real reader, bindings and menu focus.
    const buttons=Array.from({length:17},()=>({pressed:false,touched:false,value:0}));
    const pad={index:0,id:'QA Standard Controller',mapping:'standard',connected:true,axes:[0,0,0,0],buttons,timestamp:1};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]});
    window.qaPad=(index,pressed)=>{
      buttons[index]={pressed,touched:pressed,value:Number(pressed)};
      pad.timestamp=performance.now();
    };
    window.qaStick=(index,value)=>{pad.axes[index]=value; pad.timestamp=performance.now();};
  })()`);
  if (desk) {
    await page.send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await page.viewport(1440,900,1);phone.w=1440;phone.h=900;
  } else await resize(values.layout);
  await page.open(new URL('signal/OFL.txt',url).href);
  if(await page.eval(`!!localStorage.getItem('signal-dunes.save.v2')`)) throw Error('Use an empty proof profile.');
  await page.eval(`localStorage.setItem('signal-dunes.save.v2',${JSON.stringify(readFileSync(values.save,'utf8'))})`);
  await phone.open(url.href);
  if(desk) await key('Enter','Enter',13,45,'\r');
  else if(!await phone.act('continue')) throw Error('No Continue for this earned save.');
  await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
  if((values.large || values.lefty) && !desk) await readingSettings();
  await approach();
  await phone.waitFor(`G.ui.panel==='dialog' && G.dialog.npcId===${npc}`);
  await capture('opening');
  if(values['prompt-check']){
    report.promptClear=await page.eval('window.qaPromptClear');
    if(values.strict && (!report.promptClear || report.promptClear.opacity!=='0' || report.promptClear.pointer!=='none')) {
      throw Error('An obsolete prompt stayed visible or interactive after the action.');
    }
  }
  if(values['also-rotate']&&!desk){
    await resize(values.layout==='portrait'?'landscape':'portrait');
    await capture('rotated');
  }
  if(values.choices){
    for(let i=0;i<8 && !await page.eval('!!document.querySelector(".scr.on .dbox.pick")');i++) {
      await continueLine();
      await delay(140);
    }
    await phone.waitFor('!!document.querySelector(".scr.on .dbox.pick")',2000);
    await capture('choices');
    if(values['also-rotate']&&!desk){
      await resize(values.layout);
      await capture('choices-return');
    }
  }
  if(values.strict && report.frames.some(frame=>frame.faces.some(face=>!face.front||face.y>frame.panelTop-13||face.x<24||face.x>frame.width-24))) {
    throw Error('A speaker head leaves the live dialogue frame.');
  }
  if(values.tight && values.strict){
    const opening=report.frames[0];
    if(!report.approach || report.approach.gap>=.55 || opening.gap<.87 || !opening.grounded || opening.colliderError>.001) {
      throw Error('The overlap or its physical separation was not reproduced.');
    }
  }
  if(values['exit-check']) await exitAndLook();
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

async function padPress(button, ms=125){
  await page.eval(`qaPad(${button},true)`);
  await delay(ms);
  await page.eval(`qaPad(${button},false)`);
  await delay(70);
  await phone.waitFor('G.input.device==="gamepad"');
  report.virtualPadHint=await page.eval('G.input.controlHint("interact")');
}

async function turn(difference,s){
  if(!desk) return phone.look(difference,0,s.look);
  const dx=-Math.max(-1.3,Math.min(1.3,difference))/.0022;
  const count=Math.ceil(Math.abs(dx)/22);
  const move=(x,y=435)=>page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,button:'none',buttons:0});
  // A menu resets the initial mouse sample. Whole turns stay within the central field.
  await move(32,32);
  await move(720-dx/2);
  for(let i=1;i<=count;i++){await delay(17);await move(720-dx/2+dx*i/count);}
}

async function resize(layout){
  const size=values.short ? layout==='portrait'?[360,740]:[640,360] : undefined;
  await phone.rotate(layout,size);
}

async function readingSettings(){
  if(!await phone.pad('pause') || !await phone.act('tab','Settings') || !await phone.act('option-page','Accessibility')) throw Error('No Accessibility settings.');
  if(values.large){
    const sel='.scr.on #opt-textScale';
    const slider=await findSetting(sel);
    const right=await page.eval(`document.querySelector('${sel}').getBoundingClientRect().right`);
    await phone.press({x:right-2,y:slider.y});
    await phone.waitFor('G.ui.settings.textScale===1.3');
    report.textScale=1.3;
  }
  if(values.lefty){
    const toggle=await findSetting('.scr.on #opt-lefty');
    await phone.press(toggle);
    await phone.waitFor('G.ui.settings.lefty');
    report.lefty=true;
  }
  await phone.act('close');
}

async function findSetting(sel){
  for(let i=0;i<5&&!await phone.point(sel);i++){
    const scroller=await phone.point('.scr.on .option-body');
    if(!scroller)throw Error('No Accessibility scroll field.');
    await phone.drag(scroller,0,-155,195);
  }
  const field=await phone.point(sel);
  if(!field)throw Error(`Setting is unavailable: ${sel}`);
  return field;
}

async function continueLine(){
  if(desk)await key('KeyF','f',70);
  else await phone.act('dlg-next');
}

async function exitAndLook(){
  if(desk)await key('Escape','Escape',27);
  else {
    for(let i=0;i<14&&await page.eval('G.dialog.isOpen');i++){
      const choices=await page.eval(`[...document.querySelectorAll('.scr.on [data-act="dlg-choice"]')].map(b=>({arg:b.dataset.arg,text:b.innerText}))`);
      if(choices.length){
        const answer=choices.find(p=>/leave|farewell|goodbye|thank you|I will light/i.test(p.text))??choices.at(-1);
        if(!await phone.tap(`.scr.on [data-act="dlg-choice"][data-arg="${answer.arg}"]`)) throw Error('Cannot reach the visible dialogue choice.');
      }else await continueLine();
      await delay(130);
    }
  }
  await phone.waitFor('G.input.gameplayEnabled && !G.dialog.isOpen',3500);
  const before=await state();
  if(desk)await turn(.43,before);
  else if(values['drag-context']) await dragContext(before);
  else await phone.look(.43,0,before.look);
  await delay(180);
  const after=await state();
  report.return={yaw:wrapped(after.yaw-before.yaw),panel:after.panel,mode:after.mode};
  if(Math.abs(report.return.yaw)<.30 || report.return.panel)throw Error('Native look did not resume after dialogue.');
  await phone.screenshot('return-to-play');
}

async function dragContext(before){
  const selector='.w-prompt.on.context-position';
  await phone.waitFor(`!!document.querySelector(${JSON.stringify(selector)})`,1600);
  const hit=await phone.point(selector);
  if(!hit)throw Error('The nearby chip is not reachable after dialogue.');
  const dx=phone.lookPixels(.43,0,before.look).x;
  await phone.drag(hit,dx,0,180);
  report.draggedPrompt=hit.label;
}

async function approach(){
  for(let n=0;n<52;n++){
    const s=await state();
    if(!s)throw Error('The speaker is absent.');
    if(s.panel==='dialog')return;
    if(targetIds.includes(s.near)){
      const stance=values.tight&&!desk?await narrowApproach(s):s;
      report.approach={...stance,gap:planar(stance,stance.target)};
      if(values['prompt-check']) await checkPrompt();
      await phone.screenshot('approach');
      if(values.nearby){
        if(await chooseNearby(stance))return;
        throw Error('The real approach did not have two available actions.');
      }
      if(values.pad) await padPress(2);
      else if(desk)await key('KeyF','f',70);
      else if(!await phone.tap('.sd-ui .w-prompt.on'))throw Error('The contextual button is unreachable.');
      return;
    }
    if(!desk&&s.options.some(id=>targetIds.includes(id))){
      if(values['prompt-check']) await checkPrompt();
      if(await chooseNearby(s))return;
    }
    const path=await page.eval(`G.routes.walk(G.motor.pos,${JSON.stringify(s.target)})`);
    const next=path.find(p=>planar(s,p)>1.6)??s.target;
    const d=wrapped(Math.atan2(s.x-next.x,s.z-next.z)-s.yaw);
    if(Math.abs(d)>.10){await turn(d,s);continue;}
    const cap=Math.max(125,(planar(s,s.target)-1.6)*143);
    const ms=Math.max(110,Math.min(570,cap,planar(s,next)*135));
    if(desk)await key('KeyW','w',87,ms);
    else await phone.walk(0,1,ms);
  }
  throw Error('The native path did not reach the speaker.');
}

async function checkPrompt(){
  if(values.pad && !await page.eval('G.input.device==="gamepad"')){
    await page.eval('qaStick(2,.45)');
    await phone.waitFor('G.input.device==="gamepad"');
    await page.eval('qaStick(2,0)');
    await delay(250);
  }
  await phone.waitFor('!!document.querySelector(".w-prompt.on.context-position")',1700);
  const frame=await page.eval(hudMeasureScript);
  const prompt=frame.rects.find(r=>r.role==='prompt');
  const {courier,stick,markers}=await page.eval(`(async () => {
    const {courierPromptBounds}=await import('/src/ui/contextPrompt.ts');
    const ring=document.querySelector('.stick .ring');
    return {courier:courierPromptBounds(innerWidth,innerHeight,G.motor.pos.clone()),
      stick:ring?.getBoundingClientRect().toJSON(),markers:[...document.querySelectorAll('.np.on[data-fac="npc"], .w-grap.on, .wp.on')]
        .map(n=>({label:n.innerText, box:n.getBoundingClientRect().toJSON(),
          copy:[...n.querySelectorAll('.nt, .ttl')].map(text=>({text:text.innerText,size:getComputedStyle(text).fontSize,color:getComputedStyle(text).color})),
          backing:n.querySelector('.nameplate-copy') ? getComputedStyle(n.querySelector('.nameplate-copy')).backgroundColor : null}))};
  })()`);
  if(!prompt)throw Error('No contextual hit target.');
  const intersects=box=>!!box && prompt.x<box.right && prompt.x+prompt.w>box.left && prompt.y<box.bottom && prompt.y+prompt.h>box.top;
  const bodyOverlap=intersects(courier), stickOverlap=intersects(stick);
  const overlaps=frame.overlaps.filter(row=>row.roles.includes('prompt'));
  const markerOverlap=markers.filter(marker=>intersects(marker.box));
  report.prompt={viewport:frame.viewport,prompt,courier,stick,markers,bodyOverlap,stickOverlap,markerOverlap,overlaps,outside:frame.outside.filter(row=>row.role==='prompt')};
  if(values.strict && (bodyOverlap || stickOverlap || markerOverlap.length || overlaps.length || prompt.blocked || report.prompt.outside.length)) {
    throw Error('The contextual action covers a protected part of the frame.');
  }
  await page.eval(`(() => {
    if(window.qaPromptClearListener)return;
    window.qaPromptClearListener=G.events.on('ui:prompt',p=>{
      if(p.text)return;
      const button=document.querySelector('.w-prompt');
      const css=getComputedStyle(button);
      window.qaPromptClear={opacity:css.opacity,pointer:css.pointerEvents,visibility:css.visibility};
    });
  })()`);
}

async function chooseNearby(s){
  if(s.options.length<2 || !s.options.some(id=>targetIds.includes(id)))return false;
  await phone.waitFor('G.ui.hud.contextAvailable',900);
  if(values.pad)await padPress(2,475);
  else if(desk)await key('KeyF','f',70,475);
  else if(!await phone.tap('.sd-ui .w-prompt.on[data-context-options]',undefined,475))return false;
  await phone.waitFor('G.ui.panel==="context"',1200);
  const contextRows=`[...document.querySelectorAll('.scr.on [data-act="context-use"]')].map(n=>n.dataset.arg)`;
  report.context={before:s.options,rows:await page.eval(contextRows) };
  await phone.screenshot('nearby');
  if(values['also-rotate']&&!desk){
    await resize(values.layout==='portrait'?'landscape':'portrait');
    report.context.rotatedRows=await page.eval(contextRows);
    if(JSON.stringify(report.context.rotatedRows)!==JSON.stringify(report.context.rows))throw Error('Rotation changed the nearby actions.');
    await phone.screenshot('nearby-rotated');
    await resize(values.layout);
  }
  for(const id of targetIds){
    if(!report.context.rows.includes(id))continue;
    if(values.pad||desk){
      const chosen=`document.activeElement?.dataset.arg===${JSON.stringify(id)}`;
      for(let i=0;i<12&&!await page.eval(chosen);i++){
        if(values.pad)await padPress(13);
        else await key('Tab','Tab',9,38);
      }
      if(!await page.eval(chosen))throw Error('Cannot focus the nearby option.');
      if(values.pad)await padPress(0);
      else await key('Enter','Enter',13,45,'\r');
      return true;
    }
    if(await phone.tap(`.scr.on [data-act="context-use"][data-arg="${id}"]`))return true;
  }
  await phone.act('close');
  return false;
}

async function narrowApproach(s){
  // Close the last steps with a light stick. The engine still owns all movement.
  for(let i=0;i<14;i++){
    const dx=s.target.x-s.x,dz=s.target.z-s.z;
    const gap=Math.hypot(dx,dz);
    if(gap>.17&&gap<.48&&s.grounded)return s;
    const c=Math.cos(s.yaw),n=Math.sin(s.yaw),step=(gap>.32?1:-1)*.46/Math.max(.025,gap);
    await phone.walk((c*dx-n*dz)*step,(-n*dx-c*dz)*step,Math.min(260,Math.max(125,(gap-.32)*390)));
    await delay(130);
    s=await state();
  }
  throw Error('The real stick could not close to an overlap.');
}

async function capture(name){
  await delay(890);
  const frame=await page.eval(`(() => {
    const actor=G.npcs.get(${npc}) ?? G.social.people.find(p=>p.id===${npc})?.actor;
    const camera=G.camera, head=G.playerRig.body.bones.head, feet=G.motor.pos;
    const body=G.motor.body.translation();
    const panel=document.querySelector('.scr.on .dbox').getBoundingClientRect();
    const point=(x)=>{const v=x.clone().project(camera);return {x:(v.x+1)*innerWidth/2,y:(1-v.y)*innerHeight/2,front:v.z>-1&&v.z<1,world:x.toArray()}};
    const map=(bone,feet,height)=>bone ? bone.localToWorld(feet.clone().set(0,.081,-.063)) : feet.clone().add(feet.clone().set(0,height*.91,0));
    return {width:innerWidth,height:innerHeight,panelTop:panel.top,headroom:panel.top/innerHeight,
      faces:[point(map(head,G.motor.pos,1.8)),point(map(actor.body?.root?.getObjectByName('head') ?? actor.root.getObjectByName('head'),actor.pos,actor.height))],
      camera:camera.position.toArray(),player:feet.toArray(),npc:actor.pos.toArray(),fov:camera.fov,distance:G.cam.boom,
      gap:Math.hypot(feet.x-actor.pos.x,feet.z-actor.pos.z),grounded:G.motor.grounded,
      colliderError:Math.hypot(feet.x-body.x,feet.z-body.z),
      lens:G.cam.dialogue?.debug ?? null,choice:document.querySelector('.dbox.pick')!==null};
  })()`);
  report.frames.push({name,...frame});
  await phone.screenshot(name);
}
