// Capture a revision under pinned lights and lenses. Only the page runs on the fixed clock.
// node tools/look/lenses.mjs --views d,p --out shots/first golden/first-sight golden/well-pool
// --v1 runs a preserved V1 build at :5471 with the original q=2 adapter. It has no tier override.
import { readFileSync as read, writeFileSync as write, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { startReelSound } from './sound/fixed.mjs';
import { connect, browserUrlAsync, closeSession, ab } from '../media/cdp.mjs';

const args = process.argv.slice(2);
function option(key, fallback) {
  const i = args.indexOf('--'+key);
  return i < 0 ? fallback : args.splice(i, 2)[1];
}
function flag(key) {
  const i = args.indexOf('--'+key);
  return i < 0 ? false : !!args.splice(i, 1);
}
const legacy = flag('v1'), hud = flag('hud'), full = flag('full'), probe = flag('profile');
// --pair captures the HUD and the clean view with no intervening tick.
const pair = flag('pair');
const draws = flag('draws');
const auditDunes = flag('audit-dunes');
const auditLock = flag('audit-lock');
const inspect = option('inspect','').split(',').filter(Boolean).map(Number);
if(inspect.some((n,i)=>!Number.isInteger(n)||n<1||n>=600||n<=(inspect[i-1]??0)))
  throw Error('Inspection ticks must increase from 1 through 599');
const timeContact = flag('time-contact');
const timeTiles = flag('time-tiles');
const testContact = flag('test-contact');
// --motion retains 300 evenly spaced 30 fps frames per ten-second reel.
// Named checkpoints may fall on odd ticks and still get their exact pair.
const motion = flag('motion');
const sound = flag('sound');
const checkPort = flag('probe-webgpu');
const out = resolve(option('out','shots/look'));
const session = option('session','sd-v2-lenses');
const base = option('url',legacy ? 'http://127.0.0.1:5471/' : 'http://127.0.0.1:5462/');
const views = option('views','d,p,l').split(',');
const extra = option('q','');
const file = name => read(new URL('../media/'+name+'.js',import.meta.url),'utf8');
const adapter = Function('window',file('adapter')+';return window.MEDIA_ADAPTER;')({});
const stages = read(new URL('./stages.js',import.meta.url),'utf8');
const here = new URL('.',import.meta.url);
const reels = readdirSync(here).filter(x=>/^reel-[\w-]+\.js$/.test(x)).sort().map(name=>{
  const source=read(new URL(name,here),'utf8');
  const marker=/^export const (\w+_REEL)\s*=/m, declaration=source.match(marker);
  if(!declaration)throw Error(name+' needs an exported reel array');
  // Run the same functions in the listing and in the page. Isolate the helpers
  // for each crossing and keep camera holds entirely in the existing adapter.
  return '(()=>{\n'+source.replace(marker,'const $1=')+'\nMEDIA_SHOTS.push(...'+declaration[1]+');})();';
}).join('\n');
// Fixture levelling and skipped chapters produce the ordinary notifications.
// Discard that feed before the live encounter starts. The fight can still
// publish captions, warnings, quest updates and earned rewards.
function clearReelSetupNotices(g) {
  const hud = g.ui.hud;
  hud.bannerQ.length = 0;
  hud.bannerT = 0;
  hud.currentNotice = null;
  hud.banner.classList.remove('go');
  hud.rootF.set('has-banner', false);
  hud.toasts.textContent = '';
  hud.loot.textContent = '';
  hud.log?.replaceChildren();
  window.__startReelSound?.();
}
const shotFile = [file('shots'),stages,clearReelSetupNotices.toString(),reels].join('\n');
const shots = Function('window', shotFile+';return MEDIA_SHOTS;')({});
if (new Set(shots.map(s=>s.id)).size!==shots.length)throw Error('Duplicate lens id');
const list = args.length ? args : ['golden/'];
const selected = shots.filter(s=>list.some(key=>key.endsWith('/') ? s.id.startsWith(key) : key===s.id));
for (const k of list) if (!selected.some(s=>s.id===k || k.endsWith('/') && s.id.startsWith(k))) throw Error('Unknown shot: '+k);
if(sound && (legacy || selected.some(s=>!s.id.startsWith('reel/'))))throw Error('--sound needs a V2 reel/ route');
if(inspect.length && (motion || selected.some(s=>!s.id.startsWith('reel/'))))
  throw Error('--inspect requires a stills pass on a reel');
if(motion && selected.some(s=>!s.id.startsWith('reel/')))throw Error('--motion needs a reel/ route');
mkdirSync(out,{recursive:true});
const inject = [file('runner'),file('adapter'),'(()=>{'+shotFile+'\n MEDIA.shots=MEDIA_SHOTS;})();'].join('\n;');
// Every ordinary take starts clean. A paired Continue shot must keep the
// isolated session's storage long enough for boot to load its previous take.
const init = 'window.__MEDIA_OPTS='+JSON.stringify(adapter.init)+';\n'+
  'if(new URLSearchParams(location.search).has("look-continue"))window.__MEDIA_OPTS.fresh=false;\n'+file('init');

// Count what actually reached the driver, including shadow, post, terrain bake, reflection.
// The hook is installed on a review page only and has no impact on the production frame.
function meter(detail=false) {
  const r=G.renderer, post=G.render.post, info=r.info.render;
  let shadow=false, frame=-1, sample;
  const orig=r.renderBufferDirect, map=r.shadowMap, drawShadow=map.render;
  map.render=function(...a) {
    shadow=true;
    try { return drawShadow.apply(this,a); } finally { shadow=false; }
  };
  r.renderBufferDirect=function(camera,scene,geo,mat,object,group) {
    if (frame!==G.time.frame) {
      frame=G.time.frame;
      sample={total:[0,0],passes:{},groups:{}};
      window.__sample=sample;
    }
    const oldC=info.calls, oldT=info.triangles;
    const result=orig.apply(this,arguments);
    const calls=info.calls-oldC, tris=info.triangles-oldT;
    if (!calls) return result;
    const rt=r.getRenderTarget();
    const pass=shadow?'shadow':rt===post.sceneTarget?'scene':scene===post.quadScene?'post':rt?.texture?.name||'aux';
    const name = object.userData?.family || object.name || geo.name || mat.name || object.parent?.name ||
      (object.isSkinnedMesh?'skin':object.isInstancedMesh?'instance':mat.type) + (geo.index?.count || geo.attributes.position?.count || '');
    if(detail && pass!=='post'){
      const names=[];
      for(let p=object;p&&p!==scene;p=p.parent)if(p.name)names.push(p.name);
      const centre=new G.THREE.Vector3().setFromMatrixPosition(object.matrixWorld);
      const item={pass,name,chain:names,id:object.id,kind:object.type,mat:mat.type,at:centre.toArray().map(n=>+n.toFixed(2)),calls,tris};
      (sample.draws??=[]).push(item);
    }
    for(const pair of [sample.total, sample.passes[pass]??=[0,0], sample.groups[pass+' '+name]??=[0,0]]) {
      pair[0]+=calls; pair[1]+=tris;
    }
    return result;
  };
}
// Compare the actual multisampled scene colour before grading, over the
// same pose, not two games that happened to reach the same marker.
async function auditCover(){
  const {renderer:r,render:{post},scene,camera,time}=G;
  const rt=post.sceneTarget, {width:w,height:h}=rt;
  // WebGL copies raw RGBA16F bytes into the pixel pack buffer. A float32
  // view would fuse adjacent channels and skip every other blue sample.
  if(rt.texture.type!==G.THREE.HalfFloatType || rt.texture.format!==G.THREE.RGBAFormat)
    throw Error('Expected RGBA16F scene colour');
  const saved=structuredClone(window.__sample);
  const gl=r.getContext();
  const start=time.frame;
  const read=async (show,display=false)=>{
    camera.userData.showBehindDunes=show;
    const [calls,tris]=window.__sample.total;
    post.render(scene,camera,0,time.now);
    // On a difference, repeat both masks and compare the actual output
    // *before* yielding the drawing buffer back to the browser.
    let output;
    if(display){
      if(r.getRenderTarget())throw Error('Expected final canvas pass');
      output=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
      gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,output);
      if(!output.some((x,i)=>i%4!==3&&x>0))throw Error('Empty graded readback');
    }
    const values=await r.readRenderTargetPixelsAsync(rt,0,0,w,h,new Uint16Array(w*h*4));
    if(gl.getError()!==gl.NO_ERROR || !values.some((x,i)=>i%4!==3&&x>0))throw Error('Empty scene readback');
    if(time.frame!==start)throw Error('Cover audit needs a frozen pose');
    const end=window.__sample.total;
    return {values,cost:[end[0]-calls,end[1]-tris],output};
  };
  try {
    // First measure redraw drift without changing the mask. A control
    // difference forces a fourth and fifth draw under the two masks.
    const initial=await read(true), all=await read(true), cropped=await read(false);
    let changed=0,peak=0,first,control=0;
    const decode=G.THREE.DataUtils.fromHalfFloat;
    for(let k=0;k<all.values.length;k+=4){
      if(initial.values[k]!==all.values[k]||initial.values[k+1]!==all.values[k+1]||initial.values[k+2]!==all.values[k+2])control++;
      let different=false;
      for(let j=0;j<3;j++) {
        const a=all.values[k+j],b=cropped.values[k+j];
        if((a&0x7c00)===0x7c00 || (b&0x7c00)===0x7c00 || (initial.values[k+j]&0x7c00)===0x7c00)
          throw Error('Non-finite scene colour at '+[k/4%w,h-1-Math.floor(k/4/w),'rgb'[j]]+' on tick '+start);
        if(a===b)continue;
        const delta=Math.abs(decode(a)-decode(b));
        if(delta) {
          first??={x:k/4%w,y:h-1-Math.floor(k/4/w),channel:'rgb'[j],full:decode(a),cropped:decode(b)};
          different=true;
          peak=Math.max(peak,delta);
        }
      }
      if(different)changed++;
    }
    let repeat;
    if(changed||control){
      const a=await read(true,true),b=await read(false,true);
      const count=(one,two)=>{
        let n=0;
        for(let i=0;i<one.length;i+=4)
          if(one[i]!==two[i] || one[i+1]!==two[i+1] || one[i+2]!==two[i+2])n++;
        return n;
      };
      repeat={full:count(all.values,a.values),cropped:count(cropped.values,b.values),
        beforeGrade:count(a.values,b.values),display:count(a.output,b.output)};
    }
    const failed=changed>0 || !!(repeat && Object.values(repeat).some(n=>n!==0));
    return {format:'RGBA16F',full:all.cost,cropped:cropped.cost,pixels:w*h,control,changed,peak,first,repeat,failed};
  }finally{
    delete camera.userData.showBehindDunes;
    Object.assign(window.__sample,saved);
  }
}

