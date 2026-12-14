# Ten crossings and a long way home

**[Watch the 100-second film in stereo](ten.mp4)** · [Ten frames](ten.jpg) · [Inputs, positions, counts and sound starts](takes.json.gz)

![A frame from each chapter. The first Spire and Lastwater lead across the Razor to Clatter and the Singer. Below them the Prism Tyrant, Red Gate, the Cantor, the mountain and its crown.](ten.jpg)

The right view gives the courier the whole screen. The left shows what the player can see with both thumbs on the glass. Underneath them the two circles show movement and look. The bars show how long the buttons stayed down.

| Start | What to watch and listen for |
|---|---|
| 0:00 | Look up past the pack. The discovery chime comes 6.42 seconds into the run. |
| 0:10 | Cross the busy side of the well to the steps. Listen for water underfoot just before the cut. |
| 0:20 | The second launch comes 52 ticks after the first. Follow the shadow over the crest. |
| 0:30 | Clatter catches the lash on tick 182. The plate breaks on 211. The courier lands on 231. |
| 0:40 | The Singer takes up the tune two seconds in. The dive ends with a breach on 468. |
| 0:50 | Track the lightning into the Tyrant’s glass hand. The grounding sound comes on 158. |
| 1:00 | At the gate the hoof warning turns into a charge. Rusk hits the sand on 235. |
| 1:10 | Four different notes and then an opening. Listen for the first hit on the core on 260. |
| 1:20 | The vault goes quiet. A slab shears off on 111. Listen for the echoes from the Spires. |
| 1:30 | Three catches on 183, 339 and 427. The third landing leaves room to run to the crown. |

The ten chapter openings were staged at `fc298e6`. Each then runs without a cut for 600 simulation ticks. The game supplied both pictures and the music. The [recorder and encoder](../../../../tools/look/sound/README.md#ten-crossings) verified 3,000 paired frames at 30 fps, stereo at 48 kHz and a decoded peak of 0.643. Across 713 sound starts, the greatest measured clock offset was 96 samples, or 2 ms. Fixed timing makes the pictures repeatable and rules out judging frame rate here.

## One character from the wreck to the end

![The Cantor, a leg core and the opening at the ribs. Below, a catch at sunset, a visit with Rahe and the journey ledger on Continue.](journey.jpg)

A separate [portrait browser run](../../../../tools/look/touch/README.md) on `bc6b228` started with New. It lost two lives gathering barbs, one at Red Gate and two in the Loft. It broke the last chest core and planted the Heart with 161 health. The pilot stalled for 52 seconds during the leg fight and was restarted on the same page. This rules it out of the uninterrupted run.

The first ending, the record after the credits, Continue and the reopened ledger all read **36m 29s, level 15, five falls, five vistas**. There were no saved wagons. The first return was beside Imra at the gate. Continue put the courier at the Lastwater stop. The pilot reads the game state and operates touch controls in desktop Chromium. This leaves independent play, comfort on a phone and sustained performance to be tested separately.
