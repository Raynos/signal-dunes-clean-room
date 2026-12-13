import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5478/' },
  out: { type: 'string', default: 'shots/touch-boot' },
  session: { type: 'string', default: 'dunes-touch-boot' },
} });
const directory = resolve(values.out);
mkdirSync(directory, { recursive: true });
const phone = await Phone.attach({ session: values.session, directory });
const views = [];

try {
  await phone.page.send('Network.enable');
  await phone.page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await phone.page.initScript(`(() => {
    const stages = [];
    window.__bootStages = stages;
    const getContext = HTMLCanvasElement.prototype.getContext;
    window.__bootCanvasReads = 0;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      if (this.id === 'boot-drift' && args[0] === '2d') window.__bootCanvasReads++;
      return getContext.apply(this, args);
    };
    new MutationObserver(() => {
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
  }
  writeFileSync(resolve(directory, 'boot-report.json'), JSON.stringify({ views, exceptions: phone.audioWarnings }, null, 2));
} finally {
  phone.page.close();
  await closeSession(values.session);
}
