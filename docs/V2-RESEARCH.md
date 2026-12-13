# Signal Dunes V2 | What to learn from other games

Research for the [master plan](V2-PLAN.md), 13 December 2026. The build order lives in [REMASTER-PLAN.md](REMASTER-PLAN.md). A source describes an example. Each proposed Dunes test is our own.

## 1. Where the other remakes stopped

I compared the merged criterion tables of the five sibling rooms with completed R2s, including both completed R3s. That's 12 reviews, 648 scored entries, 24 unknowns. No merged entry above 8. These are repeated observations of related projects by related reviewers. Differences are descriptive, with changes in the runs and judgments as well as the games. They do not estimate the causal return of a feature or set a ceiling on this game.

| Sibling under `../../` | R1 | R2 | R3 | What to learn from the later review | Code to study locally |
|---|---:|---:|---:|---|---|
| brasscap-clean-room | 6.17 | 6.82 | — | Moving train keeps changing the Queen fight. Town conversations and mounted collisions still break. Test the approach and exit with the same care as the climax. | `src/game/camera-logic.ts`, `src/chars/gait.ts` |
| driftwood-clean-room | 5.80 | 6.68 | — | Sailors answer events. Navigation and completion break down in the depths. Preserve simulated witnesses and prove the whole route underground. | `src/game/life/director.ts` |
| mossgate-clean-room | 5.76 | 7.07 | 6.94 | Fire changes the look and the rules. A better last boss coexists with slips in collision, mounts and completion. Keep one signature rule, replay every old journey. | `src/game/life/director.test.ts`, `src/game/camera.ts` |
| pine-hollow-clean-room | 5.40 | 6.42 | — | Strong calls and hunters. Many NPCs aggravate wrong prompts. A road graph helps until the last few metres. | `src/ui/route.ts`, `src/game/footing.ts` |
| showcase-zone-clean-room (Cratefall) | 7.07 | 7.14 | 7.02 | Public drops, a real peaceful half and strong enemy identities. An easy fight can still kill an idle beginner. One purse can wreck a whole shopping curve. | `src/systems/adventurers.ts`, `src/systems/chat/director.ts` |

To reproduce, read each sibling's `docs/REVIEW-R1.md`, `REVIEW-R2.md` and available `REVIEW-R3.md`. Use the header to locate the merged column in each block, including the multi-column Driftwood R1 and Cratefall R2. Exclude interim reports and U4 and P6. For each criterion take the simple mean across the same five rooms for R1 and R2. The counts for scores 6 / 7 / 8 go from 84 / 83 / 30 to 66 / 110 / 76. There are **five identical 6s for gameplay composition in R2**.

| What moved | R1 → R2 | What barely moved | R1 → R2 |
|---|---|---|---|
| Loading U2 | 3.0 → 7.4 | Combat motion A3 | 6.4 → 6.8 |
| Chat and shop U10 | 4.2 → 7.0 | Mounts A8 | 6.4 → 6.6 |
| Other adventurers M1 | 4.6 → 7.2 | General finish P2 | 5.8 → 6.0 |
| Event pacing W9 | 5.6 → 7.0 | End-to-end proof P7 | 6.0 → 6.2 |
| Combat M7 | 5.0 → 6.2 | Navigation W10 | 4.4 → 5.2 |

This changes the order. Put a moving camera, a changing collision surface, a visible hand and a live input under test together on day one of gameplay work. Repeat the test in every biome. Cratefall's look G1 rose 7 → 8 while combat animation fell 8 → 6. Mossgate's boss W5 rose 7 → 8 while mounts fell 8 → 6. A still of a better hero cannot answer either problem.

**The other three siblings.** Nalati's evolving `docs/V2-PLAN.md` and `V2-BUILD.md` separate direction from execution and demand a finished small area before propagation. Its handoff and motion trials are useful methods, its results still pending. Sky Reach R1's reliable chaining of different travel modes suggests testing where one move ends and the next begins. Nine Dragon R1's vertical dive and readable districts suggest proving the descent by silhouette and floor, even when the map is closed. Use all eight as local references. No runtime imports, transferred user decisions or shared assets.

