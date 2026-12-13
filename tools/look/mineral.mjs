// Compare the JPEG with its sibling taken in the same frozen frame
// without the target. Includes visible bloom and the shadow footprint.
import { spawnSync } from 'node:child_process';
import { basename } from 'node:path';

function pixels(path) {
  const r=spawnSync('magick',[path,'-colorspace','sRGB','-alpha','off','-depth','8','rgb:-'],{maxBuffer:48*1024*1024});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error(r.stderr.toString());
  return r.stdout;
}
const files=process.argv.slice(2);
if(!files.length)throw Error('Supply one or more proof/mineral-*-rock.jpg frames');
console.log('Frame'.padEnd(26),'changed%  cyan%  blue>247%  changed p10 p50 p90');
for(const path of files) {
  if(!path.endsWith('-rock.jpg'))throw Error('Expected the paired -rock.jpg view');
  const rgb=pixels(path.replace(/-rock.jpg$/,'.jpg')),rock=pixels(path),n=rgb.length/3;
  if(rock.length!==rgb.length)throw Error('Mismatched sizes');
  let changed=0,cyan=0,bright=0;
  const hist=new Uint32Array(256);
  for(let i=0;i<rgb.length;i+=3){
    const r=rgb[i],g=rgb[i+1],b=rgb[i+2];
    if(Math.max(Math.abs(r-rock[i]),Math.abs(g-rock[i+1]),Math.abs(b-rock[i+2]))<16)continue;
    ++changed;
    if(b>r+24&&g>r+12)++cyan;
    if(b>247)++bright;
    hist[Math.round(.2126*r+.7152*g+.0722*b)]++;
  }
  const percent=x=>(x*100/n).toFixed(2).padStart(7);
  function p(t){let sum=0;for(let i=0;i<hist.length;i++)if((sum+=hist[i])>=changed*t)return i;}
  console.log(basename(path,'-rock.jpg').padEnd(26),percent(changed),percent(cyan),percent(bright),'     ',p(.1),p(.5),p(.9));
}
