import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay } from '../touch/phone.mjs';
import { installOutputTap, startMix, stopMix } from './record.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/sound-playback' },
  session: { type: 'string', default: 'dunes-sound-playback' },
} });
const directory = resolve(values.out);
const profile = mkdtempSync(resolve(tmpdir(), 'dunes-playback-profile-'));
const phone = await Phone.attach({ session: values.session, directory, profile });
const page = phone.page;
const report = { scopes: {}, controls: {}, interruption: {}, exceptions: [] };
let recording = false, otherTab;

async function tap(selector) {
  for (let attempt = 0; attempt < 6; attempt++) {
    if (await phone.tap(selector)) return;
    const body = await phone.point('.scr.on .option-body');
    if (!body) break;
    await phone.drag(body, 0, -126, 220);
  }
  throw Error('Cannot reach ' + selector);
}

async function setRange(id, high) {
  const field = `.scr.on #opt-${id}`;
  if (!await phone.point(field)) throw Error('Slider unavailable: ' + id);
  const { rect, target } = await page.eval(`(() => {
    const input = document.querySelector(${JSON.stringify(field)});
    return {rect:input.getBoundingClientRect().toJSON(),target:Number(${high ? 'input.max' : 'input.min'})};
  })()`);
  await phone.press({ x: high ? rect.right - 2 : rect.left + 2, y: rect.y + rect.height * .5 });
  await phone.waitFor(`G.ui.settings.${id} === ${target}`);
  await delay(260);
}

async function calibration() {
  const start = await page.eval(`(() => {
    const c = __mixProof.context, buffer = c.createBuffer(1, Math.round(1.3*c.sampleRate), c.sampleRate);
    // Isolate the calibration tone from the title wind and notification beds.
    for(const bus of [G.audio.ambBus,G.audio.ambWetBus,G.audio.uiBus]){
      bus.gain.cancelScheduledValues(c.currentTime);
      bus.gain.setValueAtTime(0,c.currentTime);
    }
    const samples = buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const t=i/c.sampleRate, level = t<.54 ? .055 : 1.12;
      const envelope=Math.min(1,t*90,(1.3-t)*70);
      samples[i]=Math.sin(t*2*Math.PI*523.25)*level*envelope;
    }
    const source = c.createBufferSource();
    source.buffer = buffer;
    const pan = c.createStereoPanner();
    pan.pan.value = .75;
    source.connect(pan); pan.connect(G.audio.sfxBus);
    source.onended = () => { source.disconnect(); pan.disconnect(); };
    const at=c.currentTime+.18;
    source.start(at);
    return at-__mixProof.zero;
  })()`);
  await delay(1570);
  return page.eval(`(() => {
    const t=${start};
    const summarize=(a,b)=>{
      const samples=__mixProof.levels.filter(s=>s.t>=t+a&&s.t<t+b);
      const mean=(key)=> samples.reduce((sum,s)=>sum+s[key],0)/samples.length;
      return {peak:Math.max(...samples.map(s=>s.peak)), left:mean('left'), right:mean('right'), difference:mean('difference')};
    };
    return {soft:summarize(.14,.44), strong:summarize(.85,1.18)};
  })()`);
}

