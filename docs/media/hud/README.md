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

<a href="exploring-p.jpg"><img src="exploring-p.jpg" height="180" alt="Exploring: the base HUD, portrait 402x874"></a> <a href="exploring-l.jpg"><img src="exploring-l.jpg" height="180" alt="Exploring: the base HUD, landscape 874x402"></a> <a href="exploring-d.jpg"><img src="exploring-d.jpg" height="180" alt="Exploring: the base HUD, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The calm HUD on the Razor's crest: out of a fight the health bar and hotbar step aside. The tracked step ('Whip-climb to the Roost') and a menu button top left, the compass strip with the area name at the top, a waymarker with its distance, three water drops under the hero, and the thumb controls (stick, strike, dodge, slide, whip, jump, waterskin). Desktop puts four menu buttons with their keys top left and a round minimap with the area name, facing and tracker top right.
- **Where:** The Razor (-168, 134), the Great Erg; main quest What the Bones Know.
- **Why:** One HUD for touch and desktop, laid out per device and window (src/ui/hud.ts; layouts in src/ui/index.ts).

## In Lastwater

<a href="in-town-p.jpg"><img src="in-town-p.jpg" height="180" alt="In Lastwater, portrait 402x874"></a> <a href="in-town-l.jpg"><img src="in-town-l.jpg" height="180" alt="In Lastwater, landscape 874x402"></a> <a href="in-town-d.jpg"><img src="in-town-d.jpg" height="180" alt="In Lastwater, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in Lastwater's plaza under the shade sails: the compass reads 'Lastwater', name tags float over Brask Irontongue's forge and the bounty board, and on desktop the minimap shows the town ring.
- **Where:** Lastwater plaza (16, 12); main quest What the Bones Know.
- **Why:** In town the minimap fills with the people you can talk to (src/ui/hud.ts, the minimap).

## In the Undercroft

<a href="in-the-undercroft-p.jpg"><img src="in-the-undercroft-p.jpg" height="180" alt="In the Undercroft, portrait 402x874"></a> <a href="in-the-undercroft-l.jpg"><img src="in-the-undercroft-l.jpg" height="180" alt="In the Undercroft, landscape 874x402"></a> <a href="in-the-undercroft-d.jpg"><img src="in-the-undercroft-d.jpg" height="180" alt="In the Undercroft, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in the dark of the Undercroft: the compass reads 'The Undercroft', the tracker 'Defeat the Vault Wardens, Hall of Wardens 0/3', the desktop minimap turns into a room plan, and the hero stands in a shaft of light from the ceiling. The frame is the same staging as zone/undercroft-hall.
- **Where:** The Hall of Wardens (64, -38, 104); main quest The Undercroft, step Hall of Wardens.
- **Why:** The dungeon keeps the same HUD; the minimap switches to the dungeon's own plan (src/ui/hud.ts; src/dungeon/layout.ts).

## In a sandstorm

<a href="sandstorm-p.jpg"><img src="sandstorm-p.jpg" height="180" alt="In a sandstorm, portrait 402x874"></a> <a href="sandstorm-l.jpg"><img src="sandstorm-l.jpg" height="180" alt="In a sandstorm, landscape 874x402"></a> <a href="sandstorm-d.jpg"><img src="sandstorm-d.jpg" height="180" alt="In a sandstorm, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The HUD in a sandstorm: the plaza browned out by blowing sand, the HUD unchanged on top.
- **Where:** Lastwater plaza (16, 12), weather storm.
- **Why:** The HUD stays readable in the zone's weather (MOODS.storm in src/render/atmosphere.ts).

## Fighting: the target frame

<a href="target-frame-p.jpg"><img src="target-frame-p.jpg" height="180" alt="Fighting: the target frame, portrait 402x874"></a> <a href="target-frame-l.jpg"><img src="target-frame-l.jpg" height="180" alt="Fighting: the target frame, landscape 874x402"></a> <a href="target-frame-d.jpg"><img src="target-frame-d.jpg" height="180" alt="Fighting: the target frame, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Fighting: a Dust Jackal locked on, its name, level and next move ('Leap') in the target frame at the top, a callout 'A jackal gathers to leap, right' over the hero, and the health bar and level badge back at the foot; desktop adds the hotbar, the health orb and a combat log.
- **Where:** Open sand (60, 150) east of Lastwater, a jackal spawned in front of the hero.
- **Why:** Lock-on names the target and gives it a big bar (the target frame in src/ui/hud.ts; lock in src/combat/combat.ts).

