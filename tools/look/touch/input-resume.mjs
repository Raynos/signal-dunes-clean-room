import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type:'string', default:'http://127.0.0.1:5474/' },
  save: { type:'string' }, out: { type:'string', default:'shots/input-resume' },
  session: { type:'string', default:'dunes-input-resume' }, strict:{type:'boolean'},
} });
if (!values.save) throw Error('Use an earned Lastwater save.');
const saved = readFileSync(values.save, 'utf8');
const directory = resolve(values.out);
const phone = await Phone.attach({session:values.session,directory,profile:resolve(directory,'profile')});
const page = phone.page;
const desktop = new URL(values.url);
desktop.searchParams.set('tier','desktop');
const mobile = new URL(values.url);
mobile.searchParams.set('tier','phone');
const report={steps:[],errors:[]};
const state = (record=false) => page.eval(`({panel:G.ui.panel,enabled:G.input.gameplayEnabled,locked:G.input.pointerLocked,
  actualLock:!!document.pointerLockElement,device:G.input.device,mode:G.motor.state,yaw:G.cam.yaw,pitch:G.cam.pitch,at:G.motor.pos.toArray(),
  dx:G.input.touch.stickX,dy:G.input.touch.stickY,look:G.input.settings.lookSensitivity,width:innerWidth,height:innerHeight,
  active:document.activeElement?.tagName,field:document.elementFromPoint(innerWidth/2,innerHeight/2)?.outerHTML?.slice(0,140),
  visible:document.visibilityState,events:${record ? 'window.__inputEvidence?.splice(0)' : 'undefined'}})`,3500);
const step = async (name, extra={}) => { const observed=await state(true); report.steps.push({name,...observed,...extra}); return observed; };
const point = async selector => phone.point(selector);
const fire = async (type,x=720,y=445,button='none',buttons=0) => page.send('Input.dispatchMouseEvent',{type,x,y,button,buttons,clickCount:button==='none'?0:1});
const click = async (x=720,y=445) => { await fire('mousePressed',x,y,'left',1); await fire('mouseReleased',x,y,'left',0); };
const key = async (code, name, native) => {
  const p = {code,key:name,windowsVirtualKeyCode:native,nativeVirtualKeyCode:native};
  await page.send('Input.dispatchKeyEvent',{type:'rawKeyDown',...p});
  await delay(80);
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',...p});
};
async function mouseLook(name) {
  await fire('mouseMoved',650,434);
  await delay(55);
  const before = await state();
  for (let i=1;i<7;i++) { await fire('mouseMoved',650+i*23,434-i*4); await delay(28); }
  const after=await state();
  const displacement=Math.hypot(wrapped(after.yaw-before.yaw),after.pitch-before.pitch);
  return step(name,{displacement});
}
async function touchLook(name) {
  const before=await state();
  await phone.look(-.44,.06,1);
  await delay(120);
  const after=await state();
  const displacement=Math.hypot(wrapped(after.yaw-before.yaw),after.pitch-before.pitch);
  return step(name,{displacement});
}

