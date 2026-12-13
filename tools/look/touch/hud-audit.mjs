import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { hudMeasureScript, hudSightScript } from './hud-measure.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  save: { type: 'string' },
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/touch-hud-audit' },
  session: { type: 'string', default: 'dunes-touch-hud-audit' },
  fights: { type: 'string', default: 'rusk,cantor,uzur' },
  hands: { type: 'string', default: 'right,left' },
  samples: { type: 'string', default: '12' },
  'control-size': { type: 'string', default: 'large' },
  sight: { type: 'boolean' },
  'prove-arm': { type: 'boolean' },
  'prove-hook': { type: 'boolean' },
  'skill-tray': { type: 'boolean' },
  'exercise-skills': { type: 'boolean' },
  'record-burst': { type: 'boolean' },
  sizes: { type: 'string' },
  'safe-area': { type: 'boolean' },
  strict: { type: 'boolean' },
} });
if (!values.save) throw Error('Supply a copy of the completed journey save for the isolated review profile.');
const saved = readFileSync(values.save, 'utf8');
const archive = JSON.parse(saved).sections;
if (!archive?.journey?.completed || !archive.story?.flags?.game_complete) throw Error('The journey must already be completed.');
const directory = resolve(values.out);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const views = [
  ['portrait', [402, 874]], ['landscape', [874, 402]],
  ['portrait', [360, 740]], ['landscape', [640, 360]],
].filter(([, size]) => !values.sizes || values.sizes.split(',').includes(size.join('x')));
if (!views.length) throw Error('Select at least one audited viewport.');
const names = { rusk: 'Captain Rusk', cantor: 'The Cantor', uzur: 'Uzur-Tor' };
const results = [];
let recoveredBurst;
const samples = Number(values.samples);
if (!Number.isInteger(samples) || samples < 1) throw Error('Samples must be a positive integer.');
const controlSizes = { small: .85, normal: 1, large: 1.2 };
if (!Object.hasOwn(controlSizes, values['control-size'])) throw Error('Choose small, normal or large controls.');
const controlScale = controlSizes[values['control-size']];

