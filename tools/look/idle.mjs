// Cold plain URL, real Enter, no further input. Take the first and last frame and log hits.
// node tools/look/idle.mjs http://127.0.0.1:5462/ shots/idle 120
import { connect, browserUrlAsync, ab, closeSession } from '../media/cdp.mjs';
import { writeFileSync, mkdirSync } from 'node:fs';
const [url='http://127.0.0.1:5462/',out='shots/idle',duration='120',session='sd-v2-idle']=process.argv.slice(2);
const p=await connect(await browserUrlAsync(session)), sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
mkdirSync(out,{recursive:true});
try {
  await p.viewport(1440,900,1);await p.open(url);
  for(let i=0;i<350 && !await p.eval('!!window.__ready');i++) await sleep(100);
  await sleep(850);await ab(session,'press','Enter');
  const samples=[],start=Date.now(),wanted=Number(duration);
  let last=-10, i=0;
  while(Date.now()-start < (wanted*3+30)*1000){
    const s=await p.eval('({t:G.time.now,real:G.time.real,hp:G.rpg.hp,max:G.rpg.maxHp,d:G.rpg.counters?.deaths,screen:G.ui.screens.cur,p:G.motor.pos,n:G.threats?.count})');
    if(i++%30===0)await ab(session,'get','url');
    if(s.t-last>10 || !samples.length || s.screen!==samples.at(-1)?.screen || s.t>=wanted){
      last=s.t;console.log('idle',s.t,s.hp,s.screen);
      await p.shot(1440,900,1,89).then(b=>writeFileSync(out+'/'+String(i).padStart(4,'0')+'.jpg',b));
    }
    samples.push(s);
    if(s.t>=wanted)break;
    if(i>6&&s.t===0)throw Error('New game did not start');
    await sleep(1000);
  }
  writeFileSync(out+'/log.json',JSON.stringify(samples));
  if(samples.at(-1)?.t<wanted||samples.some(s=>s.hp<s.max||s.d||s.n))throw Error('Failed idle safety');
}finally{p.close();await closeSession(session);}
