# The HUD

The HUD in its contexts and every panel, in portrait, landscape and desktop.

Re-shoot: `node tools/media/shoot.mjs hud/` (see `../README.md`). Captions live in `tools/media/shots.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [Exploring: the base HUD](#exploring-the-base-hud)
- [In Lastwater](#in-lastwater)
- [In the Undercroft](#in-the-undercroft)
- [In a sandstorm](#in-a-sandstorm)
- [Fighting: the target frame](#fighting-the-target-frame)
- [A named elite](#a-named-elite)
- [A boss fight: the boss bar](#a-boss-fight-the-boss-bar)
- [Talking to Rahe](#talking-to-rahe)
- [An interaction prompt](#an-interaction-prompt)
- [The pack and the hero](#the-pack-and-the-hero)
- [The quest journal](#the-quest-journal)
- [The map](#the-map)
- [Settings](#settings)
- [The pause menu](#the-pause-menu)
- [A shop: Brask's Arms & Edge](#a-shop-brasks-arms--edge)
- [The bounty board](#the-bounty-board)
- [The death screen](#the-death-screen)
- [The title card](#the-title-card)
- [Level up](#level-up)
- [Discovering a place](#discovering-a-place)
- [A chapter complete](#a-chapter-complete)
- [Low health](#low-health)
- [Riding a camel](#riding-a-camel)
- [Riding the Singer](#riding-the-singer)
- [Aiming a rifle in first person](#aiming-a-rifle-in-first-person)

## Exploring: the base HUD

![Exploring: the base HUD, portrait 402x874](exploring-p.jpg) ![Exploring: the base HUD, landscape 874x402](exploring-l.jpg)

![Exploring: the base HUD, desktop 1440x900](exploring-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The base HUD on the Razor's crest: level badge, health and energy bars, waterskin drops and coin top left, the tracked quest under them, menu buttons and the minimap with the area name top right, a waymarker with its distance, and the thumb controls. Touch layouts carry a stick and thumb buttons; desktop moves everything to a hotbar with key labels and a log on the left.
- **Where:** The Razor (-168, 134), the Great Erg; main quest What the Bones Know.
- **Why:** One HUD for touch and desktop, laid out per device and window (src/ui/hud.ts; layouts in src/ui/index.ts).

## In Lastwater

![In Lastwater, portrait 402x874](in-town-p.jpg) ![In Lastwater, landscape 874x402](in-town-l.jpg)

![In Lastwater, desktop 1440x900](in-town-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in Lastwater's plaza under the shade sails: the minimap shows the town ring and the NPC markers, the tracker the current step.
- **Where:** Lastwater plaza (16, 12); main quest What the Bones Know.
- **Why:** In town the minimap fills with the people you can talk to (src/ui/hud.ts, the minimap).

## In the Undercroft

![In the Undercroft, portrait 402x874](in-the-undercroft-p.jpg) ![In the Undercroft, landscape 874x402](in-the-undercroft-l.jpg)

![In the Undercroft, desktop 1440x900](in-the-undercroft-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in the dark of the Undercroft: the area reads 'The Undercroft', the tracker 'Defeat the Vault Wardens 0/3', and the hero stands in a shaft of light from the ceiling.
- **Where:** The Hall of Wardens (64, -38, 104); main quest The Undercroft, step Hall of Wardens.
- **Why:** The dungeon keeps the same HUD; the minimap switches to the dungeon's own plan (src/ui/hud.ts; src/dungeon/layout.ts).

## In a sandstorm

![In a sandstorm, portrait 402x874](sandstorm-p.jpg) ![In a sandstorm, landscape 874x402](sandstorm-l.jpg)

![In a sandstorm, desktop 1440x900](sandstorm-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in a sandstorm: the plaza browned out by blowing sand, the HUD unchanged on top.
- **Where:** Lastwater plaza (16, 12), weather storm.
- **Why:** The HUD stays readable in the zone's weather (MOODS.storm in src/render/atmosphere.ts).

## Fighting: the target frame

![Fighting: the target frame, portrait 402x874](target-frame-p.jpg) ![Fighting: the target frame, landscape 874x402](target-frame-l.jpg)

![Fighting: the target frame, desktop 1440x900](target-frame-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Fighting: a Dust Jackal locked on, its name and level in the target frame at the top and a small bar over its head, the lock reticle on it, the red edge of a hit on the hero.
- **Where:** Open sand (60, 150) east of Lastwater, a jackal spawned in front of the hero.
- **Why:** Lock-on names the target and gives it a big bar (the target frame in src/ui/hud.ts; lock in src/combat/combat.ts).

## A named elite

![A named elite](elite-target.jpg)

- **What:** A named elite: Old Clatter, the skitterer the size of a cart, his name and 'Elite' over his bar at the top, a -59 damage number popping.
- **Where:** Open sand (60, 150), Old Clatter spawned there for the shot (his lair is in the Erg at -222, 128).
- **Why:** Elites get a title line in the target frame (ELITES in src/world/cast.ts; src/ui/hud.ts).

## A boss fight: the boss bar

![A boss fight: the boss bar, portrait 402x874](boss-bar-p.jpg) ![A boss fight: the boss bar, landscape 874x402](boss-bar-l.jpg)

![A boss fight: the boss bar, desktop 1440x900](boss-bar-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The boss bar: 'The Cantor, Keeper of the Fifth Voice' across the top with its phase ticks and 'Phase I', the Cantor waiting in a shaft of light in his chamber.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft, step 'Take the Signal Heart'.
- **Why:** A boss takes the top of the screen (the boss bar in src/ui/hud.ts; src/boss/cantor.ts).

## Talking to Rahe

![Talking to Rahe, portrait 402x874](talking-p.jpg) ![Talking to Rahe, landscape 874x402](talking-l.jpg)

![Talking to Rahe, desktop 1440x900](talking-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Talking to Tamsin Rahe: the camera turns over the hero's shoulder to her, her name and title 'Warden of Lastwater' in a tag, her line in a panel at the bottom with 'Tap to continue'.
- **Where:** Lastwater plaza (-4, 4); main quest Lastwater.
- **Why:** Dialogue takes the lower third so the speaker stays in view (src/quests/dialogue.ts; the dialog panel in src/ui/screens.ts; the turn in src/game.ts).

## An interaction prompt

![An interaction prompt](prompt.jpg)

- **What:** An interaction prompt: 'Read the bounty board' as a button beside the hero at the board, its name tag 'Bounty Board, Lastwater' over it.
- **Where:** Lastwater's bounty board (2, 12).
- **Why:** Anything usable shows one prompt button near the thumb (the prompt in src/ui/hud.ts; src/worldlogic/interact.ts).

## The pack and the hero

![The pack and the hero, portrait 402x874](pack-p.jpg) ![The pack and the hero, landscape 874x402](pack-l.jpg)

![The pack and the hero, desktop 1440x900](pack-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The pack: equipped blade, whip, ranged, garb and charm slots at the top, the bag grid below with stack counts, the coin total in the header, and tabs for Pack, Journal, Map and Settings.
- **Where:** Opened from the pack button; main quest The Third Voice.
- **Why:** Five equip slots and one bag (EQUIP_SLOTS in src/rpg/items.ts; the pack in src/ui/screens.ts).

## The quest journal

![The quest journal, portrait 402x874](journal-p.jpg) ![The quest journal, landscape 874x402](journal-l.jpg)

![The quest journal, desktop 1440x900](journal-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The journal: the active chapter (The Third Voice, tracked) and the finished ones ticked off with their level and biome, the chapter's story text and current step, 'Stop tracking', and the discoveries counters.
- **Where:** Opened from the journal button; main quest The Third Voice.
- **Why:** The main quest is ten chapters; the journal is where you read them (src/quests/content/mainQuest.ts; src/ui/screens.ts).

## The map

![The map, portrait 402x874](map-p.jpg) ![The map, landscape 874x402](map-l.jpg)

![The map, desktop 1440x900](map-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The chart: the parchment map of the zone with Lastwater in the middle, the roads, the gates, the Sleeper's marker, the quest marker in the Glass Flats, the unexplored parts fogged, a legend and zoom buttons.
- **Where:** Opened from the map button; main quest The Third Voice.
- **Why:** The map is drawn from the zone data and revealed as you walk (src/ui/zoneMap.ts; fog in src/worldlogic/discovery.ts).

## Settings

![Settings, portrait 402x874](settings-p.jpg) ![Settings, landscape 874x402](settings-l.jpg)

![Settings, desktop 1440x900](settings-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Settings: look sensitivity, invert vertical look, left-handed controls and gyro aiming; quality Low to Ultra; master, music and effects volume.
- **Where:** Opened from the menu.
- **Why:** Few, plain settings, with the touch options a phone player needs (src/ui/screens.ts).

## The pause menu

![The pause menu, portrait 402x874](pause-p.jpg) ![The pause menu, landscape 874x402](pause-l.jpg)

![The pause menu, desktop 1440x900](pause-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The pause menu over the dimmed game: where you are and when it last saved ('Lastwater, Level 3, saved just now'), and Resume, Pack, Journal, Chart, Settings and Title.
- **Where:** Opened from the menu button; the game is paused behind it.
- **Why:** The game saves itself; the pause card says so (src/ui/screens.ts; src/rpg/save.ts).

## A shop: Brask's Arms & Edge

![A shop: Brask's Arms & Edge, portrait 402x874](shop-p.jpg) ![A shop: Brask's Arms & Edge, landscape 874x402](shop-l.jpg)

![A shop: Brask's Arms & Edge, desktop 1440x900](shop-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Brask's shop, Arms & Edge: his greeting, weapons and garb with prices, and the Caravan Sabre's card with its damage, compared with the equipped scimitar, and a Buy button; tabs for Buy, Sell and Buy back.
- **Where:** Brask's forge (8, 22), Lastwater.
- **Why:** Weapons are bought, sold and bought back at the four Lastwater shops (SHOPS in src/rpg/shops.ts).

## The bounty board

![The bounty board, portrait 402x874](bounty-board-p.jpg) ![The bounty board, landscape 874x402](bounty-board-l.jpg)

![The bounty board, desktop 1440x900](bounty-board-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The bounty board: pinned notices ('Sand in the Stores', 'Clear Skies') and wanted posters ('Wanted: Old Clatter') with their level, coin and XP rewards and a Take the notice button.
- **Where:** Lastwater's bounty board (2, 12); main quest The Third Voice.
- **Why:** Bounties are repeatable hunts and the way to the elites (src/quests/bounties.ts; src/quests/content/bounties.ts).

## The death screen

![The death screen, portrait 402x874](death-p.jpg) ![The death screen, landscape 874x402](death-l.jpg)

![The death screen, desktop 1440x900](death-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The death screen: 'The Sand Takes You' over the dimmed game, 'The dunes keep what they take. They did not keep you.' and a Rise at the last camp button.
- **Where:** Lastwater plaza, the hero killed by script.
- **Why:** Death costs little: you get up at the last camp (the death panel in src/ui/screens.ts).

## The title card

![The title card, portrait 402x874](title-card-p.jpg) ![The title card, landscape 874x402](title-card-l.jpg)

![The title card, desktop 1440x900](title-card-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The title card: 'The Long Signal', 'Signal Dunes', 'Something under the sand is singing.', New game and Settings over the Broken Caravan at dawn, 'A desert, a whip, a very large secret' at the foot.
- **Where:** The game's first screen, before a save exists.
- **Why:** The pitch in one line, then straight into the game (the title panel in src/ui/screens.ts).

## Level up

![Level up, portrait 402x874](level-up-p.jpg) ![Level up, landscape 874x402](level-up-l.jpg)

(portrait 402x874; landscape 874x402)

- **What:** Level up: the 'Level 4' banner with 'The desert makes room for you' across the middle of the screen, the level badge already reading 4.
- **Where:** The Razor (-168, 134).
- **Why:** Levels are announced, not hidden in a menu (rpg:levelup in src/ui/hud.ts; curves in src/rpg/curves.ts).

## Discovering a place

![Discovering a place, portrait 402x874](discovered-p.jpg) ![Discovering a place, landscape 874x402](discovered-l.jpg)

(portrait 402x874; landscape 874x402)

- **What:** Discovering a place: the 'Discovered: The Hull' banner with its line 'A ship that sailed on sand', the hero under the Hull's ribs.
- **Where:** The Hull (-52, -112), the Wormgrave's east edge.
- **Why:** Every named place pays out once and says something about itself (Discovery.discover in src/worldlogic/discovery.ts).

## A chapter complete

![A chapter complete, portrait 402x874](quest-complete-p.jpg) ![A chapter complete, landscape 874x402](quest-complete-l.jpg)

(portrait 402x874; landscape 874x402)

- **What:** A chapter complete: 'The Long Signal: Chapter Complete, Lastwater' banner, the reward rows (First Voice Key, Marks +60) on the left, and the tracker already on the next chapter, The First Voice.
- **Where:** Lastwater plaza; the last step of main quest Lastwater completed by script.
- **Why:** Each chapter ends with a banner and its rewards, then the next one starts (quest:completed in src/ui/hud.ts; src/quests/content/mainQuest.ts).

## Low health

![Low health, portrait 402x874](low-health-p.jpg)

![Low health, desktop 1440x900](low-health-d.jpg)

(portrait 402x874; desktop 1440x900)

- **What:** Low health: the bar down to 23 of 190, the screen edges washed red, two Dust Jackals closing.
- **Where:** Open sand (60, 150), the hero's health set low by script.
- **Why:** Danger is shown on the whole screen, not just the bar (src/ui/hud.ts).

## Riding a camel

![Riding a camel, portrait 402x874](riding-a-camel-p.jpg) ![Riding a camel, landscape 874x402](riding-a-camel-l.jpg)

![Riding a camel, desktop 1440x900](riding-a-camel-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Riding Patience, the hero's camel, along the Bone Road: the hero in the saddle, the same HUD with the mount's buttons.
- **Where:** The Bone Road (-70, 14) west of Lastwater.
- **Why:** 'Rideable camels' (ZONE-DESCRIPTION.md); the first is given by Hask (src/mounts/camels.ts).

## Riding the Singer

![Riding the Singer, portrait 402x874](riding-the-singer-p.jpg) ![Riding the Singer, landscape 874x402](riding-the-singer-l.jpg)

![Riding the Singer, desktop 1440x900](riding-the-singer-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Riding the Singer: the hero on the great worm's spined back as it ploughs through the Erg, 'Hold Jump to leap off' prompt, the tracker 'Ride the Singer to the Glass Flats 1/4'.
- **Where:** The Great Erg (-150, 60); main quest Ride the Undertow, step Ride the Undertow.
- **Why:** The game's big set piece: you whip-hook the thing that lives in the sand and ride it (src/mounts/singer.ts).

## Aiming a rifle in first person

![Aiming a rifle in first person, portrait 402x874](aiming-p.jpg) ![Aiming a rifle in first person, landscape 874x402](aiming-l.jpg)

![Aiming a rifle in first person, desktop 1440x900](aiming-d.jpg)

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Aiming a rifle in first person: the Glasseye rifle up in the hero's hands, the crosshair on a Dust Jackal, the ranged buttons (fire, reload, scope) on the right.
- **Where:** Open sand (60, 150); main quest The Hollow Banner.
- **Why:** Ranged weapons switch to first person (setStance in src/combat/combat.ts; the viewmodel in src/render/viewmodel.ts).