## A named elite

<a href="elite-target-p.jpg"><img src="elite-target-p.jpg" height="180" alt="A named elite, portrait 402x874"></a> <a href="elite-target-l.jpg"><img src="elite-target-l.jpg" height="180" alt="A named elite, landscape 874x402"></a> <a href="elite-target-d.jpg"><img src="elite-target-d.jpg" height="180" alt="A named elite, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A named elite: Old Clatter, the skitterer the size of a cart, his name and move ('Bank rising') in the target frame, the lock bracket on him and his red sand bank spreading under the hero, a callout 'Shell and claw scraping, ahead'.
- **Where:** Open sand (60, 150), Old Clatter spawned there for the shot (his lair is in the Erg at -222, 128).
- **Why:** Elites get a title line in the target frame (ELITES in src/world/cast.ts; src/ui/hud.ts).

## A boss fight: the boss bar

<a href="boss-bar-p.jpg"><img src="boss-bar-p.jpg" height="180" alt="A boss fight: the boss bar, portrait 402x874"></a> <a href="boss-bar-l.jpg"><img src="boss-bar-l.jpg" height="180" alt="A boss fight: the boss bar, landscape 874x402"></a> <a href="boss-bar-d.jpg"><img src="boss-bar-d.jpg" height="180" alt="A boss fight: the boss bar, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The boss bar: 'The Cantor, Keeper of the Fifth Voice' across the top with his phase ('Overture'), the Cantor raising his arms in a shaft of light in his chamber. The frame is the same staging as zone/cantors-chamber.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft, step 'Take the Signal Heart'.
- **Why:** A boss takes the top of the screen (the boss bar in src/ui/hud.ts; src/boss/cantor.ts).

## Talking to Rahe

<a href="talking-p.jpg"><img src="talking-p.jpg" height="180" alt="Talking to Rahe, portrait 402x874"></a> <a href="talking-l.jpg"><img src="talking-l.jpg" height="180" alt="Talking to Rahe, landscape 874x402"></a> <a href="talking-d.jpg"><img src="talking-d.jpg" height="180" alt="Talking to Rahe, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Talking to Tamsin Rahe at her door, seen over the hero's shoulder: her name and title 'Warden of Lastwater' over her line in a parchment panel at the bottom, and a Continue button.
- **Where:** Lastwater plaza (-4, 4); main quest Lastwater. A lens over the hero's shoulder from (-8, 8.5).
- **Why:** Dialogue takes the lower third so the speaker stays in view (src/quests/dialogue.ts; the dialog panel in src/ui/screens.ts; the turn in src/game.ts).

## An interaction prompt

<a href="prompt-p.jpg"><img src="prompt-p.jpg" height="180" alt="An interaction prompt, portrait 402x874"></a> <a href="prompt-l.jpg"><img src="prompt-l.jpg" height="180" alt="An interaction prompt, landscape 874x402"></a> <a href="prompt-d.jpg"><img src="prompt-d.jpg" height="180" alt="An interaction prompt, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** An interaction prompt: 'Read the bounty board' as a button beside the hero at the board, its name tag 'Bounty Board, Lastwater' over it; desktop shows its key.
- **Where:** Lastwater's bounty board (2, 12).
- **Why:** Anything usable shows one prompt button near the thumb (the prompt in src/ui/hud.ts; src/worldlogic/interact.ts).

## The pack and the hero

