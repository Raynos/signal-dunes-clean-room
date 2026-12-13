// Real-time pilot. All game actions are browser input. The observer has route
// knowledge and live world positions so these are assisted controls.
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ab, connect } from '../../media/cdp.mjs';
import { observeScript } from '../touch/observe.mjs';

export const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export const bearing=(a,b)=>Math.atan2(a.x-b.x,a.z-b.z);

const read=`(()=>{
  const s=${observeScript};
  if(!s)return null;
  const g=G,m=g.motor;
  return {...s,
    now:g.time.now,frame:g.time.frame,camMode:g.cam.mode,locked:g.input.pointerLocked,speed:m.speed,
    yaw:m.yaw,rescues:m.rescues,equipment:g.rpg.inventory.equipped,keys:g.input.lookScale,
    bag:g.rpg.inventory.bag.map(i=>i.id),money:g.rpg.gold,camelTarget:g.camels.target?.pos,
    selected:g.interact?.nearest&&{x:g.interact.nearest.x,z:g.interact.nearest.z},
    choices:g.dialog?.current?.choices?.map(c=>({tag:c.tag,label:c.text}))??s.choices,
    burst:{ready:g.rpg.skillReady('signal_burst'),left:g.rpg.cooldownLeft('signal_burst'),spires:g.rpg.spiresLit},
    canCall:s.quest==='main_09_mountain_walks'||s.mountain?g.singer.callerUsableHere():false,
    wagon:s.quest==='main_09_mountain_walks'||s.mountain?(()=>{
      const wagon=g.happenings.intercept;
      if(!wagon)return null;
      const way=g.quests.getWaypoints().find(v=>v.questId==='hap_caravan_intercept');
      const next=way&&g.routes.routeTo({...way,id:way.questId,name:way.label})?.next;
      return {next,status:wagon.status,seconds:wagon.seconds,centre:wagon.position,sheltered:wagon.sheltered};
    })():null,
    finale:s.mountain?(()=>{
      const u=g.uzur;
      const rings=u.hazards.list.filter(h=>h.shape==='ring').map(h=>{
        const travelled=Math.max(0,Math.min(1,(h.t-h.delay)/Math.max(.001,h.life)));
        const gap=Math.hypot(h.x-s.x,h.z-s.z)-(h.r0+(h.r-h.r0)*travelled);
        const above=s.y-(h.onTerrain?g.terrain.heightAt(s.x,s.z):h.floorY);
        return {x:h.x,z:h.z,hit:h.hit,age:h.t-h.delay,gap,width:h.w,above,reach:h.reach};
      });
      const flight=!g.singer.hasPlayer&&u.phase>=2&&g.singer.segments.some(p=>p.pos.distanceTo(m.pos)<51)
        ? {eye:g.camera.position,look:g.camera.quaternion,field:g.camera.fov,sections:g.singer.segments.map(a=>[...a.pos.toArray(),...a.dir.toArray(),a.radius])} : null;
      return {state:u.state,yaw:u.yaw,moveT:u.moveT,rams:u.log.rams,breaks:u.log.coreBreaks,rings,flight,hits:u.hazards.hits,
        ground:g.terrain.heightAt(s.x,s.z),speed:g.singer.speed,safe:g.singer.riderInvulnerable,wear:u.bearing.feet.map(f=>f.fall),
        hp:u.cores.map(c=>Math.round(c.hp)),cover:g.wakes.sample(s.x,s.z,{}).sheltered};
    })():null,
    choir:s.cantor?(()=>{
      const c=g.dungeon.cantor;
      return {baton:c.score.baton,arm:c.score.arm,counter:c.counter,swings:c.score.swings,breaths:c.score.breaths};
    })():null,
    windlass:(()=>{const a=g.interact.get('pulpit_windlass');return a&&{x:a.x,y:a.gy,z:a.z};})(),
    saved:JSON.parse(localStorage.getItem('signal-dunes.save.v2'))?.sections?.rest?.stop,
    memory:g.story?.has('game_complete')?(()=>{
      const t=g.trials;
      const spot=g.interact.get('onnoway_rubbing');
      const wall=spot&&!t.current&&{x:spot.x,y:spot.gy,z:spot.z,name:'Read the rubbing',id:spot.id};
      return {run:t.current,last:t.last,records:t.records,names:t.names,wall,
        next:wall&&g.routes.routeTo(wall)?.next,phase:g.uzur?.phase};
    })():undefined,
    complete:g.story?.has('game_complete'),singerPrompt:g.singer?.prompt,
    overlay:document.querySelector('.sd-ui .w-prompt')?.textContent,
    high:g.actors.list.filter(a=>a.tag&&a.alive&&a.faction==='hostile'&&a.targetable!==false&&Math.abs(a.pos.y-s.y)>=9&&a.pos.distanceTo(m.pos)<68)
      .map(a=>({...a.pos,d:Math.hypot(a.pos.x-s.x,a.pos.z-s.z),name:a.name,id:a.id,tag:a.tag,hp:a.hp,aimPoint:a.aimPoint(m.pos.clone())})),
  };
})()`;
const codeName=code=>code==='Space'?' ':code.startsWith('Key')?code[3].toLowerCase()
  :code.startsWith('Digit')?code[5]:code.replace('Left','');

