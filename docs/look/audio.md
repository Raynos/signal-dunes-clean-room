# Signal Dunes · Sound

V2 carries the D Hijaz road phrase through hollow air, knocked bone, ringing glass and bowed string. The spare title opens with the Erg figure. Restored Voices appear at intervals on the road and answer at their physical spires. The Echoing Stair reverses them. The Choir Loft and Cantor use four sounds over five beats so the last space stays empty. The returned Heart gives that space a low D with a clear octave on a small speaker. The returning score waits eight seconds after the mountain settles.

The listener faces the gameplay lens from the heroine’s head. Across the sand, a threat has an attack sound and a position before contact. Chitin, glass, stone and steel keep their original contact bands, with more room in the score around them. Fading footfalls follow the same loss of support as the moving mountain. In town the hands, carrier and animal gait determine who sounds. The people have breaths and effort alongside the written lines.

### Receipts

Design follows [V2 music, space and restraint](../V2-PLAN.md), the [real route and mix checks](../REMASTER-PLAN.md) and the [R1 coverage and missing roar](../REVIEW-R1.md). The scheduler keeps a 0.6 s lookahead. Web Audio performs the final mono fold after both dry and wet buses. Per-bus gains control their own reverb send. Threat and story cues lower both the score and its echoes. The chamber and wake cut the whole world bus, including cavern returns. [Web Audio specification](https://www.w3.org/TR/webaudio/)

### Gameplay hooks

| Event or live source | Timing and receiver | Check in play |
|---|---|---|
| `world:spire`, saved `spire_lit` flags | The four location-bound phrases and the restored road palette | Relative arrival from each spire and the later overlapping answer |
| `signal_gather`, `signal_burst` | A half-second inhale at the courier, then a single impact with the earned material voices | Use the ultimate after one Voice, then compare the spectral layers and long tail with all four |
| `G.dungeon.signals`, `G.collectibles.playVoices` | Named socket or rubbing strike through the same pitched recipes | Hall order, reverse Stair, silent fifth, found tablet fragment |
| `G.threats.warnings` and `combat:swing/hit` | One tell per windup then separate movement and contact | An offscreen claw, Rusk’s braced feint, Vane’s rifle and a missed maul |
| `G.wakes.list` | Cutting sound follows the active tip. The settled hiss follows the nearest part of the real strip | Clatter’s rush, shelter in a Singer wake, sound an edge hitting stone |
| `prism_arc`, `echo_cord`, `rusk_fall` | Vertical deflection, answering post and dismount in world coordinates | Choose the conductor’s far side, turn the Listener, unseat Rusk |
| `cantor_hymn`, `cantor_erg/marrow/glass/high`, `cantor_shift`, `cantor_silence` | Baton anticipation, hand or pillar response and the exact opening pause | Listen for the reply, then complete the opening with score off and master muted |
| `G.life.people`, `G.life.delivery`, resident task poses and camel hoof callbacks | Work accents from the hand, carrier or hoof using the simulation’s task and phase | Lastwater well circuit and forge at different times of day |
| `singer:breach`, `singer:hook`, surge and dive state | Singer restates Erg while water-like motion stays distinct from its shed grit | Caller, latch, shoulder, surge, dive and return to sand |
| `uzur_wake/slab/spire/step`, `uzur_core/charge/vent/lift/roar/braced`, `boss:beam` | Start in a short hush. Foot changes are per limb, the beam follows ground contact and the core uses the broken position | Fixed wake sightline, front and rear approaches, mounted and ground-range shot |
| `uzur_heart/fall/settle` and boss scene events | Physical return of the bass note, settled fragments, eight seconds before victory plays | Place from the barricade, hear the fall from both sides, wait for the handback |

### Listening evidence

- [Live title](audio-proof/title.webm) comes from the final browser compressor after a real mouse gesture. The engine had no context beforehand and played in the title state afterward. The full 17.8 s capture measured approximately −23 dB mean and −10 dB peak. The lean title bank held 25.85 MB after the same interval, down from 58.75 MB before narrowing startup warming.
- [Salt Road wreck](audio-proof/wreck.webm) starts from a fresh title. Native keyboard and mouse input walks to the wreck, locks, strikes, dodges and jumps. Ten measured blade contacts, claw cues, chitin and actual enemy deaths came through the ordinary simulation. The take ends during the encounter.
- [Lastwater well](audio-proof/lastwater.webm) places the visitor by the real well and lets the active town scene work through its cycle. The capture includes live lamp, rope, forge, carrier and hoof cues. In a separate directional probe the left-right difference was 0.2251 RMS in stereo and zero in mono, with similar audible-channel signal levels. Master mute measured zero RMS. Simulated visibility loss suspended the context and a visibility return resumed it. Both browser runs recorded zero uncaught audio exceptions.
- In the chamber fixture the actual empty fifth socket cut a ringing high Voice at the final output. RMS fell from 0.224 to 0.000006, and a UI click still registered at 0.0455. The world gain returned to 0.954 on release. The fixture used the real socket implementation, with placement supplied by the memory setup.
- [Signal Burst at four Voices](audio-proof/signal-burst.webm) came from the game’s final compressor during a real outward touch gesture against Captain Rusk. The level 15 Continue recovered the 15 m Burst from the exact completed journey. The clip runs 2.5 seconds with −13.7 dB mean and −0.5 dB peak. Four live gesture runs played the tier-four release and its caption with no runtime exceptions. Each tier renders one gathering and one release recipe, and only the current pair is warmed after a Voice or Continue.
- [Full registration inventory](audio-inventory.md) records every effect variation count, sound source, visit and remaining listening question. Eleven dedicated Vitest cases exercise the shared pitches, hollow fifth, material transients, directional registrations, wake geometry, work beat and mountain cue palette.

Playback traces and renders were captured in Chromium. Typecheck, build, media inventory and the 218-test suite passed. The production build reports the existing large Rapier chunk. Handset speaker, headphones, independently judged mix balance, a long warm-device run and one uninterrupted playthrough of the full finale remain release evidence. The native-device part also needs first touch and interrupt recovery on the target phone.

### First touch and playback protection

A fresh Chromium phone viewport had no audio context before native touch opened Settings from the title. The first touch started the existing score graph. The same live tab physically moved to the background when a second browser tab took focus. Its audio clock held at 8.56 seconds for the entire interruption. The browser trace recorded one suspend and one resume, and the post-limiter output returned. The context lifecycle coalesces touch events, never queues repeating blocked resume promises, and resumes automatically after an ordinary tab return. The optional device silent-mode override is shown only where the browser exposes that capability. Its hardware behavior remains open.

The Audio page now includes Reduce loud peaks. An initial compressor trial reduced strong tones by 2.44 dB but raised the soft calibration by 9.53 dB. That trial used the compressor's automatic makeup gain. A unity-gain soft knee now protects only the loudest part of the mix. In the isolated post-limiter calibration, the strong channel fell 3.12 dB RMS and its sample peak went from 0.912 to 0.552. The same soft tone changed by 0.006 dB. Mono folded the measured channels to exact equality and Master at zero measured zero. All controls were reached through normal Settings touches across the four phone dimensions. [Playback controls at 360 × 740](audio-proof/playback-controls.jpg)

Run `node tools/look/sound/playback.mjs --url http://127.0.0.1:5474/` for the native browser actions and isolated tone measurements. The levels come from the Web Audio output after the limiter. Chromium proves the graph and browser tab transition. A phone's silent switch, audio focus during an OS interruption, speakers, headphones and human judgment remain separate checks.

### Struck metal, falling shell and the missing foundation

The old first-Voice take made one voice call at the same floating position as a generic ignition and drew a second generic charge at the courier. The new event makes the key turn at the visible socket, catches the three bearings as the front rises through 14.60, 19.27 and 24.40 m, and answers from the crystal at 31.57 m above the plinth. One local native touch take registered these five sources in that order. The first source was nearly 29 m below the last. Their tails stay placed as the player turns. The four regions retain separate resonating materials and their shared Hijaz cell.

The four Loft chimes keep their tuned bodies and add individual struck rims. Each rim has its own harmonic ratios and decay, matching the material of the bell and keeping the actual socket position. The first live try exposed a quest notification playing over the empty socket. Automatic rewards now yield with the world sound during the fifth silence. Explicit menu actions keep their feedback. In the repeat, the player struck all four chimes, then the empty fifth by touch. The held output measured exact zero peak in 41 sampled windows from +0.30 to +2.60 seconds. No fifth bell recipe played.

Old Clatter's plate breaks with a dry top edge, two smaller cracks and separate falling fragments at the actual split. The live combat regression counts one shell cue on the fracture and no duplicate rock break. The score leaves space for the third claw movement. Rusk’s hoofbeats, saddle fall and grounded feint remain distinct and positional. The Cantor's baton has its own strained neck and metal strike, with the four physical hand answers clear of the score. During its vulnerable silence the air, score and room tails cut, while the courier's dry movements and impacts remain audible. Uzur-Tor's stride leaves a hole for each actual broken foot. The crown uses one low D on physical contact. In a real crown Continue and climb, the Heart sounded once 1.232 audio seconds into its shot and its caption painted within 48 ms. The collapse then played once from the body before the last fragments and the score's eight-second return.

The browser proof uses ordinary native action from unchanged earned checkpoints. The first passage after this sample's fifth socket failed to reach the Cantor in the older integration at the balcony. The first crown pass reached the epilogue but its route later stalled on the walk back to Tamsin. Neither is counted as a completed repeat. The original completed touch archive remains intact.

### Game mix excerpts

The before and after Erg takes both cleared the real guards and set the earned key. The former measured −14.4 dB RMS with a −0.7 dB sample peak. The keyed resonator take measured −18.7 dB RMS with a −3.2 dB sample peak, with space for the three metal contacts to lift off the dunes. The plates were audible from their actual heights. [Erg before](audio-proof/erg-before.webm) · [Erg after](audio-proof/erg-resonator.webm)

The earned Erg rest led straight into the real shell hunt. The break registered exactly once and its caption painted 16 ms later. The Red Gate take entered through Kesh's real dialogue, unseated Rusk and cleared to the gate. Its two closest hoof tells reported stereo pans of −0.270 and +0.074 as the approach changed. The pass, fall and foot feint play as separate events. [Clatter's plate](audio-proof/clatter-plate.webm) · [Unseating Rusk](audio-proof/red-gate-unseat.webm)