<a href="pack-p.jpg"><img src="pack-p.jpg" height="180" alt="The pack and the hero, portrait 402x874"></a> <a href="pack-l.jpg"><img src="pack-l.jpg" height="180" alt="The pack and the hero, landscape 874x402"></a> <a href="pack-d.jpg"><img src="pack-d.jpg" height="180" alt="The pack and the hero, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The pack: the hero on a turntable with level, name and stats (health, defence, blade and ranged damage, crit chance, waterskin), the equipped blade, whip, ranged, garb and charm slots, the bag grid with a sort button, the coin total in the header, and tabs for Pack, Journal, Chart and Settings.
- **Where:** Opened from the pack button; main quest The Third Voice.
- **Why:** Five equip slots and one bag (EQUIP_SLOTS in src/rpg/items.ts; the pack in src/ui/screens.ts).

## The quest journal

<a href="journal-p.jpg"><img src="journal-p.jpg" height="180" alt="The quest journal, portrait 402x874"></a> <a href="journal-l.jpg"><img src="journal-l.jpg" height="180" alt="The quest journal, landscape 874x402"></a> <a href="journal-d.jpg"><img src="journal-d.jpg" height="180" alt="The quest journal, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The journal: Active, Finished, Discoveries and Field notes tabs, the current journey (The Third Voice, chapter 6, level 9, tracked), its story text with Follow journey and Stop tracking, and the current step 'Saltcutters: Speak with Jun Marrow'.
- **Where:** Opened from the journal button; main quest The Third Voice.
- **Why:** The main quest is ten chapters; the journal is where you read them (src/quests/content/mainQuest.ts; src/ui/screens.ts).

## The map

<a href="map-p.jpg"><img src="map-p.jpg" height="180" alt="The map, portrait 402x874"></a> <a href="map-l.jpg"><img src="map-l.jpg" height="180" alt="The map, landscape 874x402"></a> <a href="map-d.jpg"><img src="map-d.jpg" height="180" alt="The map, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The chart: the parchment map round Lastwater with Redwall to the east and the tracked route dotted out, a compass rose and zoom buttons; on the right a search box ('Find a place'), the tracked step with its distance by route, and a list of places.
- **Where:** Opened from the map button; main quest The Third Voice.
- **Why:** The map is drawn from the zone data and revealed as you walk (src/ui/zoneMap.ts; fog in src/worldlogic/discovery.ts).

## Settings

<a href="settings-p.jpg"><img src="settings-p.jpg" height="180" alt="Settings, portrait 402x874"></a> <a href="settings-l.jpg"><img src="settings-l.jpg" height="180" alt="Settings, landscape 874x402"></a> <a href="settings-d.jpg"><img src="settings-d.jpg" height="180" alt="Settings, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Settings: tabs for Controls, Picture, Audio, Accessibility and Bindings; the Controls page with Aiming (look and ranged sensitivity, aim assist, invert vertical look, motion aiming) and Handling (left-handed layout, touch control size, tap to open the skill tray, gamepad dead zone, capture mouse on desktop).
- **Where:** Opened from the menu.
- **Why:** Few, plain settings, with the touch options a phone player needs (src/ui/screens.ts).

## The pause menu

<a href="pause-p.jpg"><img src="pause-p.jpg" height="180" alt="The pause menu, portrait 402x874"></a> <a href="pause-l.jpg"><img src="pause-l.jpg" height="180" alt="The pause menu, landscape 874x402"></a> <a href="pause-d.jpg"><img src="pause-d.jpg" height="180" alt="The pause menu, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The pause menu over the dimmed game: where you are and when it last saved ('Lastwater, Level 5, saved just now'), and Resume, Pack, Journal, Chart, Road Channel, Settings, Controls, Unstuck and Title Screen.
- **Where:** Opened from the menu button; the game is paused behind it.
- **Why:** The game saves itself; the pause card says so (src/ui/screens.ts; src/rpg/save.ts).

## A shop: Brask's Arms & Edge

<a href="shop-p.jpg"><img src="shop-p.jpg" height="180" alt="A shop: Brask's Arms &amp; Edge, portrait 402x874"></a> <a href="shop-l.jpg"><img src="shop-l.jpg" height="180" alt="A shop: Brask's Arms &amp; Edge, landscape 874x402"></a> <a href="shop-d.jpg"><img src="shop-d.jpg" height="180" alt="A shop: Brask's Arms &amp; Edge, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Brask's shop, Arms & Edge: weapons and garb with their lines and prices (Caravan Sabre, Reed Spear, Tent-Peg Mallet, Saltcutter's Layers, Sister Knives), and the Caravan Sabre compared with the worn Saltsteel Scimitar, stat by stat, over a Buy button; tabs for Buy, Sell, Buy back and Craft.
- **Where:** Brask's forge (8, 22), Lastwater.
- **Why:** Weapons are bought, sold and bought back at the four Lastwater shops (SHOPS in src/rpg/shops.ts).

