// Art and collision read the same local keyframes without consulting matrices
// on the other side. Metres, right-handed, +X right, +Y up, -Z forward.
// Origin is actor.root.position and actor.yaw (NOT visual.root with scales
// applied): floor under the feet or the camel's live saddle while mounted.
// Solve once per frame into reusable vectors. No renderer or clock needed.
import { Euler, Vector3 } from 'three';
import type { CreaturePose } from '../core/contracts';
import { clamp01, lerp, smoothstep as ease } from '../core/math';

export function toWorld(out:Vector3,local:Vector3,origin:Vector3,yaw:number) {
  const s=Math.sin(yaw),c=Math.cos(yaw);
  return out.set(origin.x+local.x*c+local.z*s,origin.y+local.y,origin.z-local.x*s+local.z*c);
}

export function gesture(p:CreaturePose,phase:number,progress:number) {
  p.gesture=phase===1?'windup':phase===2?'active':phase===3?'recover':undefined;
  p.progress=clamp01(progress);
}

function reach(out:Vector3,from:Vector3,pitch:number,side:number,len:number) {
  const d=Math.cos(pitch)*len;
  out.set(from.x+Math.sin(side)*d,from.y+Math.sin(pitch)*len,from.z-Math.cos(side)*d);
}

// Start the last visible shift of weight on the same beat as the sound.
// The high pennant and low heel leave about .21 s before the practiced
// player starts moving. The feint's first shoulder dip is deliberately silent.
export const RUSK_HIGH = .77;
export const RUSK_LOW = .68;

export class RuskPose {
  readonly saddle=new Vector3();
  readonly shoulderL=new Vector3();
  readonly shoulderR=new Vector3();
  readonly grip=new Vector3();
  readonly tip=new Vector3();
  readonly weak=new Vector3();
  lean=0; // local Z radians, negative to drop his right shoulder
  bow=0; // local X radians, negative to bow toward his horse
  brace=0;
  signal=0;
  drop=0;
  falling=false;
  flight=0;
  rise=0;
  flat=0;
  readonly neck=new Euler();
  readonly head=new Euler();
  private readonly torso=new Euler(0,0,0,'ZXY');
  solve(p:CreaturePose) {
    this.brace=this.signal=this.drop=0;
    this.falling=!!p.unseat && p.dead<0 && !p.mounted && (p.action==='down'||p.action==='getup');
    if(this.falling)return this.unseat(p);
    const t=p.progress??0, forward=p.gesture==='windup', going=p.gesture==='active', back=p.gesture==='recover';
    const up=forward?t:going||back?1:0;
    const pressure=back?1-ease(0.08,.78,t):ease(.16,.82,up);
    let across=0,angle=0,extend=0;
    if(p.mounted) {
      const curve=p.beat==='rusk_hook'?(p.side??1):0;
      const plant=back?1-ease(0,.56,t):ease(.05,.44,up);
      // The shoulder commits before the pennant lowers. On the return
      // the raised arm drags behind as he reverses the reins.
      this.lean=-curve*(.37*plant-.13*pressure)-.09*pressure;
      this.bow=-.44*pressure;
      across=.23*(1-pressure)-.11*pressure;
      angle=lerp(1.13,-.43,pressure);
      extend=.32*pressure;
    } else {
      const feint=p.beat==='rusk_feint',heel=p.beat==='rusk_heel';
      const bluff=forward&&feint?Math.sin(Math.PI*ease(.24,.59,t)):0;
      const release=going?ease(.02,.43,t):back?1:0;
      const retract=back?ease(.06,.88,t):0;
      const drive=release*(1-retract);
      const set=ease(.18,.77,up)*(1-retract);
      this.lean=feint?-.18*set+.33*drive:-.12*set;
      this.bow=.13*set-.41*drive-.23*bluff;
      extend=-.32*set+.75*drive+.23*bluff;
      across=.18+(feint?1.05*set-2.31*drive:-.29*set);
      angle=.38-.33*set-(heel ? .31 : feint ? .035 : .16)*drive-.15*bluff;
      if(feint||heel) {
        const accent=feint?RUSK_HIGH:RUSK_LOW;
        const load=forward?ease(accent-.035,accent+.075,t):going?1-ease(.015,.32,t):0;
        this.signal=feint?load:-load;
        // Whip the pennant above the silhouette or drag it low and
        // outside the knee. Meet the original strike pose before contact.
        this.lean+=(feint?.19:-.11)*load;
        this.bow+=(feint?.085:-.23)*load;
        across+=(feint?.16:.45)*load;
        angle+=(feint?.365:-.339)*load;
        this.drop=(heel?.09:0)*load;
      }
      if(back && p.overreach) {
        // Carry the weight across the knee. Take one long breath there,
        // pressing the palm to the knee to recover the original guard.
        const brace=this.brace=ease(0,.113,t)*(1-ease(.36,.76,t));
        this.bow-=(feint?.41:.305)*brace;
        this.lean+=(feint?.18:.365)*brace;
        this.drop+=.232*brace;
        extend-=.17*brace;
        across+=(feint?-.33:.24)*brace;
        angle-=(feint?.315:heel?.012:.153)*brace;
      }
    }
    const h=p.mounted ? .73 : 1.77, w=.286;
    const x=-Math.sin(this.lean)*.69, y=h+.69*(Math.cos(this.bow)*Math.cos(this.lean)-1)-this.drop;
    const z=.69*Math.sin(this.bow);
    this.saddle.set(0,0,0);
    this.shoulderR.set(x+Math.cos(this.lean)*w,y+Math.sin(this.lean)*w,z);
    this.shoulderL.set(x-Math.cos(this.lean)*w,y-Math.sin(this.lean)*w,z);
    this.weak.set(x,y+.26,z-.135);
    this.grip.copy(this.shoulderR);
    this.grip.x+=.16;
    this.grip.y-=.33-.135*this.signal;
    this.grip.z-=.24+extend;
    reach(this.tip,this.grip,angle,across,2.65);
    return this;
  }

