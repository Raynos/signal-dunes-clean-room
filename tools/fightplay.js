// Plays a fight on foot the way a melee player would, to see whether it can be survived: the
// small ones first, then the boss, skills as they come up, riders whipped off their camels. Inject tools/survive.js first, so it
// dodges and drinks instead of cheating; without it this driver takes every hit.
// Set before injecting:
//   window.__fightGoal = () => true when the fight is won
//   window.__fightFocus = 'Captain Rusk'  (optional) go for this one; only fight others that come within 7 m
//   window.__fightReturn = () => put the player back in the fight (stand-in for the run back after a death)
// Read __fight.log, __fight.done (seconds, or null) and __fight.status().
(()=>{var F=window.__fight={log:[],n:0,t0:0,done:null,lost:0,sk:0};var I=G.input;
function big(a){return a.rank==='boss'||a.rank==='elite'}
function target(){var p=G.motor.pos,b=null,bs=1e9;G.actors.list.forEach(function(a){if(window.__fightFocus&&a.name!==window.__fightFocus&&Math.hypot(a.pos.x-p.x,a.pos.z-p.z)>7)return;
 if(a.faction!=='hostile'||a.dead||a.hp<=0||a.targetable===false||Math.abs(a.pos.y-p.y)>9)return;
 var d=Math.hypot(a.pos.x-p.x,a.pos.z-p.z);if(d>(big(a)?90:16))return;var sc=d+(big(a)?22:0);if(sc<bs){bs=sc;b=a}});return b}
F.status=function(){var t=F.tg;return (F.done!==null?'WON '+F.done+'s ':'')+(t?t.name+' '+Math.round(100*t.hp/t.maxHp)+'%':'no target')+' hp '+Math.round(G.rpg.hp)+'/'+G.rpg.maxHp+' sips left '+G.rpg.waterskin.charges+' L'+G.rpg.level};
F.iv=setInterval(function(){F.n++;var p=G.motor.pos;
 if(F.done===null&&F.t0&&window.__fightGoal&&window.__fightGoal()){F.done=Math.round(G.time.real-F.t0);F.log.push(F.done+'s won')}
 if(F.sk>0&&--F.sk===0){I.virtualPress('skill1',false);I.virtualPress('skill2',false);I.virtualPress('skill3',false)}
 if(window.__sv&&window.__sv.tick())return;
 var t=F.tg=target();
 if(!t||G.rpg.hp<=0){I.virtualMove(0,0);I.virtualPress('attack',false);
  if(F.done===null&&G.rpg.hp>0&&++F.lost>30&&window.__fightReturn){F.lost=0;window.__fightReturn();F.log.push(Math.round(G.time.real-F.t0)+'s back to the fight')}return}
 F.lost=0;if(!F.t0)F.t0=G.time.real;
 if(G.combat.stance!=='melee')G.combat.setStance('melee');
 var dx=t.pos.x-p.x,dz=t.pos.z-p.z,d=Math.hypot(dx,dz);G.cam.yaw=Math.atan2(-dx,-dz);
 // a rider is whipped out of the saddle, not chased on foot
 if(t.mounted){G.cam.pitch=Math.atan2((t.pos.y+2.2)-(p.y+1.6),d);I.virtualPress('attack',false);I.virtualMove(0,d>9?1:0);I.virtualPress('alt',d<13&&F.n%5<2);F.wh=1;return}
 if(F.wh){F.wh=0;I.virtualPress('alt',false)}
 if(d>2.1+(t.radius||0.5)){I.virtualMove(0,1);I.virtualPress('attack',false);return}
 I.virtualMove(0,0);I.virtualPress('attack',F.n%3!==0);
 if(F.n%22===7){I.virtualPress('skill'+(1+(F.n/22|0)%3),true);F.sk=2}
},100);return 1})()
