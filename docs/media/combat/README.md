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

![The scimitar: a flowing combo](scimitar.jpg)

- **What:** The scimitar mid-combo: the hero cutting into a pack of Dust Jackals, damage numbers popping, the target frame on the nearest.
- **Where:** Open erg (-130, 60) west of Lastwater, jackals spawned for the shot.
- **Why:** The scimitar is the balanced blade: Rising Cut, Return Cut, Crescent (SCIMITAR in src/rpg/moves.ts).

## The spear: a long thrust

![The spear: a long thrust](spear.jpg)

- **What:** The spear: the Banner Partisan thrust into a Hollow Banner Raider, a 146 damage number, a second raider behind.
- **Where:** The Red Road (120, -8) under Redwall.
- **Why:** Reach: thrusts that keep foes at a distance (SPEAR in src/rpg/moves.ts; spear_partisan in src/rpg/items.ts).

## Paired daggers

![Paired daggers](daggers.jpg)

- **What:** Paired daggers: the Rimrunner Kris in a fast rake through three Sand Skitterers, several hit numbers at once.
- **Where:** Open erg (-130, 60).
- **Why:** Daggers trade reach for speed: five quick steps, Flick to Twin Rend (DAGGERS in src/rpg/moves.ts).

## The maul: a ground slam

![The maul: a ground slam](maul.jpg)

- **What:** The maul: Dunebreaker raised against two Bonepickers in the dark sand of the Wormgrave.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** Heavy, slow blows and a ground slam (MAUL in src/rpg/moves.ts); Dunebreaker is Old Longhorn's drop (src/rpg/items.ts).

## The whip: a crack at range

![The whip: a crack at range](whip.jpg)

- **What:** The whip cracked at range: the lash stretched out to a Horned Strider six metres away, a 69 damage number on it.
- **Where:** Open erg (-130, 60).
- **Why:** The whip is its own slot: it hits at range, pulls, and grapples rock lips ('Whips also move you', ZONE-DESCRIPTION.md, Weapons; WHIP in src/rpg/moves.ts).

## The bow in first person

![The bow in first person](bow.jpg)

- **What:** The bow in first person: the Banner Longbow drawn, the reticle up on a Carrion Kite over the Wormgrave's dunes.
- **Where:** The Rib Walk (-140, -120).
- **Why:** Ranged weapons go first person, drawn and held (setStance in src/combat/combat.ts; BOW in src/rpg/moves.ts).

## The repeater

![The repeater](repeater.jpg)

- **What:** The repeater in first person: the Hornet's drum firing at a Glassling, a 17 damage number, the Glass Spire behind.
- **Where:** The Glass Flats (140, 150).
- **Why:** Repeaters fire bolts from a drum, 18 on the Hornet (repeater_hornet in src/rpg/items.ts).

## The rifle

![The rifle](rifle.jpg)

- **What:** Weak: the marksman is a speck at the right edge. The Glasseye rifle just fired, the 'Reloading' counter by the reticle, the canyon walls of Redwall ahead.
- **Where:** The Red Road (120, -8).
- **Why:** The rifle is one slow, hard shot with a ground lens (rifle_glasseye in src/rpg/items.ts; RIFLE in src/rpg/moves.ts).

## A blade skill

![A blade skill](skill.jpg)

- **What:** A blade skill: the hero spinning through three Dust Jackals, the slash arc around them, damage numbers and the skill's cooldown on its button.
- **Where:** Open erg (-130, 60).
- **Why:** Each weapon class carries two skills on cooldowns; the scimitar's first is Whirling Dervish (skills in src/rpg/moves.ts).

## A second skill

![A second skill](skill-two.jpg)

- **What:** A second blade skill: a red ring of force on the sand round the hero, a Sand Skitterer thrown, a 289 hit and XP for the kill.
- **Where:** Open erg (-130, 60).
- **Why:** The second skill slot, on its own cooldown (skillsFor in src/rpg/rpg.ts; src/rpg/moves.ts).