export class Desktop {
  x=640; y=400; held=new Set(); mouse=null;
  start=Date.now();
  index=0;
  timing={};
  lastSim=0;
  constructor(page,dir){
    this.page=page;
    this.dir=dir;
    page.on(m=>{
      if(m.method==='Runtime.exceptionThrown')this.log('exception',m.params.exceptionDetails?.exception?.description,true);
      if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')this.log('error',m.params.args.map(a=>a.value??a.description),true);
    });
  }
  static async open({url,out,session,reload,fresh}){
    const dir=resolve(out);
    mkdirSync(dir,{recursive:true});
    let endpoint;
    try{endpoint=await ab(session,'get','cdp-url');}
    catch{
      await ab(session,'--profile',resolve(dir,'profile'),'--idle-timeout','1h','open','about:blank');
      endpoint=await ab(session,'get','cdp-url');
    }
    const page=await connect(endpoint.split('\n').pop().trim());
    const desk=new Desktop(page,dir);
    desk.session=session;desk.mark('session');
    try{
      await page.viewport(1280,800,1);
      if(await page.eval('location.href')!==url||reload)await page.open(url);
      for(let i=0;i<300;i++){
        if(await page.eval('window.__ready&&!document.querySelector("#arrival")'))break;
        await delay(130);
      }
      if(!await page.eval('!!window.__ready'))throw Error('Game did not load');
      const save=await page.eval('localStorage.getItem("signal-dunes.save.v2")');
      if(fresh&&save)throw Error('An existing save must be preserved. Choose a new profile and session.');
      if(reload&&!save)throw Error('No save to continue.');
      if(await page.eval('G.titleActive')){
        await desk.shot('title');
        if(!await desk.button(save?'continue':'new'))throw Error('No game on title');
        await delay(900);
        desk.log(save?'continue':'new',{url},true);
      }else if(fresh)throw Error('The game is already running.');
      return desk;
    }catch(err){page.close();throw err;}
  }
  get wall(){return (Date.now()-this.start)/1000;}
  ready(name,seconds){
    return this.wall-(this.timing[name]??-1e4)>seconds;
  }
  mark(name){this.timing[name]=this.wall;}
  log(kind,data,show=false){
    const record={at:new Date().toISOString(),wall:+this.wall.toFixed(2),kind,data};
    appendFileSync(resolve(this.dir,'trace.jsonl'),JSON.stringify(record)+'\n');
    if(show)console.log(record.at.slice(11,19),kind,JSON.stringify(data).slice(0,480));
  }
  async read(){
    // A long continuous CDP ride doesn't count as a CLI request for the session timer.
    if(this.session&&this.ready('session',70)){
      this.mark('session');
      await ab(this.session,'get','url');
    }
    const state=await this.page.eval(read,4500);
    this.lastSim=state?.now??this.lastSim;
    return state;
  }
  async shot(name){
    const stem=`${this.start}-${String(++this.index).padStart(3,'0')}-${name}`;
    writeFileSync(resolve(this.dir,stem+'.jpg'),await this.page.shot(1280,800,1,90));
    this.log('shot',{at:this.lastSim,name:stem});
    return stem;
  }
  async checkpoint(name){
    const data=await this.page.eval('localStorage.getItem("signal-dunes.save.v2")');
    if(!data)return;
    const file=`${this.start}-${this.index}-${name}.json`;
    writeFileSync(resolve(this.dir,file),data);
    const disk=JSON.parse(data);
    this.log('save',{at:this.lastSim,file,world:disk.world,completed:disk.sections?.journey?.completed});
  }
  async key(code,down){
    this.log('key',{at:this.lastSim,code,down});
    await this.page.send('Input.dispatchKeyEvent',{type:down?'keyDown':'keyUp',key:codeName(code),code});
  }
  async move(...keys){
    for(const k of this.held)if(!keys.includes(k)){await this.key(k,false);this.held.delete(k);}
    for(const k of keys)if(k&&!this.held.has(k)){await this.key(k,true);this.held.add(k);}
  }
  async tap(code,ms=65){
    if(this.held.delete(code))await this.key(code,false);
    await this.key(code,true);
    await delay(ms);
    await this.key(code,false);
    this.mark(code);
  }
  async pointer(button){
    if(button===this.mouse)return;
    this.log('mouse',{at:this.lastSim,x:this.x,y:this.y,button});
    const mouse=async(type,b,buttons)=>this.page.send('Input.dispatchMouseEvent',{
      type,x:this.x,y:this.y,button:b,buttons,clickCount:1,
    });
    if(this.mouse)await mouse('mouseReleased',this.mouse,0);
    this.mouse=button;
    if(button){await mouse('mousePressed',button,button==='left'?1:2);this.mark(button);}
  }
  async click(button='left',ms=69){
    await this.pointer(button);
    await delay(ms);
    await this.pointer(null);
  }
  async point(x,y){
    this.x=x;this.y=y;
    this.log('move',{at:this.lastSim,x,y});
    await this.page.send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,buttons:this.mouse==='left'?1:this.mouse==='right'?2:0});
  }
  async look(yaw,pitch,scale=1){
    if(Math.abs(yaw)<.01&&Math.abs(pitch)<.011)return;
    const k=.0022*Math.max(.24,scale);
    await this.point(this.x+Math.max(-230,Math.min(230,Math.round(-yaw*.85/k))),
      this.y+Math.max(-116,Math.min(116,Math.round(-pitch*.8/k))));
  }
  async button(action,arg){
    const match=await this.page.eval(`(()=>{
      for(const e of document.querySelectorAll('.scr.on [data-act]')){
        if(e.dataset.act!==${JSON.stringify(action)})continue;
        if(${arg!==undefined}&&e.dataset.arg!==${JSON.stringify(String(arg))})continue;
        const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
        if(e.contains(document.elementFromPoint(x,y)))return {x,y,label:e.textContent.trim()};
      }
    })()`);
    if(!match)return false;
    await this.point(match.x,match.y);
    await this.click();
    return true;
  }
  async scrollPack(arg){
    for(let i=0;i<8;i++){
      if(await this.button('item',arg))return true;
      const target=await this.page.eval(`(()=>{
        const item=document.querySelector('.scr.on .pack-main .grid [data-arg="${arg}"]');
        if(!item)return null;
        const c=item.closest('.pack-main').getBoundingClientRect();
        const r=item.getBoundingClientRect();
        return {x:c.x+c.width*.7,y:c.y+c.height*.6,deltaY:r.y-c.y-c.height*.5};
      })()`);
      if(!target)return false;
      const {x,y,deltaY}=target;
      await this.point(x,y);
      await this.page.send('Input.dispatchMouseEvent',{type:'mouseWheel',x,y,deltaY,deltaX:0});
      await delay(110);
    }
    return false;
  }
  async release(){
    await this.pointer(null);
    await this.move();
  }
  async pause(){
    await this.release();
    for(let i=0;i<3;i++){
      const s=await this.read();
      if(s?.panel||s?.paused)return;
      await this.tap('Escape');
      await delay(180);
    }
  }
}