## The bounty board

<a href="bounty-board-p.jpg"><img src="bounty-board-p.jpg" height="180" alt="The bounty board, portrait 402x874"></a> <a href="bounty-board-l.jpg"><img src="bounty-board-l.jpg" height="180" alt="The bounty board, landscape 874x402"></a> <a href="bounty-board-d.jpg"><img src="bounty-board-d.jpg" height="180" alt="The bounty board, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The bounty board: pinned notices ('Sand in the Stores', 'Clear Skies', 'Horns for Brask') and wanted posters ('Wanted: Old Clatter', Greyfin, Marrowjaw, Mother Carrion, Old Longhorn) with their level, coin and XP rewards and a Take the notice button each.
- **Where:** Lastwater's bounty board (2, 12); main quest The Third Voice.
- **Why:** Bounties are repeatable hunts and the way to the elites (src/quests/bounties.ts; src/quests/content/bounties.ts).

## The death screen

<a href="death-p.jpg"><img src="death-p.jpg" height="180" alt="The death screen, portrait 402x874"></a> <a href="death-l.jpg"><img src="death-l.jpg" height="180" alt="The death screen, landscape 874x402"></a> <a href="death-d.jpg"><img src="death-d.jpg" height="180" alt="The death screen, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The death screen: 'The Sand Takes You' over the dimmed game, 'The dunes keep what they take. They did not keep you.' and a Rise at the last camp button.
- **Where:** Lastwater plaza, the hero killed by script.
- **Why:** Death costs little: you get up at the last camp (the death panel in src/ui/screens.ts).

## The title card

<a href="title-card-p.jpg"><img src="title-card-p.jpg" height="180" alt="The title card, portrait 402x874"></a> <a href="title-card-l.jpg"><img src="title-card-l.jpg" height="180" alt="The title card, landscape 874x402"></a> <a href="title-card-d.jpg"><img src="title-card-d.jpg" height="180" alt="The title card, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The title card: 'The Long Signal', 'Signal Dunes', 'Something under the sand is singing.', New Game and Settings, over the hero at the Broken Caravan at dawn with the Sleeper's spire behind.
- **Where:** The game's first screen, before a save exists.
- **Why:** The pitch in one line, then straight into the game (the title panel in src/ui/screens.ts).

## Level up

<a href="level-up-p.jpg"><img src="level-up-p.jpg" height="180" alt="Level up, portrait 402x874"></a> <a href="level-up-l.jpg"><img src="level-up-l.jpg" height="180" alt="Level up, landscape 874x402"></a> <a href="level-up-d.jpg"><img src="level-up-d.jpg" height="180" alt="Level up, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Level up: a 'Level up, Level 6, The desert makes room for you' card in the top right corner (bottom left on desktop), the HUD otherwise calm on the Razor's crest.
- **Where:** The Razor (-168, 134).
- **Why:** Levels are announced, not hidden in a menu (rpg:levelup in src/ui/hud.ts; curves in src/rpg/curves.ts).

## Discovering a place

<a href="discovered-p.jpg"><img src="discovered-p.jpg" height="180" alt="Discovering a place, portrait 402x874"></a> <a href="discovered-l.jpg"><img src="discovered-l.jpg" height="180" alt="Discovering a place, landscape 874x402"></a> <a href="discovered-d.jpg"><img src="discovered-d.jpg" height="180" alt="Discovering a place, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Discovering a place: a 'Discovered, The Hull, A ship that sailed on sand' card in the corner, the hero walking in under the Hull's ribs.
- **Where:** The Hull (-52, -112), the Wormgrave's east edge.
- **Why:** Every named place pays out once and says something about itself (Discovery.discover in src/worldlogic/discovery.ts).

