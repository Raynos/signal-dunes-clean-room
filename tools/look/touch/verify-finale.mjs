// Audit a retained, unbroken pilot trace, including the pre-intercept checkpoint.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const dir = process.argv[2] ?? 'docs/look/critic/r52';
const save = JSON.parse(readFileSync(join(dir,'before.json'),'utf8')).sections;
assert.equal(save.quests.quests.find(q=>q.status==='active' && q.id==='main_09_mountain_walks')?.stepId,'climb_out');
assert.equal(save.happenings.intercept,null);
assert.equal(save.journey.deaths,0);
assert.equal(save.rpg.level,14);

const trace = name => gunzipSync(readFileSync(join(dir,name+'.jsonl.gz'))).toString().trim().split('\n').map(line=>JSON.parse(line));
for (const [layout,file,count,bank] of [['portrait','portrait',66,'rib_r'],['landscape','left-rib',56,'rib_l']]) {
  const events = trace(file);
  const all = kind => events.filter(e=>e.kind===kind);
  const one = kind => {
    const rows=all(kind);
    assert.equal(rows.length,1,kind);
    return rows[0];
  };
  assert.equal(one('orientation').orientation,layout);
  assert.equal(one('continued').step,'climb_out');
  assert.equal(one('sink-entry').entrance,'sink_resume');
  for(const kind of ['new','blocker','death','release-failed']) assert.equal(all(kind).length,0,kind);
  const states = all('state');
  assert(states.every(s=>s.hp>0 && s.panel!=='death' && s.layout===layout));
  assert(events.every((e,i)=>!i || Date.parse(e.at)>=Date.parse(events[i-1].at)));
  const changes = states.filter((s,i)=>s.step && s.step!==states[i-1]?.step);
  assert.deepEqual(changes.map(s=>s.step),['climb_out','it_walks','call','legs','chest','crown','fall','victory','epilogue']);
  assert.equal(changes[6].mountain.support,'gap');
  const end=one('journey-record').record;
  assert.equal(end.deaths,0);
  assert.equal(end.level,15);
  assert.deepEqual(one('journey-record-revisited').record,end);
  assert.equal(one('credits-return').method,'finished roll');
  assert.equal(one('finish').blocked,false);
  assert.deepEqual(one('finish').exceptions,[]);
  assert.equal(events.at(-1).kind,'finish');
  assert.equal(changes[5].mountain.support,bank);
  assert.equal(all('mountain-shot').length,count);
  if (layout === 'landscape') {
    const reload = trace('reload');
    assert.deepEqual(reload.map(e=>e.kind),['orientation','continued','goal','journey-record','credits-return','journey-record-revisited','finish']);
    assert.equal(reload[0].orientation,layout);
    assert.deepEqual(reload[3].record,end);
    assert.deepEqual(reload[5].record,end);
    assert.equal(reload[6].blocked,false);
    assert.deepEqual(reload[6].exceptions,[]);
  }
  console.log({layout,steps:changes.map(s=>[s.step,s.at,Math.round(s.hp)]),
    shots:all('mountain-shot').length,ledges:all('mountain-ledge').map(e=>e.ledge),end});
}
