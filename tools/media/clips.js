// The clip list for docs/media/clips: same shape as shots.js plus secs, act(M, A) (runs while
// recording, two simulation frames per video frame at 30 fps), each(M, A) (before every frame)
// and poster. shots.js is loaded first in the same scope, so MS and TODO come from there.
//
// Everything here runs on the page's fixed 60 Hz clock and is driven in frames from act().
// Nothing uses the play-test bots in tools/, which move on wall-clock timers.

/** a clip: o.story (quest step), o.level, o.hour (mood), o.weather; `setup` stages, `act` runs on camera; cap [what, where, why] */
const CL = (name, title, secs, o, setup, act, cap) => ({
  id: 'clips/' + name, title, secs, views: o.views ?? ['p'], poster: o.poster, hour: o.hour, weather: o.weather, each: o.each, natural: o.natural, keep: o.keep,
  async setup(M, A) {
    if (o.story !== null) A.story(o.story ?? 'main_04_bones');
    if (o.level) A.level(o.level, o.gear !== false);
    await setup(M, A);
  },
  act,
  what: cap[0], where: cap[1], why: cap[2],
});
/** n light hits, `gap` frames apart */
const hits = async (M, A, n, gap = 14, act = 'attack') => {
  for (let i = 0; i < n; i++) { await A.tap(act, M); await M.frames(gap); }
};
const MOOD_ORDER = ['dawn', 'noon', 'golden', 'dusk', 'night', 'storm', 'boss'];

