import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { hudMeasureScript } from './hud-measure.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  save: { type: 'string' },
  out: { type: 'string', default: 'shots/touch-interface' },
  session: { type: 'string', default: 'dunes-touch-interface' },
  strict: { type: 'boolean' },
} });
const directory = resolve(values.out);
const url = new URL(values.url);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const report = { hud: [], dialogue: [], failures: [] };
try {
  await phone.rotate('portrait', [360, 740]);
  if (values.save) {
    const saved = readFileSync(values.save, 'utf8');
    if (!JSON.parse(saved).sections?.story?.flags?.game_complete) throw Error('Use an already completed journey for the wall choices.');
    await phone.page.open(new URL('signal/OFL.txt', url).href);
    await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(saved)})`);
    await phone.open(url.href);
    if (!await phone.act('new')) throw Error('New Game is not available.');
    await phone.waitFor('!!document.querySelector(".title-confirm")');
    await phone.screenshot('confirm');
    if (!await phone.act('new-cancel') || !await phone.act('continue')) throw Error('Could not cancel New Game and Continue.');
    await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
    await useLargeReading();
    const offered = await speakAtWall();
    for (const [orientation, size] of [['landscape', [640, 360]], ['portrait', [360, 740]], ['landscape', [874, 402]], ['portrait', [402, 874]]]) {
      await phone.rotate(orientation, size);
      const sample = await phone.page.eval(`(${readDialogue.toString()})()`);
      sample.expectedChoices = offered;
      report.dialogue.push(sample);
      await phone.screenshot(`wall-${size.join('x')}`);
      await reachEveryChoice(sample);
    }
    if (!await phone.act('dlg-choice', 'Put the rubbing down.')) throw Error('Could not leave Onnoway’s choices by touch.');
    await phone.waitFor('G.input.gameplayEnabled && !G.dialog.isOpen');
    await verifyChart();
    if (saved !== readFileSync(values.save, 'utf8')) throw Error('The source save changed.');
  } else {
    await phone.open(url.href);
    if (await phone.point('.scr.on [data-act="continue"]')) throw Error('The first-journey audit requires an empty profile.');
    if (!await phone.act('new')) throw Error('Could not begin from the title.');
    await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
    for (const [orientation, size] of [['portrait', [360, 740]], ['landscape', [640, 360]], ['portrait', [402, 874]]]) {
      await phone.rotate(orientation, size);
      await delay(300);
      report.hud.push(await phone.page.eval(hudMeasureScript));
      await phone.screenshot(`first-${size.join('x')}`);
    }
    await phone.waitFor('!document.querySelector(".w-banner.go")', 12000);
    report.idle = await phone.page.eval(hudMeasureScript);
    await phone.screenshot('first-quiet');
    await rotateDuringStrike();
  }
} catch (error) {
  report.failures.push(String(error));
  await phone.screenshot('blocker').catch(() => {});
  throw error;
} finally {
  writeFileSync(resolve(directory, 'interface.json'), JSON.stringify({ ...report, exceptions: phone.audioWarnings }, null, 2));
  await phone.release().catch(() => {});
  phone.page.close();
  await closeSession(values.session);
}
if (values.strict && (report.failures.length || phone.audioWarnings.length || report.idle?.rects.some(r => !['menu','map','tracker','pad'].includes(r.role)) ||
    report.dialogue.some(sample => sample.count !== sample.expectedChoices || sample.outside || sample.leak || sample.hiddenChoice || sample.minTarget < 48 ||
      sample.blocked || sample.overlaps.length) ||
    report.hud.some(sample => sample.undersize.length || sample.outside.length))) {
  throw Error('An interface measurement failed. Read interface.json and the matching capture.');
}

async function useLargeReading() {
  if (!await phone.pad('pause') || !await phone.act('tab', 'Settings') || !await phone.act('option-page', 'Accessibility')) {
    throw Error('Accessibility options are unavailable.');
  }
  const scale = '.scr.on #opt-textScale';
  for (let pass = 0; pass < 3 && !await phone.point(scale); pass++) {
    const body = await phone.point('.scr.on .option-body');
    if (!body) throw Error('Accessibility scrolling area is missing.');
    await phone.drag(body, 0, -175, 220);
  }
  const point = await phone.point(scale);
  if (!point) throw Error('Reading size is unavailable.');
  const right = await phone.page.eval(`document.querySelector(${JSON.stringify(scale)}).getBoundingClientRect().right`);
  await phone.press({ x: right - 2, y: point.y });
  await phone.waitFor('G.ui.settings.textScale === 1.3');
  if (!await phone.act('close')) throw Error('Could not close Accessibility.');
}

async function verifyChart() {
  if (!await phone.pad('map')) throw Error('The compass does not open Chart.');
  await phone.waitFor('G.ui.panel === "map"');
  const search = '.scr.on .chart-search input';
  if (!await phone.tap(search)) throw Error('The Chart search field is unavailable.');
  await phone.page.send('Input.insertText', { text: 'Lastwater' });
  await phone.waitFor('document.querySelector(".chart-search input").value === "Lastwater" && !!document.querySelector(\'.chart-places [data-arg="lastwater"]\')');
  const matches = await phone.page.eval('[...document.querySelectorAll(".chart-places button")].map(el=>el.textContent.trim())');
  if (!matches.length || matches.some(place=>!place.includes('Lastwater'))) throw Error('Chart search exposed unrelated results.');
  const field = await phone.page.eval('document.querySelector(".chart-search input").value');
  await phone.rotate('landscape', [640, 360]);
  await phone.waitFor(`document.querySelector(".chart-search input").value === ${JSON.stringify(field)}`);
  await phone.screenshot('chart-search-640x360');
  if (!await tapInChart('[data-act="map-place"][data-arg="lastwater"]')) throw Error('The filtered place cannot be selected.');
  if (!await tapInChart('[data-act="map-pin"]')) throw Error('The selected Chart result cannot be tracked.');
  await phone.waitFor('G.ui.chartPin?.label === "Lastwater"');
  if (!await tapInChart('[data-act="map-clear"]')) throw Error('The tracked Chart result cannot be cleared.');
  await phone.waitFor('G.ui.chartPin === null');
  await phone.screenshot('chart-cleared-640x360');
  report.chart = { field, matches, trackedAndCleared: true };
}

async function tapInChart(action) {
  for (let pass = 0; pass < 4; pass++) {
    if (await phone.tap(`.scr.on ${action}`)) return true;
    const side = await phone.point('.scr.on .chart-sidebar');
    if (!side) break;
    await phone.drag(side, 0, pass === 3 ? 120 : -80, 180);
  }
  return false;
}

async function rotateDuringStrike() {
  const stick = await phone.point('[data-touch="move"]');
  const strike = await phone.point('.btn.b-attack.on');
  if (!stick || !strike) throw Error('Opening movement or Strike is missing.');
  const attack = { x:strike.x, y:strike.y, id:2 };
  await phone.start([{ x:stick.x, y:stick.y, id:1 }, attack]);
  await delay(65);
  await phone.move([{ x:stick.x, y:stick.y-30, id:1 }, attack]);
  await phone.waitFor('G.input.held("attack") && G.input.move.y > .12', 2500);
  await phone.page.send('Emulation.setDeviceMetricsOverride', { width:640, height:360, deviceScaleFactor:1, mobile:true,
    screenWidth:640, screenHeight:360, screenOrientation:{ type:'landscapePrimary', angle:90 } });
  await phone.waitFor('G.ui.layout === "landscape" && !G.input.held("attack") && Math.hypot(G.input.move.x,G.input.move.y) < .01', 2500);
  await phone.release();
  report.rotatedHeldInputs = true;
}

async function speakAtWall() {
  const until = Date.now() + 28000;
  while (Date.now() < until) {
    const state = await phone.page.eval(`(() => {
      const p = G.motor.pos, site = G.interact.get('onnoway_rubbing');
      const pin = { x:site.x, y:site.gy, z:site.z, near:site.radius, name:site.prompt };
      return { x:p.x, z:p.z, cam:G.cam.yaw, panel:G.ui.panel, road:G.happenings.active?.id,
        next:G.routes.routeTo(pin)?.next??pin, nearest:G.interact.nearest?.id,
        alternatives:G.interact.alternatives().map(row=>row.id), count:document.querySelectorAll('.scr.on .choice').length };
    })()`);
    if (state.panel === 'dialog') {
      if (state.count >= 5 || state.road && state.count) return state.count;
      if (!await phone.act('dlg-skip') && !await phone.act('dlg-next')) await delay(170);
      continue;
    }
    if (state.panel === 'context') {
      if (!await phone.tap('.scr.on [data-act="context-use"][data-arg="onnoway_rubbing"]')) await phone.act('close');
      continue;
    }
    if (state.nearest === 'onnoway_rubbing' && await phone.tap('.sd-ui .w-prompt.on', 'Read Onnoway')) continue;
    if (state.alternatives.includes('onnoway_rubbing') && await phone.tap('.sd-ui .w-prompt.on[data-gesture="context"]', undefined, 540)) continue;
    const angle = wrapped(Math.atan2(state.x - state.next.x, state.z - state.next.z) - state.cam);
    const distance = Math.hypot(state.x - state.next.x, state.z - state.next.z);
    await phone.walk(-Math.sin(angle), Math.cos(angle), Math.max(130, Math.min(470, distance * 145)));
  }
  throw Error('The ordinary walk could not open Onnoway’s postgame choices.');
}

async function reachEveryChoice(report) {
  const candidates = '.scr.on .choice';
  const total = await phone.page.eval(`document.querySelectorAll(${JSON.stringify(candidates)}).length`);
  const scroller = await phone.point('.scr.on .dialogue-options');
  for (let pass = 0; pass <= 5; pass++) {
    const reached = await phone.page.eval(`[...document.querySelectorAll(${JSON.stringify(candidates)})].flatMap((node,index)=>{
      const r=node.getBoundingClientRect(), hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
      return node.contains(hit)?[index]:[];})`);
    report.reached = [...new Set([...(report.reached ?? []), ...reached])];
    if (report.reached.length === total || !scroller) break;
    await phone.drag(scroller, 0, -80, 170);
  }
  report.hiddenChoice = report.reached.length < total;
}

function readDialogue() {
  const box = document.querySelector('.scr.on .dbox');
  if (!box) throw Error('Dialogue is not open.');
  const bounds = box.getBoundingClientRect();
  const choices = [...box.querySelectorAll('button')].filter(node=>node.getClientRects().length);
  const labels = ['.who','.txt','.choices','.dialogue-nav'].map(selector=>({selector,el:box.querySelector(selector)}))
    .filter(({el})=>el?.getClientRects().length).map(({selector,el})=>({selector, b:el.getBoundingClientRect().toJSON()}));
  const overlaps = labels.flatMap((a,i)=>labels.slice(i+1).flatMap(b=>Math.min(a.b.right,b.b.right)-Math.max(a.b.left,b.b.left)>1 &&
    Math.min(a.b.bottom,b.b.bottom)-Math.max(a.b.top,b.b.top)>1 ? [[a.selector,b.selector]] : []));
  const painted = [...document.querySelectorAll('.w-banner.go,.w-warning:not([hidden]),.w-caption:not([hidden])')]
    .filter(el=>el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
  const leak = painted.some(el=>{const b=el.getBoundingClientRect();return b.bottom>bounds.top&&b.top<bounds.bottom&&b.right>bounds.left&&b.left<bounds.right;});
  const blocked = choices.some(el=>{const b=el.getBoundingClientRect(), c=el.closest('.dialogue-options')?.getBoundingClientRect()??bounds;
    const x=b.x+b.width/2, y=b.y+b.height/2;return y>=c.top&&y<=c.bottom&&y>=0&&y<=innerHeight&&!el.contains(document.elementFromPoint(x,y));});
  return { size:[innerWidth,innerHeight], scale:G.ui.settings.textScale, count:choices.length, bounds:bounds.toJSON(), labels, overlaps, leak, blocked,
    minTarget:Math.min(...choices.map(el=>el.getBoundingClientRect().height)), outside:bounds.top < 0 || bounds.left < 0 || bounds.right > innerWidth+.1 || bounds.bottom > innerHeight+.1 };
}
