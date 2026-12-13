import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { Phone, delay } from './phone.mjs';
import { observeScript } from './observe.mjs';

const { values: options, positionals: [action = 'state', ...args] } = parseArgs({ allowPositionals: true, options: {
  out: { type: 'string', default: 'shots/touch-journey' },
  session: { type: 'string', default: 'signal-dunes-touch-journey' },
} });
const directory = resolve(options.out);
const phone = await Phone.attach({ session: options.session, directory, profile: resolve(directory, 'profile') });
try {
  [phone.w, phone.h] = await phone.page.eval('[innerWidth,innerHeight]');
  if (action === 'rotate') await phone.rotate(args[0]);
  else if (action === 'shot') await phone.screenshot(args[0] ?? 'manual');
  else if (action === 'pad') {
    if (!await phone.pad(args[0], Number(args[1] ?? 68))) throw Error(`Pad not exposed: ${args[0]}`);
  } else if (action === 'tap') {
    if (!await phone.act(args[0], args[1])) throw Error(`Action not exposed: ${args.join(' ')}`);
  } else if (action === 'press') await phone.press({ x: Number(args[0]), y: Number(args[1]) }, Number(args[2] ?? 68));
  else if (action === 'walk') await phone.walk(Number(args[0]), Number(args[1]), Number(args[2]), args[3]);
  else if (action === 'look') {
    const s = await phone.page.eval(observeScript);
    await phone.look(Number(args[0]), Number(args[1]), s.touch);
  } else if (action !== 'state') throw Error(`Unknown gesture: ${action}`);
  await delay(100);
  const state = await phone.page.eval(observeScript);
  phone.log('manual', { action, args, state });
  console.log(JSON.stringify(state, null, 2));
} finally {
  await phone.release().catch(() => {});
  phone.page.close();
}
