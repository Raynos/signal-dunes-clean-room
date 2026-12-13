import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay, wrapped } from './phone.mjs';

const { values } = parseArgs({ options: {
  save: { type: 'string' },
  url: { type: 'string', default: 'http://127.0.0.1:5474/' },
  out: { type: 'string', default: 'shots/touch-wardrobe' },
  session: { type: 'string', default: 'dunes-touch-wardrobe' },
} });
if (!values.save) throw Error('Supply --save with the completed expedition from touch/journey.mjs.');
const source = readFileSync(values.save, 'utf8');
const directory = resolve(values.out);
const profile = mkdtempSync(resolve(tmpdir(), 'dunes-wardrobe-profile-'));
const phone = await Phone.attach({ session: values.session, directory, profile });
const url = new URL(values.url);
const views = [
  ['portrait', [402, 874]], ['landscape', [874, 402]],
  ['portrait', [360, 740]], ['landscape', [640, 360]],
];
const report = { sourceHash: createHash('sha256').update(source).digest('hex'), checks: [], exceptions: [] };
const outfit = () => phone.page.eval('({loadout:G.rpg.inventory.equipped,cash:G.rpg.gold,health:G.rpg.hp,pack:G.rpg.inventory.bag.length})');
const atlasObservation = 'performance.getEntriesByType("resource").filter(r => new URL(r.name).pathname.endsWith("/signal/item-art.webp"))';
const atlasRequests = () => phone.page.eval(atlasObservation + '.map(r => ({name:r.name,bytes:r.transferSize}))');
const specimen = 'scimitar_caravan';
const transaction = () => phone.page.eval(`({marks:G.rpg.gold, sabres:G.rpg.inventory.bagCount('${specimen}'), buyback:G.rpg.shops.buybackList})`);
const portrait = () => phone.page.eval('document.querySelector(".pack-preview canvas[data-ready]")?.toDataURL() || null');

async function act(name, label) {
  if (!await phone.act(name, label)) throw Error(`Action unavailable: ${name} ${label ?? ''}`);
  await delay(120);
}

async function capture(label) {
  for (const [layout, size] of views) {
    await phone.rotate(layout, size);
    await delay(160);
    const overflow = await phone.page.eval(`[...document.querySelectorAll('.scr.on :is(.pack-main,.pack-detail,.shop-list,.shop-detail,.journal-main,.journal-detail)')]
      .filter(n=>n.clientWidth && n.scrollWidth - n.clientWidth > 2)
      .map(n=>({name:n.className,expected:n.clientWidth,extent:n.scrollWidth}))`);
    const undersized = await phone.page.eval(`[...document.querySelectorAll('.scr.on .pack-main .slot.has,.scr.on .shop-window .cardbtns button')]
      .filter(n=>n.offsetWidth<47 || n.offsetHeight<47).map(n=>n.getAttribute('aria-label')??n.innerText)`);
    const dimensions = size.join('x');
    report.checks.push({ label, dimensions, overflow, undersized });
    await phone.screenshot(label + '-' + dimensions);
  }
  if (['pack', 'fitting-large', 'discoveries-large', 'brask-large'].includes(label)) {
    await phone.page.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await phone.page.viewport(1440, 900, 1);
    await phone.page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    await phone.page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'w', code: 'KeyW', windowsVirtualKeyCode: 87 });
    await phone.waitFor('document.querySelector(".sd-ui").dataset.layout === "desktop"');
    phone.w = 1440;
    phone.h = 900;
    await delay(240);
    await phone.screenshot(label + '-1440x900');
  }
  await phone.rotate('portrait');
}

