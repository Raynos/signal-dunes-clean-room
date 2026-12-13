// Matched view comparison. Also run twice on the same revision to establish the noise floor.
// node tools/look/diff.mjs shots/a shots/b
import { spawnSync } from 'node:child_process';
import {join} from 'node:path';
import {readFileSync, mkdirSync} from 'node:fs';
const [, , a, b]=process.argv;
const rows=dir=>JSON.parse(readFileSync(join(dir,'lenses.json')));
const first=rows(a);
for(const item of rows(b)){
  const before=first.find(x=>x.name===item.name);
  if(!before)continue;
  const paths=[a,b].map(dir=>join(dir,item.name+'.jpg'));
  const diff=spawnSync('magick',['compare','-metric','RMSE',...paths,'null:'],{encoding:'utf8'});
  if(diff.error)throw diff.error;
  if(diff.status>1)throw Error(diff.stderr);
  const rmse=Number(diff.stderr.match(/\(([^)]+)\)/)?.[1]);
  console.log(item.name, item.total[0]-before.total[0], item.total[1]-before.total[1], rmse);
  if(rmse>0.001){
    mkdirSync(join(b,'diff'),{recursive:true});
    const plate=spawnSync('magick',[...paths,'-compose','Difference','-composite','-evaluate','Multiply','8',join(b,'diff',item.name.replaceAll('/','-')+'.png')]);
    if(plate.status)throw Error(plate.stderr);
  }
}
