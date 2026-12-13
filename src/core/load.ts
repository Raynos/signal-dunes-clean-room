import { G } from './g';

/** Yield between construction jobs. The browser can present the label and respond to a touch. */
export async function loading(fraction: number, label: string) {
  if (!G.bootProgress) return;
  G.bootProgress(fraction, label);
  await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
}
