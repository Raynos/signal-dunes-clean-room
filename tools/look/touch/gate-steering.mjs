import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  url:{type:'string',default:'http://127.0.0.1:5474/'}, save:{type:'string'}, session:{type:'string',default:'dunes-gate-steering'},
  out:{type:'string',default:'shots/gate-steering'}, layout:{type:'string',default:'portrait'}, strict:{type:'boolean'},
  'check-actions':{type:'boolean'},
} });
if (!values.save || !['portrait','landscape'].includes(values.layout)) throw Error('Use an earned Lastwater save and a phone orientation.');
const directory=resolve(values.out), url=new URL(values.url), report={layout:values.layout,steps:[]};
url.searchParams.set('tier','phone');
const phone=await Phone.attach({session:values.session,directory,profile:resolve(directory,'profile')});
const page=phone.page;
const state=()=>page.eval(`({x:G.motor.pos.x,y:G.motor.pos.y,z:G.motor.pos.z,yaw:G.cam.yaw,pitch:G.cam.pitch,
  boom:G.cam.boom,hp:G.rpg.hp,speed:G.motor.speed,input:[G.input.move.x,G.input.move.y],mode:G.motor.state,sprinting:G.motor.sprinting,
  look:G.input.settings.touchSensitivity*G.input.lookScale})`);
const planar=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);

try {
  await phone.rotate(values.layout);
  await page.open(new URL('signal/OFL.txt',url).href);
  if (await page.eval(`!!localStorage.getItem('signal-dunes.save.v2')`)) throw Error('Use an empty proof profile.');
  await page.eval(`localStorage.setItem('signal-dunes.save.v2',${JSON.stringify(readFileSync(values.save,'utf8'))})`);
  await phone.open(url.href);
  if (!await phone.act('continue')) throw Error('The earned Continue is unavailable.');
  await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
  // Approach from the town side along the same gate the independent visitor entered.
  await walkTo({x:-1,z:64});
  await face(0,-.05);
  await delay(900);
  await phone.screenshot('outside-gate');
  await hold('diagonal-correction', .29, .95, 1100);
  await hold('side-step', -1, 0, 1080);
  // Align physically again. Move through the mouth without touching the look field.
  await face(0,-.05);
  await walkTo({x:-1,z:55});
  await face(0,-.05);
  await phone.screenshot('through-gate');
  report.reached=await state();
  if (values.strict && report.steps.some(s=>Math.abs(s.yawShift)>.055 || s.distance<2.1)) throw Error('The move stick did not keep the view steady or advance at the gate.');
  if (values['check-actions']) await checkActions();
} catch (e) {
  report.failure=String(e);
  await phone.screenshot('gate-blocker').catch(()=>{});
  throw e;
} finally {
  writeFileSync(resolve(directory,'gate-steering.json'),JSON.stringify({...report,exceptions:phone.audioWarnings},null,2));
  await phone.release().catch(()=>{});
  phone.page.close(); await closeSession(values.session);
}

async function face(yaw,pitch=null) {
  for(let i=0;i<9;i++){
    const s=await state();
    const dy=wrapped(yaw-s.yaw), dp=pitch===null?0:pitch-s.pitch;
    if(Math.hypot(dy,dp)<.04)return;
    await phone.look(dy,dp,s.look);
  }
  throw Error('Could not face the next gate turn with the look field.');
}

async function walkTo(goal) {
  for(let i=0;i<33;i++){
    const s=await state();
    const remaining=planar(s,goal);
    if(remaining<1.7)return;
    const route=await page.eval(`G.routes.walk(G.motor.pos,${JSON.stringify(goal)})`);
    const next=route.find(p=>planar(s,p)>1.45)??goal;
    const dy=next.x-s.x, dz=next.z-s.z;
    await face(Math.atan2(-dy,-dz));
    await phone.walk(0,1,Math.max(190,Math.min(620,planar(s,next)*139)));
  }
  throw Error('The native sampler did not reach the gate turn ' + JSON.stringify(goal));
}

async function hold(name,x,y,ms) {
  const from=await state();
  await phone.walk(x,y,ms);
  await delay(140);
  const to=await state();
  report.steps.push({name,from,to,yawShift:wrapped(to.yaw-from.yaw),distance:planar(from,to)});
  await phone.screenshot(name);
}

async function checkActions() {
  const labels=await page.eval(`Object.fromEntries(['jump','dodge'].map(name=>{
    const p=document.querySelector('.b-'+name+'.on');
    return [name,p&&{spoken:p.getAttribute('aria-label'),ink:getComputedStyle(p,'::after').content,side:p.getBoundingClientRect().toJSON()}];
  }))`);
  if(!labels.jump?.ink?.includes('Jump') || !labels.dodge?.ink?.includes('Dodge')) throw Error('The novice pads lack their action names.');
  const before=await state();
  if(!await phone.pad('jump'))throw Error('The named Jump pad is unavailable.');
  await phone.waitFor('G.motor.state==="air"',900);
  const jump=await state();
  await phone.screenshot('first-jump');
  await phone.waitFor('G.motor.grounded && G.motor.state==="ground"',2600);
  const sprint=await phone.walk(0,1,770,'dash',state);
  await delay(210);
  report.actions={labels,before,jump,sprint,released:await state()};
  if(jump.y <= before.y || !sprint?.sprinting || report.actions.released.input.some(Boolean)) throw Error('Jump, hold to sprint or touch release did not match the labels.');
}
