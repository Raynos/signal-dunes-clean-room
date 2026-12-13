import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay } from '../touch/phone.mjs';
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
} });
if (!values.title && !values.save) throw Error('Supply an earned checkpoint with --save or record --title.');
const directory = resolve(values.out);
const url = new URL(values.url);
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
let pilot, recording = false, result = null;
let source;
try {
  await phone.rotate(values.orientation);
  if (values.save) {
    source = readFileSync(values.save, 'utf8');
    await phone.page.open(new URL('signal/OFL.txt', url).href);
    await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(source)})`);
  }
  await phone.page.initScript(installOutputTap);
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
  } else {
    pilot = spawn(process.execPath, ['tools/look/touch/journey.mjs', '--url', url.href,
      '--session', values.session, '--out', directory, '--orientation', values.orientation,
      '--seconds', values.seconds, '--until', values.until, '--leave-active'], { stdio: 'inherit' });
    result = await new Promise((done, fail) => {
      pilot.once('error', fail);
      pilot.once('exit', code => done(code));
    });
    await delay(Number(values.tail) * 1000);
  }
  if (source && source !== readFileSync(values.save, 'utf8')) throw Error('The input checkpoint changed.');
  if (result !== null && result !== 0) throw Error('The native route stopped before its goal.');
} finally {
  try {
    if (recording) {
      const { file, trace } = await stopMix(phone.page);
      writeFileSync(resolve(directory, 'mix.webm'), file);
      writeFileSync(resolve(directory, 'mix.json'), JSON.stringify({ ...trace, result, exceptions: phone.audioWarnings }, null, 2));
    }
  } finally {
    await phone.release().catch(() => {});
    phone.page.close();
    await closeSession(values.session);
  }
}
