// Reconstruct the ground that offered the Caller in the chest phase of the
// portrait campaign. The fight is staged. Input after setup uses real
// touch contacts in a clean profile, independent of the journey.
import { resolve } from 'node:path';
import { writeFileSync } from 'node:fs';
import { closeSession } from '../media/cdp.mjs';
import { Phone, delay } from './touch/phone.mjs';
import { hudMeasureScript } from './touch/hud-measure.mjs';

const [origin='http://127.0.0.1:5462/',out='shots/caller'] = process.argv.slice(2);
const directory=resolve(out),session='sd-caller-'+process.pid;
const phone=await Phone.attach({session,directory});
const rows=[];
function stage(){
  const {uzur:u,rpg:r}=G;
  G.cheat.level(15);
  G.cheat.jump('main_09_mountain_walks:chest');
  G.singer.dismiss();
  for(const id of ['singer_caller','bow_horn','whip_drover'])if(!r.hasItem(id))r.addItem(id);
  r.equip('bow_horn');r.equip('whip_drover');
  G.story.set('sleeper_awake');
  const x=-130.307,z=-4.899;
  G.motor.teleport(x,G.terrain.heightAt(x,z)+.065,z);
  u.restore({state:'awake',broken:u.cores.slice(0,4).map(c=>c.def.id),x:-99.394,z:-78.39,yaw:Math.PI/2});
  u.startFight();
  // Earlier skipped chapters schedule a camera hold and an approach.
  // Start just after the cut with the Singer out of earshot.
  G.cam.cine.active=false;G.cam.cine.blend=0;G.cam.shotT=0;
  G.singer.dismiss();
  G.cam.snap(.066,.238);
  G.combat.setStance('melee',true);
  r.heal(r.maxHp);
  const hud=G.ui.hud;
  hud.bannerQ.length=0;hud.bannerT=0;hud.currentNotice=null;
  hud.banner.classList.remove('go');hud.rootF.set('has-banner',false);
  hud.toasts.textContent='';hud.loot.textContent='';
  return [u.state,G.singer.mode,G.singer.callerUsableHere(),G.combat.stance];
}
try {
  await phone.rotate('portrait',[360,740]);
  await phone.open(new URL('?fresh&tier=phone&res=1',origin).href);
  console.log('Stage',await phone.page.eval('('+stage.toString()+')()'));
  await phone.waitFor('G.input.gameplayEnabled && G.boss?.phase===2',12000);
  await delay(650);
  console.log('At sand',await phone.page.eval('([G.motor.pos.toArray(),G.singer.mode,G.singer.callerUsableHere(),G.combat.stance,G.ui.root.dataset.cine,G.cam.cine.active,G.input.device,G.boss?.phase])'));
  for(const lefty of [false,true])for(const size of [[360,740],[640,360],[402,874],[874,402]]){
    const portrait=size[0]<size[1],tag=size.join('x')+(lefty?'-left':'-right');
    await phone.rotate(portrait?'portrait':'landscape',size);
    await phone.page.eval(`(()=>{
      const ui=G.ui;
      Object.assign(ui.settings,{lefty:${lefty},textScale:1.3,controlScale:1.2});
      ui.applySettings(false);
      const safe=${portrait?'[47,0,34,0]':'[0,47,21,47]'};
      ['--sat','--sar','--sab','--sal'].forEach((name,i)=>ui.root.style.setProperty(name,safe[i]+'px'));
    })()`);
    await delay(400);
    for(const stance of ['melee','ranged']){
      // The context can disappear briefly when a grip crosses the reticle.
      // Measure only when the Caller is actually painted.
      await phone.waitFor(`(() => {
        const node = document.querySelector('.w-prompt.calling.on');
        return node && Number(getComputedStyle(node).opacity) > .92;
      })()`,5000);
      const hud=await phone.page.eval(hudMeasureScript);
      rows.push(hud);
      const arc=hud.rects.filter(r=>r.role==='pad');
      const prompt=hud.rects.find(r=>r.role==='prompt');
      const swap=arc.find(r=>/draw ranged|return to melee/i.test(r.name));
      const blocked=hud.rects.filter(r=>r.blocked);
      console.log(tag,hud.phase,hud.stance,arc.length,prompt?.name,swap?.name,hud.overlaps,blocked.length,hud.undersize.length,hud.outside.length);
      await phone.screenshot(tag+'-'+stance);
      if(prompt && stance==='ranged'){
        const [x,y]=size.map(n=>n/2);
        const gap=Math.hypot(Math.max(0,prompt.x-x,x-prompt.x-prompt.w),Math.max(0,prompt.y-y,y-prompt.y-prompt.h));
        if(gap<34)throw Error('Caller covers the reticle on '+tag);
      }
      if(hud.stance!==stance||hud.phase!==2||!prompt?.name.includes('Caller')||!swap||arc.length>7
        ||hud.overlaps.length||blocked.length||hud.undersize.length||hud.outside.length)throw Error('Check '+tag+' '+stance);
      if(!await phone.pad('swap'))throw Error('Swap missing');
      await phone.waitFor(`G.combat.stance!=='${stance}'`,1800);
      await delay(360);
    }
  }
} finally {
  writeFileSync(resolve(directory,'caller.json'),JSON.stringify(rows,null,2));
  await phone.release();
  phone.page.close();
  await closeSession(session);
}
