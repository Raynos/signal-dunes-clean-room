// The same released controls at the evacuation road, knee, chest and crown.
// Steering uses the camera as reference and the real head as the front axle.
import { angle,bearing,distance } from './desktop.mjs';

function heading(yaw){
  const f=Math.cos(yaw),l=Math.sin(yaw);
  return [f>.37?'KeyW':f<-.37&&'KeyS', l>.47?'KeyA':l<-.47&&'KeyD'].filter(Boolean);
}

export class Finale {
  stop='';
  contour=false;
  constructor(d){this.d=d;}
  async update(s){
    const d=this.d,w=s.wagon;
    if(w?.status==='moving'&&w.next&&s.singer==='riding'){
      if(s.singerHead.z< -36&&w.next.z> -20||w.seconds<9){
        const goal=s.singerHead.x< -60?{x:-53,z:-68}:w.centre;
        const desire=bearing(s.singerHead,goal);
        const yaw=angle(desire-s.cam);
        const key=Math.round(yaw*4/Math.PI)*Math.PI/4;
        await d.look(yaw-key,-.25-s.pitch,s.keys);
        await d.move(...heading(key),Math.abs(angle(desire-s.singerHeading))<.91&&'ShiftLeft');
        return false;
      }
      const update=this.stop!==w.next.name;
      if(update){
        this.stop=w.next.name;
        d.log('road',{name:this.stop,x:s.x,z:s.z,sim:s.now,left:w.seconds},true);
      }
      // After a wide pass the Singer can be riding parallel to the west
      // wall. Ease off first, enter the saddle obliquely and accelerate
      // only as the head rounds the point of rock at the left.
      const h=s.singerHead;
      if(w.seconds<29&&h.z>82&&h.x< -30&&h.x> -55)this.contour=true;
      if(this.contour&&h.z>56){
        const yaw=h.x> -56?2.94:h.x> -76?.96:.19;
        const gap=angle(yaw-s.cam);
        const key=Math.round(gap*4/Math.PI)*Math.PI/4;
        const fast=h.x< -62&&h.x> -77||h.x< -88;
        await d.look(gap-key,-.23-s.pitch,s.keys);
        await d.move(...heading(key),fast&&'ShiftLeft');
        return update;
      }
      if(this.contour&&h.x< -93&&h.z<59&&w.next.z>65){
        await d.look(angle(bearing(s,{x:-102,z:4})-s.cam),-.25-s.pitch,s.keys);
        await d.move('KeyW');
        return update;
      }
      const yaw=angle(bearing(s,w.next)-s.cam);
      const turn=angle(bearing(s.singerHead,w.next)-s.cam);
      await d.look(yaw,-.24-s.pitch,s.keys);
      await d.move(...(Math.abs(yaw)<.58?['KeyW']:heading(turn)));
      return update;
    }
    if(this.stop){
      d.log('wagon',{sim:s.now,wagon:w,x:s.x,z:s.z,hp:s.hp,water:s.water},true);
      await d.shot('wagon-'+w?.status);
      this.stop='';
    }
    const m=s.mountain;
    if(this.stand!==m.support){
      this.stand=m.support;
      if(this.stand){
        await d.release();
        d.log('land',{sim:s.now,x:s.x,y:s.y,z:s.z,id:this.stand,hp:s.hp,move:m.move},true);
        await d.shot('stand-'+this.stand);
        return true;
      }
    }
    if(s.step==='crown'||s.step==='chest'&&!m.support&&m.ledges.length)return this.climb(s);
    if(s.step==='legs'||s.step==='chest')return this.fight(s);
    await d.release();
    return false;
  }

