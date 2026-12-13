// A grain leaves a moving edge once. Keep its launch point and velocity
// in world space through a turn, the dive, and the return to the surface.
// The simulation owns the wake under it and the rider's actual footing.
import { clamp01, mulberry32, smoothstep } from '../core/math';
import type { Singer } from '../mounts/singer';
import type { BufferAttribute } from 'three';

type Bed = { heightAt(x:number,z:number):number };
type Runner = {
  pos: { x:number; y:number; z:number };
  vel: { x:number; y:number; z:number };
  carve:number; grounded:boolean; state:string;
};
type Carrier = Pick<Singer,'riding'|'headDir'|'speed'|'tuning'|'segments'>;

/** Cross section from the trough to the undisturbed lee. A narrow dark
 * wall folds forward under the outer edge before the material spills.
 * Columns share the centre so there is no open seam under the skimming feet. */
const bank=[
  [0,.025,-.3],[.31,.064,-.55],[.55,.13,-.96],[.74,.28,-.76],
  [.89,.70,-.5],[.96,.98,.24],[1.04,1,.68],[1.19,.79,.38],
  [1.42,.37,.16],[1.72,.1,-.08],[2.04,0,0],
];
const mid=bank.length-1;
export const WASH_COLS=mid*2+1, WASH_ROWS=49;
export const WASH_SIZE=WASH_ROWS*WASH_COLS;

function pressureAt(bury:number) {
  return smoothstep(-.78,.24,bury)*(1-smoothstep(2.7,3.6,bury));
}
function keel(radius:number,bury:number) {
  return radius*(1.02-.56*smoothstep(-.2,1.25,bury));
}

/** During a dive the courier skims the sand over the saddle. Bank sand
 * against the buried spine until the weight clears. This moving spray
 * only exists while riding. The exposed line of sand between is the
 * original surface used by the motor. Keep the mouth and tail open. */
export function plough(s:Carrier,bed:Bed,clock:number,pos:BufferAttribute,crest:BufferAttribute,start:number){
  const segs=s.segments, last=s.tuning.riderSeg+2;
  if(!s.riding || s.speed<=2 || segs.length<=last+1 || start+WASH_SIZE>pos.count)return false;
  let on=false;
  const pace=smoothstep(2,14,s.speed);
  for(let i=0;i<WASH_ROWS;i++) {
    const along=(i/(WASH_ROWS-1))*(last+1)-1;
    const a=Math.max(0,Math.floor(along)),t=along-a;
    const r=segs[a],q=segs[a+1];
    const x=r.pos.x+(q.pos.x-r.pos.x)*t;
    const y=r.pos.y+(q.pos.y-r.pos.y)*t;
    const z=r.pos.z+(q.pos.z-r.pos.z)*t;
    const radius=r.radius+(q.radius-r.radius)*Math.max(0,t);
    const bury=(bed.heightAt(x,z)-y)/radius;
    const pressure=pressureAt(bury)*pace*smoothstep(-1,.48,along)*smoothstep(last,last-1.37,along);
    if(pressure>.13)on=true;
    const bow=1-smoothstep(-.18,1.68,along);
    // Interpolate normals through the bend. Rigid spans would leave a step.
    const tx=r.dir.x+(q.dir.x-r.dir.x)*Math.max(0,t);
    const tz=r.dir.z+(q.dir.z-r.dir.z)*Math.max(0,t);
    const len=Math.hypot(tx,tz);
    const dx=len>.05?tx/len:0,dz=len>.05?tz/len:-1;
    const span=keel(radius,bury)*(.53+.47*smoothstep(-1,.25,along));
    const wave=along*3.7-clock*6;
    const side=Math.sin(wave*1.6)*.12+Math.sin(wave*.53)*.07;
    const chip=.073*Math.sin(wave*5.38)+.046*Math.cos(wave*9.3);
    const h=pressure*(.7+.4*bow+.24*Math.abs(r.dir.y))*(1+.11*Math.sin(wave)+chip);
    for(let j=0;j<WASH_COLS;j++){
      const index=mid-j;
      const v=bank[Math.abs(index)];
      const sign=Math.sign(index);
      const swell=1+sign*side;
      const edge=v[1];
      const offset=sign*v[0]*span*(1+.15*chip+.23*side*sign)+edge*side;
      const px=x-dz*offset,pz=z+dx*offset;
      const gy=bed.heightAt(px,pz);
      const rise=edge*h*swell;
      const at=start+i*WASH_COLS+j;
      pos.setXYZ(at,px,gy+rise-.072-.17*(1-pressure),pz);
      crest.setXYZ(at,edge*pressure,v[2]*pressure,2);
    }
  }
  return on;
}

const CAP=2800, stride=11;
export class ThrownSand {
  private readonly grains=new Float32Array(CAP*stride);
  private readonly random=mulberry32(2024063);
  private tail=0;
  private count=0;
  private clock=0;
  private residue=0;
  private active=0;

  private launch(x:number,y:number,z:number,vx:number,vy:number,vz:number,
    radius:number,glow:number,alpha:number,life:number,age:number) {
    const k=this.tail*stride,g=this.grains;
    this.tail=(this.tail+1)%CAP;
    this.count=Math.min(CAP,this.count+1);
    g[k]=x; g[k+1]=y; g[k+2]=z;
    g[k+3]=vx; g[k+4]=vy; g[k+5]=vz;
    g[k+6]=radius; g[k+7]=glow; g[k+8]=alpha;
    g[k+9]=this.clock-age; g[k+10]=life;
  }

