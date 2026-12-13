// Entry: boot the stage, then the game — or a look-dev page with `?dev=<name>` (src/dev/<name>.ts).
import { G } from './core/g';
import type { Stage } from './stage';

const devPages = import.meta.glob('./dev/*.ts') as Record<string, () => Promise<{ default: (stage: Stage) => unknown }>>;
const paint = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

export async function boot(progress: (fraction: number, task: string) => void) {
  G.bootProgress = progress;
  progress(0.07, 'Gathering the tools');
  const { bootStage } = await import('./stage');
  progress(0.12, 'Surveying the dunes');
  await paint();
  const stage = await bootStage();
  progress(0.48, 'Opening the roads');
  await paint();
  const dev = new URLSearchParams(location.search).get('dev');
  const page = dev ? devPages[`./dev/${dev}.ts`] : null;
  if (page) {
    await (await page()).default(stage);
  } else {
    const { startGame } = await import('./game');
    await startGame(stage);
  }
  progress(0.93, 'Bringing the world into view');
  await paint();
  await new Promise<void>((resolve) => {
    const firstFrame = () => {
      const i = stage.end.indexOf(firstFrame);
      if (i >= 0) stage.end.splice(i, 1);
      resolve();
    };
    stage.end.push(firstFrame);
    stage.start();
  });
  G.bootProgress = undefined;
}
