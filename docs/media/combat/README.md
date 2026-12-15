# Combat

Weapons, skills, enemies, elites and bosses, staged with the hero kept alive and the camera held.

Re-shoot: `node tools/media/shoot.mjs combat/` (see `../README.md`). Captions live in `tools/media/shots.js`; regenerate this file with `node tools/media/readme.mjs`.

## Contents

- [The scimitar: a flowing combo](#the-scimitar-a-flowing-combo)
- [The spear: a long thrust](#the-spear-a-long-thrust)
- [Paired daggers](#paired-daggers)
- [The maul: a ground slam](#the-maul-a-ground-slam)
- [The whip: a crack at range](#the-whip-a-crack-at-range)
- [The bow in first person](#the-bow-in-first-person)
- [The repeater](#the-repeater)
- [The rifle](#the-rifle)
- [A blade skill](#a-blade-skill)
- [A second skill](#a-second-skill)
- [Sand Skitterers and a Gilded rare](#sand-skitterers-and-a-gilded-rare)
- [Dune Rays](#dune-rays)
- [Horned Striders](#horned-striders)
- [A Finback in the sand](#a-finback-in-the-sand)
- [Carrion Kites](#carrion-kites)
- [A Fulgurite Golem and Glasslings](#a-fulgurite-golem-and-glasslings)
- [Hollow Banner raiders](#hollow-banner-raiders)
- [Vault Wardens](#vault-wardens)
- [Echoes](#echoes)
- [Torspawn under the Sleeper](#torspawn-under-the-sleeper)
- [Greyfin, an elite Finback](#greyfin-an-elite-finback)
- [Marrowjaw](#marrowjaw)
- [Old Longhorn](#old-longhorn)
- [The Prism Tyrant](#the-prism-tyrant)
- [Deadeye Vane](#deadeye-vane)
- [Captain Rusk at the Red Gate](#captain-rusk-at-the-red-gate)
- [Heartstone at the Listeners](#heartstone-at-the-listeners)
- [The Cantor](#the-cantor)
- [Uzur-Tor, the mountain that walks](#uzur-tor-the-mountain-that-walks)

## The scimitar: a flowing combo

<a href="scimitar-p.jpg"><img src="scimitar-p.jpg" height="180" alt="The scimitar: a flowing combo, portrait 402x874"></a> <a href="scimitar-l.jpg"><img src="scimitar-l.jpg" height="180" alt="The scimitar: a flowing combo, landscape 874x402"></a> <a href="scimitar-d.jpg"><img src="scimitar-d.jpg" height="180" alt="The scimitar: a flowing combo, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The scimitar mid-combo: the hero cutting into a pack of Dust Jackals on the open Erg, a damage number popping, the target frame on the nearest with its next move ('Snap') and a callout of where the bite comes from.
- **Where:** Open erg (-130, 60) west of Lastwater, jackals spawned for the shot.
- **Why:** The scimitar is the balanced blade: Rising Cut, Return Cut, Crescent (SCIMITAR in src/rpg/moves.ts).

## The spear: a long thrust

<a href="spear-p.jpg"><img src="spear-p.jpg" height="180" alt="The spear: a long thrust, portrait 402x874"></a> <a href="spear-l.jpg"><img src="spear-l.jpg" height="180" alt="The spear: a long thrust, landscape 874x402"></a> <a href="spear-d.jpg"><img src="spear-d.jpg" height="180" alt="The spear: a long thrust, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The spear: the hero with the Banner Partisan squared up to two Hollow Banner raiders with drawn swords at the canyon's mouth on the Red Road.
- **Where:** The Red Road (120, -8) under Redwall.
- **Why:** Reach: thrusts that keep foes at a distance (SPEAR in src/rpg/moves.ts; spear_partisan in src/rpg/items.ts).

## Paired daggers

<a href="daggers-p.jpg"><img src="daggers-p.jpg" height="180" alt="Paired daggers, portrait 402x874"></a> <a href="daggers-l.jpg"><img src="daggers-l.jpg" height="180" alt="Paired daggers, landscape 874x402"></a> <a href="daggers-d.jpg"><img src="daggers-d.jpg" height="180" alt="Paired daggers, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Paired daggers: the Rimrunner Kris in a fast rake through three Sand Skitterers, several hit numbers at once, the target frame on one of them.
- **Where:** Open erg (-130, 60).
- **Why:** Daggers trade reach for speed: five quick steps, Flick to Twin Rend (DAGGERS in src/rpg/moves.ts).

## The maul: a ground slam

<a href="maul-p.jpg"><img src="maul-p.jpg" height="180" alt="The maul: a ground slam, portrait 402x874"></a> <a href="maul-l.jpg"><img src="maul-l.jpg" height="180" alt="The maul: a ground slam, landscape 874x402"></a> <a href="maul-d.jpg"><img src="maul-d.jpg" height="180" alt="The maul: a ground slam, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The maul: Dunebreaker raised against two Bonepickers on the dark sand of the Wormgrave, a fossil rib beside them, the target frame reading 'Cut'.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** Heavy, slow blows and a ground slam (MAUL in src/rpg/moves.ts); Dunebreaker is Old Longhorn's drop (src/rpg/items.ts).

## The whip: a crack at range

<a href="whip-p.jpg"><img src="whip-p.jpg" height="180" alt="The whip: a crack at range, portrait 402x874"></a> <a href="whip-l.jpg"><img src="whip-l.jpg" height="180" alt="The whip: a crack at range, landscape 874x402"></a> <a href="whip-d.jpg"><img src="whip-d.jpg" height="180" alt="The whip: a crack at range, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The whip cracked at range: the hero's arm out at a Horned Strider six metres away, its target frame reading 'Charge', wild camels grazing behind.
- **Where:** Open erg (-130, 60).
- **Why:** The whip is its own slot: it hits at range, pulls, and grapples rock lips ('Whips also move you', ZONE-DESCRIPTION.md, Weapons; WHIP in src/rpg/moves.ts).

## The bow in first person

<a href="bow-p.jpg"><img src="bow-p.jpg" height="180" alt="The bow in first person, portrait 402x874"></a> <a href="bow-l.jpg"><img src="bow-l.jpg" height="180" alt="The bow in first person, landscape 874x402"></a> <a href="bow-d.jpg"><img src="bow-d.jpg" height="180" alt="The bow in first person, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: no foe is in the frame; the reticle sits on a wild camel. The bow in first person: the Banner Longbow drawn and held, the reticle out over the open Erg.
- **Where:** The Great Erg west of Lastwater (-130, 60).
- **Why:** Ranged weapons go first person, drawn and held (setStance in src/combat/combat.ts; BOW in src/rpg/moves.ts).

## The repeater

<a href="repeater-p.jpg"><img src="repeater-p.jpg" height="180" alt="The repeater, portrait 402x874"></a> <a href="repeater-l.jpg"><img src="repeater-l.jpg" height="180" alt="The repeater, landscape 874x402"></a> <a href="repeater-d.jpg"><img src="repeater-d.jpg" height="180" alt="The repeater, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The repeater in first person: the Hornet's drum up with its round count, the crosshair over the salt pan, glass shards and the Glass Spire ahead.
- **Where:** The Glass Flats (140, 150).
- **Why:** Repeaters fire bolts from a drum, 18 on the Hornet (repeater_hornet in src/rpg/items.ts).

## The rifle

<a href="rifle-p.jpg"><img src="rifle-p.jpg" height="180" alt="The rifle, portrait 402x874"></a> <a href="rifle-l.jpg"><img src="rifle-l.jpg" height="180" alt="The rifle, landscape 874x402"></a> <a href="rifle-d.jpg"><img src="rifle-d.jpg" height="180" alt="The rifle, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: the marksman is a speck in the canyon. The Glasseye rifle just fired, the 'Reloading' counter by the reticle, the canyon walls of Redwall ahead.
- **Where:** The Red Road (120, -8).
- **Why:** The rifle is one slow, hard shot with a ground lens (rifle_glasseye in src/rpg/items.ts; RIFLE in src/rpg/moves.ts).

## A blade skill

<a href="skill-p.jpg"><img src="skill-p.jpg" height="180" alt="A blade skill, portrait 402x874"></a> <a href="skill-l.jpg"><img src="skill-l.jpg" height="180" alt="A blade skill, landscape 874x402"></a> <a href="skill-d.jpg"><img src="skill-d.jpg" height="180" alt="A blade skill, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A blade skill: the hero spinning through three Dust Jackals, damage numbers on each, the skill's 9.8 s cooldown on its button.
- **Where:** Open erg (-130, 60).
- **Why:** Each weapon class carries two skills on cooldowns; the scimitar's first is Whirling Dervish (skills in src/rpg/moves.ts).

## A second skill

<a href="skill-two-p.jpg"><img src="skill-two-p.jpg" height="180" alt="A second skill, portrait 402x874"></a> <a href="skill-two-l.jpg"><img src="skill-two-l.jpg" height="180" alt="A second skill, landscape 874x402"></a> <a href="skill-two-d.jpg"><img src="skill-two-d.jpg" height="180" alt="A second skill, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A second blade skill: the hero's sweep through three Sand Skitterers, a hit number and a callout 'Claws scrape the sand, left'.
- **Where:** Open erg (-130, 60).
- **Why:** The second skill slot, on its own cooldown (skillsFor in src/rpg/rpg.ts; src/rpg/moves.ts).

## Sand Skitterers and a Gilded rare

<a href="skitterers-p.jpg"><img src="skitterers-p.jpg" height="180" alt="Sand Skitterers and a Gilded rare, portrait 402x874"></a> <a href="skitterers-l.jpg"><img src="skitterers-l.jpg" height="180" alt="Sand Skitterers and a Gilded rare, landscape 874x402"></a> <a href="skitterers-d.jpg"><img src="skitterers-d.jpg" height="180" alt="Sand Skitterers and a Gilded rare, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Sand Skitterers, spiny sand crabs, closing on the hero across the Erg, the Gilded Skitterer rare among them.
- **Where:** Open erg (-130, 60).
- **Why:** The Erg's swarm enemy, with a gilded rare to hunt (ENEMIES skitter in src/world/cast.ts).

## Dune Rays

<a href="dune-rays-p.jpg"><img src="dune-rays-p.jpg" height="180" alt="Dune Rays, portrait 402x874"></a> <a href="dune-rays-l.jpg"><img src="dune-rays-l.jpg" height="180" alt="Dune Rays, landscape 874x402"></a> <a href="dune-rays-d.jpg"><img src="dune-rays-d.jpg" height="180" alt="Dune Rays, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Dune Rays: a flat, winged ray gliding low over the sand toward the hero, its target frame reading 'Swoop' and a callout 'Wings folding for a dive, ahead'.
- **Where:** Open erg (-130, 60), the rays spawned unengaged.
- **Why:** They swoop riders off the crests (ENEMIES duneray in src/world/cast.ts; the 'Clear Skies' notice in src/quests/content/bounties.ts).

## Horned Striders

<a href="striders-p.jpg"><img src="striders-p.jpg" height="180" alt="Horned Striders, portrait 402x874"></a> <a href="striders-l.jpg"><img src="striders-l.jpg" height="180" alt="Horned Striders, landscape 874x402"></a> <a href="striders-d.jpg"><img src="striders-d.jpg" height="180" alt="Horned Striders, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Horned Striders: long-legged horned grazers, one locked with 'Charge', the Ironhorn rare behind; a 'Ride in' prompt on a wild camel nearby.
- **Where:** Open erg (-130, 60).
- **Why:** The Erg's big game (ENEMIES strider in src/world/cast.ts).

## A Finback in the sand

<a href="finback-p.jpg"><img src="finback-p.jpg" height="180" alt="A Finback in the sand, portrait 402x874"></a> <a href="finback-l.jpg"><img src="finback-l.jpg" height="180" alt="A Finback in the sand, landscape 874x402"></a> <a href="finback-d.jpg"><img src="finback-d.jpg" height="180" alt="A Finback in the sand, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: the Finback itself is under the sand. A Finback's red fin cutting toward the hero, a hit number in the air and a callout 'Sand rolling under the fin, right'.
- **Where:** Open erg (-130, 60).
- **Why:** A burrower that hunts under the sand and breaks the surface to bite (ENEMIES burrower in src/world/cast.ts).

## Carrion Kites

<a href="carrion-kites-p.jpg"><img src="carrion-kites-p.jpg" height="180" alt="Carrion Kites, portrait 402x874"></a> <a href="carrion-kites-l.jpg"><img src="carrion-kites-l.jpg" height="180" alt="Carrion Kites, landscape 874x402"></a> <a href="carrion-kites-d.jpg"><img src="carrion-kites-d.jpg" height="180" alt="Carrion Kites, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Carrion Kites: one wheeling over the Rib Walk's bones, a red strip on the sand marking where its dive lands, a callout 'Wings folding for a dive, ahead'.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** The dive is telegraphed on the ground so you can step out of it (ENEMIES kite in src/world/cast.ts).

## A Fulgurite Golem and Glasslings

<a href="glass-golem-p.jpg"><img src="glass-golem-p.jpg" height="180" alt="A Fulgurite Golem and Glasslings, portrait 402x874"></a> <a href="glass-golem-l.jpg"><img src="glass-golem-l.jpg" height="180" alt="A Fulgurite Golem and Glasslings, landscape 874x402"></a> <a href="glass-golem-d.jpg"><img src="glass-golem-d.jpg" height="180" alt="A Fulgurite Golem and Glasslings, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** A Fulgurite Golem, a hulk of stone and glass, with Glasslings round the hero on the salt pan, the Glass Spire behind.
- **Where:** The Glass Flats (140, 150); main quest The Third Voice.
- **Why:** The Glass Flats' heavy and its swarm (ENEMIES golem and glassling in src/world/cast.ts).

## Hollow Banner raiders

<a href="hollow-banner-p.jpg"><img src="hollow-banner-p.jpg" height="180" alt="Hollow Banner raiders, portrait 402x874"></a> <a href="hollow-banner-l.jpg"><img src="hollow-banner-l.jpg" height="180" alt="Hollow Banner raiders, landscape 874x402"></a> <a href="hollow-banner-d.jpg"><img src="hollow-banner-d.jpg" height="180" alt="Hollow Banner raiders, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The Hollow Banner: raiders and a Banner Duelist rare coming down the Red Road at the hero between the canyon walls.
- **Where:** The Red Road (120, -8) under Redwall; main quest The Hollow Banner.
- **Why:** Redwall's people are a raider band with melee, ranged and mounted troops (ENEMIES raider, marksman, rider in src/world/cast.ts).

## Vault Wardens

<a href="vault-wardens-p.jpg"><img src="vault-wardens-p.jpg" height="180" alt="Vault Wardens, portrait 402x874"></a> <a href="vault-wardens-l.jpg"><img src="vault-wardens-l.jpg" height="180" alt="Vault Wardens, landscape 874x402"></a> <a href="vault-wardens-d.jpg"><img src="vault-wardens-d.jpg" height="180" alt="Vault Wardens, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Two Vault Wardens, armoured guardians with glowing blue panels and shields, in the light of the Hall of Wardens.
- **Where:** The Hall of Wardens (64, -38, 104), the Undercroft; main quest The Undercroft, step Hall of Wardens.
- **Why:** The dungeon's own enemies (ENEMIES warden in src/world/cast.ts; src/dungeon/dungeon.ts).

## Echoes

<a href="echoes-p.jpg"><img src="echoes-p.jpg" height="180" alt="Echoes, portrait 402x874"></a> <a href="echoes-l.jpg"><img src="echoes-l.jpg" height="180" alt="Echoes, landscape 874x402"></a> <a href="echoes-d.jpg"><img src="echoes-d.jpg" height="180" alt="Echoes, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Echoes: a glowing blue singer and a pink Discord rare among the glyph pillars of the Undercroft.
- **Where:** The Hall of Wardens (64, -38, 104); main quest The Undercroft, step The Echoing Stair.
- **Why:** Sound made into enemies, in a dungeon built on the singing (ENEMIES echo in src/world/cast.ts).

## Torspawn under the Sleeper

<a href="torspawn-p.jpg"><img src="torspawn-p.jpg" height="180" alt="Torspawn under the Sleeper, portrait 402x874"></a> <a href="torspawn-l.jpg"><img src="torspawn-l.jpg" height="180" alt="Torspawn under the Sleeper, landscape 874x402"></a> <a href="torspawn-d.jpg"><img src="torspawn-d.jpg" height="180" alt="Torspawn under the Sleeper, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Torspawn: low black rock-crawlers with glowing eyes, shed by the mountain, on the sand under the Sleeper.
- **Where:** The foot of the Sleeper (70, -120); main quest The Mountain Walks.
- **Why:** The Sleeper's own spawn (ENEMIES torspawn, biome sleeper, in src/world/cast.ts).

## Greyfin, an elite Finback

<a href="greyfin-p.jpg"><img src="greyfin-p.jpg" height="180" alt="Greyfin, an elite Finback, portrait 402x874"></a> <a href="greyfin-l.jpg"><img src="greyfin-l.jpg" height="180" alt="Greyfin, an elite Finback, landscape 874x402"></a> <a href="greyfin-d.jpg"><img src="greyfin-d.jpg" height="180" alt="Greyfin, an elite Finback, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Greyfin, the elite Finback, ploughing up a red wake on the dune face above the hero, a callout 'Sand rolling under the fin, right'.
- **Where:** Greyfin's lair (-64, 196), the Great Erg.
- **Why:** Nine named elites hold lairs and are wanted on the bounty board (ELITES in src/world/cast.ts).

## Marrowjaw

<a href="marrowjaw-p.jpg"><img src="marrowjaw-p.jpg" height="180" alt="Marrowjaw, portrait 402x874"></a> <a href="marrowjaw-l.jpg"><img src="marrowjaw-l.jpg" height="180" alt="Marrowjaw, landscape 874x402"></a> <a href="marrowjaw-d.jpg"><img src="marrowjaw-d.jpg" height="180" alt="Marrowjaw, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Marrowjaw, the elite jackal, gathering to leap under a fossil arch on the ash-dark sand, 'Elite' in the target frame.
- **Where:** Marrowjaw's lair (-206, -206), the Wormgrave.
- **Why:** An elite of the Wormgrave (ELITES in src/world/cast.ts).

## Old Longhorn

<a href="old-longhorn-p.jpg"><img src="old-longhorn-p.jpg" height="180" alt="Old Longhorn, portrait 402x874"></a> <a href="old-longhorn-l.jpg"><img src="old-longhorn-l.jpg" height="180" alt="Old Longhorn, landscape 874x402"></a> <a href="old-longhorn-d.jpg"><img src="old-longhorn-d.jpg" height="180" alt="Old Longhorn, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Old Longhorn, the elite strider, stalking out from behind a glass pillar on the salt pan, 'Charge' in its target frame.
- **Where:** Old Longhorn's lair (118, 84).
- **Why:** His horn becomes the Dunebreaker maul (ELITES in src/world/cast.ts; maul_dunebreaker in src/rpg/items.ts).

## The Prism Tyrant

<a href="prism-tyrant-p.jpg"><img src="prism-tyrant-p.jpg" height="180" alt="The Prism Tyrant, portrait 402x874"></a> <a href="prism-tyrant-l.jpg"><img src="prism-tyrant-l.jpg" height="180" alt="The Prism Tyrant, landscape 874x402"></a> <a href="prism-tyrant-d.jpg"><img src="prism-tyrant-d.jpg" height="180" alt="The Prism Tyrant, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The Prism Tyrant, a hulking golem of lilac stone and pink crystal, towering over the hero on the white salt.
- **Where:** The Prism Tyrant's lair (208, 210), the Glass Flats.
- **Why:** The Glass Flats' elite (ELITES in src/world/cast.ts).

## Deadeye Vane

<a href="deadeye-vane-p.jpg"><img src="deadeye-vane-p.jpg" height="180" alt="Deadeye Vane, portrait 402x874"></a> <a href="deadeye-vane-l.jpg"><img src="deadeye-vane-l.jpg" height="180" alt="Deadeye Vane, landscape 874x402"></a> <a href="deadeye-vane-d.jpg"><img src="deadeye-vane-d.jpg" height="180" alt="Deadeye Vane, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Deadeye Vane, the Banner's sharpshooter, in her camp of timber shelters and a watchtower hung with red banners on the salt.
- **Where:** Deadeye Vane's camp (214, 60), Redwall; main quest The Hollow Banner, step 'Silence Deadeye Vane'.
- **Why:** A named elite tied into the main quest (ELITES in src/world/cast.ts; main_07_hollow_banner in src/quests/content/mainQuest.ts).

## Captain Rusk at the Red Gate

<a href="captain-rusk-p.jpg"><img src="captain-rusk-p.jpg" height="180" alt="Captain Rusk at the Red Gate, portrait 402x874"></a> <a href="captain-rusk-l.jpg"><img src="captain-rusk-l.jpg" height="180" alt="Captain Rusk at the Red Gate, landscape 874x402"></a> <a href="captain-rusk-d.jpg"><img src="captain-rusk-d.jpg" height="180" alt="Captain Rusk at the Red Gate, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Captain Rusk on his armoured camel, lance up, riding at the hero in the canyon under the Red Gate's banners.
- **Where:** The Red Gate (190, -2); main quest The Hollow Banner.
- **Why:** The Hollow Banner's leader is fought mounted (ELITES captain_rusk in src/world/cast.ts).

## Heartstone at the Listeners

<a href="heartstone-p.jpg"><img src="heartstone-p.jpg" height="180" alt="Heartstone at the Listeners, portrait 402x874"></a> <a href="heartstone-l.jpg"><img src="heartstone-l.jpg" height="180" alt="Heartstone at the Listeners, landscape 874x402"></a> <a href="heartstone-d.jpg"><img src="heartstone-d.jpg" height="180" alt="Heartstone at the Listeners, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Heartstone, a black rock beast with glowing joints, among the horned stones of the Listeners, a name tag 'The Listening Pilgrim' on a stone beside it.
- **Where:** The Listeners (62, -148); main quest The Mountain Walks.
- **Why:** The elite of the Sleeper's foot (ELITES heartstone in src/world/cast.ts).

## The Cantor

<a href="the-cantor-p.jpg"><img src="the-cantor-p.jpg" height="180" alt="The Cantor, portrait 402x874"></a> <a href="the-cantor-l.jpg"><img src="the-cantor-l.jpg" height="180" alt="The Cantor, landscape 874x402"></a> <a href="the-cantor-d.jpg"><img src="the-cantor-d.jpg" height="180" alt="The Cantor, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** The Cantor fight: the hero's swing at the Cantor as he raises his arms in his chamber of carved singing figures, his boss bar 'The Cantor, Overture' across the top.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft, step 'Take the Signal Heart'.
- **Why:** The dungeon's boss (BOSSES.cantor in src/world/cast.ts; src/boss/cantor.ts).

## Uzur-Tor, the mountain that walks

<a href="uzur-tor-p.jpg"><img src="uzur-tor-p.jpg" height="180" alt="Uzur-Tor, the mountain that walks, portrait 402x874"></a> <a href="uzur-tor-l.jpg"><img src="uzur-tor-l.jpg" height="180" alt="Uzur-Tor, the mountain that walks, landscape 874x402"></a> <a href="uzur-tor-d.jpg"><img src="uzur-tor-d.jpg" height="180" alt="Uzur-Tor, the mountain that walks, desktop 1440x900"></a>

(portrait 402x874; landscape 874x402; desktop 1440x900)

- **What:** Weak: the hero is small. Uzur-Tor, the mountain that walks: a mass of red rock veined with lava and studded with blue crystal cores, the boss bar with its core diamonds and 'Legs 0/4', and a 'Hold to plant the Caller' prompt.
- **Where:** The open sand south-west of the Sleeper (about -12, -128), under the boss sky; main quest The Long Signal, step 'Break its stride'.
- **Why:** The final boss is the mountain on every skyline; you break its cores leg by leg (src/boss/uzurTor.ts; ZONE-DESCRIPTION.md, Main quest).