try {
  if (values['record-burst']) {
    await phone.page.initScript(`(() => {
      const create = AudioContext.prototype.createDynamicsCompressor;
      AudioContext.prototype.createDynamicsCompressor = function() {
        const node = create.call(this);
        window.hudAuditLimiter = node;
        window.hudAuditStream ??= this.createMediaStreamDestination();
        return node;
      };
    })()`);
  }
  await phone.rotate('portrait');
  await phone.page.open(new URL('signal/OFL.txt', values.url).href);
  await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(saved)})`);
  await continueJourney();
  recoveredBurst = await phone.page.eval(`({ armed:G.rpg.ultimateUnlocked, tier:G.rpg.spiresLit, radius:G.rpg.signalBurst.radius })`);
  if (values['exercise-skills'] && (!recoveredBurst.armed || recoveredBurst.tier !== 4 || recoveredBurst.radius !== 15)) {
    throw Error('The completed journey did not restore the fully voiced Signal Burst.');
  }
  for (const hand of values.hands.split(',')) {
    if (!['right', 'left'].includes(hand)) throw Error(`Unknown handedness ${hand}.`);
    await phone.rotate('portrait');
    if (values['safe-area']) await applySafeArea('portrait');
    await useLargeControls(hand === 'left');
    for (const fight of values.fights.split(',')) {
      if (!names[fight]) throw Error(`Unknown memory ${fight}.`);
      for (const [orientation, size] of views) {
        await phone.rotate(orientation, size);
        if (values['safe-area']) await applySafeArea(orientation);
        await enterMemory(fight);
        await phone.waitFor('G.ui.root.dataset.cine !== "1" && G.input.gameplayEnabled', 16000);
        const entry = { fight, hand, orientation, size, frames: [] };
        results.push(entry);
        if (values['prove-arm'] && fight === 'cantor') entry.arm = await proveCantorArm();
        if (values['prove-hook'] && fight === 'uzur') {
          await phone.waitFor(`(() => {
            const prompt = document.querySelector('.w-prompt.on.actionable[data-action="alt"]');
            return prompt?.innerText.includes('Hook the Singer') && Number(getComputedStyle(prompt).opacity) >= .2;
          })()`, 18000);
          const hud = await phone.page.eval(values.sight ? hudSightScript : hudMeasureScript);
          entry.frames.push(hud);
          entry.hook = await proveSingerHook(hud, hand, size);
        }
        if (values['skill-tray'] && await phone.pad('skill1')) {
          const tray = await phone.page.eval(hudMeasureScript);
          entry.tray = tray;
          await phone.screenshot(`skills-${fight}-${hand}-${size.join('x')}`);
          if (tray.rects.some(r => r.role === 'skill')) await phone.pad('skill1');
        }
        if (values['exercise-skills']) entry.skills = await exerciseSkills(hand, size);
        if (values['exercise-skills'] && values['skill-tray'] && await phone.pad('skill1')) {
          await phone.waitFor('document.querySelectorAll(".skill-tray:not([hidden]) button:disabled").length === 3');
          entry.cooldowns = await phone.page.eval(hudMeasureScript);
          await phone.screenshot(`skill-cooldowns-${fight}-${hand}-${size.join('x')}`);
          await phone.pad('skill1');
        }
        let best = -1;
        for (let sample = 0; sample < samples; sample++) {
          const hud = await phone.page.eval(values.sight ? hudSightScript : hudMeasureScript);
          if (!hud.memory || await phone.page.eval('G.ui.panel !== null')) break;
          entry.frames.push(hud);
          const important = hud.overlaps.filter(overlap => overlap.interactive).length + hud.outside.length + hud.undersize.length;
          const density = hud.rects.filter(r => ['boss','target','prompt','caption','warning','event'].includes(r.role)).length;
          const conflicts = hud.overlaps.length + hud.rects.filter(r => r.blocked > 0).length;
          const covered = hud.sight?.labels.filter(point => point.under.length).length ?? 0;
          const score = important * 6 + conflicts * 2 + covered * 3 + density;
          if (score > best) {
            best = score;
            await phone.screenshot(`${fight}-${hand}-${size.join('x')}`);
          }
          if (hud.hp < 240 && await phone.pad('heal')) { await delay(350); continue; }
          if (sample % 8 === 1 && await phone.pad('lock')) { await delay(220); continue; }
          if (sample % 8 === 2 && await phone.pad('swap')) { await delay(310); continue; }
          if (sample % 8 === 4 && hud.stance === 'ranged' && await phone.pad('alt')) { await delay(240); continue; }
          if (fight === 'uzur' && sample % 8 === 0 && sample < 16) await frameMountain();
          const side = (sample % 2 ? 1 : -1) * .77;
          const move = sample % 8;
          const pad = move === 3 ? 'dash' : move === 5 || move === 7 ? 'attack' : move === 6 ? 'jump' : '';
          const duration = pad === 'attack' && hud.stance === 'ranged' ? 1000 : 395;
          await phone.walk(sample < 3 ? 0 : side, sample < 3 ? 1 : .28, duration, pad);
        }
        console.log(fight, hand, size.join('x'), entry.frames.length, 'frames', 'peak', best);
        await leaveMemory();
        entry.returnHud = await phone.page.eval(hudMeasureScript);
        if (entry.returnHud.rects.some(r => r.role === 'event')) await phone.screenshot(`road-${fight}-${hand}-${size.join('x')}`);
      }
    }
  }
} finally {
  writeFileSync(resolve(directory, 'hud-audit.json'), JSON.stringify({ recoveredBurst, results, exceptions: phone.audioWarnings }, null, 2));
  await phone.release();
  phone.page.close();
  await closeSession(values.session);
}

if (values.strict) {
  const measured = results.flatMap(entry => [...entry.frames, entry.tray, entry.cooldowns, entry.returnHud].filter(Boolean));
  const failures = measured.filter(hud => hud.outside.length || hud.undersize.length ||
    hud.overlaps.length || hud.rects.some(control => control.blocked > 0));
  if (failures.length || phone.audioWarnings.length) {
    throw Error(`${failures.length} of ${measured.length} HUD samples failed, with ${phone.audioWarnings.length} runtime warnings. See the audit report.`);
  }
}

async function proveSingerHook(hud, hand, size) {
  const prompt = hud.rects.find(r => r.role === 'prompt' && r.name === 'Hook the Singer');
  if (!prompt) throw Error('The live catch disappeared before its bounds could be measured.');
  await phone.page.eval(`(() => {
    window.hudAuditSingerHook = null;
    const off = G.events.on('singer:hook', ({phase}) => {
      if (phase !== 'hooked') return;
      window.hudAuditSingerHook = phase;
      off();
    });
  })()`);
  const stem = `singer-hook-${hand}-${size.join('x')}`;
  await phone.screenshot(`${stem}-ready`);
  if (!await phone.tap('.w-prompt.on[data-action="alt"]', 'Hook the Singer')) {
    throw Error('The Singer catch left the live prompt before touch.');
  }
  await phone.waitFor(`window.hudAuditSingerHook === 'hooked' && G.singer.hasPlayer`, 2500);
  await phone.screenshot(`${stem}-caught`);
  return await phone.page.eval(`({ prompt:${JSON.stringify(prompt)}, event:window.hudAuditSingerHook, mode:G.singer.mode, hp:G.rpg.hp })`);
}

async function applySafeArea(orientation) {
  const insets = orientation === 'portrait' ? { '--sat':47, '--sar':0, '--sab':34, '--sal':0 }
    : { '--sat':0, '--sar':47, '--sab':21, '--sal':47 };
  await phone.page.eval(`(() => {
    const root=document.querySelector('.sd-ui');
    for (const [property,pixels] of Object.entries(${JSON.stringify(insets)})) root.style.setProperty(property,pixels+'px');
  })()`);
}

async function useLargeControls(left) {
  if (!await phone.pad('pause') || !await phone.act('tab', 'Settings') || !await phone.act('option-page', 'Accessibility')) throw Error('Accessibility settings unavailable.');
  await moveSlider('textScale', 1.3);
  if (await phone.page.eval('G.ui.settings.lefty') !== left) {
    if (!await phone.tap('.scr.on #opt-lefty')) throw Error('Handedness is unavailable.');
    await phone.waitFor(`G.ui.settings.lefty === ${left}`);
  }
  if (values['skill-tray'] && !await phone.page.eval('G.ui.settings.skillTapMenu')) {
    if (!await phone.tap('.scr.on #opt-skillTapMenu')) throw Error('The skill tray setting is unavailable.');
    await phone.waitFor('G.ui.settings.skillTapMenu');
  }
  if (!await phone.act('option-page', 'Controls')) throw Error('Control settings unavailable.');
  await moveSlider('controlScale', controlScale);
  if (!await phone.act('close')) throw Error('Could not return from Settings.');
}

async function exerciseSkills(hand, size) {
  const ids = await phone.page.eval(`[...G.rpg.skillsFor('melee').slice(0, 2).map(skill=>skill.id), 'signal_burst']`);
  const mode = values['skill-tray'] ? 'tray' : 'gesture';
  const proof = [];
  for (const [index, id] of ids.entries()) {
    const action = `skill${index + 1}`;
    await phone.waitFor('G.input.gameplayEnabled && !G.combat.action', 6000);
    if (!await phone.page.eval(`G.rpg.skillReady(${JSON.stringify(id)})`)) throw Error(`${id} entered the memory on cooldown.`);
    const record = index === 2 && values['record-burst'];
    if (record) await startRecordingBurst();
    const point = await phone.point('.sd-ui .b-skill1.on');
    if (!point) throw Error('Skill control unavailable.');
    if (values['skill-tray']) {
      await phone.press(point);
      if (!await phone.tap(`.skill-tray:not([hidden]) button[data-skill="${action}"]`)) throw Error(`Cannot tap ${id} in the skill tray.`);
    } else if (index === 0) await phone.press(point);
    else await phone.drag(point, (index === 1 ? 1 : -1) * (hand === 'left' ? 1 : -1) * 28, -36, 175);
    await phone.waitFor(`G.rpg.cooldownLeft(${JSON.stringify(id)}) > 0`, 2500);
    const live = await phone.page.eval(`({ action:G.combat.action?.id, remaining:G.rpg.cooldownLeft(${JSON.stringify(id)}) })`);
    if (index === 2) {
      await delay(625);
      await phone.screenshot(`signal-burst-${mode}-${hand}-${size.join('x')}`);
      live.sounds = await phone.page.eval(`(G.audio.voices ?? []).filter(voice=>voice.id.startsWith('signal_')).map(voice=>voice.id)`);
      if (record) await finishRecordingBurst(`signal-burst-${mode}-${hand}-${size.join('x')}`);
    }
    proof.push({ id, mode, ...live });
  }
  return proof;
}

async function startRecordingBurst() {
  await phone.page.eval(`(() => {
    const output = window.hudAuditStream;
    if (!output || !window.hudAuditLimiter) throw Error('The audio context has no live output.');
    window.hudAuditLimiter.connect(output);
    const rec = new MediaRecorder(output.stream);
    const chunks = [];
    rec.ondataavailable = event => chunks.push(event.data);
    window.hudAuditCapture = rec;
    window.hudAuditResult = new Promise(resolve => {
      rec.onstop = () => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(new Blob(chunks, {type:rec.mimeType}));
      };
    });
    rec.start();
  })()`);
}

async function finishRecordingBurst(name) {
  await delay(1550);
  const bytes = await phone.page.eval('window.hudAuditCapture.stop(); window.hudAuditResult', 5000);
  writeFileSync(resolve(directory, `${name}.webm`), Buffer.from(bytes, 'base64'));
}

async function moveSlider(id, expected) {
  if (await phone.page.eval(`G.ui.settings.${id} === ${expected}`)) return;
  const control = `.scr.on #opt-${id}`;
  for (let pass = 0; pass < 3 && !await phone.point(control); pass++) {
    const body = await phone.point('.scr.on .option-body');
    if (!body) throw Error('Settings scroll unavailable.');
    await phone.drag(body, 0, -170, 260);
  }
  const point = await phone.page.eval(`(() => {
    const slider = document.querySelector(${JSON.stringify(control)});
    const b = slider.getBoundingClientRect();
    const t = (${expected} - Number(slider.min)) / (Number(slider.max) - Number(slider.min));
    return { x: b.left + Math.max(2, Math.min(b.width - 2, b.width * t)), y: b.y + b.height / 2 };
  })()`);
  await phone.press(point);
  await phone.waitFor(`G.ui.settings.${id} === ${expected}`);
}

