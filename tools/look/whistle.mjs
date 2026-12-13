// With Vite running, pass its URL and an optional JSON output path.
// This disposable phone-tier scene keeps a synthetic obstacle out of all saves.
import { writeFileSync } from 'node:fs';
import { browserUrlAsync, closeSession, connect } from '../media/cdp.mjs';

const location = new URL(process.argv[2] ?? 'http://127.0.0.1:5475/');
location.search = '?fresh&media&tier=phone&res=1';
const session = 'whistle-benchmark-' + process.pid;
const page = await connect(await browserUrlAsync(session));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

try {
  await page.viewport(480, 850, 1);
  await page.open(location.href);
  for (let i = 0; i < 300 && !(await page.eval('!!window.__ready')); i++) await wait(100);
  if (!(await page.eval('!!window.__ready'))) throw Error('Game not ready');
  const report = await page.eval(`(async () => {
    const { addStaticBox } = await import('/src/core/physics.ts');
    const { camels, cam, motor, terrain, routes } = G;
    const camel = camels.owned;
    G.paused = true;
    G.story.set('unlock:camel');

    const tests = [
      ['Well whistle with Patience parked at the trail', -22.21, 26.39, 2.266, -148.94, 73.31],
      ['Well whistle with Patience behind the pen', -22.21, 26.39, 2.266, 16.43, -5.14],
      ['Pen release toward the Warden', -8, 14, 0, 21, 3],
      ['Pen behind the Kettle', 9.28, -2.95, 1.4, 23.6, 4],
      ['Kettle steps', 8.5, -5.6, -1.48, -21.6, 27],
      ['Open road by the Dry Sister', -110, 34, 2.4, 21, 3],
      ['Far side of Threadneedle', -111, 120, 2.1, -148.94, 73.31],
      ['Rock at the Razor crest', -159, 131, 2.1, -148.94, 73.31],
      ['Redwall landing', 167, -14, 1.55, 111, -7],
      ['Closed side of the Narrows', 163, 81, 1.06, 168, 74],
    ];

    const sealed = { x: -120, z: 25, y: terrain.heightAt(-120, 25) + 1 };
    for (const side of [-1, 1]) {
      addStaticBox(sealed.x + side * 6, sealed.y, sealed.z, .38, 2.6, 6.4);
      addStaticBox(sealed.x, sealed.y, sealed.z + side * 6, 6.4, 2.6, .38);
    }
    G.physics.step();
    tests.push(['Artificial sealed enclosure', sealed.x, sealed.z, 2.4, 21, 3]);

    let searches = 0, lines = 0;
    const walk = routes.walk.bind(routes), rideLine = routes.rideLine.bind(routes);
    routes.walk = (...args) => { searches++; return walk(...args); };
    routes.rideLine = (...args) => { lines++; return rideLine(...args); };
    if (routes.recallPath) {
      const recallPath = routes.recallPath.bind(routes);
      routes.recallPath = (...args) => { searches++; return recallPath(...args); };
    }

    const samples = [];
    for (const [name, x, z, yaw, parkedX, parkedZ] of tests) {
      for (let run = 0; run < 4; run++) {
        camels.stopRecall();
        camel.placeAt(parkedX, parkedZ, 0);
        camel.stay(false);
        motor.teleport(x, terrain.heightAt(x, z), z, yaw);
        cam.yaw = yaw;
        searches = lines = 0;

        const start = performance.now();
        camels.callMount();
        const initial = performance.now() - start;
        const updates = [];
        while (camels.recallAttempt && updates.length < 120) {
          const frame = performance.now();
          camels.update(1 / 60);
          updates.push(performance.now() - frame);
        }
        samples.push({
          name, run, searches, lines, initial, updates,
          pending: !!camels.recallAttempt,
          found: camels.called === camel,
          worst: Math.max(initial, ...updates),
        });
      }
    }
    return { tier: G.quality, samples };
  })()`);

  if (process.argv[3]) writeFileSync(process.argv[3], JSON.stringify(report, null, 2));
  console.table(Object.entries(Object.groupBy(report.samples, row => row.name)).map(([name, rows]) => ({
    name,
    found: rows.filter(row => row.found).length,
    initialMs: Math.max(...rows.map(row => row.initial)).toFixed(1),
    worstMs: Math.max(...rows.map(row => row.worst)).toFixed(1),
    updates: Math.max(...rows.map(row => row.updates.length)),
  })));
  if (report.samples.some(row => row.pending)) process.exitCode = 1;
} finally {
  page.close();
  await closeSession(session);
}
