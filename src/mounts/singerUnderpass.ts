import type { Shoulder } from '../boss/shoulder';
import type { SingerSegment } from '../core/contracts';
import { smoothstep } from '../core/math';

/**
 * Once unloaded the Singer slips under the hanging rock. The head still
 * follows the turn out. The bend travels back along the crest as successive
 * plates reach the lip. This changes the same spine the hook and skin read.
 */
export class SingerUnderpass {
  private released=false;
  private elapsed=0;
  private readonly curve:Float64Array;

  constructor(n:number) {
    this.curve=new Float64Array(n);
  }

  release(){ this.released=true; }
  reset(){ this.released=false;this.elapsed=0; }

  apply(segs:readonly SingerSegment[],span:number,shoulder:Shoulder|undefined,turn:boolean,dt:number) {
    if(!turn)this.released=false;
    if(!this.released && !this.elapsed)return;
    if(!shoulder?.enabled){this.reset();return;}
    // Ease back out during the tow before anyone can climb onto the saddle.
    this.elapsed=Math.max(0,Math.min(.85,this.elapsed+(this.released?dt:-dt*1.45)));
    if(!this.elapsed)return;
    const n=shoulder.normal,y=this.curve;
    if(n.y<=.5)return;
    let depth=0;
    for(let i=0;i<segs.length;i++)y[i]=segs[i].pos.y;
    for(const b of shoulder.beds){
      if(!b.active || !b.maxRise)continue;
      // The low entries taper to a keel at most 3.94 m below their top.
      // Include roll of the long tips. An animal above the bed swims over.
      const c=b.centre;
      for(let i=1;i<segs.length;i++){
        const {pos:p,radius:r}=segs[i],x=p.x-c.x,z=p.z-c.z;
        if(Math.abs(x)>52||Math.abs(z)>52)continue;
        const distance=Math.hypot(x,z);
        const face=c.y-(n.x*x+n.z*z+3.94)/n.y;
        const cap=face-(2.08*r+.65)+.62*Math.max(0,distance-6.6);
        if(p.y<=cap)continue;
        const dip=(p.y-cap)*smoothstep(14,6,p.y-c.y)*smoothstep(52,40,distance);
        y[i]=Math.min(y[i],p.y-dip);
        depth=Math.max(depth,dip);
      }
    }
    if(!depth)return;

    // Spread the change in grade across several plates. The mouth stays
    // where navigation and the dive put it, even during a low breach.
    const slope=span*.53;
    for(let i=segs.length-2;i>0;i--)y[i]=Math.min(y[i],y[i+1]+slope);
    for(let i=1;i<segs.length;i++)y[i]=Math.max(y[i],y[i-1]-slope);
    for(let pass=0;pass<6;pass++) {
      let before=y[0];
      for(let i=1;i<segs.length-1;i++) {
        const bend=before+y[i+1]-2*y[i];
        before=y[i];
        if(Math.abs(bend)>.49)y[i]+=.44*(bend-Math.sign(bend)*.49);
      }
    }
    const weight=smoothstep(0,.85,this.elapsed)*smoothstep(.5,.75,n.y)*smoothstep(0,1,depth);
    for(let i=1;i<segs.length;i++) {
      const p=segs[i].pos;
      p.y+=weight*Math.min(0,y[i]-p.y);
    }
  }
}
