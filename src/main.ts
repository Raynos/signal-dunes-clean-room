// Entry: boot the stage, then the game — or a look-dev page with `?dev=<name>` (src/dev/<name>.ts).
import { bootStage, type Stage } from './stage';

const devPages = import.meta.glob('./dev/*.ts') as Record<string, () => Promise<{ default: (stage: Stage) => unknown }>>;

async function boot() {
  const stage = await bootStage();
  const dev = new URLSearchParams(location.search).get('dev');
  const page = dev ? devPages[`./dev/${dev}.ts`] : null;
  if (page) {
    await (await page()).default(stage);
  } else {
    const { startGame } = await import('./game');
    await startGame(stage);
  }
  stage.start();
}

boot().catch((e) => {
  console.error(e);
  (window as any).__bootError = String(e?.stack || e);
  document.body.insertAdjacentHTML('beforeend', `<pre style="position:fixed;inset:0;color:#f88;padding:20px;white-space:pre-wrap;font:12px monospace">${String(e?.stack || e)}</pre>`);
});
