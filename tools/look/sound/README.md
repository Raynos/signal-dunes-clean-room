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
