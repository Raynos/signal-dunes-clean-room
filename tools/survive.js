// Survival layer for the fight drivers: what a careful player does instead of a cheat heal.
// It steps or dashes out of ground warnings, dashes through enemy swings as they land, drinks the
// waterskin below half health, and counts sips, dodges, hits and deaths. Inject BEFORE a driver:
//   SV="$(grep -v '^//' tools/survive.js)"; ./shot.sh - "$SV" 0 - "$DRIVER" ...
// A driver calls  __sv.tick()  first each tick and leaves the controls alone when it returns true.
// Read __sv.stats ({sips, dashes, walked, hits, taken, deaths, t}) and __sv.log.
(()=>{var S=window.__sv={tele:[],seen:{},log:[],stats:{sips:0,dashes:0,walked:0,hits:0,taken:0,deaths:0},n:0,hold:0,sipT:0};
var I=G.input,E=G.events;
E.on('fx:telegraph',function(e){if(e.hostile===false)return;S.tele.push({s:e.shape,x:e.x,z:e.z,r:e.r,yaw:e.yaw||0,arc:e.arc||0,w:e.w||0,t0:G.time.now,dur:e.dur})});
E.on('combat:hit',function(e){if(e.target===G.player){S.stats.hits++;S.stats.taken+=Math.round(e.amount)}});
E.on('player:died',function(){S.stats.deaths++;S.log.push(Math.round(G.time.real)+'s died')});
// how far inside a warning the point is (metres to its edge, >0 = inside), and the way out
function inside(t,px,pz){var dx=px-t.x,dz=pz-t.z,d=Math.hypot(dx,dz)||1e-3;
 if(t.s==='circle')return {in:t.r-d,ox:dx/d,oz:dz/d};
 var fx=-Math.sin(t.yaw),fz=-Math.cos(t.yaw),al=dx*fx+dz*fz,ac=dx*fz-dz*fx; // along / across the warning's facing
 if(t.s==='line'){var hw=(t.w||2)/2;if(al<-0.5||al>t.r)return {in:-1};var sgn=ac>=0?1:-1;return {in:hw-Math.abs(ac),ox:fz*sgn,oz:-fx*sgn}}
 var ang=Math.atan2(Math.abs(ac),al);if(d>t.r||ang>t.arc/2)return {in:-1};
 var side=(t.arc/2-ang)*d,out=t.r-d,sg=ac>=0?1:-1;return side<out?{in:side,ox:fz*sg,oz:-fx*sg}:{in:out,ox:dx/d,oz:dz/d}}
function stick(wx,wz){var y=G.cam.yaw,fx=-Math.sin(y),fz=-Math.cos(y),rx=Math.cos(y),rz=-Math.sin(y);I.virtualMove(wx*rx+wz*rz,wx*fx+wz*fz)}
S.tick=function(){S.n++;var m=G.motor,p=m.pos,now=G.time.now,rp=G.rpg;
 if(S.hold>0){S.hold--;if(S.hold===0)I.virtualPress('dash',false)}
 if(rp.hp<=0){I.virtualMove(0,0);I.virtualPress('attack',false);return true}
 // drink: tap, then leave it alone for the length of a sip
 if(S.sipT>0)S.sipT--;
 if(S.sipT===8)I.virtualPress('heal',false);
 if(S.ch!==undefined&&rp.waterskin.charges<S.ch)S.stats.sips+=S.ch-rp.waterskin.charges;S.ch=rp.waterskin.charges;
 if(rp.hp<rp.maxHp*0.5&&rp.waterskin.charges>0&&S.sipT<=0){I.virtualPress('heal',true);S.sipT=10}
 // ground warnings
 var worst=null;
 for(var i=S.tele.length-1;i>=0;i--){var t=S.tele[i],rem=t.dur-(now-t.t0);if(rem<-0.15){S.tele.splice(i,1);continue}
  if(t.s==='circle'&&t.r>=15)continue;var q=inside(t,p.x,p.z);if(q.in<=-0.4)continue;q.rem=rem;q.need=(q.in+1.2)/5.5; // seconds to walk clear at a run
  if(!worst||rem<worst.rem)worst=q}
 if(worst){var busy=!!G.combat.acting;
  // room to walk out and not stuck in a swing: walk, and stop attacking. Otherwise roll out now.
  if(worst.rem>worst.need+0.35&&!(busy&&worst.rem<0.75)){I.virtualPress('attack',false);stick(worst.ox,worst.oz);S.stats.walked++;return true}
  I.virtualPress('attack',false);stick(worst.ox,worst.oz);
  if(S.hold<=0&&m.state==='ground'){I.virtualPress('dash',true);S.hold=2;S.stats.dashes++}
  return true}
 // sound rings and shockwaves rolling out from a boss: jump them as they arrive (0.6 s in the air)
 var cn=G.dungeon&&G.dungeon.cantor,HF=[cn&&cn.hazards,G.uzur&&G.uzur.hazards],eta=9;
 for(var h1=0;h1<HF.length;h1++){var hl=HF[h1]&&HF[h1].list;if(!hl)continue;for(var h2=0;h2<hl.length;h2++){var hz=hl[h2];if(hz.shape!=='ring'||!hz.jumpable||hz.reverse||hz.hit)continue;
  var kk=hz.life>0?Math.min(1,Math.max(0,(hz.t-hz.delay)/hz.life)):1,R=hz.r0+(hz.r-hz.r0)*kk,sp=hz.life>0?(hz.r-hz.r0)/hz.life:1,gap=Math.hypot(p.x-hz.x,p.z-hz.z)-R;
  if(gap>-1.2)eta=Math.min(eta,Math.max(0,hz.delay-hz.t)+Math.max(0,gap-1.2)/sp)}}
 // the Cantor's hymn starts at its feet: go up as the wind-up ends, not when the ring is already here
 if(cn&&cn.atk&&cn.atk.id==='hymn_ring'&&cn.atkPh===1)eta=Math.min(eta,cn.windup(cn.atk)-cn.atkT+Math.max(0,Math.hypot(p.x-cn.pos.x,p.z-cn.pos.z)-2.7)/12);
 if(eta<0.2&&m.grounded&&!S.jump){I.virtualPress('jump',true);S.jump=3;S.stats.jumps=(S.stats.jumps||0)+1}
 if(S.jump>0&&--S.jump===0)I.virtualPress('jump',false);
 // swings: dash as the wind-up ends
 var L=G.actors.list;
 for(var j=0;j<L.length;j++){var a=L[j];if(a.faction!=='hostile'||!a.atk||a.atkPh!==1||!a.windupDur)continue;
  var dx=p.x-a.pos.x,dz=p.z-a.pos.z,d=Math.hypot(dx,dz);if(d>(a.atk.range||2.5)+(a.radius||0.5)+1.6)continue;
  var left=a.windupDur(a.atk)-a.atkT,key=a.id+':'+Math.round((now-a.atkT)*4);
  if(left<0.22&&!S.seen[key]&&S.hold<=0&&m.state==='ground'){S.seen[key]=1;
   // sideways past the swing, not straight back down its length
   stick(dz/(d||1),-dx/(d||1));I.virtualPress('dash',true);S.hold=2;S.stats.dashes++;return true}}
 return false};
return 1})()
