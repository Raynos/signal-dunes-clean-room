// Use an isolated, single-tab profile after a real checkpoint with a bow.
// A second blank tab supplies operating-system focus loss without emitting
// synthetic blur events into the page. Only the tab we opened is closed.
import {parseArgs} from 'node:util';
import {ab} from '../../media/cdp.mjs';
import {Desktop,delay} from './desktop.mjs';

const {values:o}=parseArgs({options:{
  url:{type:'string',default:'http://127.0.0.1:5473/'},
  out:{type:'string',default:'shots/desktop-journey'},
  session:{type:'string',default:'signal-dunes-desktop'},
}});
const d=await Desktop.open({...o,reload:true});
const read=()=>d.page.eval(`({
  t:G.time.now,lock:G.input.pointerLocked,focus:document.hasFocus(),paused:G.paused,
  stance:G.combat.stance,action:G.combat.action?.id,ads:G.combat.ads,fov:G.camera.fov,
  held:G.input.held('alt'),view:G.cam.mode,gear:G.rpg.inventory.equipped.ranged
})`);
async function check(name,condition,timeout=3500){
  const begin=Date.now();
  let s;
  do {
    await delay(61);
    s=await read();
    if(condition(s)){
      d.log(name,s,true);
      return;
    }
  }while(Date.now()-begin<timeout);
  d.log('failed-'+name,s,true);
  throw Error(name);
}
async function lock(){
  if((await read()).paused){
    if(!await d.button('close'))await d.tap('Escape');
    await delay(320);
  }
  if(!(await read()).lock){
    await d.point(640,400);
    await d.click();
  }
  await check('pointer',s=>s.lock&&s.focus&&!s.paused);
}
const raised=s=>s.ads===1&&s.view==='first'&&s.stance==='ranged'&&!s.held;
try {
  if(!(await read()).gear)throw Error('The earned loadout needs a ranged weapon.');
  await lock();
  for(let i=0;i<2&&(await read()).stance!=='ranged';i++){
    await d.tap('Tab');await delay(520);
  }
  await check('draw',s=>s.stance==='ranged'&&s.view==='first'&&s.ads===0);
  await d.click('right');
  await check('released',raised);
  await delay(470);
  await check('stays-up',raised);
  await d.shot('sight');
  await d.click('right');
  await check('second-click',s=>s.ads===0&&!s.held);
  await d.click('right');
  await check('before-pause',raised);
  await d.pause();
  await check('paused',s=>s.paused&&s.ads===0);
  await d.shot('paused');
  await lock();
  await d.click('right');
  await check('before-blur',raised);
  // The media client pins focus while tabs change. Release that pin
  // before switching so the page receives its ordinary window events.
  await d.page.send('Emulation.setFocusEmulationEnabled',{enabled:false});
  await ab(o.session,'tab','new','about:blank');
  try {
    await check('blur',s=>!s.focus&&s.ads===0);
  }finally{
    await ab(o.session,'tab','close');
  }
  await check('back',s=>s.focus&&s.ads===0);
  await lock();
  await d.click('right');
  await check('before-holster',raised);
  await d.tap('Tab',680);
  await check('holster',s=>s.stance==='none'&&s.ads===0&&s.view==='third');
  await d.shot('holstered');
} finally {
  try{await d.pause();}finally{d.page.close();}
}
