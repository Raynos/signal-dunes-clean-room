// Summarise both orientations of the ten routes. The gameplay sample and the
// two frozen redraws have independent counters. Only compare like with like.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.argv[2];
assert(root, 'Usage: node tools/look/crossing-budget.mjs shots/road');
const read = file => JSON.parse(readFileSync(join(root,'reel',file+'.json'),'utf8'));
const caps = [184, 671000];
const scenes = 'wreck market razor clatter cradle glass gate cantor sink shoulder'.split(' ');
const report = { caps, ticks:0, holds:0, poses:0, pixels:0, changed:0, fewerDraws:0, takes:[] };

for (const scene of scenes) for (const orientation of ['p','l']) {
  const take = scene + '-' + orientation;
  const {run, errors, quality, viewport, sequence} = read(take), inputs = read(take+'.inputs');
  assert.deepEqual(errors, [], take);
  assert(quality.isMobile && quality.tier === 2 && quality.shadows && quality.bloom, take);
  assert.deepEqual(viewport,orientation === 'p' ? [402,874,2] : [874,402,2], take);
  assert.equal(inputs.length, 600, take);
  assert(run.ticks === 600 && run.end - run.start === 600 && run.holds === 0, take);
  const peak = [0,0], at = [0,0];
  for (const [i,s] of inputs.entries()) {
    assert(s.f === i+1 && s.hold === false, take+' at '+i);
    for (const [k,limit] of caps.entries()) {
      const n = s.draws[k];
      assert(Number.isInteger(n) && n > 0 && n <= limit, take+' at tick '+s.f+' counted '+n+' / '+limit);
      if (n > peak[k]) { peak[k] = n; at[k] = s.f; }
    }
  }
  const saved = [0,0];
  let fewerDraws = 0;
  assert(sequence.length >= 15 && new Set(sequence.map(f=>f.beat)).size === sequence.length, take);
  for (const {cover:c,beat} of sequence) {
    assert(c && c.pixels === 804*1748 && c.changed === 0 && c.peak === 0, take+' at '+beat);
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
