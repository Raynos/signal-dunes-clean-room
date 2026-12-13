# Sound registration inventory

Catalogue from the running browser. **252 effects, 534 deterministic effect variations, 22 instrument renderers and 13 score states.** The catalogue records maximum available variants. Only selected buffers are rendered at startup. Loop lengths are listed in seconds.

[Listening evidence and gameplay hooks](audio.md).

## Effects

### Procedural Voice events

Restored spires, Undercroft sockets and Journal rubbings The fifth socket has no recipe. The returns maintain their written pitches in mono. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `voice_erg` | 1 | 1.48 |  |
| `voice_marrow` | 1 | 1.06 |  |
| `voice_glass` | 1 | 2.48 |  |
| `voice_high` | 1 | 1.72 |  |
| `voice_heart` | 1 | 4.8 |  |
| `voice_call_erg` | 1 | 5.2 |  |
| `voice_call_marrow` | 1 | 5.2 |  |
| `voice_call_glass` | 1 | 5.2 |  |
| `voice_call_high` | 1 | 5.2 |  |
| `spire_key_turn` | 1 | 0.78 |  |
| `spire_bearing_low`, `spire_bearing_mid`, `spire_bearing_high` | 1 each | 0.69 |  |
| `bell_strike_erg`, `bell_strike_marrow`, `bell_strike_glass`, `bell_strike_high` | 1 each | 0.74 |  |
| `signal_gather_1`–`signal_gather_4` | 1 per Voice tier | 0.55 |  |
| `signal_burst_1`–`signal_burst_4` | 1 per Voice tier | 1.06–1.60 |  |

### Combat tells and moving sand