## Sand Skitterers and a Gilded rare

![Sand Skitterers and a Gilded rare](skitterers.jpg)

- **What:** Sand Skitterers, small sand-coloured crabs, closing on the hero, with the Gilded Skitterer rare among them.
- **Where:** Open erg (-130, 60).
- **Why:** The Erg's swarm enemy, with a gilded rare to hunt (ENEMIES skitter in src/world/cast.ts).

## Dune Rays

![Dune Rays](dune-rays.jpg)

- **What:** Dune Rays: two flat, winged rays gliding over the sand toward the hero.
- **Where:** Open erg (-130, 60), the rays spawned unengaged.
- **Why:** They swoop riders off the crests (ENEMIES duneray in src/world/cast.ts; the 'Clear Skies' notice in src/quests/content/bounties.ts).

## Horned Striders

![Horned Striders](striders.jpg)

- **What:** Horned Striders: long-legged horned grazers, the Ironhorn rare behind the first.
- **Where:** Open erg (-130, 60).
- **Why:** The Erg's big game (ENEMIES strider in src/world/cast.ts).

## A Finback in the sand

![A Finback in the sand](finback.jpg)

- **What:** Weak: the hero fades as the camera crowds him. A Finback's fin cutting through the sand toward him.
- **Where:** Open erg (-130, 60).
- **Why:** A burrower that hunts under the sand and breaks the surface to bite (ENEMIES burrower in src/world/cast.ts).

## Carrion Kites

![Carrion Kites](carrion-kites.jpg)

- **What:** Carrion Kites: one wheeling over the Rib Walk's bones, the red patch on the sand marking where its dive lands.
- **Where:** The Rib Walk (-140, -120), the Wormgrave.
- **Why:** The dive is telegraphed on the ground so you can step out of it (ENEMIES kite in src/world/cast.ts).

## A Fulgurite Golem and Glasslings

![A Fulgurite Golem and Glasslings](glass-golem.jpg)

- **What:** A Fulgurite Golem, crystal-studded and glowing, with Glasslings and a Prism Glassling round the hero, the Glass Spire behind.
- **Where:** The Glass Flats (140, 150); main quest The Third Voice.
- **Why:** The Glass Flats' heavy and its swarm (ENEMIES golem and glassling in src/world/cast.ts).

## Hollow Banner raiders

![Hollow Banner raiders](hollow-banner.jpg)

- **What:** The Hollow Banner: raiders, a Banner Duelist rare, a marksman and a lancer on a camel coming down the Red Road at the hero.
- **Where:** The Red Road (120, -8) under Redwall; main quest The Hollow Banner.
- **Why:** Redwall's people are a raider band with melee, ranged and mounted troops (ENEMIES raider, marksman, rider in src/world/cast.ts).

## Vault Wardens

![Vault Wardens](vault-wardens.jpg)

- **What:** Two Vault Wardens, armoured guardians with glowing crosses on their chests, in the torchlit Hall of Wardens.
- **Where:** The Hall of Wardens (64, -38, 104), the Undercroft; main quest The Undercroft, step Hall of Wardens.
- **Why:** The dungeon's own enemies (ENEMIES warden in src/world/cast.ts; src/dungeon/dungeon.ts).

## Echoes

![Echoes](echoes.jpg)

- **What:** Echoes: a ghostly blue singer and a pink, spiked Discord rare, in the dark of the Undercroft.
- **Where:** The Hall of Wardens (64, -38, 104); main quest The Undercroft, step The Echoing Stair.
- **Why:** Sound made into enemies, in a dungeon built on the singing (ENEMIES echo in src/world/cast.ts).

## Torspawn under the Sleeper

![Torspawn under the Sleeper](torspawn.jpg)

- **What:** Torspawn: black, glowing rock-crawlers shed by the mountain, on the sand under the Sleeper.
- **Where:** The foot of the Sleeper (70, -120); main quest The Mountain Walks.
- **Why:** The Sleeper's own spawn (ENEMIES torspawn, biome sleeper, in src/world/cast.ts).

