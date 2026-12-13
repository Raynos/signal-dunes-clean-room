import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { Phone, delay, wrapped } from './phone.mjs';
import { observeScript } from './observe.mjs';

const { values: options } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/touch-journey' },
  session: { type: 'string', default: 'signal-dunes-touch-journey' },
  orientation: { type: 'string', default: 'portrait' },
  seconds: { type: 'string', default: '210' },
  until: { type: 'string', default: 'warden' },
  rest: { type: 'string' },
  fresh: { type: 'boolean', default: false },
  reload: { type: 'boolean', default: false },
  verifyMenus: { type: 'boolean', default: false },
} });
if (!['portrait', 'landscape'].includes(options.orientation)) throw Error('Choose portrait or landscape.');
const directory = resolve(options.out);
const phone = await Phone.attach({ session: options.session, directory, profile: resolve(directory, 'profile') });
const read = () => phone.page.eval(observeScript, 5000);
const vehicle = (s) => s.rider || s.mode === 'external';
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const direction = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const TALK = { imra: 'npc_imra', warden: 'npc_rahe', nettle: 'npc_nettle', brask: 'npc_brask', practice: 'npc_brask', archivist: 'npc_onnoway', camel: 'npc_hask' };
let lastRecovery = 0;
let lastStrike = 0;
let lastDodge = 0;
let lastHeal = 0;
let lastUse = 0;
let prevMotion = null;
let stopped = 0;
let lastRecord = 0;
let lastProgress = '';
let warned = false;
let interrupted = false;
process.on('SIGINT', () => { interrupted = true; });

try {
  await phone.rotate(options.orientation);
  if (options.reload) await phone.page.open(options.url);
  await phone.open(options.url);
  await enter();
  if (options.verifyMenus) await menus();
  const begin = Date.now();
  let pending = '';
  let progressAt = Date.now();
  let bestDistance = Infinity;
  let reached = false;
  while (!interrupted && Date.now() - begin < Number(options.seconds) * 1000) {
    const s = await read();
    if (!s) throw new Error('The live page stopped providing state.');
    if (s.panel === 'ending' || s.step === options.until || s.quest === options.until) {
      phone.log('goal', { quest: s.quest, step: s.step, panel: s.panel, x: s.x, y: s.y, z: s.z });
      await phone.screenshot(`reached-${s.step ?? s.panel}`);
      console.log('Reached', s.quest ?? 'final record', s.step ?? s.panel);
      if (options.rest) await restAt(options.rest);
      reached = true;
      break;
    }
    const stage = [s.quest, s.step, s.objective, s.panel, s.level, s.area, s.boss?.phase].join('/');
    const progress = [s.quest, s.step, s.objective, s.boss?.phase].join('/');
    if (progress !== pending) {
      pending = progress;
      progressAt = Date.now();
      bestDistance = Infinity;
    }
    if (s.route && s.route.distance < bestDistance - 4.5) {
      bestDistance = s.route.distance;
      progressAt = Date.now();
    }
    if (stage !== lastProgress || Date.now() - lastRecord > 9000) {
      console.log(s.step ?? s.panel, Math.round(s.hp), [s.x, s.y, s.z].map((v) => v.toFixed(1)).join(','), s.objective ?? '', s.prompt?.text ?? '');
      phone.log('state', s);
      lastRecord = Date.now();
      if (stage !== lastProgress) await phone.screenshot(`step-${String(Math.round((Date.now() - begin) / 1000)).padStart(4, '0')}-${s.step ?? s.panel}`);
      lastProgress = stage;
    }
    if (Date.now() - progressAt > 52000) throw new Error(`No quest progress across 52 seconds at ${s.step}: ${s.objective ?? ''}.`);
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
    await phone.release();
    const s = await read().catch(() => null);
    if (s && !s.panel && s.hp > 0) await phone.pad('pause').catch(() => false);
    phone.log('finish', { state: s, blocked: warned, exceptions: phone.audioWarnings });
  } finally { phone.page.close(); }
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
  await phone.act('close');
  await phone.waitFor('G.ui.panel === null && G.input.gameplayEnabled');
  await phone.rotate(options.orientation);
}