  // At release the actor origin drops 1.04 m from the saddle. The back
  // shoulder rolls first, with the hips following it into the impact.
  // Get up over the planted palm, then return to the standing guard.
  private unseat(p:CreaturePose): this {
    const release=p.unseat!, rising=p.action==='getup';
    const t=rising?1:p.actionT;
    const a=this.flight=clamp01(t/.35),r=this.rise=rising?p.actionT:0;
    const spin=ease(.01,1,a), land=a*a, up=ease(.25,1,r);
    const bounce=Math.sin(Math.PI*ease(.35,.455,t));
    const curl=ease(.02,.72,r)*(1-ease(.72,1,r));
    this.bow=lerp(-.44*release.pressure,1.45,spin)*(1-ease(0,.71,r))-.39*curl-.12*bounce;
    this.lean=lerp(release.lean,-.03,spin)-.24*Math.sin(Math.PI*a)+.21*curl;
    const h=lerp(1.08,.20,land*(1-up))+.044*bounce;
    const x=-Math.sin(this.lean)*.69;
    const y=h+.69*Math.cos(this.bow)*Math.cos(this.lean);
    const z=.69*Math.sin(this.bow)+.125*spin*(1-up);
    const w=.286;
    this.saddle.set(0,0,0);
    this.shoulderR.set(x+Math.cos(this.lean)*w,y+Math.sin(this.lean)*w,z);
    this.shoulderL.set(x-Math.cos(this.lean)*w,y-Math.sin(this.lean)*w,z);
    // The weak spot goes with the brow. Follow the neck and face in
    // the 1.22-scale captain rig, including the turn toward the player.
    this.flat=spin*(1-ease(.14,.84,r));
    const tuck=1-.82*this.flat;
    this.neck.set(-this.bow*.34*tuck,p.aimYaw*.17,-this.lean*.24);
    this.head.set(-this.bow*.52*tuck+p.aimPitch*.24,p.aimYaw*.37,-this.lean*.41);
    this.weak.set(0,.082,-.089).applyEuler(this.head);
    this.weak.y+=.08;
    this.weak.applyEuler(this.neck);
    this.weak.y+=.25-.185;
    this.weak.applyEuler(this.torso.set(this.bow,0,this.lean)).multiplyScalar(1.22);
    this.weak.x+=x;
    this.weak.y+=y;
    this.weak.z+=z;
    this.grip.copy(this.shoulderR);
    // Fold alongside the thigh. Keep both ends of the pennant off
    // the floor as the arm drifts out, then take the weight again.
    const settle=ease(.09,.93,a);
    const wide=settle*(1-up);
    this.grip.x+=.16+.134*wide;
    this.grip.y-=.33-.24*wide;
    this.grip.z-=.24+.32*release.pressure*(1-settle)+.07*wide;
    const pitch=lerp(lerp(1.13,-.43,release.pressure),.026,settle)+.354*up;
    const side=lerp(.23-.34*release.pressure,.083,settle)+.097*up;
    reach(this.tip,this.grip,pitch,side,2.65);
    return this;
  }
}

