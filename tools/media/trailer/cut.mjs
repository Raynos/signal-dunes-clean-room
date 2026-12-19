#!/usr/bin/env node
// Cuts the trailers from recorded frames, as tools/media/trailer/cuts.json says.
//
//   node tools/media/trailer/cut.mjs <frames dir> <out dir> [30 15] [--aspect l|p]
//
// <frames dir> holds <shot>-l / <shot>-p (trailer/shoot.mjs), card-l / card-p
// and card-<variant>-l / -p (shoot.mjs card, card-<variant>), trailer-<edit>.wav
// (render.mjs; without it the cut is silent) and super-<edit>-<k>-l / -p.png
// (render.mjs, the edit's text supers). Writes <file>.mp4 (landscape
// 1920x1080) and <file>-portrait.mp4 (1080x1920), <file> being the edit's
// `file` or <name>-<edit>s: H.264 High, yuv420p, 30 fps, AAC 160k at -16 LUFS,
// faststart, capped near 3.5 Mbps to stay under about 15 MB for 30 s (an edit's
// `crf`, `maxrate` and `bufsize` override these: `trailer-30` is ~10 Mbps; its `bpm`
// overrides the file's tempo). Then a
// poster JPEG per file (<file>-poster.jpg, at the edit's `poster` beat,
// default the middle of the card) and a contact sheet (a frame every half
// second) in <frames dir>/_edit, outside the repo.
//
// An edit's shots, in order, each `beats` long ('rest' fills the edit, last only):
//   { shot, in, pin, beats }  frames of a recorded shot from frame `in` (`pin` in portrait)
//   { card: true | '<variant>', beats }  the title card (card-l, or card-<variant>-l)
//   { black: true, beats }    black
// `supers` lays text over the cut: { at, beats } by beat, the k-th drawn from
// super-<edit>-<k>-<aspect>.png, fading in and out. `fadeIn` (beats) opens
// the edit from black.
import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const argv = process.argv.slice(2);
const ai = argv.indexOf('--aspect');
const ASPECTS = ai >= 0 ? [argv.splice(ai, 2)[1]] : ['l', 'p'];
if (argv.length < 2) { console.error('usage: cut.mjs <frames dir> <out dir> [30 15] [--aspect l|p]'); process.exit(1); }
const FR = resolve(argv[0]), OUT = resolve(argv[1]);
const cuts = JSON.parse(readFileSync(join(HERE, 'cuts.json'), 'utf8'));
const EDITS = argv.slice(2).length ? argv.slice(2) : Object.keys(cuts.edits);
const FPS = cuts.fps;
// One frame in a concat list. The framerate option matters: without it the demuxer stamps each JPEG at
// 25 fps, and the 30 fps encode then drops one frame in six and shows its neighbour twice.
const entry = (p) => `file '${p}'\noption framerate ${FPS}\nduration ${(1 / FPS).toFixed(6)}\n`;
const ff = (...a) => execFileSync(FFMPEG, ['-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
const work = join(FR, '_edit');
mkdirSync(OUT, { recursive: true }); mkdirSync(work, { recursive: true });

function framesOf(dir, start, n) {
  const d = join(FR, dir);
  const files = readdirSync(d).filter((f) => /\.(jpg|png)$/.test(f)).sort();
  if (start + n > files.length) throw new Error(`${dir}: wants frames ${start}..${start + n - 1}, has ${files.length}`);
  return files.slice(start, start + n).map((f) => join(d, f));
}

/** a card's frames as JPEG (the concat demuxer takes one image format; the card is PNG screenshots) */
function cardFrames(dir, n) {
  const src = join(FR, dir), dst = join(FR, dir + '-jpg');
  // made again when the card was shot again: an old JPEG set would silently stand in for the new take
  const stale = () => statSync(join(src, '00000.png')).mtimeMs > statSync(join(dst, '00000.jpg')).mtimeMs;
  if (!existsSync(dst) || readdirSync(dst).length < readdirSync(src).length || stale()) {
    mkdirSync(dst, { recursive: true });
    // (yuvj420p like the shots: a change of pixel format mid-list costs ffmpeg a frame, and the card comes up early)
    ff('-i', join(src, '%05d.png'), '-pix_fmt', 'yuvj420p', '-q:v', '1', '-qmin', '1', '-start_number', '0', join(dst, '%05d.jpg'));
  }
  return framesOf(dir + '-jpg', 0, n);
}

/** one black JPEG at the aspect's size */
function blackFrame(asp) {
  const f = join(work, `black-${asp}.jpg`);
  if (!existsSync(f)) ff('-f', 'lavfi', '-i', `color=c=black:s=${asp === 'l' ? '1920x1080' : '1080x1920'}`, '-frames:v', '1', '-q:v', '1', f);
  return f;
}

for (const eid of EDITS) {
  const e = cuts.edits[eid];
  if (!e) throw new Error('no edit ' + eid + ' in cuts.json');
  // an edit may keep its own tempo (`bpm`, the beat its cuts land on), else the file's
  const PER_BEAT = (FPS * 60) / (e.bpm ?? cuts.bpm);
  for (const asp of ASPECTS) {
    const seq = [], log = [];
    const want = Math.round(e.beats * PER_BEAT);
    let cardAt = -1, at = 0;
    for (const s of e.shots) {
      // `grid: true`: frames from the beat grid, not per shot, so every cut lands on the frame nearest its beat
      // with no drift (per shot, 2-beat shots of 34.6 frames round to 35 and the cuts slip 0.1 s by the card)
      const n = s.beats === 'rest' ? want - seq.length
        : e.grid ? Math.round((at + s.beats) * PER_BEAT) - Math.round(at * PER_BEAT) : Math.round(s.beats * PER_BEAT);
      if (s.beats !== 'rest') at += s.beats;
      let fr, name;
      if (s.card) {
        const dir = (s.card === true ? 'card' : 'card-' + s.card) + '-' + asp;
        fr = cardFrames(dir, n); name = dir; cardAt = seq.length + Math.floor(n / 2);
      } else if (s.black) {
        fr = Array(n).fill(blackFrame(asp)); name = 'black';
      } else {
        fr = framesOf(`${s.shot}-${asp}`, asp === 'p' ? (s.pin ?? s.in) : s.in, n); name = s.shot;
      }
      log.push(`${(seq.length / FPS).toFixed(1).padStart(5)}s ${name} (${n} frames)`);
      seq.push(...fr);
    }
    if (seq.length !== want) throw new Error(`${eid} ${asp}: ${seq.length} frames, want ${want}`);
    const lst = join(work, `${eid}-${asp}.txt`);
    writeFileSync(lst, seq.map((p) => entry(p)).join(''));
    const size = asp === 'l' ? '1920:1080' : '1080:1920';
    const base = (e.file || `${cuts.name || 'trailer'}-${eid}s`) + (asp === 'l' ? '' : '-portrait');
    const out = join(OUT, base + '.mp4'), wav = join(FR, `trailer-${eid}.wav`), dur = seq.length / FPS;
    const sound = existsSync(wav);
    // the supers: one looped PNG each, faded in and out, laid over between its beats
    const beat = 60 / (e.bpm ?? cuts.bpm), inputs = ['-f', 'concat', '-safe', '0', '-i', lst];
    const chain = [`[0:v]setpts=N/(${FPS}*TB),scale=${size}:flags=lanczos:in_range=pc:out_range=tv,fps=${FPS}` + (e.fadeIn ? `,fade=t=in:st=0:d=${(e.fadeIn * beat).toFixed(3)}` : '') + '[v0]'];
    (e.supers || []).forEach((sp, k) => {
      const png = join(FR, `super-${eid}-${k}-${asp}.png`);
      if (!existsSync(png)) throw new Error(`${eid} ${asp}: no ${png} (render.mjs draws the supers)`);
      const t0 = sp.at * beat, t1 = (sp.at + sp.beats) * beat, fi = sp.fade ?? 0.22, fo = sp.fadeOut ?? 0.3;
      inputs.push('-loop', '1', '-framerate', String(FPS), '-t', dur.toFixed(3), '-i', png);
      chain.push(`[${k + 1}:v]format=rgba,fade=t=in:st=${t0.toFixed(3)}:d=${fi}:alpha=1,fade=t=out:st=${(t1 - fo).toFixed(3)}:d=${fo}:alpha=1[s${k}]`);
      chain.push(`[v${k}][s${k}]overlay=0:0:enable='between(t,${t0.toFixed(3)},${t1.toFixed(3)})'[v${k + 1}]`);
    });
    const nv = (e.supers || []).length;
    chain.push(`[v${nv}]format=yuv420p[vout]`);
    if (sound) inputs.push('-i', wav);
    const cmd = [...inputs, '-filter_complex', chain.join(';'), '-map', '[vout]', ...(sound ? ['-map', `${nv + 1}:a`] : []),
      '-color_range', 'tv', '-t', dur.toFixed(3), '-frames:v', String(seq.length),
      '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-crf', String(e.crf ?? 20), '-maxrate', String(e.maxrate || '3.5M'), '-bufsize', String(e.bufsize || '7M'),
      '-g', String(FPS), '-r', String(FPS), '-movflags', '+faststart'];
    // the game mixes for a phone speaker under play; a trailer stands alone, so it is brought to -16 LUFS
    if (sound) cmd.push('-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-af', `loudnorm=I=-16:TP=-1.5:LRA=11,afade=t=out:st=${(dur - 0.25).toFixed(3)}:d=0.25`);
    ff(...cmd, out);
    console.log(`${base}.mp4: ${dur.toFixed(1)} s, ${(statSync(out).size / 1e6).toFixed(1)} MB, ${sound ? 'sound' : 'silent'}, ${nv} supers`);
    for (const l of log) console.log('   ', l);
    // the poster is a frame of the cut itself (supers and all)
    const pf = e.poster !== undefined ? Math.round(e.poster * PER_BEAT) : cardAt >= 0 ? cardAt : Math.floor(seq.length / 2);
    ff('-ss', (Math.min(seq.length - 1, pf) / FPS).toFixed(3), '-i', out, '-frames:v', '1', '-q:v', '3', join(OUT, base + '-poster.jpg'));
    const cols = asp === 'l' ? 10 : 15, w = asp === 'l' ? 192 : 128, rows = Math.ceil(Math.floor(dur * 2) / cols);
    ff('-i', out, '-vf', `fps=2,scale=${w}:-1,tile=${cols}x${rows}`, '-frames:v', '1', join(work, base + '-sheet.jpg'));
  }
}