The updated route led from the real Loft quartet through the stair to a complete Cantor win and the Mural. The final hand sequence below runs through all four pitched replies, then the paused chamber, live melee contact and one fallen baton. The four replies occupied different positions and were 0.699–0.746 seconds apart in that last cycle. [The five sockets](audio-proof/fifth-socket.webm) · [Four Hands and Silence](audio-proof/four-hands-and-silence.webm)

The crown recording comes from a real climb out of the earned return. The excerpt takes the palm contact, one collapse, individual settling grit, the held quiet and the beginning of the returning score. It measured −17.7 dB RMS and −1.4 dB peak at the final output. The Heart caption and collapse caption stayed visible for their cinematic actions. [Heart and falling stone](audio-proof/heart-and-stone.webm) · [Reproduce the captures](../../tools/look/sound/README.md)

In a separate true touch replay at Erg, two horizontal look gestures changed the courier’s hearing angle by 1.68 radians while the same spire note rang. Its output panner moved from −0.013 to −0.889 and its distance filter settled near 18.5 kHz. The pitch and strike remained the same voice. The latest Cantor Continue recorded six beam approaches, seven wide sweeps, two four-arm strikes and one collapse at the actual positions before reaching the Mural again. The landscape collapse frame shows the caption clear of the scene’s main silhouette. [Collapse caption](audio-proof/heart-fall-caption.jpg)

