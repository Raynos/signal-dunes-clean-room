// Inject only on a frozen reel page, after chapter preparation. Hand the normal
// sound engine a stereo destination that advances with the simulation instead
// of the time taken to copy the pictures. No wall-clock device is accessed.
export async function startReelSound() {
  const engine = G.audio;
  const rate = 48000, seconds = 10, samples = rate * seconds, hz = 60;
  const origin = G.time.frame;
  if (engine.ctx || !__media.frozen || origin !== MEDIA.cur.start) throw Error('Expected the silent first pose');
  const ctx = new OfflineAudioContext(2, samples + 1024, rate);
  const AC = window.AudioContext;
  // The browser suspends the offline graph after each slice. These are
  // recorder boundaries, never playback interruptions for AudioPlayback.
  Object.defineProperty(ctx, 'state', {configurable:true, get:()=> 'running'});
  window.AudioContext = function () { return ctx; };
  try { engine.unlock(); } finally { window.AudioContext = AC; }
  if (engine.ctx !== ctx || !engine.bank?.workerOk) throw Error('No sound graph or sample worker');

  const bank = engine.bank;
  const ready = async () => {
    for (let n = 0; n < 1500; n++) {
      if (bank.failed.size || !bank.workerOk) throw Error('Sample worker failure');
      if (!bank.queued.size && !bank.inFlight.size) return;
      await new Promise(r=>setTimeout(r, 8));
    }
    throw Error('Sample queue did not settle');
  };
  await ready();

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
  const step=MEDIA.step;
  MEDIA.step=async (n=2) => {
    if (!Number.isInteger(n) || n<1 || tick+n>hz*seconds) throw Error('Unexpected tick count '+n);
    for (let i=0;i<n;i++) {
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
      await step.call(MEDIA,1);
      if (G.time.frame !== origin+tick || !__media.frozen) throw Error('Simulation moved during audio tick '+tick);
      const state=engine.music;
      if (score.at(-1)?.state!==state) score.push({f:tick,state});
      await ready();
    }
    return __media.frame;
  };
  window.__endReelSound=async () => {
    if (tick!==hz*seconds) throw Error('Unexpected sound duration');
    MEDIA.step=step;
    engine.startVoice=voice;
    await ctx.resume();
    const output=await rendered;
    delete ctx.state;
    if (engine.warned.size || !voices.length) throw Error('Silent or incomplete mix '+[...engine.warned].join(','));
    const left=output.getChannelData(0),right=output.getChannelData(1);
    const frames=new Float32Array(samples*2);
    let peak=0, energy=0, side=0;
    for (let k=0;k<samples;k++) {
      const a=left[k],b=right[k];
      frames[k*2]=a;frames[k*2+1]=b;
      peak=Math.max(peak,Math.abs(a),Math.abs(b));
      energy+=a*a+b*b;
      side+=(a-b)**2;
    }
    const rms=Math.sqrt(energy/(samples*2));
    if (!(peak>0 && peak<=1 && rms>.0001 && side>0)) throw Error('Check stereo output '+[peak,rms,side]);
    const bytes=new Uint8Array(frames.buffer), parts=[];
    for(let i=0;i<bytes.length;i+=16384)parts.push(String.fromCharCode(...bytes.subarray(i,i+16384)));
    return {pcm:btoa(parts.join('')),rate,samples,ticks:tick,worst,voices,score,peak,rms};
  };
}