function report() {
  const r=G.renderer, post=G.render.post;
  const gl=r.getContext(), u=gl.getExtension('WEBGL_debug_renderer_info');
  return {quality:G.quality, layout:G.input.device, viewport:[innerWidth,innerHeight,devicePixelRatio],
    buffer:[post.sceneTarget.width,post.sceneTarget.height,post.sceneTarget.samples], programs:r.info.programs.length,
    memory:{...r.info.memory}, gpu:u&&gl.getParameter(u.UNMASKED_RENDERER_WEBGL),
    camera:[...G.camera.position.toArray(), ...G.camera.quaternion.toArray(),G.camera.fov],
    hero:G.motor.pos, notes:MEDIA.notes,...window.__sample};
}

// Sample the logical input delivered to play, before a move can consume
// an edge. Staging and position changes are deliberately kept out of it.
function recordRun(){
  const physics=window.__lensPhysics;
  const lens=physics && new G.RAPIER.Ball(.22);
  const point=physics && new G.THREE.Vector3(), ray=physics && new G.THREE.Vector3();
  const project=(base,h)=>{
    const cam=G.camera, eye=cam.position;
    point.copy(base);point.y+=h;
    ray.subVectors(point,eye);
    const d=ray.length();ray.normalize();
    const blocked=d>.1 && physics.raycastWorld(eye.x,eye.y,eye.z,ray.x,ray.y,ray.z,d-.1).hit;
    point.project(cam);
    return [point.x,point.y,point.z,blocked];
  };
  const i=G.input,update=i.update,look=i.consumeLook;
  const names=['attack','alt','jump','dash','slide','interact','skill1','skill2','skill3','swap','heal','lock','map','inventory','quests','pause'];
  const trace=window.__reel=[];
  i.update=function(...args) {
    const result=update.apply(this,args);
    trace.push({f:G.time.frame,move:[i.move.x,i.move.y],held:names.filter(k=>i.held(k)),look:[0,0]});
    return result;
  };
  i.consumeLook=function(){
    const v=look.call(this),s=trace.at(-1);
    if(s&&s.f===G.time.frame){s.look[0]+=v.yaw;s.look[1]+=v.pitch;}
    return v;
  };
  G.stage.end.push(()=>{
    const s=trace.at(-1);
    if(!s||s.f!==G.time.frame)return;
    s.pos=G.motor.pos.toArray();
    s.health=G.player.hp;
    s.state=G.motor.state;
    s.eye=G.camera.position.toArray();
    if(physics){
      const cam=G.camera,e=G.combat.lockTarget;
      s.lens={mode:G.cam.mode,solid:!!G.physics.intersectionWithShape(cam.position,cam.quaternion,lens,undefined,physics.QUERY_WORLD)};
      if(e) {
        const t=e.aimPoint(new G.THREE.Vector3());
        s.lens.lock={id:e.id,name:e.enemyId??e.name,alive:e.alive,body:project(G.motor.pos,1.05),
          head:project(G.motor.pos,1.55),target:project(t,0),height:e.height};
      }
    }
    s.hold=!!MEDIA.hold||!!G.view.on;
    // A frozen pose can be redrawn later for the visibility audit.
    // Snapshot the gameplay count at the end of this tick.
    s.draws=window.__sample?.total.slice();
  });
}