  /** Throw two curtains along the buried length between the nose
   * and the footplate. Follow the bend of the actual spine, and bring
   * the two lines closer to the keel as the animal slips under. */
  private lift(s:Carrier,bed:Bed,n:number,dt:number) {
    const rnd=this.random, seat=s.tuning.riderSeg;
    for(let i=0;i<n;i++) {
      const along=rnd()*(seat+1.42);
      const a=Math.floor(along), b=a+1, t=along-a;
      const r=s.segments[a], q=s.segments[b];
      const x=r.pos.x+(q.pos.x-r.pos.x)*t;
      const y=r.pos.y+(q.pos.y-r.pos.y)*t;
      const z=r.pos.z+(q.pos.z-r.pos.z)*t;
      const sand=bed.heightAt(x,z);
      const radius=r.radius+(q.radius-r.radius)*t;
      const bury=(sand-y)/radius;
      if(bury<-.78 || bury>3.6)continue;
      const pressure=pressureAt(bury);
      const head=1-smoothstep(0,2,along);
      const kick=clamp01(.42+Math.max(0,s.headDir.y)*head*.72+Math.abs(r.dir.y)*.48);
      if(pressure<.08 || rnd()>.34+pressure*.78)continue;
      const d=Math.hypot(r.pos.x-q.pos.x,r.pos.z-q.pos.z);
      if(d<.02)continue;
      const dx=(r.pos.x-q.pos.x)/d, dz=(r.pos.z-q.pos.z)/d;
      const sign=rnd()<.5?-1:1;
      const v=rnd(),a0=rnd()*dt;
      const offset=sign*keel(radius,bury)*(.86+.26*rnd());
      const px=x-dz*offset-dx*s.speed*a0, pz=z+dx*offset-dz*s.speed*a0;
      const shoulder=bed.heightAt(px,pz);
      const travel=(.21+rnd()*.46)*s.speed;
      const out=sign*(1.4+v*3.7)*(.73+.45*kick);
      const lift=(3.2+5.4*(1-v)+rnd()*1.9)*(.66+.61*kick)*pressure;
      const powder=rnd()<.095;
      const light=powder?1.07:.11+1.14*rnd()**1.25;
      this.launch(px,shoulder+(.47+.25*head)*pressure,pz,dx*travel-dz*out,lift,dz*travel+dx*out,
        powder ? .26+.24*rnd() : .016+.058*rnd()**1.7,light,pressure*(powder ? .18 : .96),
        .43+.30*rnd(),a0);
    }
  }

  /** The boot pushes a shorter fan out of the trailing edge. Momentum
   * carries the sand down the slope while gravity pulls it back in. */
  private carve(m:Runner,speed:number,n:number,dt:number) {
    const rnd=this.random;
    const dx=m.vel.x/speed,dz=m.vel.z/speed;
    const turn=Math.min(1,Math.abs(m.carve));
    for(let i=0;i<n;i++) {
      const age=dt*rnd(), through=rnd();
      const sign=rnd()<.5+Math.sign(m.carve)*turn*.36?1:-1;
      const behind=.12+speed*age+.25*rnd(), side=sign*(.11+.08*rnd());
      const out=sign*(1.2+2.5*through)*(1+.57*turn);
      const slope=m.vel.y/speed;
      const travel=speed*(.31+.50*rnd());
      const vy=1.1+(1-through)*2.83+.96*turn+rnd()*.86+slope*travel;
      this.launch(m.pos.x-dx*behind-dz*side,m.pos.y+.08-slope*behind,m.pos.z-dz*behind+dx*side,
        dx*travel-dz*out,vy,dz*travel+dx*out,
        .01+.024*rnd(),.09+1.27*rnd()**1.5,.91,.23+.27*rnd(),age);
    }
  }

  update(dt:number,s:Carrier|undefined,m:Runner|undefined,bed:Bed|undefined,density:number) {
    if(!(dt>0))return;
    this.clock+=dt;
    const speed=m?.state==='slide' && m.vel ? Math.hypot(m.vel.x,m.vel.z) : 0;
    const ride=!!(bed && s?.riding && s.speed>2 && s.segments.length>s.tuning.riderSeg+2);
    const slide=!!(m?.grounded && m.state==='slide' && speed>5);
    if(!ride && !slide){this.residue=0;return;}
    const rate=ride?4140:1120*clamp01((speed-5)/9);
    this.residue+=Math.min(.06,dt)*density*rate;
    const n=Math.floor(this.residue);
    this.residue-=n;
    if(ride)this.lift(s!,bed!,n,dt);
    else this.carve(m!,speed,n,dt);
    if(n)this.active=this.clock+.76;
  }

  write(pos:BufferAttribute,grain:BufferAttribute,used:number,wind:{x:number;z:number}){
    if(this.active<this.clock){this.count=0;return used;}
    const g=this.grains;
    for(let j=0;j<this.count && used<pos.count;j++){
      const k=((this.tail-1-j+CAP)%CAP)*stride;
      const t=this.clock-g[k+9];
      const u=t/g[k+10];
      if(u>=1)continue;
      const windage=t*t*(g[k+6]>.2?3.5:1.35);
      pos.setXYZ(used,g[k]+g[k+3]*t+wind.x*windage,g[k+1]+(g[k+4]-12.4*t)*t,
        g[k+2]+g[k+5]*t+wind.z*windage);
      grain.setXYZ(used,g[k+6],g[k+7],g[k+8]*clamp01(3.5*(1-u)));
      used++;
    }
    return used;
  }
}