try {
  await page.initScript(`(() => {
    window.__inputEvidence=[];
    const log=(type, extra={})=>window.__inputEvidence.push({type,active:navigator.userActivation?.isActive,
      lock:!!document.pointerLockElement,time:Math.round(performance.now()),...extra});
    const lock=HTMLCanvasElement.prototype.requestPointerLock;
    if(lock)HTMLCanvasElement.prototype.requestPointerLock=function(...args){
      log('lock-request',{id:this.id});
      const p=lock.apply(this,args);
      p?.catch(e=>log('lock-rejection',{reason:String(e)}));
      return p;
    };
    for(const type of ['pointerlockchange','pointerlockerror','pointerdown','pointercancel','pointerup','keydown','keyup']) document.addEventListener(type,e=>{
      if(window.__inputEvidence.length>100)return;
      log(type,{key:e.code,pointer:e.pointerType,target:e.target?.tagName,id:e.target?.id});
    },true);
  })()`);
  await page.send('Emulation.setTouchEmulationEnabled',{enabled:false});
  await page.viewport(1440,900,1); phone.w=1440; phone.h=900;
  await page.open(new URL('signal/OFL.txt',desktop).href);
  if (await page.eval(`!!localStorage.getItem('signal-dunes.save.v2')`)) throw Error('Use an empty proof profile.');
  await page.eval(`localStorage.setItem('signal-dunes.save.v2',${JSON.stringify(saved)})`);
  await phone.open(desktop.href);
  const entry=await point('.scr.on [data-act="continue"]');
  if (!entry) throw Error('No Continue on desktop.');
  await click(entry.x,entry.y);
  await phone.waitFor('G.input.gameplayEnabled');
  await delay(350);
  if (!(await state()).locked) { await click(); await delay(300); }
  await mouseLook('desktop-before-chart');
  await key('KeyM','m',77); await phone.waitFor('G.ui.panel === "map"'); await step('desktop-chart');
  await phone.screenshot('desktop-chart');
  await key('KeyM','m',77); await phone.waitFor('G.ui.panel === null'); await delay(380);
  await mouseLook('desktop-after-m');
  if (!(await state()).locked) { await click(); await delay(250); }
  await mouseLook('desktop-after-canvas-click');
  await key('KeyM','m',77); await phone.waitFor('G.ui.panel === "map"');
  await key('Escape','Escape',27); await phone.waitFor('G.ui.panel === null'); await delay(350);
  await mouseLook('desktop-after-escape');
  await phone.screenshot('desktop-return');

  // Reuse the exact target and profile, including the transition from a locked desktop page.
  await phone.rotate('landscape');
  await phone.open(mobile.href);
  if (!await phone.act('continue')) throw Error('No Continue on the same tab at phone tier.');
  await phone.waitFor('G.input.gameplayEnabled');
  await touchLook('phone-same-tab');
  if (!await phone.pad('pause') || !await phone.act('tab','Chart')) throw Error('Phone Chart entry is unavailable.');
  await phone.waitFor('G.ui.panel === "map"');
  await phone.rotate('portrait');
  await phone.screenshot('portrait-chart');
  if (!await phone.act('close')) throw Error('No visible Chart close.');
  await phone.waitFor('G.ui.panel === null');
  await touchLook('portrait-after-chart');
  const move=await point('[data-touch="move"]');
  await phone.start([{x:move.x,y:move.y,id:1}]);
  await phone.move([{x:move.x+48,y:move.y-19,id:1}]);
  await delay(260);
  await step('before-live-rotation');
  await page.send('Emulation.setDeviceMetricsOverride',{width:874,height:402,deviceScaleFactor:1,mobile:true,
    screenWidth:874,screenHeight:402,screenOrientation:{type:'landscapePrimary',angle:90}});
  phone.w=874;phone.h=402;phone.orientation='landscape';
  await delay(220);
  await step('during-live-rotation');
  await phone.release();
  await touchLook('landscape-after-rotation');
  await phone.screenshot('landscape-return');
  if (values.strict) {
    for(const row of report.steps.filter(s=>s.displacement!==undefined)) {
      if(row.displacement<.08) throw Error('Look did not recover at '+row.name);
    }
    const rotated=report.steps.find(s=>s.name==='during-live-rotation');
    if(Math.hypot(rotated.dx,rotated.dy)>.02) throw Error('The old move contact persisted after rotation.');
  }
} catch (e) {
  report.errors.push(String(e));
  await phone.screenshot('input-blocker').catch(()=>{});
  throw e;
} finally {
  writeFileSync(resolve(directory,'input-resume.json'),JSON.stringify({...report,exceptions:phone.audioWarnings},null,2));
  await phone.release().catch(()=>{});
  phone.page.close();
  await closeSession(values.session);
}
