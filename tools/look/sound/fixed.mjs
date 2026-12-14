// Start on a reel page at the end of chapter preparation. Hand the normal
// sound engine a stereo destination that advances with the simulation instead
// of the time taken to copy the pictures. No wall-clock device is accessed.
export function startReelSound() {
  const engine = G.audio;
  const rate = 48000, seconds = 10, samples = rate * seconds, hz = 60;
  const origin = G.time.frame;
  if (engine.ctx || __media.beforeFrame) throw Error('Expected a single audio graph');
  // The longest possible lead is the wait for the Singer to surface (20 s).
  // Let the four hands and the call into the sand start before frame zero.
  const ctx = new OfflineAudioContext(2, samples + 21 * rate, rate);
  const AC = window.AudioContext;
  // The browser suspends the offline graph after each slice. These are
  // recorder boundaries, never playback interruptions for AudioPlayback.
  Object.defineProperty(ctx, 'state', {configurable:true, get:()=> 'running'});
  window.AudioContext = function () { return ctx; };
  try { engine.unlock(); } finally { window.AudioContext = AC; }
  if (engine.ctx !== ctx || !engine.bank?.workerOk) throw Error('No sound graph or sample worker');

  const bank = engine.bank;
  const ready = async () => {
    for (let n = 0; n < 600; n++) {
      if (bank.failed.size || !bank.workerOk) throw Error('Sample worker failure');
      if (!bank.pending) return;
      await __media.wallDelay(10);
    }
    throw Error('Sample queue did not settle');
  };
  const voices=[], score=[];
  const voice=engine.startVoice;
  engine.startVoice=function(...args) {
    const previous=this.voices.at(-1);
    const result=voice.apply(this,args);
    const v=this.voices.at(-1);
    if (v && v!==previous) voices.push({f:G.time.frame-origin,id:v.id,t:v.start});
    return result;
  };
  let rendered, tick=0, worst=0;
  __media.beforeFrame=async () => {
    if (G.time.frame !== origin+tick) throw Error('Simulation moved during sound tick '+tick);
    await ready();
    const state=engine.music;
    if (score.at(-1)?.state!==state) score.push({f:tick,state});
    // Quantisation is local to this boundary. Never add the error to
    // the next deadline. The clock is the absolute simulation tick.
    const t=++tick/hz;
    const end=ctx.suspend(t);
    if (!rendered) rendered=ctx.startRendering();
    else await ctx.resume();
    await end;
    const error=Math.round(Math.abs(ctx.currentTime-t)*rate);
    if (error>=128) throw Error('Lost audio clock at '+tick+' by '+error+' samples');
    worst=Math.max(worst,error);
  };
  window.__endReelSound=async () => {
    const prelude=MEDIA.cur.start-origin, offset=prelude*rate/hz;
    if (__media.frameError || !__media.frozen || prelude<0 || tick-prelude!==hz*seconds ||
      G.time.frame!==tick+origin) throw Error('Unexpected sound duration '+__media.frameError);
    __media.beforeFrame=null;
    await ready();
    engine.startVoice=voice;
    await ctx.resume();
    const output=await rendered;
    delete ctx.state;
    if (engine.warned.size || !voices.length) throw Error('Silent or incomplete mix '+[...engine.warned].join(','));
    const left=output.getChannelData(0),right=output.getChannelData(1);
    const frames=new Float32Array(samples*2);
    let peak=0, energy=0, side=0;
    for (let k=0;k<samples;k++) {
      const a=left[offset+k],b=right[offset+k];
      frames[k*2]=a;frames[k*2+1]=b;
      peak=Math.max(peak,Math.abs(a),Math.abs(b));
      energy+=a*a+b*b;
      side+=(a-b)**2;
    }
    const rms=Math.sqrt(energy/(samples*2));
    if (!(peak>0 && peak<=1 && rms>.0001 && side>0)) throw Error('Check stereo output '+[peak,rms,side]);
    const bytes=new Uint8Array(frames.buffer), parts=[];
    for(let i=0;i<bytes.length;i+=16384)parts.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
    const heard=voices.map(v=>({id:v.id,f:v.f-prelude,t:v.t-prelude/hz})).filter(v=>v.t>=0 && v.t<seconds);
    const states=score.filter((s,i)=>s.f>prelude || (score[i+1]?.f??Infinity)>prelude)
      .map(s=>({state:s.state,f:Math.max(0,s.f-prelude)}));
    return {pcm:btoa(parts.join('')),rate,samples,prelude,ticks:tick-prelude,worst,voices:heard,score:states,peak,rms};
  };
}
