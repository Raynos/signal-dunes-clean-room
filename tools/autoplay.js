// Autoplay bot for look runs. Inject with shot.sh:  AUTO="$(cat tools/autoplay.js)"; ./shot.sh - "$AUTO" 60 a1 "1" 0 ...
// Set window.__start = "<step id>" first to jump to a quest step. Reads window.__auto.log for the tracker history.
// It fights hostiles within 34 m, advances dialogue (new choices first, then farewell), taps prompts, fires the whip
// at grapple candidates and calls G.cheat.toObjective() when idle. It cannot do practice targets, slides or rides.
(()=>{var A=window.__auto={log:[],last:'',idle:0,tick:0,tp:0};if(window.__start)G.cheat.jump(window.__start);
function key(c){dispatchEvent(new KeyboardEvent('keydown',{code:c}))}
function near(){var p=G.motor.pos,b=null,bd=1e9;G.actors.list.forEach(function(a){if(a.faction==='hostile'&&!a.dead&&a.hp>0&&a.targetable!==false){var d=Math.hypot(a.pos.x-p.x,a.pos.z-p.z);if(d<bd){bd=d;b=a}}});return bd<34?b:null}
A.iv=setInterval(function(){A.tick++;var I=G.input,p=G.motor.pos;
 var tr=G.quests.getTracker().map(function(t){return t.title+':'+(t.lines||t.objectives||[]).map(function(o){return o.text||o}).join('/')}).join(' ; ');
 if(tr!==A.last){A.last=tr;A.log.push('['+Math.round(G.time.real)+'s L'+G.rpg.level+'] '+tr.slice(0,110))}
 if(G.rpg.hp<G.rpg.maxHp*0.5)G.rpg.heal(9999);
 I.virtualPress('interact',false);
 if(G.dialog&&G.dialog.isOpen){I.virtualMove(0,0);I.virtualPress('attack',false);var cs=document.querySelectorAll('.choice');if(cs.length>1){var seen=A.seen||(A.seen={});var pick=null;for(var i=0;i<cs.length;i++){var k=cs[i].textContent;if(!/Farewell|Goodbye|Leave|Not now|Later/i.test(k)&&!seen[k]){pick=cs[i];seen[k]=1;break}}if(!pick)pick=cs[cs.length-1];if(A.tick%3===0)pick.click()}else key('Space');return}
 var t=near();
 if(t){A.idle=0;var dx=t.pos.x-p.x,dz=t.pos.z-p.z,d=Math.hypot(dx,dz);G.cam.yaw=Math.atan2(-dx,-dz);
  if(d>2.0+(t.radius||0.5)){I.virtualMove(0,1);I.virtualPress('attack',false)}else{I.virtualMove(0,0);I.virtualPress('attack',A.tick%3!==0)}return}
 I.virtualMove(0,0);I.virtualPress('attack',false);
 var n=G.interact.nearest&&(typeof G.interact.nearest==='function'?G.interact.nearest():G.interact.nearest);
 A.idle++;I.virtualPress('alt',false);if(G.combat.grappleCandidate&&G.motor.state==='ground'&&A.idle%8===5){I.virtualPress('alt',true);return}if(A.idle%25===12)G.cam.snap(G.cam.yaw+0.9,0.55);
 if(n&&A.idle%5===1){I.virtualPress('interact',true);return}
 if(A.idle%25===8){A.tp++;G.cheat.toObjective()}
},120);return 1})()