try {
  await phone.rotate('portrait');
  await page.initScript(installOutputTap);
  await phone.open(values.url);
  await delay(160);
  report.scopes.before = await page.eval(`({ state:G.audio.stats().state, title:G.titleActive, device:G.input.device })`);
  if (report.scopes.before.state !== 'none') throw Error('A context existed before the first real touch.');
  if (!await phone.act('title-settings')) throw Error('Title Settings unavailable.');
  await phone.waitFor('G.audio.unlocked && G.input.device === "touch"');
  report.scopes.unlocked = await page.eval('G.audio.stats().state');
  await startMix(page);
  recording = true;
  if (!await phone.act('option-page', 'Audio')) throw Error('Audio page unavailable.');
  await setRange('music', false);
  await setRange('master', true);
  await setRange('sfx', true);

  report.controls.stereo = await calibration();
  await tap('.scr.on #opt-protectPeaks');
  await phone.waitFor('G.ui.settings.protectPeaks === true');
  await delay(240);
  report.controls.protected = await calibration();
  const reduction = 20 * Math.log10(report.controls.stereo.strong.right / report.controls.protected.strong.right);
  const softChange = Math.abs(20 * Math.log10(report.controls.stereo.soft.right / report.controls.protected.soft.right));
  report.controls.measure = { reduction, softChange };
  if (!(reduction >= 3 && softChange < 1)) throw Error('Peak protection changed the wrong parts of the signal.');

  await tap('.scr.on #opt-mono');
  await phone.waitFor('G.ui.settings.mono === true');
  report.controls.mono = await calibration();
  if (!(report.controls.stereo.strong.difference > .03 && report.controls.mono.strong.difference < .0001)) {
    throw Error('The final stereo and mono meters do not match the switch positions.');
  }
  await setRange('master', false);
  report.controls.muted = await calibration();
  if (!(report.controls.muted.strong.peak < .00005)) throw Error('Master mute leaked at the output.');
  await setRange('master', true);

  const before = await page.eval('({t:__mixProof.context.currentTime, attempts:__mixProof.attempts.slice()})');
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: false });
  otherTab = (await page.send('Target.createTarget', { url: 'about:blank', background: false })).targetId;
  await page.send('Target.activateTarget', { targetId: otherTab });
  await phone.waitFor('document.hidden && __mixProof.context.state === "suspended"', 4000);
  const hidden = await page.eval('({hidden:document.hidden,state:__mixProof.context.state,t:__mixProof.context.currentTime})');
  await delay(480);
  const stayed = await page.eval('({hidden:document.hidden,state:__mixProof.context.state,t:__mixProof.context.currentTime})');
  if (hidden.t !== stayed.t) throw Error('The output clock advanced in the hidden tab.');
  await page.send('Page.bringToFront');
  await phone.waitFor('!document.hidden && G.audio.unlocked', 4000);
  const visible = await page.eval('({hidden:document.hidden,state:__mixProof.context.state,t:__mixProof.context.currentTime,attempts:__mixProof.attempts.slice()})');
  const recovered = await calibration();
  report.interruption = { before, hidden, stayed, visible, recovered };
  if (recovered.strong.peak <= .04) throw Error('The context resumed without output.');

  if (!await phone.act('option-page', 'Accessibility')) throw Error('Accessibility page unavailable.');
  await setRange('textScale', true);
  if (!await phone.act('option-page', 'Audio')) throw Error('Audio page unavailable after setting reading size.');
  for (const [orientation, size] of [['portrait', [360, 740]], ['landscape', [640, 360]], ['portrait', [402, 874]], ['landscape', [874, 402]]]) {
    await phone.rotate(orientation, size);
    await delay(170);
    await tap('.scr.on #opt-protectPeaks');
    const measured = await page.eval(`(() => {
      const pane = document.querySelector('.scr.on .option-body');
      return {setting:G.ui.settings.protectPeaks,layout:G.ui.layout,reading:G.ui.settings.textScale,
        overflow:Math.max(0, pane.scrollWidth - pane.clientWidth)};
    })()`);
    report.controls[size.join('x')] = measured;
    if (measured.overflow > 2) throw Error('Audio settings overflowed at ' + size.join(' × '));
    await phone.screenshot('audio-settings-' + size.join('x'));
  }
  if (phone.audioWarnings.length) throw Error('The browser recorded audio exceptions.');
  console.log('Native touch start, protection, mono, mute and tab return passed.');
} finally {
  try {
    if (recording) {
      const { file, trace } = await stopMix(page);
      writeFileSync(resolve(directory, 'playback.webm'), file);
      report.trace = trace;
    }
  } finally {
    report.exceptions = phone.audioWarnings;
    writeFileSync(resolve(directory, 'playback.json'), JSON.stringify(report, null, 2));
    if (otherTab) await page.send('Target.closeTarget', { targetId: otherTab }).catch(() => {});
    await phone.release().catch(() => {});
    page.close();
    await closeSession(values.session);
    rmSync(profile, { recursive: true, force: true });
  }
}
