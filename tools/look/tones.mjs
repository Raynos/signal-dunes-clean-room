// node tools/look/tones.mjs shots/a/proof/narrows-l-*.jpg
// Report encoded luma on matching camera frames. Include near-black
// coverage, streaks of violet shadow and bands with recoverable detail.
// JPEGs are evidence of player-facing contrast, not scene photometry.
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';
const files=process.argv.slice(2);
if(!files.length)throw Error('Supply one or more matched frames');
console.log('Frame'.padEnd(32),'p05   p50   p95   Y<12%   G<7 in red/blue%   Y>247%');
for(const file of files) {
  const result=spawnSync('magick',[file,'-colorspace','sRGB','-alpha','off','-depth','8','rgb:-'],{maxBuffer:48*1024*1024});
  if(result.error)throw result.error;
  if(result.status!==0)throw Error(result.stderr.toString());
  const rgb=result.stdout, n=rgb.length/3;
  const h=new Uint32Array(256);
  let lost=0, burned=0, tint=0;
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2], luminance=Math.round(r*.2126+g*.7152+b*.0722);
    h[luminance]++;
    if(luminance<12)lost++;
    if(luminance>247)burned++;
    if(g<7 && r>25 && b>20)tint++;
  }
  function p(f) {
    let t=0;
    for(let i=0;i<256;i++)if((t+=h[i])>=f*n)return String(i).padStart(4);
  }
  const pct=(num,k=7)=>(100*num/n).toFixed(2).padStart(k);
  console.log(basename(file,'.jpg').padEnd(32),p(.05),p(.5),p(.95),pct(lost),pct(tint,12),pct(burned,12));
}
