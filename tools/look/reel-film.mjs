// Assemble the ten continuous paired takes produced by lenses.mjs.
// node tools/look/reel-film.mjs shots/road shots/crossings.mp4
// Keep the raw pictures intact. All annotation sits below the game.
// No retiming, crop, synthetic in-between frames or changes of exposure.
import { execFileSync as exec } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, openSync, closeSync, writeSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';

const chapters = [
  ['wreck','Salt Road'], ['market','Lastwater'], ['razor','Threadneedle'],
  ['clatter','Old Clatter'], ['cradle','The Cradle'], ['glass','Prism Tyrant'],
  ['gate','Red Gate'], ['cantor','The Cantor'], ['sink','The Sink'], ['shoulder','The Crown']
];
const buttons = {jump:'Jump', alt:'Lash', lock:'Lock', attack:'Strike', dash:'Dash', slide:'Slide', interact:'Use'};
const [source='shots/road', dest='shots/crossings.mp4', ...only] = process.argv.slice(2);
const shots = only.length ? chapters.filter(([id])=>only.includes(id)) : chapters;
assert(!only.length || shots.length===only.length,'Unknown or duplicate chapter');
const dir = resolve(source,'reel');
const film = resolve(dest);
const json = p=>JSON.parse(readFileSync(p,'utf8'));
const w=804, h=76, bytes=w*h*3, fps=30, count=300, ticks=600;

function validate(id){
  const root=join(dir,id+'-p');
  const {run,errors,viewport,sequence,sound} = json(root+'.json');
  assert.deepEqual(viewport.slice(0,2),[402,874],id+' viewport');
  assert.deepEqual(errors,[],id+' browser errors');
  assert(run.ticks===ticks && run.end-run.start===ticks && run.holds===0,id+' simulation drift');
  assert.deepEqual(run.motion,{fps,frames:count,paired:true},id+' needs --pair --motion');
  const trace=json(root+'.inputs.json');
  assert(trace.length===ticks && trace.every((s,i)=>s.f===i+1 && s.hold===false &&
    [s.move,s.look,s.pos,s.eye].every(v=>v.every(Number.isFinite))),id+' bad trace');
  const actions=Object.keys(buttons).filter(k=>trace.some(s=>s.held.includes(k)));
  assert(actions.length<=4 && trace.every(s=>s.held.every(k=>actions.includes(k))),id+' unknown actions');
  const path=root+'-frames';
  const check=new Map();
  for(const beat of sequence) {
    const f=beat.frame??Number(beat.beat);
    if(f%2===0 && f<ticks)check.set(f,root+'-'+beat.beat);
  }
  assert(check.has(0) && check.size>=2,id+' needs paired checkpoints');
  const last=[];
  for(let i=0;i<count;i++){
    const frame=join(path,String(i).padStart(3,'0'));
    for(const [n,ext] of ['.jpg','-hud.jpg'].entries()){
      const data=readFileSync(frame+ext);
      assert(data.readUInt16BE(0)===0xffd8 && data.readUInt16BE(data.length-2)===0xffd9,id+' truncated picture at '+i);
      assert(!last[n]?.equals(data),id+' repeated '+ext+' at '+i);
      if(n)assert(!last[0].equals(data),id+' missing HUD at '+i);
      if(check.has(i*2))assert(data.equals(readFileSync(check.get(i*2)+ext)),id+' checkpoint drift at '+i);
      last[n]=data;
    }
  }
  if (sound) {
    assert.equal(sound.rate,48000,id);
    assert.equal(sound.samples,480000,id);
    assert(sound.ticks===ticks && sound.worst<128 && sound.worst>=0,id+' sound clock');
    assert(sound.voices.length>0 && sound.score.length>0,id+' missing cues');
    assert(trace.every(t=>t.draws[0]<=184 && t.draws[1]<=671000),id+' phone budget');
    const pcm=readFileSync(root+'.f32le');
    assert.equal(pcm.length,sound.samples*8,id+' missing sound');
    let peak=0, energy=0;
    for(let i=0;i<pcm.length;i+=4){
      const v=pcm.readFloatLE(i);
      peak=Math.max(peak,Math.abs(v));
      energy+=v*v;
    }
    assert(peak===sound.peak && peak<=1 && Math.abs(Math.sqrt(energy/(sound.samples*2))-sound.rms)<1e-7,id+' sound mismatch');
    // A single gain for the entire film leaves headroom for AAC. Fade
    // only at the cuts to prevent clicks. No changes to timing or mix.
    for(let i=0;i<sound.samples;i++) {
      const scale=10**(-3.5/20)*Math.min(1,i/240,(sound.samples-1-i)/960);
      for(const j of [8*i,8*i+4]) pcm.writeFloatLE(pcm.readFloatLE(j)*scale,j);
    }
    return {id,path,trace,actions,pcm};
  }
  return {id,path,trace,actions};
}

