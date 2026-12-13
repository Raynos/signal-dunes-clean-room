// Observe the room after each rendered frame, keeping transitions in the
// observer's closure. No input or contact is supplied by this check.
import { Desktop, delay } from './desktop.mjs';

function observeRoad(seconds) {
  return new Promise((resolve,reject)=>{
    const start=G.time.now,wall=performance.now();
    const record={frames:0,skipped:0,peak:0,peakWarnings:0,minHp:Infinity,maxLevel:0,
      furthest:G.motor.pos.z,firstCue:null,shortestCue:null,transitions:[]};
    const now=()=>Math.round(G.time.now*1000)/1000;
    let prev,frame;
    function measure() {
      try{
        const p=G.motor.pos,th=G.threats,cues=th.warnings;
        record.frames++;
        if(frame!=null)record.skipped+=Math.max(0,G.time.frame-frame-1);
        frame=G.time.frame;
        record.minHp=Math.min(record.minHp,G.rpg.hp);
        record.furthest=Math.min(record.furthest,p.z);
        record.peak=Math.max(record.peak,th.count);
        record.peakWarnings=Math.max(record.peakWarnings,cues.length);
        if(cues.length&&!record.firstCue)record.firstCue=now();
        for(const cue of cues)record.shortestCue=Math.min(record.shortestCue??Infinity,cue.duration);
        const active=[];
        for(const a of G.actors.list){
          if(a.faction!=='hostile'||!a.alive||!a.targetable||a.kind==='target')continue;
          if(Math.hypot(p.x-a.pos.x,p.z-a.pos.z)<18)record.maxLevel=Math.max(record.maxLevel,a.level);
          if(a.mode==='combat'||a.tag==='ms01_skitters')active.push([a.id,a.name,a.level,a.hp,a.mode,a.atk?.id,a.atkPh,a.token]);
        }
        const row={hp:G.rpg.hp,held:th.count,cues:cues.map(c=>[c.source,c.kind]),active};
        const key=JSON.stringify(row);
        if(key!==prev)record.transitions.push({at:now(),frame,x:p.x,z:p.z,...row});
        prev=key;
        if(G.time.now-start>=seconds||p.z<54||!G.player.alive)resolve({...record,start,end:now()});
        else if(performance.now()-wall>seconds*2000+12000)reject(Error('Road observation timed out'));
        else requestAnimationFrame(measure);
      }catch(e){reject(e);}
    }
    measure();
  });
}

async function inspect(d,phase,seconds) {
  const row=await d.page.eval('('+observeRoad+')('+seconds+')');
  d.log('opening-'+phase,row);
  const {transitions,...summary}=row;
  d.log('opening',{phase,...summary,changes:transitions.length},true);
  return row;
}

function quiet(row,minimum) {
  if(row.end-row.start<minimum-.002||row.minHp!==120||row.peak||row.peakWarnings)
    throw Error('Unsafe opening or interrupted observation');
}

export async function opening(d,options) {
  if(!options.fresh||options.reload)throw Error('Opening observation requires a new profile');
  quiet(await inspect(d,'idle',120),120);
  await d.shot('idle');
  await d.pause();
  await delay(520);
  if((await d.read())?.panel!=='pause')throw Error('Pause did not open');
  await d.shot('paused');
  if(!await d.button('close'))await d.tap('Escape');
  await delay(400);
  quiet(await inspect(d,'resume',10),10);
  await d.checkpoint('before-continue');
  await d.pause();
  d.page.close();
  const fresh=await Desktop.open({...options,reload:true,fresh:false});
  try{
    quiet(await inspect(fresh,'continue',10),10);
    await fresh.shot('after-continue');
    return fresh;
  }catch(e){fresh.page.close();throw e;}
}

export async function firstRoad(d) {
  const row=await inspect(d,'walk',90);
  if(row.furthest>=54||!row.firstCue||row.peak>1||row.peakWarnings>1||
     row.shortestCue<.6||row.maxLevel>=3||row.minHp<=0)throw Error('Check first road trace');
}
