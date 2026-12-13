import { Vector3 } from 'three';
import { G } from '../core/g';
import type { Actor } from '../entities/actor';

export interface ScreenBox { left: number; top: number; right: number; bottom: number }
export interface PromptPoint { x: number; y: number }

const SPACE = 9;
const KEEPOUT = [
  '.btn.on', '.stick .ring', '.w-menu button', '.w-map', '.w-tracker .q', '.w-banner.go', '.w-event:not([hidden])',
  '.w-caption:not([hidden])', '.w-warning:not([hidden])', '.show-health .w-vitals', '.w-ammo.on',
  '.skill-tray:not([hidden])', '.wp.on', '.np.on[data-fac="npc"]', '.w-grap.on', '[data-stance="ranged"] .w-cross .ring',
].join(', ');

function overlap(a: ScreenBox, b: ScreenBox, gap: number): number {
  return Math.max(0, Math.min(a.right, b.right + gap) - Math.max(a.left, b.left - gap)) *
    Math.max(0, Math.min(a.bottom, b.bottom + gap) - Math.max(a.top, b.top - gap));
}

/** Keep a reachable slot until a body or another HUD element actually needs its space. */
export function chooseContextPosition(view: ScreenBox, width: number, height: number, courier: ScreenBox | undefined,
  blocked: readonly ScreenBox[], leftHanded: boolean, previous?: PromptPoint): PromptPoint {
  const minX = view.left + width / 2, maxX = view.right - width / 2;
  const minY = view.top, maxY = view.bottom - height;
  const middleX = (view.left + view.right) / 2;
  const middleY = (view.top + view.bottom) / 2 - height / 2;
  const left = courier ? courier.left - width / 2 - SPACE * 2 : middleX;
  const right = courier ? courier.right + width / 2 + SPACE * 2 : middleX;
  const above = courier ? courier.top - height - SPACE * 2 : middleY;
  const below = courier ? courier.bottom + SPACE * 2 : middleY;
  const shoulder = courier ? courier.top + (courier.bottom - courier.top) * .3 : middleY;
  const allowed = (p: PromptPoint) => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY;
  const rect = (p: PromptPoint): ScreenBox => ({ left: p.x - width / 2, right: p.x + width / 2, top: p.y, bottom: p.y + height });
  const score = (box: ScreenBox, gap: number) => blocked.reduce((area, item) => area + overlap(box, item, gap) * 3, 0) +
    (courier ? overlap(box, courier, gap) : 0);
  if (previous && allowed(previous) && score(rect(previous), 2) === 0) return previous;

  const preferred = leftHanded ? left : right;
  const other = leftHanded ? right : left;
  const xs = [preferred, other, middleX, maxX, minX];
  const ys = [shoulder, above, below, middleY, minY, maxY];
  for (const item of blocked) ys.push(item.top - height - SPACE, item.bottom + SPACE);
  let best = { x: middleX, y: Math.max(minY, middleY) }, bestScore = Infinity;
  for (const y of ys) for (const x of xs) {
    const point = { x: Math.min(maxX, Math.max(minX, x)), y: Math.min(maxY, Math.max(minY, y)) };
    const penalty = score(rect(point), SPACE) * 900 + Math.abs(point.y - shoulder) * 2 + Math.abs(point.x - middleX) +
      ((point.x < middleX) !== leftHanded ? 16 : 0);
    if (penalty < bestScore) { best = point; bestScore = penalty; }
  }
  return best;
}

/** Capture only the current, lightweight silhouette. Ignore the first-person model. */
export function courierPromptBounds(width: number, height: number, point: Vector3): ScreenBox | undefined {
  const rig = G.playerRig, camera = G.camera;
  if (!rig || !camera || !rig.group.visible) return;
  camera.updateWorldMatrix(true, false);
  point.copy(rig.group.position).project(camera);
  if (point.z < -1 || point.z > 1) return;
  const x0 = (point.x + 1) * width / 2, y0 = (1 - point.y) * height / 2;
  const head = rig.body.bones.head;
  head.localToWorld(point.set(0, .23, 0)).project(camera);
  return silhouette(x0, y0, width, height, point);
}

