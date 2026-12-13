// Record the actual stereo output after the game's limiter. The tap has no connection back into it.
export const installOutputTap = `(${function installOutputTap() {
  const Context = window.AudioContext ?? window.webkitAudioContext;
  if (!Context) return;
  const create = Context.prototype.createDynamicsCompressor;
  const counts = new WeakMap();
  const proof = window.__mixProof = { events: [], levels: [], attempts: [] };
  Context.prototype.createDynamicsCompressor = function () {
    const node = create.call(this);
    const count = (counts.get(this) ?? 0) + 1;
    counts.set(this, count);
    if (count === 2) {
      proof.context = this;
      proof.output = node;
      this.addEventListener('statechange', () => proof.attempts.push([performance.now(), 'state', this.state]));
      for (const method of ['resume', 'suspend']) {
        const original = this[method].bind(this);
        this[method] = () => {
          proof.attempts.push([performance.now(), method, this.state]);
          return original();
        };
      }
    }
    return node;
  };
}})()`;

const start = `(${function start() {
  const proof = window.__mixProof;
  if (!proof?.output || proof.recorder) return false;
  const ctx = proof.context;
  const stream = ctx.createMediaStreamDestination();
  const split = ctx.createChannelSplitter(2);
  const ears = Array.from({ length: 2 }, (_, channel) => {
    const reader = ctx.createAnalyser();
    reader.fftSize = 2048;
    split.connect(reader, channel);
    return { reader, buffer: new Float32Array(reader.fftSize) };
  });
  proof.output.connect(stream);
  proof.output.connect(split);
  const recorder = proof.recorder = new MediaRecorder(stream.stream, { audioBitsPerSecond: 128_000 });
  const chunks = [];
  recorder.ondataavailable = event => chunks.push(event.data);
  proof.file = new Promise(resolve => {
    recorder.onstop = () => {
      const data = new FileReader();
      data.onload = () => resolve(data.result.split(',')[1]);
      data.readAsDataURL(new Blob(chunks, { type: recorder.mimeType }));
    };
  });
  proof.zero = ctx.currentTime;
  proof.started = performance.now();
  proof.marker = (type, data) => proof.events.push({ t: ctx.currentTime - proof.zero, type, ...data });
  for (const type of ['world:interact', 'world:spire', 'story:cue', 'boss:phase', 'boss:cine', 'boss:core', 'boss:defeated', 'game:pause']) {
    G.events.on(type, payload => proof.marker(type, payload));
  }
  G.events.on('fx:spawn', fx => {
    if (/^(cantor|uzur|rusk|signal|clatter|wake)_/.test(fx.kind)) proof.marker('fx', fx);
  });
  G.events.on('combat:swing', event => proof.marker('swing', { who: event.attacker.name, weapon: event.weapon }));
  G.events.on('combat:hit', event => proof.marker('hit', { who: event.attacker?.name, target: event.target?.name, kind: event.kind, amount: event.amount }));
  const play = G.audio.play;
  G.audio.play = function (id, options) {
    if (/^(voice|spire|bell|clatter|cantor|rusk|tell|uzur)_/.test(id) || id === 'work_anvil') proof.marker('source', { id, ...options });
    return play.call(this, id, options);
  };
  const original = G.audio.startVoice;
  if (original) {
    G.audio.startVoice = function (id, recipe, buffer, gain, pan, lowpass, rate, delay, ...rest) {
      proof.marker('voice', { id, duration: buffer.duration / rate, gain, pan, lowpass, delay,
        ear: { ...G.audio.listener } });
      return original.call(this, id, recipe, buffer, gain, pan, lowpass, rate, delay, ...rest);
    };
  }
  recorder.start();
  let previousCaption = '';
  const caption = document.querySelector('.w-caption');
  proof.timer = setInterval(() => {
    for (const { reader, buffer } of ears) reader.getFloatTimeDomainData(buffer);
    const a = ears[0].buffer, b = ears[1].buffer;
    let left = 0, right = 0, difference = 0, peak = 0;
    for (let i = 0; i < a.length; i++) {
      left += a[i] ** 2;
      right += b[i] ** 2;
      difference += (a[i] - b[i]) ** 2;
      peak = Math.max(peak, Math.abs(a[i]), Math.abs(b[i]));
    }
    proof.levels.push({ t: ctx.currentTime - proof.zero, wall: performance.now() - proof.started,
      left: Math.sqrt(left / a.length), right: Math.sqrt(right / a.length),
      difference: Math.sqrt(difference / a.length), peak, state: ctx.state });
    const text = caption && !caption.hidden && getComputedStyle(caption.parentElement).opacity !== '0' ? caption.textContent : '';
    if (text !== previousCaption) proof.marker('caption', { text, scene: caption?.hasAttribute('data-scene') });
    previousCaption = text;
  }, 55);
  proof.detach = () => {
    clearInterval(proof.timer);
    G.audio.play = play;
    if (original) G.audio.startVoice = original;
    proof.output.disconnect(stream);
    proof.output.disconnect(split);
  };
  return true;
}})()`;

export async function startMix(page) {
  if (!await page.eval(start)) throw Error('The game output could not be attached.');
}

export async function stopMix(page) {
  const data = await page.eval(`__mixProof.recorder.stop(); __mixProof.file`, 18000);
  const trace = await page.eval(`(() => {
    const { events, levels, attempts, started, zero } = __mixProof;
    __mixProof.detach();
    return { events, levels, attempts, started, zero };
  })()`);
  return { file: Buffer.from(data, 'base64'), trace };
}
