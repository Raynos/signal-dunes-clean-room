# Browser sound captures

These tools connect a recorder and stereo meter after the browser's final limiter. They observe real voice starts, listener positions, captions and game events. Captures are the sound from that run. No normalization, replacement score or microphone simulation is applied.

Start the game server and use separately named sessions for independent runs. A checkpoint supplied with `--save` is copied into that browser profile. The source file is read-only. Every gameplay action in the journey and Clatter commands is native touch; telemetry is used to steer and identify the result.

```sh
node tools/look/sound/playback.mjs --url http://127.0.0.1:5474/

node tools/look/sound/journey.mjs --save /path/to/earned-erg-rest.json --until report --turn-tail --out shots/sound-erg
node tools/look/sound/journey.mjs --save /path/to/earned-choir-loft.json --until mural --seconds 280 --out shots/sound-cantor
node tools/look/sound/journey.mjs --save /path/to/earned-kesh-rest.json --until gate --orientation landscape --out shots/sound-rusk
node tools/look/sound/journey.mjs --save /path/to/earned-crown.json --until epilogue --orientation landscape --tail 8 --out shots/sound-heart
node tools/look/sound/clatter.mjs --save /path/to/earned-erg-rest.json --out shots/sound-clatter

node tools/look/sound/excerpt.mjs --run shots/sound-cantor --id cantor_erg --event fx --last --before .55 --seconds 9.1 --out shots/cantor-excerpt.webm
```

The playback control check uses a deterministic calibration tone to compare the same soft and loud parts through the production graph. Settings and switching browser tabs use normal controls and browser state. The trace distinguishes this tone from the actual journeys. A physical speaker, headphones and OS-level audio interruption are separate measurements.

For the first Voice, choose the earned Erg rest on the fight step. For Clatter choose an earned Erg rest after the First Voice, with the hunter still alive. The fifth socket requires a Choir Loft save before the completed chord. The return from the earned crown save uses the usual Scout and live grips. Preserve the raw report when the pilot stalls.

Use `--singer-camera` on a native Chapter V run to record the moving camera, rider, head and first sixteen body sections at 100 ms wall-clock intervals through the ride and for 2.4 seconds after leaving it. The runner saves `undertow-camera.json` alongside the contact and state trace. Heights, radii and camera clearance come from the running world.

Use `--forge` with an earned Lastwater checkpoint after the first Onnoway meeting. It uses Continue, walks to the forge and observes the smith at work. The real audio output must contain one strike at the surveyed anvil for each actual descending hammer contact. Bring a copy of a checkpoint without a live fight or active evacuation.

## Ten crossings

```sh
node tools/look/lenses.mjs --views p --sound --motion --pair --profile --out shots/road reel/
node tools/look/reel-film.mjs shots/road shots/ten.mp4
```

Start the review server at the default port 5462 or pass its base with `--url` to the first command. For a short test use `reel/cantor` in that command and append `cantor` to the second. Omit `--motion` for just the named stills, input trace, voice starts, score states and 48 kHz stereo float PCM for each crossing. Recording needs a fresh isolated review page. No microphone is used.

The game builds its own sound graph with an offline stereo destination after the chapter has been prepared. The sample worker can finish between ticks. The graph advances to each absolute deadline and suspends while the frame runs and the pictures are read. The recorder treats those boundaries as continuous playback. It logs intervals, music changes, successful sound starts, peak, RMS and worst clock offset. Scheduling on the browser's render quantum can be up to 127 samples late. The game runs at sixty ticks per second and both pictures come from every other tick. The lead-in before frame zero supplies the actual tails of sounds already playing.

The film lowers all takes by 3.5 dB, applies 5 ms in and 20 ms out at the cuts and encodes a single AAC stream. The first test at −1.5 dB overshot on one decoded sample at 63.64 seconds. The final [ten chapters](../../../docs/look/critic/r30/ten.mp4) have 3,000 paired frames and 4,800,000 decoded sample frames. The worst measured clock offset is 96 samples (2 ms). The decoded peak is 0.730 and true peak −2.2 dBTP. Voice counts exclude music notes and continuous loops. This tests synchronization and score decisions. Use native touch playback for startup, interruptions, worker latency and listening on hardware.