## 2. Lessons from shipped games

| Evidence | Decision for Dunes | What would disprove it |
|---|---|---|
| [Nintendo's original Ocarina team](https://iwataasks.nintendo.com/interviews/3ds/zelda-ocarina-of-time/1/2/) describes framing and opponents waiting their turn as one problem. | The combat director considers what the camera can show before granting a commitment. A waiting jackal threatens a flank or moves toward the wagon. | Turn 180° mid-fight. An invisible hit or a circle of inert extras fails. |
| [Pearl Abyss on targeted combinations](https://www.naeu.playblackdesert.com/en-US/News/Detail?countryType=de-DE&groupContentNo=8159) discusses direct targeting and transitions including movement to higher terrain. | Test combinations on changes of grade, a crest and a moving boss. Commit to the visible target through the active motion. | A missed swing pivots onto a different body, or a queued exit dies on the edge. |
| [ArenaNet's Dragon's End retrospective](https://www.guildwars2.com/en-gb/news/arenanet-studio-update-april-2022/) tracks attempts, success over time and the cost of failure. | Record first and repeat attempts separately. Give a failed rescue an immediate new job. Tune travel time and recovery before lowering threat. | A late arrival can only watch the timer, or a death means repeating travel with no decision. |
| [HoYoverse on Natlan](https://blog.playstation.com/2024/08/16/genshin-impact-welcomes-the-sixth-major-nation-of-teyvat-with-version-5-0-going-live-on-august-28/) connects local animals, terrain and combat movement. | Let the player observe a ray banking, a Finback cutting and a Singer breaching before asking them to exploit the terrain. | Only a floating arrow communicates where to travel. |
| [Everstone's lead designer](https://blog.playstation.com/2025/09/25/how-where-winds-meets-wuxia-inspired-combat-turns-the-umbrella-into-a-weapon/) ties fighting style to the character of an everyday object. | Nettle, caravan workers and heroine use the same tension, looping and release in three contexts. | The lash could be replaced by a teleport and the encounters would play identically. |
| [Sucker Punch on lethality](https://blog.playstation.com/2020/11/25/honoring-the-blade-the-lethality-contract-and-combat-balance-in-ghost-of-tsushima/) constrained hits to kill across progression. | Start at 3–5 clean light contacts for an ordinary exposed equal-level foe. Increase difficulty through decisions and counterplay. | Level-14 ordinary opponents survive repeated correct answers without changing behavior. |
| [Bluepoint on rebuilding a colossus](https://blog.playstation.com/2018/01/26/shadow-of-the-colossus-remaking-a-masterpiece/) addresses the surface a player stares at while climbing. | Build Uzur-Tor's shoulder as a traversable environment. Show it under the hand, at the length of a rope and from the road. | The climb reveals a coarse terrain shell or the distant silhouette differs from the climb. |

## 3. Final Fantasy encounter study

This is a survey of the large set pieces, duels, marks and optional challenges. The indexes below give the wider rosters. The evidence is published encounter guides, developer commentary and fight indexes. It is not a claim to have personally played every fight. Use the underlying decisions. No imported characters, models, choreography, effects, names for Dunes moves or replicated sequences.

### XV · make a landmark matter to people

- **Titan, Leviathan and Adamantoise.** Compare [Titan's defensive sequence](https://gamefaqs.gamespot.com/ps4/230226-final-fantasy-xv-royal-edition/faqs/78246/chapter-4160), [the change of scale at Altissia](https://gamefaqs.gamespot.com/pc/217648-final-fantasy-xv-windows-edition/faqs/78363/chapter-9-callings) and [the optional mountain hunt](https://elitegrindlab.com/ff15/superbosses/). Break the problem into surviving one immense gesture, gaining freedom of movement and living with a landmark beforehand. For Dunes the hero decides where to stand before the stomp, the Singer provides speed, the summit has been visible since spawn. Reject an extended scripted parry and millions of interchangeable hit points.
- **Deadeye, Aramusha, Arachne, Ariadne, Daemonwall, Master Tonberry, Zu and Behemoth King.** Use the [bestiary and boss index](https://rpg-guides.co.uk/final-fantasy/ff15/bestiary/) and [dungeon locations](https://ff15wiki.com/wiki/Dungeons) to compare scale and approach. Give each Dunes quarry an aftermath before a sighting. Greyfin leaves a snapped trace leading off the road. Mother Carrion's feathers hang *inside* the Skull. A scar up the sheltered side of a glass tree warns of the Tyrant's return stroke.
- **Aranea, Ravus, Ifrit and Ardyn.** The [story fight reel index](https://www.youtube.com/watch?v=ii_6GZ_L6KE) and [expanded capital encounters](https://questcompendium.com/guides/final-fantasy-xv-windows-edition/insomnia-world-of-ruin/) offer smaller duels beside spectacle. Bring the horizon down to two sets of feet when Rusk loses his mount. His last pass becomes a short, familiar shoulder feint on foot. Let the person survive the visual escalation.
- **Cerberus and the Fierce, Rogue and Mystic.** The [Royal Edition roster](https://questcompendium.com/guides/final-fantasy-xv-windows-edition/insomnia-world-of-ruin/) distinguishes pressure, mobility and magic. Give the Undercroft three different spatial questions using the same Warden and Echo bodies. Climb around a shield, intercept a crossing, break a channel. Keep the three lessons in the architecture.
- **Omega, Naglfar, Melusine, Ayakashi, MA-X Angelus-0 and Garuda's rematch.** The [optional fights](https://elitegrindlab.com/ff15/superbosses/) make a useful comparison for a player who already owns good gear. In Dunes offer the reasons to take a rematch at the board, let the player choose it and display the altered rule before departure. No random waiting for the encounter, mandatory rare drop or single viable loadout.
- **Episodes.** [The episode boss entries](https://rpg-guides.co.uk/final-fantasy/ff15/bestiary/) cover Gilgamesh and Cor, Barbarus and Immortalis, Ravus and the alternate Ardyn confrontation, Regis and Somnus. Study the change from a personal duel to pursuit from a vehicle and large attacks among buildings. Use the Singer to control the intercept angle, retain steering during the breach and make a real outcrop shelter the player from the return sweep.

### XVI · change the task at the height of the fight

[Square Enix](https://www.square-enix-games.com/en_US/news/final-fantasy-xvi-everything-you-need-to-know) and the [developer interview and hands-on](https://blog.playstation.com/?p=376605) describe how the large fights differ in play. The [35 main fight entries](https://www.powerpyx.com/final-fantasy-16-xvi-boss-guide-all-bosses/) group multiple forms. Read the range as five design problems.

| Family studied | What we take to Dunes |
|---|---|
| Gigas, Morbol, Fafnir, Coeurl, Akashic Morbol, Flame Lizard, Republican War Panther, Akashic Dragon, White Dragon, Behemoth | Animals teach by posture. A rare repeats the familiar start with a visible anatomical clue to its new ending. No surprise second hit from an identical pose. |
| Knights of the Blinding Dawn and Dying Sun, Shiva's Dominant, Tiamat, Midnight Raven, Imperial Cannonier, Hugo, Sleipnir, Barnabas | A human opponent can own the screen on foot. Rusk changes reach, rhythm and direction once dismounted. Keep the same recognizable preparation. |
| Chirada, Suparna, Benedikta, Garuda, Eikon of Fire, Infernal Eikon and Shadow, Typhon, Liquid Flame | Teach a shape with one attacker, then put it in counterpoint with another. The player reads which Echo answers which hand of the Cantor. The solo version comes first. |
| Iron Giant, Undertaker, Necrophobe, Control Node and Aurum Giant | Separate the thing projecting danger from the place the player must reach. In Glass, charge moves down branches into the body. A break changes the path of the next strike. |
| Titan, Bahamut, Ultima and its final forms | Escalate by changing the player’s job and scale. The learned vocabulary survives all the way to the last choice. |

Three moments deserve a separate prototype.

1. [Titan Lost](https://gameranx.com/features/id/470849/article/final-fantasy-16-titan-boss-guide/) turns a limb into a route and changes frame of reference again during a fall. Our reversal happens under player control. Breaking either chest opens a different moving ascent. The player can commit immediately or finish the other side from the ground. Prototype climbing while the mountain is **still walking**.
2. [Bahamut](https://gamewith.net/final-fantasy-16/article/show/40121) changes the relationship with an ally during an overwhelming attack. Our Singer draws a protective trench. Dive into its lee for safety or ride its bank to the newly exposed chest. Test if a player can anticipate the shelter from watching a caravan earlier.
3. [Leviathan's timed shield](https://progameguides.com/final-fantasy-xvi/ff16-the-rising-tide-how-to-stop-leviathans-tsunami/) makes a deadline visible at enormous scale. Here the sweeping shadow reaches a caravan. Taking the risky high route saves its cargo. Missing it opens a rescue below. No instant campaign failure, scripted button or hidden gear check.

**Hunt board.** The [32 marks](https://www.powerpyx.com/final-fantasy-16-xvi-all-hunt-board-quest-locations-notorious-marks/) range from Ahriman, Aruna, Belphegor, Dozmare, Sekhret, Severian, Flan Prince, Fastitocalon, Soul Stingers, Grimalkin and the Nine of Knives to Bomb King, Ten of Clubs, Mageth Brothers, the Pack, Holy Trumpitour, Dread Comet, Carrot, Gobermouch, Agni, Bygul, Thanatos, Terminus, Gizamaluk, Kuza Beast, Knight of the Splendent Heart and Prince of Death. Study the five S ranks separately. Atlas suggests the challenge of a single dominant reach, Svarog of distant threat, Gorgimera of contrasting regions of safety, Pandemonium of unreliable distance and Behemoth King of a last desperate sequence. Translate those questions to Longhorn, Mother Carrion, Prism Tyrant, Greyfin and Heartstone. Give a player at the board a witness drawing, a last known place and one clue worth acting on.

**Expansions.** [Echoes of the Fallen](https://www.kakuchopurei.com/2023/12/final-fantasy-xvi-echoes-of-the-fallen-dlc-guide-boss-fight-omega/) runs through Sigma, Angra Mainyu, Asterios and Omega. [The Rising Tide](https://jegged.com/Games/Final-Fantasy-XVI/DLC-Expansions/The-Rising-Tide/) includes Perykos, Master Tonberry, Hreidmar, Timekeeper and Leviathan. Use the climb in complexity for optional trials. A familiar signal can pause and resume visibly. One direction of the floor can close while another opens. One change at a time before the final combined test. Avoid making the main finale the first place a rule appears.

## 4. Ten visual references, ten things to prove

I sampled frames across each supplied clip, with closer checks around the shield contact and collapse. Timestamps are approximate. The notes concern the picture. I did not assess these clips' audio or validate author claims about model, costs, build times, platform performance or which parts came from a prompt. These are visual references only.

| Source and time | What survives a moving camera | Dunes brief |
|---|---|---|
| [xikhar](https://x.com/xikhar/status/2131710174582960467) 0–4, 42–53 s | Overhead curves, sidewalk life, middle-distance traffic and a skyline occupy separate depths. | Lastwater has a line overhead, another at hand height, a working street and a view out. Walk it in both directions. |
| [realfrankwilder](https://x.com/realfrankwilder/status/2131905357698252957) 7–31, 38 s | Travel at speed, warm passage, cold stair and detailed pack change the scale of attention. | Match the finish of the saddle, first-person hands, dungeon stair and pack inspection. Preserve orientation as they change. |
| [nicky_tengku](https://x.com/nicky_tengku/status/2131750678246940818) 13.9–14.9 s | A bright contact expands into curved trails and clears to reveal bodies. | Track the contact on Clatter's shell and the exact pose before and after. Shorten the flash if the next claw disappears. |
| [TokenGremlin](https://x.com/TokenGremlin/status/2131546330287784256) 0–16, 37 s | A hot source, reflected color, layered air and a readable foreground object share the street. | At Glassfall, place one hot strike on cold crust and show its response on the near sleeve, the Mirror and suspended grains. |
| [mattshumer_](https://x.com/mattshumer_/status/2131474253505573013) 6.5–9.8 s | Base gives way, mass tilts, pieces separate, the cloud outlasts them. | The Sleeper stands by losing real strata. Delay dust until the player understands the tilt. Keep a clear wedge in the direction of escape. |
| [Dimillian](https://x.com/Dimillian/status/2131676819099361417) 0–11, 22 s | Window rhythm crosses broken wet tiles and water. Light survives a move into adjacent darkness. | Carry the shadow of the Well-Pool screens across wet stone, the water and a passing robe. |
| [dken_w](https://x.com/dken_w/status/2131810298994819306) 4–13, 21–30 s | A shaft reveals structure, then a small lit sleeping place tells a human story. | From the Choir Loft, spot the keeper's lamp, follow the old supply path, find a bed with a bowl of dust where the sleeper's head should be. |
| [JamesMalsawm](https://x.com/JamesMalsawm/status/2131864167623619006) 0–22, 33–50 s | Monumental hierarchy, cloth edge, flame on overlapping metal, close sculpture, reflected architecture. | The Hall of Wardens requires an intelligible distant silhouette, a carved hand at eye level and moving highlights on the heroine at arm's length. Keep the desert's forms. |
| [HamidoAI1](https://x.com/HamidoAI1/status/2131787161708147030) 0–14 s | A moving pair leads past dense stalls through a dark arch into open light. | Follow two porters from Nettle through a low cloth passage. The well fills the frame just as they split around it. Walk back and see how it all stands up. |
| [NawafAi_](https://x.com/NawafAi_/status/2131899404621922799) 0–22, 36–51 s | Pattern on a polished floor echoes a pierced roof. Leaf shadows drift through alternating pools of sun. | At the well, four stone channels converge on an empty round depression. A matching woven pattern overhead foreshadows the fifth socket. Only water keeps it polished. |

### What two published demos actually ship

I inspected the browser-delivered code for [Afterlight](https://afterlight-piscine-des-ormes.openai.chatgpt.site/) and [Bustan al-Naseem](https://bustan-al-naseem.n200n.chatgpt.site/). These observations concern those public builds at inspection time. No demo code or assets are part of this repo.

- Afterlight's `index-DTApfuKV.js` contains a six-direction irradiance volume loader, surface and probe light paths, and separate controls for reflection scale and ray steps. The lesson for the well and the Undercroft is to spend offline computation on *where light comes from* in a static room. Compare a moving person against the wall as both cross the shade. A bright body in a dark niche exposes a disconnected light model.
- Bustan's inline program includes three.js, custom shadow filtering, stone reflection sampling and separate shading responses for foliage and the sea. The value here is selective expense. Reflections should reveal a changing view on the wet stone that earns them. Keep chalk, dust and dried mud rough. A polished finish everywhere would ruin the oasis.

### Technical reading that changes the build

- [Sand Rendering in Journey](https://www.gdcvault.com/play/1017742/Sand-Rendering-in) and [Zucconi's independent analysis](https://www.alanzucconi.com/2019/10/08/journey-sand-shader-1/) inform the separation of wind-driven ripples, broad grazing reflection and glitter. V1 already has several of these. Test them separately in a moving lens before adding more.
- [Guerrilla's placement pipeline](https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn) gives artists placement rules affecting life, effects and play. Here author the cause once, then bake where lee sand, torn cloth, shade-seeking animals and shelter belong. Use the small fixed cube to validate the result offline.
- [Precomputed lighting in Infinite Warfare](https://advances.realtimerendering.com/s2017/Precomputed%20Lighting%20in%20CoD%20IW_20_PPS.pdf) separates structural lightmaps from probes for other objects. Test visibility across thin walls and vertically stacked rooms before using probes across this zone.
- [David Rosen's procedural animation talk](https://www.gdcvault.com/play/1020583/Inverse-Kinematics-for-Character-Animation) motivates a few decisive authored poses with interactive corrections. Bake the timing of intent into the poses, solve the feet, grip and moving support in play. Compare with the room's [procedural authoring notes](reference/procedural-authoring.md) §§2, 3, 5, 7, 8 and [reference game notes](reference/reference-games.md).
