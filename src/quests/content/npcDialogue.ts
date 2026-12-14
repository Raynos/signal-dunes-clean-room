// NPC hubs: greetings that move with the story, shop / lore topics, and ambient barks.
// Quest conversations live with their quests (mainQuest.ts, sideQuests.ts).

import type { Cond, NpcScript } from '../types';
import { G } from '../../core/g';

// Story states, most advanced first.
const AFTER: Cond = { flag: 'sleeper_defeated' };
const WALKS: Cond = { flag: 'sleeper_awake', noFlag: 'sleeper_defeated' };
const WALK_WARNED: Cond = { flag: ['sleeper_awake', 'onnoway_warned'], noFlag: 'sleeper_defeated' };
const BELOW: Cond = { active: 'main_08_undercroft' };
const FOUR: Cond = { flagMin: { voices_lit: 4 } };
const SOME: Cond = { flagMin: { voices_lit: 1 } };
const ARRIVED: Cond = { done: 'main_01_dead_air' };
const WRECK_CLAWS: Cond = { beforeStep: { quest: 'main_01_dead_air', step: 'imra' } };
const IMRA_CAN_FOLLOW: Cond = { atStep: { quest: 'main_01_dead_air', step: 'first_sight' }, noFlag: 'imra_at_lastwater' };

const shop = (shopId: string, text: string): NonNullable<NpcScript['topics']>[number] => ({
  id: 'shop', text, tag: 'shop', effects: [{ do: 'shop', shop: shopId }], close: true,
});

