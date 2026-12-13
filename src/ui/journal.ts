import { G } from '../core/g';
import type { Action } from '../core/contracts';
import type { Input } from '../core/input';
import { ACTION_NAMES } from '../core/inputBindings';
import type { JournalEntry } from '../quests/questSystem';
import { esc } from './dom';
import { icon } from './icons';

export type JournalTab = 'active' | 'finished' | 'finds' | 'field';
export interface JournalState {
  tab: JournalTab;
  quest: string | null;
  find: string | null;
  puzzleHints: ReadonlyMap<string, number>;
  observations: ReadonlyMap<string, string>;
  conversations: readonly { speaker: string; text: string }[];
}

const JOURNAL_TABS: [JournalTab, string][] = [['active', 'Active'], ['finished', 'Finished'], ['finds', 'Discoveries'], ['field', 'Field notes']];
const PIN: Record<string, string> = { main: 'p_quest', side: 'p_side', bounty: 'bounty' };
const COLLECTION: Record<string, string> = { shard: 'Signal shards', tablet: 'Echo tablets', vista: 'Vistas', cache: 'Caches' };
const VOICES = [['erg', 'Erg'], ['marrow', 'Marrow'], ['glass', 'Glass'], ['high', 'High'], ['fifth', 'Silence']] as const;
const CHORD_SKETCH: Record<string, readonly number[]> = { chord1: [0, 1, 2, 3], chord2: [3, 2, 1, 0], chord3: [0, 1, 2, 3, 4] };

