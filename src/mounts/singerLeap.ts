import type { Vector3 } from 'three';
import type { SingerSegment } from '../core/contracts';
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