async function enterMemory(fight) {
  let end = Date.now() + 25_000;
  let resumed = false;
  while (Date.now() < end) {
    const s = await phone.page.eval(`(() => {const p=G.motor.pos, site=G.interact.get('onnoway_rubbing');
      const pin={ x:site.x,y:site.gy,z:site.z,near:site.radius,name:site.prompt };
      return { x:p.x,z:p.z,cam:G.cam.yaw, panel:G.ui.panel, memory:G.trials.current?.id, road:G.happenings.active?.id,
        next:G.routes.routeTo(pin)?.next??pin, prompt:G.interact.nearest?.id,
        alternatives:G.interact.alternatives().map(p=>p.id) }; })()`);
    if (s.memory === fight) return;
    if (s.road && !resumed) {
      const hud = await phone.page.eval(hudMeasureScript);
      if (hud.rects.some(r => r.role === 'event')) await phone.screenshot(`road-${s.road}-${hud.viewport.join('x')}`);
      phone.log('road-blocks-memory', { fight, road: s.road, hud });
      // Memories exclude active road events. A normal page reload returns to the last safe save.
      await continueJourney();
      resumed = true;
      end = Date.now() + 25_000;
    } else if (s.panel === 'dialog') {
      await phone.act('dlg-choice', names[fight]) || await phone.act('dlg-choice', 'Later.') || await phone.act('dlg-choice', 'Farewell.') || await phone.act('dlg-skip') || await phone.act('dlg-next');
      await delay(190);
    } else if (s.panel === 'context') {
      await phone.tap('.scr.on [data-act="context-use"][data-arg="onnoway_rubbing"]') || await phone.act('close');
      await delay(180);
    } else if (s.prompt === 'onnoway_rubbing' && await phone.tap('.sd-ui .w-prompt.on', 'Read Onnoway')) await delay(200);
    else if (s.alternatives.includes('onnoway_rubbing') && await phone.tap('.sd-ui .w-prompt.on[data-gesture="context"]', undefined, 540)) await delay(200);
    else {
      const turn = wrapped(Math.atan2(s.x - s.next.x, s.z - s.next.z) - s.cam);
      const distance = Math.hypot(s.x - s.next.x, s.z - s.next.z);
      await phone.walk(-Math.sin(turn), Math.cos(turn), Math.max(135, Math.min(430, distance * 160)));
    }
  }
  await phone.screenshot('memory-entry-blocker');
  throw Error(`Normal dialogue could not open ${fight}.`);
}

