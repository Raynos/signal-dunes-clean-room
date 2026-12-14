import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5478/' },
  out: { type: 'string', default: 'shots/touch-boot' },
  session: { type: 'string', default: 'dunes-touch-boot' },
  exercise: { type: 'boolean', default: false },
} });
const directory = resolve(values.out);
mkdirSync(directory, { recursive: true });
const phone = await Phone.attach({ session: values.session, directory });
const views = [];
const title='!!window.__ready && !document.querySelector("#arrival") && G.titleActive';
const key=async code=>{
  const props={key:code,code,windowsVirtualKeyCode:{Tab:9,Enter:13,ArrowRight:39,ArrowUp:38,ArrowDown:40}[code]};
  const text=code==='Enter'?'\r':undefined;
  await phone.page.send('Input.dispatchKeyEvent',{type:text?'keyDown':'rawKeyDown',...props,text});
  await phone.page.send('Input.dispatchKeyEvent',{type:'keyUp',...props});
};

async function exercise(layout) {
  const page=phone.page;
  const desktop=layout==='desktop';
  const summary=()=>page.eval(`({
    stages:window.__bootStages, toy:window.__bootCanvasReads, marks:window.__bootMarks,
    sources:performance.getEntriesByType('resource').filter(r=>r.name.includes('/signal/salt-road-')).map(r=>new URL(r.name).pathname),
    still:window.__stillSize, first:performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
    layout:G.ui.layout, live:G.time.frame, error:!!window.__bootError
  })`);
  await page.send('Network.setCacheDisabled',{cacheDisabled:false});
  await page.open(values.url);
  await phone.waitFor('window.__bootStages?.some(s=>s.name==="Gathering the tools") && !!document.querySelector("#boot-drift")');
  if(desktop){
    await key('Tab');
    await phone.waitFor('document.activeElement?.id==="boot-drift"');
    for(const code of ['ArrowRight','ArrowRight','ArrowUp','ArrowRight','ArrowDown'])await key(code);
  }else{
    const at=await phone.point('#boot-drift');
    if(!at)throw Error('Missing sand');
    await phone.drag({x:at.x-55,y:at.y+14},110,-28,130);
  }
  await phone.waitFor('window.__bootMarks>0 && !!document.querySelector("#arrival")');
  await phone.screenshot('drift-'+layout);
  await phone.waitFor(title,55000);
  const traced=await summary();
  // Navigate again in the same cache-enabled profile without touching the toy.
  await page.open(values.url);
  await phone.waitFor(title,55000);
  const warm=await summary();
  await page.eval('sessionStorage.setItem("sd-test-render-failure","once")');
  await page.open(values.url);
  await phone.waitFor('!!window.__bootError && document.querySelector("#arrival.failed [role=alert]") && document.activeElement?.matches("[data-boot-retry]")',55000);
  const fault=await page.eval(`({status:document.querySelector('[role=alert]').textContent,blocked:window.__blocked,
    covered:document.body.dataset.startup,ready:!!window.__ready})`);
  await phone.screenshot('fault-'+layout);
  if(desktop)await key('Enter');
  else if(!await phone.tap('[data-boot-retry]'))throw Error('Could not touch retry');
  await phone.waitFor(title,55000);
  const retry=await summary();
  await phone.screenshot('retry-'+layout);
  for(const sample of [traced,warm,retry]){
    if(sample.layout!==layout||sample.error||!sample.live||sample.sources.length!==1||!sample.still||
      !sample.stages.some(s=>s.name==='The road is open'))throw Error('Startup mismatch '+JSON.stringify(sample));
  }
  if(!traced.marks||traced.toy!==1||warm.toy||retry.toy||!fault.blocked||fault.ready)throw Error('Unexpected renderer or trace state');
  return {traced,warm,fault,retry};
}

try {
  await phone.page.send('Network.enable');
  await phone.page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await phone.page.initScript(`(() => {
    const stages = [];
    window.__bootStages = stages;
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.__bootCanvasReads = 0;
    const fail=sessionStorage.getItem('sd-test-render-failure')==='once';
    sessionStorage.removeItem('sd-test-render-failure');
    window.__blocked=0;
    window.__bootMarks=0;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (fail && this.id==='game' && args[0].startsWith('webgl')) { window.__blocked++;return null; }
      const ctx=getContext.apply(this,args);
      if (this.id === 'boot-drift' && args[0] === '2d') {
        window.__bootCanvasReads++;
        const stroke=ctx.stroke.bind(ctx);
        ctx.stroke=(...points)=>{window.__bootMarks++;return stroke(...points);};
      }
      return ctx;
    };
    new MutationObserver(() => {
      const image=document.querySelector('.arrival-view img');
      if(image?.naturalWidth)window.__stillSize=[image.naturalWidth,image.naturalHeight];
      const status = document.querySelector('[data-boot-stage]')?.textContent;
      if (status && stages.at(-1)?.name !== status) stages.push({ name: status, at: performance.now() });
      if (document.body && !document.querySelector('#arrival') && window.__ready && stages.at(-1)?.name !== 'Title exposed') {
        stages.push({ name: 'Title exposed', at: performance.now() });
      }
    }).observe(document, { childList: true, subtree: true, characterData: true });
  })()`);
  for (const layout of ['portrait', 'landscape', 'desktop']) {
    if (layout === 'desktop') {
      await phone.page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
      await phone.page.viewport(1440, 900, 1);
      phone.w = 1440;
      phone.h = 900;
    } else await phone.rotate(layout);
    await phone.page.send('Network.setCacheDisabled', { cacheDisabled: true });
    await phone.page.open(values.url);
    await phone.waitFor('!!window.__ready && !document.querySelector("#arrival") && G.titleActive', 55_000);
    const capture = await phone.page.eval(`(() => {
      const root = new URL(location.href).origin;
      const resources = performance.getEntriesByType('resource').filter(r => r.name.startsWith(root)).map(r => ({
        name: new URL(r.name).pathname, type: r.initiatorType, start: Math.round(r.startTime), end: Math.round(r.responseEnd),
        bytes: r.transferSize, body: r.encodedBodySize,
      }));
      return { layout: G.ui.layout, viewport: [innerWidth, innerHeight], bodyBytes: resources.reduce((n, r) => n + r.body, 0), bootCanvasReads: window.__bootCanvasReads,
        paint: performance.getEntriesByType('paint').map(p => ({ name: p.name, at: p.startTime })), stages: window.__bootStages, resources };
    })()`);
    views.push(capture);
    await phone.screenshot(`boot-title-${layout}`);
    console.log(layout, capture.bodyBytes, capture.stages.at(-1), capture.resources.filter(r => r.name.startsWith('/signal/')));
    if(values.exercise){
      if(capture.bootCanvasReads || capture.layout!==layout)throw Error('Cold start mismatch');
      capture.exercise=await exercise(layout);
      writeFileSync(resolve(directory, 'boot-report.json'), JSON.stringify({views,exceptions:phone.audioWarnings},null,2));
      console.log(layout,'ink',capture.exercise.traced.marks,'strokes, retry',capture.exercise.retry.stages.at(-1));
    }
  }
  writeFileSync(resolve(directory, 'boot-report.json'), JSON.stringify({ views, exceptions: phone.audioWarnings }, null, 2));
} finally {
  phone.page.close();
  await closeSession(values.session);
}
