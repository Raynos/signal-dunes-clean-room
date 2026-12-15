// Short browser regression from the saved Chapter 9 journey. No campaign pilot.
// Run with pnpm dev, then node tools/look/touch/v2-finish.mjs from the repo root.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { closeSession } from '../../media/cdp.mjs';
import { Phone, delay } from './phone.mjs';

const { values } = parseArgs({ options: {
  url: { type:'string', default:'http://127.0.0.1:5460/' },
  out: { type:'string', default:'shots/v2-finish' },
} });
const url = new URL(values.url);
url.searchParams.set('tier','phone');
url.searchParams.set('input','touch');
const saved = readFileSync('docs/look/critic/r52/before.json','utf8');
const directory = resolve(values.out);
const session = 'dunes-finish-' + process.pid;
const phone = await Phone.attach({ session, directory });
const { page } = phone;
const key = 'signal-dunes.save.v2';
const tracker = 'document.querySelector(".w-tracker")?.textContent';
async function tap(selector) {
  assert.ok(await phone.tap(selector), 'Unreachable control ' + selector);
  await delay(170);
}
async function follow(id, name) {
  assert.ok(await phone.pad('pause'));
  await phone.waitFor('G.ui.panel === "pause"');
  await tap('[data-act="tab"][data-arg="quests"]');
  await tap('[data-act="quest"][data-arg="' + id + '"]');
  await phone.screenshot(name + '-journal');
  await tap('[data-act="follow"]');
  await phone.waitFor('G.input.gameplayEnabled && G.ui.panel === null');
}
async function checkChapter() {
  await phone.waitFor('G.ui.hud.waypoints[0]?.questId === "main_09_mountain_walks"');
  const inside = await page.eval('G.dungeon.inside');
  if (!inside) assert.equal(await page.eval(tracker), 'Return to the Sink');
}

try {
  await phone.rotate('portrait', [360,740]);
  await page.open(new URL('signal/OFL.txt', url).href);
  assert.equal(await page.eval(`localStorage.getItem('${key}')`), null, 'Requires an empty browser profile');
  await page.eval(`localStorage.setItem('${key}',${JSON.stringify(saved)})`);
  await phone.open(url.href);
  const title = await page.eval('document.querySelector(\'[data-act="continue"]\')?.textContent');
  assert.match(title, /Chapter 9.*Level 14/);
  await phone.screenshot('continue');
  await tap('[data-act="continue"]');
  await phone.waitFor('G.input.gameplayEnabled');
  await checkChapter();
  await phone.screenshot('return');
  assert.ok(await phone.pad('swap'));
  await phone.waitFor('G.combat.stance === "ranged"');
  const aim = await phone.point('[data-action="attack"]');
  await phone.start([{ x:aim.x, y:aim.y, id:1 }]);
  await phone.waitFor('G.combat.perfectDraw && document.querySelector(".w-cross.sung")', 3000);
  await phone.screenshot('draw');
  await phone.release();
  assert.ok(await phone.pad('swap',600));
  await phone.waitFor('G.combat.stance === "none" && !G.combat.perfectDraw');

  await follow('side_rubbings','portrait');
  await phone.waitFor(`${tracker}.includes("Find Echo Tablets")`);
  await phone.waitFor(`JSON.parse(localStorage.getItem('${key}')).sections.quests.focusId === 'side_rubbings'`);
  await phone.screenshot('portrait-world');

  await phone.rotate('landscape', [640,360]);
  url.searchParams.set('resume','1');
  await phone.open(url.href);
  await tap('[data-act="continue"]');
  await phone.waitFor(`G.input.gameplayEnabled && ${tracker}.includes("Find Echo Tablets")`);
  assert.equal(await page.eval('G.ui.hud.waypoints.length'), 0, 'Unrelated chapter marker');
  await follow('main_09_mountain_walks','landscape');
  await checkChapter();
  await phone.screenshot('landscape-world');
  assert.deepEqual(phone.audioWarnings, []);
  console.log('Chapter 9, draw, Journal, autosave, rotation and reload passed in',directory);
} catch (err) {
  await phone.screenshot('failure').catch(() => {});
  throw err;
} finally {
  await phone.release().catch(() => {});
  page.close();
  await closeSession(session);
}