async function continueJourney() {
  await phone.page.open(values.url);
  await phone.waitFor('window.__ready && !document.querySelector("#arrival")', 50_000);
  if (!await phone.act('continue')) throw Error('The copied journey has no Continue.');
  await phone.waitFor('G.input.gameplayEnabled && G.story.has("game_complete")');
}

async function leaveMemory() {
  if (!await phone.page.eval('!!G.trials.current')) return;
  if (await phone.page.eval('G.ui.panel === "death"')) await phone.act('rise');
  else if (!await phone.pad('pause') || !await phone.act('leave-memory')) throw Error('Could not leave the active memory.');
  await phone.waitFor('!G.trials.current && G.input.gameplayEnabled');
}

async function frameMountain() {
  const wanted = await phone.page.eval(`(()=>{ const p=G.motor.pos,b=G.uzur.root,c=G.cam;
    return { yaw:Math.atan2(p.x-b.x,p.z-b.z)-c.yaw,
      pitch:Math.atan2(b.y+29-p.y,Math.hypot(b.x-p.x,b.z-p.z))-c.pitch,
      sensitivity:G.input.settings.touchSensitivity*G.input.lookScale }; })()`);
  await phone.look(wrapped(wanted.yaw), wanted.pitch, wanted.sensitivity);
}

