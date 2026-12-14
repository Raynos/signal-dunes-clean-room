// Hold gear, stage and enemy seed constant. The player has a lock for
// aiming, with no potions, invulnerable cheats or positional corrections.
import { afterEach,beforeAll,expect,it } from 'vitest';
import { G } from '../src/core/g';
import { Story } from '../src/quests/story';
import { Camels } from '../src/mounts/camels';
import { addHuntGrips } from '../src/enemies/huntSites';
import { buildWorld } from './world';
import { Duel } from './duel';

let d:Duel;
beforeAll(buildWorld,120000);
afterEach(()=>{d?.close();G.story=undefined;G.camels=undefined;});

const kit=['scimitar_tulwar','garb_bonepicker','bow_kitewing','whip_ninebraid'];
const plans=[
  ['press',30],['lash',30],['panic',30],['early',30],['roll',30],
  ['cross',30],['cross',60],['cross',120],
  ['listen',30],['listen',60],['listen',120],
] as const;

it.each(plans)('a full fight at Red Gate with %s at %i Hz',(plan,hz)=>{
  d=new Duel(183,-5,11,kit,hz);
  G.story=new Story();
  G.camels=new Camels();
  addHuntGrips();
  const r=d.spawn({id:'captain_rusk',x:190,z:-2,yaw:Math.PI/2});
  d.combat.lockOn(r);
  let f=0,hit=0,opening=0,close=0,unseat=0,actions=0;
  const tells:Record<string,number>={},answers:Record<string,number>={},injuries:Record<string,number>={};
  // This route performs the same two gestures on a delay after each
  // accent. It cannot read the normalized windup to time its answer.
  let high=-10,low=-10,spills=0;
  const cues:Record<string,number>={};
  G.events.on('fx:spawn',e=>{
    if(e.kind==='rusk_snap'){high=G.time.now;cues.high=(cues.high??0)+1;}
    if(e.kind==='rusk_stamp'){low=G.time.now;cues.low=(cues.low??0)+1;}
    if(e.kind==='rusk_spent')spills++;
  });
  const end=150*hz;
  while(d.player.alive && r.alive && f++<end) {
    const dist=d.motor.pos.distanceTo(r.pos);
    r.aimPoint(d.aim);
    if(r.mounted)d.aim.y+=.72;
    let jump=false,slide=false,roll=false;
    let x=0,y=0;
    const wind=r.atkPh===1,active=r.atkPh===2,beat=r.atk?.id??'';
    if(wind&&r.atkT===0)tells[beat]=(tells[beat]??0)+1;
    // All but the first method take the same opening on the first pass.
    // The four close responses use the same approach and attack cadence.
    if(r.mounted&&plan!=='press'){
      if(d.combat.lashHint==='Unseat')d.tap('alt');
    } else {
      const read=plan==='roll'||plan==='cross'||plan==='early'||plan==='listen';
      const attack=!read || (!wind&&!active);
      y=dist>(read?2.75:2.2)&&attack?1:0;
      if(dist<3.4&&attack&&f%(hz/7.5)===0){d.tap('attack');actions++;}
      if(plan==='panic')roll=wind&&r.actT>.28;
      if(plan==='roll'&&wind){
        roll=r.actT>.92;
        if(r.actT>.52)y=-1;
      }
      if(plan==='listen'){
        const h=G.time.now-high,l=G.time.now-low;
        slide=h>=.21&&h<.53;
        jump=l>=.21&&l<.39;
        if(slide)y=1;
      }
      if(plan==='cross'||plan==='early'){
        if(beat==='rusk_heel' && wind && r.actT>.86)jump=true;
        // Early and late differ only in when the courier starts sliding.
        // Both hold through contact. On the level road an early slide stalls.
        const lowAt=plan==='early' ? .81 : .9;
        if(beat==='rusk_feint' && ((wind&&r.actT>lowAt)||active)){slide=true;y=1;}
        if(beat==='rusk_return' && ((wind && r.actT>.81)||(active&&r.atkT<=.21)))x=1;
      }
    }
    d.walk(x,y);
    d.hold('dash',roll);d.hold('slide',slide);d.hold('jump',jump);
    const loss=d.received;
    d.frame();
    if(loss<d.received){hit++;injuries[beat]=(injuries[beat]??0)+1;}
    if(!r.mounted&&!unseat)unseat=G.time.now;
    if(r.atkPh===3 && r.atkT===0 && r.bs.crossing){
      const answer=r.bs.crossing;
      answers[answer]=(answers[answer]??0)+1;
    }
    if(r.atkPh===3)opening++;
    if(!r.mounted&&dist<3.4)close++;
  }
  const report={plan,hz,duration:+G.time.now.toFixed(2),dealt:d.dealt,hp:d.player.hp,max:d.player.maxHp,enemy:r.hp,total:r.maxHp,hit,loss:d.received,unseat,actions,tells,answers,injuries,close,opening,cues,spills};
  if(process.env.DUEL_TRACE)console.log('GATE',JSON.stringify(report));
  expect(unseat>0).toBe(plan!=='press');
  if(plan==='cross'||plan==='roll'||plan==='listen'){
    expect(d.player.alive).toBe(true);
    expect(r.alive).toBe(false);
    expect(d.received).toBe(0);
    expect(cues.high).toBe(tells.rusk_feint);
    expect(cues.low).toBe(tells.rusk_heel);
    expect(spills).toBe((answers.slide??0)+(answers.leap??0));
    if(plan==='cross'||plan==='listen'){
      expect(answers.slide).toBeGreaterThanOrEqual(2);
      expect(answers.leap).toBeGreaterThanOrEqual(2);
      expect(G.time.now).toBeLessThan(38);
    }else{
      expect(answers).toEqual({});
      expect(G.time.now).toBeGreaterThan(38);
    }
  }else{
    expect(d.player.alive).toBe(false);
    expect(r.alive).toBe(true);
    if(plan==='early'){
      expect(answers.leap).toBeGreaterThan(0);
      expect(answers.slide).toBeUndefined();
      expect(injuries.rusk_feint).toBe(hit);
    }
  }
},120000);
