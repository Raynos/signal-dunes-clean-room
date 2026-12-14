import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { Phone, delay, wrapped } from './phone.mjs';
import { observeScript } from './observe.mjs';
import { hudMeasureScript } from './hud-measure.mjs';

const { values: options } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/touch-journey' },
  session: { type: 'string', default: 'signal-dunes-touch-journey' },
  orientation: { type: 'string', default: 'portrait' },
  seconds: { type: 'string', default: '210' },
  until: { type: 'string', default: 'warden' },
  rest: { type: 'string' },
  equip: { type: 'string', multiple: true },
  fresh: { type: 'boolean', default: false },
  seed: { type: 'string' },
  reload: { type: 'boolean', default: false },
  'lash-receipt': { type: 'boolean', default: false },
  'watch-receipt': { type: 'boolean', default: false },
  'interface-receipt': { type: 'boolean', default: false },
  'rotate-at': { type: 'string' },
  verifyMenus: { type: 'boolean', default: false },
  verifyMount: { type: 'boolean', default: false },
  'ram-legs': { type: 'boolean', default: false },
  'ram-chest': { type: 'boolean', default: false },
  'rib-chest': { type: 'boolean', default: false },
  'leave-active': { type: 'boolean', default: false },
  'full-credits': { type: 'boolean', default: false },
} });
if (!['portrait', 'landscape'].includes(options.orientation)) throw Error('Choose portrait or landscape.');
if (options.seed && options.fresh) throw Error('Choose a fresh run or an earned seed.');
const directory = resolve(options.out);
const phone = await Phone.attach({ session: options.session, directory, profile: resolve(directory, 'profile') });
const read = () => phone.page.eval(observeScript, 5000);
const saveStop = `JSON.parse(localStorage.getItem('signal-dunes.save.v2'))?.sections?.rest?.stop`;
const loadFrames = new Set();
const vehicle = (s) => s.rider || s.mode === 'external';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const direction = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const mountainSight = `async (id) => {
  const { raycastWorld } = await import('/src/core/physics.ts');
  const player = G.motor.pos;
  const core = G.uzur.cores.find(core => core.def.id === id);
  if (!core || core.broken) return {};
  const centre = core.aimPoint(player.clone());
  const open = (x,y,z) => {
    const dx=centre.x-x, dy=centre.y-y, dz=centre.z-z;
    const length=Math.hypot(dx,dy,dz);
    const hit=raycastWorld(x,y,z,dx/length,dy/length,dz/length,length);
    return !hit.hit || hit.t >= length-2;
  };
  const eye=G.cam.aimOrigin;
  const clear=open(eye.x,eye.y,eye.z);
  const range=Math.hypot(eye.x-centre.x,eye.z-centre.z);
  if (clear && range >= 16 && range <= 64) return {};
  let flank, best=Infinity;
  for (const radius of [34,49]) for (let i=0; i<16; i++) {
    const a=i*Math.PI/8;
    const x=centre.x+Math.sin(a)*radius, z=centre.z+Math.cos(a)*radius;
    if (Math.abs(x)>222 || Math.abs(z)>222 || G.terrain.slopeAt(x,z)>.54) continue;
    const y=G.terrain.heightAt(x,z);
    const d=Math.hypot(player.x-x,player.z-z)+.35*Math.abs(player.y-y);
    if (d>=best || !open(x,y+2.7,z)) continue;
    flank={x,y,z}; best=d;
  }
  return { flank };
}`;
const RAZOR_STOPS = [[-156, 78], [-154, 76], [-152, 78], [-152, 83], [-152, 90], [-152, 96], [-154, 98], [-154, 106], [-154, 115], [-154, 124], [-160, 130]]
  .map(([x, z]) => ({ x, z }));
const SHOULDER_AROUND = [{ x: -149, z: 70 }, { x: -158, z: 75 }];
const ERG_CAIRNS = [[-128, 116], [-126, 125], [-128, 133], [-130.7, 141.9], [-138, 150], [-149.4, 160.2], [-164, 179]]
  .map(([x, z]) => ({ x, z }));
const CANTOR_AISLE_SPACING = 10.8;
const RED_GATE_YARD = { x: 188, z: -4 };
let lastRecovery = 0;
let lastStrike = 0;
let lastDodge = 0;
let lastSkill = 0;
let lastCall = 0;
let lastHeal = 0;
let lastUse = 0;
let prevMotion = null;
let stopped = 0;
let lastRecord = 0;
let lastProgress = '';
let razorStation = 0;
let shoulderAround = -1;
let ergRidgeReached = false;
let ergRunoutReached = false;
let ergCairn = -1;
let singerDived = false;
let singerSurged = false;
let lastDive = 0;
let lastSurge = 0;
let lastClimbJump = 0;
let marrowSide = 1;
let lastRuskLash = 0;
let ruskUnseated = false;
let windlassBlocked = false;
let routeAdvances = 0;
let chestRun;
let lookingForScout = false;
let recordOnContinue = false;
let warned = false;
let interrupted = false;
const watchFrames = new Set();
const interfaceFrames = new Set();
let rotatedForStory = false;
process.on('SIGINT', () => { interrupted = true; });

