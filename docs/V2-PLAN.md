# Signal Dunes V2 | The Long Signal

**Master plan · 13 December 2026 · proposed against `080ac79` · [build in progress](REMASTER-PLAN.md) · [progress by outcome](V2-PROGRESS.md)**

Jake's target is **9.5/10**. His first priority is **action combat and boss mastery, with traversal as a combat skill**. The picture has to be extraordinary in motion. Those are the decisions from this conversation. The designs, names for new moves, tuning numbers and milestones below are proposals. [The build and remaster plan](REMASTER-PLAN.md) gives the work order, evidence and failure rules.

**Read first** · [The first fight](#3-the-first-playable-fight) · [The campaign](#5-a-campaign-that-teaches-the-final-fight) · [The bosses](#6-the-hunts-and-the-three-great-fights) · [The picture](#8-the-picture) · [The production gates](REMASTER-PLAN.md#1-the-work-order) · [Research and sources](V2-RESEARCH.md)

## 1. The game in ten seconds

A foot the size of Lastwater's gate lifts. Sand streams off three toes. There is a bright seam behind the ankle, out of reach. You could back away and take the shot.

You turn **toward** the foot. It lands. A black line runs out across the dune. You jump the impact, land sliding on the ridge behind it and bank up the side of the wave. The lash catches the broken plate. For a second your feet are higher than the town. You come down through the seam. The mountain stumbles, and in the distance every camel in the southbound string breaks into a run.

You did that. Keep the camera, the wind, the hoofbeats and the player's hands live through the whole exchange. Give the player who missed it a safe landing on the next shelf, a glimpse of the open ankle and another chance.

**That is the remake.** Learn to turn a creature's weight against it. Learn it first on something the size of a cart. By the end, the terrain you have been studying for hours stands up and fights you.

Three promises govern the rest of the zone.

1. **A fight changes where you can go.** A charge cuts a bank, a falling plate becomes a lip, a Singer leaves a wake. A good player finds an opening. A great player makes the next one.
2. **The desert tells the truth.** Sand, cloth, shadows, sound and bodies tell you what is coming, where you can stand and what just happened. Every spectacular effect must leave the decision visible. The game also works muted.
3. **There are people at the other end of the road.** A caravan you save comes through the gate. Someone you helped takes a post when the mountain rises. You walk home to a different view and the same people.

### What stays fixed

Keep the [zone brief](../ZONE-DESCRIPTION.md) and [platform contract](../README.md). One handmade, freely traversable 500 × 500 × 500 m cube, road height zero, four midpoint roads, six regions and a physical Undercroft. Horizon scenery stays unreachable. Single player, local saves, no server. TypeScript, three.js and Rapier. Portrait iPhone 17 Pro first, landscape Safari and full desktop. Third-person action, ranged drawn in first person, smooth holster back to third person. Levels 1–15, fighting at the center of advancement, level-15 Uzur-Tor across the zone.

Preserve the writing, the blue and gold heroine, sand ripples, meshed strata, silhouettes of the biomes, all ten chapters and the five Voices. Keep the player's freedom to go somewhere dangerous early. Move trouble away from required low-level routes and show its danger from outside its reach.

Remake every part players touch. Reuse working world data, story flags, math, event contracts, save protections and media tools. Retain any asset or subsystem that earns its place in the finished scene. A wholesale engine rewrite, a larger map, another currency, multiplayer infrastructure, hunger meters and procedural quest filler have no place in this plan.

## 2. What would justify 9.5

[Round 1](REVIEW-R1.md) measured 5.94 at `5c25392`. World 6.92, MMO 6.25, graphics 6.00, animation, interface and polish each 5.50. Touch on hardware and sustained phone performance remain unknown. The [borrow brief](BORROW-R1.md) is a repair list. Finishing every repair would still leave the central creative question open. **Would someone come back tomorrow to fight the same creature, with the same gear, because they saw a better way to beat it?**

Use Jake's references as tests of craft. Choose an ordinary ten seconds from a comparable situation, at comparable subject size, before starting the work. Compare public gameplay or supplied captures side by side, at speed, then scrub the exact instant one loses conviction. Record source and time. These are proposed comparisons, with no claim of measured parity.

| Reference | What to put beside it | The question that decides the next revision |
|---|---|---|
| The Legend of Zelda, Ocarina of Time remaster | First grapple, the silent fifth socket, the crown | Can someone infer the answer from the room and use it later without instructions? |
| Black Desert Online | A miss, a hit, a turn and a full recovery on uneven ground | Does the player's decision change the body's weight and the enemy's response on the right frame? |
| Guild Wars 2 | Smoke over Lastwater, the ride out, the return of the string | Can I understand the emergency from a distance, join midway and see what my contribution saved? |
| Genshin Impact | A crest revealing a destination, then a moving kite on portrait | Can I move, aim, discover and recover with two thumbs while the world stays visible? |
| Where Winds Meet | A running lash catch, mantle, launch and strike | Is this one continuous body carrying speed through a place I can read? |

Two comparisons count equally. Take the best ten seconds the team can author and ten seconds chosen by someone else from an ordinary playthrough. Include turns, interruptions, misses, approaches from behind, night, menus and weak enemies. If only the hero reel holds up, the work has barely started. Final judgment belongs to an independent playthrough. No projected score, weighted checklist or self-awarded pass.

## 3. The first playable fight

**Old Clatter at the foot of the Razor.** Build this before scaling up the zone. It is an optional level-5 bounty in the finished game, at its existing home near (−222, 128). During development use a reproducible earned-equipment fixture here and a separate fresh start at the wreck. No mandatory early detour to the west.

At the crest the player sees a dropped pannier, a strip of newly overturned sand and a shell like a white boulder. A skitter races away. The player can turn back, climb a short shelf for a shot, or come straight down the bank. Below, enough clean sand to see the beast draw its first line. Frame the encounter in the real Erg with the skyline, rides, loot, day lighting, sound, HUD and ordinary camera all running.

| What Clatter does | A safe answer | A skilled answer | What changes |
|---|---|---|---|
| Raises one pale claw, tapping twice before a lateral rake | Step outside the arc or dodge through | Jump the low rake and land behind the shoulder | The embedded claw is a temporary lash anchor. Sand piles up on its leading side. |
| Sinks, leaving a V that fixes its direction before the lunge | Move across the line or stand on stone | Cross behind the cutting edge, slide along the wake and release uphill | For a few seconds a low ridge gives enough height to reach the saddle of the shell. |
| Braces, buckles the shell and shakes off a plate | Leave its shadow and take the exposed flank | Launch from the ridge, latch, then strike the opening from above | A missing plate stays missing. The new vulnerable side changes the next orbit. |

One full exchange should fit in a ten-second portrait clip. Start with a 60–90 second first win, two different opportunities to break the shell, a short walk back after a loss and no other pack entering the duel. A grounded player can win by reading and punishing. A good archer can reposition and hit the seam. A rider can arrive at speed and leap into the first opening. None of these paths requires an invisible damage bonus.

The test is a rematch. Give a new player three attempts without a script. Watch where they stand on the third approach. Ask them to demonstrate a different answer. If their best plan is to circle and wait for a cooldown, redesign the beast. If they understand the idea but cannot execute it on a phone, fix the handoff, lens or controls before tuning health. If the best moment only works on this dune, take the same wake to Greyfin on flatter ground before producing the cast.

## 4. Fighting in the sand

### The wake

A heavy body cuts loose sand. Its leading edge is dangerous. Behind it the sand rolls up and carries you. Give the two parts different shapes, direction, sound and timing. A cutting edge throws a sharp dark shadow and spits stones forward. A safe back slopes away from it with a soft feather of grains. Show the same distinction in daylight, storm and silhouette. Stone stops a sand wake. Salt fractures instead. A shallow skitter trail at the wreck teaches the direction without throwing a beginner into the air.

Start with a wake about 3 m wide, 0.6–1.2 m high and 3 s of useful life behind Clatter. Tune it by making a player approach across, along and against the line. Speed comes from entering with momentum, steering along the bank and leaving at the right angle. Jump clears the front. Slide catches the back. Jump again to leave early or keep riding as it settles. An ordinary dodge stays dependable. Catching a wake grants position, never blanket immunity. One wake cannot boost itself indefinitely.

The Singer can lay a much longer bank for a rider to leap back onto. Uzur-Tor throws banks across several dune faces, and the ground in the opposite direction falls quiet before the next plant. An expert can draw the next footfall where a bank will run toward a useful lip. Keep a ground route even when the wave hits a cliff. Build this from the same surface the player stands on. [The technical spike](REMASTER-PLAN.md#3-prove-moving-sand) settles collision, performance and the cheaper fallback.

### Commit, evade, answer

Keep the existing move phases, charge, cancels, skills, poise, lock and waterskin. A swing begins in the feet and hips. Allow a small tracking correction in anticipation. Commit the direction at release. The blade travels through the contact point, the struck body gives there, dust leaves on the exit side. A miss carries farther and makes no impact sound or freeze. A blocked cut glances and rings. A clean break changes the stance or silhouette. Repeated hits share one impact pause per beat.

Start with a 120 ms input buffer for one follow-up, a 100 ms grace at a lip, immediate direction feedback and a dodge queued through the short committed strike. Measure press to first visible response, including touch sampling, animation and display. Target a visible response within 100 ms at p95 on hardware. Never delay the first light strike waiting to decide whether the player held it. Charge follows the opening motion. Cancel an unspent follow-up on dodge, death, dialogue or a change of mount. No attack leaks from closing a panel.

**A lash obeys the player's aim.** Highlight one intended endpoint before committing. A centered ledge wins above a rider. A locked rider wins at body height. An open plate wins when framed inside its outline. Hold the current candidate through small thumb jitter. Drag to override it and release to throw. A quick tap takes the shown answer. No target gives the ordinary whip attack. Keep a missed rope visible as it recoils. A catch has slack, taut pull, hip swing and a planted finish. Releasing early carries tangent velocity. Every lip offers a walkable landing or an explicit swing onward.

| Kit | Why take it | A mastery test |
|---|---|---|
| Scimitar | Mobile cuts with a choice to stop or commit the crescent | Pass a claw, turn through the opening and exit before the return |
| Spear | Reach, vault and interception | Plant against an incoming charge or vault past its protected front |
| Sister Knives | Short flank windows and fast changes of side | Stay at a moving joint without the camera crossing through it |
| Maul | Deliberate breaks with a costly miss | Land on a braced plate at the end of a slide |
| Lash | Pull a rider down, yourself up or a loose plate aside | Make a ledge out of an enemy's failed attack |
| Horn Bow | A visible draw, release and moving weak point | Keep the kite in frame while strafing, then repeat against a diving ray |
| Long Jezail | Patient, precise openings | Take the glint between two slabs and change position before the reply |
| Scorpion Repeater | Mobile pressure over several small openings | Clear an Echo's cast and return to a core before the opening closes |

Keep both authored skills per combat stance and the ultimate. Make a skill change spacing, defense or tempo. If two skills solve the same problem, alter one move's travel or recovery before increasing numbers. Every gear tier gets a recognizable profile, held pose, equip sound and material response in hand and on the back. Compare equal-level melee, mobile ranged and deliberate heavy builds in the same encounter.

### Fairness and danger

- At spawn skitters feed on the wreck. They respond to crossing the broken axle or attacking. One commits at a time at the wreck and along the first road. Outside bosses, two simultaneous attackers total, including ranged, summoned, rare and event actors. Others circle at 6–8 m, reposition or retreat. Limit pursuit as well as attack slots. Pulling a train to the well breaks pursuit.
- Reserve a threat from readable anticipation through the last dangerous contact, including airborne projectiles and delayed eruptions. Off-screen danger gets an early directional sound and shape. No fresh lethal hit before the camera can show its source. A boss owns its encounter, with a single plan for adds, ground hazards and safe exits.
- Start at 0.6 s for ordinary tells, 1 s for elite commitments, 1.2 s for a blow worth over a quarter of health. Big hits plant or turn away for roughly 2 s. Judge the first visible cue through contact. A red decal alone fails. Allow muted play and reduced flash, motion and shake.
- Combat costs a careless player health. Standing idle at the gate for two minutes costs none. A player who learns the creature should finish an ordinary exchange cleanly. After death show cause, the visible clue and a quick return to open ground. Restore retry resources consistently. Leave the player a choice to walk away.

## 5. A campaign that teaches the final fight

The player begins as the person who survived the wrong end of a caravan. They learn the drovers' craft, carry the keys, make an enormous mistake with the best of intentions, then use everything they learned to put it right. The repeated image is a line stretched between two things. A broken trace, Nettle's lash, the lightning conductor, the Singer hook, the last hold on the crown. At the end Imra hands you a lead rope.

### The opening fifteen minutes

Times are a first-play pacing hypothesis. Players can linger, leave the road and ignore the board. Keep discovery in the world and let faster players skip repeated instruction.

| Active time | What happens under the player's hand | What the player learns |
|---|---|---|
| 0–2 min | A lash snaps loose on the wreck. Four skitters feed across the axle. Step in, face one, see it rear and cut a line. Dodge, hit, then take water from the cart while Imra binds her leg. | Move, attack, dodge, lock and drink each get one contextual line at first need. No forced damage to teach healing. |
| 2–4 | Cross First Sight. Cloth suddenly lifts toward the hill, a single deep note dies and the well glints below. A jackal worrying a pack beside the road can be approached or bypassed. | The skyline matters. A safe road can have danger beside it. No title over the peak. |
| 4–7 | Rahe scratches a name from her count. Follow a porter to Nettle. Catch a falling load with the new lash, then climb Lastwater Rock. Miss onto a lower awning and try from there. | The same rope can bring a thing to you or bring you to it. See the four dark needles from the watch-post. |
| 7–10 | Take the short way down via a sand chute to Brask. Three posts, two kites. A child reels one back in, revealing the mark on its underside. Onnoway fits the mark to the key. | Aiming, holstering and reading a Voice glyph break up the meetings. |
| 10–15 | Leave on Patience. Race the length of a shadow, catch a ray's turn on a crest, choose a safe ridge or surf the Razor through Threadneedle. A distant white scar moves where Clatter hunts. | First free choice of route, danger and pace. Dry Run waits until the first real ride. |

No stack of six conversations. Keep the best jokes, shorten mandatory pages, move optional questions into dialogue choices. Direct the hands and gaze for every exchange. Where progress requires listening, a diagram, moving object or changed posture carries the same information. Let players skip to the next real choice and reread the rest.

### The Long Signal

| Chapter | Place and playable change | What comes back |
|---|---|---|
| I · Dead Air | A feeding skitter commits along a visible line. Help Imra and cross the saddle. | The last caravan takes the same road in the other direction. |
| II · Lastwater | Work the lash under load. From above, four breaks in the town wall line up with four roads. | Hand, foot and rope order at the crown. The well's fifth hollow. |
| III · The First Voice | Carry speed from Patience into a slip face. At the spire, draw enemies across the bank, expose its buried foundation, set the key. The first note runs over the dunes and a Singer surfaces to answer it. | Pursuit, a rideable bank and the first sound of an ally. |
| IV · What the Bones Know | Whip up to Ysolde. At the Rib Walk, choose high kite nests or a defended low route for six barbs. Hold the Marrow for 75 s by choosing which side of a rib to defend. | All the skulls face northeast. A rib's lee shelters a wounded drover. |
| V · Ride the Undertow | Plant the Caller at the Cradle. Wait for the plates to part, hook, climb, steer, dive, breach over the Salt Road. Surface beside the Glass shore. | The protected trough, when to leave a moving body, where the sand ends. |
| VI · The Third Voice | Hunt three golems among branching glass. Guide a strike through a grounded conductor. Show exactly where the charge travels before the Glass Spire answers. | A core exposes itself by discharging. The first legible version of the chest sweep. |
| VII · The Hollow Banner | Meet Kesh, unseat Rusk or beat him from the ground, take the gate key, ascend the Pulpit. The fourth note makes every loose grain jump **away** from the hill. | A familiar motion at a new scale. Onnoway has read the signal backwards. |
| VIII · The Undercroft | Follow the Sink down to the Hall, Stair, Loft and Cantor. Play the Voices in order, reverse the echo, then strike the silence in an empty fifth socket. Read the mural and carry the Heart out. | Put the dangerous intervals, pauses and safe response in the player's hands before the revelation. |
| IX · The Mountain Walks | Climb into daylight as the Listeners stand upright. Stone sheds sand, rock becomes joints, the familiar peak leaves a hole in the skyline. Call the Singer and choose where to intercept. | What looked like the horizon becomes a moving route. |
| X · The Long Signal | Four legs, two chest cores, one crown. Return through the displaced shadow to Rahe, Onnoway and Imra. | Pay out the Long Signal once. The fifth note can now be heard when it is drawn. |

Respect the lore in [the twelve tablets](../src/quests/content/lore.ts). Let a curious player work it out early. If the player brings the warning about four Voices to Onnoway, give him a real response. He believes the Heart below is still in its cradle. After the mural, let him own the mistake. Bring the names Rahe has been writing into the evacuation. Skip no mandatory story understanding for a player who found zero tablets.

### The Undercroft has to stand as a dungeon

Build vertically around the existing −38, −54, −68 and −86 m floors. Show the Cantor's hanging counterweight through grilles from above. Each solved room lowers it a storey. At the bottom the player recognizes its outline as the conductor's fourth arm. A cross-section on the Chart follows actual stairs, locks and the exit rope.

In the Hall the carved frieze can be read in the order the spires woke. In the Stair, listen below or look at the return pulses climbing the opposite wall. In the Loft, four solved sockets all send dust toward one hollow. Offer a voluntary replay, then a journal sketch after repeated mistakes. No pitch test, timer on reading, or red/green dependency. A wrong strike teaches which note broke the phrase. Preserve the west passage, collapsing floor, Reliquary, hollow wall and hidden vault. Make a return journey reveal the supply path behind the choir.

## 6. The hunts and the three great fights

Every common family gets locomotion, anticipation, commitment, contact, interruption, recovery, retreat, death and a quieter behavior outside a fight. Give the rare a changed silhouette, signature action and drop worth examining. A Pale Howler's expanded throat precedes its call. A Gilt Finback leaves a split wake before its second lunge. A Gilded Warden's articulated shield shows the direction it protects. Teach those differences in the field and record observed tricks in the journal.

| Hunt | The question | The opening the player can create |
|---|---|---|
| Old Clatter | Can I use the bank behind an attack? | Catch the embedded claw or ride up to the shell. |
| Greyfin | Which ripple carries the body? | Stand on a hard tongue of rock and let the false wave cross it. The true fin must turn. |
| Marrowjaw | Which side will the pack close? | Split the pack at a rib and interrupt the answering howl. |
| Mother Carrion | Where will the dive end? | Read the shadow through the Skull and swing out of the eye socket as she commits. |
| Old Longhorn | How late can I hold the line? | Draw the charge past a salt pillar. Wheel around the broken horn's side. |
| Prism Tyrant | Which branch carries the next storm? | Change sides as a charge grounds. The unlit flank opens. |
| Deadeye Vane | Can I arrive during the pause between glints? | Move between patches of shade and swing under the rim. |
| Captain Rusk | Who owns the distance? | Steal the end of a mounted pass. |
| Heartstone | Which rock just breathed? | Read the pulse through the Listeners, then break the heart between echoes. Suspend this hunt during the Pilgrim's Vigil. |

### Rusk · the road is narrow enough for one

A lance pennant enters the gap before the rider. The first pass runs straight between two recognizable gate posts. Save a broad shoulder on either side. Dodge across the charge, catch the rider with the lash, or use a shelf and a ranged opening. On a second pass Rusk drops his outside shoulder early, then turns wide. Dust shows the committed turn. The player who followed the first pass can intercept from above. A missed lash costs position, never the camera.

Once unseated, his planted heel repeats the rhythm of the hoof. A close feint punishes a panicked early dodge. Make him vulnerable after the real commitment. Keep the duel bounded to the Red Gate, with a visible exit. Leaving resets his position and escorts together. Award the optional unseat on a real loss of saddle. A glancing whip hit alone earns no credit.

### The Cantor · fight the missing beat

Keep the existing three phases. In Overture a raised hand, an intake of dust and a note predict the floor ring. Jump it and land near the planted baton. In Four Hands the pillars answer in the reverse order learned on the Stair. A player can change the next safe lane by interrupting an Echo. An expert can take the short route by swinging from the unattended arm. Keep a visible walking route even as the beam passes.

In the final phrase, four arms close and the room visibly draws breath for a fifth sound that never arrives. The chest is open **in that silence**. No timing button or rhythm score. Give a generous first opening, a distinct repeated pose and an exposed seam. Turn off the music, then the entire mix. The attack and solution must still read. End with a lifetime of finger wear around the empty socket in the mural.

### Uzur-Tor · a region becomes an opponent

See the [FFXV and XVI study](V2-RESEARCH.md#3-final-fantasy-encounter-study) for the changes of task behind this design. At First Sight identify three landmarks on the silhouette, a forked summit, a dark transverse band and a narrow gap of sky. Preserve them through wake, gait, kneel and rest. The band is the traverse across its shoulder. The gap is where the lash must go. A player can recognize the climb in an old screenshot.

1. **Wake.** At the Sink, the sound drops out. Fine scree peels in one direction. A slab roughly the scale of a town wall rotates, slips and breaks below the player’s sightline. First one foot takes weight, then the skyline *moves sideways*. Four spires answer in sequence across the distance. Give the player the whole ten seconds to look around, start running or call early. Queue credit for a valid early call. Keep the mountain in real space from any viewpoint.
2. **Intercept.** From the northeastern shelf it strides toward the Pilgrim Road and turns along open ground toward Lastwater. Validate the actual foot corridors and a second approach from the Erg before fixing the path. The caravan under the approaching shadow takes a dry channel. Its lead animals sink into the lee of a Singer's wake just before the sweep. The first safe trench is taught while moving. A timely intercept saves a cart. A slow one sends porters to help, leaves a broken axle and offers a rescue later. No destroyed town, mission clock or unwinnable save.
3. **Break its stride.** Four cores, free order. Front feet push wakes. Rear feet drag a fan of exposed plates. Each core changes the gait, sound, slope of the back and which foothold stays down longest. A Singer ram, a wake-assisted strike and a carefully positioned shot are all real answers. Show the rear seams from the ground during weight transfer. A player camped far out sees small stones levitate at the old position before a delayed fall. Freeze the aim before impact. A moving archer can step free and keep attacking.
4. **Break its chest.** Two cores trade a visible charge. One sweep cuts the ground and leaves a bank. Hide in the Singer's trench, dive, or take the back of the wave above the passing line. The first break releases a shelf on that side. **Board while it walks** to take the second from an exposed diagonal, or stay outside and finish from range. Keep the same two live core IDs in either order. A room-sized threat changes to a hand-sized decision about where to hold on.
5. **Climb.** With both cores gone the body kneels. The long route is the band first seen from the road. The high route starts at the boarded shelf. Dust draws upward before a shrug, a stone folds inward to brace behind, and the exposed handhold vibrates. Pick shelter or leap ahead. A miss catches a lower ledge or drops to a recoverable sand slope. Teach a fresh player the route with no debug markers. Keep the camera outside the articulated rock across every transition.
6. **Finish.** Reach through the gap and place the Heart using the same deliberate interaction as the empty socket. The fifth tone arrives at last. Hold a clear exterior silhouette during the fall, leave an escape view from either side, then give eight seconds of quiet. Settle broken strata, preserve a visible scar in the world and restore the roads. No loot panel over the collapse. No nearby aggro during the handback.

Aim initially for 90–150 s at Rusk, 2–4 min at the Cantor and 5–8 min from intercept to crown on a learned run. Measure dead time between decisions separately. Compress repetitive travel and waiting first. Save broken cores and restore the correct phase after a loss. Prove one unbroken victory with no death or reload in addition to every recovery path. The finale must hold up from the back, under the elbow, on foot after losing the Singer, and when the player deliberately turns away during the reveal.

## 7. The zone between fights

### Three kinds of speed

**Patience** is the best way across mixed country. Set trot to 7.5 m/s over the 6.4 m/s run, retain the 11.5 m/s gallop as the starting point, gather before acceleration, plant to turn at a walk, drift at speed. Brush a rail and slide along it. Separate ordinary terrain contacts from an actual combat unseat. No involuntary throw or open-ground stall on the pen, trade roads, race or dunes. Give the rider a separate pelvis, rein reach and look-ahead. Patience flicks an ear toward underground movement before you see it.

**Surf** is fastest down a face. Preserve momentum when a slope changes, steering across the grade to trade speed for line. Sand rolls from the outside foot. At the Razor, the skilled line threads the arch and launches out. A safe line rejoins beneath. On every major face test starting halfway down, a side entry, an early launch and a failed landing. A naked 25 m fall hurts. A deliberate slide into a matching slope converts speed into a long runout. Tune by impact into the surface and protect authored mount exits and story landings.

**The Singer** is fastest over open sand. Plates open behind a crest, rope takes load, the shoulder comes under your feet, your lean bends the head before the body follows. A low camera off one shoulder shows at least two turns ahead. Keep the Cradle to shore route through its four broad waypoints, with a forgiving turn back after a miss. A breach clears roads. Hard ground means a visible turn or safe step-off. Protect the call, latch, climb, ride and handback from ordinary targeting, attacks already in flight and event waves. Boss hazards in the finale are deliberate terrain challenges with their own cues. No ambient actor attacks the rider.

### Lastwater works for a living

Start with one traceable morning delivery. A guard waves through a string. Two porters carry a suspended skin, shorten their step under an awning, split at the pool and pour. Fenn fills cups, Hask brushes a camel, Nettle plaits a line and tests the knot. Make the transfer between hands visible. Run four to six porters on jobs, four people moving at least 5 m in a minute. A stall stays usable when its owner moves. Speakers face the player within 0.5 s and react to the actual item received. Test each giver as a black silhouette, in a conversation, at work and under evacuation.

Eight to ten named local adventurers have preferred roads, recognizable gear, jobs and a reason to stop at the pool. One holds a flank, one brings water, one points out a returning mark. They travel and can fail, leave and meet you again. They never steal a required kill, finish a boss for you, body block a door or impersonate a real online user. A small zone channel carries timely reports every 45–90 s when something is happening. Drop stale reports. Six quick replies get relevant named answers. Meet at least three people and hear four verifiable reports during fifteen minutes of active ordinary play. Suppress chatter in the fifth silence.

A slow day crosses the zone during free play. Prototype a 36-minute cycle, with shade, patrols, winds, lamps and roosting tied to time. Lock dawn at First Sight, night for the Vigil, dread for wake and dawn for victory. Blend back to a valid clock after the scene. Never gate a required NPC or fight by waiting for the sun. When scripts conflict, the finale owns weather, then the current story scene, then an event, then the clock.

### An emergency has a tomorrow

Make **Caravan Under Attack** the public event to beat. A dark interrupted plume above the gate, a horn from the correct road and a named reply agree on the location. A player cresting from the other side sees the same scene. Keep the initial 75 s approach and 70 s defense for comparison. Display wagon condition and the next threatened flank. A rescue can turn on cutting a snagged trace, drawing the charge or protecting a repair. A late arrival can still contribute. No event displaces the tracked story.

- **Saved.** Watch the patched wagon roll into Lastwater. Its drover recognizes help. A repaired shade goes up, and the next string can use that road.
- **Lost.** The smoke dies. A witness returns with an empty harness. Follow broken jars back to survivors, clear the blockage, bring them home. No infinite fail loop or permanently missing service.
- **Ignored.** Resolve once, leave evidence, let local workers recover the road on their next shift. If the mountain wakes, suspend ordinary events and reuse the current string in the evacuation.

Give each of the other five happenings a distinct invitation and aftermath. Sandstorm Front changes shelter and rare tracks. The Singer Surfaces offers a moving crossing. Kite Migration casts advance shadows and empties the roost. Glassfall leaves a cooling path to salvage. Raider Toll diverts traffic until the road clears. Cap competing calls and avoid interruptions during a race, story ride, dialogue, dungeon or boss. A quiet interval after a hard win is intentional.

### Reasons to return

Keep all twelve side stories. The Dry Run, Gut and Glass and The Proving Contract teach mastery. Water Runs Downhill, The Lost String and Count the Cutters restore people and animals to places you revisit. A Hole in the Flag and Kite Eggs resolve a personal debt. Rubbings, The Vigil, The Courier and Stakes Do Not Walk build the case against the mountain. Each gets a local change, a distinct hand-in action or a later line that could only follow that deed. Late discovery after the ending gets truthful text.

In particular keep The Lost String available after chapter II as authored in `sideQuests.ts`. Its result changes the last ten seconds of the epilogue. With `caravans_return`, Old Salt noses the lead rope into your hand as Imra reaches for it. Without it, Imra borrows a camel and offers you the other end of the rope. Bring Old Salt back later and get the reunion then. The earlier image of an unheld trace at the wreck now belongs to somebody.

Keep 40 shards, 12 tablets, 8 vistas and 20 caches. Lead with a natural disturbance, sound and shadow before the HUD. Let vistas annotate routes and the journal assemble a playable fragment of the Voices. Put one secret in view from a previous secret. Preserve nine named bounties and eight rotating contracts. Offer a skill clause on repeats, such as breaking an attack using the bank it created. The first reward pays for effort. Repeats give a personal best or a visible knot on the lash, never enough money to bypass a tier.

After the epilogue, a rubbing on Onnoway's new wall lets players practice any cleared great fight or chain all three under one waterskin budget. These are clearly marked memories. Start from a separate transient snapshot and restore the true world on exit, loss or reload. No duplicated gear, resurrected story flags or lost progress. The race, range, arch line, hunts, lost camels and caravan returns continue in the living zone. Make the completion card a record of this run, with time, level, saves on the road, finds and an invitation to ride with Imra. Roll credits and return control.

## 8. The picture

**A desert carved by wind and kept alive by hand.** Go for physical light, individually sculpted silhouettes and lavish material detail at arm's length. Deliberately simplify the large shapes so a phone can hold them. A band of shadow on a pale dune should be beautiful with all effects off. Add scale with a moving caravan, the slow rotation of airborne dust and a glimpse of stone cut by people. Preserve open sand where it explains speed and distance.

The visual signature is **two currents crossing**. The prevailing wind combs the dune to the east-northeast. Underneath, something moves across the grain. First a few grains run uphill, then the shadow on a crest folds, then the entire animal rises through the two flows. At wake, reverse the scale. The sky seems still and every slope on the mountain starts pouring at once. In the last shot one child's strip of cloth falls slack. Give silence a physical image.

### Three scenes that set the standard

**The white shell.** Start at normal hand height on the Razor just after sunrise. Light skims a chipped, chalky shell. Wind has polished one edge like old ivory. Each layer has different thickness where it broke. Fine sand held in the joints starts falling *before* the beast turns. A claw crosses its own shadow, scores the sand, then throws a curling sheet. Along the top edge the grains briefly catch light against the dark belly. Take the same pass at noon, looking away from the sun. If the volume vanishes, rebuild the shapes. This is the first production fight.

**The well.** Walk from sun-cracked road into resonant shade. Each trade has a construction method. A drover's stall can be packed onto a camel, Nettle's awning grows from a wall of permanent tension hooks, and Fenn's stone has a hundred years of grooves under the jugs. Follow the wet route of the porters. A honeycomb of cut light climbs a robe and breaks into ripples in the pool. Turn around, look up through crossed beams and patched sailcloth, look down at feet and spilled water. Leave through a low arch. The sudden view of open sand makes the town feel sheltered. At night, a lamp is visible through depth behind a grille. Its light reaches the nearest hand.

**The hill.** The forked summit must survive a 300 m view and a hand pressed against it. Author the underlying tilted beds once. Fracture them into weighted plates with load-bearing contacts, eroded outer faces and fresh dusty interiors. The fault that cuts the northern wall continues over a knee. When it bends, one side grinds and sheds chips, the other opens into a gold-lit seam. A few massive stones cast independent shadows and settle into readable shelves. Delay the distant rumble relative to the visible fracture, but never delay a local warning. A whole road falls under its moving shadow. Watch from the well, the Sink, a side ridge and under a wrist. The same geology should convince from all four.

### A distinct hand in every place

| Place | From the horizon | At walking height and under the thumb |
|---|---|---|
| Salt Road and Lastwater | Pale road disappearing under moving sand, low clustered roofs around a blue-green void | Rope burn in timber, wheel ruts interrupted by the wreck, woven shade, damp footprints and chipped glaze |
| Great Erg | Smooth sunward backs, knife crests and long purple lee sides broken by one buried procession of masonry | Wind combs around an exposed corner, packed skid folds, grains slide back into tracks, a worn arch shoulder shows the fast line |
| Wormgrave | Asymmetric ribs on ash rising toward one immense jaw | Pitted porous ends, sinew bridges and scavenger nests. Repair and ritual marks distinguish Marrow from an ordinary needle. |
| Glass Flats | White negative space split by black storm scars and pale branching crowns | Crust curls above darker salt. Bubbles and opaque fracture cores make glass thick. A face in the Mirror breaks at each footfall. A work rig left mid-lift marks a missing crew. |
| Redwall | Dipping beds, hooked caprock, cool cut of the Narrows | The near wall holds joints, chipped ledges and hammered pins. A thrown line can catch the very edge casting the shadow. |
| The Sleeper's Shadow | Leaning witnesses, silent fan of scree, uneven summit | Survey nails from different years no longer line up. The smallest pebbles rattle in advance of a step. |
| Undercroft | Five concentric cuts glimpsed through a descending shaft | Patrons cast in relief, polished chime mouths, dust-free arcs at working hinges, deep acoustic cavities and copper worn thin at the fifth socket |

Build the Singer from overlapping armor, membrane at the root, wind-sanded edges and a readable channel for the rider's feet. Reveal a slice of luminous throat only at the breach. Show how the hook holds as the body bends. Rebuild the golem as weight carried through interlocked mineral fans. In each creature the joint that takes a load is the one that opens under pressure. An ordinary skitter at spawn gets the same standard as an elite at the end.

### A person you can recognize when standing still

Retain the cobalt silhouette and gold hem. Give the heroine an actual face under the scarf, a weary eye line, individual fingers, asymmetric boots and equipment worn where a moving arm can reach it. A single repaired diagonal in the outer wrap echoes Imra's harness. Show dust building below the knee, a dark wet hem after wading and wind flattening the loose edge before a dive. Jewelry moves after the body stops. In first person the same sleeve, stitching and callused hand appear in the same light.

Build a small library of deliberate strong poses for every transition. Weight sets before launch. A leading hand searches for the lip before the pelvis passes over it. A planted foot remains on the moving stone. A failed turn ends in a catch step. A rider looks through the bend. The camel lowers its neck before braking. The lash loses tension before it curls. Spend animation time on starts, misses, aborted motions, dismounts, hand-ins and recovery. Those are most of what a player sees between the memorable moments.

### Music, space and restraint

Retain the D Hijaz material. Compose four short, distinguishable parts from a shared phrase. Erg breathes across a hollow neck, Marrow knocks against bone, Glass sustains an overtone, High answers with a tense string. Save the bass resolution for the Heart. Let each restored Voice join the road music sparingly and tint the sounds of its territory. In the Choir Loft the player should notice exactly where the phrase is missing its foundation.

A cue begins with the player's decision. A claw scratch and the first sand hiss lead the impact. Air parts on a miss. On a clean break, cut the score enough to hear the last few fragments land. Far effects obey distance. A boss telegraph, spoken clue and imminent danger have priority over music, chatter and loot. Test sound from first gesture, resume, interruption, mono speaker and headphones. Caption meaningful sounds by direction and action. Do not ship an unconvincing synthetic reading of a good line. Prove intention first with the face, breath, physical work and text.

### Portrait proof reel

Capture ten uninterrupted seconds per row on the actual gameplay lens. Include the inputs and HUD in one take. Also show a clean replay. Staged reference shots stay separately labeled.

| Start | By four seconds | By ten seconds |
|---|---|---|
| Salt Road wreck | Sand blows through empty spokes | The forked hill clears the saddle above a moving string |
| Lastwater market | Porters disappear into patterned shade | They part and a ripple fractures the skyline in the well |
| Razor | The heroine cuts across a slip face | She threads the arch, coat and sand falling at different rates |
| Old Clatter | The edge of its lunge passes below a jump | A wake, a lash, a falling plate |
| Cradle | Crest plates separate and the rope goes taut | Rider plants, leans and steers into a breach |
| Glass | A charge forks toward a golem | The chosen conductor carries the bolt and the core opens |
| Red Gate | Rusk commits through a strip of sun | The lash draws him into a duel in shade |
| Cantor | Four hands conduct their echoes | The player crosses the silence into the opening |
| Sink | The horizon sheds rock | A patch of empty sky stands where the peak used to be |
| Moving shoulder | Lastwater slides beneath a grasping hand | A whip swing clears the fold and the crown comes into reach |

## 9. The interface is part of combat

Start from a blank portrait frame. When safe show menu, compass, one next-step line and the thumb controls. Fade health after danger. Keep the same thumb positions as actions become available. Show the first attack affordance before putting a novice in danger. One transient notice for 2.5 s at the edge. No simultaneous chapter banner, XP stack and boss bar over the swing. Gear, collections and chat wait until asked. Use an ivory ground, dark indigo ink, weathered brass, cut-paper maps and the four marks around an empty circle. Large letters must still look good with every ornamental line hidden.

| Action | Portrait and landscape touch | Keyboard and mouse |
|---|---|---|
| Move, look, lock | Left stick, drag open right field, tap a visible foe to lock or release, swipe its bracket to switch | WASD, look, T, candidate switch |
| Attack or draw | Primary, drag while holding to aim, release to fire or finish charge | Primary mouse, hold for charge |
| Lash or aim | Secondary, optional drag to choose a lash end, tap toggles closer aim in ranged | Right click, toggle aim in ranged |
| Dodge and slide | Dodge pad, downward flick for slide, hold to sprint. Offer a dedicated slide in travel mode. | Shift, C or Ctrl for slide |
| Jump and leap | Jump, hold to leap off a mount | Space |
| Swap and holster | Swap, hold to holster | Tab, hold to holster |
| Two skills and ultimate | One three-way skill pad, tap first, drag to second or ultimate, release outside to cancel. Offer tap-to-expand. | Q, E, R |
| Drink | Fixed flask within thumb reach | H |
| Interact, mount, call | Safe contextual prompt in travel, hold for named alternatives. Crown and Caller take a clearly labeled context slot when valid. | F and explicit choice on hold |
| Ride | Travel pad becomes gallop or surge, slide becomes dive on Singer. Keep jump and look in place. | Shift, C, Space, look |

Seven combat pads maximum. Lock is direct selection. On the crown replace an unavailable action, never cover dodge. If the two-thumb test loses jump, slide or a skill under pressure, take space back from ornament or change the interaction. Do not move Dodge between states. Give gamepad the same named actions and contextual hints, remapping and dead zones. Rehearse release and cancellation, losing focus, orientation changes, simultaneous move and attack, dragging off a target, and an interrupted hold.

- Portrait uses short stacked edges, a clear vertical lane and a reachable lower arc. Landscape moves tracking to the side and keeps the horizon clear. Aim for at least 48 CSS px per primary tap target. Respect changing browser bars, cutouts and home indicator. Provide handedness, scale, sensitivity by stance, aim assist, contrast, subtitles, reduced motion, shake and flash controls.
- Desktop has a persistent hotbar in combat, target and boss frames, effects with time left, readable log, event participants, tabbed channel, comparison tooltips and keyboard focus. Test mouse, trackpad without pointer lock, 1440p and ultrawide. No fake party.
- One route service powers the world pin, compass, minimap and Chart. Mark the next traversable turn, entry, landing or stair. Name the final destination and floor. Offer legible level bands and shapes as well as color, grey unavailable and gold ready. Merge coincident distances. Keep search, legend, discovered routes, pan, zoom, recenter and an underground floor selector usable at small widths.
- The Pack opens on the equipped heroine and totals. Compare a change before committing it. Keep the five slots and 40 spaces. Give distinct silhouettes to items. Buy, sell, buy back and equip with the list still visible. Make story equipment safe against accidental sale. The Journal can hide and restore main tracking. A new event never steals focus. A touch instruction always names the actual control.
- First paint shows a still from the shipped world, one safe lore line or tip and honest boot stages. Trace a drift with a thumb while loading and watch the wind erase it. Never delay readiness to finish the toy. Preserve the live title, dated Continue, safe New Game confirmation, recovery for boot failure, settings, pause, Unstuck, death, retry, ending card and credits.

## 10. When to call it finished

A person starts at level 1 and reaches the end in earned gear. They can tell someone how they beat a fight, name a person they helped and recognize the hill's missing silhouette. Another player can take a different route, make different mistakes and tell a different story. The simplest road home has the same care as the most expensive fight.

The technical release gates, reference comparisons, independent review and device proof are in the [build plan](REMASTER-PLAN.md). The [research notes](V2-RESEARCH.md) show why a collection of individually successful features has repeatedly fallen short. Use the [progress board](V2-PROGRESS.md) to check the implemented features, the evidence for each and the outstanding work.
