import { expect, it } from 'vitest';
import { Vector3 } from 'three';
import { G } from '../src/core/g';
import { Events } from '../src/core/events';
import { Story } from '../src/quests/story';
import { QuestSystem } from '../src/quests/questSystem';
import { Rpg } from '../src/rpg/rpg';
import { Bounties } from '../src/quests/bounties';
import { ELITE_BOUNTIES, REPEAT_BOUNTIES, THREADS, BOUNTY_ROTATE_SECONDS } from '../src/quests/content/bounties';

it('pays nine named hunts once and all eight mastery clauses across two rotations, then restores every dye',()=>{
  G.events=new Events();
  G.story=new Story();
  G.quests=new QuestSystem();
  G.rpg=new Rpg();
  G.rpg.grantXp(300000);
  const pos=new Vector3(-3,3,8);
  G.motor={pos,yaw:0,state:'ground'} as typeof G.motor;
  const player={id:1,kind:'player',pos,name:'Courier',level:14};
  let seed=529,uid=100;
  const b=new Bounties(G.quests,()=>((seed=seed*16807%2147483647)/2147483647));
  const foe=(enemyId:string)=>({id:uid++,kind:'enemy',enemyId,name:enemyId,pos,level:14});
  const kill=(enemyId:string)=>G.events.emit('actor:died',{actor:foe(enemyId),killer:player,xp:0});
  expect(ELITE_BOUNTIES.length).toBe(9);
  for(const {id,rewards} of ELITE_BOUNTIES){
    expect(b.accept(id),id).toBe(true);
    kill(id);
    const gold=G.rpg.gold;
    expect(b.turnIn(id),id).toBe(true);
    expect(b.accept(id)).toBe(false);
    expect(b.turnIn(id)).toBe(false);
    expect(G.rpg.gold).toBe(gold+rewards.gold!);
  }
  expect(G.story.get('lash_knots')).toBeUndefined();
  expect(new Set(Object.values(THREADS)).size).toBe(8);
  expect(REPEAT_BOUNTIES.map(b=>b.id).sort()).toEqual(Object.keys(THREADS).sort());
  for(let pass=0;pass<2;pass++)for(const c of REPEAT_BOUNTIES){
    // Let the actual three-slot timer bring the next contract up.
    let turns=0;
    while(!b.offers.includes(c.id)&&turns++<80)b.update(BOUNTY_ROTATE_SECONDS);
    expect(b.offers,c.id).toContain(c.id);
    expect(new Set(b.offers).size).toBe(3);
    expect(b.accept(c.id),c.id).toBe(true);
    b.update(2-pass);
    const o=c.objective;
    const enemy=o.type==='kill'?String(o.target):c.drops![0].from[0];
    const target=foe(enemy);
    if(c.id==='r_banner'||c.id==='r_striders')G.events.emit('combat:evaded',{attacker:target});
    if(c.id==='r_bonepickers'||c.id==='r_torspawn')G.events.emit('player:grapple',{
      phase:c.id==='r_bonepickers'?'latch':'release',x:pos.x,y:pos.y,z:pos.z,
    });
    if(c.id==='r_skitterers'){
      G.motor={pos,ridingWake:true,state:'slide'} as typeof G.motor;
      G.wakes={list:[{id:7,cut:{kind:'shell'}}],sample:(_x:number,_z:number,out:object)=>Object.assign(out,{id:7,height:.32})};
      b.update(.1);
      G.motor={pos,state:'ground'} as typeof G.motor;
    }
    const weak=['r_rays','r_feathers','r_glass'].includes(c.id);
    G.events.emit('combat:hit',{attacker:player,target,amount:3,weak,crit:false,killed:false,
      x:pos.x,y:pos.y,z:pos.z,kind:weak?'arrow':'slash'});
    if(o.type==='kill')for(let n=0;n<(o.count??1);n++)kill(enemy);
    if(c.turnIn){
      for(let n=0;n<c.turnIn.count*2&&G.rpg.countItem(c.turnIn.item)<c.turnIn.count;n++)kill(enemy);
      expect(G.rpg.countItem(c.turnIn.item)).toBe(c.turnIn.count);
    }
    const gold=G.rpg.gold;
    expect(b.turnIn(c.id),c.id).toBe(true);
    expect(b.turnIn(c.id)).toBe(false);
    if(c.turnIn)expect(G.rpg.countItem(c.turnIn.item)).toBe(0);
    expect(G.rpg.gold).toBe(gold+(pass?0:c.rewards.gold!));
    expect(b.records[c.id].stamps,c.id).toBe(pass+1);
    expect(b.records[c.id].best).toBeCloseTo(2-pass+(c.id==='r_skitterers'?.1:0));
  }
  expect(G.story.get('lash_knots')).toBe(16);
  const written=JSON.parse(JSON.stringify(b.serialize()));
  b.reset();
  expect(b.records).toEqual({});
  b.deserialize(written);
  expect(b.records).toEqual(written.records);
  expect(Object.keys(b.records).length).toBe(8);
  b.dispose();
});