function pickFont(env,mac,linux) {
  const file=[process.env[env],'/System/Library/Fonts/Supplemental/'+mac+'.ttf',
    '/usr/share/fonts/truetype/dejavu/'+linux+'.ttf'].find(p=>p&&existsSync(p));
  assert(file,'Set '+env+' to a TrueType font');
  return file;
}
const serif=pickFont('REEL_SERIF','Georgia','DejaVuSerif');
const sans=pickFont('REEL_SANS','Arial Bold','DejaVuSans-Bold');
const gold='#efc27a', white='#f7ebd4', dim='#bec5d0';
const label=(font,size,color,x,y,s)=>['-font',font,'-pointsize',size,'-fill',color,'-annotate','+'+x+'+'+y,s];
// Rasterize only the underneath key. Lit bars record the last pair
// of ticks. A 0.3 s decay lets the eye follow a single-tick button.
function strip({id,trace,actions},title,path) {
  const base=exec('magick',['-size',w+'x'+h,'xc:#131925','-gravity','West',
    ...label(sans,12,gold,18,-17,'SIGNAL DUNES     /     '+String(chapters.findIndex(([k])=>k===id)+1).padStart(2,'0')),
    ...label(serif,26,white,16,8,title),
    ...label(sans,14,dim,230,0,'Move'), ...label(sans,14,dim,344,0,'Look'),
    ...actions.flatMap((a,i)=>label(sans,16,white,469+82*i,-4,
      id==='cradle'&&a==='slide'?'Dive':buttons[a])),
    '-depth',8,'rgb:-'].map(String));
  assert.equal(base.length,bytes,'strip dimensions');
  const brush=Buffer.alloc(bytes);
  const amber=[243,185,94], cyan=[123,224,223], muted=[68,81,99];
  function pixel(x,y,rgb,k=1) {
    const j=(y*w+x)*3;
    for(let n=0;n<3;n++)brush[j+n]+=Math.round(k*(rgb[n]-brush[j+n]));
  }
  function line(x,y,length,high,ink,k) {
    for(let row=y;row<y+high;row++)for(let i=x;i<x+length;i++)pixel(i,row,ink,k);
  }
  function disk(x,y,r,ink) {
    for(let j=Math.floor(y-r);j<=y+r+1;j++)for(let i=Math.floor(x-r);i<=x+r+1;i++){
      const k=Math.min(1,r+.5-Math.hypot(i-x,j-y));
      if(k>0)pixel(i,j,ink,k);
    }
  }
  function pad(x,dx,dy,ink) {
    const scale=15/Math.max(1,Math.hypot(dx,dy));
    disk(x,37,22,muted);
    disk(x,37,20.5,[28,37,52]);
    disk(x+dx*scale,37+dy*scale,5.7,ink);
  }
  const pressed=new Map(), fd=openSync(path,'w');
  try{
    for(let i=0;i<count;i++){
      const t=i*2;
      base.copy(brush);
      for(let k=Math.max(1,t-1);k<=t;k++)for(const a of trace[k-1].held)pressed.set(a,k);
      const {move,look}=trace[t-1]??{move:[0,0],look:[0,0]};
      pad(303,move[0],-move[1],amber);
      pad(415,-look[0]*20,-look[1]*20,cyan);
      actions.forEach((a,j)=>{
        const x=469+82*j, age=t-(pressed.get(a)??-20);
        line(x,52,58,4,muted);
        if(age<18)line(x,50,58,8,amber,Math.min(1,(18-age)/14));
      });
      line(0,h-3,w,3,muted);
      line(0,h-3,Math.round(w*i/(count-1)),3,amber);
      assert.equal(writeSync(fd,brush),bytes);
    }
  } finally { closeSync(fd); }
}

const ffmpeg = (...args)=>exec('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y',...args],
  {stdio:['ignore','inherit','inherit']});
