interface Trace {
  x: number;
  y: number;
  toX: number;
  toY: number;
  at: number;
}

/** The opening still belongs to HTML. This tiny canvas only wakes while there is a trace to erase. */
export function mountArrival() {
  const arrival = document.querySelector<HTMLElement>('#arrival')!;
  const stage = arrival.querySelector<HTMLElement>('[data-boot-stage]')!;
  const tip = arrival.querySelector<HTMLElement>('[data-boot-tip]')!;
  const bar = arrival.querySelector<HTMLElement>('[data-boot-bar]')!;
  const retry = arrival.querySelector<HTMLButtonElement>('[data-boot-retry]')!;
  const canvas = arrival.querySelector<HTMLCanvasElement>('#boot-drift')!;
  const moving = matchMedia('(prefers-reduced-motion: reduce)');
  const trace: Trace[] = [];
  let texture: HTMLCanvasElement | null = null;
  let brush: CanvasRenderingContext2D | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let pointer: number | null = null;
  let x = 0;
  let y = 0;
  let frame = 0;
  let progress = 0;
  let keyX = 0.5;
  let keyY = 0.5;
  const listeners = new AbortController();
  const signal = listeners.signal;

  function size() {
    if (!texture || !ctx || !brush) return;
    const scale = Math.min(2, devicePixelRatio || 1);
    const w = canvas.width = texture.width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const h = canvas.height = texture.height = Math.max(1, Math.round(canvas.clientHeight * scale));
    brush.fillStyle = '#7a6249';
    brush.fillRect(0, 0, w, h);
    const sand = brush.createLinearGradient(0, 0, w, h);
    sand.addColorStop(0, '#b29066');
    sand.addColorStop(0.54, '#9c7c57');
    sand.addColorStop(1, '#594c45');
    brush.fillStyle = sand;
    brush.fillRect(0, 0, w, h);
    // Ripple crests are shaped curves with a definite lit edge and a shadow on the lee.
    for (let j = -1; j < 12; j++) {
      const base = j * h / 9;
      brush.beginPath();
      brush.moveTo(-4, base + h * 0.18);
      brush.bezierCurveTo(w * 0.36, base - h * 0.2, w * 0.63, base + h * 0.25, w + 4, base - h * 0.09);
      brush.strokeStyle = j % 3 === 0 ? '#f7d7a956' : '#e8ba7950';
      brush.lineWidth = scale;
      brush.stroke();
      brush.translate(0, scale * 1.5);
      brush.strokeStyle = '#2f282453';
      brush.stroke();
      brush.translate(0, -scale * 1.5);
    }
    let seed = 7039;
    for (let j = 0; j < w * h / 12; j++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const px = seed % w;
      const py = (seed >>> 11) % h;
      brush.fillStyle = j % 2 ? '#ffe0aa25' : '#271f2230';
      brush.fillRect(px, py, 1, 1);
    }
    draw(performance.now());
  }

  function draw(now: number) {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!ctx || !texture) return;
    const duration = moving.matches ? 3800 : 4400;
    while (trace.length && now - trace[0].at >= duration) trace.shift();
    const { width: w, height: h } = canvas;
    const weight = Math.min(7, w / 66);
    ctx.drawImage(texture, 0, 0);
    ctx.lineCap = 'round';
    for (const t of trace) {
      const age = Math.max(0, (now - t.at) / duration);
      const wind = moving.matches ? 0 : age * age * w * 0.035;
      ctx.globalAlpha = (1 - age) ** 1.65;
      ctx.beginPath();
      ctx.moveTo(t.x * w + wind, t.y * h);
      ctx.lineTo(t.toX * w + wind, t.toY * h);
      ctx.lineWidth = weight * (1 + age * 0.8);
      ctx.strokeStyle = '#5e4635';
      ctx.stroke();
      ctx.translate(0, weight * 0.34);
      ctx.lineWidth = weight * 0.5;
      ctx.strokeStyle = '#efc892';
      ctx.stroke();
      ctx.translate(0, -weight * 0.34);
    }
    ctx.globalAlpha = 1;
    if (trace.length) frame = requestAnimationFrame(draw);
  }

  function mark(fromX: number, fromY: number, toX: number, toY: number) {
    if (!texture) {
      texture = document.createElement('canvas');
      brush = texture.getContext('2d');
      ctx = canvas.getContext('2d');
      size();
    }
    if (!ctx || !brush) return;
    trace.push({ x: fromX, y: fromY, toX, toY, at: performance.now() });
    if (trace.length > 420) trace.splice(0, trace.length - 420);
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function point(event: PointerEvent) {
    const bounds = canvas.getBoundingClientRect();
    return { x: (event.clientX - bounds.left) / bounds.width, y: (event.clientY - bounds.top) / bounds.height };
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    canvas.setPointerCapture(pointer);
    const pos = point(event);
    x = pos.x;
    y = pos.y;
    mark(x, y, x + 0.001, y);
    event.preventDefault();
  }, { signal });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointer) return;
    const pos = point(event);
    mark(x, y, pos.x, pos.y);
    x = pos.x;
    y = pos.y;
  }, { signal });
  canvas.addEventListener('lostpointercapture', () => { pointer = null; }, { signal });
  canvas.addEventListener('keydown', (event) => {
    const offsets: Record<string, [number, number]> = { ArrowLeft: [-0.035, 0], ArrowRight: [0.035, 0], ArrowUp: [0, -0.11], ArrowDown: [0, 0.11] };
    const step = offsets[event.key];
    if (!step) return;
    event.preventDefault();
    const nextX = Math.max(0.02, Math.min(0.98, keyX + step[0]));
    const nextY = Math.max(0.05, Math.min(0.95, keyY + step[1]));
    mark(keyX, keyY, nextX, nextY);
    keyX = nextX;
    keyY = nextY;
  }, { signal });
  retry.addEventListener('click', () => location.reload(), { signal });
  addEventListener('resize', size, { signal });

  return {
    progress(fraction: number, name: string) {
      if (fraction < progress || arrival.classList.contains('failed')) return;
      progress = Math.max(0, Math.min(1, fraction));
      stage.textContent = name;
      bar.style.setProperty('--progress', String(progress));
    },
    dismiss() {
      progress = 1;
      bar.style.setProperty('--progress', '1');
      stage.textContent = 'The road is open';
      arrival.inert = true;
      arrival.classList.add('arrived');
      listeners.abort();
      cancelAnimationFrame(frame);
      const expose = () => {
        arrival.remove();
        delete document.body.dataset.startup;
      };
      if (moving.matches) expose();
      else setTimeout(expose, 430);
    },
    fail() {
      arrival.classList.add('failed');
      stage.setAttribute('role', 'alert');
      stage.textContent = 'The road did not open';
      tip.textContent = 'Signal Dunes could not start. Reload to try again.';
      retry.hidden = false;
      retry.focus();
    },
  };
}
