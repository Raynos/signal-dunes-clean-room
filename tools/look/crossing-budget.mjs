// Summarise both orientations of the ten routes. The gameplay sample and the
// two frozen redraws have independent counters. Only compare like with like.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const root = process.argv[2];
assert(root, 'Usage: node tools/look/crossing-budget.mjs shots/road');
const archive = root.endsWith('.json.gz') ? JSON.parse(gunzipSync(readFileSync(root)).toString()) : null;
const read = file => archive ? archive[file] : JSON.parse(readFileSync(join(root,'reel',file+'.json'),'utf8'));
const caps = [184, 671000];
const desktop = process.argv.includes('--desktop');
const desktopCaps = [600, 2650000];
const scenes = 'wreck market razor clatter cradle glass gate cantor sink shoulder'.split(' ');
const report = { caps, ticks:0, holds:0, poses:0, pixels:0, changed:0, fewerDraws:0, takes:[] };

if (desktop) Object.assign(report,{desktopCaps,controls:[]});
for (const scene of scenes) for (const orientation of desktop ? ['p','l','d'] : ['p','l']) {
  const pc = orientation === 'd';
  const limits = pc ? desktopCaps : caps;
  const take = scene + '-' + orientation;
  const {run, errors, quality, viewport, sequence} = read(take), inputs = read(take+'.inputs');
  assert.deepEqual(errors, [], take);
  assert(quality.isMobile === !pc && quality.tier === (pc ? 3 : 2) && quality.shadows && quality.bloom, take);
  assert.deepEqual(viewport,pc ? [1440,900,1] : orientation === 'p' ? [402,874,2] : [874,402,2], take);
  assert.equal(inputs.length, 600, take);
  assert(run.ticks === 600 && run.end - run.start === 600 && run.holds === 0, take);
  const peak = [0,0], at = [0,0];
  for (const [i,s] of inputs.entries()) {
    assert(s.f === i+1 && s.hold === false, take+' at '+i);
    for (const [k,limit] of limits.entries()) {
      const n = s.draws[k];
      assert(Number.isInteger(n) && n > 0 && n <= limit, take+' at tick '+s.f+' counted '+n+' / '+limit);
      if (n > peak[k]) { peak[k] = n; at[k] = s.f; }
    }
  }
  const saved = [0,0];
  let fewerDraws = 0;
  assert(sequence.length >= 15 && new Set(sequence.map(f=>f.beat)).size === sequence.length, take);
  for (const {cover:c,beat} of sequence) {
    const where = take+' at '+beat;
    assert(c && c.pixels === (pc ? 1440*900 : 804*1748) && c.changed === 0 && c.peak === 0, where);
    if (desktop) {
      assert(c.format==='RGBA16F' && c.failed===false && Number.isInteger(c.control) && c.control>=0, where);
      if (c.control) {
        assert.deepEqual(c.repeat,{full:0,cropped:0,beforeGrade:0,display:0},where);
        report.controls.push({take,beat,initial:c.control,repeat:c.repeat});
      }
    }
    const delta = c.full.map((n,i)=>n-c.cropped[i]);
    assert(delta.length === 2 && delta.every(n=>Number.isInteger(n) && n>=0), take+' at '+beat);
    if (delta[0]>0) fewerDraws++;
    for (const k of [0,1]) saved[k] += delta[k];
    report.poses++;
    report.pixels += c.pixels;
    report.changed += c.changed;
  }
  report.fewerDraws += fewerDraws;
  report.ticks += inputs.length;
  report.holds += run.holds;
  report.takes.push({take,peak,at,poses:sequence.length,fewerDraws,saved});
}
console.log(JSON.stringify(report,null,2));
