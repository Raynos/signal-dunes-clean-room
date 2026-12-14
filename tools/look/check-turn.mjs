// The original and corrected approaches use the same four seconds of look input.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const data = JSON.parse(gunzipSync(readFileSync(process.argv[2] ?? 'docs/look/critic/r54/turns.json.gz')));
function visible(p) {
  return p?.length === 4 && p[3] === false && p.slice(0,3).every(v=>Number.isFinite(v) && Math.abs(v)<=1);
}
for (const sign of [-1,1]) for (const view of ['p','l','d']) {
  const name = (sign<0?'left-':'right-')+view;
  const {before,after} = data[name];
  for (const trace of [before,after]) {
    assert(trace.length>=241);
    assert(trace.every((o,i)=>o.f===295+i && o.lock!=null && o.lock===trace[0].lock));
    for(let i=1;i<=240;i++) assert(Math.abs(trace[i].yaw-trace[i-1].yaw-sign*Math.PI/120)<1e-5,name+' at '+i);
  }
  const lost = before.slice(0,241).filter(o=>!visible(o.shell)).length;
  assert.equal(after.length,341);
  for (const o of after) {
    const where = name+' at '+o.f;
    assert.equal(o.solid,false,where);
    assert(visible(o.body) && visible(o.head) && visible(o.shell),where);
  }
  console.log(name, lost,'misses before, 241 turn + 100 return samples clear');
}
