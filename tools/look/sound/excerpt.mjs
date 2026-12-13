import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  run: { type: 'string' }, id: { type: 'string' }, event: { type: 'string' },
  before: { type: 'string', default: '1' }, seconds: { type: 'string', default: '9' },
  out: { type: 'string' }, last: { type: 'boolean', default: false },
} });
if (!values.run || !values.id || !values.out) throw Error('Supply --run, --id and --out.');
const folder = resolve(values.run);
const trace = JSON.parse(readFileSync(resolve(folder, 'mix.json'), 'utf8'));
const matches = trace.events.filter(event => (event.id === values.id || event.kind === values.id)
  && (!values.event || event.type === values.event));
const marker = values.last ? matches.at(-1) : matches[0];
if (!marker) throw Error('Could not find that recorded event.');
const start = Math.max(0, marker.t - Number(values.before));
const duration = Number(values.seconds);
const file = resolve(values.out);
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-n', '-ss', start.toFixed(3), '-i', resolve(folder, 'mix.webm'),
  '-t', String(duration), '-map', '0:a:0', '-c:a', 'libopus', '-b:a', '112k', file]);
const levels = trace.levels.filter(level => level.t >= start && level.t <= start + duration);
const rms = Math.sqrt(levels.reduce((sum, level) => sum + (level.left ** 2 + level.right ** 2) / 2, 0) / levels.length);
const peak = Math.max(...levels.map(level => level.peak));
console.log(JSON.stringify({ file, marker, start, duration, windows: levels.length, rms, peak, rmsDb: 20 * Math.log10(rms), peakDb: 20 * Math.log10(peak) }, null, 2));