## A chapter complete

<a href="quest-complete-p.jpg"><img src="quest-complete-p.jpg" height="180" alt="A chapter complete, portrait 402x874"></a> <a href="quest-complete-l.jpg"><img src="quest-complete-l.jpg" height="180" alt="A chapter complete, landscape 874x402"></a> <a href="quest-complete-d.jpg"><img src="quest-complete-d.jpg" height="180" alt="A chapter complete, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A chapter complete: a 'The Long Signal, Chapter Complete, Lastwater' card in the corner, and the tracker already on the next chapter's first step, 'Speak with Hask'.
- **Where:** Lastwater plaza; the last step of main quest Lastwater completed by script.
- **Why:** Each chapter ends with a banner and its rewards, then the next one starts (quest:completed in src/ui/hud.ts; src/quests/content/mainQuest.ts).

## Low health

<a href="low-health-p.jpg"><img src="low-health-p.jpg" height="180" alt="Low health, portrait 402x874"></a> <a href="low-health-l.jpg"><img src="low-health-l.jpg" height="180" alt="Low health, landscape 874x402"></a> <a href="low-health-d.jpg"><img src="low-health-d.jpg" height="180" alt="Low health, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Low health: the bar down to 29 of 240, the screen edges washed red, two Dust Jackals closing, one locked in the target frame with a callout 'A jackal gathers to leap, right'.
- **Where:** Open sand (60, 150), the hero's health set low by script.
- **Why:** Danger is shown on the whole screen, not just the bar (src/ui/hud.ts).

## Riding a camel

<a href="riding-a-camel-p.jpg"><img src="riding-a-camel-p.jpg" height="180" alt="Riding a camel, portrait 402x874"></a> <a href="riding-a-camel-l.jpg"><img src="riding-a-camel-l.jpg" height="180" alt="Riding a camel, landscape 874x402"></a> <a href="riding-a-camel-d.jpg"><img src="riding-a-camel-d.jpg" height="180" alt="Riding a camel, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Riding Patience, the hero's camel, along the Bone Road: the hero in the saddle, the thumb controls cut to the mount's (jump, sprint, dismount).
- **Where:** The Bone Road (-70, 14) west of Lastwater.
- **Why:** 'Rideable camels' (ZONE-DESCRIPTION.md); the first is given by Hask (src/mounts/camels.ts).

## Riding the Singer

<a href="riding-the-singer-p.jpg"><img src="riding-the-singer-p.jpg" height="180" alt="Riding the Singer, portrait 402x874"></a> <a href="riding-the-singer-l.jpg"><img src="riding-the-singer-l.jpg" height="180" alt="Riding the Singer, landscape 874x402"></a> <a href="riding-the-singer-d.jpg"><img src="riding-the-singer-d.jpg" height="180" alt="Riding the Singer, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Riding the Singer: the hero astride the great worm's spined head as it ploughs toward Lastwater, the worm's own buttons (Dive, Surge), a 'Hold Jump to leap off' prompt and the tracker 'Ride the Singer to the Glass Flats 0/4'.
- **Where:** The Great Erg (-150, 60); main quest Ride the Undertow, step Ride the Undertow.
- **Why:** The game's big set piece: you whip-hook the thing that lives in the sand and ride it (src/mounts/singer.ts).

## Aiming a rifle in first person

<a href="aiming-p.jpg"><img src="aiming-p.jpg" height="180" alt="Aiming a rifle in first person, portrait 402x874"></a> <a href="aiming-l.jpg"><img src="aiming-l.jpg" height="180" alt="Aiming a rifle in first person, landscape 874x402"></a> <a href="aiming-d.jpg"><img src="aiming-d.jpg" height="180" alt="Aiming a rifle in first person, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: no target is in the frame. Aiming a rifle in first person: the Glasseye rifle up in the hero's hands, the crosshair over the dunes and Redwall, the ranged buttons (Draw and release, aim, holster) on the right.
- **Where:** Open sand (60, 150); main quest The Hollow Banner.
- **Why:** Ranged weapons switch to first person (setStance in src/combat/combat.ts; the viewmodel in src/render/viewmodel.ts).
