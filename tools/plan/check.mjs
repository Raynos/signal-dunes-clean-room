// From the project root: node tools/plan/check.mjs [--write]
// See docs/V2-PROGRESS.md for the evidence rules and the test receipt.
import { execFileSync } from 'node:child_process';
import { readFileSync,writeFileSync } from 'node:fs';
const read=path=>readFileSync(path,'utf8');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const spec=read('tools/plan/outcomes.txt').trim().split('\n');
const receipt=JSON.parse(read('tools/plan/checks.json'));
const output='docs/V2-PROGRESS.md',repo='https://github.com/Raynos/signal-dunes-clean-room';
const prefix=sha=>git('rev-parse','--verify',sha+'^{commit}');
const revision=prefix(receipt.revision);
if(!receipt.clean || !receipt.passed || receipt.failures || receipt.skipped)
  throw Error('Need a clean test run');
git('merge-base','--is-ancestor',revision,'HEAD');
const stage=[],ids=new Set(), labels={D:'Done',P:'Partial',O:'Open'};
const changes=new Map(), short=revision.slice(0,7);
const commit=sha=>'[`'+sha.slice(0,7)+'`]('+repo+'/commit/'+sha+')';
const count=(rows,status)=>rows.filter(r=>r.state===status).length;
function inspect(path){
  if(!changes.has(path)){
    const hash=git('log','-1','--format=%H',revision,'--',path);
    if(!hash)throw Error('No file history at this revision for '+path);
    git('cat-file','-e',revision+':'+path);
    changes.set(path,hash);
  }
  return changes.get(path);
}
for(const line of spec){
  if(!line||line.startsWith('//'))continue;
  if(line.startsWith('#')){
    const [name,scope]=line.slice(1).trim().split('|');
    stage.push({name,scope,rows:[]});continue;
  }
  const [id,state,criterion,src,proof,notes]=line.split('|');
  if(line.split('|').length!==6||ids.has(id)||!labels[state]||!criterion||!notes)throw Error(line);
  ids.add(id);
  if(state!=='O' && (!src||!proof))throw Error('Missing evidence for '+id);
  const link=(path,title)=>'['+title+']('+repo+'/blob/'+revision+'/'+path+')';
  const code=src?link(src,'source')+' '+commit(inspect(src)):'—';
  let evidence='—';
  if(proof){
    inspect(proof);
    let title='record';
    if(proof.endsWith('.test.ts')){
      if(!receipt.files[proof])throw Error('No successful test receipt for '+proof);
      title=proof.slice(5,-8)+' tests';
    }else if(!proof.startsWith('docs/'))throw Error('Invalid record '+proof);
    evidence=link(proof,title);
  }
  stage.at(-1).rows.push({id,state,criterion,code,evidence,notes});
}
const tracks=stage.slice(0,8), extras=stage.at(-1);
if(stage.length!==9||extras.rows.length!==10)throw Error('Expected eight work orders and a ten-item focus list');
const all=tracks.flatMap(s=>s.rows);
const counts=rows=>[rows.length,...Object.keys(labels).map(l=>count(rows,l))];
const done=tracks.filter(t=>t.rows.every(r=>r.state==='D')).length;
const passed=Object.values(receipt.files).reduce((a,b)=>a+b,0);
if(passed!==receipt.passed)throw Error('Test count mismatch');
const doc=[
  '# Signal Dunes V2 · Progress by outcome',
  '',
  '**'+count(all,'D')+' of '+all.length+' outcomes verified** · '+count(all,'P')+' partial · '+count(all,'O')+' open · **'+done+'/8 work orders closed**.',
  '',
  'The [next ten](#next-ten) have **'+count(extras.rows,'D')+'/10** verified. They refine existing outcomes and are counted separately.',
  '',
  '## How to read the board',
  '',
  'The [game plan](V2-PLAN.md) describes the experience. The [eight work orders](REMASTER-PLAN.md#1-the-work-order) set the boundaries. Each row below asks for one result. These rows are a retrospective breakdown, created on 14 December. They count outcomes equally. They do not estimate time remaining or predict the review score.',
  '',
  '- **Done** means a committed implementation and evidence covering the stated check. An automated check can close a mechanical claim. A screenshot can close a visible feature. Neither establishes that a person enjoyed it.',
  '- **Partial** means some evidence exists and the last column identifies the missing check or work. **Open** means the stated check still needs evidence. Both count as zero done.',
  '- A work order closes when every row in that order is done. The same fight can have distinct checks for the mechanic, camera and independent play. A second pass on a row earns no extra credit.',
  '',
  'Audited at '+commit(revision)+'. '+passed.toLocaleString('en-US')+' tests passed across '+Object.keys(receipt.files).length+' suites in a detached checkout. [Receipt](../tools/plan/checks.json). Each source hash is the latest change to that file through the audited build. Older capture reports retain the build and limitations of the actual run. Links to a test cover the named behavior only. Desktop browser touch runs use emulation.',
  '',
  '## Work orders',
  '',
  '| Work order | Rows | Done | Partial | Open |',
  '|---|---:|---:|---:|---:|',
  ...tracks.map(s=>'| '+s.name+' | '+counts(s.rows).join(' | ')+' |'),
  '| **Total** | '+counts(all).map(v=>'**'+v+'**').join(' | ')+' |',
  ''
];
for(const s of stage){
  doc.push('## '+s.name,'',s.scope,'',
    '| ID | State | Check | Code | Evidence | Result or outstanding work |',
    '|---|---|---|---|---|---|');
  for(const row of s.rows)
    doc.push('| '+[row.id,labels[row.state],row.criterion,row.code,row.evidence,row.notes].join(' | ')+' |');
  doc.push('');
}
doc.push('## Updating this record','','Keep IDs and checks stable. Record scope changes alongside any new rows. Refresh the [receipt and source rows](../tools/plan/README.md) after a clean run. The checker tests revision ancestry, paths and suite results. Deciding whether proof meets a check requires review.','');
const generated=doc.join('\n');
if(process.argv.includes('--write'))writeFileSync(output,generated);
else if(read(output)!==generated)throw Error('Stale board. Run node tools/plan/check.mjs --write');
console.log(short,doc[2],doc[4]);
