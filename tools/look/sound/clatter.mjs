import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from '../touch/phone.mjs';
import { installOutputTap, startMix, stopMix } from './record.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  save: { type: 'string' },
  out: { type: 'string', default: 'shots/sound-clatter' },
  session: { type: 'string', default: 'dunes-sound-clatter' },
  seconds: { type: 'string', default: '150' },
} });
if (!values.save) throw Error('Supply the earned Erg rest checkpoint using --save.');
const directory = resolve(values.out);
const source = readFileSync(values.save, 'utf8');
const url = new URL(values.url);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const page = phone.page;
const read = `(() => {
  const p=G.motor.pos, a=G.cam.aimOrigin, ray=G.cam.aimDir;
  const e=G.actors.list.find(entry=>entry.name==='Old Clatter' && entry.alive);
  const point=v=>v&&({x:v.x,y:v.y,z:v.z});
  const home=e ? point(e.home) : {x:-205,z:130};
  const aim=e&&point(e.aimPoint(p.clone()));
  const weak=e&&point(e.weak?.center);
  const target=e&&p.clone().set(e.pos.x,e.pos.y+1.25,e.pos.z).project(G.camera);
  return {x:p.x,y:p.y,z:p.z,panel:G.ui.panel,hp:G.rpg.hp,water:G.rpg.waterskin.charges,cam:G.cam.yaw,a:point(a),ray:point(ray),
    sensitivity:G.input.settings.touchSensitivity*G.input.lookScale,home, mode:G.motor.state, grounded:G.motor.grounded,
    distance:e&&Math.hypot(e.pos.x-p.x,e.pos.z-p.z), enemy:e&&{name:e.name,position:point(e.pos),hp:e.hp,
      notes:e.bs.broken,attack:e.atk?.id,stage:e.atkPh,time:e.atkT,mode:e.mode,id:e.id},
    aim,weak,lock:G.combat.lockTarget?.id,
    pixels:target&&target.z<1&&{x:(target.x+1)*innerWidth/2,y:(1-target.y)*innerHeight/2},
    lash:G.combat.lashHint, skill:G.rpg.skillReady('whirling_dervish'),ready:G.input.gameplayEnabled,
    near:G.actors.list.filter(actor=>actor!==e&&actor.alive&&actor.faction==='hostile')
      .filter(actor=>Math.hypot(actor.pos.x-p.x,actor.pos.z-p.z)<6).length,
    next:G.routes.routeTo({x:home.x,z:home.z,name:'Old Clatter'})?.next
  };
})()`;
let recording = false, earned = false, lastAction = -Infinity, lastJump = -Infinity;

const direction = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function move(state, to, ms, pad) {
  const difference = wrapped(direction(state, to) - state.cam);
  await phone.walk(-Math.sin(difference), Math.cos(difference), ms, pad);
}

async function aimAt(state, target) {
  const yaw = wrapped(direction(state.a, target) - Math.atan2(-state.ray.x, -state.ray.z));
  const pitch = Math.atan2(target.y - state.a.y, distance(state.a, target)) - Math.asin(state.ray.y);
  if (Math.hypot(yaw, pitch) < .105) return false;
  return phone.look(yaw, pitch, state.sensitivity);
}

try {
  await phone.rotate('landscape');
  await page.open(new URL('signal/OFL.txt', url).href);
  await page.eval(`localStorage.setItem("signal-dunes.save.v2", ${JSON.stringify(source)})`);
  await page.initScript(installOutputTap);
  await phone.open(url.href);
  if (!await phone.act('continue')) throw Error('The exact Erg rest could not Continue.');
  await phone.waitFor('G.input.gameplayEnabled && G.audio.unlocked');
  await startMix(page);
  recording = true;
  const until = Date.now() + Number(values.seconds) * 1000;
  let samples = 0;
  while (Date.now() < until) {
    const s = await page.eval(read);
    const { enemy } = s;
    if (!(samples++ % 12)) phone.log('look', s);
    if (enemy?.notes || await page.eval('__mixProof.events.some(e => e.type === "voice" && e.id === "clatter_shell_break")')) {
      earned = true;
      await phone.screenshot('old-clatter-fracture');
      await delay(2100);
      break;
    }
    if (s.panel) {
      if (s.panel === 'death') await phone.act('rise');
      else if (s.panel === 'pause') await phone.act('close', 'Resume');
      else await phone.act('close');
      await delay(190);
      continue;
    }
    if (s.hp < 106 && s.water && Date.now() - lastAction > 850) {
      await phone.pad('heal');
      lastAction = Date.now();
      continue;
    }
    if (!enemy || s.distance > 17) {
      const next = s.next && distance(s, s.next) > 3 ? s.next : s.home;
      await move(s, next, s.near ? 550 : 640, 'dash');
      continue;
    }
    if (s.mode === 'grapple') { await delay(110); continue; }
    if (enemy.stage === 1 && enemy.attack === 'shell_cut') {
      // Keep the line until the direction is committed, then jump across the active cut.
      if (enemy.time > 1.01 && Date.now() - lastJump > 850) {
        await phone.pad('jump', 73);
        lastJump = Date.now();
      } else if (s.lock !== enemy.id && s.aim) {
        await aimAt(s, s.aim);
        if (s.pixels && s.pixels.x > phone.w * .15 && s.pixels.x < phone.w * .82 && s.pixels.y > 60 && s.pixels.y < phone.h * .72) {
          await phone.press(s.pixels, 50);
        }
      } else await delay(45);
      continue;
    }
    if (enemy.stage === 2) {
      if (Date.now() - lastJump > 850 && s.grounded) {
        await phone.pad('jump', 65);
        lastJump = Date.now();
      } else await delay(40);
      continue;
    }
    if (enemy.stage === 3 || enemy.mode === 'react') {
      if (/Shell seam|Caught claw/i.test(s.lash) && Date.now() - lastAction > 1000 && s.distance > 2.2) {
        await phone.pad('alt', 70);
        lastAction = Date.now();
        continue;
      }
      if (s.weak && s.distance > 2.8 && await aimAt(s, s.weak)) continue;
      if (s.distance > 2.6) await move(s, enemy.position, 245);
      else if (Date.now() - lastAction > 360) {
        await phone.pad('attack', 94);
        lastAction = Date.now();
      } else await delay(50);
      continue;
    }
    if (s.distance > 9.5) await move(s, enemy.position, 370);
    else if (enemy.stage === 1 && enemy.time > .55) {
      const away = { x: s.x * 2 - enemy.position.x, z: s.z * 2 - enemy.position.z };
      await move(s, away, 320, 'dash');
    } else if (s.distance < 3.5 && Date.now() - lastAction > 380) {
      await phone.pad('attack', 100);
      lastAction = Date.now();
    } else if (s.aim && s.lock !== enemy.id) await aimAt(s, s.aim) || await delay(100);
    else await delay(70);
  }
  if (!earned) throw Error('The real hunt did not reach a fracture within this run.');
  if (readFileSync(values.save, 'utf8') !== source) throw Error('The input checkpoint was modified.');
  console.log('Reached the live shell fracture.');
} finally {
  try {
    if (recording) {
      const { file, trace } = await stopMix(page);
      writeFileSync(resolve(directory, 'mix.webm'), file);
      writeFileSync(resolve(directory, 'mix.json'), JSON.stringify({ ...trace, earned, exceptions: phone.audioWarnings }, null, 2));
    }
  } finally {
    await phone.release().catch(() => {});
    page.close();
    await closeSession(values.session);
  }
}