## Greyfin, an elite Finback

![Greyfin, an elite Finback](greyfin.jpg)

- **What:** Greyfin, the elite Finback, breaching out of a dune face above the hero.
- **Where:** Greyfin's lair (-64, 196), the Great Erg.
- **Why:** Nine named elites hold lairs and are wanted on the bounty board (ELITES in src/world/cast.ts).

## Marrowjaw

![Marrowjaw](marrowjaw.jpg)

- **What:** Weak: Marrowjaw is small in the frame. The elite jackal facing the hero on the ash-dark sand, 'Elite' in the target frame.
- **Where:** Marrowjaw's lair (-206, -206), the Wormgrave.
- **Why:** An elite of the Wormgrave (ELITES in src/world/cast.ts).

## Old Longhorn

![Old Longhorn](old-longhorn.jpg)

- **What:** Old Longhorn, the elite strider, stalking out from a mesa's shadow.
- **Where:** Old Longhorn's lair (118, 84).
- **Why:** His horn becomes the Dunebreaker maul (ELITES in src/world/cast.ts; maul_dunebreaker in src/rpg/items.ts).

## The Prism Tyrant

![The Prism Tyrant](prism-tyrant.jpg)

- **What:** The Prism Tyrant, a golem of pink crystal, towering over the hero on the white salt.
- **Where:** The Prism Tyrant's lair (208, 210), the Glass Flats.
- **Why:** The Glass Flats' elite (ELITES in src/world/cast.ts).

## Deadeye Vane

![Deadeye Vane](deadeye-vane.jpg)

- **What:** Deadeye Vane, the Banner's sharpshooter, in her camp under a watchtower hung with red banners.
- **Where:** Deadeye Vane's camp (214, 60), Redwall; main quest The Hollow Banner, step 'Silence Deadeye Vane'.
- **Why:** A named elite tied into the main quest (ELITES in src/world/cast.ts; main_07_hollow_banner in src/quests/content/mainQuest.ts).

## Captain Rusk at the Red Gate

![Captain Rusk at the Red Gate](captain-rusk.jpg)

- **What:** Captain Rusk on his camel, lance up, riding at the hero in the canyon under the Red Gate.
- **Where:** The Red Gate (190, -2); main quest The Hollow Banner.
- **Why:** The Hollow Banner's leader is fought mounted (ELITES captain_rusk in src/world/cast.ts).

## Heartstone at the Listeners

![Heartstone at the Listeners](heartstone.jpg)

- **What:** Heartstone, a black rock creature lit from inside, among the Listeners' standing stones.
- **Where:** The Listeners (62, -148); main quest The Mountain Walks.
- **Why:** The elite of the Sleeper's foot (ELITES heartstone in src/world/cast.ts).

## The Cantor

![The Cantor](the-cantor.jpg)

- **What:** The Cantor fight: the hero swinging at the Cantor in his chamber of blue singing figures, the boss bar 'The Cantor, Keeper of the Fifth Voice, Phase I' across the top.
- **Where:** The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft, step 'Take the Signal Heart'.
- **Why:** The dungeon's boss (BOSSES.cantor in src/world/cast.ts; src/boss/cantor.ts).

## Uzur-Tor, the mountain that walks

![Uzur-Tor, the mountain that walks](uzur-tor.jpg)

- **What:** Uzur-Tor, the mountain that walks: a mass of red rock veined with lava, a blue core glowing in its flank, the boss bar with six core diamonds and 'Break the cores in its legs 0/4'; the hero small at the bottom.
- **Where:** The Sleeper's ground (about 18, -58), under the boss sky; main quest The Long Signal, step 'Break its stride'.
- **Why:** The final boss is the mountain on every skyline; you break its cores leg by leg (src/boss/uzurTor.ts; ZONE-DESCRIPTION.md, Main quest).
