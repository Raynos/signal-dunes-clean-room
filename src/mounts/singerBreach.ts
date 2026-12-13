// The unfolded chest can drop as the head makes contact. Preview the
// raised part of the arc before leaving the sand. Change the vertical
// impulse only. The same stick and navigation planner steer the pass.
import type { UzurTor } from '../boss/uzurTor';
import { angleDelta, clamp, smoothstep } from '../core/math';
import type { Singer } from './singer';

function underChest(u:UzurTor, x:number, z:number){
  // Horizontal footprint from the pelvis to the low edge of the
  // slumped shoulder. Include the elbow flare on the outboard side.
  const dx=x-u.root.x, dz=z-u.root.z,s=Math.sin(u.yaw),c=Math.cos(u.yaw);
  const across=Math.abs(dx*c-dz*s), forward=-dx*s-dz*c;
  return 1-smoothstep(0,13,Math.max(across-41,18-forward,forward-78));
}

export function breachKick(u:UzurTor|undefined, s:Singer, vy:number, kick:number, want:number, ground:number){
  if(u?.state!=='fight'||u.phase!==2||!u.root)return kick;
  const t=s.tuning,g=t.breachGravity,a=t.breachKickAccel;
  const peak=(kick-vy)/a+kick/g;
  const turn=angleDelta(s.heading,want);
  const step=(peak+.95)/10;
  let {x,z}=s.headPos, weight=0;
  for(let i=0;i<10;i++){
    const steer=(i+.5)*step*t.rideTurnDeg*Math.PI/180*.35;
    const yaw=s.heading+clamp(turn,-steer,steer);
    x-=Math.sin(yaw)*step*s.speed;
    z-=Math.cos(yaw)*step*s.speed;
    weight=Math.max(weight,underChest(u,x,z));
  }
  if(weight<=0)return kick;
  // Account for the climb *during* the acceleration as well as the
  // free arc afterwards. Together they rise (v²-v0²)/2a + v²/2g.
  const rise=Math.max(.22,ground+3-s.headPos.y);
  // A large drop between a bluff and the launch can already leave
  // a whole unimpeded leap below the weight of the folded shoulders.
  const top=s.headPos.y+(kick*kick-vy*vy)/(2*a)+kick*kick/(2*g)+6;
  weight*=smoothstep(0,7,top-u.root.y);
  const low=Math.sqrt((2*g*rise+g/a*vy*vy)/(1+g/a));
  return kick-weight*Math.max(0,kick-Math.max(vy,low));
}
