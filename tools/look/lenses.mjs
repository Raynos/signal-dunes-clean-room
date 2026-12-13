// Capture a revision under pinned lights and lenses. Only the page runs on the fixed clock.
// node tools/look/lenses.mjs --views d,p --out shots/first golden/first-sight golden/well-pool
// --v1 runs a preserved V1 build at :5471 with the original q=2 adapter. It has no tier override.
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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
const checkPort = flag('probe-webgpu');
const out = resolve(option('out','shots/look'));
const session = option('session','sd-v2-lenses');
const base = option('url',legacy ? 'http://127.0.0.1:5471/' : 'http://127.0.0.1:5462/');
const views = option('views','d,p,l').split(',');
const extra = option('q','');
const file = name => read(new URL('../media/'+name+'.js',import.meta.url),'utf8');
const adapter = Function('window',file('adapter')+';return window.MEDIA_ADAPTER;')({});
const stages = read(new URL('./stages.js',import.meta.url),'utf8');
const shotFile = file('shots') + '\n' + stages;
const shots = Function('window', shotFile+';return MEDIA_SHOTS;')({});
const list = args.length ? args : ['golden/'];
const selected = shots.filter(s=>list.some(key=>key.endsWith('/') ? s.id.startsWith(key) : key===s.id));
for (const k of list) if (!selected.some(s=>s.id===k || k.endsWith('/') && s.id.startsWith(k))) throw Error('Unknown shot: '+k);
mkdirSync(out,{recursive:true});
const inject = [file('runner'),file('adapter'),'(()=>{'+shotFile+'\n MEDIA.shots=MEDIA_SHOTS;})();'].join('\n;');
const init = 'window.__MEDIA_OPTS='+JSON.stringify(adapter.init)+';\n'+file('init');

// Count what actually reached the driver, including shadow, post, terrain bake, reflection.
// The hook is installed on a review page only and has no impact on the production frame.
function meter() {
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
    for(const pair of [sample.total, sample.passes[pass]??=[0,0], sample.groups[pass+' '+name]??=[0,0]]) {
      pair[0]+=calls; pair[1]+=tris;
    }
    return result;
  };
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
const p=await connect(await browserUrlAsync(session));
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
    try {
      await p.viewport(w,h,dpr);
      await p.open(new URL('?'+q,base).href);
      await p.eval(inject);
      await p.eval('MEDIA.start('+JSON.stringify(shot.id)+',"'+v+'",{fast:true,real:3}),MEDIA.ready',80000);
      await p.eval('('+meter.toString()+')()');
      const status=await p.eval('MEDIA.done',120000);
      if(status!=='done') throw Error(await p.eval('MEDIA.error'));
      if(!hud) await p.eval('MEDIA_ADAPTER.trailer.hud(false)');
      const data=await p.eval('('+report.toString()+')()');
      if(!legacy && (data.quality.isMobile!==(tier==='phone') || data.quality.tier!==(tier==='phone'?2:3))) throw Error('Tier mismatch: '+JSON.stringify(data.quality));
      if(!data.total)throw Error('No draws recorded');
      write(path+'.jpg',await p.shot(w,h,full ? 1 : 1/dpr,92));
      if (shot.sequence) {
        const rolls=[];
        for (const beat of shot.sequence) {
          const frame = await p.eval('MEDIA.cur.take('+JSON.stringify(beat)+',MEDIA,MEDIA_ADAPTER)',80000);
          const exposure=await p.eval('('+report.toString()+')()');
          write(path+'-'+beat+'.jpg',await p.shot(w,h,full ? 1 : 1/dpr,94));
          rolls.push({beat,...frame,camera:exposure.camera,total:exposure.total,
            ...(probe?{passes:exposure.passes,groups:exposure.groups}:{})});
        }
        data.sequence=rolls;
        console.log('Roll',name,rolls.map(x=>x.beat+'@'+x.total?.join('/')).join(' '));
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
    }catch(e){console.error('FAILED',name,String(e).slice(0,800));failed++;}
    await ab(session,'get','url');
  }
}finally{p.close();await closeSession(session);}
console.log('Takes',summaries.length,'errors',failed);
if(failed)process.exitCode=1;
