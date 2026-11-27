// Autoplay bot for look runs. Inject with shot.sh:  AUTO="$(grep -v '^//' tools/autoplay.js)"; ./shot.sh - "$AUTO" 60 a1 "1" 0 ...
// It follows the main quest only: side quests and world events it picks up are ignored.
// Set window.__start = "<step id>" first to jump to a quest step. Reads window.__auto.log for the tracker history.
// It fights hostiles within 34 m, advances dialogue (new choices first, then farewell), taps prompts, fires the whip
// at grapple candidates, whip-climbs stage to stage on 'Climb' steps, walks to a waypoint within 45 m and calls
// G.cheat.toObjective() for anything farther.
// A step with no progress for 150 s is skipped with G.quests.advance and logged as SKIP (slides, rides, hooks).
// It shoots the paper kites with the bow (posts it hits like any hostile). It cannot do slides or rides.
(()=>{var A=window.__auto={log:[],last:'',idle:0,tick:0,tp:0};if(window.__start)G.cheat.jump(window.__start);
function mainQ(){var t=G.quests.getTracker();for(var i=0;i<t.length;i++)if(t[i].kind==='main')return t[i];return t[0]}
function mainW(){var w=G.quests.getWaypoints();for(var i=0;i<w.length;i++)if(w[i].kind==='main')return w[i];return w[0]}
function key(c){dispatchEvent(new KeyboardEvent('keydown',{code:c}))}
function near(){var p=G.motor.pos,b=null,bd=1e9;G.actors.list.forEach(function(a){if(a.faction==='hostile'&&!a.dead&&a.hp>0&&a.targetable!==false&&Math.abs(a.pos.y-p.y)<6){var d=Math.hypot(a.pos.x-p.x,a.pos.z-p.z);if(d<bd){bd=d;b=a}}});var q=mainQ(),o=q&&(q.objectives||[]).filter(function(x){return !x.done})[0];return bd<(o&&/^(Speak|Talk|Mount|Climb|Hook|Plant|Ride|Set|Light|Enter|Open|Use|Read|Pull|Raise|Place|Claim|Unlock|Strike|Descend|Go to|Whip-climb)/.test(o.text)?9:34)?b:null}
A.iv=setInterval(function(){A.tick++;var I=G.input,p=G.motor.pos;
 var tr=[mainQ()].filter(Boolean).map(function(t){return t.title+':'+(t.lines||t.objectives||[]).map(function(o){return (o.text||o)+(o.need>1?' '+o.have+'/'+o.need:'')}).join('/')}).join(' ; ');
 A.stall=(A.stall||0)+1;if(A.stall>1250){A.stall=0;var q0=mainQ();if(q0){A.log.push('SKIP '+q0.stepTitle);G.quests.advance(q0.questId)}}
 if(tr!==A.last){A.stall=0;A.last=tr;A.log.push('['+Math.round(G.time.real)+'s L'+G.rpg.level+'] '+tr.slice(0,110))}
 if(G.rpg.hp<G.rpg.maxHp*0.5)G.rpg.heal(9999);
 I.virtualPress('interact',false);
 var sc=G.ui&&G.ui.screens;if(sc&&sc.cur&&sc.cur!=='dialog'&&sc.cur!=='title'&&sc.cur!=='death'){sc.close();return}
 if(G.dialog&&G.dialog.isOpen){I.virtualMove(0,0);I.virtualPress('attack',false);var cs=document.querySelectorAll('.choice');if(cs.length>1){var seen=A.seen||(A.seen={});var pick=null;for(var i=0;i<cs.length;i++){var k=cs[i].textContent;if(!/Farewell|Goodbye|Leave|Not now|Later/i.test(k)&&!seen[k]){pick=cs[i];break}}if(!pick)pick=cs[cs.length-1];if(A.tick%3===0){seen[pick.textContent]=1;pick.click()}}else key('Space');return}
 var k=null,kq=false;G.quests.getTracker().forEach(function(t){(t.objectives||[]).forEach(function(o){if(/kite/.test(o.text)&&!o.done)kq=true})});
 if(kq)G.actors.list.forEach(function(a){if(a.name==='Paper Kite'&&a.targetable)k=a});
 if(k){A.idle=0;var kx=k.pos.x-p.x,kz=k.pos.z-p.z,kd=Math.hypot(kx,kz);G.cam.yaw=Math.atan2(-kx,-kz);
  if(kd>24){I.virtualMove(0,1);return}
  I.virtualMove(0,0);if(G.combat.stance!=='ranged')G.combat.setStance('ranged');
  G.cam.pitch=Math.atan2(k.pos.y+0.45-(p.y+1.6),kd);A.kt=(A.kt||0)+1;I.virtualPress('attack',A.kt%12<9);return}
 if(A.kt){A.kt=0;G.combat.setStance('melee');G.cam.snap(G.cam.yaw,0.3)}
 var t=near();
 if(t){A.idle=0;var dx=t.pos.x-p.x,dz=t.pos.z-p.z,d=Math.hypot(dx,dz);G.cam.yaw=Math.atan2(-dx,-dz);
  if(d>2.0+(t.radius||0.5)){I.virtualMove(0,1);I.virtualPress('attack',false);if((A.fs=(A.fs||0)+1)>80){A.fs=0;A.tp++;G.cheat.toObjective()}}else{A.fs=0;I.virtualMove(0,0);I.virtualPress('attack',A.tick%3!==0)}return}
 I.virtualMove(0,0);I.virtualPress('attack',false);
 var n=G.interact.nearest&&(typeof G.interact.nearest==='function'?G.interact.nearest():G.interact.nearest);
 A.idle++;I.virtualPress('alt',false);
 if(/limb/.test(tr)){var w=mainW(),g=null,gs=1e9;G.grapplePoints.list.forEach(function(q){var dy=q.pos.y-p.y;if(dy<1.5||dy>33)return;var d=Math.hypot(q.pos.x-p.x,q.pos.z-p.z);if(d>13)return;var sc=dy+d*0.5+(q.kind==='stage'?0:6);if(sc<gs){gs=sc;g=q}});
  if(g){var gx=g.pos.x-p.x,gz=g.pos.z-p.z;G.cam.yaw=Math.atan2(-gx,-gz);G.cam.pitch=Math.min(1.25,Math.atan2(g.pos.y-p.y-1.4,Math.hypot(gx,gz)));I.virtualPress('alt',!!G.combat.grappleCandidate&&A.idle%4<2);return}
  if(w&&w.y!==undefined&&p.y>w.y-4){G.cam.yaw=Math.atan2(-(w.x-p.x),-(w.z-p.z));I.virtualMove(0,1);return}
  if(w&&A.idle%25===8){var s1=null,sd=1e9;G.grapplePoints.list.forEach(function(q){if(q.kind!=='stage'||!/_1$/.test(q.src))return;var d=Math.hypot(q.pos.x-w.x,q.pos.z-w.z);if(d<sd){sd=d;s1=q}});if(s1&&sd<90){var rm=null,rd=1e9;G.grapplePoints.list.forEach(function(q){if(!q.massif)return;var d=Math.hypot(q.pos.x-s1.pos.x,q.pos.z-s1.pos.z);if(d<rd){rd=d;rm=q}});var ox=s1.pos.x-rm.pos.x,oz=s1.pos.z-rm.pos.z,ol=Math.hypot(ox,oz)||1;var tx=s1.pos.x+ox/ol*7,tz=s1.pos.z+oz/ol*7;A.tp++;G.motor.teleport(tx,G.terrain.heightAt(tx,tz),tz,0);return}}}
if(G.combat.grappleCandidate&&G.motor.state==='ground'&&A.idle%8===5){I.virtualPress('alt',true);return}if(A.idle%25===12)G.cam.snap(G.cam.yaw+0.9,0.55);
 if(A.idle%5===1&&(n||document.querySelector('.w-prompt'))){I.virtualPress('interact',true);return}
 var wq=mainW();if(wq){var wd=Math.hypot(wq.x-p.x,wq.z-p.z);if(wd<45&&wd>2.5&&(wq.y===undefined||wq.y===null||Math.abs(wq.y-p.y)<8)&&(A.walk=(A.walk||0)+1)<160){G.cam.yaw=Math.atan2(-(wq.x-p.x),-(wq.z-p.z));I.virtualMove(0,1);return}}
 if(A.idle%25===8){A.tp++;A.walk=0;G.cheat.toObjective()}
},120);return 1})()