async function choose(selector, scroller) {
  for (let attempt = 0; attempt < 24; attempt++) {
    if (await phone.tap(selector)) return;
    const surface = await phone.point(scroller);
    const direction = await phone.page.eval(`(() => {
      const box = document.querySelector(${JSON.stringify(scroller)})?.getBoundingClientRect();
      const target = document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();
      return box && target ? Math.sign(box.top+box.height/2-target.top-target.height/2) : 0;
    })()`);
    if (!surface || !direction) break;
    const available = (direction > 0 ? phone.h - surface.y : surface.y) - 15;
    await phone.drag(surface, 0, direction * Math.min(140, available), 200);
    await delay(120);
  }
  throw Error('Could not reach ' + selector);
}

function choosePack(id) {
  return choose(`.scr.on .pack-main [data-act="item"][data-arg="${id}"]`, '.scr.on .pack-main');
}

async function fit(candidate, worn, label) {
  await choosePack(candidate);
  await phone.waitFor('!!document.querySelector(".pack-preview canvas[data-ready]")');
  const original = await portrait();
  await act('pack-try');
  await phone.waitFor(`document.querySelector(".pack-preview canvas[data-ready]")?.getAttribute("aria-label") === ${JSON.stringify('Previewing ' + label)}`);
  await phone.waitFor(`document.querySelector(".pack-preview canvas").toDataURL() !== ${JSON.stringify(original)}`);
  const before = await outfit();
  if (!Object.values(before.loadout).includes(worn) || Object.values(before.loadout).includes(candidate)) {
    throw Error('A fitting changed the actual equipment.');
  }
  return before;
}

async function visitBrask() {
  for (let attempt = 0; attempt < 90; attempt++) {
    const state = await phone.page.eval(`(() => {
      const p=G.npcs.get('brask')?.pos, m=G.motor.pos;
      return {panel:G.ui.panel,near:G.interact.nearest?.id,x:m.x,z:m.z,yaw:G.cam.yaw,goal:p&&{x:p.x,z:p.z}};
    })()`);
    if (state.panel === 'shop') return;
    if (state.panel === 'dialog') {
      if (!await phone.act('dlg-choice', 'racks')) await phone.act('dlg-skip') || await phone.act('dlg-next');
      await delay(230);
      continue;
    }
    if (state.near === 'npc_brask' && await phone.tap('.sd-ui .w-prompt.on', 'Brask')) {
      await delay(230);
      continue;
    }
    if (!state.goal) throw Error('Brask world position unavailable.');
    const dx = state.x - state.goal.x, dz = state.z - state.goal.z;
    const facing = wrapped(Math.atan2(dx, dz) - state.yaw);
    await phone.walk(-Math.sin(facing), Math.cos(facing), Math.min(400, Math.max(160, Math.hypot(dx, dz) * 130)));
  }
  throw Error('Failed to walk to Arms & Edge and open the racks.');
}

