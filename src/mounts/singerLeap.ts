import { Matrix4, Vector3 } from 'three';
import type { SingerSegment } from '../core/contracts';
import type { Singer } from './singer';
import { singerComb, singerFrame, topOfSection } from './singerFrame';
import type { Stratum } from '../boss/shoulder';

/**
 * The finale pass leaves the Singer swimming under the rider, unlike a
 * departure on the open Erg. Vault off its actual saddle. Heading can
 * already have turned while the saddle is ten metres behind the head.
 * Only a centred request may take the flank of a visible foothold.
 */
export function vaultSinger(v:Vector3, seat:SingerSegment, up:number, heading:number,
  sx:number,sz:number,directed:boolean,feet:Vector3,beds?:readonly Stratum[]) {
  const d=seat.dir, span=Math.hypot(d.x,d.z);
  if(span<1e-4)return;
  const fx=d.x/span,fz=d.z/span;
  const lx=fz,lz=-fx;
  const choice=directed ? -sx*Math.cos(heading)+sz*Math.sin(heading) : 0;
  let side=choice<0?-1:1;
  if(Math.abs(choice)<.2 && beds) {
    let best=Infinity;
    for(const b of beds){
      if(!b.active || (b.def[0]!=='rib' && b.def[0]!=='elbow'))continue;
      const x=b.grip.x-feet.x,z=b.grip.z-feet.z;
      const cross=x*lx+z*lz,dist=x*x+z*z;
      if(Math.abs(cross)<1 || dist>36*36 || dist>=best || !b.visible())continue;
      side=Math.sign(cross);
      best=dist;
    }
  }
  // Air steering erodes the crosswise component under held forward.
  // Give the boots a full plate of clearance even at a slow walk.
  const cross=side*(10.65-1.7*Math.abs(choice));
  let along=v.x*fx+v.z*fz;
  // Inherit the slope under the boots. At a steep lip, trade excess
  // uphill travel for clearance rather than boosting the jump higher.
  const grade=d.y/span;
  if(along*grade>6)along=6/grade;
  v.set(fx*along+lx*cross,Math.max(v.y,up+along*grade),fz*along+lz*cross);
}

const plate=new Matrix4(),at=new Vector3();
let comb:ReturnType<typeof singerComb>;

/** A deliberate jump to one side can be followed by a cast across the
 * other side. Keep the pull speed and take the tangent over a passing
 * plate or fin. Plates that are already behind the boots do not steer. */
export function pullOverSinger(s:Singer,fx:number,fy:number,fz:number,dx:number,ay:number,dz:number) {
  const reach=Math.hypot(dx,dz);
  if(reach<.2 || s.surfaced<.05)return ay;
  const sx=dx/reach,sz=dz/reach;
  let angle=Math.atan2(ay,reach);
  comb??=singerComb(s);
  const seat=s.tuning.riderSeg;
  for(let i=0;i<s.segments.length;i++){
    const seg=s.segments[i],p=seg.pos;
    const x=p.x-fx,y=p.y-fy,z=p.z-fz;
    if(y>0||y< -16 || x*x+z*z>(reach+10)**2)continue;
    angle=Math.max(angle,topOfSection(x,y,z,sx,sz,seg.radius*1.08+.58,reach));
    const roll=s.bank*Math.max(0,1-Math.max(i-seat,0)/(s.segments.length*.61));
    singerFrame(seg,roll,plate);
    for(const v of comb[i]){
      at.copy(v).applyMatrix4(plate);
      angle=Math.max(angle,topOfSection(at.x-fx,at.y-fy,at.z-fz,sx,sz,.88,reach));
    }
  }
  return Math.max(ay,reach*Math.tan(Math.min(angle,1.1)));
}
