// Boot the quest side of the game: story flags, quests, dialogue, bounties, happenings and
// collectibles, all hung on `G`. Call `initQuests()` after G.events exists (G.rpg / G.motor /
// G.spawner may arrive later; everything is guarded). Call the returned `update(dt)` every frame.

import { G } from '../core/g';
import { Story } from './story';
import { QuestSystem } from './questSystem';
import { Dialogue } from './dialogue';
import { Bounties } from './bounties';
import { Happenings } from './happenings';
import { Collectibles } from './collectibles';
import { Journey } from './journey';
import { FieldJournal } from './fieldNotes';
import { MAIN_QUEST } from './content/mainQuest';
import { SIDE_QUESTS } from './content/sideQuests';
import { NPC_SCRIPTS } from './content/npcDialogue';

export interface SaveHandlerLike {
  save(): unknown;
  load(data: unknown): void;
  reset?(): void;
}

export interface QuestRuntime {
  story: Story;
  quests: QuestSystem;
  dialog: Dialogue;
  bounties: Bounties;
  happenings: Happenings;
  collectibles: Collectibles;
  journey: Journey;
  update(dt: number): void;
  /** Hand in rpg/save.ts `registerSave`. Story loads first so quests see the right flags. */
  registerSaves(registerSave: (key: string, h: SaveHandlerLike) => void): void;
}

export function initQuests(): QuestRuntime {
  const story = new Story();
  G.story = story;
  const quests = new QuestSystem();
  G.quests = quests;
  const dialog = new Dialogue(NPC_SCRIPTS);
  G.dialog = dialog;
  const bounties = new Bounties(quests);
  G.bounties = bounties;
  const happenings = new Happenings(quests);
  G.happenings = happenings;
  const collectibles = new Collectibles();
  G.collectibles = collectibles;
  const journey = new Journey();
  G.journey = journey;
  const field = new FieldJournal();
  G.fieldJournal = field;
  // Register content last: chapter 1 auto-starts as soon as it is registered.
  quests.register([...MAIN_QUEST, ...SIDE_QUESTS]);

  return {
    story, quests, dialog, bounties, happenings, collectibles, journey,
    update(dt: number) {
      if (G.trials?.current) return;
      quests.update(dt);
      bounties.update(dt);
      happenings.update(dt);
      collectibles.update(dt);
      journey.update(dt);
    },
    registerSaves(registerSave) {
      registerSave('story', { save: () => story.serialize(), load: (d) => story.deserialize(d), reset: () => story.reset() });
      registerSave('collectibles', { save: () => collectibles.serialize(), load: (d) => collectibles.deserialize(d), reset: () => collectibles.reset() });
      registerSave('quests', { save: () => quests.serialize(), load: (d) => quests.deserialize(d), reset: () => quests.reset() });
      registerSave('bounties', { save: () => bounties.serialize(), load: (d) => bounties.deserialize(d), reset: () => bounties.reset() });
      registerSave('journey', { save: () => journey.serialize(), load: (d) => journey.deserialize(d), reset: () => journey.reset() });
      registerSave('field_notes', { save: () => field.serialize(), load: (d) => field.load(d), reset: () => field.load(null) });
      registerSave('happenings', { save: () => happenings.serialize(), load: (d) => happenings.deserialize(d), reset: () => happenings.reset() });
    },
  };
}

export { Story, QuestSystem, Dialogue, Bounties, Happenings, Collectibles };
export { QUEST_ITEMS } from './items';
export { TABLETS, LOADING_TIPS, AREA_SUBTITLES, EXTRA_BLURBS } from './content/lore';
export { SLEEPER_CORES, SLEEPER_PHASES, UC_ROOMS } from './content/mainQuest';
