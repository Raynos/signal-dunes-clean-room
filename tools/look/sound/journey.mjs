import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from '../touch/phone.mjs';
import { installOutputTap, startMix, stopMix } from './record.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  save: { type: 'string' },
  until: { type: 'string', default: 'report' },
  seconds: { type: 'string', default: '150' },
  tail: { type: 'string', default: '6' },
  out: { type: 'string', default: 'shots/sound-journey' },
  session: { type: 'string', default: 'dunes-sound-journey' },
  orientation: { type: 'string', default: 'portrait' },
  title: { type: 'boolean', default: false },
  'turn-tail': { type: 'boolean', default: false },
  'singer-camera': { type: 'boolean', default: false },
  forge: { type: 'boolean', default: false },
} });
if (!values.title && !values.save) throw Error('Supply an earned checkpoint with --save or record --title.');
const directory = resolve(values.out);
const url = new URL(values.url);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
let pilot, recording = false, result = null;
let failure;
let source;
try {
  await phone.rotate(values.orientation);
  if (values.save) {
    source = readFileSync(values.save, 'utf8');
    await phone.page.open(new URL('signal/OFL.txt', url).href);
    await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(source)})`);
  }
  await phone.page.initScript(installOutputTap);
  if (values['singer-camera']) await phone.page.initScript(`(${observeSingerCamera.toString()})()`);
  await phone.open(url.href);
  if (!await phone.page.eval('G.titleActive && !window.__mixProof.context')) throw Error('Audio started before the first gesture.');
  if (values.title) {
    await phone.press({ x: Math.round(phone.w * .85), y: Math.round(phone.h * .27) });
  } else {
    if (!await phone.act('continue')) throw Error('The earned checkpoint cannot Continue.');
    await phone.waitFor('!G.titleActive && G.input.gameplayEnabled');
  }
  await phone.waitFor('G.audio.unlocked && !!window.__mixProof.output');
  await startMix(phone.page);
  recording = true;
  if (values.title) {
    await delay(Number(values.seconds) * 1000);
  } else if (values.forge) {
    await listenAtForge();
  } else {
    pilot = spawn(process.execPath, ['tools/look/touch/journey.mjs', '--url', url.href,
      '--session', values.session, '--out', directory, '--orientation', values.orientation,
      '--seconds', values.seconds, '--until', values.until, '--leave-active'], { stdio: 'inherit' });
    result = await new Promise((done, fail) => {
      pilot.once('error', fail);
      pilot.once('exit', code => done(code));
    });
    if (result === 0 && values['turn-tail']) await turnDuringSpire();
    await delay(Number(values.tail) * 1000);
  }
  if (source && source !== readFileSync(values.save, 'utf8')) throw Error('The input checkpoint changed.');
  if (result !== null && result !== 0) throw Error('The native route stopped before its goal.');
} catch (error) {
  failure = String(error);
  throw error;
} finally {
  try {
    if (recording) {
      const { file, trace } = await stopMix(phone.page);
      writeFileSync(resolve(directory, 'mix.webm'), file);
      writeFileSync(resolve(directory, 'mix.json'), JSON.stringify({ ...trace, result, failure, exceptions: phone.audioWarnings }, null, 2));
    }
    if (values['singer-camera']) {
      const frames = await phone.page.eval('window.__undertowCamera ?? []');
      writeFileSync(resolve(directory, 'undertow-camera.json'), JSON.stringify(frames));
    }
  } finally {
    await phone.release().catch(() => {});
    phone.page.close();
    await closeSession(values.session);
  }
}

async function listenAtForge() {
  const end = Date.now() + 48_000;
  while (Date.now() < end) {
    const s = await phone.page.eval(`(() => {
      const pos=G.motor.pos, place={x:9.4,z:31.2,near:1.1,name:'Forge approach'}, smith=G.npcs.get('brask');
      return { distance:Math.hypot(pos.x-place.x,pos.z-place.z), x:pos.x,z:pos.z, yaw:G.cam.yaw,pitch:G.cam.pitch,
        touch:G.input.settings.touchSensitivity*G.input.lookScale, smith:{x:smith.pos.x,z:smith.pos.z}, next:G.routes.routeTo(place)?.next??place };
    })()`);
    if (s.distance > 1.35) {
      const turn = wrapped(Math.atan2(s.x - s.next.x, s.z - s.next.z) - s.yaw);
      await phone.walk(-Math.sin(turn), Math.cos(turn), Math.min(500, Math.max(135, s.distance * 155)));
      continue;
    }
    const turn = wrapped(Math.atan2(s.x - s.smith.x, s.z - s.smith.z) - s.yaw);
    if (Math.abs(turn) > .13 && await phone.look(turn, -.08 - s.pitch, s.touch)) continue;
    const since = await phone.page.eval('__mixProof.context.currentTime-__mixProof.zero');
    const count = `__mixProof.events.filter(e=>e.t>=${since} && e.type==='story:cue' && e.id==='brask_strike').length`;
    await phone.waitFor(`${count} >= 2`, 44000);
    await phone.screenshot('brask-at-the-anvil');
    await delay(1300);
    const proof = await phone.page.eval(`(() => {
      const events=__mixProof.events.filter(e=>e.t>=${since});
      return {
        contacts:events.filter(e=>e.type==='story:cue' && e.id==='brask_strike').map(e=>e.t),
        sources:events.filter(e=>e.type==='source' && e.id==='work_anvil').map(e=>({t:e.t,x:e.x,y:e.y,z:e.z})),
        output:events.filter(e=>e.type==='voice' && e.id==='work_anvil').map(e=>({t:e.t,gain:e.gain,pan:e.pan})),
      };
    })()`);
    phone.log('forge-contact', proof);
    if (proof.contacts.length < 2 || proof.sources.length !== proof.contacts.length || proof.output.length !== proof.contacts.length ||
        proof.contacts.some((t,i)=>Math.abs(t-proof.sources[i].t) > .008)) throw Error('Forge audio did not match the actual hammer contacts.');
    return;
  }
  throw Error('The normal walk could not reach the forge.');
}

function observeSingerCamera() {
  const frames = window.__undertowCamera = [];
  const xyz = (v) => [v.x, v.y, v.z];
  let lastRide = -Infinity;
  setInterval(() => {
    const game = window.G;
    const singer = game?.singer;
    if (!singer || !game?.camera || !game.motor) return;
    const wall = performance.now();
    if (singer.riding) lastRide = wall;
    if (wall - lastRide > 2400 || frames.length >= 6000) return;
    const eye = game.camera.position;
    const state = game.quests.currentStep('main_05_undertow')?.id;
    frames.push({ wall, t:game.time.now, state, ride:singer.riding,
      camera:xyz(eye), rider:xyz(game.motor.pos), camYaw:game.cam.yaw, camPitch:game.cam.pitch,
      heading:singer.heading, head:xyz(singer.headPos), dive:singer.riderDucked,
      visualClearance:eye.y-game.terrain.heightAt(eye.x,eye.z),
      sections:singer.segments.slice(0,16).map(s=>[...xyz(s.pos),s.radius]) });
  }, 100);
}

async function turnDuringSpire() {
  // A second DevTools client drove the route. Restore the original client's native touch surface.
  await phone.rotate(values.orientation);
  await phone.page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const voice = 'G.audio.voices.find(v=>v.id.startsWith("voice_call_") && v.position && !v.done)';
  await phone.waitFor(`!!${voice}`, 5500);
  const reading = `(() => {
    const note=${voice};
    return note && {id:note.id,gain:note.gain,pan:note.position.lastPan,cutoff:note.position.lastCutoff,
      yaw:G.cam.yaw,sens:G.input.settings.touchSensitivity*G.input.lookScale};
  })()`;
  const initial = await phone.page.eval(reading);
  const contacts = [];
  for (let i = 0; i < 2; i++) contacts.push(await phone.look(-.84, 0, initial.sens));
  await delay(145);
  const turned = await phone.page.eval(reading);
  phone.log('ringing-turn', { initial, turned, contacts });
  if (!turned || turned.id !== initial.id || Math.abs(wrapped(turned.yaw - initial.yaw)) < .4 || Math.abs(turned.pan - initial.pan) < .16) {
    throw Error('The live Voice tail did not follow the touch camera turn.');
  }
}