// Wrist 0/1 are the upper left/right, 2/3 lower left/right. Rest shoulders
// ±.64 at 3.10/2.18m. Subtract sink from both shoulders during the kneel.
// The baton is held by wrist 3. The opposite raised hand keeps conducting.
export class CantorPose {
  readonly wrist=[new Vector3(),new Vector3(),new Vector3(),new Vector3()];
  readonly chest=new Vector3();
  readonly tip=new Vector3();
  anchor=-1;
  sink=0;
  solve(p:CreaturePose) {
    const t=p.progress??0, winding=p.gesture==='windup', active=p.gesture==='active', recovering=p.gesture==='recover';
    const up=winding?t:active||recovering?1:0;
    const released=active?t:recovering?1:0;
    const relax=recovering?ease(.28,.92,t):0;
    const hold=ease(.08,.73,up)*(1-relax);
    this.sink=0;
    this.anchor=-1;
    let pitch=.51, swing=.62;
    const [l,r,f,b]=this.wrist;
    l.set(-1.64,2.88,-.62); r.set(1.64,2.88,-.62);
    f.set(-1.31,1.65,-1.22); b.set(1.31,1.65,-1.22);
    if(!p.beat && p.action==='taunt') {
      // The high hand conducts first. The opposite wrist unrolls in
      // answer, then the tip of the baton hangs for one last beat.
      // All four ease back before control resumes.
      const elapsed=p.actionT, release=1-ease(.69,.995,elapsed);
      const arc=ease(.01,.31,elapsed)*release;
      const back=ease(.17,.49,elapsed)*release;
      const strike=ease(.06,.26,elapsed)*release;
      const turn=ease(.46,.66,elapsed)*release;
      l.set(-1.64+.18*arc,2.88+1.33*arc,-.62-.213*arc);
      r.set(1.64+.35*back,2.88+.53*back,-.62+.45*back);
      f.set(-1.31-.37*back,1.65+.39*arc,-1.22+.78*back);
      b.set(1.31-.33*strike,1.65+.35*strike+.51*turn,-1.22+.25*strike);
      pitch+=.69*strike-.42*turn;
      swing+=.154*strike+.66*turn;
    } else if(p.beat==='hymn_ring') {
      const lift=ease(.04,.59,up)*(1-ease(.76,1,up));
      const down=ease(.76,1,up)*(1-(recovering?ease(.83,1,t):0));
      l.set(-1.64+.45*hold,2.88+1.76*hold,-.62-.34*lift);
      r.set(1.64+.42*hold,2.88+.98*hold,-.62);
      f.y+=1.17*lift;
      b.set(1.31+.24*lift-.06*down,1.65+1.21*lift+.12*down,-1.22+.37*lift+.30*down);
      pitch+=.73*lift-1.47*down;
      swing*=1-down;
    } else if(p.beat==='choir_beam') {
      const free=(p.side??1)>0?1:0;
      this.anchor=free;
      const open=ease(0,.27,up)*(1-relax);
      const sweep=Math.sin(released*Math.PI);
      this.wrist[free].set((free?1:-1)*(1.64+.75*open),2.88+.47*open+.36*sweep,-.62+.36*sweep);
      this.wrist[1-free].set((free?-1:1)*(1.64-1.19*hold),2.88+.13*hold,-.62-1.19*hold);
      f.set(-1.31+.96*hold,1.65+.85*hold,-1.22-.59*hold);
      b.set(1.31-.48*hold,1.65+.24*hold,-1.22-.27*hold);
      swing+=.86*hold;
      pitch-=.48*hold;
    } else if(p.beat==='crescendo'||p.beat==='cantor_silence') {
      // Four overlapping curves close like shutters in voice order.
      // Retreat starts only at the tail of the silence.
      const opening=p.beat==='cantor_silence'?1:ease(.02,1,released);
      const withdraw=recovering?ease(.84,1,t):0;
      this.sink=.99*opening*(1-withdraw);
      for(let i=0;i<4;i++) {
        const hand=this.wrist[i],side=i%2?1:-1;
        const draw=ease(i*.25,i*.25+.22,up)*(1-withdraw);
        hand.x=lerp(hand.x,side*(.26+1.48*opening),draw);
        hand.y=lerp(hand.y,(i<2?2.86:2.21)+(i<2 ? .57 : -.28)*opening,draw)-this.sink;
        hand.z=lerp(hand.z,-1.23+.66*opening,draw);
      }
      const lay=ease(.75,.97,up)*(1-withdraw);
      pitch-=.61*lay;
      swing+=.94*lay;
    } else if(p.beat==='baton_sweep'||p.beat==='tempo_step') {
      const sweep=p.beat==='baton_sweep';
      const cut=(sweep?ease(.81,1,up)+ease(0,.95,released):ease(.04,.45,released))*(1-relax);
      l.y+=.96*hold; r.y+=.61*hold;
      b.x+=.49*hold-(sweep ? .97 : .84)*cut;
      b.z+=.89*hold-(sweep ? .57 : 1.53)*cut;
      pitch-=.64*hold;
      swing+=sweep?1.08*hold-1.56*cut:-.74*hold;
    } else if(p.beat==='quad_slash') {
      // Each of the four wrists crosses its own beat 430 ms apart. The
      // first cut lands as the wind-up finishes.
      const clock=winding?(t-1)*1.2:released*1.64;
      for(let i=0;i<4;i++) {
        const h=this.wrist[i], d=clock-.43*i;
        const cut=ease(-.19,-.015,d)*(1-ease(.04,.32,d));
        h.set(lerp(h.x,i%2 ? .38 : -.38,cut),lerp(h.y,i<2?2.25:1.59,cut),lerp(h.z,i<2?-1.72:-1.85,cut));
        if(i===3) {pitch-=.57*cut;swing-=.98*cut;}
      }
    }
    reach(this.tip,b,pitch,swing,2.1);
    this.chest.set(0,2.55-this.sink,-.55-.1*this.sink);
    return this;
  }
}