async function modal(s) {
  if (s.panel === 'dialog') {
    if (s.choices.length) {
      const initial = s.choices.find(({ label }) => /lastwater|waterskin|\byes\b|accept|watch-post|I will|I’m ready|I'll|I’ll/i.test(label) && !/leave|farewell/i.test(label));
      const exit = s.choices.find(({ label }) => /farewell|goodbye|\bleave\b|ride well/i.test(label));
      const answer = initial ?? exit ?? s.choices[0];
      if (await phone.tap(`.scr.on [data-act="dlg-choice"][data-arg="${answer.arg}"]`)) { await delay(200); return; }
    }
    await phone.act('dlg-next');
    await delay(280);
    return;
  }
  if (s.panel === 'death') {
    phone.log('death', { quest: s.quest, step: s.step, position: [s.x, s.y, s.z] });
    await phone.screenshot(`death-${s.step}`);
    if (!await phone.act('rise')) throw new Error('The checkpoint button is unavailable.');
    await delay(1050);
    return;
  }
  if (s.panel === 'pause') await phone.act('close', 'Resume');
  else await phone.act('close');
  await delay(165);
}

async function step(s) {
  if (s.mode === 'dead') { await delay(360); return; }
  if (s.water > 0 && s.hp < s.maxHp * .46 && Date.now() - lastHeal > 3700 && await phone.pad('heal')) {
    lastHeal = Date.now();
    await delay(410);
    return;
  }
  const fighting = s.enemy.find((e) => s.step === 'wreck' ? e.tag === 'ms01_skitters' : e.d < 8 && s.inCombat);
  if (fighting) { await fight(s, fighting); return; }
  if (s.step === 'load' && s.load) { await catchLoad(s); return; }
  if (s.step === 'rock') { await climbWatch(s); return; }
  if (s.step === 'practice' && s.targets.length && /^(hit|shoot)/i.test(s.objective)) { await practice(s); return; }
  const objective = s.pin?.label || s.objective || '';
  const expectedTalk = /^(speak|talk)/i.test(objective) ? TALK[s.step] ?? '' : '';
  const prompt = s.prompt;
  const needPress = objective && (/^(talk|speak|take|interact|fit|use|place|read|play|strike|open|climb down|approach|hand|set|touch)/i.test(objective) || expectedTalk);
  if (needPress && prompt && (prompt.id === expectedTalk || objective.includes('skin') && prompt.id === 'wreck_watercart' || s.pin && dist(s.pin, s) < 3.25)) {
    if (Date.now() - lastUse > 750 && await phone.pad('interact')) { lastUse = Date.now(); await delay(260); return; }
  }
  const next = s.route?.next ?? s.pin;
  if (next && dist(next, s) > .77) {
    await drive(s, next, 455, /^Take the sand chute|^Follow the chute/.test(next.name) && s.y < 13.8 ? 'slide' : '');
  } else {
    await delay(290);
  }
}

async function aim(s, target, tolerance) {
  if (!s.aimOrigin || !s.aimDir) return false;
  const origin = s.aimOrigin;
  const ray = s.aimDir;
  const yaw = wrapped(direction(origin, target) - Math.atan2(-ray.x, -ray.z));
  const pitch = Math.atan2(target.y - origin.y, dist(origin, target)) - Math.asin(ray.y);
  if (Math.hypot(yaw, pitch) <= tolerance) return true;
  await phone.look(yaw, pitch, s.touch);
  return false;
}

async function castLash(s) {
  if (Date.now() - lastUse < 790 || /grapple|whip/i.test(s.action ?? '')) { await delay(180); return; }
  if (!await phone.pad('alt', 100)) throw new Error('The Lash pad is unavailable at a lash lesson.');
  lastUse = Date.now();
  phone.log('lash', { step: s.step, grip: s.grip, label: s.lashHint, position: [s.x, s.y, s.z] });
  await delay(390);
}

async function catchLoad(s) {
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

async function fight(s, enemy) {
  const bearing = wrapped(direction(s, enemy) - s.cam);
  if (Math.abs(bearing) > .30) {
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
  const warning = s.warnings.find((w) => w.d < 4.5 && w.remaining < .19);
  if (warning && Date.now() - lastDodge > 1150) {
    lastDodge = Date.now();
    await phone.walk((enemy.id % 2 ? 1 : -1) * .82, .24, 200, 'dash');
    return;
  }
  if (enemy.d > 2.15) { await drive(s, enemy, 220); return; }
  if (Date.now() - lastStrike > 350 && await phone.pad('attack', 93)) {
    lastStrike = Date.now();
    await delay(135);
  } else await delay(110);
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
    const pin = { x:p.x, y:p.gy, z:p.z, name:p.prompt };
    return { pin, next:G.routes?.routeTo(pin)?.next ?? pin };
  })()`;
  const finish = Date.now() + 88000;
  while (Date.now() < finish && !interrupted) {
    const s = await read();
    const rest = await phone.page.eval(observeRest, 5000);
    if (!rest) throw new Error(`The rest point ${id} is unavailable.`);
    if (s.panel) { await modal(s); continue; }
    if (s.enemy.find((e) => e.d < 7 && s.inCombat)) { await fight(s, s.enemy[0]); continue; }
    const at = s.nearby.find((e) => e.id === id);
    if (at) {
      const direct = s.prompt?.id === id;
      if (!await phone.pad('interact', direct ? 65 : 460)) throw new Error('The rest interaction button was unavailable.');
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
    await drive(s, rest.next);
  }
  throw new Error(`No completed rest at ${id}.`);
}
