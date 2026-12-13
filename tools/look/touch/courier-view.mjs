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
  turn: { type: 'string', default: '0' },
  walk: { type: 'string', default: '0' },
} });
if (!values.save || !['portrait', 'landscape', 'desktop'].includes(values.layout)) {
  throw Error('Supply an earned checkpoint and a portrait, landscape or desktop layout.');
}
const source = readFileSync(values.save, 'utf8');
const equipment = JSON.parse(source).sections.rpg.inv.eq;
if (!equipment.ranged?.startsWith('bow_') || !equipment.whip) throw Error('The earned checkpoint needs an equipped bow and sand lash.');
const turn = Number(values.turn);
const walk = Number(values.walk);
if (!Number.isFinite(turn) || Math.abs(turn) > 2 || !Number.isFinite(walk) || walk < 0 || walk > 3000) throw Error('Use up to two radians of turn and up to three seconds of walking.');

const directory = resolve(values.out);
const url = new URL(values.url);
const desktop = values.layout === 'desktop';
url.searchParams.set('tier', desktop ? 'desktop' : 'phone');
if (desktop) url.searchParams.set('pointer', 'free');
const phone = await Phone.attach({ session: values.session, directory, profile: resolve(directory, 'profile') });
const report = { equipment, layout: values.layout, turn, walk, frames: [] };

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
  await approach();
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

async function approach() {
  if (turn && desktop) {
    const move = dx => phone.page.send('Input.dispatchMouseEvent', { type:'mouseMoved', x:720 + dx,y:449 });
    const dx = -turn / 0.0022;
    const steps = Math.ceil(Math.abs(dx) / 24);
    const start = dx > 0 ? -Math.abs(dx) / 2 : Math.abs(dx) / 2;
    await move(start);
    for (let i = 1; i <= steps; i++) {
      await delay(18);
      await move(start + dx * i / steps);
    }
  } else if (turn) {
    const steps = Math.ceil(Math.abs(turn) / 0.55);
    for (let i = 0; i < steps; i++) await phone.look(turn / steps, 0, 1);
  }
  if (walk && desktop) {
    const props = { code:'KeyW', key:'w', windowsVirtualKeyCode:87 };
    await phone.page.send('Input.dispatchKeyEvent', { type:'rawKeyDown', ...props });
    await delay(walk);
    await phone.page.send('Input.dispatchKeyEvent', { type:'keyUp', ...props });
  } else if (walk) await phone.walk(0, 1, walk);
  if (walk || turn) await delay(210);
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
    const m=G.motor.pos, cam=G.camera, eye=G.scene.getObjectByName('courier-eye');
    const hands=eye?.getObjectByName('courier-eye-arms');
    const visible=!!(eye?.visible && hands?.parent?.visible);
    const counts={meshes:0, draws:0, triangles:0};
    if (eye?.visible) eye.traverseVisible(mesh=>{
      if(!mesh.isMesh)return;
      const g=mesh.geometry;
      counts.meshes++;
      counts.draws+=Array.isArray(mesh.material) ? g.groups.length : 1;
      counts.triangles+=(g.index?.count ?? g.attributes.position.count)/3;
    });
    const wrists=visible ? ['handL','handR'].map(name=>{
      const bone=hands.getObjectByName(name), pos=cam.position.clone();
      bone.getWorldPosition(pos).project(cam);
      return [pos.x,pos.y];
    }) : [];
    const tally = (visible ? hands : G.playerRig.body.mesh).getObjectByName('courier-cuff-tally');
    return { position:m.toArray(), lens:cam.position.toArray(), fov:cam.fov, pitch:G.cam.pitch,yaw:G.cam.yaw,
      eye:G.cam.fpBlend,ads:G.combat.ads,charge:G.combat.charge,stance:G.combat.stance,
      animation:G.combat.action?.anim,time:G.time.now, tier:G.quality.tier,
      heldView:counts,courierArms:visible,wrists,tally:tally?.quaternion.toArray() };
  })()`);
  report.frames.push({ name, ...state });
  await phone.screenshot(name);
}