try {
  await phone.rotate(options.orientation);
  if (options.seed) {
    const saved = readFileSync(options.seed, 'utf8');
    await phone.page.open(new URL('signal/OFL.txt', options.url).href);
    if (await phone.page.eval(`!!localStorage.getItem('signal-dunes.save.v2')`)) throw Error('Use an empty profile for the earned seed.');
    await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(saved)})`);
  }
  if (options.reload) await phone.page.open(options.url);
  await phone.open(options.url);
  await enter();
  if (options.reload && options.until === 'ending' && await phone.page.eval('!!G.journey.completed && G.story.has("game_complete")')) {
    recordOnContinue = true;
    await openJourneyRecord();
  }
  if (options.equip?.length) await equipOwned(options.equip);
  if (options.verifyMenus) await menus();
  const begin = Date.now();
  let pending = '';
  let progressAt = Date.now(), lastRoadHit = 0;
  let previousPanel;
  const lowestLife = new Map();
  let bestDistance = Infinity;
  let reached = false;
  while (!interrupted && Date.now() - begin < Number(options.seconds) * 1000) {
    await phone.checkSession();
    const s = await read();
    if (!s) throw new Error('The live page stopped providing state.');
    if (options['rotate-at'] && s.step === options['rotate-at'] && !s.panel && !rotatedForStory) {
      rotatedForStory = true;
      await phone.rotate(phone.orientation === 'portrait' ? 'landscape' : 'portrait');
      phone.log('route-rotation', { step: s.step, rider: s.rider, orientation: phone.orientation });
      continue;
    }
    if (options['watch-receipt'] && ['rock','brask'].includes(s.step) && !s.panel) await recordWatch(s);
    if (options['interface-receipt'] && !s.panel) await recordInterface(s);
    const reachedStop = options.until.startsWith('rest_') && s.mode !== 'external' &&
      await phone.page.eval(`${saveStop} === ${JSON.stringify(options.until)}`);
    if (s.panel === 'ending' || s.step === options.until || s.quest === options.until || reachedStop) {
      const milestone = reachedStop ? options.until : s.step ?? s.panel;
      phone.log('goal', { quest: s.quest, step: s.step, panel: s.panel, checkpoint: reachedStop ? options.until : undefined, x: s.x, y: s.y, z: s.z });
      await phone.screenshot(`reached-${milestone}`);
      console.log('Reached', s.quest ?? 'final record', milestone);
      if (options.verifyMount) await mountedControls();
      if (options.rest) await restAt(options.rest);
      if (s.panel === 'ending') await endCredits();
      reached = true;
      break;
    }
    const stage = [s.quest, s.step, s.objective, s.panel, s.level, s.area, s.boss?.phase].join('/');
    const damage = killProgress(s);
    const progress = [s.quest, s.step, s.objective, s.objectiveProgress, s.boss?.phase, s.boss?.hp, s.mountain?.support, damage, routeAdvances].join('/');
    // A camp can be on the other side of the zone. Measure the new
    // attempt from there, not from the last metre before a death.
    const rising = previousPanel === 'death' && s.panel !== 'death';
    previousPanel = s.panel;
    if (rising || progress !== pending) {
      pending = progress;
      progressAt = Date.now();
      bestDistance = Infinity;
    }
    const pursuit = s.mountain?.cores.filter(core => core.open).map(core => core.d) ?? [];
    // The compass can measure the next safe segment first. On the Erg
    // return that segment is only 44 m of a 253 m trip back to Per.
    const routeDistance = s.route?.blocked && s.pin ? Math.max(s.route.distance,dist(s,s.pin)) : s.route?.distance;
    const distance = lookingForScout && s.scout && !s.boss ? dist(s, s.scout) : routeDistance ?? Math.min(...pursuit);
    if (distance < bestDistance - 4.5) {
      bestDistance = distance;
      progressAt = Date.now();
    }
    if (stage !== lastProgress || Date.now() - lastRecord > 9000) {
      console.log(s.step ?? s.panel, Math.round(s.hp), [s.x, s.y, s.z].map((v) => v.toFixed(1)).join(','), s.objective ?? '', s.prompt?.text ?? '');
      phone.log('state', s);
      lastRecord = Date.now();
      if (stage !== lastProgress) await phone.screenshot(`step-${String(Math.round((Date.now() - begin) / 1000)).padStart(4, '0')}-${s.step ?? s.panel}`);
      lastProgress = stage;
    }
    // Packs can interrupt the homeward route. Give the pilot time to
    // finish an actual fight without hiding a turn loop or a missed pin.
    if (s.inCombat && !s.boss && s.requirement?.kind !== 'kill') {
      for (const e of s.enemy) {
        if (e.mode !== 'combat' || e.d > 18) continue;
        const hp = Math.ceil(e.hp);
        const low = lowestLife.get(e.id);
        if (low !== undefined && hp < low) lastRoadHit = Date.now();
        if (low === undefined || hp < low) lowestLife.set(e.id, hp);
      }
    }
    const roadAllowance = Math.min(35, Math.max(0, (lastRoadHit - progressAt) / 1000));
    const stallSeconds = s.rider && s.boss?.phase === 2 && options['ram-chest'] ? 95 : Math.ceil(52 + roadAllowance);
    if (Date.now() - progressAt > stallSeconds * 1000) throw new Error(`No quest progress across ${stallSeconds} seconds at ${s.step}: ${s.objective ?? ''}.`);
    if (s.panel) await modal(s);
    else await step(s);
  }
  if (!reached && !interrupted) throw new Error(`Wall time expired before ${options.until}.`);
} catch (error) {
  warned = true;
  phone.log('blocker', { message: String(error), state: await read().catch(() => null) });
  await phone.screenshot('blocker').catch(() => {});
  throw error;
} finally {
  try {
    // A lost browser session can also reject the release. Preserve the
    // original dispatch failure and flush the driver's finish record.
    await phone.release().catch(error => {
      if (!warned) throw error;
      phone.log('release-failed', {message:String(error)});
    });
    const s = await read().catch(() => null);
    if (s && !s.panel && s.hp > 0 && (!options['leave-active'] || warned || interrupted)) await phone.pad('pause').catch(() => false);
    if (options['interface-receipt']) {
      const saved = await phone.page.eval(`localStorage.getItem('signal-dunes.save.v2')`).catch(() => null);
      if (saved) writeFileSync(resolve(directory, 'actual-save.json'), saved);
    }
    phone.log('finish', { state: s, blocked: warned, exceptions: phone.audioWarnings });
  } finally { phone.page.close(); }
}

async function recordInterface(s) {
  let phase;
  if (s.step === 'practice' && /^(hit|shoot)/i.test(s.objective)) {
    const target = /^shoot/i.test(s.objective) ? 'kites' : 'posts';
    phase = `range-${target}-${s.ads ? 'aim' : (s.stance === 'ranged' ? 'draw' : 'field')}`;
  } else if (s.step === 'practice') phase = 'range-turn-in';
  else if (s.step === 'razor' && s.rider) phase = 'first-road-mounted';
  else if (s.step === 'razor' && s.mode === 'slide') phase = 'edge-slide';
  else if (s.step === 'spire_fight' && s.warnings.length) phase = 'erg-tell';
  else if (s.step === 'spire_fight' && s.inCombat && s.requirement?.kind === 'kill') {
    phase = s.objectiveProgress >= 3 ? 'erg-later-fight' : 'erg-first-fight';
  }
  if (!phase || interfaceFrames.has(phase)) return;
  interfaceFrames.add(phase);
  const hud = await phone.page.eval(hudMeasureScript);
  const notices = await phone.page.eval(`[...document.querySelectorAll('.w-banner.go, .track-line, .w-caption:not([hidden])')].map(n=>n.innerText?.trim())`);
  phone.log('interface-route', {
    phase, position: [s.x, s.y, s.z], health: s.hp, target: s.enemy.find(a => a.id === s.lock)?.name,
    warnings: s.warnings.map(w => ({ kind: w.kind, remaining: w.remaining })), notices, hud,
  });
  await phone.screenshot(phase);
}

async function recordWatch(s) {
  const sample = await phone.page.eval(`(() => {
    const hud=G.ui.hud, pin=hud.waypoints[0], route=hud.route, m=G.motor;
    const marker=document.querySelector('.wp.on .dist')?.textContent ?? null;
    const range=pin&&Math.hypot(pin.x-m.pos.x,(pin.y??m.pos.y)-m.pos.y,pin.z-m.pos.z);
    return {track:document.querySelector('.track-line')?.textContent??'',next:route?.next,final:route?.final,
      marker,range,routeDistance:route?.distance,position:m.pos.toArray(),grounded:m.grounded,hp:G.rpg.hp};
  })()`);
  const phase = s.step === 'rock' ? s.mode === 'grapple' ? 'catch' : s.y > 11 ? 'rim' : 'approach'
    : s.mode==='slide' ? 'slide' : /striped gate/.test(sample.track) ? 'striped-gate' : /sand chute/.test(sample.track) ? 'chute' : s.y < -9 ? 'town' : 'watch';
  if(watchFrames.has(phase))return;
  watchFrames.add(phase);
  phone.log('watch-route',{phase,...sample});
  await phone.screenshot(`watch-route-${phase}`);
}

async function enter() {
  const s = await read();
  if (!s.title) {
    if (options.fresh) throw new Error('A fresh run needs its own empty browser profile.');
    if (s.panel === 'pause') await phone.act('close', 'Resume');
    return;
  }
  await phone.screenshot('title');
  const existing = await phone.point('.scr.on [data-act="continue"]');
  if (existing && options.fresh) throw new Error('This browser profile already contains a journey.');
  if (options.reload && !existing) throw new Error('Continue is missing after reloading the checkpoint.');
  if (!await phone.act(existing ? 'continue' : 'new')) throw new Error('The title action is unavailable.');
  await phone.waitFor('!G.titleActive && G.input.gameplayEnabled');
  await phone.waitFor('G.audio.unlocked && G.input.device === "touch"');
  const s1 = await read();
  phone.log(existing ? 'continued' : 'new', { x: s1.x, z: s1.z, step: s1.step, audio: s1.audio, layout: s1.layout });
}

async function menus() {
  if (!await phone.pad('pause')) throw new Error('The touch pause button is unavailable.');
  await phone.waitFor('G.ui.panel === "pause"');
  if (!await phone.act('tab', 'Chart')) throw new Error('The Chart is unavailable from touch pause.');
  await phone.waitFor('G.ui.panel === "map"');
  await delay(450);
  await phone.screenshot(`chart-${phone.orientation}`);
  await phone.rotate(options.orientation === 'portrait' ? 'landscape' : 'portrait');
  await phone.waitFor(`G.ui.root.dataset.layout === ${JSON.stringify(phone.orientation)}`);
  await delay(250);
  await phone.screenshot(`chart-${phone.orientation}`);
  const mapCenter = await phone.point('.scr.on .mapwrap canvas');
  if (!mapCenter) throw new Error('The Chart has no visible touch surface.');
  const zoomed = await phone.page.eval('G.ui.screens.chart.scale');
  await phone.pinch(mapCenter, 32, 57);
  await phone.waitFor(`G.ui.screens.chart.scale > ${zoomed * 1.18}`);
  if (!await phone.act('map-zoom', '+')) throw new Error('Chart zoom cannot be touched.');
  if (!await phone.act('map-center')) throw new Error('Chart center cannot be touched.');
  if (!await phone.act('tab', 'Settings')) throw new Error('Settings is unavailable from touch Chart.');
  await phone.waitFor('G.ui.panel === "settings"');
  if (!await phone.act('option-page', 'Audio')) throw new Error('Audio controls are unavailable by touch.');
  const mono = await phone.page.eval('G.ui.settings.mono');
  if (!await phone.tap('.scr.on #opt-mono')) throw new Error('Mono switch is unavailable by touch.');
  await phone.waitFor(`G.ui.settings.mono === ${!mono}`);
  if (!await phone.tap('.scr.on #opt-mono')) throw new Error('Mono switch cannot restore its original setting.');
  await phone.waitFor(`G.ui.settings.mono === ${mono}`);
  await phone.screenshot('audio-settings');
  if (!await phone.act('tab', 'Journal')) throw new Error('Journal is unavailable from touch Settings.');
  await phone.waitFor('G.ui.panel === "quests"');
  await delay(415);
  await phone.screenshot(`journal-${phone.orientation}`);
  if (!await phone.act('journal-view', 'Field notes')) throw new Error('Field notes cannot be selected in Journal.');
  if (!await phone.act('journal-view', 'Active')) throw new Error('Active journeys cannot be selected in Journal.');
  await phone.rotate(options.orientation);
  await delay(250);
  await phone.screenshot(`journal-${phone.orientation}`);
  if (!await phone.act('tab', 'Pack')) throw new Error('Pack is unavailable from touch Journal.');
  await phone.waitFor('!!document.querySelector(".scr.on .pack-preview canvas[data-ready]")');
  const oldAngle = await phone.page.eval('G.ui.screens.preview.view');
  if (!await phone.tap('.scr.on [data-act="pack-turn"][data-arg="1"]')) throw new Error('The equipped portrait cannot turn on touch.');
  await phone.waitFor(`G.ui.screens.preview.view !== ${oldAngle} && !!document.querySelector(".scr.on .pack-preview canvas[data-ready]")`);
  await delay(350);
  await phone.screenshot(`pack-${phone.orientation}`);
  await phone.act('close');
  await phone.waitFor('G.ui.panel === null && G.input.gameplayEnabled');
  if (!await phone.pad('pause') || !await phone.act('tab', 'Road Channel')) throw new Error('Road Channel is unavailable from touch pause.');
  if (!await phone.act('channel', 'Companions') || !await phone.act('channel', 'Combat log') || !await phone.act('channel', 'Road reports')) throw new Error('Road Channel cannot switch pages.');
  const report = '.scr.on .signal-report';
  if (!await phone.page.eval(`!!document.querySelector(${JSON.stringify(report)})`) && await phone.act('reply', 'Which road is clear?')) {
    await phone.waitFor(`!!document.querySelector(${JSON.stringify(report)})`);
  }
  await delay(350);
  await phone.screenshot(`road-channel-${phone.orientation}`);
  await phone.act('close');
  await phone.waitFor('G.ui.panel === null && G.input.gameplayEnabled');
}

async function mountedControls() {
  const start = await read();
  if (!start.rider && /^Ride/.test(start.pads.interact ?? '')) await phone.pad('interact', 120);
  await phone.waitFor('G.camels.riding');
  for (const orientation of ['landscape', 'portrait']) {
    await phone.rotate(orientation);
    await delay(350);
    const result = await phone.page.eval('G.ui.hud.check()');
    phone.log('mounted-controls', { orientation, result });
    if (result.pads !== 3 || result.minSize < 48 || result.overlaps.length) throw new Error(`The mounted ${orientation} controls do not fit.`);
    await phone.screenshot(`mounted-${orientation}`);
    if (!await phone.tap('.sd-ui .b-dismount', undefined, 120)) throw new Error(`Dismount cannot be pressed in ${orientation}.`);
    await phone.waitFor('!G.camels.mounted && G.motor.grounded');
    const state = await read();
    phone.log('native-dismount', { orientation, position: [state.x, state.y, state.z] });
    if (!/^Ride/.test(state.pads.interact ?? '') || !await phone.pad('interact')) throw new Error(`Patience cannot be remounted after ${orientation} dismount.`);
    await phone.waitFor('G.camels.riding');
  }
  await phone.rotate(options.orientation);
}

async function tapScrolling(selector, pane) {
  for (let i = 0; i < 5; i++) {
    if (await phone.tap(selector)) return true;
    const center = await phone.point(pane);
    if (!center) return false;
    await phone.drag(center, 0, -Math.min(175, center.y - 8), 240);
    await delay(230);
  }
  return false;
}

async function equipOwned(ids) {
  if (ids.some((id) => !/^[a-z0-9_]+$/.test(id))) throw new Error('Choose item IDs from the earned Pack.');
  if (!await phone.pad('pause') || !await phone.act('tab', 'Pack')) throw new Error('The earned Pack could not be opened.');
  for (const id of ids) {
    const wanted = JSON.stringify(id);
    const equipped = `Object.values(G.rpg.inventory.equipped).includes(${wanted})`;
    if (await phone.page.eval(equipped)) continue;
    if (!await phone.page.eval(`G.rpg.inventory.bag.some((slot) => slot.id === ${wanted})`)) throw new Error(`The Pack does not contain ${id}.`);
    if (!await tapScrolling(`.scr.on .pack-main [data-act="item"][data-arg="${id}"]`, '.scr.on .pack-main')) throw new Error(`Cannot touch ${id} in the Pack.`);
    if (!await tapScrolling(`.scr.on [data-act="equip"][data-arg="${id}"]:not(.dis)`, '.scr.on .pack-detail')) throw new Error(`Cannot touch Equip for ${id}.`);
    await phone.waitFor(equipped);
    phone.log('equip', { item: id });
  }
  await phone.act('close');
}

async function endCredits() {
  const snapshot = 'G.story.has("game_complete") ? G.journey.completed : null';
  const record = await phone.page.eval(snapshot);
  if (!record) throw new Error('The ending appeared without a completed journey record.');
  const from = await read();
  const label = await phone.page.eval(`document.querySelector('.scr.on [data-act="close"]')?.textContent.trim()`);
  if (label !== 'Return to Lastwater' && !(recordOnContinue && label === 'Resume journey')) throw new Error(`Unexpected ledger action: ${label}`);
  phone.log('journey-record', { record, layout: from.layout, label, position: [from.x, from.y, from.z] });
  if (!await tapScrolling('.scr.on [data-act="end-credits"]', '.scr.on .end-inner')) throw new Error('The earned journey record cannot open Credits.');
  await phone.waitFor('G.ui.panel === "credits"');
  await delay(4200);
  await phone.screenshot('credits');
  const skip = recordOnContinue && !options['full-credits'];
  if (skip && !await phone.act('close', label)) throw new Error('Credits cannot resume the journey.');
  await phone.waitFor('G.ui.panel === null && G.input.gameplayEnabled', 33000);
  const returned = await read();
  if (dist(from, returned) > 1) throw new Error('Credits moved the player away from their position.');
  phone.log('credits-return', { method: skip ? 'button' : 'finished roll', state: returned });
  await openJourneyRecord();
  const revisited = await phone.page.eval(snapshot);
  if (JSON.stringify(record) !== JSON.stringify(revisited)) throw new Error('Reopening the ledger changed the recorded journey.');
  await phone.screenshot('record-reopened');
  if (!await phone.act('close', label)) throw new Error('The reopened record cannot resume the journey.');
  await phone.waitFor('G.ui.panel === null && G.input.gameplayEnabled');
  phone.log('journey-record-revisited', { record: revisited });
}

async function openJourneyRecord() {
  if (!await phone.pad('pause')) throw new Error('The postgame menu is unavailable.');
  await phone.waitFor('G.ui.panel === "pause"');
  if (!await tapScrolling('.scr.on [data-act="tab"][data-arg="ending"]', '.scr.on .pause-window .body')) {
    throw new Error('The postgame menu cannot open the journey record.');
  }
  await phone.waitFor('G.ui.panel === "ending"');
}

async function modal(s) {
  if (s.panel === 'dialog') {
    if (s.choices.length) {
      const initial = s.choices.find(({ label }) => /lastwater|waterskin|\byes\b|accept|watch-post|I will|I’m ready|I am going|I'll|I’ll|Thank you/i.test(label) && !/leave|farewell/i.test(label));
      const exit = s.choices.find(({ label }) => /farewell|goodbye|\bleave\b|ride well/i.test(label));
      const answer = initial ?? exit ?? s.choices[0];
      if (await phone.tap(`.scr.on [data-act="dlg-choice"][data-arg="${answer.arg}"]`)) { await delay(200); return; }
    }
    await phone.act('dlg-next');
    await delay(280);
    return;
  }
  if (s.panel === 'death') {
    const cause = await phone.page.eval(`document.querySelector('.scr.on .death-cause')?.textContent ?? ''`);
    phone.log('death', { quest: s.quest, step: s.step, position: [s.x, s.y, s.z], cause });
    await phone.screenshot(`death-${s.step}`);
    if (!await phone.act('rise')) throw new Error('The checkpoint button is unavailable.');
    razorStation = 0;
    shoulderAround = ergCairn = -1;
    ergRidgeReached = ergRunoutReached = false;
    await delay(1050);
    return;
  }
  if (s.panel === 'pause') await phone.act('close', 'Resume');
  else await phone.act('close');
  await delay(165);
}

function killProgress(s) {
  if (s.requirement?.kind !== 'kill') return '';
  const targets = [].concat(s.requirement.target ?? []);
  const tag = s.requirement.tag;
  return s.enemy.filter((e) => tag ? e.tag === tag : targets.some((id) => e.codes.includes(id)))
    .map((e) => `${e.id}:${Math.round(e.hp)}`).sort().join(',');
}

async function step(s) {
  if (s.mode === 'dead' || s.canPlay === false || (s.mode === 'external' && !s.rider)) { await delay(260); return; }
  if (await drinkIfNeeded(s)) return;
  const toTheErg = s.step === 'spire_fight' && s.requirement?.kind === 'reach';
  const onTheRoad = toTheErg || (!s.inCombat && ['archivist','razor','surf'].includes(s.step));
  if (options['interface-receipt'] && s.stance === 'ranged' && !s.action && s.pads.swap && onTheRoad) {
    if (!await phone.pad('swap', 570)) throw new Error('Hold Swap is unavailable for the holster lesson.');
    await phone.waitFor('G.combat.stance==="none"', 1800);
    phone.log('holster-lesson', { step: s.step, layout: s.layout, from: s.stance, to: (await read()).stance });
    await phone.screenshot('holster-lesson');
    return;
  }
  if (s.step === 'mount') { await mount(s); return; }
  // Crossing the narrow pen at a trot overshoots the middle waypoint
  // before the next touch. Walk up the centre and then through the gate.
  if (s.step === 'razor' && s.rider && /^(Line up with Hask|Walk Patience through)/.test(s.route?.next.name ?? '')) {
    const to = s.route.next;
    const turn = wrapped(direction(s, to) - s.cam);
    const pressure = dist(s, to) < 2.2 ? .37 : .50;
    await phone.walk(-Math.sin(turn) * pressure, Math.cos(turn) * pressure, 280);
    return;
  }
  if (s.step === 'razor' && s.rider && /^Dismount/.test(s.route?.next.name ?? '')) {
    await delay(280);
    const direct = await phone.pad('interact');
    if (!direct && !await phone.pad('jump', 510)) throw new Error('The mounted touch layout at the Razor shoulder has no dismount affordance.');
    phone.log('dismount', { method: direct ? 'interact' : 'mounted leap', position: [s.x, s.y, s.z], layout: s.layout });
    await delay(690);
    return;
  }
  if (s.step === 'surf') { await surf(s); return; }
  if (!s.inCombat && !s.rider && s.grounded) {
    const stop = s.step === 'spire_fight' ? 'rest_erg_runout' :
      ['barbs','ysolde','marrow'].includes(s.step) ? 'rest_roost' : null;
    const at = stop === 'rest_erg_runout' ? {x:-150.4,z:159.3} : {x:-89,z:-195};
    if (stop && dist(s, at) < 2.7 && (!s.checkpoint || dist(s.checkpoint, at) > 3) && await useNearby(s, stop)) {
      const saved = await read();
      phone.log('rest-stop', {id:stop,position:saved.checkpoint,step:s.step,hp:saved.hp,water:saved.water});
      return;
    }
  }
  if (s.step === 'roost' && s.pin) { await climbStages(s, 'roost', 'kite_roost'); return; }
  if (['ysolde', 'barbs'].includes(s.step) && s.requirement?.npc === 'ysolde' && s.pin) {
    if (!await useNearby(s, 'npc_ysolde')) await climbStages(s, 'roost', 'kite_roost');
    return;
  }
  if (s.step === 'climb' && s.quest === 'main_07_hollow_banner' && s.pin) { await climbStages(s, 'pulpit', 'mesa_pulpit'); return; }
  if (s.step === 'cradle' && s.pin) { await drive(s, s.route?.next ?? s.pin, 730, 'dash'); return; }
  if (s.step === 'hook' || s.step === 'ride') {
    if (s.step === 'ride' && s.singer === 'riding') await rideSinger(s);
    else if (s.singer !== 'wild') await hookSinger(s);
    else if (s.singerCallerHere || !/Roost|hoist|deck/.test(s.route?.next.name ?? '')) {
      if (!await plantCaller(s) && s.route) await drive(s, s.route.next, 660, 'dash');
    } else if (s.route) await drive(s, s.route.next, 240);
    return;
  }
  if (s.step === 'call') {
    // Continue can leave the courier in the courtyard well beyond
    // the local sand search. Walk the same compass out of the gate.
    if (s.requirement?.kind !== 'flag') await hookSinger(s);
    else if (!s.singerCallerHere && s.route?.next && dist(s, s.route.next) > .7)
      await drive(s, s.route.next, 420);
    else await plantCaller(s);
    return;
  }
  if (s.step === 'saltcutters' && s.singer === 'riding') {
    if (!await phone.pad('jump', 880)) throw new Error('The Singer layout does not expose the leap to shore.');
    await delay(780);
    const after = await read();
    phone.log('singer-leap', { dismounted: !after.rider, grounded: after.grounded, position: [after.x, after.y, after.z], layout: after.layout });
    return;
  }
  // The handle works out to 3.1 m. Use its actual prompt before
  // chasing a patrol or walking past the ring toward the rod itself.
  if (s.step === 'strike' && s.requirement?.flag === 'glass_grounded') {
    const lever = [s.prompt, ...s.nearby].find(p => /^ground_(west|east|south)_conductor$/.test(p?.id));
    if (lever && await useNearby(s, lever.id)) {
      phone.log('glass-lever', { id: lever.id, layout: s.layout, position: [s.x,s.y,s.z] });
      return;
    }
  }
  if (s.step === 'hold') { await holdMarrow(s); return; }
  if (s.step === 'tremor' && s.windlass && Math.abs(s.y-s.windlass.y) < 3 && dist(s,s.windlass)<35) {
    if (await clearWindlass(s)) return;
  }
  if (s.step === 'tremor' && await useNearby(s, 'pulpit_windlass')) {
    const after = await read();
    if (after.mode === 'external') {
      phone.log('windlass-boarded', { layout: s.layout, position: [after.x, after.y, after.z] });
      await phone.screenshot('windlass-boarded');
    } else if (!windlassBlocked) {
      windlassBlocked = true;
      const message = await phone.page.eval('document.querySelector(".w-banner .bh")?.textContent ?? ""');
      phone.log('windlass-wait', { message, layout: s.layout, position: [after.x, after.y, after.z] });
    }
    return;
  }
  if (s.step === 'tremor' && options.until === 'rest_pulpit_delivery' && s.y < 48) {
    await returnToWindlass(s);
    return;
  }
  if ((lookingForScout || s.pin?.label.startsWith('Find Rahe’s scout')) && s.scout && !s.boss) {
    lookingForScout = true;
    if (await useNearby(s, 'uzur_scout_line')) { lookingForScout = false; routeAdvances++; return; }
    const next = await phone.page.eval(`G.routes.routeTo(${JSON.stringify(s.scout)})?.next ?? null`);
    if (dist(s, s.scout) > s.scout.near * .72) await drive(s, next ?? s.scout);
    else await delay(200);
    return;
  }
  if ((s.quest === 'main_08_undercroft' || s.step === 'climb_out') && !s.inside) {
    const next = s.route?.next ?? s.pin;
    if (s.step === 'tremor' && next) {
      if (s.windlass && Math.abs(s.y-s.windlass.y) < 3 && dist(s,s.windlass) < 35) {
        // The route can already be pointing to the landing below us.
        const top = next.name === 'Leave by the lantern stair' ? next : s.windlass;
        if (dist(s,top) < .55) await delay(135);
        else await drive(s,top,dist(s,top) > 5 ? 425 : 200);
      } else if (!await useNearby(s, 'npc_onnoway')) await drive(s, next, 725, dist(s, next) > 8 ? 'dash' : '');
      return;
    }
    if (s.rider && next?.name === 'Dismount to enter the Sink') {
      if (!await phone.pad('interact')) throw new Error('The Sink entrance asks for Dismount, but the control is unavailable.');
      await delay(650);
      return;
    }
    const entry = s.reachedLanding && s.pin?.y < s.reachedLanding.y + 2 ? 'sink_resume' : 'sink_descend';
    if ((s.prompt?.id === entry || s.nearby.some(option => option.id === entry)) && await enterSink(s, entry)) return;
    if (next) { await drive(s, next, 660, dist(s, next) > 8 ? 'dash' : ''); return; }
  }
  if (s.mountain && ['legs', 'chest', 'crown'].includes(s.step)) {
    // The camera owns the brief phase hand-off. The Singer can
    // still be carrying us while the touch deck is folded away.
    if (['enter2', 'enter3'].includes(s.mountain.move) && !s.pads.jump) { await delay(170); return; }
    if (s.step === 'crown') await climbMountain(s);
    else await fightMountain(s);
    return;
  }
  const wave = s.warnings.find((w) => /^fin_/.test(w.kind) && w.remaining < .42 && w.d < 16);
  if (wave && !s.rider && s.grounded && Date.now() - lastDodge > 975) {
    lastDodge = Date.now();
    const bearing = wrapped(direction(s, wave) - s.cam);
    await phone.walk(-Math.cos(bearing), -Math.sin(bearing), 385, 'jump');
    return;
  }
  // A fall after the sentries leaves the pin on the crest. The survey
  // route already selects the next visible ring from the current bank.
  const ring = s.route?.next;
  if (!s.rider && s.step === 'spire_fight' && /^erg_haul_(survey|sling|crown)$/.test(ring?.id)) {
    if (s.mode === 'grapple' || !s.grounded || /whip|grapple/i.test(s.action ?? '')) { await delay(135); return; }
    if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(315); return; }
    if (s.grip?.src === ring.id) {
      // During release the compass may briefly choose the bottom of the
      // slope again. Do not steer away from the deck until we have landed.
      if (await castLash(s)) {
        for (let i = 0; i < 26; i++) {
          const u = await read();
          phone.log('haul', { ring: ring.id, position: [u.x,u.y,u.z], mode:u.mode, action:u.action,
            grounded:u.grounded, next:u.route?.next?.id, hp:u.hp });
          if (u.panel || (u.grounded && u.mode === 'ground' && !u.action)) break;
          await delay(95);
        }
      }
      return;
    }
    if (await aim(s, ring, .09)) await drive(s, ring, 125);
    return;
  }
  if (s.step === 'spire_fight' && (s.requirement?.kind === 'reach' || s.z < 152)) { await approachErg(s); return; }
  if (s.step === 'spire_fight' && s.rider) {
    if (!await phone.pad('interact')) throw new Error('The mounted layout does not expose Dismount.');
    await delay(670);
    return;
  }
  // Once the guards fall, head for the keyway. Jackals from the
  // wash will draw a melee pursuit away from the marked return.
  if (s.step === 'spire_fight' && s.requirement?.kind === 'interact') {
    if (await useNearby(s, s.requirement.id)) return;
    const next = s.route?.next ?? s.pin;
    if (next) await drive(s, next, 615, s.inCombat && s.grounded ? 'dash' : '');
    return;
  }
  const kill = s.requirement?.kind === 'kill' ? s.requirement : null;
  const codes = kill?.target ? [].concat(kill.target) : [];
  const huntBarbs = s.step === 'barbs' && s.requirement?.kind === 'collect' && s.nests.length === 0;
  const tag = huntBarbs ? 'ms04_rib' : kill?.tag;
  const target = s.enemy.find((e) => tag ? e.tag === tag : codes.some((code) => e.codes.includes(code)) && e.d < 47);
  const threats = s.enemy.filter((e) => e.d < 8 && s.inCombat && s.step !== 'razor');
  // The bull breaks contact between passes. Keep moving toward the
  // Red Gate scout instead of following it back across the salt.
  if (s.step === 'kesh' && s.route?.next && s.pin && dist(s,s.pin)>8) {
    if (s.lock && await phone.pad('lock')) { await delay(115); return; }
    await drive(s,s.route.next,580,s.grounded ? 'dash' : '');
    return;
  }
  if (s.step === 'cores' && target) {
    const golems = s.enemy.filter((e) => e.codes.includes('golem') && e.d < 33).sort((a, b) => a.hp - b.hp || a.d - b.d);
    if (golems.length) { await fightGolem(s, golems[0]); return; }
  }
  if (s.step === 'rusk' && target?.d <= 22) {
    const outrider = s.duel === target.id ? null : threats.find((enemy) => enemy.id !== target.id && enemy.mode === 'combat');
    if (outrider) await fight(s, outrider);
    else await ridePass(s, target);
    return;
  }
  if (s.step === 'rusk' && s.pin) { await drive(s, s.route?.next ?? s.pin, 715, 'dash'); return; }
  if (s.step === 'gate' && s.pin) {
    if (!await useNearby(s, 'pulpit_gate')) await drive(s, s.route?.next ?? s.pin, 690, 'dash');
    return;
  }
  if (s.step === 'light' && s.quest === 'main_07_hollow_banner' && s.pin) {
    const goal = dist(s, s.pin) < 9 ? s.pin : s.route?.next ?? s.pin;
    if (!await useNearby(s, 'spire_redwall')) await drive(s, goal, 555, 'dash');
    return;
  }
  // A previous camp can be south of Threadneedle. Break pursuit
  // on the return road instead of chasing the same Strider for a mile.
  if (s.step === 'barbs' && s.z > -95 && s.y < 17 && s.route?.next) {
    await drive(s, s.route.next, 605, s.grounded ? 'dash' : '');
    return;
  }
  // A banking kite can keep crossing the threat radius while a nest
  // remains within reach. Leave aim and keep moving until a ground
  // guard actually closes the lane or the next nest is in hand.
  if (s.step === 'barbs' && s.requirement?.kind === 'collect' && s.nests.length &&
      !threats.some(e => e.mode === 'combat' && e.d < 4.8 && !e.codes.includes('kite'))) {
    if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(285); return; }
    await harvestBarb(s);
    return;
  }
  if (s.step === 'cantor' && s.inside && !s.cantor && s.route?.next) {
    // A sleeping Cantor can be targeted through the stairwell. Stay on
    // the compass to the foot of both flights before turning to face it.
    const step = s.x > 85 && s.z > 169 && s.z < 173.45 && s.y < -72 ? {x:88,z:174} : s.route.next;
    await drive(s, step, dist(s,step) < 4 ? 210 : 415);
    return;
  }
  if (s.step === 'cantor' && s.cantor && target) { await fightCantor(s, target); return; }
  if (s.step === 'loft' && target?.tag === 'uc_loft') {
    if (target.codes.includes('echo') && target.z > 151.2 && target.y > s.y + 5) {
      // An airborne Echo above the far parapet needs a clear shot across
      // the tiles. Get far enough back for the available camera pitch.
      if (target.d < 13) {
        const lane = { x: target.x < 61 ? 73 : 47, z: 154 };
        await drive(s, lane, 435);
      } else await rangedFight(s, target);
      return;
    }
    if (await turnLoftStair(s, target)) return;
  }
  const fighting = target ?? (s.step === 'barbs' ? threats.sort((a, b) => a.hp - b.hp)[0] : threats[0]);
  if (fighting) { await fight(s, fighting); return; }
  if (s.step === 'razor' && !s.rider && (razorStation || dist(s, RAZOR_STOPS[0]) <= 12)) { await climbRazor(s); return; }
  if (s.step === 'load' && s.load) { await catchLoad(s); return; }
  if (s.step === 'rock') { await climbWatch(s); return; }
  if (s.step === 'practice' && s.targets.length && /^(hit|shoot)/i.test(s.objective)) { await practice(s); return; }
  if (s.step === 'barbs' && s.requirement?.kind === 'collect' && s.nests.length) { await harvestBarb(s); return; }
  if (s.step === 'climb_out' && (await useNearby(s, 'uc_shortcut') || await useNearby(s, 'uc_exit'))) return;
  const required = s.requirement?.kind === 'talk' ? `npc_${s.requirement.npc}` : s.requirement?.kind === 'interact' ? s.requirement.id : null;
  if (required && !required.endsWith('*') && await useNearby(s, required)) return;
  if (!required && s.prompt && s.pin && s.requirement?.kind === 'flag' && dist(s.pin, s) < 2.1 && await useNearby(s, s.prompt.id)) {
    return;
  }
  if (s.step === 'strike' && s.route?.blocked && s.pin && dist(s, s.pin) < 13) {
    await crossGlassDais(s);
    return;
  }
  const next = s.route?.next ?? s.pin;
  // A route can stop at the usable edge. At Glass the last marker
  // was 66 cm away, putting the east handle just beyond reach.
  if (required && s.pin?.near && next && dist(next, s) <= .77 && dist(s, s.pin) < s.pin.near + 1) {
    await drive(s, s.pin, 200);
    return;
  }
  if (next && dist(next, s) > .77) {
    const byTheChute = /^Take the sand chute|^Follow the chute/.test(next.name);
    const slideNow = byTheChute && await phone.page.eval(`/^Slide down the sand chute/.test(document.querySelector('.track-line')?.textContent ?? '')`);
    await drive(s, next, 455, slideNow ? 'slide' : '');
  } else {
    await delay(290);
  }
}

async function drinkIfNeeded(s) {
  if (s.water <= 0 || s.hp >= s.maxHp * .46 || Date.now() - lastHeal <= 3700 || !await phone.pad('heal')) return false;
  lastHeal = Date.now();
  await delay(410);
  return true;
}

async function useNearby(s, id) {
  if (Date.now() - lastUse <= 750) return false;
  const direct = s.prompt?.id === id;
  const alternative = direct ? null : s.nearby.find((p) => p.id === id);
  if (!direct && !alternative || !await phone.pad('interact', direct ? 65 : 440)) return false;
  if (alternative && !await phone.act('context-use', alternative.prompt)) return false;
  lastUse = Date.now();
  await delay(225);
  return true;
}

async function enterSink(s, entry) {
  await phone.page.eval(`(() => {
    const uses = [];
    const off = G.events.on('world:interact', ({ id }) => {
      if (id === 'sink_descend' || id === 'sink_resume') uses.push({ id, returnTo:G.dungeon.trans?.returnTo ?? null });
    });
    globalThis.__nativeSinkReceipt = { uses, off };
  })()`);
  try {
    if (!await useNearby(s, entry)) return false;
    await delay(920);
    const after = await read();
    const dispatched = await phone.page.eval('globalThis.__nativeSinkReceipt.uses');
    phone.log('sink-entry', { entrance: entry, layout: s.layout, expected: s.reachedLanding, dispatched,
      prompt: s.prompt?.id, nearby: s.nearby.map(option => option.id),
      inside: after.inside, position: [after.x, after.y, after.z] });
    return true;
  } finally {
    await phone.page.eval(`globalThis.__nativeSinkReceipt.off(); delete globalThis.__nativeSinkReceipt;`).catch(() => {});
  }
}

async function crossGlassDais(s) {
  // The low drum can be jumped. The walking planner can omit this short route in either direction.
  const takingKey = s.requirement?.id === 'spire_glass';
  const jump = takingKey && dist(s, s.pin) < 9;
  const angle = wrapped(direction(s, s.pin) - s.cam);
  await phone.walk(-Math.sin(angle), Math.cos(angle), jump || !takingKey ? 790 : 275, jump ? 'jump' : '');
}

async function mount(s) {
  if (s.rider) { await delay(360); return; }
  if (/^Ride/.test(s.pads.interact ?? '') && await phone.pad('interact')) { await delay(750); return; }
  const next = s.route?.next;
  const penGate = { x: 19.4, z: 4 };
  await drive(s, next && dist(s, next) > 2 ? next : s.camel ?? penGate, 300);
}

async function approachErg(s) {
  const next = s.route?.next ?? s.pin;
  if (!next) { await delay(190); return; }
  const name = next.name ?? '';
  const atShoulder = s.z < 87 && s.y < 8 && dist(s, RAZOR_STOPS[0]) < 13;
  const runout = ERG_CAIRNS[0];
  if (!s.rider && next.id === 'threadneedle_traverse') {
    await drive(s, next, 510);
    return;
  }
  if (atShoulder && s.z < 80 && s.y < -5.8 && (razorStation > 2 || ergRidgeReached || ergRunoutReached)) {
    razorStation = 0;
    shoulderAround = -1;
    ergRidgeReached = ergRunoutReached = false;
  }
  if (s.y > 36 && dist(s, RAZOR_STOPS.at(-1)) < 13) ergRidgeReached = true;
  if (s.y > 16 && dist(s, runout) < 8.5) ergRunoutReached = true;
  if (s.rider && (name.startsWith('Dismount') || atShoulder)) {
    if (!await phone.pad('interact', 120)) throw new Error('The mounted layout does not expose Dismount.');
    await delay(620);
    return;
  }
  if (!s.rider && !ergRidgeReached && !ergRunoutReached && (name.startsWith('Climb the windward shoulder') || atShoulder || razorStation > 0)) {
    await climbRazor(s);
    return;
  }
  if (ergRidgeReached && !ergRunoutReached && s.y > 16) {
    const entry = s.x < -140 ? { x: -137, z: 124 } : { x: -128, z: 118 };
    const bearing = wrapped(direction(s, entry) - s.cam);
    await phone.walk(-Math.sin(bearing), Math.cos(bearing), 385, 'slide');
    return;
  }
  if ((s.route?.blocked || ergRunoutReached) && s.z > 106 && s.y > 13) {
    const station = ERG_CAIRNS.findIndex((cairn) => cairn.z > s.z + 1.4);
    const cairn = ERG_CAIRNS[station];
    if (cairn) {
      if (station > ergCairn) {
        ergCairn = station;
        routeAdvances++;
        phone.log('erg-cairn', { station, next: cairn, position: [s.x, s.y, s.z] });
      }
      await drive(s, cairn, 495);
      return;
    }
  }
  if (!s.rider && s.y < 4 && s.hp >= s.maxHp * .6 && !s.inCombat && s.route?.distance > 80 && dist(s, RAZOR_STOPS[0]) > 21) {
    if (/^Ride/.test(s.pads.interact ?? '') && await phone.pad('interact')) { await delay(700); return; }
    if (!s.camelCalled && Date.now() - lastCall > 14000 && await phone.tap('.sd-ui .b-mount')) {
      lastCall = Date.now();
      await delay(660);
      return;
    }
  }
  const pad = s.rider ? 'dash' : /^Slide off toward/.test(name) ? 'slide' : '';
  await drive(s, next, s.rider ? 770 : 620, pad);
}

async function climbStages(s, stage, massif) {
  const valid = (src) => src === massif || src?.startsWith(`${stage}_`);
  if (s.mode === 'grapple' || /grapple/.test(s.action ?? '')) { await delay(255); return; }
  if (s.y >= s.pin.y - 1.1 && s.grounded) { await drive(s, s.pin, 275); return; }
  if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(325); return; }
  if (s.grip && valid(s.grip.src) && s.grip.y > s.y + 1.1) { await castLash(s); return; }
  // Horizontal distance alone puts the far side of the Roost within reach.
  const point = s.grips.filter((p) => valid(p.src) && p.y > s.y + 2 && p.y - s.y <= 34).sort((a, b) => a.y - b.y || a.d - b.d)[0];
  if (point && point.d < 13.7) {
    if (await aim(s, point, .13)) await drive(s, point, 185);
    return;
  }
  await drive(s, s.route?.next ?? s.pin, 485);
}

async function clearWindlass(s) {
  const dock = s.windlass;
  if (s.action === 'signal_burst') { await delay(200); return true; }
  const guards = s.enemy.filter(e => e.tag === 'ms07_pulpit' && Math.abs(e.y-dock.y)<3);
  // At four voices the skill is a diagonal drag away from the stick.
  if (dock.ready && guards.some(e => e.d < 13) && Date.now()-lastSkill>1750 && !s.action) {
    const button = await phone.point('.sd-ui .b-skill1.on');
    if (button) {
      lastSkill = Date.now();
      if (dock.tray) {
        await phone.press(button);
        if (!await phone.tap('.skill-tray:not([hidden]) button[data-skill="skill3"]')) throw Error('Signal Burst missing from the tray.');
      } else await phone.drag(button, dock.lefty ? -28 : 28, -36, 175);
      await delay(300);
      const live = await read();
      phone.log('pulpit-burst',{cast:!live.windlass?.ready,layout:live.layout,hp:live.hp,guards:guards.length});
      return true;
    }
  }
  const close = guards.find(e => e.d < 5.5 && e.mode === 'combat' || dist(e,dock)<8 && dist(s,dock)<11);
  if (!close) return false;
  await fight(s,close);
  return true;
}

async function returnToWindlass(s) {
  const approach = await phone.page.eval(`(() => {
    const dock = G.interact.get('pulpit_windlass');
    if (!dock) return null;
    const pin = { x: dock.x, y: dock.gy, z: dock.z, name: dock.prompt };
    const route = G.routes.routeTo(pin);
    return { pin, route: { next: route.next } };
  })()`);
  if (!approach) throw new Error('The proven Pulpit windlass stage has no public dock to approach.');
  await climbStages({ ...s, ...approach }, 'pulpit', 'mesa_pulpit');
}

async function harvestBarb(s) {
  const nest = [...s.nests].sort((a, b) => dist(s, a) - dist(s, b))[0];
  if (await useNearby(s, nest.id)) return;
  const pin = JSON.stringify({ x: nest.x, z: nest.z, name: 'Barb nest' });
  const route = await phone.page.eval(`G.routes?.routeTo(${pin})`);
  if (route?.blocked && s.y > 12) { await drive(s, nest, 450, 'slide'); return; }
  await drive(s, route?.next ?? nest, 430, s.grounded && dist(s,nest) > 8 ? 'dash' : '');
}

async function holdMarrow(s) {
  if (!s.pin) { await delay(200); return; }
  const radius = dist(s, s.pin);
  if (radius > 20.5) { await drive(s, s.route?.next ?? s.pin, 650, 'dash'); return; }
  const near = s.enemy.filter((e) => e.d < 12 && !e.codes.includes('kite'));
  const warning = s.warnings.find((w) => w.d < 9 && w.remaining < .45);
  if (!near.length && !warning) { await delay(280); return; }
  if (near.length === 1 && near[0].hp < 75 && near[0].d < 2.5 && s.hp > s.maxHp * .54 && !warning) {
    await fight(s, near[0]);
    return;
  }
  const around = Math.atan2(s.z - s.pin.z, s.x - s.pin.x);
  const points = [-1, 1].flatMap((side) => [.36, .65, .94].map((sweep, i) => {
    const angle = around + side * sweep;
    const stride = Math.max(10, Math.min(18, radius + (i - 1) * 3));
    const p = { x: s.pin.x + Math.cos(angle) * stride, z: s.pin.z + Math.sin(angle) * stride };
    const closest = near.length ? Math.min(...near.map((e) => dist(e, p))) : dist(s, p);
    return { ...p, side, score: closest + (side === marrowSide ? 2 : 0) - .14 * dist(s, p) };
  })).sort((a, b) => b.score - a.score);
  const next = await phone.page.eval(`(() => {
    for (const p of ${JSON.stringify(points)}) {
      const route = G.routes.walk(G.motor.pos, p);
      if (route.length && Math.hypot(route[0].x - G.motor.pos.x, route[0].z - G.motor.pos.z) > 1.2) return {...route[0], side: p.side};
    }
    return null;
  })()`);
  if (!next) { await drive(s, s.pin, 340, 'dash'); return; }
  marrowSide = next.side;
  const angle = wrapped(direction(s, next) - s.cam);
  await phone.walk(-Math.sin(angle), Math.cos(angle), 570, 'dash');
}

async function ridePass(s, captain) {
  if (dist(s, RED_GATE_YARD) > 16 || captain.mode !== 'combat' && dist(s, RED_GATE_YARD) > 4) {
    await drive(s, RED_GATE_YARD, 385);
    return;
  }
  if (s.lock && s.lock !== captain.id && await phone.pad('lock')) { await delay(110); return; }
  const warning = s.warnings.find((w) => w.source === captain.id && w.remaining < .47);
  const angle = wrapped(direction(s, captain) - s.cam);
  if (warning && (captain.mounted || captain.d < 5) && Date.now() - lastDodge > 1050) {
    lastDodge = Date.now();
    const away = captain.mounted ? Math.PI / 2 * (angle < 0 ? 1 : -1) : Math.PI;
    await phone.walk(-Math.sin(angle + away), Math.cos(angle + away), 330, 'dash');
    return;
  }
  if (!captain.mounted) {
    if (!ruskUnseated && Date.now() - lastRuskLash < 2700) {
      ruskUnseated = true;
      const credited = await phone.page.eval('G.story.has("rusk_unseated")');
      phone.log('rusk-unseated', { layout: s.layout, position: [s.x, s.y, s.z], credited });
      await phone.screenshot('rusk-unseated');
    }
    if (captain.open || captain.d > 4.4) await fight(s, captain);
    else if (await aim(s, captain.aimPoint ?? captain, .28)) await delay(140);
    return;
  }
  if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(300); return; }
  if (s.lashHint === 'Unseat' && s.grip?.actor === captain.id) {
    if (await castLash(s)) lastRuskLash = Date.now();
    return;
  }
  if (captain.d > 12) { await drive(s, captain, 405); return; }
  if (await aim(s, captain.aimPoint ?? captain, .16)) await delay(100);
}

async function fightGolem(s, golem) {
  // Clear nearby glasslings instead of circling them indefinitely.
  // Leave the bow up through a recovery. Even at close range a golem's
  // core is easiest to hit immediately after the slam.
  const pack = s.enemy.filter(e => e.mode === 'combat' && !e.codes.includes('golem') && e.d < 5)
    .sort((a,b) => a.hp-b.hp || a.d-b.d);
  const tell = s.warnings.find(w => ['slam','sweep'].includes(w.kind) && w.remaining < .65 && w.d < 8);
  if (tell && s.grounded && Date.now()-lastDodge > 1200) {
    lastDodge = Date.now();
    const turn = direction(s,tell)-s.cam+2.42;
    await phone.walk(-Math.sin(turn),Math.cos(turn),410,'dash');
    return;
  }
  if (pack.length) { await fight(s,pack[0]); return; }
  if (golem.d > 27) { await drive(s,golem,490); return; }
  if (golem.d < (s.stance === 'ranged' ? 2.9 : 3.4)) { await fight(s,golem); return; }
  await rangedFight(s,golem);
}

async function fightCantor(s, target) {
  const cantor = s.cantor;
  if (cantor.state === 'transition' || cantor.state === 'awaken' || s.mode === 'grapple') { await delay(170); return; }
  if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(275); return; }
  const bearing = wrapped(direction(s, target) - s.cam);
  const ring = cantor.rings.find((seconds) => seconds >= .03 && seconds <= .33);
  const predictedRing = cantor.attack === 'hymn_ring' && cantor.stage === 1 && cantor.windupLeft < .23 && target.d < 4.6;
  if (s.grounded && (ring !== undefined || predictedRing) && Date.now() - lastDodge > 1100) {
    lastDodge = Date.now();
    await phone.walk(-Math.sin(bearing) * .52, Math.cos(bearing) * .52, 360, 'jump');
    phone.log('cantor-ring-jump', { layout: s.layout, remaining: ring ?? cantor.windupLeft, predicted: predictedRing });
    return;
  }
  if (cantor.aisle && s.grip?.id === `cantor_hand_${cantor.id}` && !s.action) {
    if (await castLash(s)) phone.log('cantor-free-arm', { layout: s.layout, grip: s.grip.id });
    return;
  }
  if (cantor.aisle && !cantor.aisle.safe) {
    const { x: centre, alternate, min, max } = cantor.aisle;
    const aisle = Math.round((s.x - centre) / CANTOR_AISLE_SPACING);
    const centres = [-1, 0, 1].map(offset => centre + (aisle + offset) * CANTOR_AISLE_SPACING);
    const x = [...centres, alternate].filter(candidate => Number.isFinite(candidate) && candidate >= min && candidate <= max)
      .sort((a, b) => Math.abs(a - s.x) - Math.abs(b - s.x))[0];
    if (x === undefined) { await delay(125); return; }
    const a = wrapped(direction(s, { x, z: s.z }) - s.cam);
    await phone.walk(-Math.sin(a), Math.cos(a), Math.min(485, Math.abs(x - s.x) * 150 + 75), 'dash');
    return;
  }
  if (cantor.aisle && cantor.stage < 3) { await delay(135); return; }
  const sweep = cantor.attack === 'baton_sweep' || cantor.attack === 'quad_slash';
  const step = cantor.attack === 'tempo_step';
  if ((sweep || step) && cantor.stage === 1 && cantor.windupLeft < .73 && target.d < (step ? 13.4 : 6.4)
    && Date.now() - lastDodge > 1000) {
    lastDodge = Date.now();
    const dodge = bearing + (step ? Math.PI * .5 : Math.PI);
    await phone.walk(-Math.sin(dodge), Math.cos(dodge), 380, 'dash');
    return;
  }
  if (cantor.phase === 3 && !cantor.silence) {
    if (target.d > 2.6 && cantor.attack === 'crescendo') await drive(s, target, 260);
    else await delay(125);
    return;
  }
  await fight(s, target);
}

async function fightMountain(s) {
  if (s.mountain.transferring || s.mode === 'grapple') { await delay(180); return; }
  if (!s.rider && !s.grounded) { await delay(135); return; }
  const hasHighGround = /^rib_[lr]$/.test(s.mountain.support ?? '');
  const danger = imminentMountainImpact(s);
  if (danger && Date.now() - lastDodge > 730) {
    lastDodge = Date.now();
    const ring = danger.shape === 'ring';
    const away = wrapped(direction(s, danger) + (ring ? Math.PI / 2 : Math.PI) - s.cam);
    await phone.walk(-Math.sin(away), Math.cos(away), ring ? 385 : 505, ring ? 'jump' : 'dash');
    phone.log('mountain-evade', { shape: danger.shape, remaining: danger.left, layout: s.layout });
    return;
  }
  const front = s.mountain.cores.filter(core => /^leg_f/.test(core.id));
  const rear = s.mountain.cores.some(core => /^leg_b/.test(core.id));
  const useSinger = options['ram-legs'] && s.boss.phase === 1;
  const highForeleg = front.find(core => core.open && !core.planted && core.d <= 70 && core.y - s.y > 10);
  if (useSinger && (!s.rider || !highForeleg)) { await ramMountainLegs(s); return; }
  const leaveForLeg = !useSinger && s.boss.phase === 1 && !rear && front.some(core => core.d < 79);
  const leaveForChest = !options['ram-chest'] && s.boss.phase === 2 && s.mountain.cores.some(core => core.station && dist(s, core.station) < 44);
  if (s.rider && (leaveForLeg || leaveForChest)) {
    if (!await phone.pad('jump', 780)) throw new Error('The mount cannot leap off for the next approach.');
    const after = await read();
    phone.log('mountain-leap', { dismounted: !after.rider, position: [after.x, after.y, after.z], layout: s.layout });
    await delay(600);
    return;
  }
  const sweep = s.mountain.sweep;
  if (sweep && !hasHighGround && Date.now() - lastDodge > 1250) {
    const x = s.x - sweep.centre.x, z = s.z - sweep.centre.z;
    const across = x * sweep.dz - z * sweep.dx;
    const along = (x * sweep.dx + z * sweep.dz) / sweep.halfLength;
    const left = sweep.warning + .5 * (along + 1) * sweep.travel - sweep.elapsed;
    if (Math.abs(across) < sweep.halfWidth + 1 && Math.abs(along) < 1.05 && left > -.03 && left < .42) {
      lastDodge = Date.now();
      const turn = wrapped(Math.atan2(sweep.dz, -sweep.dx) - s.cam);
      const side = across > 0 ? -1 : 1;
      await phone.walk(-Math.sin(turn) * side, Math.cos(turn) * side, 390, s.rider ? 'slide' : 'jump');
      phone.log('mountain-sweep', { mounted: Boolean(s.rider), remaining: left, layout: s.layout });
      return;
    }
  }
  if (options['ram-chest'] && s.boss.phase === 2 && s.mountain.move !== 'enter2') {
    if (!s.rider) { await boardMountainSinger(s); return; }
    const nose = s.singerHead ?? s;
    const liningUp = dist(nose, s.mountain.ram) < 49 && Math.abs(wrapped(direction(nose, s.mountain.ram) - s.singerHeading)) < .67;
    const shot = s.mountain.cores.some(core => core.open && core.d >= 12 && core.d < 48 && (core.draw.visible || dist(s.mountain.ram, nose) < 36));
    if (s.mountain.move === 'slump') chestRun = undefined;
    else if (liningUp || !shot) { await ramMountainChest(s); return; }
  }
  const add = s.enemy.find((e) => e.d < 5.5 && e.codes.includes('torspawn'));
  if (add && !s.rider) { await fight(s, add); return; }
  if (options['rib-chest'] && s.boss.phase === 2 && !s.rider && !hasHighGround && s.mountain.cores.length === 1) {
    const side = s.mountain.cores[0].id.endsWith('_l') ? 'r' : 'l';
    const rib = s.mountain.ledges.find(ledge => ledge.id === `rib_${side}`);
    if (rib && await climbChestRib(s, rib)) return;
  }
  const cores = s.mountain.cores.filter((c) => c.open).sort((a, b) => Math.abs(a.d - 39) - Math.abs(b.d - 39) + (a.health - b.health) * 7);
  const stable = s.boss.phase === 1 && !rear && !s.rider && cores.find(c => c.planted && c.d >= 23 && c.d <= 63);
  const chest = s.boss.phase === 2 && !s.rider && !hasHighGround && s.mountain.cores.filter(c => c.station)
    .sort((a, b) => dist(s, a.station) - dist(s, b.station) + (a.health - b.health) * 10)[0];
  if (chest && dist(s, chest.station) > 4.5) {
    const next = await phone.page.eval(`G.routes.walk(G.motor.pos, ${JSON.stringify(chest.station)})[0] ?? null`);
    const turn = wrapped(direction(s, next ?? chest.station) - s.cam);
    const d = dist(s, next ?? chest.station);
    await phone.walk(-Math.sin(turn), Math.cos(turn), Math.max(150, Math.min(620, d * 145)), d > 7 ? 'dash' : '');
    return;
  }
  const core = stable || (useSinger && highForeleg) || (chest?.open && chest) || cores.find((c) => c.draw.visible && c.d < 62) || cores[0];
  if (!core) {
    if (s.rider && s.boss.phase === 1) await drive(s, s.mountain.root, 600, 'dash');
    else {
      const next = s.mountain.cores.filter(c => /^chest_/.test(c.id)).sort((a, b) => a.d - b.d)[0];
      if (s.boss.phase === 2 && !hasHighGround && next?.station && dist(s, next.station) > 20) await drive(s, next.station, 600, 'dash');
      else await delay(220);
    }
    return;
  }
  if (!s.rider && /^leg_f/.test(core.id)) {
    const sight = await phone.page.eval(`(${mountainSight})(${JSON.stringify(core.id)})`);
    if (sight.flank && dist(s, sight.flank) > 2.5) {
      const next = await phone.page.eval(`G.routes.walk(G.motor.pos, ${JSON.stringify(sight.flank)})[0] ?? null`);
      await drive(s, next ?? sight.flank, 685, 'dash');
      return;
    }
  }
  if (core.d > (s.rider ? 70 : 62)) { await drive(s, core, 720, 'dash'); return; }
  if (s.stance !== 'ranged') {
    // The first grounded frame on a moving rib can still show the Caller
    // from the sand below. Wait for the touch arc to finish changing.
    if (!await phone.pad('swap')) {
      if (!hasHighGround) throw new Error('Cannot draw the bow during the climb.');
      await delay(310);
      const next = await read();
      if (next.stance === 'ranged' || next.mountain?.support !== s.mountain.support) return;
      if (!await phone.pad('swap')) throw new Error('Swap is still missing on the rib.');
    }
    await delay(290);
    return;
  }
  if (!s.ads) { await phone.pad('alt'); await delay(220); return; }
  if (!await aim(s, bowArc(core, s.aimOrigin), s.rider ? .21 : .052)) return;
  const released = await followDraw(core.id);
  if (!released) throw new Error('The Draw control is unavailable at an exposed core.');
  phone.log('mountain-shot', { id: core.id, health: core.health, mounted: Boolean(s.rider), phase: s.boss.phase, layout: s.layout, ...released });
  await delay(365);
}

async function climbChestRib(s, rib) {
  if (s.stance === 'ranged') {
    if (!await phone.pad('swap')) return false;
    await delay(270);
  } else if (s.grip?.id === `uzur_${rib.id}`) {
    if (!await phone.point('.sd-ui .w-prompt[data-action="alt"]', 'Hook')) {
      phone.log('mountain-ledge', { ledge: rib.id, from: null, position: [s.x, s.y, s.z], layout: s.layout });
      await castLash(s);
    } else await delay(160);
  } else if (rib.station && dist(s, rib.station) > 3.8) {
    const next = await phone.page.eval(`G.routes.walk(G.motor.pos, ${JSON.stringify(rib.station)})[0] ?? null`);
    await drive(s, next ?? rib.station, 640, 'dash');
  } else if (await aim(s, rib.grip, .09)) await delay(140);
  return true;
}

async function ramMountainLegs(s) {
  if (!s.rider || s.singer === 'hooked' || s.singer === 'climb') { await boardMountainSinger(s); return; }
  const nose = s.singerHead ?? s;
  const limbs = s.mountain.cores.filter(core => core.open && core.contact)
    .sort((a, b) => dist(nose, a.contact) - dist(nose, b.contact));
  const limb = limbs.find(c => c.planted) ?? limbs[0];
  if (!limb) { await delay(185); return; }
  // From the south of Lastwater the direct line runs through town.
  // Trace the outer shoulder until the sand opens up. A surge here
  // widens the turn enough to put the nose back on the blocked line.
  if (nose.z > 28 && nose.x < 34 && limb.contact.z < 15) {
    const bend = nose.z > 82 && nose.x > -97 ? { x:-108, z:68 } : { x:-116, z:18 };
    await steerSingerAt(s, bend, false);
    return;
  }
  await steerSingerAt(s, limb.contact);
}

async function boardMountainSinger(s) {
  if (s.singer === 'hooked' || s.singer === 'climb' || await phone.point('.sd-ui .w-prompt[data-action="alt"]', 'Hook')) {
    await hookSinger(s);
    return;
  }
  if (s.singerHead && (s.singerPassHere || dist(s, s.singerHead) < 46)) {
    if (dist(s, s.singerHead) < 40) await aim(s, s.singerHead, .22);
    await delay(155);
  } else await plantCaller(s);
}

async function ramMountainChest(s) {
  const nose = s.singerHead ?? s;
  const target = s.mountain.ram;
  const distance = dist(nose, target);
  const heading = Math.abs(wrapped(direction(nose, target) - s.singerHeading));
  if (distance < 32 || (distance < 80 && heading < .66 && nose.x < target.x - 22)) chestRun = null;
  else if (chestRun === undefined || (chestRun === null && distance > 96)) {
    chestRun = await phone.page.eval(`(() => {
      const s=G.singer, u=G.uzur;
      const p=u.cores[4].center.clone().lerp(u.cores[5].center,.5);
      const clear=(x,z)=>s.clearFor('riding',x,z);
      let best, score=-Infinity;
      for (let i=0;i<24;i++) {
        const a=i*Math.PI/12, dx=Math.sin(a), dz=Math.cos(a);
        const x=p.x+54*dx, z=p.z+54*dz;
        let width=Infinity;
        for (let d=7;d<55;d+=7) width=Math.min(width,clear(p.x+d*dx,p.z+d*dz));
        if (width<11) continue;
        const value=width*3-Math.hypot(x-s.headPos.x,z-s.headPos.z)*.16;
        if (value>score) { score=value; best={x,z}; }
      }
      return best ?? null;
    })()`);
  }
  if (chestRun && dist(nose, chestRun) < 25) chestRun = null;
  await steerSingerAt(s, chestRun ?? target);
}

async function steerSingerAt(s, target, accelerate = true) {
  const nose = s.singerHead ?? s;
  const yaw = direction(nose, target);
  const turn = wrapped(yaw - s.cam);
  const distance = dist(nose, target);
  const surge = accelerate && distance > 14 && s.singerStamina > .13 && Math.abs(wrapped(yaw - s.singerHeading)) < .65;
  await phone.walk(-Math.sin(turn), Math.cos(turn), distance < 19 ? 330 : 555, surge ? 'dash' : '');
}

function imminentMountainImpact(s) {
  if (s.rider || !s.grounded) return undefined;
  return s.mountain?.dangers.filter(danger => danger.left >= -.025 && danger.left <= (danger.shape === 'ring' ? .37 : .9))
    .sort((a, b) => a.left - b.left)[0];
}

function bowArc(core, origin, sample, seconds = 0) {
  const height = origin ? core.y - origin.y : 0;
  const span = origin ? dist(core, origin) : core.d;
  const speed2 = 72 * 72, gravity = 9.8;
  const determinant = speed2 * speed2 - gravity * (gravity * span * span + 2 * height * speed2);
  const lift = determinant > 0 ? (speed2 - Math.sqrt(determinant)) / gravity - height : 0;
  // Do not lift the reticle a second time while tracking an assisted core.
  // Keep the normal unaided arc for other targets and the motion lead below.
  const rise = core.assistedPitch && span > 0
    ? Math.tan(Math.atan2(height + lift, span) - core.assistedPitch) * span - height : lift;
  const point = { x: core.x, y: core.y + Math.max(0, rise), z: core.z };
  if (!sample || seconds < .035 || seconds > .32) return point;
  const dx = core.x - sample.x, dy = core.y - sample.y, dz = core.z - sample.z;
  if (Math.hypot(dx, dy, dz) > 1.5) return point;
  const lead = .66 * Math.min(core.d / 72, .73) / seconds;
  return { x: point.x + dx * lead, y: point.y + dy * lead, z: point.z + dz * lead };
}

async function followDraw(id, airborne = false) {
  const button = await phone.point('.sd-ui [data-action="attack"][data-look]');
  if (!button) return false;
  let finger = { x: button.x, y: button.y, id: 1 };
  await phone.release();
  await phone.start([finger]);
  const finish = Date.now() + 1720;
  const nudge = (step, lo, hi) => Math.max(lo, Math.min(hi, Math.max(-27, Math.min(27, step))));
  let sample;
  let sampledAt = 0;
  let charge = 0;
  let angle = null;
  try {
    while (Date.now() < finish) {
      await delay(105);
      const live = await read();
      const echo = airborne && live.enemy.find(target => target.id === id);
      const core = echo ? { ...echo.aimPoint, d: Math.hypot(echo.d,echo.y-live.y), open:true }
        : live.mountain?.cores.find((target) => target.id === id);
      if (!core?.open || !live.canPlay || live.panel || (!airborne && imminentMountainImpact(live))) break;
      const error = aimError(live, bowArc(core, live.aimOrigin, sample, live.time - sampledAt));
      sample = core;
      sampledAt = live.time;
      charge = live.drawCharge ?? charge;
      if (!error) continue;
      angle = Math.hypot(error.yaw, error.pitch);
      if (charge >= .975 && angle < (airborne ? .024 : .072)) break;
      if (angle < .018) continue;
      const delta = phone.lookPixels(error.yaw, error.pitch, live.touch);
      finger = { x: finger.x + nudge(delta.x, 12 - finger.x, phone.w - 12 - finger.x),
        y: finger.y + nudge(delta.y, 12 - finger.y, phone.h - 12 - finger.y), id: 1 };
      await phone.move([finger]);
    }
  } finally {
    await phone.release();
  }
  return { charge, angle };
}

async function climbMountain(s) {
  if (await useNearby(s, 'sleeper_crown')) return;
  if (s.mountain.transferring || s.mode === 'grapple') { await delay(220); return; }
  if (s.rider) { await phone.pad('jump', 740); await delay(650); return; }
  if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(270); return; }
  if (!s.grounded && s.mode !== 'air') { await delay(180); return; }
  const support = s.mountain.support;
  if (support === 'gap') {
    if (s.mountain.move === 'kneel' && dist(s, s.mountain.crown) > 1.2) await drive(s, s.mountain.crown, 185);
    else await delay(170);
    return;
  }
  if (support && s.mountain.move === 'shrug') {
    const bed = s.mountain.ledges.find((ledge) => ledge.id === support);
    if (bed && !s.mountain.braced) await drive(s, bed.centre, 240);
    else await delay(160);
    return;
  }
  const chain = { rib: 'cleft', cleft: 'cheek', cheek: 'brow', brow: 'shoulder', elbow: 'band', band: 'shoulder', shoulder: 'saddle', saddle: 'gap' };
  const [name, side] = support?.split('_') ?? [];
  const next = chain[name];
  const id = next === 'gap' ? next : `${next}_${side}`;
  const ledge = support ? s.mountain.ledges.find((l) => l.id === id)
    : s.mountain.ledges.filter((l) => /^(rib|elbow)_/.test(l.id)).sort((a, b) => a.d - b.d)[0];
  if (!ledge) { await delay(180); return; }
  if (s.grip?.id === `uzur_${ledge.id}`) {
    phone.log('mountain-ledge', { ledge: ledge.id, from: support, position: [s.x, s.y, s.z], layout: s.layout });
    await castLash(s);
    return;
  }
  if (!support && s.grounded && ledge.d > 22) {
    const from = s.mountain.root;
    const dx = ledge.grip.x - from.x, dz = ledge.grip.z - from.z;
    const width = Math.hypot(dx, dz) || 1;
    const station = ledge.station ?? { x: ledge.grip.x + dx * 10 / width, z: ledge.grip.z + dz * 10 / width };
    const next = await phone.page.eval(`G.routes.walk(G.motor.pos, ${JSON.stringify(station)})[0] ?? null`);
    await drive(s, next ?? station, 660, 'dash');
    return;
  }
  if (!await aim(s, ledge.grip, .095)) return;
  if (!support && s.grounded && ledge.grip.y - s.y > 32 && Date.now() - lastClimbJump > 1200) {
    lastClimbJump = Date.now();
    await phone.pad('jump', 85);
  } else await delay(130);
}

async function hookSinger(s) {
  if (s.singer === 'climb') { await delay(210); return; }
  if (s.singer === 'hooked') {
    if (!await phone.tap('.sd-ui .w-prompt[data-action="jump"]') && !await phone.pad('jump')) throw new Error('Climb onto the Singer is unavailable.');
    phone.log('singer-climb', { position: [s.x, s.y, s.z], layout: s.layout });
    await delay(400);
    return;
  }
  if (s.stance === 'ranged' && await phone.pad('swap')) { await delay(310); return; }
  if (await phone.tap('.sd-ui .w-prompt[data-action="alt"]', 'Hook', 100)) {
    phone.log('hook-singer', { position: [s.x, s.y, s.z] });
    await delay(320);
    return;
  }
  await delay(160);
}

async function plantCaller(s) {
  if (await phone.tap('.sd-ui .w-prompt[data-action="interact"]', 'Caller', 1080)) {
    phone.log('caller', { position: [s.x, s.y, s.z] });
    await delay(400);
    return true;
  }
  const sand = await phone.page.eval(`(() => {
    const {x,z} = G.motor.pos;
    for (let d = 2; d <= 22; d += 2) for (let i = 0; i < 12; i++) {
      const angle = i * Math.PI / 6;
      const point = {x: x + Math.sin(angle) * d, z: z + Math.cos(angle) * d};
      if (G.terrain.isLooseSand(point.x, point.z) && G.singer.canCallAt?.(point.x, point.z) !== false && G.routes.walk(G.motor.pos, point).length) return point;
    }
    return null;
  })()`);
  if (!sand) { await delay(230); return false; }
  await drive(s, sand, 455);
  return true;
}

async function rideSinger(s) {
  const next = s.route?.next ?? s.pin;
  if (!next) { await delay(250); return; }
  const bearing = wrapped(direction(s, next) - s.cam);
  const distance = dist(s, next);
  if (!singerDived && distance > 26 && s.pads.slide && Date.now() - lastDive > 3800) {
    lastDive = Date.now();
    await phone.walk(-Math.sin(bearing), Math.cos(bearing), 275, 'slide');
    const after = await read();
    singerDived = after.singerDiving;
    if (singerDived) phone.log('singer-dive', { layout: s.layout, position: [after.x, after.y, after.z] });
    return;
  }
  if (!singerSurged && distance > 34 && !s.singerDiving && s.pads.dash && Date.now() - lastSurge > 2100) {
    lastSurge = Date.now();
    const after = await phone.walk(-Math.sin(bearing), Math.cos(bearing), 390, 'dash', read);
    singerSurged = after.singerSurging;
    if (singerSurged) phone.log('singer-surge', { layout: s.layout, position: [after.x, after.y, after.z] });
    return;
  }
  await phone.walk(-Math.sin(bearing), Math.cos(bearing), Math.min(720, Math.max(165, distance * 23)), distance > 40 ? 'dash' : '');
}

async function surf(s) {
  const first = s.requirement?.kind === 'event';
  const next = first ? { x: -138, z: 124 } : s.route?.next ?? s.pin;
  if (!next) { await delay(240); return; }
  await drive(s, next, 420, 'slide');
}

async function climbRazor(s) {
  if (razorStation === 0 && shoulderAround === -1 && s.x > -152 && s.z > 73 && s.y < -4) shoulderAround = 0;
  if (shoulderAround >= 0 && shoulderAround < SHOULDER_AROUND.length) {
    const edge = SHOULDER_AROUND[shoulderAround];
    if (dist(s, edge) > 1.25) { await drive(s, edge, 455, shoulderAround === 1 ? 'jump' : ''); return; }
    shoulderAround++;
    routeAdvances++;
  }
  while (razorStation > 0 && s.z < RAZOR_STOPS[razorStation - 1].z - 6) razorStation--;
  while (razorStation < RAZOR_STOPS.length - 1 && dist(s, RAZOR_STOPS[razorStation]) < 1.15) {
    phone.log('razor-station', { station: razorStation, position: [s.x, s.y, s.z] });
    razorStation++;
    routeAdvances++;
  }
  const next = RAZOR_STOPS[razorStation];
  const delta = wrapped(direction(s, next) - s.cam);
  const length = dist(s, next);
  if (razorStation >= 3 && Math.abs(delta) > .18) {
    if (await phone.look(delta * .92, -.12 - s.pitch, s.touch)) return;
  }
  const pressure = length < 2.6 ? .69 : 1;
  const sprint = razorStation >= 3 && distanceFromTrail(s) < 1.3 && length > 3;
  await phone.walk(-Math.sin(delta) * pressure, Math.cos(delta) * pressure, Math.max(110, Math.min(690, length * 115)), sprint ? 'dash' : '');
}

function distanceFromTrail(s) {
  const last = RAZOR_STOPS[Math.max(0, razorStation - 1)];
  const next = RAZOR_STOPS[razorStation];
  const dx = next.x - last.x, dz = next.z - last.z;
  return Math.abs((s.x - last.x) * dz - (s.z - last.z) * dx) / (Math.hypot(dx, dz) || 1);
}

async function aim(s, target, tolerance) {
  const error = aimError(s, target);
  if (!error) return false;
  if (Math.hypot(error.yaw, error.pitch) <= tolerance) return true;
  await phone.look(error.yaw, error.pitch, s.touch);
  return false;
}

function aimError(s, target) {
  if (!s.aimOrigin || !s.aimDir) return null;
  const origin = s.aimOrigin;
  const ray = s.aimDir;
  const yaw = wrapped(direction(origin, target) - Math.atan2(-ray.x, -ray.z));
  const pitch = Math.atan2(target.y - origin.y, dist(origin, target)) - Math.asin(Math.max(-1, Math.min(1, ray.y)));
  return { yaw, pitch };
}

async function castLash(s) {
  if (Date.now() - lastUse < 790 || /grapple|whip/i.test(s.action ?? '')) { await delay(180); return; }
  if (!await phone.pad('alt', 100)) throw new Error('The Lash pad is unavailable while a grip is selected.');
  lastUse = Date.now();
  phone.log('lash', { step: s.step, grip: s.grip, label: s.lashHint, position: [s.x, s.y, s.z] });
  await delay(390);
  if (options['lash-receipt']) {
    const attached = await read();
    if (attached.mode === 'grapple') {
      phone.log('lash-attached', attached);
      await phone.screenshot(`lash-attached-${attached.step}-${attached.x.toFixed(1)}`);
    }
  }
  return true;
}

async function catchLoad(s) {
  if (options['lash-receipt']) {
    const phase = s.grip?.id === 'nettle_load' ? 'aligned' : dist(s, s.load) > 5 ? 'approach' : 'finding-loop';
    if (!loadFrames.has(phase)) {
      loadFrames.add(phase);
      // Give the ordinary HUD one tracker tick before photographing the native action.
      await delay(260);
      const evidence = await phone.page.eval(`(() => {
        const label = document.querySelector('.w-tracker .track-line');
        return {choice:G.combat.lash.choice?.anchor?.id ?? null, yaw:G.cam.yaw, pitch:G.cam.pitch,
          track:label?.textContent, textSize:label&&getComputedStyle(label).fontSize,
          worldMark:document.querySelector('.w-grap.on')?.innerText ?? null,
          pad:document.querySelector('.b-alt')?.getAttribute('aria-label'),
          seesAction:document.querySelector('.b-alt')?.classList.contains('lesson-ready')};
      })()`);
      phone.log('lash-lesson', { phase, ...evidence });
      await phone.screenshot(`load-${phase}`);
    }
  }
  if (s.grip?.id === 'nettle_load') { await castLash(s); return; }
  if (dist(s, s.load) > 5) { await drive(s, s.route?.next ?? s.load); return; }
  if (await aim(s, s.load, .07)) await delay(170);
}

async function climbWatch(s) {
  const rim = { x: -36, z: -14 };
  if (s.y >= 13 && s.grounded) { await drive(s, rim, 270); return; }
  if (s.mode === 'grapple' || /grapple/i.test(s.action ?? '')) { await delay(280); return; }
  if (s.grip?.kind === 'lip' && dist(s.grip, rim) < 15) { await castLash(s); return; }
  const lip = s.grips.find((p) => p.src === 'lastwater_rock');
  if (lip && lip.d < 12.8) {
    if (await aim(s, lip, .12)) await drive(s, lip, 210);
    return;
  }
  await drive(s, lip ?? s.route?.next ?? { x: -34, z: 4 });
}

async function practice(s) {
  const flying = /^shoot/i.test(s.objective);
  const target = s.targets.find((t) => t.flying === flying);
  if (!target) { await delay(190); return; }
  if (target.d > (flying ? 18 : 2.4)) {
    const next = s.route?.next;
    await drive(s, next && dist(next, s) > 3.6 ? next : target, 385);
    return;
  }
  if (flying && s.stance !== 'ranged' || !flying && s.stance === 'ranged') {
    if (!await phone.pad('swap')) throw new Error('Swap is unavailable at the practice yard.');
    await delay(410);
    return;
  }
  if (flying && !s.ads) {
    if (!await phone.pad('alt')) throw new Error('The ranged Aim pad is unavailable.');
    await delay(300);
    return;
  }
  if (!await aim(s, target, flying ? .055 : .3)) return;
  if (!await phone.pad('attack', flying ? 1050 : 90)) throw new Error('Strike or Draw is unavailable at the practice yard.');
  phone.log('practice-shot', { target: target.id, flying, distance: target.d, layout: s.layout });
  await delay(flying ? 475 : 260);
}

// The landing under the Choir door is fourteen metres above the tiles.
// Follow the long stair before trying to close with someone on its other side.
async function turnLoftStair(s, target) {
  const onStair = p => p.z < 151.15;
  if (onStair(s) === onStair(target) || Math.abs(s.y - target.y) < 1.65) return false;
  const corner = { x: 70.55, z: onStair(s) ? 149.22 : 152.55 };
  if (s.x > 69.45) corner.z = onStair(target) ? 149.22 : 152.55;
  await drive(s, corner, dist(s, corner) > 4 ? 420 : 215);
  return true;
}

async function fight(s, enemy) {
  const shot = s.stance === 'ranged' || enemy.tag === 'ms03_guard' && enemy.y < s.y - 3.6 || enemy.codes.includes('kite') && enemy.y > s.y + 2.2;
  if (enemy.d < 27 && s.grounded && shot && (enemy.d > 8 || enemy.codes.includes('kite'))) {
    await rangedFight(s, enemy);
    return;
  }
  if (s.stance === 'ranged' && s.grounded && await phone.pad('swap')) { await delay(275); return; }
  const warning = s.warnings.find((w) => w.d < 5 && w.remaining < .3);
  if (warning && Date.now() - lastDodge > 1070) {
    lastDodge = Date.now();
    const angle = wrapped(direction(s, warning) - s.cam);
    const side = enemy.id % 2 ? 1 : -1;
    await phone.walk(Math.cos(angle) * side, Math.sin(angle) * side, 180, 'dash');
    return;
  }
  const bearing = wrapped(direction(s, enemy) - s.cam);
  if (s.lock !== enemy.id && Math.abs(bearing) > .34 && enemy.d > 2.55) {
    await phone.look(bearing, -.26 - s.pitch, s.touch);
    return;
  }
  if (!s.lock && enemy.draw.visible && enemy.d < 9 && s.inCombat) {
    const { x, y } = enemy.draw;
    if (await phone.page.eval(`!!document.elementFromPoint(${x}, ${y})?.closest('[data-touch="look"]')`)) {
      await phone.press({ x, y }, 48);
      await delay(85);
    }
  }
  if (enemy.d > 2.55) { await drive(s, enemy, 220); return; }
  if (s.skillReady && Date.now() - lastSkill > 1800 && await phone.pad('skill1')) {
    lastSkill = Date.now();
    await delay(255);
    return;
  }
  if (Date.now() - lastStrike > 350 && await phone.pad('attack', 93)) {
    lastStrike = Date.now();
    phone.log('combat-strike', { target: enemy.name, distance: enemy.d, hp: enemy.hp });
    await delay(135);
  } else await delay(110);
}

async function rangedFight(s, enemy) {
  if (s.stance !== 'ranged') {
    if (!await phone.pad('swap')) throw new Error('The ranged weapon cannot be drawn.');
    await delay(320);
    return;
  }
  if (!s.ads) { await phone.pad('alt'); await delay(240); return; }
  const tolerance = enemy.codes.includes('golem') ? Math.min(.12, .047 + .55 / enemy.d) : .049;
  if (!await aim(s, enemy.aimPoint ?? enemy, tolerance)) return;
  if (enemy.tag === 'uc_loft' && enemy.y > s.y+5) {
    const shot = await followDraw(enemy.id,true);
    phone.log('loft-draw', { angle:shot?.angle, charge:shot?.charge, hp:enemy.hp });
  } else if (!await phone.pad('attack', 1080)) throw new Error('The ranged attack pad is unavailable.');
  phone.log('combat-shot', { target: enemy.name, position: [s.x, s.y, s.z] });
  await delay(370);
}

async function drive(s, next, budget = 455, pad = '') {
  const d = dist(next, s);
  const turn = wrapped(direction(s, next) - s.cam);
  const moved = prevMotion ? dist(s, prevMotion) : 2;
  stopped = moved > .16 ? 0 : stopped + 1;
  prevMotion = { x: s.x, z: s.z };
  if (stopped > 3 && Date.now() - lastRecovery > 1350 && !vehicle(s)) {
    lastRecovery = Date.now();
    await phone.walk((stopped % 2 ? 1 : -1) * .57, .83, 390, 'jump');
    phone.log('blocked-step', { step: s.step, x: s.x, y: s.y, z: s.z, next });
    return;
  }
  if (Math.abs(turn) > .42 && await phone.look(turn * .9, -.14 - s.pitch, s.touch)) return;
  const pressure = d < 2.6 ? .64 : 1;
  await phone.walk(-Math.sin(turn) * pressure, Math.cos(turn) * pressure, Math.max(135, Math.min(budget, d * 185)), pad);
}

async function restAt(id) {
  const observeRest = `(() => {
    const p = G.interact.get(${JSON.stringify(id)});
    if (!p || !['campfire','bed','rest'].includes(p.kind)) return null;
    const pin = { x:p.x, y:p.gy, z:p.z, near:p.radius, name:p.prompt };
    return { pin, next:G.routes?.routeTo(pin)?.next ?? pin };
  })()`;
  const finish = Date.now() + 88000;
  while (Date.now() < finish && !interrupted) {
    const s = await read();
    const rest = await phone.page.eval(observeRest, 5000);
    if (!rest) throw new Error(`The rest point ${id} is unavailable.`);
    if (s.panel) { await modal(s); continue; }
    if (await drinkIfNeeded(s)) continue;
    const distance = dist(s, rest.pin);
    const at = s.nearby.find((e) => e.id === id);
    if (at) {
      const direct = s.prompt?.id === id;
      if (!await phone.pad('interact', direct ? 65 : 460)) {
        if (s.lock) await phone.pad('lock');
        await delay(330);
        continue;
      }
      if (!direct && !await phone.act('context-use', at.prompt)) throw new Error('The Nearby choices did not expose the rest point.');
      await delay(350);
      const saved = await read();
      if (saved.checkpoint && dist(saved.checkpoint, rest.pin) < 2.7) {
        phone.log('checkpoint', { id, position: saved.checkpoint, quest: saved.quest, step: saved.step });
        await phone.screenshot(`rest-${id}`);
        console.log('Rested at', at.prompt);
        return;
      }
    }
    await drive(s, rest.next, distance > 14 ? 690 : 420, distance > 14 ? 'dash' : '');
  }
  throw new Error(`No completed rest at ${id}.`);
}