/** Stage the saved second movement, then use only normal touch actions. */
async function proveCantorArm() {
  await phone.page.eval(`(() => {
    const c = G.dungeon.cantor;
    c.checkpointPhase = 2;
    c.reset();
    c.awaken();
    window.__offArmReceipt?.();
    window.__armEvents = [];
    window.__offArmReceipt = G.events.on('player:grapple', ({phase,x,y,z}) => window.__armEvents.push({phase,x,y,z}));
  })()`);
  await phone.waitFor('G.dungeon.cantor.state === "fight" && G.ui.root.dataset.cine !== "1" && G.input.gameplayEnabled', 18000);
  const read = () => phone.page.eval(`(() => {
    const c = G.dungeon.cantor, m = G.motor, cam = G.cam, combat = G.combat;
    const target = c.aimPoint(new G.THREE.Vector3()).project(G.camera);
    const x = (target.x + 1) * innerWidth / 2, y = (1 - target.y) * innerHeight / 2;
    const point = target.z >= -1 && target.z <= 1 && document.elementFromPoint(x, y)?.closest('[data-touch="look"]') ? {x,y} : null;
    return {
      point, distance: Math.hypot(c.pos.x-m.pos.x,c.pos.z-m.pos.z), position:m.pos.toArray(),
      heading: Math.atan2(m.pos.x-c.pos.x,m.pos.z-c.pos.z)-cam.yaw,
      touch: G.input.settings.touchSensitivity * G.input.lookScale, hint: combat.lashHint,
      locked: combat.lockTarget === c, stage: c.stage, progress:c.progress, hp:G.rpg.hp,
    };
  })()`);
  const end = Date.now() + 21000;
  let lock;
  while (Date.now() < end) {
    const s = await read();
    if (!s.locked) {
      if (s.point) {
        await phone.press(s.point);
        if ((await read()).locked) lock = s.point;
      } else await phone.look(wrapped(s.heading), 0, s.touch);
      await delay(120);
      continue;
    }
    if (s.hint === 'Free arm' && s.stage === 1 && s.progress > 1.22 && s.progress < 2.27) {
      await phone.screenshot('native-free-arm-before');
      if (!await phone.pad('alt', 75)) throw Error('The displayed Free arm has no Lash control.');
      await phone.waitFor('G.dungeon.cantor.score.swings === 1 && G.motor.state === "grapple"', 3200);
      await phone.screenshot('native-free-arm-flight');
      await phone.waitFor('G.dungeon.cantor.counter === "arm"', 3500);
      const after = await read();
      const events = await phone.page.eval('window.__offArmReceipt?.(), window.__armEvents');
      return { stagedMovement: 2, lock, before: s, after, events };
    }
    if (s.distance > 7) {
      const angle = wrapped(s.heading);
      await phone.walk(-Math.sin(angle), Math.cos(angle), 320);
    } else await delay(85);
  }
  throw Error('Native touch did not find the unattended arm in the live second movement.');
}
