// Refresh the shipped loading stills from the same scene and cameras as the live title.
// Run with the integrated game already served: node tools/media/bake-arrival.mjs [url] [output-dir]
import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserUrlAsync, closeSession, connect } from './cdp.mjs';

const server = new URL(process.argv[2] ?? 'http://127.0.0.1:5462');
const out = resolve(process.argv[3] ?? fileURLToPath(new URL('../../public/signal/', import.meta.url)));
const session = process.env.MEDIA_SESSION ?? 'dunes-arrival-bake';
const clock = await readFile(new URL('./init.js', import.meta.url), 'utf8');
const fixed = 'window.__MEDIA_OPTS = ' + JSON.stringify({ seed: 29, fresh: false, touch: false });
const views = [
  { name: 'salt-road-wide.webp', w: 1440, h: 900, tier: 'desktop' },
  { name: 'salt-road-tall.webp', w: 402, h: 874, tier: 'phone' },
  { name: 'salt-road-short.webp', w: 874, h: 402, tier: 'phone' },
];

await mkdir(out, { recursive: true });
let page;
try {
  page = await connect(await browserUrlAsync(session));
  await page.initScript(fixed + ';\n' + clock);
  for (const { name, w, h, tier } of views) {
    await page.viewport(w, h, 1);
    server.searchParams.set('tier', tier);
    server.searchParams.set('res', '1');
    server.searchParams.set('media', '');
    server.searchParams.set('input', tier === 'phone' ? 'touch' : 'kbm');
    server.searchParams.delete('notitle');
    server.searchParams.delete('fresh');
    await page.open(server.href);
    const shot = await page.eval(`new Promise((resolve, reject) => {
      const observe = () => {
        if (window.__bootError) { reject(new Error(window.__bootError)); return; }
        const g = window.G;
        if (!g?.titleActive || (g.time?.frame ?? 0) < 70 || document.querySelector('#arrival')) {
          requestAnimationFrame(observe);
          return;
        }
        g.uiRoot.style.visibility = 'hidden';
        if (!window.__media) { reject(new Error('Could not initialize the media clock.')); return; }
        window.__media.freeze();
        resolve({ frame: g.time.frame, tier: g.quality.tier, x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z });
      };
      requestAnimationFrame(observe);
    })`, 30000);
    const bytes = await page.shot(w, h, 1, 96);
    const file = resolve(out, name);
    execFileSync('magick', ['jpeg:-', '-strip', '-quality', '89', file], { input: bytes });
    console.log(`${file} · ${w} × ${h} · ${tier} (quality ${shot.tier}) · frame ${shot.frame} · lens ${shot.x.toFixed(2)}, ${shot.y.toFixed(2)}, ${shot.z.toFixed(2)}`);
  }
} finally {
  page?.close();
  await closeSession(session);
}
