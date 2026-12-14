// Collect the seven depth fixtures and GPU interval queries in one receipt.
// Run with the same output directory as crossing-budget.mjs, plus the three
// zone views in desktop, portrait and landscape.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const root = process.argv[2];
assert(root, 'Usage: node tools/look/contact-report.mjs shots/road');
const median = a => {
  const s = [...a].sort((x,y)=>x-y);
  return (s[Math.floor((s.length-1)/2)]+s[Math.floor(s.length/2)])/2;
};
const report = { gpu: '', crossings: {}, cases: [] };

function examine(key) {
  const { gpu, errors, quality, buffer, surfaces, contact:c } =
    JSON.parse(readFileSync(join(root, key+'.json'), 'utf8'));
  assert.deepEqual(errors, [], key);
  report.gpu ||= gpu;
  assert.equal(gpu, report.gpu, key);
  assert(quality.bloom && quality.tier === (key.endsWith('-d') ? 3 : 2), key);
  assert(c.extension && c.passes === 6 && c.width === buffer[0] && c.height === buffer[1], key);
  for (const name of ['flat','bank','sky','far','gap']) assert.equal(surfaces[name].strongest, 0, key+' '+name);
  for (const name of ['edge','return']) {
    const edge = surfaces[name];
    assert(edge.inner>=12 && !edge.edge && !edge.leaked, key+' '+name);
  }
  assert.equal(c.rows.length, 12, key);
  const times = { on:[], off:[] };
  const paired = c.rows.map(({states,ms})=>{
    assert(states[0]===states[3] && states[1]===states[2] && states[1]!==states[0] && ms.length===4, key);
    let delta = 0;
    ms.forEach((t,i)=>{
      assert(Number.isFinite(t) && t > 0, key);
      times[states[i]].push(t);
      delta += t * (states[i]==='on' ? .5 : -.5);
    });
    return delta;
  });
  report.cases.push({ key, ms:{ on:median(times.on), off:median(times.off), paired:median(paired) },
    surfaces, contact:c });
}

for (const name of 'wreck market razor clatter cradle glass gate cantor sink shoulder'.split(' '))
  for (const view of ['l','p']) examine('reel/'+name+'-'+view);
const deltas = report.cases.map(c=>c.ms.paired);
report.crossings = { count:deltas.length, median:median(deltas), min:Math.min(...deltas), max:Math.max(...deltas) };
for (const name of ['broken-caravan','well-pool','cantors-chamber'])
  for (const view of ['d','l','p']) examine('zone/'+name+'-'+view);
console.log(JSON.stringify(report));
