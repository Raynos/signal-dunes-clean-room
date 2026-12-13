import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { browserUrlAsync, closeSession, connect } from '../../media/cdp.mjs';
import { hudSightScript } from './hud-measure.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/shoulder-compare' },
  session: { type: 'string', default: 'dunes-shoulder-compare' },
} });
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const media = name => readFileSync(new URL(`../../media/${name}.js`, import.meta.url), 'utf8');
const page = await connect(await browserUrlAsync(values.session));
const pack = [];
let errors = [];
page.on(message => {
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
});

// The actual Uzur memory at a fixed clock. All variants start at the same
// station and receive the same look, stick, jump and dash. Only the signed
// shoulder is fixed for the comparison.
async function setup(M, A) {
  const g = A.g;
  Object.assign(g.ui.settings, { lefty: true, textScale: 1.3, controlScale: 1.2, shake: 0 });
  g.ui.applySettings(false);
  for (const [name, size] of Object.entries({ '--sal': 47, '--sar': 47, '--sab': 21, '--sat': 0 })) {
    g.ui.root.style.setProperty(name, `${size}px`);
  }
  A.place(-8, 14);
  A.level(15, true);
  g.story.set('game_complete', true);
  if (!g.trials.start('uzur')) throw Error('The staged mountain memory is unavailable.');
  const hud = g.ui.hud;
  hud.bannerQ.length = 0;
  hud.bannerT = 0;
  Object.defineProperty(g.cam, 'shoulderSide', { configurable: true, get: () => this.side, set() {} });
  await M.frames(45);
  const from = g.motor.pos, target = g.uzur.root;
  const angle = Math.atan2(from.x - target.x, from.z - target.z) - g.cam.yaw;
  const yaw = Math.atan2(Math.sin(angle), Math.cos(angle));
  const pitch = Math.atan2(target.y + 29 - from.y, Math.hypot(target.x - from.x, target.z - from.z)) - g.cam.pitch;
  this.start = g.time.frame;
  this.turn = [yaw, pitch];
  g.stage.update.push(dt => {
    const f = g.time.frame - this.start;
    if (dt <= 0 || f <= 0) return;
    if (f <= 12) g.input.virtualLook(yaw / 12, pitch / 12);
    const x = f < 51 ? 0 : f < 130 ? -.77 : f < 223 ? .77 : f < 287 ? -.77 : 0;
    const forward = f > 12 && f < 310 ? .55 : 0;
    g.input.virtualMove(x, forward);
    g.input.virtualPress('jump', f === 95 || f === 254);
    g.input.virtualPress('dash', f >= 155 && f < 170);
  });
}

try {
  await page.initScript('window.__MEDIA_OPTS={touch:true,virtualNow:true};\n' + media('init'));
  await page.viewport(640, 360, 1);
  for (const [label, side] of [['standard', 1], ['middle', -.45], ['mirrored', -1]]) {
    errors = [];
    const url = new URL('?media&fresh&tier=phone&res=1', values.url);
    await page.open(url.href, { poll: true });
    await page.eval([
      media('runner'), media('adapter'),
      `MEDIA.shots=[{id:"shoulder", side:${side}, keep:true, env:false, setup:(${setup.toString()})}];`,
    ].join('\n;'));
    await page.eval('MEDIA.start("shoulder","l",{fast:true,real:3}),MEDIA.ready', 80000);
    if (await page.eval('MEDIA.done', 120000) !== 'done') throw Error(await page.eval('MEDIA.error'));
    const frames = [];
    const turn = await page.eval('MEDIA.cur.turn');
    for (let f = 15; f <= 360; f += 15) {
      const n = await page.eval(`${f}-(G.time.frame-MEDIA.cur.start)`);
      if (n > 0) await page.eval(`MEDIA.step(${n})`);
      const hud = await page.eval(hudSightScript);
      const visible = hud.sight.labels.filter(point => point.name.startsWith('Courier') || point.name.endsWith('Core'));
      frames.push({ f, ...hud.sight, labels: visible });
      if ([60, 165, 270].includes(f)) writeFileSync(resolve(out, `${label}-${f}.jpg`), await page.shot(640, 360));
    }
    const points = frames.flatMap(frame => frame.labels);
    const coverage = names => {
      const subset = points.filter(point => names.test(point.name));
      return {
        visible: subset.length,
        underPad: subset.filter(point => point.under.some(area => area.role === 'pad')).length,
        underHud: subset.filter(point => point.under.length).length,
      };
    };
    const stats = { courier: coverage(/^Courier/), cores: coverage(/Core$/) };
    const standard = pack[0];
    const motorDrift = standard ? Math.max(...frames.map(({ at }, i) =>
      Math.hypot(...at.map((v, axis) => v - standard.frames[i].at[axis])))) : 0;
    pack.push({ label, side, turn, stats, motorDrift, frames, errors });
    console.log(label, JSON.stringify({ ...stats, motorDrift }));
    if (errors.length) throw Error(`${label} logged browser errors.`);
    if (standard && (motorDrift > .01 || turn.some((v, i) => Math.abs(v - standard.turn[i]) > 1e-6))) {
      throw Error(`${label} no longer shares the reference input and travel.`);
    }
  }
} finally {
  writeFileSync(resolve(out, 'shoulder-compare.json'), JSON.stringify(pack, null, 2));
  page.close();
  await closeSession(values.session);
}
