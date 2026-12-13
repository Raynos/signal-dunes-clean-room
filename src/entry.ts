// This shell has no renderer dependencies. It reaches the first paint and attaches the
// sand toy while the game module and its dependencies are still coming over the wire.
import { mountArrival } from './ui/arrival';

const arrival = mountArrival();
const onBootError = (event: ErrorEvent) => fail(event.error ?? event.message);
const timeout = window.setTimeout(() => fail(new Error('Startup did not reach its first frame.')), 45000);
window.addEventListener('error', onBootError);

let finished = false;
function finish() {
  if (finished) return false;
  finished = true;
  clearTimeout(timeout);
  window.removeEventListener('error', onBootError);
  return true;
}

function fail(error: unknown) {
  if (!finish()) return;
  console.error(error);
  (window as Window & { __bootError?: string }).__bootError = error instanceof Error ? error.stack ?? error.message : String(error);
  arrival.fail();
}

async function run() {
  try {
    const { boot } = await import('./main');
    await boot(arrival.progress);
    if (finish()) arrival.dismiss();
  } catch (error) {
    fail(error);
  }
}

// Give the static still a paint before the first long synchronous stage.
requestAnimationFrame(() => { void run(); });