export const NPC_SCRIPTS: NpcScript[] = [
  // -------------------------------------------------------------------------------------------
  {
    npc: 'rahe',
    greet: [
      { when: AFTER, say: 'The count went down this month. First time in my life. I keep checking the sums.' },
      { when: WALKS, say: ['Everyone who can walk is walking south. Everyone who can fight is on the wall.', 'Go. Whatever you are going to do, go.'] },
      { when: BELOW, say: 'The ground has not stopped humming since the Sink fell in. Neither have my people.' },
      { when: FOUR, say: 'All four spires lit. The old ones are dancing in the square. I am counting camels that will not drink.' },
      { when: SOME, say: 'A spire sings at night again. Half the town is happy. The other half is listening.' },
      { when: ARRIVED, say: 'Water is free for the first day. After that, you pay Fenn like everyone else.' },
      { say: 'You are not from the caravans I am expecting. Then again, they are not coming.' },
    ],
    again: 'Anything else? The count does not keep itself.',
    topics: [
      {
        id: 'mardin', text: 'Can I see Mardin’s line?', when: { done: 'found_sealed_letter' },
        pages: [{s:'rahe',t:() => G.story?.has('sleeper_defeated') ?
          'See that little hook? His sister put it there when she brought the last post bag through. She has his road now.' :
          'The posts used to be numbers. I wrote his name out long. It takes up a line, and I can spare a line.'}],
      },
      {
        id: 'count', text: 'What is the count?',
        pages: [
          ['Every soul who leaves this well with a caravan, I write down. Every one who comes back, I tick.'],
          ['This season I have more names than ticks. I have had more names than ticks for six years.'],
        ],
        more: [{
          id: 'count_old', text: 'Before that?',
          pages: [['Before the spires went quiet? My mother kept the count. She ticked nearly every name.', 'She said the Singers were weather.']],
        }],
      },
      {
        id: 'lastwater', text: 'Tell me about Lastwater.', when: { notDone: 'main_10_long_signal' },
        pages: [
          ['Four roads, one well. Every caravan in the zone waters here or dies trying.'],
          ['The Hollow Banner would like it. The Singers would like to swallow it. I would like a quiet year.'],
        ],
      },
      {
        id: 'evacuation_count', text: 'Who is still on the road?', when: WALKS,
        pages: [
          ['Seref has the gate. Bayu and Dima are loading the water.', 'Asha is walking the children south. Minah took a lamp so they can follow her if the sky goes dark.'],
          ['When the crossing clears, the scouts will hang their blue cord on this side of the gate.', 'Pull it and someone will guide you back to the mountain.'],
        ],
      },
      {
        id: 'intercept_count', text: 'Did the last wagon make it?', when: { flag: ['intercept_sheltered', 'intercept_returned'] },
        pages: [['The lead string came in under a sheet of sand. Nadi said she could see nothing but the animals’ ears.', 'I ticked every name. I thought I would have to borrow a new page.']],
      },
      {
        id: 'intercept_stopped', text: 'Did the last wagon make it?', when: { flag: 'intercept_returned', noFlag: 'intercept_sheltered' },
        pages: [['Nadi waited until it stumbled, then took the dry channel to the gate.', 'I ticked every name while they unhitched.']],
      },
      {
        id: 'intercept_returning', text: 'Where is the evacuation wagon?', when: { flag: 'intercept_saved', noFlag: 'intercept_returned' },
        pages: [['The scouts saw Nadi take the dry channel. She’s on the way.', 'I’m keeping the gate clear until I hear the wheels.']],
      },
      {
        id: 'intercept_missed', text: 'Where is the evacuation wagon?', when: { flag: ['intercept_missed', 'sleeper_defeated'], noFlag: 'intercept_rescued' },
        pages: [['It broke a wheel in the dry channel. Start at the axle and follow the dropped jars toward town.', 'Salek and Nadi will be where the wind can’t reach them.']],
      },
    ],
    barks: [
      { lines: ['Water for the camels first.', 'Nobody sleeps on the wall.', 'Count the loads twice.', 'Fenn, your prices.', 'Another string due tonight. Due.'] },
      { when: SOME, lines: ['Hear that? Like a kettle, very far off.', 'The old ones say the spires sang them to sleep.'] },
      { when: WALKS, lines: ['South gate. Go. Go!', 'Leave the furniture!', 'Keep the children off the wall.'] },
      { when: AFTER, lines: ['Ticked. Ticked. Ticked.', 'Quiet night. I could get used to it.'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'nettle',
    greet: [
      { when: AFTER, say: 'I hear you whipped a mountain. I would like that in writing, for the shop sign.' },
      { when: WALKS, say: 'I am not leaving. My whips are here. If the mountain wants them it can pay like everyone else.' },
      { when: FOUR, say: 'Four spires. My gut-lines hum on the drying rack at night now. I do not like it.' },
      { when: { flagMin: { nettle_tier: 2 } }, say: 'Back for something with more opinions?' },
      { when: { done: 'main_02_lastwater' }, say: 'How is the lash? Still listening?' },
      { say: 'Do not touch the braids. They bite.' },
    ],
    again: 'Well?',
    topics: [
      shop('nettle', 'Show me your lashes.'),
      {
        id: 'gut', text: 'What is Singer-gut?',
        pages: [
          ['Dry strands off a dead Singer. The bonepickers sell it to me by the arm-length.'],
          ['Braid it right and it remembers being alive. That is why it listens. Mostly.'],
        ],
        more: [{
          id: 'gut_live', text: 'Have you ever seen a live one?',
          pages: [['Once. From the wall, when I was a girl. It came up under the Bone Road and just sang.', 'Then it went down. Nobody was hurt.']],
        }],
      },
    ],
    barks: [
      { lines: ['Rope that listens.', 'Mind the drying rack.', 'Nine strands, one opinion.', 'Too long? There is no such thing.', 'Hm. Frayed.'] },
      { when: FOUR, lines: ['Stop humming. You. The braid.'] },
      { when: WALKS, lines: ['Not leaving.', 'Let it come. I have whips.'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'brask',
    greet: [
      { when: AFTER, say: 'They say you put a mountain down. I am putting your face on a sign. Do not argue.' },
      { when: WALKS, say: ['Take what you need. Pay me after. If there is an after.'] },
      { when: FOUR, say: 'Busy month. Everybody wants a longer gun, and nobody will say what for.' },
      { when: { flag: 'unlock:rifle_jezail' }, say: 'How is that jezail? Barrel still true?' },
      { when: { done: 'main_02_lastwater' }, say: 'Steel, strings and long guns. Never the wrong one twice.' },
      { say: 'Looking or buying? Both are free until you touch something.' },
    ],
    again: 'What else?',
    topics: [
      shop('brask', 'Let me see the racks.'),
      {
        id: 'banner', text: 'Who are the Hollow Banner?',
        pages: [
          ['Road-takers. Used to fly a proper flag. Cut the middle out the year the spires went quiet.'],
          ['Said there was nothing left in the middle worth flying for. Then they started tolling the Red Road.'],
        ],
      },
      {
        id: 'guns', text: 'Where do long guns come from out here?',
        pages: [['I make the barrels. Bored on a lathe Hask\'s grandfather pulled out of the Hull.', 'Everything here came out of something older.']],
      },
    ],
    barks: [
      { lines: ['Never the wrong one twice.', 'Barrels, strings, edges.', 'Touch it, you bought it.', 'Hm. Needs a better grip.', 'Boy! The kites!'] },
      { when: WALKS, lines: ['Take it, take it. Pay later.', 'Somebody hold this. No, the other end.'] },
      { when: AFTER, lines: ['Prices are back to normal. Normal for me.'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'fenn',
    greet: [
      { when: { done: 'side_water_run', flag: 'sleeper_defeated' }, say: 'Luma sent six seedlings from the Dry Sister. She wrote “On credit” on the sack. Cheek.' },
      { when: { done: 'side_water_run', noFlag: 'sleeper_awake' }, say: 'Two cups came back from the Dry Sister. Luma and Enn scratched their names on the bottoms. I’ve closed the account.' },
      { when: AFTER, say: 'Water is half price today. Do not get used to it. I am a businesswoman.' },
      { when: WALKS, say: 'I am filling every skin I own and giving them away. Do not tell anyone.' },
      { when: FOUR, say: 'The wind is up and so are my prices. Something is wrong with the air.' },
      { when: SOME, say: 'A spire sings and suddenly everybody is thirsty. I am not complaining.' },
      { say: 'Water first. Everything else is a luxury, and I sell those too.' },
    ],
    again: 'Anything to drink? Anything at all?',
    topics: [
      shop('fenn', 'What are you selling?'),
      {
        id: 'prices', text: 'Why do your prices change with the wind?',
        pages: [['Wind means sand. Sand means caravans stay home. Caravans at home means nobody brings me salt.'], ['So, wind, prices. You can work it out.']],
      },
    ],
    barks: [
      { lines: ['Water! Cold water!', 'Salt-cake, fresh this morning. This week.', 'Shot and arrows, by the bundle.', 'No credit.', 'Fine. A little credit.'] },
      { when: WALKS, lines: ['Take a skin. Take two.'] },
      { when: AFTER, lines: ['Half price! Today only!'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'hask',
    greet: [
      { when: AFTER, say: 'The camels are drinking again. All of them. That is all I wanted from the world.' },
      { when: WALKS, say: 'They will not settle. Every camel in the pen is facing north-east and screaming.' },
      { when: FOUR, say: 'Two of my camels walked into the trough and would not come out. Something frightens them.' },
      { when: { flag: 'unlock:camel' }, say: 'Patience asked after you. By which I mean she bit me.' },
      { say: 'They bite. They are worth it.' },
    ],
    again: 'Well?',
    topics: [
      shop('hask', 'I need a camel.'),
      {
        id: 'patience', text: 'Why is she called Patience?', when: { flag: 'unlock:camel' },
        pages: [['Because you will need some.']],
      },
      {
        id: 'singers', text: 'Do camels fear the Singers?',
        pages: [
          ['Not the Singers. Camels walk over Singer-sand all day. They feel them under their feet.'],
          ['What they fear is the mountain. Always have. Ever tried to lead a camel toward the Sleeper?'],
        ],
      },
    ],
    barks: [
      { lines: ['Easy. Easy.', 'Who left the gate open?', 'She bites. Only people.', 'Feed is extra.', 'Mind the back end.'] },
      { when: FOUR, lines: ['Shh. Shh. Nothing there.'] },
      { when: WALKS, lines: ['Hold them! Hold them!'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'onnoway',
    greet: [
      { when: AFTER, say: 'I am drawing the wall again from the beginning. The fifth line is the longest.' },
      { when: WALK_WARNED, say: ['You brought me the warning. I told you the Heart would always sing.', 'I had no right to be that sure.'] },
      { when: WALKS, say: ['I was wrong. Eleven years and I was wrong.', 'Go. You know what to do better than I do now.'] },
      { when: BELOW, say: 'Read the walls. Slowly. And come back and tell me I was right. Please.' },
      { when: FOUR, say: 'Four Voices. I have not slept. Something in the chord is off and I cannot hear what.' },
      { when: SOME, say: 'You can hear it at night if you put your ear to the floor. It sounds like something waiting.' },
      { say: 'The wall again. Always the wall. Eleven years.' },
    ],
    again: 'What else would you know?',
    topics: [
      {
        id: 'paper', text: 'All twelve on one sheet?', when: { done: 'side_rubbings' },
        pages: [{s:'onnoway',t:() => G.story?.has('sleeper_defeated') ?
          'Run your finger along the fifth line. The paper vibrates. Even a copy remembers.' :
          'Put your ear to it. Four notes, and a space wide enough for one more.'}],
      },
      {
        id: 'wall', text: 'What is on your wall?',
        pages: [
          ['A carving from under the well-house. Old script. The builders called themselves Hymnwrights.'],
          ['Five lines of song. I can read four of them. The fifth is worn smooth by hands.'],
        ],
        more: [{
          id: 'fifth', text: 'Why would anyone wear away the fifth?',
          pages: [['Touching it. People touch what they want to remember.', 'Or what they are afraid of.']],
        }],
      },
      {
        id: 'sleeper', text: 'Why is the mountain called the Sleeper?',
        pages: [['The oldest maps draw it with its eyes shut. I assumed a joke.', 'Mapmakers did not have many jokes, in my experience.']],
        when: { noFlag: 'truth_known' },
      },
      {
        id: 'four_without_five', text: 'The tablet says never four without five.',
        when: { any: [{ flag: 'found:tablet_07' }, { flag: 'found:tablet_08' }], noFlag: 'truth_known' },
        pages: [
          ['Let me see the rubbing. Yes. Four is a melody. The fifth is the ground.'],
          ['The Heart is in its cradle below the roads. The stair was sealed with it inside. I believed that meant it would always sing.'],
          ['If I am wrong about that, I am wrong about all of this. Bring me any other mark you find.'],
        ],
        effects: [{ do: 'flag', flag: 'onnoway_warned' }],
      },
      {
        id: 'truth', text: 'The spires were never for the Singers.', when: { flag: 'truth_known', noFlag: 'sleeper_defeated' },
        pages: [['No. They were for the hill. The Singers only sang along.', 'And I sent you out to light the wrong chord.']],
      },
      {
        id: 'public_copy', text: 'What goes on the new wall?', when: AFTER,
        pages: [['The four marks face inland. The fifth sits under them, where a child can reach it.', 'I will leave room to write the names of the people who carried the warning.']],
      },
    ],
    barks: [
      { lines: ['Five lines. Four voices.', 'Hm. No. Hm.', 'Not now, I have it. I had it.', 'The ink is dry again.', 'Eleven years.'] },
      { when: SOME, lines: ['Listen. There. Hear it?'] },
      { when: WALKS, lines: ['It was a lullaby. A lullaby!'] },
      { when: AFTER, lines: ['The fifth line is the longest.'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'imra',
    greet: [
      { when: { flag: ['sleeper_defeated','caravans_return'] }, say: 'Old Salt takes the south road now. Stops at the gate till I put the other end of the rope in her mouth.' },
      { when: AFTER, say: 'The string is loading. You are welcome on any caravan of mine, forever. That is not a long word out here.' },
      { when: WALKS, say: 'I have ridden away from a lot of things. I have never seen a thing ride toward me.' },
      { when: { flag: 'caravans_return' }, say: 'Five camels and a short string. It will grow.' },
      { when: { flag: 'imra_at_lastwater' }, say: 'The leg is healing. The rest of me is still on the Salt Road.' },
      { when: IMRA_CAN_FOLLOW, say: 'Still here. Go on. Lastwater is north.' },
      { when: WRECK_CLAWS, say: 'Mind the claws. They come around the wagon.' },
      { say: 'I can stand. The water-cart is down the slope.' },
    ],
    again: 'What else?',
    topics: [
      {
        id: 'road', text: 'How long have you run the roads?',
        pages: [['Twenty years on the Salt Road. My mother ran it before me. Never lost more than two camels a year.'], ['This year I lost forty in a morning.']],
      },
    ],
    barks: [
      { when: { flag: 'imra_at_lastwater' }, lines: ['Old Salt would have smelled it coming.', 'Twenty years.', 'Leg is fine.', 'First light. Always first light.', 'Load it twice.'] },
      { when: IMRA_CAN_FOLLOW, lines: ['Go on.', 'I will follow.', 'Forty camels.'] },
      { when: WRECK_CLAWS, lines: ['Mind the claws.', 'Keep clear of the axle.'] },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'ysolde',
    greet: [
      { when: { done: 'side_kite_eggs', flag: 'sleeper_defeated' }, say: 'It’s quiet enough to hear them tapping now. Three when the sun comes up. The crooked blue one waits for me to answer.', gesture: 'watch_kites' },
      { when: { done: 'side_kite_eggs' }, say: 'Four warm shells. I slept here last night. The mother let me have a corner.', gesture: 'watch_kites' },
      { when: AFTER, say: 'You rode one at the mountain and came back. Now there are two of us. I do not like company.', gesture: 'recall_singer' },
      { when: WALKS, say: 'The Singers are rising all over the zone. They are going to it. They always go to it.', gesture: 'watch_kites' },
      { when: { done: 'main_04_bones' }, say: 'Still alive. Still got both legs. Good start.', gesture: 'watch_kites' },
      { say: 'Nobody climbs up here unless they want something.', gesture: 'watch_kites' },
    ],
    again: 'Well?',
    topics: [
      {
        id: 'ride', text: 'What is it like, riding one?',
        pages: [{ s: 'ysolde', t: ['Like standing on a storm that has decided to like you. For a while.'], gesture: 'recall_singer' }, ['It sings the whole time. Through your feet. One long note. You never stop hearing it.']],
      },
      {
        id: 'shells', when: { done: 'side_kite_eggs' }, text: 'How do you tell them apart?',
        pages: [['The one with the dark crown came from the Skull. The pale one, the ribs.'], ['The mother turns all four, twice a day. She knows. I just like counting.']],
      },
      {
        id: 'kites', text: 'Why live with the kites?',
        pages: [{ s: 'ysolde', t: ['Kites eat the dead. They do not lie, and they do not visit. Ideal neighbours.'], gesture: 'watch_kites' }],
      },
    ],
    barks: [{ lines: ['Hsst. Off.', 'Good bird.', 'Wind is turning.', 'Do not touch the eggs.'] }],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'jun',
    greet: [
      { when: { done: 'side_cutters', flag: 'sleeper_defeated' }, say: 'Bram still lays out three cups. Suni puts the little white flowers in Ilo’s.', gesture: 'sort_salt' },
      { when: { done: 'side_cutters' }, say: 'Bram and Suni came back to the pans. I put Ilo’s tally by the lamp so they can see where to start.', gesture: 'count_strikes' },
      { when: AFTER, say: 'Clear sky three days running. My cutters do not know what to do with themselves.', gesture: 'check_sky' },
      { when: { done: 'main_06_third_voice' }, say: 'Seven, eight. Strike. Oh. You. The spire still sings. The lightning goes to it like dogs to a door.', gesture: 'count_strikes' },
      { say: 'Six, seven. Strike. Stand still while I count.', gesture: 'count_strikes' },
    ],
    again: 'Four, five...',
    topics: [
      {
        id: 'count', text: 'Why do you count?',
        pages: [{ s: 'jun', t: ['Flash, then crack. Count between. Under three, the next one is yours. Lie flat.'], gesture: 'count_strikes' }, { s: 'jun', t: ['My father counted. His father counted. The ones who did not count are under the salt.'], gesture: 'check_sky' }],
      },
    ],
    barks: [{ lines: ['One, two, three...', 'Strike.', 'Cut, stack, count.', 'Flat! Flat!'] }],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'kesh',
    greet: [
      { when: { done: 'side_hole_in_flag', flag: 'sleeper_defeated' }, say: 'A family came down the rim when the dust settled. They saw the plain cloth and knew they could stop.', gesture: 'check_banner_rim' },
      { when: { done: 'side_hole_in_flag' }, say: 'My brother wanted a place to leave the road. See that plain cloth? It means there’s room by the fire.', gesture: 'fold_banner' },
      { when: { flag: 'banner_burned' }, say: 'I can see the rim from here. No flag. I look at it every morning.', gesture: 'check_banner_rim' },
      { when: { done: 'main_07_hollow_banner' }, say: 'Rusk is down. The gate is open. I keep waiting for it to feel like something.', gesture: 'fold_banner' },
      { say: 'Hands where I can see them.', gesture: 'check_hands' },
    ],
    again: 'What?',
    topics: [
      {
        id: 'hem', when: { done: 'side_hole_in_flag' }, text: 'Who sewed the hem?',
        pages: [['He did. Long before we rode for Rusk. I cut the cloth out of his pack.'], ['That crooked stitch at the bottom. He always pulled the last one too tight.']],
      },
      {
        id: 'hole', text: 'Why cut the hole out of the flag?',
        pages: [{ s: 'kesh', t: ['The Banner cut the middle out when the spires went quiet. Nothing left worth flying for, Rusk said.'], gesture: 'fold_banner' }, { s: 'kesh', t: ['I cut out the rest. Same reason.'], gesture: 'check_banner_rim' }],
      },
    ],
    barks: [{ lines: ['Watch the rim.', 'Glint. Down.', 'Nobody followed you?'] }],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'pilgrim',
    greet: [
      { when: { done:'side_vigil', flag:'sleeper_defeated' }, say: 'One bell is enough now. We can sit here and hear it all the way to the end.', gesture: 'cup_ear' },
      { when: AFTER, say: 'The stones are leaning again. All of them. Toward where it lies now.', gesture: 'show_stones' },
      { when: WALKS, say: 'The stones are standing straight.', gesture: 'show_stones' },
      { when: { done: 'side_vigil' }, say: 'You heard it too. I am glad. It is lonely, being the only one.', gesture: 'cup_ear' },
      { say: 'Shh. Listen.', gesture: 'hush' },
    ],
    again: 'Listen.',
    topics: [
      {
        id: 'stakes', text: 'Do you remember the surveyor?', when: { done: 'found_survey' },
        pages: [{s:'pilgrim', t:() => G.story?.has('sleeper_defeated') ?
          'He put a stake beside my mat. The mat’s over there now. The stake’s still here.' :
          'He came back with a longer rope every spring. In the end he left them here. I use them to tie down the tent.', gesture:'show_stones'}],
      },
      {
        id: 'stones', text: 'Why do the stones lean?',
        pages: [{ s: 'pilgrim', t: ['Someone set them leaning toward the mountain, long ago. So they would know if it moved.'], gesture: 'show_stones' }, { s: 'pilgrim', t: () => G.story?.has('sleeper_awake') ? 'I watched the first one shift. Grains of sand fell out of a crack and rolled up the hill.' : 'It has not moved. It breathes. That is a different thing. I hope.', gesture: 'hush' }],
      },
    ],
    barks: [{ lines: ['Shh.', 'Do you hear it?', 'Once a year, my mother said.'] }],
  },
  // -------------------------------------------------------------------------------------------
  {
    npc: 'board',
    greet: [
      { when: AFTER, say: 'Nailed notices, fewer than last month. The clerk is whistling.' },
      { say: 'Nailed notices, most of them old. A clerk sits under the awning with a ledger and a bag of marks.' },
    ],
    again: 'The clerk turns a page.',
    topics: [{ id: 'panel', text: 'Read every notice.', tag: 'bounty', effects: [{ do: 'ui', panel: 'bounties' }], close: true }],
    barks: [{ lines: ['Bounties paid on proof.', 'New notices at noon.'] }],
  },
];
