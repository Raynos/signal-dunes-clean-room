// Tiny DOM helpers shared by the UI modules.

export function el(cls: string, html = '', tag = 'div'): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);
export const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/** Class toggles that only touch the DOM when the value changes. */
export class Flags {
  private f: Record<string, boolean> = {};
  constructor(readonly el: HTMLElement) {}
  set(name: string, on: boolean) {
    if (this.f[name] === on) return;
    this.f[name] = on;
    this.el.classList.toggle(name, on);
  }
  forget(name: string) {
    delete this.f[name];
  }
}

/** A text node / attribute / custom property that is only written when it changes. */
export class Cell {
  private v: string | number | null = null;
  constructor(readonly el: HTMLElement, private prop: string | null = null) {}
  set(v: string | number) {
    if (v === this.v) return;
    this.v = v;
    if (this.prop === null) this.el.textContent = String(v);
    else if (this.prop.startsWith('--')) this.el.style.setProperty(this.prop, String(v));
    else if (this.prop.startsWith('data-') || this.prop.startsWith('aria-')) this.el.setAttribute(this.prop, String(v));
    else (this.el.style as any)[this.prop] = String(v);
  }
  reset() {
    this.v = null;
  }
}

/** Restart a one-shot CSS animation class without forcing layout: drop it now, add it next frame. */
export function replay(elm: HTMLElement, cls: string) {
  elm.classList.remove(cls);
  requestAnimationFrame(() => elm.classList.add(cls));
}