try {
  await phone.rotate('portrait');
  await phone.page.open(new URL('signal/OFL.txt', url).href);
  await phone.page.eval(`localStorage.setItem('signal-dunes.save.v2',${JSON.stringify(source)})`);
  await phone.page.send('Network.enable');
  await phone.page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await phone.page.initScript('performance.setResourceTimingBufferSize(4096)');
  await phone.open(url.href);
  report.coldAtlasRequests = await atlasRequests();
  if (report.coldAtlasRequests.length) throw Error('The Pack atlas loaded on the title.');
  await act('continue');
  report.before = await outfit();
  if (!await phone.pad('pause')) throw Error('Pause unavailable.');
  await act('tab', 'Pack');
  await phone.waitFor('!!document.querySelector(".pack-preview canvas[data-ready]")');
  await phone.waitFor(atlasObservation + '.length > 0');
  report.packAtlasRequests = await atlasRequests();
  if (report.packAtlasRequests.length !== 1) throw Error('Pack should load exactly one illustration atlas.');
  await capture('pack');

  await act('tab', 'Settings');
  await act('option-page', 'Accessibility');
  const slider = await phone.page.eval(`(() => {
    const box=document.querySelector('.scr.on #opt-textScale').getBoundingClientRect();
    return {x:box.right-2,y:box.y+box.height/2};
  })()`);
  await phone.press(slider);
  await phone.waitFor('G.ui.settings.textScale === 1.3');
  await act('tab', 'Pack');

  await fit('garb_bonepicker', 'garb_bannerbreaker', 'Bonepicker Harness');
  await capture('fitting-large');
  await act('pack-try', 'Show equipped');
  await phone.waitFor('document.querySelector(".pack-preview canvas[data-ready]")?.getAttribute("aria-label") === "Current equipped heroine"');
  await act('equip', 'Equip');
  await phone.waitFor('G.rpg.inventory.equipped.garb === "garb_bonepicker"');
  await choosePack('garb_bannerbreaker');
  await act('equip', 'Equip');
  await phone.waitFor('G.rpg.inventory.equipped.garb === "garb_bannerbreaker"');

  await fit('bow_kitewing', 'bow_banner', 'Kite-Wing Recurve');
  const restingPose = await portrait();
  await act('pack-turn');
  const visiblePose = 'document.querySelector(".pack-preview canvas[data-ready]")';
  await phone.waitFor(`${visiblePose} && ${visiblePose}.toDataURL() !== ${JSON.stringify(restingPose)}`);
  const rotated = await portrait();
  const surface = await phone.point('.pack-preview canvas');
  if (!surface) throw Error('The courier portrait cannot be touched.');
  await phone.drag(surface, 62, 0);
  await phone.waitFor(`${visiblePose} && ${visiblePose}.toDataURL() !== ${JSON.stringify(rotated)}`);
  await capture('bow-large');

  await act('tab', 'Journal');
  await capture('journal-large');
  await act('journal-view', 'Discoveries');
  await capture('discoveries-large');
  await act('journal-view', 'Field notes');
  await capture('field-notes-large');
  await act('close');
  await visitBrask();

  const beforeTrade = await transaction();
  await choose(`.scr.on [data-act="shop-sel"][data-arg="${specimen}"]`, '.scr.on .shop-list');
  await capture('brask-large');
  await act('buy', 'Buy ·');
  const bought = await transaction();
  if (bought.sabres !== beforeTrade.sabres + 1 || !(bought.marks < beforeTrade.marks)) throw Error('Purchase did not exchange marks for the blade.');
  await act('shop-tab', 'Sell');
  await choose(`.scr.on [data-act="shop-sel"][data-arg="${specimen}"]`, '.scr.on .shop-list');
  await act('sell', 'Sell ·');
  const sold = await transaction();
  if (sold.sabres !== beforeTrade.sabres || !(sold.marks > bought.marks) || sold.buyback[0]?.id !== specimen) throw Error('Sale did not return marks and record the blade.');
  await act('shop-tab', 'Buy back');
  await act('buyback', 'Buy back ·');
  const reclaimed = await transaction();
  if (reclaimed.sabres !== bought.sabres || reclaimed.marks !== bought.marks || reclaimed.buyback.some(row => row.id === specimen)) throw Error('Buyback did not reclaim the blade at its sale value.');
  report.trade = { beforeTrade, bought, sold, reclaimed };
  report.after = await outfit();
  if (JSON.stringify(report.before.loadout) !== JSON.stringify(report.after.loadout)) throw Error('The review unexpectedly changed the loadout.');
  if (readFileSync(values.save, 'utf8') !== source) throw Error('The archived expedition was modified.');
  if (report.checks.some(check => check.overflow.length || check.undersized.length)) throw Error('A pane overflows horizontally or has an undersized control. See wardrobe.json.');
  if (phone.audioWarnings.length) throw Error('Browser warnings were recorded. See wardrobe.json.');
  console.log('Wardrobe, Journal and Arms & Edge passed in four touch viewports. See ' + directory);
} finally {
  report.exceptions = phone.audioWarnings;
  writeFileSync(resolve(directory, 'wardrobe.json'), JSON.stringify(report, null, 2));
  await phone.release().catch(() => {});
  phone.page.close();
  await closeSession(values.session);
  rmSync(profile, { recursive: true, force: true });
}