A second playback pass set reading to 130% through Accessibility. All four phone layouts exposed Reduce loud peaks with zero measured horizontal overflow. The source registry has 252 effects and 534 deterministic variations. Seven focused suites passed with 38 tests alongside TypeScript and production bundling.

### Sound at the forge

Brask’s descending hammer face now emits the impact that drives the positional anvil sound. The source is the struck surface’s surveyed coordinates and height. The old pose-phase event is removed, so each physical contact can make one attack and decay. The forge keeps the same foreground mix restrictions during a conversation, a fight or a set piece. The focused test crosses the former automatic beat without an anvil sound, then verifies the exact source on the contact. [Forge choreography](story.md#the-forge-and-the-braiding-table)

A genuine 874 × 402 landscape touch Continue at Lastwater walked to the forge in `fc06ac9`. It recorded two hammer contacts, two source requests and two output voices. The strikes were 0.565 seconds apart and each source began on the same audio tick as its contact at (6.397, −12.194, 29.004). The listening angle placed both voices at −.160 stereo pan. The 2.2-second excerpt measured −21.5 dB RMS with a −4.7 dB peak after the game’s limiter. The actual night view places a nearby post in front of part of the smith. [Native forge view](audio-proof/brask-at-the-anvil.jpg) · [Two real anvil strikes](audio-proof/brask-anvil.webm) · [Recording command](../../tools/look/sound/README.md)

### At the cut from road to fight

[Ten chapters in stereo](critic/r30/ten.mp4) · [Input and voice traces](critic/r30/traces.tar.gz) · [Clock and export details](../../tools/look/sound/README.md#ten-crossings)

The score at the mixer could disagree with what the director proposed. A quest could leave the Singer playing while fighting Clatter, or leave the exploration music on during Rusk's duel. Let a cue lead the state it introduces. The first Singer phrase lasts up to twelve seconds and combat can interrupt it. The actual mount, chamber, weather and encounter take over. On Continue the chest phase reads the live mountain phase. The quiet after the mountain settles lasts eight seconds. A later fight can interrupt the return theme. The live combat and exploration handoff, missing fifth, quiet interval and deliberate playback pin have regression tests.