function endRun(){
  const start=MEDIA.cur.start,end=G.time.frame;
  if(!Number.isInteger(start))throw Error('Reel must mark its first simulation frame');
  const trace=window.__reel.filter(s=>s.f>start&&s.f<=end);
  for (const s of trace) s.f-=start;
  const missing=trace.findIndex((s,n)=>s.f!==n+1||!s.pos||!s.eye);
  if(missing>=0||trace.length!==end-start)throw Error('Input trace gap after frame '+missing+' of '+(end-start));
  return {start,end,ticks:trace.length,holds:trace.filter(s=>s.hold).length,trace};
}

const p=await connect(await browserUrlAsync(session));
async function photograph(path,w,h,dpr){
  const capture=async ext=>write(path+ext,await p.shot(w,h,full?1:1/dpr,94));
  if(!pair)return capture('.jpg');
  const n=await p.eval('MEDIA_ADAPTER.trailer.hud(true),G.time.frame');
  await capture('-hud.jpg');
  await p.eval('MEDIA_ADAPTER.trailer.hud(false)');
  try{await capture('.jpg');}
  finally{await p.eval('MEDIA_ADAPTER.trailer.hud(true)');}
  if(n!==await p.eval('G.time.frame'))throw Error('HUD pair drifted');
}
let errors=[], failed=0;
p.on(m=>{
  if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error') errors.push(m.params.args.map(a=>a.value||a.description).join(' ').slice(0,2000));
});
const summaries=[];
try {
  await p.initScript(init);
  for(const shot of selected) for(const v of views) {
    if(shot.views&&!shot.views.includes(v))continue;
    const [w,h,dpr]=adapter.views[v], tier=v==='d'?'desktop':'phone';
    const name=shot.id+'-'+v, path=join(out,name);
    mkdirSync(dirname(path),{recursive:true});
    errors=[];
    const q=new URLSearchParams(legacy ? (shot.titleCard?'q=2':'fresh&q=2'):adapter.query(shot,v));
    q.set('media',''); if(!legacy) {q.set('tier',tier);q.set('res','1');q.delete('q');}
    for(const [k,value] of new URLSearchParams(extra))q.set(k,value);
    if(shot.restoreProfile)q.set('look-continue','');
    try {
      await p.viewport(w,h,dpr);
      await p.open(new URL('?'+q,base).href);
      await p.eval(inject);
      if(auditLock)await p.eval("import('/src/core/physics.ts').then(api=>{window.__lensPhysics=api;return true})");
      if(sound)await p.eval('window.__startReelSound=('+startReelSound.toString()+');void 0');
      await p.eval('MEDIA.start('+JSON.stringify(shot.id)+',"'+v+'",{fast:true,real:3}),MEDIA.ready',80000);
      await p.eval('('+meter.toString()+')('+draws+')');
      const reel=shot.id.startsWith('reel/');
      if(reel)await p.eval('('+recordRun.toString()+')()');
      const status=await p.eval('MEDIA.done',120000);
      if(status!=='done') throw Error(await p.eval('MEDIA.error'));
      if(sound && !await p.eval('!!window.__endReelSound && !__media.frameError && MEDIA.cur.start === G.time.frame'))
        throw Error('Missed sound prelude: '+await p.eval('__media.frameError'));
      if(!hud&&!pair) await p.eval('MEDIA_ADAPTER.trailer.hud(false)');
      const data=await p.eval('('+report.toString()+')()');
      if(!legacy && (data.quality.isMobile!==(tier==='phone') || data.quality.tier!==(tier==='phone'?2:3))) throw Error('Tier mismatch: '+JSON.stringify(data.quality));
      if(!data.total)throw Error('No draws recorded');
      await photograph(path,w,h,dpr);
      if (shot.sequence) {
        const rolls=[];
        const dest=path+'-frames';
        if(motion)mkdirSync(dest,{recursive:true});
        let next=0;
        const framePath=()=>join(dest,String(next/2).padStart(3,'0'));
        let pick=0;
        for (const beat of shot.sequence) {
          const tick=shot.frames?.[beat]??beat;
          // Keep the route's own checkpoints and its 600 tick trace intact.
          // A second pass can inspect the frames between any two checkpoints.
          while (pick<inspect.length && inspect[pick]<=tick) {
            const at=inspect[pick++];
            const observed=await p.eval('(async()=>{const n='+at+'+MEDIA.cur.start-G.time.frame;if(n>0)await MEDIA.step(n);return G.time.frame-MEDIA.cur.start})()');
            if(observed!==at)throw Error('Inspection drift at '+at);
            await photograph(path+'-inspect-'+at,w,h,dpr);
          }
          if (motion) {
            if(!Number.isInteger(tick)||tick>600||tick<0)throw Error('Missing tick for '+beat);
            while(next<tick){
              const actual=await p.eval('(async()=>{const n=MEDIA.cur.start+'+next+'-G.time.frame;if(n>0)await MEDIA.step(n);return G.time.frame-MEDIA.cur.start})()');
              if(actual!==next)throw Error('Motion drift at '+next+' got '+actual);
              await photograph(framePath(),w,h,dpr);
              next+=2;
            }
          }
          const frame = await p.eval('MEDIA.cur.take('+JSON.stringify(beat)+',MEDIA,MEDIA_ADAPTER)',80000);
          const exposure=await p.eval('('+report.toString()+')()');
          await photograph(path+'-'+beat,w,h,dpr);
          if(motion){
            if(tick!==await p.eval('G.time.frame-MEDIA.cur.start'))throw Error('Beat drift at '+beat);
            if(tick===next&&next<600){
              for (const suffix of pair?['.jpg','-hud.jpg']:['.jpg'])
                copyFileSync(path+'-'+beat+suffix,framePath()+suffix);
              next+=2;
            }
          }
          const cover=auditDunes?await p.eval('('+auditCover.toString()+')()',30000):null;
          if(cover?.changed||cover?.control)console.warn('Cover difference',name,beat,cover);
          rolls.push({beat,...frame,camera:exposure.camera,total:exposure.total,...(cover?{cover}:{}),
            ...(probe?{passes:exposure.passes,groups:exposure.groups}:{}),...(draws?{draws:exposure.draws}:{})});
        }
        data.sequence=rolls;
        if(reel){
          const {trace,...run}=await p.eval('('+endRun.toString()+')()');
          if(run.ticks!==600 || run.holds!==0)throw Error('Expected 600 ticks without a camera hold');
          if(motion){
            if(next!==600)throw Error('Motion finished at '+next);
            run.motion={fps:30,frames:300,paired:pair};
          }
          if(sound){
            const {pcm,...info}=await p.eval('__endReelSound()',30000);
            const bytes=Buffer.from(pcm,'base64');
            if(bytes.length!==info.samples*8)throw Error('Lost stereo samples');
            write(path+'.f32le',bytes);
            data.sound=info;
            console.log('Sound',name,info.voices.length,'voices',info.peak.toFixed(3),'peak',info.worst,'samples');
          }
          data.run=run;
          write(path+'.inputs.json',JSON.stringify(trace));
          console.log('Input',name,run);
        }
        console.log('Roll',name,rolls.map(x=>x.beat+'@'+x.total?.join('/')).join(' '));
      }
      if(auditDunes && !shot.sequence){
        data.cover=await p.eval('('+auditCover.toString()+')()',30000);
        if(data.cover.failed||data.cover.control)console.warn('Cover difference',name,data.cover);
      }
      if(timeTiles){
        const {tileProbe}=await import('./tile-probe.mjs');
        data.tiles=await p.eval('('+tileProbe.toString()+')()',30000);
        console.log('Tiles',name,data.tiles.cells,'cells');
      }
      if(timeContact){
        const {contactProbe}=await import('./contact-probe.mjs');
        data.contact=await p.eval('('+contactProbe.toString()+')()',80000);
        console.log('Contact',name,data.contact.rows.length,'timed sets');
      }
      if(testContact){
        const {contactSurfaces}=await import('./contact-probe.mjs');
        data.surfaces=await p.eval('('+contactSurfaces.toString()+')()',30000);
        console.log('Test surfaces',name,data.surfaces);
      }
      if(checkPort){
        const {rendererProbe}=await import('./renderer-probe.mjs');
        data.port=await p.eval('('+rendererProbe.toString()+')()',60000);
      }
      if(probe) {
        const costs=await p.eval('(async()=>{let costs=[];for(let i=0;i<12;i++){await MEDIA.step(1);costs.push([__sample.total,__sample.passes])}return costs})()');
        data.refresh=costs;
      }
      write(path+'.json',JSON.stringify({...data,errors},null,2));
      const {total,passes,quality,buffer,notes}=data;
      summaries.push({name,quality,buffer,total,passes,notes,errors});
      write(join(out,'lenses.json'),JSON.stringify(summaries));
      console.log(name, total.join('/'),JSON.stringify(passes),notes.join(' '));
      if(errors.length)throw Error(errors.join('\n'));
      if(auditDunes && (data.cover?.failed || data.sequence?.some(frame=>frame.cover.failed)))throw Error('Scene colour differs in dune audit');
    }catch(e){console.error('FAILED',name,String(e).slice(0,800));failed++;}
    await ab(session,'get','url');
  }
}finally{p.close();await closeSession(session);}
console.log('Takes',summaries.length,'errors',failed);
if(failed)process.exitCode=1;
