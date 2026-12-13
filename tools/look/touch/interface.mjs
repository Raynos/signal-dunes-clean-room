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
  desktop: { type: 'boolean' },
  board: { type: 'boolean' },
  controls: { type: 'boolean' },
  strict: { type: 'boolean' },
} });
const directory = resolve(values.out);
const url = new URL(values.url);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const report = { hud: [], dialogue: [], failures: [] };
try {
  if (values.desktop) await auditDesktop();
  else {
    await phone.rotate('portrait', [360, 740]);
    if (values.controls) await auditControls(await seedCheckpoint(false));
    else if (values.board) await auditBoard(await seedCheckpoint());
    else if (values.save) await auditWall(await seedCheckpoint());
    else await auditFirstPlay();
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

async function seedCheckpoint(requireFinished = true) {
    if (!values.save) throw Error('Supply an earned journey with --save.');
    const saved = readFileSync(values.save, 'utf8');
    if (requireFinished && !JSON.parse(saved).sections?.story?.flags?.game_complete) throw Error('Use an already completed journey for the wall choices.');
    await phone.page.open(new URL('signal/OFL.txt', url).href);
    await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(saved)})`);
    await phone.open(url.href);
    return saved;
}

async function auditWall(saved) {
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
}

async function auditFirstPlay() {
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

async function auditControls(saved) {
  if (!await phone.act('continue')) throw Error('The title did not expose Continue.');
  await phone.waitFor('G.input.gameplayEnabled');
  await useLargeReading();
  if (await phone.page.eval('G.rpg.level<=2')) await auditTeachingLabels();
  if (!await phone.pad('pause') || !await phone.act('tab','Controls')) throw Error('Controls is unavailable from touch pause.');
  report.controls = [];
  for (const [orientation,size] of [['portrait',[360,740]],['landscape',[640,360]],['landscape',[874,402]],['portrait',[402,874]]]) {
    await phone.rotate(orientation,size);
    const screen = await phone.page.eval(`(() => {
      const rows = [...document.querySelectorAll('.scr.on .control-lesson')];
      return { rows:rows.length, size:[innerWidth,innerHeight], scale:G.ui.settings.textScale,
        glyphs:rows.reduce((count,row)=>count+row.querySelectorAll('svg').length,0),
        overlap:rows.filter(row=>{
          const r=row.getBoundingClientRect(), text=row.querySelector('dd').getBoundingClientRect();
          return [...row.querySelectorAll('.control-token')].some(g=>{
            const p=g.getBoundingClientRect();
            return p.left<text.right-1 || p.top<r.top-1 || p.bottom>r.bottom+1 || p.right>r.right+1;
          });
        }).map(row=>row.querySelector('.control-name').textContent),
      };
    })()`);
    report.controls.push(screen);
    await phone.screenshot(`controls-${size.join('x')}`);
    if (values.strict && (screen.overlap.length || screen.rows!==11 || screen.glyphs<16 || screen.scale!==1.3)) throw Error('A pictogram is clipped or the reading options are missing.');
  }
  const change = '.scr.on [data-act="tab"][data-arg="settings"]';
  for (let i=0; i<8 && !await phone.point(change); i++) {
    const scroll = await phone.point('.scr.on .col.main');
    if (!scroll) throw Error('The Controls page cannot scroll.');
    await phone.drag(scroll,0,-205,210);
  }
  if (!await phone.tap(change)) throw Error('Cannot reach Change controls.');
  await phone.waitFor('G.ui.panel === "settings"');
  if (saved!==readFileSync(values.save,'utf8')) throw Error('The earned save changed.');
}

async function auditTeachingLabels() {
  report.teaching = [];
  for (const [orientation, size] of [['portrait',[360,740]], ['landscape',[640,360]], ['portrait',[402,874]], ['landscape',[874,402]]]) {
    await phone.rotate(orientation, size);
    await phone.waitFor('!!document.querySelector(".learning-pads .b-jump.on")');
    await delay(180);
    const labels=await phone.page.eval(`(() => {
      const intersects=(a,b)=>a.x<b.right&&a.right>b.x&&a.y<b.bottom&&a.bottom>b.y;
      return [...document.querySelectorAll('.b-jump.on, .b-dodge.on, .b-skill1.on')].map(p=>{
        const rect=p.getBoundingClientRect(), css=getComputedStyle(p,'::after');
        const icon=p.querySelector('.ic').getBoundingClientRect();
        const w=parseFloat(css.width),h=parseFloat(css.height),x=rect.x+(rect.width-w)/2,y=rect.bottom-parseFloat(css.bottom)-h;
        const ink={x,y,right:x+w,bottom:y+h};
        return {text:css.content,font:parseFloat(css.fontSize),ink,clip:x<0||y<0||ink.right>innerWidth||ink.bottom>innerHeight,
          overlaps:[...document.querySelectorAll('.btn.on')].filter(q=>q!==p&&intersects(ink,q.getBoundingClientRect())).map(q=>q.getAttribute('aria-label')),
          glyphOverlap:intersects(ink,icon)};
      });
    })()`);
    report.teaching.push({size,labels});
    await phone.screenshot(`teaching-${size.join('x')}`);
    if(values.strict && (labels.length<2 || labels.some(p=>p.font<11.6||p.clip||p.glyphOverlap||p.overlaps.length))) {
      throw Error('An in-play teaching label is small or crosses a control.');
    }
  }
}

async function auditBoard(saved) {
  if (!await phone.act('continue')) throw Error('The title did not expose Continue.');
  await phone.waitFor('G.input.gameplayEnabled');
  await useLargeReading();
  const deadline = Date.now()+25000;
  while (Date.now()<deadline) {
    const state = await readSite('board');
    if (state.panel === 'bounties') break;
    if (state.panel === 'dialog') {
      if (await phone.point('.scr.on [data-act="dlg-choice"]', 'Read every notice.')) {
        const lineClipped = await phone.page.eval('(()=>{const line=document.querySelector(".scr.on .dbox .txt");return line.scrollHeight>line.clientHeight+1;})()');
        if (values.strict && lineClipped) throw Error('The Clerk’s opening line is clipped by the longer choice list.');
        await phone.screenshot('clerk-360x740');
        await phone.act('dlg-choice', 'Read every notice.');
        continue;
      }
      if (await phone.act('dlg-skip') || await phone.act('dlg-next')) continue;
      const options = await phone.point('.scr.on .dialogue-options');
      if (!options) throw Error('The Clerk’s choices are unavailable.');
      await phone.drag(options,0,-220,220);
    } else if (state.panel === 'context') {
      await phone.tap('.scr.on [data-act="context-use"][data-arg="board"]') || await phone.act('close');
    } else if (state.nearest === 'board') await phone.tap('.sd-ui .w-prompt.on', 'Read the bounty board');
    else if (state.alternatives.includes('board')) await phone.tap('.sd-ui .w-prompt.on[data-gesture="context"]', undefined, 530);
    else await walkToward(state);
  }
  await phone.waitFor('G.ui.panel === "bounties"', 1200);
  report.board=[];
  let first;
  for (const [orientation,size] of [['portrait',[360,740]],['landscape',[640,360]]]) {
    await phone.rotate(orientation,size);
    const board = await phone.page.eval(`(() => {
      const rows=[...document.querySelectorAll('.scr.on .poster')];
      const actions=[...document.querySelectorAll('.scr.on .poster [data-act]')];
      return { count:rows.length, first:actions.find(el=>el.dataset.act==='bounty-take')?.dataset.arg, nativeButtons:actions.every(el=>el.tagName==='BUTTON'),
        minimum:Math.min(...actions.map(el=>el.offsetHeight)),
        overflow:rows.some(el=>el.scrollWidth>el.clientWidth+1) };
    })()`);
    first ??= board.first;
    report.board.push({ size, ...board });
    await phone.screenshot(`board-${size.join('x')}`);
  }
  if (values.strict && report.board.some(row=>row.overflow || row.minimum<48 || !row.nativeButtons)) throw Error('Bounty actions did not meet the target size or semantic button rule.');
  const action = `.scr.on [data-act="bounty-take"][data-arg="${first}"]`;
  for (let pass=0; pass<8 && !await phone.point(action); pass++) {
    const board = await phone.point('.scr.on .col.main');
    if (!board) throw Error('The bounty notice scroller is unavailable.');
    await phone.drag(board,0,-115,180);
  }
  if (!await phone.tap(action)) throw Error('An offered bounty could not be reached by scrolling.');
  await phone.waitFor(`G.bounties.list().some(row=>row.id===${JSON.stringify(first)} && row.state==="active")`);
  report.acceptedBounty=first;
  await phone.screenshot('board-taken-640x360');
  if (saved !== readFileSync(values.save,'utf8')) throw Error('The source save changed.');
}

async function auditDesktop() {
  url.searchParams.set('pointer', 'free');
  await resizeDesktop(2560, 1440);
  const saved = await seedCheckpoint();
  await focusByTab('.scr.on [data-act="continue"]');
  await key('Enter', 13);
  await phone.waitFor('G.input.gameplayEnabled && G.ui.layout === "desktop"');
  const initial = await phone.page.eval('G.cam.yaw');
  const x = phone.w / 2, y = phone.h / 2;
  for (const movement of [-60, 10, 82]) {
    await phone.page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:x+movement, y });
    await delay(80);
  }
  const final = await phone.page.eval('G.cam.yaw');
  const unlocked = await phone.page.eval('!G.input.settings.pointerLock && !G.input.pointerLocked');
  if (!unlocked || Math.abs(wrapped(final-initial)) < .1) throw Error('Free-cursor mouse motion did not turn the camera.');
  report.desktop = { unlocked, yaw: wrapped(final-initial), chart: [], credits: [] };
  await phone.screenshot('free-cursor-2560x1440');
  for (const [width, height] of [[2560,1440],[3440,1440]]) {
    await resizeDesktop(width,height);
    await key('KeyM',77,'m');
    await phone.waitFor('G.ui.panel === "map"');
    await focusByTab('.scr.on .mapwrap canvas');
    const before = await phone.page.eval('G.ui.screens.chart.x');
    await key('ArrowRight',39);
    await phone.waitFor(`G.ui.screens.chart.x !== ${before}`);
    await key('Home',36);
    await phone.screenshot(`chart-keyboard-${width}x${height}`);
    report.desktop.chart.push({ size:[width,height], panned:true, focus:await phone.page.eval('document.activeElement.getAttribute("aria-label")') });
    await key('Escape',27);
    await phone.waitFor('G.input.gameplayEnabled');
  }
  await key('Escape',27);
  await phone.waitFor('G.ui.panel === "pause"');
  await focusByTab('.scr.on [data-act="tab"][data-arg="ending"]');
  await key('Enter',13);
  await phone.waitFor('G.ui.panel === "ending"');
  await phone.screenshot('ledger-3440x1440');
  await focusByTab('.scr.on [data-act="end-credits"]');
  await key('Enter',13);
  await phone.waitFor('G.ui.panel === "credits"');
  const scroll = 'document.querySelector(".credit-scroll")?.getAnimations()[0]?.currentTime';
  await phone.waitFor(`${scroll} > 120`);
  const creditTime = await phone.page.eval(scroll);
  await resizeDesktop(2560,1440);
  if (await phone.page.eval(scroll) < creditTime) throw Error('The credits restarted after resizing.');
  await focusByTab('.scr.on [data-act="close"]');
  await phone.screenshot('credits-keyboard-2560x1440');
  await key('Enter',13);
  await phone.waitFor('G.input.gameplayEnabled');
  report.desktop.credits.push({ resizedWithoutRestart: true, returnByKeyboard: true });
  await keyboardWall();
  if (saved !== readFileSync(values.save,'utf8')) throw Error('The source save changed.');
}

async function resizeDesktop(width, height) {
  await phone.page.send('Emulation.setTouchEmulationEnabled', { enabled:false });
  await phone.page.viewport(width,height,1);
  phone.w = width;
  phone.h = height;
  await delay(160);
}

async function key(code, windowsVirtualKeyCode, label = code, hold = 45) {
  const props = { code, key:label, windowsVirtualKeyCode };
  const down = code === 'Enter' ? { type:'keyDown', text:'\r' } : { type:'rawKeyDown' };
  await phone.page.send('Input.dispatchKeyEvent', { ...down, ...props });
  await delay(hold);
  await phone.page.send('Input.dispatchKeyEvent', { type:'keyUp', ...props });
}

async function focusByTab(selector) {
  for (let step=0; step<20; step++) {
    if (await phone.page.eval(`document.activeElement.matches(${JSON.stringify(selector)})`)) return;
    await key('Tab',9);
  }
  throw Error(`Keyboard focus could not reach ${selector}.`);
}

async function keyboardWall() {
  const until = Date.now()+25000;
  while (Date.now()<until) {
    const state = await readWall();
    if (state.panel === 'dialog') {
      await focusByTab('.scr.on :is([data-act="dlg-next"],[data-act="dlg-choice"])');
      if (!state.count) {
        if (await phone.page.eval('document.activeElement.matches("button[data-act=dlg-next]")')) await key('Enter',13);
        continue;
      }
      if (state.count !== 5) throw Error('A road event prevented the full memory options.');
      const focused = await phone.page.eval('document.activeElement.dataset.act');
      await phone.screenshot('wall-keyboard-2560x1440');
      await key('Digit5',53,'5');
      await phone.waitFor('G.input.gameplayEnabled && !G.dialog.isOpen');
      report.desktop.dialogue = { count:state.count, focused, returnedByDigit:true };
      return;
    }
    if (state.panel === 'context') {
      await focusByTab('.scr.on [data-act="context-use"][data-arg="onnoway_rubbing"]');
      await key('Enter',13);
    } else if (state.nearest === 'onnoway_rubbing') await key('KeyF',70,'f');
    else if (state.alternatives.includes('onnoway_rubbing')) await key('KeyF',70,'f',530);
    else {
      const turn = wrapped(Math.atan2(state.x-state.next.x,state.z-state.next.z)-state.cam);
      const axis = Math.abs(Math.cos(turn))>.62 ? (Math.cos(turn)>0?['KeyW',87,'w']:['KeyS',83,'s']) :
        (Math.sin(turn)>0?['KeyA',65,'a']:['KeyD',68,'d']);
      const pace = Math.min(360,Math.max(130,Math.hypot(state.x-state.next.x,state.z-state.next.z)*145));
      await key(...axis,pace);
    }
  }
  throw Error('The normal keyboard walk could not open the rubbing.');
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
    const state = await readWall();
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
    await walkToward(state);
  }
  throw Error('The ordinary walk could not open Onnoway’s postgame choices.');
}

function readWall() { return readSite('onnoway_rubbing'); }

function readSite(id) {
  return phone.page.eval(`(() => {
    const p = G.motor.pos, site = G.interact.get(${JSON.stringify(id)});
    const pin = { x:site.x, y:site.gy, z:site.z, near:site.radius, name:site.prompt };
    return { x:p.x, z:p.z, cam:G.cam.yaw, panel:G.ui.panel, road:G.happenings.active?.id,
      next:G.routes.routeTo(pin)?.next??pin, nearest:G.interact.nearest?.id,
      alternatives:G.interact.alternatives().map(row=>row.id), count:document.querySelectorAll('.scr.on .choice').length };
  })()`);
}

async function walkToward(state) {
  const angle = wrapped(Math.atan2(state.x - state.next.x, state.z - state.next.z) - state.cam);
  const distance = Math.hypot(state.x - state.next.x, state.z - state.next.z);
  await phone.walk(-Math.sin(angle), Math.cos(angle), Math.max(130, Math.min(470, distance * 145)));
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