function silhouette(x0: number, y0: number, width: number, height: number, head: Vector3): ScreenBox | undefined {
  if (head.z < -1 || head.z > 1) return;
  const x1 = (head.x + 1) * width / 2, y1 = (1 - head.y) * height / 2;
  const radius = Math.max(14, Math.abs(y0 - y1) * .28);
  return { left: Math.min(x0, x1) - radius, right: Math.max(x0, x1) + radius, top: Math.min(y0, y1) - 3, bottom: Math.max(y0, y1) + 5 };
}

export class ContextPromptLayout {
  private readonly point = new Vector3();
  private view?: ScreenBox;
  private blocked: ScreenBox[] = [];
  private previous?: PromptPoint;
  private elapsed = 0;
  private contentKey = '';
  private layoutKey = '';
  private width = 0;
  private height = 0;
  private readonly speakers: Actor[] = [];

  constructor(private readonly root: HTMLElement, private readonly button: HTMLElement) {}

  update(dt: number, text: string, width: number, height: number): void {
    if (!text) {
      if (this.contentKey) this.button.classList.remove('context-position');
      this.contentKey = '';
      this.previous = undefined;
      return;
    }
    // Keep the hit surface still during a deliberate tap or context hold.
    if (this.button.matches('.down, :active')) return;
    const leftHanded = this.root.dataset.lefty === '1';
    const layout = [width, height, leftHanded].join('|');
    const content = [text, this.button.dataset.gesture].join('|');
    const changedLayout = layout !== this.layoutKey;
    if (changedLayout) this.previous = undefined;
    this.elapsed += dt;
    if (changedLayout || content !== this.contentKey || this.elapsed >= .18) {
      if (!this.contentKey) this.button.classList.add('context-position');
      this.layoutKey = layout;
      this.contentKey = content;
      this.elapsed = 0;
      this.width = this.button.offsetWidth;
      this.height = this.button.offsetHeight;
      this.measure(width, height, text);
    }
    if (!this.view || !this.width || !this.height) return;
    const courier = courierPromptBounds(width, height, this.point);
    const p = chooseContextPosition(this.view, this.width, this.height, courier, this.blocked, leftHanded, this.previous);
    if (p === this.previous) return;
    this.previous = p;
    this.button.style.setProperty('--context-x', `${p.x.toFixed(1)}px`);
    this.button.style.setProperty('--context-y', `${p.y.toFixed(1)}px`);
  }

  private measure(width: number, height: number, text: string): void {
    const style = getComputedStyle(this.root);
    const safe = (name: string) => (parseFloat(style.getPropertyValue(name)) || 0) + SPACE;
    this.view = { left: safe('--sal'), top: safe('--sat'), right: width - safe('--sar'), bottom: height - safe('--sab') };
    this.blocked = [...this.root.querySelectorAll(KEEPOUT)].flatMap(node => {
      const r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || getComputedStyle(node).visibility !== 'visible') return [];
      return [r];
    });
    const home = this.root.querySelector('.z-move.active .stick-home')?.getBoundingClientRect();
    const ring = this.root.querySelector<HTMLElement>('.stick .ring');
    if (home && ring?.offsetWidth) {
      const r = ring.offsetWidth / 2;
      this.blocked.push({ left:home.x-r, top:home.y-r, right:home.x+r, bottom:home.y+r });
    }
    if (!/^(Talk|Speak)\b/.test(text) || !G.actors || !G.camera || !G.motor) return;
    const { x, z } = G.motor.pos;
    const camera = G.camera, p = this.point;
    camera.updateWorldMatrix(true, false);
    for (const actor of G.actors.inRadius(x, z, 4.2, a => a.kind === 'npc' && a.root.visible, this.speakers)) {
      p.copy(actor.pos).project(camera);
      if (p.z < -1 || p.z > 1) continue;
      const x0 = (p.x + 1) * width / 2, y0 = (1 - p.y) * height / 2;
      p.copy(actor.pos).y += actor.height + .12;
      const box = silhouette(x0, y0, width, height, p.project(camera));
      if (box) this.blocked.push(box);
    }
  }
}
