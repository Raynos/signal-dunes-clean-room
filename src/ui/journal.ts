import { G } from '../core/g';
import type { Action } from '../core/contracts';
import type { Input } from '../core/input';
import { ACTION_NAMES } from '../core/inputBindings';
import type { JournalEntry, QuestSystem } from '../quests/questSystem';
import { esc } from './dom';
import { icon } from './icons';
import { itemArt } from './itemArt';

export type JournalTab = 'active' | 'finished' | 'finds' | 'field';
export interface JournalState {
  tab: JournalTab | null;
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
const SPECIMEN: Record<string, string> = {
  skitter: 'skitter_plate', duneray: 'ray_skin', strider: 'strider_horn', jackal: 'jackal_fang', burrower: 'finback_fin',
  kite: 'kite_feather', bonepicker: 'singer_barb', glassling: 'glass_shard', golem: 'fulgurite_core',
  raider: 'banner_token', marksman: 'black_powder', rider: 'banner_token', warden: 'warden_rivet',
  echo: 'echo_shard', torspawn: 'tor_stone', cantor: 'trophy_cantor', sleeper: 'trophy_sleeper',
  skitter_gilded: 'gilded_plate', duneray_sunback: 'sunback_skin', strider_ironhorn: 'ironhorn', jackal_pale: 'pale_pelt',
  burrower_gilt: 'gilt_fin', kite_storm: 'storm_feather', bonepicker_elder: 'elder_totem', glassling_prism: 'prism_shard',
  golem_stormheart: 'stormheart_core', raider_duelist: 'duelist_sash', marksman_deadeye: 'deadeye_lens', rider_gilded: 'gilded_spur',
  warden_gilded: 'gilded_rivet', echo_discord: 'discord_shard', torspawn_heart: 'heartstone_shard',
};

export function formatDuration(seconds: number): string {
  seconds = Math.max(0, Math.floor(seconds));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor(seconds / 60) % 60;
  return (h ? `${h}h ` : '') + `${m}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export function journalBody(state: JournalState): string {
  const journal = state.tab === 'finds' || state.tab === 'field' ? undefined : G.quests?.journal?.();
  const tab = state.tab ?? (journal && journal.active.length === 0 && journal.completed.length > 0 ? 'finished' : 'active');
  const tabs = `<nav class="journal-tabs" aria-label="Journal pages">${JOURNAL_TABS.map(([id, label]) => `<button type="button" data-act="journal-view" data-arg="${id}" aria-pressed="${tab === id}">${label}</button>`).join('')}</nav>`;
  let main: string, aside = '';
  if (tab === 'finds') [main, aside] = discoveries(state.find);
  else if (tab === 'field') [main, aside] = fieldNotes(state);
  else [main, aside] = quests(tab, state, journal);
  return `<div class="col main journal-main">${tabs}${main}</div><div class="col side journal-detail">${aside ? `<div class="journal-sheet">${aside}</div>` : ''}</div>`;
}

function quests(tab: 'active' | 'finished', state: JournalState, journal?: ReturnType<QuestSystem['journal']>): [string, string] {
  const newest = journal?.byKind.main.completed.slice().reverse() ?? [];
  const rows: JournalEntry[] = tab === 'active' ? journal?.active ?? [] : [...newest, ...(journal?.completed.filter(e => e.kind !== 'main') ?? [])];
  const focus = G.ui?.chartPin ? null : G.quests?.focusId;
  const selected = rows.find(e => e.id === state.quest) ?? rows.find(e => e.id === focus) ?? rows[0];
  const title = tab === 'active' ? 'Current journeys' : 'Completed journeys';
  const options = rows.map((e) => `<button type="button" class="journal-row${e.id === selected?.id ? ' selected' : ''}" data-act="quest" data-arg="${esc(e.id)}" aria-pressed="${e.id === selected?.id}">${icon(e.status === 'active' ? PIN[e.kind] ?? 'p_side' : 'check')}<span><strong>${esc(e.title)}</strong><small>${e.chapter ? `Chapter ${e.chapter}` : e.kind === 'bounty' ? 'Hunt' : 'Side story'}${e.level ? ` · Level ${e.level}` : ''}${e.id === focus ? ' · Following' : e.tracked && e.status === 'active' ? ' · Tracked' : ''}</small></span></button>`).join('');
  const main = `<h3 class="h2">${title}</h3>${options || '<p class="empty">Nothing recorded on this page.</p>'}`;
  if (!selected) return [main, ''];
  const objectives = selected.objectives.length ? `<ul class="journal-objectives">${selected.objectives.map((o) => `<li${o.done ? ' class="done"' : ''}>${icon(o.done ? 'check' : 'p_side')}<span>${esc(o.text)}</span>${o.need > 1 ? `<b>${Math.min(o.have, o.need)} / ${o.need}</b>` : ''}</li>`).join('')}</ul>` : '';
  const steps = [...selected.steps].reverse().map((s, i) => `<li class="${s.done ? 'done' : 'current'}"><strong>${esc(s.title)}</strong><p>${esc(s.journal)}</p>${i === 0 ? objectives : ''}</li>`).join('');
  const track = selected.status === 'active' && selected.kind !== 'happening' ? `<div class="journal-follow">
    <button type="button" class="bt gold" data-act="follow" data-arg="${esc(selected.id)}">${icon('p_quest')}Follow journey</button>
    ${selected.tracked ? `<button type="button" class="bt ghost" data-act="track" data-arg="${esc(selected.id)}">Stop tracking</button>` : ''}
    </div>` : '';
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
    detail = `<article class="journal-entry journal-rubbing"><h3>${esc(tablet?.title ?? active.name)}</h3>
      ${tablet ? `<blockquote>${esc(tablet.text)}</blockquote>` : surveyRubbing(active)}
      <button type="button" class="bt ghost" data-act="journal-chart" data-arg="${esc(active.id)}">${icon('map')}Open on the Chart</button></article>`;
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

/** A rubbing of the actual patch the courier has surveyed. */
function surveyRubbing(site: { x: number; z: number; name: string }): string {
  const terrain = G.terrain;
  if (!terrain) return '';
  const samples = Array.from({ length: 9 }, (_, row) => Array.from({ length: 21 }, (_, col) =>
    terrain.heightAt(site.x + (col - 10) * 4, site.z + (row - 4) * 6)));
  const heights = samples.flat();
  const low = Math.min(...heights), relief = Math.max(8, Math.max(...heights) - low);
  const ordinate = (y: number, row: number) => 52 + row * 7 - (y - low) * 42 / relief;
  const profiles = samples.map((heights, row) => {
    const points = heights.map((y, col) => `${13 + col * 14} ${ordinate(y, row).toFixed(1)}`);
    return `<path d="M${points.join('L')}"/>`;
  }).join('');
  const y = ordinate(samples[4][10], 4).toFixed(1);
  return `<figure class="survey-rubbing">
    <svg viewBox="0 0 306 115" role="img" aria-label="Terrain surveyed around ${esc(site.name)}">
      <path class="gridline" d="M13 8V109M83 8V109M153 8V109M223 8V109M293 8V109"/>
      <g class="terrain-lines">${profiles}</g><circle class="site-mark" cx="153" cy="${y}" r="4"/>
    </svg>
  </figure>`;
}

function voiceStrip(voices: readonly number[]): string {
  return `<ol class="voice-strip">${voices.map((i) => `<li data-voice="${i}">
    ${i === 4 ? '<i aria-hidden="true"></i>' : itemArt(`voice_key_${VOICES[i]?.[0]}`, 'p_spire')}
    <span>${VOICES[i]?.[1] ?? ''}</span></li>`).join('')}</ol>`;
}

function fieldNotes(state: JournalState): [string, string] {
  const notes: { id: string; name: string; tell: string; answer: string; kind: string }[] = G.fieldJournal?.notes?.() ?? [];
  const encounters = notes.length ? notes.slice().reverse().map((note) => {
    const specimen = SPECIMEN[note.id] ?? (note.kind === 'hunt' ? `trophy_${note.id}` : undefined);
    return `<article class="field-entry${specimen ? ' illustrated' : ''}">
      ${specimen ? `<div class="field-specimen">${itemArt(specimen, 'p_elite')}</div>` : ''}
      <div><h4>${esc(note.name)}</h4><p>${esc(note.tell)}</p><p>${esc(note.answer)}</p></div></article>`;
  }).join('')
    : [...state.observations].map(([name, text]) => `<article class="field-entry"><h4>${esc(name)}</h4><p>${esc(text)}</p></article>`).join('');
  const read = state.conversations.slice(-24).reverse().map((line) => `<article class="field-entry"><h4>${esc(line.speaker)}</h4><p>${esc(line.text)}</p></article>`).join('');
  const guide = encounters ? `<details class="field-guide"><summary>Controls</summary>${controlGuide()}</details>` : `<h3 class="h2">Controls</h3>${controlGuide()}`;
  return [
    encounters ? `${guide}<h3 class="h2">Observed creatures</h3>${encounters}` : guide,
    read ? `<h3 class="h2">Recent conversations</h3>${read}` : '',
  ];
}

export function controlGuide() {
  const input = G.input as Input | undefined;
  const touch = input?.device === 'touch';
  const pad = input?.device === 'gamepad';
  const key = (a: Action) => input?.controlHint?.(a) ?? ACTION_NAMES[a];
  const line = (title: string, text: string, glyphs: readonly string[], keys: readonly string[]) => {
    const caps = touch ? glyphs.map(glyph => `<span class="control-token">${icon(glyph)}</span>`)
      : keys.map(label => `<kbd class="control-token">${esc(label)}</kbd>`);
    return `<div class="control-lesson"><dt><span class="control-name">${title}</span><span class="control-glyphs" aria-hidden="true">${caps.join('')}</span></dt><dd>${esc(text)}</dd></div>`;
  };
  const namedSkills = touch && G.ui?.settings.skillTapMenu;
  const rpg = G.rpg;
  const melee = rpg?.getWeapon?.('melee')?.icon ?? 'slash';
  const ranged = rpg?.getWeapon?.('ranged')?.icon ?? 'swap';
  const skill = rpg?.skillsFor?.(G.combat?.stance === 'ranged' ? 'ranged' : 'melee')?.[0]?.id ?? 's_whirl';
  const burst = rpg?.signalBurst;
  const voices = rpg?.spiresLit ?? 0;
  const burstInput = touch ? namedSkills ? 'Tap Skill and choose Signal Burst.' : 'Drag Skill up and outward, then release.' : `Press ${key('skill3')}.`;
  const burstGuide = burst?.unlocked
    ? `${burstInput} A shockwave staggers nearby foes. Each Voice adds reach, damage and stagger. ${voices} of 4 Voices · ${burst.radius} m reach · ${burst.cooldown} s base cooldown.`
    : 'Learn it from the first Voice. Each Voice grants a wider, stronger shockwave.';
  return `<dl class="control-guide${touch ? ' touch-guide' : ''}">${[
    line('Move and look', touch ? 'Move with the stick. Drag open ground to look.' : pad ? 'Left stick moves, right stick looks.' : 'W A S D move. Look with the mouse.', ['move_stick','look_drag'], pad ? ['LS','RS'] : ['W A S D','Mouse']),
    line('Strike / draw', touch ? 'Tap Strike to hit or hold for a heavy attack. Hold Draw, aim and release to shoot.' : key('attack') + ' strikes. Hold to charge and release to fire.', [melee,'fire'], [key('attack')]),
    line('Lash / aim', touch ? 'Face the catch marker and tap Lash. Hold and drag for a small adjustment. Tap Aim when drawn.' : key('alt') + ' casts the lash on release and toggles aim when drawn.', ['w_whip','ads'], [key('alt')]),
    line('Dodge / slide', touch ? 'Tap Dodge to evade or hold to sprint. Flick it down to slide, or use Slide when shown.' : `${key('dash')} dodges or sprints on hold. ${key('slide')} slides.`, ['dodge','slide'], [key('dash'),key('slide')]),
    line('Jump / leap', touch ? 'Tap Jump. Hold to leap from a ride.' : `${key('jump')} jumps or leaps from a ride on hold.`, ['jump'], [key('jump')]),
    line('Wake jump', touch ? 'Jump over the cutting edge. Steer along the rising sand and flick Dodge down. Tap Jump again when the crest appears.' : `Jump the cutting edge. Steer along the rising sand with ${key('slide')} held. Press ${key('jump')} when the crest appears.`, ['dodge','wake_hop'], [key('slide'),key('jump')]),
    line('Lock on', touch ? 'Tap a foe to lock, tap it again to release. Swipe its brackets to change target.' : key('lock') + (pad ? ' toggles lock.' : ' toggles lock. [ or ] changes target.'), ['lock_brackets'], [key('lock')]),
    line('Swap / holster', touch ? 'Tap the other weapon to swap. Hold to holster.' : key('swap') + ' swaps or holsters on hold.', [ranged,melee], [key('swap')]),
    line('Sung arrow', 'Release just as the bow ring doubles for a stronger shot. A single full ring still gives a full draw.', ['fire'], [key('attack')]),
    line('Skills', touch ? namedSkills ? 'Tap Skill and choose either move by name.' : 'Tap Skill for the first move. Drag it up and inward for the second.' : `${key('skill1')} and ${key('skill2')} use the two equipped skills.`, [skill], [key('skill1'),key('skill2')]),
    line('Signal Burst', burstGuide, ['s_burst'], [key('skill3')]),
    line('Drink', touch ? 'Tap the flask to drink.' : `${key('heal')} drinks from the flask.`, ['heal'], [key('heal')]),
    line('Interact', touch ? 'Tap the hand prompt. Hold it for named alternatives when several are nearby.' : key('interact') + ' uses the prompt. Hold for alternatives.', ['interact'], [key('interact')]),
    ...(touch || pad ? [] : [line('Road Channel', 'L opens the Road Channel.', ['talk'], ['L'])]),
  ].join('')}</dl>`;
}