const tmp=mkdtempSync(join(tmpdir(),'signal-reel-'));
try{
  const validated=shots.map(([id])=>validate(id));
  const table=['ffconcat version 1.0'], metadata=[';FFMETADATA1','title=Signal Dunes  /  Ten seconds on the road'];
  const bar=join(tmp,'inputs.rgb');
  const stereo=validated.some(p=>p.pcm), trackPath=join(tmp,'mix.f32le');
  if(stereo) {
    assert(validated.every(p=>p.pcm),'Every chapter needs its own sound');
    writeFileSync(trackPath,Buffer.concat(validated.map(p=>p.pcm)));
  }
  for(const [i,part] of validated.entries()){
    const {id,path}=part, title=shots[i][1];
    strip(part,title,bar);
    const out=join(tmp,id+'.mp4');
    const jpg=suffix=>['-threads','1','-framerate',String(fps),'-i',join(path,'%03d'+suffix+'.jpg')];
    ffmpeg(...jpg('-hud'),...jpg(''),
      '-f','rawvideo','-pix_fmt','rgb24','-s',w+'x'+h,'-framerate',String(fps),'-i',bar,
      '-filter_complex_threads','2','-filter_complex',
      '[0:v][1:v]hstack=inputs=2,scale=in_range=full:out_range=tv,format=yuv420p[game];'+
      '[2:v]format=yuv420p[key];[game][key]vstack=inputs=2:shortest=1,setsar=1[v]',
      '-map','[v]','-an','-c:v','libx264','-threads','3','-preset',stereo?'medium':'fast','-crf',stereo?'24':'26',out);
    table.push('file '+basename(out));
    metadata.push('[CHAPTER]','TIMEBASE=1/1000','START='+i*10000,'END='+(i+1)*10000,'title='+title);
    console.log(id,part.actions.join(' '));
  }
  writeFileSync(join(tmp,'cuts'),table.join('\n')+'\n');
  writeFileSync(join(tmp,'notes'),metadata.join('\n')+'\n');
  mkdirSync(dirname(film),{recursive:true});
  ffmpeg('-f','concat','-i',join(tmp,'cuts'),'-f','ffmetadata','-i',join(tmp,'notes'),
    ...(stereo?['-f','f32le','-ar','48000','-ac','2','-i',trackPath]:[]),
    '-map','0:v:0','-map_metadata','1','-map_chapters','1','-c:v','copy',
    ...(stereo?['-map','2:a:0','-c:a','aac','-b:a','192k']:[]),'-movflags','+faststart',film);
  if(stereo) {
    const {streams}=JSON.parse(exec('ffprobe',['-v','error','-select_streams','a','-show_streams',
      '-print_format','json',film],{encoding:'utf8'}));
    assert.equal(streams.length,1);
    const [audio]=streams;
    assert.equal(audio.channels,2);
    assert.equal(Number(audio.sample_rate),48000);
    assert.equal(Number(audio.start_time),0);
    assert.equal(Number(audio.duration),10*shots.length);
    const pcm=exec('ffmpeg',['-loglevel','error','-nostdin','-i',film,'-map','0:a:0','-f','f32le','-'],
      {maxBuffer:shots.length*48000*10*8+65536});
    assert.equal(pcm.length,shots.length*48000*10*8,'Decoded audio duration');
    let peak=0;
    for(let n=0;n<pcm.length;n+=4)peak=Math.max(peak,Math.abs(pcm.readFloatLE(n)));
    assert(peak>.01 && peak<1,'Decoded peak '+peak);
    console.log('Verified stereo track',audio.duration,'decoded peak',peak.toFixed(3));
  }
  const probe=JSON.parse(exec('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_streams',
    '-show_chapters','-print_format','json',film],{encoding:'utf8'}));
  const [track]=probe.streams;
  assert.equal(track.width,w);
  assert.equal(track.height,874+h);
  assert.equal(Number(track.nb_read_frames),count*shots.length);
  assert.equal(Number(track.duration),10*shots.length);
  assert.equal(track.avg_frame_rate,fps+'/1');
  assert.deepEqual(probe.chapters.map(c=>[c.tags.title,Number(c.start_time)]),shots.map((s,i)=>[s[1],i*10]));
  console.log('Verified',track.nb_read_frames,'paired frames in',track.duration,'seconds',film);
} finally { rmSync(tmp,{recursive:true,force:true}); }