  stand;
  arm;
  async climb(s){
    const d=this.d,m=s.mountain;
    const b=m.support||'';
    await d.pointer(null);
    if(s.prompt?.id==='sleeper_crown'){
      await d.move();
      if(d.ready('KeyF',1)){
        await d.shot('drive');
        await d.tap('KeyF',120);
      }
      return false;
    }
    if(b==='gap'){
      const centre=m.ledges.find(a=>a.id==='gap')?.centre;
      const walk=centre&&distance(s,centre)>1.1;
      await d.move(...(walk?heading(angle(bearing(s,centre)-s.cam)):[]));
      return false;
    }
    if(m.transferring||s.mode==='grapple'){await d.move();return false;}
    const next={rib:'cleft',cleft:'cheek',cheek:'brow',brow:'shoulder',elbow:'band',band:'shoulder',shoulder:'saddle',saddle:'gap'};
    if(!this.arm||b)this.arm=b?b.slice(-2):m.ledges.filter(a=>a.id.startsWith('elbow_'))
      .sort((a,b)=>distance(s,a.station)-distance(s,b.station))[0]?.id.slice(-2);
    const key=next[b.split('_')[0]]??'elbow';
    const id=key==='gap'?key:key+this.arm;
    const bed=s.step==='chest'?m.ledges.find(a=>a.id.startsWith('rib_')):m.ledges.find(a=>a.id===id);
    if(!bed){await d.move();return false;}
    if(s.singer==='riding'){
      const gap=distance(s,bed.station);
      const turn=angle(bearing(s.singerHead,bed.station)-s.cam);
      await d.look(angle(bearing(s,bed.station)-s.cam),-.14-s.pitch,s.keys);
      await d.move(...heading(turn));
      if(gap<24&&s.y-s.finale.ground<16&&d.ready('Space',2)){
        d.log('leap',{sim:s.now,x:s.x,y:s.y,z:s.z,hp:s.hp,target:bed.id,gap},true);
        await d.shot('leap-'+bed.id);
        await d.tap('Space',654);
      }
      return false;
    }
    if(s.stance==='ranged'&&d.ready('Digit1',.74)){await d.tap('Digit1',96);return false;}
    const aim=bed.grip,eye=s.aimOrigin;
    const yaw=angle(bearing(eye,aim)-s.cam);
    const pitch=Math.atan2(aim.y-eye.y,distance(eye,aim))-s.pitch;
    await d.look(yaw,pitch,s.keys);
    if(s.grip?.id==='uzur_'+bed.id&&d.ready('right',.62)&&Math.abs(yaw)<.23&&s.stance!=='ranged'){
      await d.move();
      d.log('cast',{sim:s.now,id:bed.id,hp:s.hp,from:b,move:m.move},true);
      await d.shot('cast-'+bed.id);
      await d.click('right',94);
      return false;
    }
    if(b||!s.grounded){await d.move();return false;}
    const station=bed.station,gap=distance(s,station);
    const a=angle(bearing(s,station)-s.cam);
    const danger=m.dangers.find(h=>h.shape==='circle'&&h.left>.56);
    if(danger&&d.ready('evade',1.42)){
      await d.move(...heading(a+.13));
      await d.tap('ShiftLeft',106);d.mark('evade');
    }else{
      await d.move(...(gap>2.35?heading(a):[]),gap>18&&Math.abs(a)<.68&&'ShiftLeft');
      if((m.dangers.some(h=>h.shape==='ring'&&h.left<.38)||gap>6&&s.speed<.25)&&d.ready('Space',1.44))await d.tap('Space',172);
    }
    return false;
  }

