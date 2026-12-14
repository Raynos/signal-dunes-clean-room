import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ab, connect } from '../../media/cdp.mjs';

export const delay = (ms) => new Promise((done) => setTimeout(done, ms));
export const wrapped = (radians) => Math.atan2(Math.sin(radians), Math.cos(radians));

// All game commands are native touch contacts. Runtime evaluation only supplies observations.
export class Phone {
  constructor(page, directory) {
    this.page = page;
    this.directory = directory;
    this.orientation = 'portrait';
    this.contacts = [];
    this.audioWarnings = [];
    page.on((message) => {
      if (message.method === 'Runtime.exceptionThrown') {
        this.audioWarnings.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
      } else if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
        const text = message.params.args.map((a) => a.value ?? a.description).join(' ');
        if (/^\[(audio|events|game|input)/.test(text)) this.audioWarnings.push(text);
      }
    });
  }

  static async attach({ session, directory, profile }) {
    mkdirSync(directory, { recursive: true });
    const cli = (...args) => ab(session, '--idle-timeout', '1h', ...args);
    let endpoint;
    try {
      endpoint = await cli('get', 'cdp-url');
    } catch {
      if (profile) await cli('--profile', resolve(profile), 'open', 'about:blank');
      else await cli('open', 'about:blank');
      endpoint = await cli('get', 'cdp-url');
    }
    const phone = new Phone(await connect(endpoint.split('\n').pop().trim()), directory);
    // Long passages use the socket directly. Also keep the owning
    // browser session active without touching the page or the controls.
    let nextPing = Date.now() + 45000;
    phone.checkSession = async () => {
      if (Date.now() < nextPing) return;
      await cli('get', 'cdp-url');
      nextPing = Date.now() + 45000;
    };
    return phone;
  }

  async rotate(orientation, size) {
    await this.release();
    this.orientation = orientation;
    const portrait = orientation === 'portrait';
    this.w = size?.[0] ?? (portrait ? 402 : 874);
    this.h = size?.[1] ?? (portrait ? 874 : 402);
    await this.page.send('Emulation.setDeviceMetricsOverride', {
      width: this.w, height: this.h, deviceScaleFactor: 1, mobile: true,
      screenWidth: this.w, screenHeight: this.h,
      screenOrientation: { type: portrait ? 'portraitPrimary' : 'landscapePrimary', angle: portrait ? 0 : 90 },
    });
    await this.page.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await delay(170);
    this.log('orientation', { orientation, width: this.w, height: this.h });
  }

  async open(url) {
    const current = await this.page.eval('location.href');
    if (current !== url) await this.page.open(url);
    await this.waitFor('window.__ready && !document.querySelector("#arrival")', 45000);
  }

  async waitFor(observation, deadline = 9000) {
    const finish = Date.now() + deadline;
    let failure;
    while (Date.now() < finish) {
      try {
        if (await this.page.eval(observation, Math.min(4000, finish - Date.now()))) return;
        failure = undefined;
      } catch (error) {
        // Browser navigation temporarily replaces the evaluation context during boot.
        failure = error;
      }
      await delay(75);
    }
    throw new Error(`Timed out while waiting for ${observation}`, { cause: failure });
  }

  async point(selector, label) {
    return this.page.eval(`(${controlPoint.toString()})(${JSON.stringify(selector)}, ${JSON.stringify(label ?? '')})`, 5000);
  }

  async tap(selector, label, hold = 64) {
    const point = await this.point(selector, label);
    if (!point) return false;
    await this.press(point, hold);
    return true;
  }

  async act(name, label, hold) {
    return this.tap(`.scr.on [data-act="${name}"]:not(.dim):not(.dbox)`, label, hold);
  }

  async pad(name, hold) {
    return this.tap(`.sd-ui [data-action="${name}"]`, undefined, hold);
  }

  async press({ x, y }, ms = 64) {
    await this.release();
    await this.start([{ x, y, id: 1 }]);
    await delay(ms);
    await this.release();
  }

