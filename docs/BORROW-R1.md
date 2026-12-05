# Round 1: Signal Dunes

Scored 5.9/10 as an MMO zone (evidence in `docs/REVIEW-R1.md`). Aim for
7 in every category; animation, UI and polish (5.5 each) are weakest.
Keep the main quest, the whip, camel and Singer, and Lastwater.

## Fix first (confirm each is still broken)

1. The wreck: foes wait until the hero steps out.
2. Salt Road: level 1-2 foes, packs of two.
3. No attacks in the Singer ride; Old Clatter resets; Rusk stays put.
4. Patience: no stalls or throws, trot 8 m/s, gallop 12 m/s.
5. The Dry Run: offered after the first ride; retries start mounted.
6. Waypoints route round walls; talk beats shop at Old Nettle's.
7. Desktop aim toggles; Stop tracking works; banners clear the
   crosshair.
8. Boss roar plays; rear cores and whip holds read from the ground.
9. No scripted shot inside geometry; speakers face the hero.
10. Whip climb: feet land; the high edge warns.
11. A loading screen: art, tips, four named stages.

## Five borrows, in order

1. **Never more than two at once.** Two attackers at most, one until
   level 4; the rest circle at 6-10 m. Teach the controls at the first
   Skitterer. Off-screen wind-ups warn 0.6 s ahead.
2. **A camera that never hides the hero.** It pulls in before walls and
   bodies, eases out over 0.3 s; thin things fade. 360° orbits at eight
   spots: no frame inside a mesh.
3. **Travellers and a word with them.** Six to eight named, levelled
   travellers. Chat is a badge: a line per 45-90 s about real
   happenings, six quick replies, no repeat within 15 minutes.
4. **Lastwater keeps its hours.** Each named NPC works a loop and walks
   a 40 s errand every 2-4 minutes; 8-12 townsfolk with jobs; a gesture
   per talk line.
5. **A HUD that comes and goes.** At rest: minimap, one quest line,
   waypoint, controls. At most seven 44 pt buttons in fixed seats, no
   padlocks, one notice at a time.

## Not this round

A zone-complete card, a day-night clock, new Glass Flats art.

## Done means

Each item checked in a real browser, phone portrait and desktop, from a
fresh save, with a shot in `docs/media/`; then a fresh run to the ending
card (or the last main-quest step if there is no ending card). Write
`docs/ROUND-1.md`: each item done, partial or skipped, with its commit
and shot.
