import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  save: { type: 'string' },
  layout: { type: 'string', default: 'portrait' },
  out: { type: 'string', default: 'shots/courier-view' },
  session: { type: 'string', default: 'dunes-courier-view' },
} });
if (!values.save || !['portrait', 'landscape', 'desktop'].includes(values.layout)) {
  throw Error('Supply an earned checkpoint and a portrait, landscape or desktop layout.');
}
const source = readFileSync(values.save, 'utf8');
const equipment = JSON.parse(source).sections.rpg.inv.eq;
if (!equipment.ranged?.startsWith('bow_') || !equipment.whip) throw Error('The earned checkpoint needs an equipped bow and sand lash.');

const directory = resolve(values.out);
const url = new URL(values.url);
const desktop = values.layout === 'desktop';
url.searchParams.set('tier', desktop ? 'desktop' : 'phone');
if (desktop) url.searchParams.set('pointer', 'free');
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const report = { equipment, layout: values.layout, frames: [] };

try {
  if (desktop) {
    await phone.page.send('Emulation.setTouchEmulationEnabled', { enabled:false });
    await phone.page.viewport(1440,900,1);
    phone.w=1440; phone.h=900;
  } else await phone.rotate(values.layout);
  await phone.page.open(new URL('signal/OFL.txt', url).href);
  await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2', ${JSON.stringify(source)})`);
  await phone.open(url.href);
  if (desktop) await key('Enter','Enter',13);
  else if (!await phone.act('continue')) throw Error('The earned Continue is unavailable.');
  await phone.waitFor('G.input.gameplayEnabled && !G.titleActive');
  await phone.waitFor('G.time.now > .4');
  if (await phone.page.eval('G.combat.stance === "none"')) {
    await action('swap','Tab','Tab',9);
    await phone.waitFor('G.combat.stance === "melee" && !G.combat.action');
  }
  await shot('third-person');
  await action('swap','Tab','Tab',9);
  await phone.waitFor('G.combat.stance === "ranged" && G.combat.weaponClass === "bow" && G.cam.fpBlend > .99');
  await delay(350);
  await shot('bow-ready');
  await action('alt','Mouse2','Alt',18);
  await phone.waitFor('G.combat.ads > .9');
  await delay(280);
  await shot('bow-aim');
  await drawAndRelease();
  await phone.waitFor('!G.input.held("attack")');
  await delay(140);
  await shot('bow-release');
  await phone.waitFor('!G.combat.action', 3000);
  await action('swap','Tab','Tab',9);
  await phone.waitFor('G.combat.stance === "melee" && G.cam.fpBlend < .02');
  await shot('third-person-return');
  await action('alt','Mouse2','Alt',18);
  await phone.waitFor('G.combat.stance === "whip" || /whip|lash/.test(G.combat.action?.anim ?? "")');
  await shot('sand-lash');
  if (readFileSync(values.save,'utf8') !== source) throw Error('The earned source changed.');
} catch (error) {
  report.failure=String(error);
  report.blocker=await phone.page.eval('({stance:G.combat.stance,action:G.combat.action?.anim,time:G.time.now,eye:G.cam.fpBlend,ads:G.combat.ads})').catch(()=>{});
  await phone.screenshot('blocker').catch(()=>{});
  throw error;
} finally {
  writeFileSync(resolve(directory,'courier-view.json'), JSON.stringify({ ...report, errors:phone.audioWarnings },null,2));
  await phone.release().catch(()=>{});
  phone.page.close();
  await closeSession(values.session);
}

async function key(code, label, windowsVirtualKeyCode) {
  const props = { code, key:label, windowsVirtualKeyCode };
  const down = code === 'Enter' ? { type:'keyDown', text:'\r' } : { type:'rawKeyDown' };
  await phone.page.send('Input.dispatchKeyEvent', { ...down, ...props });
  await delay(55);
  await phone.page.send('Input.dispatchKeyEvent', { type:'keyUp', ...props });
}

async function mouse(type, button, buttons) {
  await phone.page.send('Input.dispatchMouseEvent', { type, x:730, y:456, button, buttons, clickCount:1 });
}

async function action(name, code, label, keyCode) {
  if (!desktop) {
    if (!await phone.pad(name)) throw Error(`The ${name} pad is unavailable.`);
    return;
  }
  if (code !== 'Mouse2') {
    await key(code,label,keyCode);
    return;
  }
  await mouse('mousePressed','right',2);
  await delay(66);
  await mouse('mouseReleased','right',0);
}

async function drawAndRelease() {
  if (desktop) await mouse('mousePressed','left',1);
  else {
    const point = await phone.point('.sd-ui [data-action=attack]');
    if (!point) throw Error('The draw control is unavailable.');
    await phone.start([{ x:point.x,y:point.y,id:1 }]);
  }
  try {
    await phone.waitFor('G.combat.charge > .90', 4600);
    await shot('bow-full-draw');
  } finally {
    if (desktop) await mouse('mouseReleased','left',0);
    else await phone.release();
  }
}

async function shot(name) {
  const state = await phone.page.eval(`(() => {
    const m=G.motor.pos, cam=G.camera, info=G.renderer.info.render;
    return { position:m.toArray(), lens:cam.position.toArray(), fov:cam.fov, pitch:G.cam.pitch,yaw:G.cam.yaw,
      eye:G.cam.fpBlend,ads:G.combat.ads,charge:G.combat.charge,stance:G.combat.stance,
      animation:G.combat.action?.anim,time:G.time.now, calls:info.calls,triangles:info.triangles, tier:G.quality.tier,
      courierArms:G.scene.getObjectByName('courier-eye-arms')?.visible ?? false };
  })()`);
  report.frames.push({ name, ...state });
  await phone.screenshot(name);
}