  async drag({ x, y }, dx, dy, ms = 190) {
    await this.release();
    const steps = Math.max(2, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 22));
    await this.start([{ x, y, id: 1 }]);
    for (let n = 1; n <= steps; n++) {
      await delay(ms / steps);
      await this.move([{ x: x + (dx * n) / steps, y: y + (dy * n) / steps, id: 1 }]);
    }
    await this.release();
  }

  async pinch({ x, y }, before, after) {
    const fingers = (half) => [{ x: x - half, y, id: 1 }, { x: x + half, y, id: 2 }];
    await this.release();
    await this.start(fingers(before));
    for (let i = 1; i <= 7; i++) {
      await delay(21);
      await this.move(fingers(before + (after - before) * i / 7));
    }
    await this.release();
  }

  async look(yaw, pitch, touch) {
    const limit = (v, max) => Math.max(-max, Math.min(max, v));
    const delta = this.lookPixels(yaw, pitch, touch);
    const dx = limit(delta.x, 145);
    const dy = limit(delta.y, 78);
    if (Math.hypot(dx, dy) < 1.6) return false;
    const field = await this.point('[data-touch="look"]');
    if (!field) return false;
    const x = Math.min(this.w - 12 - Math.max(dx, 0), Math.max(12 - Math.min(dx, 0), field.x));
    const y = Math.min(this.h - 12 - Math.max(dy, 0), Math.max(12 - Math.min(dy, 0), field.y));
    const ok = await this.page.eval(`!!document.elementFromPoint(${x}, ${y})?.closest('[data-touch="look"]')`);
    if (!ok) return false;
    await this.drag({ x, y }, dx, dy, Math.max(140, Math.hypot(dx, dy) * 3.6));
    return true;
  }

  lookPixels(yaw, pitch, touch) {
    const radiansPerPixel = (Math.PI * 170) / (180 * Math.min(this.w, this.h));
    return { x: -yaw / (radiansPerPixel * touch), y: -pitch / (radiansPerPixel * touch * .72) };
  }

  /** Axes are camera-relative: x right, y forward. An optional pad is held with the stick. */
  async walk(x, y, ms, pad = '', observe) {
    const stick = await this.point('[data-touch="move"]');
    if (!stick) throw new Error('The touch move surface is unavailable.');
    const length = Math.max(1, Math.hypot(x, y));
    const radius = stick.radius || 56;
    const fingers = [{ x: stick.x, y: stick.y, id: 1 }];
    let slideByDodge = false;
    if (pad) {
      let button = await this.point(`.sd-ui [data-action="${pad}"]`);
      if (!button && pad === 'slide') {
        button = await this.point('.sd-ui [data-gesture="dodge"]');
        slideByDodge = Boolean(button);
      }
      if (button) fingers.push({ x: button.x, y: button.y, id: 2 });
    }
    await this.release();
    await this.start(fingers);
    await delay(34);
    if (slideByDodge) fingers[1] = { ...fingers[1], y: fingers[1].y + 24 };
    await this.move([{ x: stick.x + (x / length) * radius, y: stick.y - (y / length) * radius, id: 1 }, ...fingers.slice(1)]);
    try {
      await delay(ms);
      if (observe) return await observe();
    } finally {
      await this.release();
    }
  }

  async start(points) {
    this.contacts = points;
    await this.page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
  }

  async move(points) {
    this.contacts = points;
    await this.page.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points });
  }

  async release() {
    if (!this.contacts.length) return;
    this.contacts = [];
    await this.page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  async screenshot(name) {
    const bytes = await this.page.shot(this.w, this.h, 1, 85);
    writeFileSync(resolve(this.directory, `${name}.jpg`), bytes);
  }

  log(kind, data) {
    appendFileSync(resolve(this.directory, 'journey.jsonl'), JSON.stringify({ at: new Date().toISOString(), kind, ...data }) + '\n');
  }
}

function controlPoint(selector, label) {
  const targets = [...document.querySelectorAll(selector)];
  const wanted = label.toLocaleLowerCase();
  const candidates = selector.includes('data-touch="look"') ? [[.65, .38], [.57, .26], [.7, .24], [.43, .29]]
    : selector.includes('data-touch="move"') ? [[.43, .54], [.5, .48], [.64, .58]] : [[.5, .5], [.5, .36], [.5, .66]];
  for (const node of targets) {
    if (node.matches(':disabled,[aria-disabled="true"],.dis') || (wanted && !(node.innerText ?? '').toLocaleLowerCase().includes(wanted))) continue;
    const rect = node.getBoundingClientRect();
    if (!(rect.width >= 1 && rect.height >= 1) || getComputedStyle(node).visibility !== 'visible') continue;
    for (const [cx, cy] of candidates) {
      const x = rect.x + rect.width * cx, y = rect.y + rect.height * cy;
      if (!node.contains(document.elementFromPoint(x, y))) continue;
      return { x, y, radius: parseFloat(getComputedStyle(node).getPropertyValue('--stick-radius')), label: node.innerText?.trim() };
    }
  }
  return null;
}