export function formatDuration(seconds: number): string {
  seconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return (h ? `${h}h ` : '') + `${m}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export function journalBody(state: JournalState): string {
  const tabs = `<nav class="journal-tabs" aria-label="Journal pages">${JOURNAL_TABS.map(([id, label]) => `<button type="button" data-act="journal-view" data-arg="${id}" aria-pressed="${state.tab === id}">${label}</button>`).join('')}</nav>`;
  let main: string, aside = '';
  if (state.tab === 'finds') [main, aside] = discoveries(state.find);
  else if (state.tab === 'field') [main, aside] = fieldNotes(state);
  else [main, aside] = quests(state);
  return `<div class="col main journal-main">${tabs}${main}</div><div class="col side journal-detail">${aside ? `<div class="journal-sheet">${aside}</div>` : ''}</div>`;
}

function quests(state: JournalState): [string, string] {
  const journal = G.quests?.journal?.();
  const rows: JournalEntry[] = (state.tab === 'active' ? journal?.active : journal?.completed) ?? [];
  const selected = rows.find((e) => e.id === state.quest) ?? rows[0];
  const title = state.tab === 'active' ? 'Current journeys' : 'Completed journeys';
  const options = rows.map((e) => `<button type="button" class="journal-row${e.id === selected?.id ? ' selected' : ''}" data-act="quest" data-arg="${esc(e.id)}" aria-pressed="${e.id === selected?.id}">${icon(e.status === 'active' ? PIN[e.kind] ?? 'p_side' : 'check')}<span><strong>${esc(e.title)}</strong><small>${e.chapter ? `Chapter ${e.chapter}` : e.kind === 'bounty' ? 'Hunt' : 'Side story'}${e.level ? ` · Level ${e.level}` : ''}${e.tracked && e.status === 'active' ? ' · Tracked' : ''}</small></span></button>`).join('');
  const main = `<h3 class="h2">${title}</h3>${options || '<p class="empty">Nothing recorded on this page.</p>'}`;
  if (!selected) return [main, ''];
  const objectives = selected.objectives.length ? `<ul class="journal-objectives">${selected.objectives.map((o) => `<li${o.done ? ' class="done"' : ''}>${icon(o.done ? 'check' : 'p_side')}<span>${esc(o.text)}</span>${o.need > 1 ? `<b>${Math.min(o.have, o.need)} / ${o.need}</b>` : ''}</li>`).join('')}</ul>` : '';
  const steps = [...selected.steps].reverse().map((s, i) => `<li class="${s.done ? 'done' : 'current'}"><strong>${esc(s.title)}</strong><p>${esc(s.journal)}</p>${i === 0 ? objectives : ''}</li>`).join('');
  const track = selected.status === 'active' ? `<button type="button" class="bt ${selected.tracked ? 'ghost' : 'gold'}" data-act="track" data-arg="${esc(selected.id)}">${icon('p_quest')}${selected.tracked ? 'Stop tracking' : 'Track journey'}</button>` : '';
  const puzzle = G.quests?.currentStep?.(selected.id)?.id ?? '';
  const chord = /^chord[1-3]$/.test(puzzle) ? Number(puzzle.at(-1)) : 0;
  const clues: string[] = chord ? G.dungeon?.signals?.clues?.(chord) ?? [] : [];
  const sketch = (state.puzzleHints.get(puzzle) ?? 0) >= 3 || clues.length > 1 ? CHORD_SKETCH[puzzle] : null;
  const hint = sketch ? `<section class="journal-chord"><h3>Rubbing from the chamber</h3>${clues.length > 1 ? `<p>${esc(clues.at(-1))}</p>` : ''}${voiceStrip(sketch)}<button type="button" class="bt ghost" data-act="replay-voices" data-arg="${sketch.join(',')}">Replay the pattern</button></section>` : '';
  const chapter = selected.chapter ? `<span class="journal-chapter">Chapter ${selected.chapter}</span>` : '';
  return [main, `<article class="journal-entry">${chapter}<h3>${esc(selected.title)}</h3><p class="journal-lead">${esc(selected.summary)}</p>${track}${hint}<ol class="journal-steps">${steps}</ol></article>`];
}

function discoveries(id: string | null): [string, string] {
  const counts: Record<string, { have: number; total: number }> = G.collectibles?.counts?.() ?? {};
  const known: { id: string; name: string; kind: string; found: boolean; x: number; z: number }[] = G.collectibles?.list?.() ?? [];
  const found = known.filter((f) => f.found && (f.kind === 'tablet' || f.kind === 'vista'));
  const active = found.find((f) => f.id === id) ?? found[0];
  const cards = Object.entries(counts).map(([name, v]) => `<div><span>${COLLECTION[name] ?? esc(name)}</span><strong>${v.have} <small>/ ${v.total}</small></strong><meter min="0" max="${Math.max(1, v.total)}" value="${v.have}" aria-label="${COLLECTION[name] ?? esc(name)}"></meter></div>`).join('');
  const list = found.map((f) => {
    const tablet = f.kind === 'tablet' ? G.collectibles.tablet(f.id) : null;
    return `<button type="button" class="journal-row${active?.id === f.id ? ' selected' : ''}" data-act="journal-find" data-arg="${esc(f.id)}" aria-pressed="${active?.id === f.id}">${icon(f.kind === 'tablet' ? 'journal' : 'p_vista')}<span><strong>${esc(tablet?.title ?? f.name)}</strong><small>${tablet ? `Echo tablet ${tablet.n}` : 'Vista'}</small></span></button>`;
  }).join('');
  let detail = '';
  if (active) {
    const tablet = active.kind === 'tablet' ? G.collectibles.tablet(active.id) : null;
    detail = `<article class="journal-entry journal-rubbing"><h3>${esc(tablet?.title ?? active.name)}</h3>${tablet ? `<blockquote>${esc(tablet.text)}</blockquote>` : '<p class="journal-lead">Surveyed from the crest.</p>'}<button type="button" class="bt ghost" data-act="journal-chart" data-arg="${esc(active.id)}">${icon('map')}Open on the Chart</button></article>`;
  }
  const catalog: { voice: string; learned: boolean }[] = G.collectibles?.voices?.() ?? [];
  const lit = VOICES.map(([voice], i) => catalog.some((entry) => entry.voice === voice && entry.learned) ? i : -1).filter((i) => i >= 0);
  const voicing = lit.length ? `<section class="journal-chord"><h3>The Voices heard so far</h3>${voiceStrip(lit)}<button type="button" class="bt ghost" data-act="replay-voices">Hear the fragment</button></section>` : '';
  if (active) {
    const trails: { vista: string; name: string; x: number; z: number; clue: string }[] = G.collectibles?.vistaRoutes?.() ?? [];
    const trail = trails.find((t) => t.vista === active.id);
    if (trail) detail += `<article class="field-entry"><h4>${esc(trail.name)}</h4><p>${esc(trail.clue)}</p><button type="button" class="bt ghost" data-act="vista-route" data-arg="${esc(trail.vista)}">${icon('map')}Show the surveyed route</button></article>`;
  }
  return [`<div class="collection-index">${cards}</div>${list}${voicing}`, detail];
}

function voiceStrip(voices: readonly number[]): string {
  return `<ol class="voice-strip">${voices.map((i) => `<li data-voice="${i}"><i aria-hidden="true"></i><span>${VOICES[i]?.[1] ?? ''}</span></li>`).join('')}</ol>`;
}

function fieldNotes(state: JournalState): [string, string] {
  const notes: { id: string; name: string; tell: string; answer: string }[] = G.fieldJournal?.notes?.() ?? [];
  const encounters = notes.length ? notes.map((note) => `<article class="field-entry"><h4>${esc(note.name)}</h4><p>${esc(note.tell)}</p><p>${esc(note.answer)}</p></article>`).join('')
    : [...state.observations].map(([name, text]) => `<article class="field-entry"><h4>${esc(name)}</h4><p>${esc(text)}</p></article>`).join('');
  const read = state.conversations.slice(-24).reverse().map((line) => `<article class="field-entry"><h4>${esc(line.speaker)}</h4><p>${esc(line.text)}</p></article>`).join('');
  return [
    `<h3 class="h2">Controls</h3>${controlGuide()}${encounters ? `<h3 class="h2">Observed creatures</h3>${encounters}` : ''}`,
    read ? `<h3 class="h2">Recent conversations</h3>${read}` : '',
  ];
}

export function controlGuide() {
  const input = G.input as Input | undefined;
  const touch = input?.device === 'touch';
  const pad = input?.device === 'gamepad';
  const key = (a: Action) => input?.controlHint?.(a) ?? ACTION_NAMES[a];
  const line = (title: string, text: string) => `<div><dt>${title}</dt><dd>${esc(text)}</dd></div>`;
  const namedSkills = touch && G.ui?.settings.skillTapMenu;
  const burst = G.rpg?.signalBurst;
  const voices = G.rpg?.spiresLit ?? 0;
  const burstInput = touch ? namedSkills ? 'Tap Skill and choose Signal Burst.' : 'Drag Skill up and outward, then release.' : `Press ${key('skill3')}.`;
  const burstGuide = burst?.unlocked
    ? `${burstInput} A shockwave staggers nearby foes. Each Voice adds reach, damage and stagger. ${voices} of 4 Voices · ${burst.radius} m reach · ${burst.cooldown} s base cooldown.`
    : 'Learn it from the first Voice. Each Voice grants a wider, stronger shockwave.';
  return `<dl class="control-guide">${[
    line('Move and look', touch ? 'Left stick, drag the open field' : pad ? 'Left stick, right stick' : 'W A S D, mouse'),
    line('Strike / draw', touch ? 'Strike. Hold to charge, drag to aim, release.' : key('attack') + '. Hold to charge, release to fire.'),
    line('Lash / aim', touch ? 'Lash. Drag to choose a catch. Tap Aim when drawn.' : key('alt') + '. Release the lash, tap to toggle aim.'),
    line('Dodge / slide', touch ? 'Tap Dodge, hold to sprint, flick down to slide.' : `${key('dash')} dodge or hold to sprint. ${key('slide')} to slide.`),
    line('Jump / leap', touch ? 'Jump. Hold to leap from a ride.' : `${key('jump')} or hold to leap from a ride.`),
    line('Lock on', touch ? 'Tap a foe. Swipe its lock brackets to change.' : key('lock') + (pad ? ' to toggle.' : ' to toggle. [ or ] changes target.')),
    line('Swap / holster', touch ? 'Swap. Hold to holster.' : key('swap') + ' or hold to holster.'),
    line('Skills', touch ? namedSkills ? 'Tap Skill and choose either move by name.' : 'Tap Skill for the first move. Drag up and inward for the second.' : `${key('skill1')}, ${key('skill2')}`),
    line('Signal Burst', burstGuide),
    line('Drink', touch ? 'Tap the flask.' : key('heal')),
    line('Interact', touch ? 'Tap the prompt. Hold when several options are nearby.' : key('interact') + ' or hold for alternatives.'),
    ...(touch || pad ? [] : [line('Road Channel', 'L')]),
  ].join('')}</dl>`;
}
