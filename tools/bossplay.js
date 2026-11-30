// Plays the Uzur-Tor fight like a bow player, to time it: shoots whichever core is open from a spot where
// it can see it, then climbs and drives the heart. Running to the spot is replaced by a teleport (the fight,
// not the footwork, is what it measures); it heals itself below 35% and counts those in __boss.heals.
// Inject after G.cheat.jump('legs'):  BP="$(grep -v '^//' tools/bossplay.js)"; ./shot.sh - "$BP" 55 ...
// Read window.__boss.log for phase and core-break times.
// Inject tools/survive.js first to play it without cheat heals (see __sv.stats for sips and deaths).
(()=>{var B=window.__boss={ray:{origin:{x:0,y:0,z:0},dir:{x:0,y:0,z:0}},log:[],n:0,heals:0,t0:0,ph:0,rng:0,mel:0,done:null,broken:[]};
var u=G.uzur,I=G.input;
import('/src/rpg/items.ts').then(function(m){var it=m.ITEMS[G.rpg.inventory.equipped.whip];B.R=(it&&it.weapon&&it.weapon.grappleRange)||14});
G.events.on('combat:hit',function(e){if(e.target&&/Core/.test(e.target.name||'')){if(e.kind==='melee'||e.kind==='whip')B.mel+=e.amount;else B.rng+=e.amount}});
G.events.on('boss:core',function(e){if(e.broken)B.log.push(Math.round(G.time.real-B.t0)+'s broke '+e.id)});
B.iv=setInterval(function(){B.n++;var p=G.motor.pos;
 if(u.state!=='fight'&&u.state!=='heart'){I.virtualPress('attack',false);I.virtualPress('alt',false);I.virtualMove(0,0);if(B.t0&&!B.done&&(u.state==='collapse'||u.state==='dead')){B.done=Math.round(G.time.real-B.t0)+'s';B.log.push(B.done+' '+u.state)}return}
 if(!B.t0){B.t0=G.time.real}
 if(u.phase!==B.ph){B.ph=u.phase;B.log.push(Math.round(G.time.real-B.t0)+'s phase '+u.phase+' L'+G.rpg.level)}
 if(!window.__sv&&G.rpg.hp<G.rpg.maxHp*0.35){G.rpg.heal(9999);B.heals++}
 // with tools/survive.js injected first it plays to live: dodges, drinks, and cuts down the Torspawn that reach it
 if(window.__sv&&u.phase<3){if(window.__sv.tick()){B.nav=Math.min(B.nav||0,10);return}
  var ad=null,adD=7.5;G.actors.list.forEach(function(a){if(a.faction!=='hostile'||a.dead||a.hp<=0||a.targetable===false||/Core|Uzur/.test(a.name||''))return;var d=Math.hypot(a.pos.x-p.x,a.pos.z-p.z);if(d<adD&&Math.abs(a.pos.y-p.y)<5){adD=d;ad=a}});
  if(ad){B.nav=Math.min(B.nav||0,10);if(G.combat.stance!=='melee')G.combat.setStance('melee');G.cam.yaw=Math.atan2(-(ad.pos.x-p.x),-(ad.pos.z-p.z));G.cam.pitch=-0.1;
   if(adD>2.1+(ad.radius||0.6)){I.virtualMove(0,1);I.virtualPress('attack',false)}else{I.virtualMove(0,0);I.virtualPress('attack',B.n%3!==0)}return}}
 if(u.phase>=3){ // climb and drive the heart
  // at its foot the rockfall still comes down: dodge and drink there, as below (not up on its back)
  if(window.__sv&&G.motor.grounded&&p.y<G.terrain.heightAt(p.x,p.z)+1.5&&window.__sv.tick()){I.virtualPress('alt',false);I.virtualPress('interact',false);return}
  I.virtualPress('attack',false);if(G.combat.stance==='ranged')G.combat.setStance('melee');
  var cr=u.crown,reach=u.crownReachable(),dcx=cr.x-p.x,dcz=cr.z-p.z,dc=Math.hypot(dcx,dcz);
  if(reach){I.virtualPress('alt',false);I.virtualMove(0,0);I.virtualPress('interact',B.n%4<2);return}
  I.virtualPress('interact',false);
  if(p.y>cr.y-4&&dc<40&&G.motor.grounded){G.cam.yaw=Math.atan2(-dcx,-dcz);G.cam.pitch=-0.3;I.virtualPress('alt',false);I.virtualMove(0,1);return}
  // route: shortest chain of whip points from here to the crown (what a player reads off the body)
  var N=[],best=null,lowest=null,R=B.R||14;
  G.grapplePoints.list.forEach(function(g){if(g.kind==='boss'&&g.enabled)N.push(g)});
  var hop=function(ax,ay,az,g){var dy=g.pos.y-ay;return dy>=1.5&&dy<=30&&Math.hypot(g.pos.x-ax,g.pos.z-az)<=R-1};
  var dist=N.map(function(g){return Math.hypot(g.pos.x-cr.x,g.pos.y-cr.y,g.pos.z-cr.z)<9?0:1e9});
  for(var it=0;it<N.length;it++){var ch=false;for(var a=0;a<N.length;a++)for(var b=0;b<N.length;b++){if(dist[b]+1<dist[a]&&hop(N[a].pos.x,N[a].pos.y-1,N[a].pos.z,N[b])){dist[a]=dist[b]+1;ch=true}}if(!ch)break}
  var bd=1e9;for(var a2=0;a2<N.length;a2++){if(dist[a2]<bd&&hop(p.x,p.y,p.z,N[a2])){bd=dist[a2];best=N[a2]}
   var gy=G.terrain.heightAt(N[a2].pos.x,N[a2].pos.z);if(dist[a2]<1e9&&N[a2].pos.y-gy<26&&(!lowest||dist[a2]<lowest.d)){lowest={pos:N[a2].pos,d:dist[a2]}}}
  B.route=bd<1e9?bd:(lowest?'foot '+lowest.d:'none');
  if(!best){I.virtualMove(0,0);B.idle=(B.idle||0)+1;
   // a player runs to the foot of it: stand in for the run (navigation is not what is measured)
   if(lowest&&B.idle>25&&G.motor.grounded&&u.move==='kneel'){B.idle=0;var ox=lowest.pos.x-u.root.x,oz=lowest.pos.z-u.root.z,ol=Math.hypot(ox,oz)||1;var tx=lowest.pos.x+ox/ol*9,tz=lowest.pos.z+oz/ol*9;G.motor.teleport(tx,G.terrain.heightAt(tx,tz),tz,0);B.log.push(Math.round(G.time.real-B.t0)+'s to foot')}
   return}
  B.idle=0;I.virtualMove(0,0);var dx=best.pos.x-p.x,dz=best.pos.z-p.z,d=Math.hypot(dx,dz);
  G.cam.yaw=Math.atan2(-dx,-dz);G.cam.pitch=Math.min(1.25,Math.atan2(best.pos.y-p.y-1.4,d));
  I.virtualPress('alt',!!G.combat.grappleCandidate&&(B.n%4<2));return}
 // phases 1-2: break cores
 var c=null;for(var i=0;i<u.cores.length;i++){var k=u.cores[i];if(k.hp>0&&!k.dead&&k.targetable!==false&&k.exposed!==false){c=k;break}}
 if(!c){I.virtualPress('attack',false);I.virtualMove(0,0);return}
 var ctr=c.center||c.pos,dx2=ctr.x-p.x,dz2=ctr.z-p.z,d2=Math.hypot(dx2,dz2);
 var bx=c.pos.x-p.x,bz=c.pos.z-p.z,bd=Math.hypot(bx,bz),r=(c.radius||3);
 var melee=false;
 if(melee){B.nav=0;if(G.combat.stance!=='melee')G.combat.setStance('melee');G.cam.yaw=Math.atan2(-bx,-bz);I.virtualMove(0,0);I.virtualPress('attack',B.n%3!==0);return}
 // a player runs round it until the core shows: stand in for the run (navigation is not what is measured)
 B.nav=(B.nav||0)+1;
 if(window.__sv&&B.see&&B.n%10===0){var ey=p.y+1.6,vx=ctr.x-p.x,vy=ctr.y-ey,vz=ctr.z-p.z,vl=Math.hypot(vx,vy,vz);
  B.ray.origin.x=p.x;B.ray.origin.y=ey;B.ray.origin.z=p.z;B.ray.dir.x=vx/vl;B.ray.dir.y=vy/vl;B.ray.dir.z=vz/vl;
  var vh=G.physics.castRay(B.ray,vl,true,undefined,undefined,undefined,undefined,function(col){return u.plateOf.has(col.handle)});
  B.blind=(vh&&vl-vh.timeOfImpact>=1.5)?(B.blind||0)+1:0;if(B.blind>=3){B.see=false;B.blind=0;B.nav=26}}
 if((!window.__sv&&B.nav>60)||(B.nav>20&&d2>60)||(B.nav>25&&!B.see)){B.nav=0;B.see=false;var best2=null;
  for(var k2=0;k2<16&&!best2;k2++){var a2=k2/16*Math.PI*2+B.n,ox2=ctr.x+Math.cos(a2)*36,oz2=ctr.z+Math.sin(a2)*36;
   if(Math.abs(ox2)>240||Math.abs(oz2)>240)continue;var oy2=G.terrain.heightAt(ox2,oz2)+1.6;
   var ddx=ctr.x-ox2,ddy=ctr.y-oy2,ddz=ctr.z-oz2,ll=Math.hypot(ddx,ddy,ddz);
   B.ray.origin.x=ox2;B.ray.origin.y=oy2;B.ray.origin.z=oz2;B.ray.dir.x=ddx/ll;B.ray.dir.y=ddy/ll;B.ray.dir.z=ddz/ll;
   var hh=G.physics.castRay(B.ray,ll,true,undefined,undefined,undefined,undefined,function(col){return u.plateOf.has(col.handle)});
   if(!hh||ll-hh.timeOfImpact<1.5)best2=[ox2,oz2]}
  if(best2){B.see=true;G.motor.teleport(best2[0],G.terrain.heightAt(best2[0],best2[1])+0.3,best2[1],0)}return}
 // in bow range: shoot it; close in while drawing if far
 if(G.combat.stance!=='ranged')G.combat.setStance('ranged');
 G.cam.yaw=Math.atan2(-dx2,-dz2);G.cam.pitch=Math.atan2(ctr.y-(p.y+1.6),d2);
 I.virtualMove(0,d2>40?1:0);I.virtualPress('attack',B.n%10<8);
},100);return 1})()
