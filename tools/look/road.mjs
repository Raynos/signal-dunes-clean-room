// Hands-only diagnostic. Navigation uses a read-only state observation (including quest pins).
// Input goes through the browser. No game setters, mouse teleport, virtual keys or save alterations.
// Real time, no media staging, no time controls. This is an automation, not a blind human test.
import { connect,browserUrlAsync,ab,closeSession } from '../media/cdp.mjs';
import { appendFileSync,writeFileSync,mkdirSync } from 'node:fs';
const [url='http://127.0.0.1:5462/',out='shots/road',seconds='180',session='sd-v2-road']=process.argv.slice(2);
const w=1280,h=800;
const p=await connect(await browserUrlAsync(session));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const key=(code,on)=>p.send('Input.dispatchKeyEvent',{type:on?'keyDown':'keyUp',code,key:code==='Space'?' ':code.replace('Key','').toLowerCase()});
const tap=async code=>{await key(code,true);await key(code,false)};
const mouse=async (x,y,button='left')=>{
  await p.send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button,buttons:button==='left'?1:2,clickCount:1});
  await p.send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button,buttons:0,clickCount:1});
};
mkdirSync(out,{recursive:true});
const shot=async name=>writeFileSync(out+'/'+name+'.jpg',await p.shot(w,h,1,86));
function observe(){
  const pos=G.motor.pos;
  const q=G.quests.getTracker().find(t=>t.kind==='main'), wp=G.quests.getWaypoints().find(t=>t.kind==='main');
  const enemy=G.actors.list.filter(a=>a.faction==='hostile'&&!a.dead&&a.hp>0&&a.targetable!==false&&Math.abs(a.pos.y-pos.y)<7).map(a=>({x:a.pos.x,z:a.pos.z,d:a.pos.distanceTo(pos),hp:a.hp,name:a.name})).sort((a,b)=>a.d-b.d)[0];
  const choices=Array.from(document.querySelectorAll('.choice')).filter(el=>el.offsetWidth).map(el=>{const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,el.innerText]});
  return {p:pos,yaw:G.cam.yaw,locked:G.input.pointerLocked,pitch:G.cam.pitch,hp:G.rpg.hp,max:G.rpg.maxHp,lvl:G.rpg.level,t:G.time.now,cur:G.ui.screens.cur,
    choices,q:q?.stepTitle,objective:q?.objectives?.find(o=>!o.done)?.text,wp,enemy,interact:G.interact.nearest?.id, prompt:G.interact.nearest?.prompt,
    ground:G.motor.grounded,mounted:G.camels.phase,mode:G.motor.state,place:G.discovery?.areaName};
}
const down=new Set();
async function hold(next) {
  for(const k of down)if(!next.includes(k)){await key(k,false);down.delete(k)}
  for(const k of next)if(!down.has(k)){await key(k,true);down.add(k)}
}
let mx=w/2,my=h/2;
async function turn(amount,tilt){
  // Under pointer lock CDP computes movementX from successive dispatched coordinates.
  mx+=Math.max(-185,Math.min(185,Math.round(-amount/0.0022)));
  my+=Math.max(-85,Math.min(85,Math.round(-tilt/0.0022)));
  await p.send('Input.dispatchMouseEvent',{type:'mouseMoved',x:mx,y:my});
}
const points=[[20,154],[13,111],[2,73],[-4,48],[-4,34],[-3,21],[-4,5],[-7,6],[-14,5],[-23,4],[-14,8],[-15,20],[-18,29],[-6,33],[0,24],[13,18],[18,10],[15,6],[10,15],[-3,18],[-4,36]];
try{
  await p.viewport(w,h,1);await p.open(url);
  for(let i=0;i<300&&!await p.eval('!!window.__ready');i++)await wait(100);
  await shot('title');await tap('Enter');
  const start=Date.now();
  let previous='',lastHit=-1,lastSnap=-10,lastH=-30,lastF=-4,lastTalk=-2,lastClick=-2,lastLog=-20,stuck=0,index=0,prevPos,loops=0;
  while(Date.now()<start+1000*Number(seconds)){
    await wait(130);
    const s=await p.eval('('+observe+')()');
    const t=(Date.now()-start)/1000;
    const state=[s.q,s.objective,s.cur,s.lvl,s.place,index].join('/');
    if(state!==previous || t-lastLog>15){
      console.log(t.toFixed(1),s.hp,s.p.x.toFixed(1),s.p.z.toFixed(1),s.yaw.toFixed(2),s.locked,state,s.prompt);lastLog=t;await ab(session,'get','url');
    }
    if(t-lastSnap>(t<75?4:12)||state!==previous){await shot(String(Math.round(10*t)).padStart(5,'0'));lastSnap=t;}
    previous=state;
    appendFileSync(out+'/states.jsonl',JSON.stringify({t,...s,wall:t,keys:[...down]})+'\n');
    if(s.cur){
      await hold([]);
      if(s.cur==='dialog'&&t-lastTalk>.85){if(s.choices.length){const c=s.choices.at(-1);await mouse(c[0],c[1]);}else await tap('Space');lastTalk=t;}
      else if(s.cur!=='dialog'&&t-lastTalk>1.4){await tap(s.cur==='death'||s.cur==='title'?'Enter':'Escape');lastTalk=t;}
      continue;
    }
    if(!s.locked&&t-lastClick>1){await mouse(w/2,h/2);mx=w/2;my=h/2;lastClick=t;continue;}
    if(s.hp<s.max*.48&&t-lastH>6){await tap('KeyH');lastH=t;}
    const fight=s.enemy && s.enemy.d<(s.q?.includes('Skitters')?26:6);
    let to=s.wp||{x:10,z:213};
    if(fight)to=s.enemy;
    else if(index>0 || s.q==='The Last Well' || s.p.z<157){
      if(index===0&&s.p.z<140)index=1;
      const wp=points[index];to={x:wp[0],z:wp[1]};
      if(Math.hypot(to.x-s.p.x,to.z-s.p.z)<(index===6||index===9?1.8:3)) {
        if([6,9].includes(index)&&s.prompt)await tap('KeyF');
        index++;if(index>=points.length){index=4;loops++;}
        continue;
      }
    }
    const dx=to.x-s.p.x,dz=to.z-s.p.z, d=Math.hypot(dx,dz);
    const turnTo=Math.atan2(-dx,-dz)-s.yaw;
    const angle=Math.atan2(Math.sin(turnTo),Math.cos(turnTo));
    const heading=Math.atan2(-dx,-dz);
    const dot=Math.cos(heading-s.yaw),side=Math.sin(heading-s.yaw);
    if(s.locked&&Math.abs(angle)>.045)await turn(angle*.84,(fight?-.25:-.11)-s.pitch);
    const keys=[];
    if(d>(fight?2:1.2)) {
      if(dot>.36)keys.push('KeyW'); if(dot<-.36)keys.push('KeyS');
      if(side>.45)keys.push('KeyA'); if(side<-.45)keys.push('KeyD');
    }
    if(fight&&s.enemy.d<3.45&&t-lastHit>.31){await mouse(mx,my);lastHit=t;}
    if(!fight&&index===0&&s.prompt&&d<3.1&&t-lastF>1){await tap('KeyF');lastF=t;}
    if(prevPos && keys.length && Math.hypot(s.p.x-prevPos.x,s.p.z-prevPos.z)<.12)stuck++;
    else stuck=Math.max(0,stuck-1);
    if(stuck>3){
      if(stuck%6===4)await tap('Space');
      if(!keys.includes('KeyA')&&!keys.includes('KeyD'))keys.push((Math.floor(t/3)%2)?'KeyA':'KeyD');
      if(stuck>30 && index>3){index=index+1>=points.length?4:index+1;stuck=0;}
    }
    await hold(keys);
    prevPos=s.p;
  }
  console.log('Loops',loops);
} finally {
  await hold([]).catch(()=>{});p.close();await closeSession(session);
}
