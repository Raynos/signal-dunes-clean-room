import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { relative } from 'node:path';

const [root,file]=process.argv.slice(2);
if(!root||!file)throw Error('Expected a clean detached checkout and its full Vitest JSON report');
const cwd=realpathSync(root);
const git=(...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
if(git('status','--porcelain')||git('branch','--show-current'))throw Error('Run in a clean detached checkout');
const revision=git('rev-parse','HEAD');
const report=JSON.parse(readFileSync(file,'utf8'));
if(!report.success||!report.numPassedTests||report.numTotalTests!==report.numPassedTests)
  throw Error('Need a complete passing run');
const suites=new Map();
for(const suite of report.testResults){
  const name=relative(cwd,realpathSync(suite.name));
  if(!name.startsWith('test/')||suites.has(name)||!suite.assertionResults.length||suite.assertionResults.some(r=>r.status!=='passed'))
    throw Error('Missing or failed cases in '+name);
  suites.set(name,suite.assertionResults.length);
}
const paths=git('ls-files','test/*.test.ts').split('\n');
if(paths.length!==suites.size||paths.some(p=>!suites.has(p)))throw Error('Run all tracked suites');
const files=Object.fromEntries(paths.map(p=>[p,suites.get(p)]));
const receipt={revision,clean:true,passed:report.numPassedTests,failures:0,skipped:0,files};
writeFileSync('tools/plan/checks.json',JSON.stringify(receipt,null,2)+'\n');
console.log(revision,paths.length,'suites',receipt.passed,'passed');
