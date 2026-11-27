// Off-main-thread renderer: synthesises sound / instrument buffers so the phone never hitches
// while the audio warms up. Messages: { key, kind: 'sfx' | 'inst', name, n } -> { key, data, sr, loop }.

import { renderRecipe } from './sfx';
import { renderInstrument } from './instruments';

interface Job { key: string; kind: 'sfx' | 'inst'; name: string; n: number }

const scope = self as unknown as {
  onmessage: ((e: MessageEvent<Job>) => void) | null;
  postMessage(msg: unknown, transfer?: Transferable[]): void;
};

scope.onmessage = (e) => {
  const j = e.data;
  try {
    const r = j.kind === 'sfx' ? renderRecipe(j.name, j.n) : renderInstrument(j.name, j.n);
    if (!r) {
      scope.postMessage({ key: j.key, error: 'unknown' });
      return;
    }
    scope.postMessage({ key: j.key, data: r.data, sr: r.sr, loop: 'loop' in r ? !!r.loop : false }, [r.data.buffer as ArrayBuffer]);
  } catch (err) {
    scope.postMessage({ key: j.key, error: String(err) });
  }
};