const MEDIA_CLIPS = [
  CL('riding-the-singer', 'Riding the Singer', 9, { story: 'main_05_undertow:ride', views: ['l'] }, async (M, A) => {
    await MS.singer(M, A, -150, 60, { secs: 0.5 }); M.cam({ yaw: A.g.cam.yaw + 1.0, pitch: -0.18, zoom: 2.2 });
  }, async (M, A) => { A.stick({ x: 0.4, y: 1 }); await M.secs(4); A.stick({ x: -0.5, y: 1 }); await M.secs(5); A.stick(null); }, ["Nine seconds on the Singer's back: the great worm ploughs a trench through the Erg, its spines rising past the camera, steered left then right, 'Hold Jump to leap off' on screen.", "The Great Erg from (-150, 60); main quest Ride the Undertow. The Singer is called and hooked by script, then steered with the stick.", "The game's signature ride (src/mounts/singer.ts)."]),
  CL('camel-gallop', 'A camel at the gallop', 8, { story: 'main_04_bones' }, async (M, A) => {
    const yaw = A.face(-78, 12, -160, 30); await MS.camel(M, A, -78, 12, yaw, { secs: 0.6 }); M.cam({ yaw: yaw + 0.5, pitch: -0.08, zoom: 1.2 });
  }, async (M, A) => { A.stick({ x: 0, y: 1 }); await M.secs(1); A.hold('dash', true); await M.secs(6); A.hold('dash', false); A.stick(null); await M.secs(1); }, ["Patience at a walk, then at the gallop across open sand toward the Erg, the area banner 'The Great Erg' coming up.", "West of Lastwater from (-78, 12).", "The camel's gaits and the dash to gallop (src/mounts/camels.ts)."]),
  CL('dune-slide', "Sliding the Razor's slip face", 7, { story: 'main_04_bones' }, async (M, A) => {
    await MS.vista(M, A, -164, 135, -128, 146, { pitch: -0.25, secs: 0.6 });
  }, async (M, A) => { A.stick({ x: 0, y: 1 }); await M.frames(20); A.hold('slide', true); await M.secs(6); A.hold('slide', false); A.stick(null); }, ["The hero sliding down the Razor's slip face, sand spraying, the arch and the Erg below.", "The Razor's slip face from (-164, 135), slide held.", "'Every big dune face is a slide' (ZONE-DESCRIPTION.md)."]),
  CL('whip-grapple', 'Whip-climbing Farseer Rock', 7, { story: 'main_04_bones' }, async (M, A) => {
    const yaw = A.face(56, -50, 56, -66); await MS.vista(M, A, 56, -50, 56, -66, { pitch: 0.5, secs: 0.6 }); M.cam({ yaw: yaw + 0.5, pitch: 0.45, zoom: 1.6 });
  }, async (M, A) => { await M.secs(1); await A.tap('alt', M, 2); await M.secs(3); M.cam({ yaw: A.g.motor.yaw + 0.4, pitch: -0.1, zoom: 1.3 }); await M.secs(3); }, ["The whip cracked at Farseer Rock's rim, the hero pulled up the face past the scaffold and popped onto the timber watch-post on top.", "Farseer Rock (56, -66), from its foot.", "Whip climbs: rim grapple points pull you up a cliff (src/combat/grapplePoints.ts; CLIMBS in src/world/climbs.ts)."]),
  CL('scimitar-fight', 'A scimitar fight', 8, { story: 'main_04_bones', level: 10 }, async (M, A) => {
    await MS.fight(M, A, -130, 60, -130, 50, [['jackal', 3, 0.3, { level: 9 }], ['jackal', 4.5, -1.6, { level: 9 }], ['jackal', 5, 1.8, { level: 9 }]]);
  }, async (M, A) => { await hits(M, A, 4, 14); await A.tap('skill1', M); await M.secs(1.5); await hits(M, A, 4, 14); await M.secs(1); }, ["A scimitar fight with three Dust Jackals: the combo, a blade skill, damage numbers, the jackals falling.", "Open erg (-130, 60), jackals spawned; the hero kept alive.", "Melee is third person with combos and skills on cooldowns (src/rpg/moves.ts; src/combat/combat.ts)."]),
  CL('whip-pull', 'The whip yanks a lancer off his camel', 7, { story: 'main_07_hollow_banner', level: 12 }, async (M, A) => {
    await MS.fight(M, A, 120, -8, 140, -8, [['rider', 9, 0.4, { level: 11 }]], { turn: 0.3 });
  }, async (M, A) => { await M.secs(1.5); await A.tap('alt', M); await M.secs(2); await hits(M, A, 3, 14); await M.secs(1.5); }, ["A Banner Lancer rides at the hero; the whip cracks out to him and the hero closes in to fight.", "The Red Road (120, -8) under Redwall.", "The whip pulls riders off camels (src/combat/combat.ts, startPull; ZONE-DESCRIPTION.md, Weapons)."]),
  CL('rifle', 'Rifle shots in first person', 7, { story: 'main_07_hollow_banner', level: 12 }, async (M, A) => {
    A.g.rpg.addItem('rifle_glasseye'); A.g.rpg.equip('rifle_glasseye');
    await MS.fight(M, A, 120, -8, 140, -8, [['raider', 14, 0.4, { level: 11 }], ['raider', 16, -2, { level: 11 }]]);
    A.g.combat.setStance('ranged'); await M.secs(0.8);
  }, async (M, A) => { await M.secs(0.6); await A.tap('attack', M, 2); await M.secs(2.4); await A.tap('attack', M, 2); await M.secs(3); }, ["First-person rifle: two shots at Hollow Banner raiders, the recoil, a damage number and the reload.", "The Red Road (120, -8).", "Ranged weapons go first person (README.md, Camera; setStance in src/combat/combat.ts)."]),
  CL('the-cantor', 'The Cantor fight', 9, { story: 'main_08_undercroft:heart', level: 12 }, async (M, A) => {
    A.god(true); await MS.vista(M, A, 66, 158, 66, 172, { pitch: 0.05, y: -85.9, zoom: 1.2, secs: 0.6 });
  }, async (M, A) => { A.stick({ x: 0, y: 1 }); await M.secs(2.2); A.stick(null); await hits(M, A, 6, 14); await A.tap('dash', M); await M.secs(2); }, ["The Cantor fight: the hero walks in under the boss bar, then swings at the Cantor in his chamber of singing murals.", "The Cantor's Chamber (66, -86, 172), the Undercroft; main quest The Undercroft.", "The dungeon's boss (src/boss/cantor.ts)."]),
  CL('uzur-tor', 'Uzur-Tor walks', 8, { story: 'main_10_long_signal:legs', level: 15, hour: 'boss' }, async (M, A) => {
    const U = A.g.uzur; U.startFight(); await M.until(() => U.state === 'fight', 60 * 40); await M.secs(4);
    const x = U.root.x, z = U.root.z, hx = x - 50, hz = z + 140, yaw = A.face(hx, hz, x, z);
    A.god(true); A.place(hx, hz, yaw);
    M.cam({ pos: [hx + Math.sin(yaw) * 16, A.g.motor.pos.y + 5, hz + Math.cos(yaw) * 16], at: [x, 45, z], fov: 60 }); await M.secs(0.5);
  }, async (M, A) => { await M.secs(8); }, ["Weak: the hero is small at the bottom edge. Uzur-Tor on the move under the boss sky: the lava-veined mass shifting, its blue cores glowing, the boss bar over it.", "The open sand south-west of the Sleeper's ground; main quest The Long Signal, step 'Break its stride'.", "The final boss walks (src/boss/uzurTor.ts)."]),
  CL('sandstorm-rolls-in', 'A sandstorm rolls over Lastwater', 9, {
    story: 'main_04_bones', views: ['l'],
    each(M, A) { const t = Math.min(1, Math.max(0, (window.__media.frame - (A._stormAt || 0)) / 420)); A._weather = { kind: 'storm', intensity: t }; },
  }, async (M, A) => { await MS.lens(M, A, [-4, 3, 38], [-26, 4, 14], { fov: 55 }); A._stormAt = window.__media.frame + 30; },
  async (M, A) => { await M.secs(9); }, ["A sandstorm rolling over Lastwater: the plaza by the Well-Pool goes from clear golden light to a brown haze in nine seconds.", "Lastwater plaza (-4, 38); the storm's strength raised frame by frame.", "The sandstorm is the zone's weather (Weather.set in src/worldlogic/weather.ts)."]),
  CL('caravan', 'A caravan on the road', 8, { story: 'main_04_bones', natural: true }, async (M, A) => {
    A.g.happenings.enabled = false;
    const m = A.g.caravans.list[0].members[0];
    await MS.lens(M, A, [m.x + Math.cos(m.yaw) * 14, 3, m.z - Math.sin(m.yaw) * 14], [m.x, 1.5, m.z], { fov: 55 });
  }, async (M, A) => { await M.secs(8); }, ["A caravan of pack camels and drovers walking past on the road.", "Beside the first caravan's route near Lastwater (CARAVAN_DEFS in src/mounts/caravans.ts).", "Caravans travel the roads on loops (src/mounts/caravans.ts)."]),
  CL('lastwater-walk', 'A walk through Lastwater', 8, { story: 'main_04_bones' }, async (M, A) => {
    await MS.vista(M, A, -3, 46, -6, 14, { pitch: -0.08, secs: 0.6 });
  }, async (M, A) => { A.stick({ x: 0, y: 1 }); await M.secs(4); A.stick({ x: 0.4, y: 1 }); await M.secs(3); A.stick(null); await M.secs(1); }, ["A walk in through Lastwater: past the stalls under the bunting, into the plaza under the shade sails, to the houses beyond.", "Lastwater from (-3, 46), north into the town.", "The hub is a lived-in town (src/world/dressing/town.ts)."]),
  CL('talking', 'Talking to Tamsin Rahe', 8, { story: 'main_02_lastwater' }, async (M, A) => {
    await MS.vista(M, A, -6, 9, -4, 4, { pitch: -0.1, secs: 0.6 }); A.g.npcs.talk('rahe');
  }, async (M, A) => { for (let i = 0; i < 3; i++) { await M.secs(2.5); A.g.dialog.advance(); } await M.secs(0.5); }, ["A conversation with Tamsin Rahe, Warden of Lastwater: the camera over the hero's shoulder, three of her lines advanced one by one.", "Lastwater plaza (-4, 4); main quest Lastwater.", "Short lines in the lower third, the speaker in view (src/quests/dialogue.ts; src/game.ts)."]),
  CL('seven-moods', 'The seven moods', 9, { story: 'main_04_bones', views: ['l'] }, async (M, A) => {
    await MS.vista(M, A, -168, 134, -110, 190, { pitch: -0.12, zoom: 1.5, secs: 0.6 });
  }, async (M, A) => {
    for (const m of MOOD_ORDER) {
      if (m === 'storm') { A._mood = 'golden'; A.g.weather.override = 'golden'; A._weather = { kind: 'storm', intensity: 1 }; }
      else { A._weather = { kind: 'clear', intensity: 0 }; A._mood = m; A.g.weather.override = m; A.g.weather.apply(0); }
      await M.secs(9 / 7);
    }
  }, ["The same view from the Razor through the moods in order: dawn, noon, golden, dusk, night, the sandstorm and the boss dusk, about a second each.", "The Razor (-168, 134), the Great Erg.", "The game has no clock; the main quest sets one of these moods per chapter (CHAPTER_MOOD in src/worldlogic/weather.ts; MOODS in src/render/atmosphere.ts)."]),
  CL('undercroft', 'Into the Undercroft', 8, { story: 'main_08_undercroft:hall' }, async (M, A) => {
    await MS.vista(M, A, 64, 104, 64, 120, { pitch: -0.05, y: -37.9, secs: 0.6 });
  }, async (M, A) => { A.stick({ x: 0, y: 1 }); await M.secs(5); A.stick({ x: 0.5, y: 0.6 }); await M.secs(2); A.stick(null); await M.secs(1); }, ["Walking through the Hall of Wardens: torchlight on brick, a beam of light, the hero's shadow.", "The Undercroft (64, -38, 104); main quest The Undercroft.", "The mini dungeon under the Sink (src/dungeon/layout.ts)."]),
  CL('captain-rusk', 'Captain Rusk rides in', 8, { story: 'main_07_hollow_banner', level: 13 }, async (M, A) => {
    await MS.fight(M, A, 176, -2, 190, -2, [['captain_rusk', 9, 0.3]], { zoom: 1.1, pitch: -0.05, turn: 0.1 });
  }, async (M, A) => { await M.secs(2); await hits(M, A, 5, 16); await M.secs(2); }, ["Captain Rusk rides in on his camel under the Red Gate, and the hero fights him in the canyon.", "The Red Gate (190, -2); main quest The Hollow Banner.", "The Banner's leader, a mounted elite (ELITES in src/world/cast.ts)."]),
  CL('kite-migration', 'A kite migration', 8, { story: 'main_04_bones', keep: true }, async (M, A) => {
    A.god(true); await MS.vista(M, A, -140, -120, -160, -140, { pitch: 0.3, zoom: 1.3, secs: 0.6 }); A.g.happenings.trigger('kite_migration');
  }, async (M, A) => { await M.secs(3); A.g.combat.setStance('ranged'); await M.secs(1); await A.tap('attack', M, 2); await M.secs(4); }, ["A kite migration: the happening's banner, kites wheeling over the ribs, the hero switching to the ranged weapon in first person and firing.", "The Rib Walk (-140, -120), the Wormgrave.", "Happenings are dynamic events near the player (kite_migration in src/quests/content/happenings.ts)."]),
];