Wreck at starting level, Old Clatter, Greyfin, Rusk, Tyrant, Vane and the Listeners Synthetic tells are deliberate transients. Verify their relative loudness in a crowded late fight. [fieldSounds.ts](../../src/audio/fieldSounds.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `tell_claw` | 2 | 0.39 |  |
| `tell_shell` | 2 | 0.64 |  |
| `tell_buckle` | 2 | 0.61 |  |
| `tell_fin` | 2 | 0.72 |  |
| `tell_hoof` | 2 | 0.63 |  |
| `tell_saddle` | 2 | 0.57 |  |
| `tell_rusk_feint` | 2 | 0.72 |  |
| `tell_snort` | 2 | 0.59 |  |
| `tell_wing` | 2 | 0.67 |  |
| `tell_prism` | 2 | 0.73 |  |
| `tell_echo_volley` | 2 | 0.62 |  |
| `tell_echo_ring` | 2 | 0.80 |  |
| `tell_listener` | 2 | 0.74 |  |
| `tell_glint` | 2 | 0.67 |  |
| `tell_draw` | 2 | 0.62 |  |
| `tell_human` | 2 | 0.33 |  |
| `tell_stone` | 2 | 0.61 |  |
| `wake_edge` | 1 | 1.26 | Yes |
| `wake_lee` | 1 | 1.62 | Yes |
| `wake_stop` | 2 | 0.61 |  |
| `prism_ground` | 2 | 0.76 |  |
| `listener_answer` | 2 | 0.69 |  |
| `rusk_fall` | 2 | 0.76 |  |
| `armor_sheds` | 2 | 0.79 |  |
| `clatter_shell_break` | 2 | 1.28 |  |
| `cantor_baton` | 1 | 0.89 |  |
| `cantor_sweep`, `cantor_blades`, `cantor_step`, `cantor_charge` | 1 each | 0.55–0.79 |  |
| `cantor_fall` | 1 | 2.2 |  |

### Actor work and local terrain

Lastwater jobs and actual hoof phases, Threadneedle, Rib Walk, Fulgur Wood and Narrows. Worker accents follow a visible job cycle or carrier state. Distant voices stay as nonverbal background texture. [lifeSounds.ts](../../src/audio/lifeSounds.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `work_ceramic` | 2 | 0.56 |  |
| `work_pour` | 2 | 1.38 |  |
| `work_skin` | 2 | 0.81 |  |
| `work_rope` | 2 | 0.67 |  |
| `work_brush` | 2 | 0.76 |  |
| `work_quill` | 2 | 0.48 |  |
| `work_reel` | 2 | 0.83 |  |
| `work_lamp` | 2 | 0.49 |  |
| `work_anvil` | 2 | 1.09 |  |
| `land_erg` | 2 | 1.72 |  |
| `land_marrow` | 2 | 1.29 |  |
| `land_glass` | 2 | 1.58 |  |
| `land_high` | 2 | 1.39 |  |
| `hoof_hard` | 4 | 0.31 |  |
| `hoof_soft` | 4 | 0.3 |  |
| `camel_whistle` | 2 | 0.77 |  |
| `hero_effort` | 4 | 0.42 |  |
| `kit_fastener` | 2 | 0.54 |  |
| `kit_metal` | 2 | 0.63 |  |
| `kit_glass` | 2 | 0.69 |  |
| `singer_surge` | 2 | 0.8 |  |

### Uzur-Tor and the four replies

The Sink wake, foot and chest phases, the shoulder, Heart and collapse The full new sequence depends on the producer hooks in the integrated boss. [mountainSounds.ts](../../src/audio/mountainSounds.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `uzur_spire_erg` | 1 | 2.65 |  |
| `uzur_spire_marrow` | 1 | 2.65 |  |
| `uzur_spire_glass` | 1 | 2.65 |  |
| `uzur_spire_high` | 1 | 2.65 |  |
| `uzur_slab` | 1 | 3.54 |  |
| `uzur_front` | 2 | 1.45 |  |
| `uzur_rear` | 2 | 1.82 |  |
| `uzur_vent` | 2 | 0.96 |  |
| `uzur_charge` | 2 | 0.8 |  |
| `uzur_lift` | 2 | 0.77 |  |
| `uzur_braced` | 2 | 0.62 |  |
| `uzur_core_front` | 2 | 2.1 |  |
| `uzur_core_rear` | 2 | 2.17 |  |
| `uzur_core_chest` | 2 | 2.48 |  |
| `boss_roar` | 1 | 3.7 |  |
| `uzur_sweep` | 1 | 2.17 | Yes |
| `uzur_fall` | 1 | 6.45 |  |
| `uzur_settle` | 1 | 1.84 |  |

### Movement

Opening road and every surface. Jump, crest launch, landing and slide. Step cadence depends on motor contacts. A handset speaker may lose some bass weight. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `step_sand` | 4 | 0.22 |  |
| `step_rock` | 4 | 0.2 |  |
| `step_salt` | 4 | 0.2 |  |
| `step_road` | 4 | 0.2 |  |
| `step_soil` | 4 | 0.22 |  |
| `step_water` | 4 | 0.32 |  |
| `step_ash` | 4 | 0.22 |  |
| `step_scree` | 4 | 0.25 |  |
| `jump` | 3 | 0.3 |  |
| `land_soft` | 3 | 0.4 |  |
| `land_hard` | 2 | 0.8 |  |
| `dodge` | 3 | 0.38 |  |
| `slide_start` | 3 | 0.5 |  |
| `slide_loop` | 1 | 3 | Yes |
| `launch` | 2 | 1.1 |  |
| `grapple_zip` | 3 | 0.6 |  |
| `grapple_land` | 3 | 0.5 |  |
| `cloth` | 4 | 0.3 |  |
| `draw_blade` | 3 | 0.5 |  |
| `holster` | 3 | 0.35 |  |

### Melee

Wreck, Lastwater sparring and Red Gate. Bow or scimitar at the same target. At heavy combat speed, individual shards may blend into the material hit. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `swing_light` | 4 | 0.28 |  |
| `swing_heavy` | 3 | 0.5 |  |
| `swing_spear` | 3 | 0.28 |  |
| `swing_daggers` | 4 | 0.16 |  |
| `swing_maul` | 3 | 0.65 |  |
| `hit_flesh` | 4 | 0.28 |  |
| `hit_chitin` | 4 | 0.32 |  |
| `hit_stone` | 3 | 0.5 |  |
| `hit_glass` | 3 | 0.9 |  |
| `hit_armor` | 3 | 0.7 |  |
| `hit_crit` | 3 | 0.55 |  |
| `block` | 3 | 0.8 |  |
| `parry` | 2 | 1.3 |  |
| `slam` | 2 | 1.5 |  |

### Whip

Nettle’s load, Lastwater Rock, Threadneedle and weapons that catch in motion Quiet grip efforts need to remain audible beside travel wind. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `whip_throw` | 3 | 0.32 |  |
| `whip_crack` | 4 | 0.65 |  |
| `whip_latch` | 3 | 0.4 |  |
| `whip_pull` | 3 | 0.55 |  |

### Ranged

Brask’s kites, archery, Glass Flats and marksman Vane Fast projectile releases rely on prep cues to be heard before damage. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `bow_draw` | 2 | 0.7 |  |
| `bow_release` | 3 | 0.45 |  |
| `arrow_fly` | 3 | 0.6 |  |
| `arrow_hit` | 3 | 0.4 |  |
| `arrow_stick` | 3 | 0.55 |  |
| `rifle_shot` | 3 | 3.6 |  |
| `rifle_bolt` | 2 | 0.45 |  |
| `rifle_reload` | 1 | 1.15 |  |
| `repeater_shot` | 4 | 0.5 |  |
| `repeater_reload` | 1 | 0.75 |  |
| `ricochet` | 4 | 0.65 |  |
| `dryfire` | 3 | 0.12 |  |

### Creatures

Zone families, encounters and camel stable The speech-like textures are nonverbal. Some carried legacy one-shots remain registered although live events now use authored alternatives. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `skitter_chitter` | 3 | 0.5 |  |
| `skitter_attack` | 3 | 0.38 |  |
| `skitter_die` | 3 | 0.8 |  |
| `jackal_growl` | 2 | 1.15 |  |
| `jackal_yip` | 3 | 0.28 |  |
| `jackal_howl` | 2 | 2.7 |  |
| `jackal_die` | 2 | 0.95 |  |
| `burrower_rumble` | 1 | 3 | Yes |
| `burrower_erupt` | 2 | 1.5 |  |
| `burrower_die` | 2 | 1.6 |  |
| `kite_screech` | 3 | 0.85 |  |
| `kite_dive` | 2 | 1.5 |  |
| `kite_die` | 2 | 1.3 |  |
| `ray_cry` | 3 | 1 |  |
| `ray_swoop` | 3 | 1.2 |  |
| `ray_die` | 2 | 1.4 |  |
| `strider_snort` | 3 | 0.7 |  |
| `strider_paw` | 3 | 1.1 |  |
| `strider_charge` | 2 | 1.7 |  |
| `strider_hit` | 3 | 0.8 |  |
| `strider_die` | 2 | 2 |  |
| `human_grunt` | 4 | 0.3 |  |
| `human_shout` | 3 | 0.65 |  |
| `human_die` | 3 | 1.25 |  |
| `golem_groan` | 2 | 1.7 |  |
| `golem_slam` | 2 | 1.6 |  |
| `golem_shatter` | 2 | 2.3 |  |
| `glass_tinkle` | 3 | 0.9 |  |
| `glass_shatter` | 3 | 1.6 |  |
| `warden_clank` | 3 | 1 |  |
| `warden_charge` | 2 | 1.6 |  |
| `echo_pulse` | 2 | 1.7 |  |
| `torspawn_grind` | 2 | 1.05 |  |
| `rock_break` | 3 | 1.25 |  |
| `camel_grunt` | 3 | 0.95 |  |
| `camel_bellow` | 2 | 2 |  |
| `camel_gallop` | 1 | 1.8 | Yes |
| `camel_step` | 4 | 0.28 |  |

### The Singer

Cradle crossing, escort, surge and dive in open sand The lowest rumble needs its mechanical harmonics on small speakers. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `singer_rumble` | 1 | 4 | Yes |
| `singer_song` | 3 | 4.4 |  |
| `singer_breach` | 2 | 4.6 |  |
| `singer_dive` | 2 | 3.3 |  |
| `singer_hook` | 2 | 1.6 |  |
| `caller_thump` | 3 | 1.1 |  |

### World

Settlement weather, trap cavities, spires, relays, pools and discoveries Cave returns and thunder should be checked after a long handset session. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `spire_hum` | 1 | 4 | Yes |
| `spire_charge` | 1 | 3.3 |  |
| `spire_ignite` | 1 | 6.5 |  |
| `signal_ping` | 2 | 1.3 |  |
| `shard_pickup` | 2 | 1.7 |  |
| `cache_open` | 1 | 1.9 |  |
| `discover` | 1 | 2.5 |  |
| `thunder_near` | 3 | 5 |  |
| `thunder_far` | 3 | 6 |  |
| `lightning_strike` | 3 | 1.5 |  |
| `sand_gust` | 3 | 2.1 |  |
| `sand_pour` | 1 | 3 | Yes |
| `door_grind` | 1 | 2.7 |  |
| `switch_click` | 2 | 0.28 |  |
| `fire_loop` | 1 | 3 | Yes |
| `water_loop` | 1 | 4 | Yes |
| `rockfall` | 2 | 2.9 |  |
| `drip` | 4 | 0.6 |  |
| `town_chime` | 3 | 2.2 |  |
| `town_hammer` | 2 | 1.4 |  |
| `happening_horn` | 1 | 3.2 |  |
| `wind_loop` | 1 | 6 | Yes |
| `storm_loop` | 1 | 4 | Yes |

### Boss: the walking mountain

Original boss material retained in the bank and compatibility calls The revised live fall, roar, boots, cores, replies and silence use the authored mountain routes. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `boss_wake` | 1 | 6.5 |  |
| `boss_step` | 3 | 2.8 |  |
| `boss_groan` | 2 | 4.2 |  |
| `boss_beam_charge` | 1 | 2.7 |  |
| `boss_beam` | 1 | 2 | Yes |
| `boss_core_hit` | 3 | 1.25 |  |
| `boss_core_break` | 1 | 3.6 |  |
| `boss_fall` | 1 | 6 |  |
| `boss_death` | 1 | 9 |  |

### UI / feedback

Menus, Pack, pickups, injury, trade, growth and death Repeated minor notices sit below threat, voice and material cues. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `ui_click` | 3 | 0.06 |  |
| `ui_open` | 3 | 0.3 |  |
| `ui_close` | 3 | 0.3 |  |
| `ui_tab` | 3 | 0.1 |  |
| `ui_equip` | 3 | 0.38 |  |
| `ui_buy` | 2 | 0.65 |  |
| `ui_sell` | 2 | 0.75 |  |
| `ui_error` | 3 | 0.32 |  |
| `ui_hover` | 3 | 0.04 |  |
| `coin` | 4 | 0.7 |  |
| `loot_common` | 2 | 0.8 |  |
| `loot_rare` | 1 | 1.5 |  |
| `loot_epic` | 1 | 2.5 |  |
| `xp_tick` | 3 | 0.1 |  |
| `level_up` | 1 | 2.7 |  |
| `quest_accept` | 2 | 1.1 |  |
| `quest_progress` | 2 | 0.75 |  |
| `quest_complete` | 1 | 3.1 |  |
| `heal_drink` | 2 | 1.3 |  |
| `player_hurt` | 4 | 0.38 |  |
| `player_death` | 1 | 3.3 |  |
| `respawn` | 1 | 2.3 |  |
| `hit_marker` | 3 | 0.06 |  |
| `kill_confirm` | 3 | 0.45 |  |

### Ambience beds (looped by the ambience layer)

Stereo field in dunes, storm, market, cave, water, night and heat Persistent beds use a small pair of offsets. Look for a loop seam on a long quiet scene. [sfx.ts](../../src/audio/sfx.ts)

| Recipe | Variants | Seconds | Loop |
|---|---:|---:|:---:|
| `amb_whistle` | 1 | 5 | Yes |
| `amb_grit` | 1 | 4 | Yes |
| `amb_town` | 1 | 6 | Yes |
| `amb_cave` | 1 | 6 | Yes |
| `amb_water` | 1 | 6 | Yes |
| `amb_night` | 1 | 6 | Yes |
| `amb_heat` | 1 | 5 | Yes |

## Score renderers

Instrument buffers are keyed by name and MIDI pitch. Drum notes use three alternate strikes, indexed 0 through 2. Sustained choir and drone renderers loop. Rendering and playback are separate. [Instrument source](../../src/audio/instruments.ts), [arrangements and warm lists](../../src/audio/music.ts).

`voice_erg`, `voice_marrow`, `voice_glass`, `voice_high`, `pluck`, `lead`, `choir`, `choir_u`, `drone`, `drone_low`, `doum`, `tek`, `slap`, `taiko`, `shaker`, `brass`, `str`, `ping`, `bell`, `swell_storm`, `swell_wake`, `swell_soft`.

| Score state | Enter through | Point to check |
|---|---|---|
| `none` | Heart placement through collapse and the quiet after the final fragments | No arrangement starts before the rest passes |
| `title` | Live title or title settings | First unlocked phrase, living wind beneath it |
| `explore` | Salt Road and open country | Room between the motifs and restoration order |
| `town` | Lastwater inside the outer path | A low rhythmic part leaves space for work |
| `combat` | Ordinary hostile encounter | Attacks stay readable above recurring percussion |
| `elite` | A named hunt or active event fight | Rusk has a separate gait figure |
| `dungeon` | Hall, Stair and Loft of the Undercroft | Distinct reverse descent and blank fifth pulse |
| `singer` | Mounted Singer | The answer and the steering sounds remain distinct |
| `storm` | Active front, before combat takes over | Check thunder does not take foreground from tells |
| `boss_wake` | Wake timeline | Opening hush and event-led spire response |
| `boss` | Cantor or Uzur-Tor active | Five-beat Cantor or returning foot pattern |
| `boss_final` | Late encounter phase | Fewer feet, louder relief around the seam |
| `victory` | Eight seconds after the fall has settled | Light return of the score after the actual Heart tone |