  score=Infinity;
  rams=0;
  last;
  avoid=0;
  side=1;
  focus='';
  async fight(s){
    const d=this.d,m=s.mountain,f=s.finale;
    const score=f.hp.reduce((sum,n)=>sum+n,0);
    const advanced=score<this.score;
    const mount=s.singer==='riding';
    if(advanced){
      this.score=score;
      const ram=f.rams>this.rams;
      this.rams=f.rams;
      d.log(ram?'ram':'core',{sim:s.now,life:f.hp,hp:s.hp,water:s.water,rams:f.rams,aim:this.focus},true);
      if(ram&&d.ready('ram',8)){d.mark('ram');await d.shot('ram-'+f.rams);}
    }
    if(m.transferring||s.mode==='grapple'){await d.release();return advanced;}
    const legs=s.step==='legs';
    const goals=m.cores.filter(c=>c.id.startsWith(legs?'leg':'chest'));
    const here=mount?s.singerHead:s;
    const cost=c=>distance(here,c.contact??c)+(legs&&!c.planted?7:0)+(c.open?0:22)-(c.id===this.focus?7:0);
    const target=goals.sort((a,b)=>cost(a)-cost(b))[0];
    if(!target){await d.release();return advanced;}
    this.focus=target.id;
    const prior=this.last;
    this.last=s;
    const aim={...target},gap=distance(s,aim);
    const old=prior?.mountain?.cores.find(c=>c.id===target.id),dt=s.now-prior?.now;
    if(old&&dt>.012&&dt<.24&&distance(old,aim)<1.65){
      const lead=.74*Math.min(.72,gap/73)/dt;
      for(const k of ['x','y','z'])aim[k]+=Math.min(3,Math.max(-3,(target[k]-old[k])*lead));
    }
    const eye=s.aimOrigin;
    const yaw=angle(bearing(eye,aim)-s.cam);
    const pitch=Math.atan2(aim.y-eye.y+.00095*gap*gap,distance(eye,aim))-s.pitch;
    await d.look(yaw,pitch,s.keys);

    const sweep=m.sweep;
    const danger=m.dangers.find(h=>h.left>-.1&&h.left<(mount?.76:h.shape==='ring'?.31:.45));
    let crossing=false;
    if(sweep){
      const dx=s.x-sweep.centre.x,dz=s.z-sweep.centre.z;
      const lateral=Math.abs(dx*sweep.dz-dz*sweep.dx);
      const left=sweep.warning-sweep.elapsed+sweep.travel*(.5+(dx*sweep.dx+dz*sweep.dz)/(2*sweep.halfLength));
      crossing=lateral<sweep.halfWidth+6&&left>-.07&&left<.68;
    }
    const ready=!['stagger','dodge'].includes(s.mode)&&!s.paused;
    if(mount){
      const path=target.contact??m.ram??target;
      const to=bearing(here,path),delta=angle(to-s.singerHeading);
      const surge=distance(here,path)>16&&Math.abs(delta)<.69&&s.singerStamina>.13;
      await d.move(...heading(angle(to-s.cam)),surge&&'ShiftLeft');
      if((danger||crossing)&&!f.safe&&d.ready('KeyC',4.65)){
        d.log('shelter',{sim:s.now,event:danger?.shape??'sweep',hp:s.hp},true);
        await d.tap('KeyC',95);
      }
    }else if(m.support)await d.move();
    else if(s.grounded){
      if((danger||crossing)&&ready&&d.ready('evade',.92)){
        d.mark('evade');
        if(danger?.shape==='ring'||crossing)await d.tap('Space',210);
        else{
          await d.release();
          this.avoid=s.now+1.36;
          this.side*=-1;
          await d.move(this.side>0?'KeyD':'KeyA');
          await d.tap('ShiftLeft',124);
        }
        return advanced;
      }
      const approach=this.avoid>s.now?[this.side>0?'KeyD':'KeyA']:gap>55&&Math.abs(yaw)<.6?['KeyW']:gap<24?['KeyS']:[];
      await d.move(...approach);
    }

    if(!ready||s.action==='drink')return advanced;
    if(s.stance!=='ranged'){
      await d.pointer(null);
      if(d.ready('Digit2',.83))await d.tap('Digit2',118);
      return advanced;
    }
    if(!s.ads&&!s.action&&!d.mouse&&d.ready('right',1.35)){
      await d.click('right',83);
      return advanced;
    }
    if(d.mouse==='left'){
      if((s.drawCharge>.972&&Math.abs(yaw)<.108&&Math.abs(pitch)<.097)||d.ready('left',1.76)){
        d.log('arrow',{sim:s.now,aim:target.id,charge:s.drawCharge,gap,yaw,pitch,hp:s.hp});
        await d.pointer(null);
        d.mark('loose');
      }
    }else if(d.ready('loose',.28)&&!s.action&&target.open&&gap<96&&Math.abs(yaw)<.41)await d.pointer('left');
    return advanced;
  }
}
