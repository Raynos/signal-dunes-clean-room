import { G } from '../core/g';
import { TOWN } from '../world/zone';
import { esc } from './dom';
import { icon } from './icons';
import { formatDuration } from './journal';

export const seal = '<span class="signal-seal" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
const frame = '<div class="arrival-frame" aria-hidden="true"></div>';
const tall = '(max-aspect-ratio: 3/4)';
const short = '(max-height: 500px) and (min-aspect-ratio: 3/4)';
const returnArt = (view: 'wide' | 'tall' | 'short') => `${import.meta.env.BASE_URL}signal/lastwater-return-${view}.webp`;
const endScene = `<picture class="end-scene" aria-hidden="true"><source media="${tall}" srcset="${returnArt('tall')}"><source media="${short}" srcset="${returnArt('short')}"><img alt="" src="${returnArt('wide')}"></picture>`;
let warmedEnding: HTMLImageElement | undefined;

export function preloadEndingArt() {
  const src = returnArt(matchMedia(tall).matches ? 'tall' : matchMedia(short).matches ? 'short' : 'wide');
  if (warmedEnding?.getAttribute('src') === src) return;
  warmedEnding = new Image();
  warmedEnding.src = src;
}

// A player can reopen either page anywhere. Closing it just restores play.
function returnLabel() {
  const p = G.motor?.pos;
  return p && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < TOWN.r ? 'Return to Lastwater' : 'Resume journey';
}

export function endingBody() {
  const found = G.collectibles?.counts?.();
  const run = G.journey?.completed ?? G.journey?.summary?.() ?? {
    level: G.rpg?.level ?? 1, elapsed: G.time?.now ?? 0, deaths: G.rpg?.counters?.deaths ?? 0,
    roadSaves: 0, shards: found?.shard?.have ?? 0, tablets: found?.tablet?.have ?? 0,
    vistas: found?.vista?.have ?? 0, caches: found?.cache?.have ?? 0, oldSalt: !!G.story?.has?.('caravans_return'),
  };
  const numbers = [['Journey time', formatDuration(run.elapsed)], ['Final level', run.level], ['Falls', run.deaths],
    ['Road rescues', run.roadSaves], ['Shards', run.shards], ['Tablets', run.tablets], ['Vistas', run.vistas], ['Caches', run.caches]];
  const rows = numbers.map(([label, value]) => `<div><dt>${label}</dt><dd>${esc(String(value))}</dd></div>`).join('');
  const line = run.oldSalt ? 'Old Salt is at the gate. Imra has the lead rope ready for you.' : 'Imra is at the gate with a borrowed camel. She’s saved you the other end of the rope.';
  return `${endScene}<div class="dim"></div>${frame}<div class="end-inner"><div class="end-words">${seal}<span>Journey complete</span><h1>The Long<br />Signal</h1><p>${line}</p></div><article class="end-record"><h2>Lastwater ledger</h2><dl>${rows}</dl><div class="end-actions"><button type="button" class="title-action primary" data-act="end-credits">Credits ${icon('next')}</button><button type="button" class="title-action" data-act="close">${returnLabel()} ${icon('back')}</button></div></article></div>`;
}

export function creditsBody(still: boolean) {
  return `${endScene}<div class="dim"></div>${frame}<div class="credit-crop${still ? ' still' : ''}"><div class="credit-scroll">${seal}<h1>Signal Dunes</h1><p>The Long Signal</p><h2>Made by the Signal Dunes team</h2><p>World, story, combat, art and sound</p><h2>Technology</h2><p>Three.js · Rapier · Web Audio</p><h2>Type</h2><p>Cormorant Garamond<br/>The Cormorant Project Authors</p></div></div><button type="button" class="title-action credit-return" data-act="close">${returnLabel()} ${icon('next')}</button>`;
}

export function deathBody(cause: string, hint: string, riseLabel: string) {
  return `<div class="dim"></div><div class="death-copy">${seal}<h1>The sand takes you</h1>${cause ? `<div class="death-cause">Felled by ${esc(cause)}</div>` : ''}<p>${esc(hint)}</p><button type="button" class="title-action primary" data-act="rise">${esc(riseLabel)}${icon('next')}</button></div>`;
}
