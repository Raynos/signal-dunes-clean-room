// One score drives the projected lanes, pillar voices, free arm and hit test.
// No metronome can commit an independent blow through a reserved opening.
import { Vector3 } from 'three';
import { CantorPose, toWorld } from '../combat/duelPose';
import { VOICE_COLOR } from '../dungeon/signals';
import { G } from '../core/g';
import type { Enemy } from '../enemies/enemy';
import { abortToken, tryToken } from '../enemies/tokens';
import type { Combat } from '../combat/combat';
import { HazardField } from './hazards';
import type { Cantor } from './cantor';
import { P, fx, hurtPlayer } from './util';

// Opposite the descending Stair. Position is clockwise from the north-west.
export const ANSWERS = ['erg', 'marrow', 'glass', 'high'] as const;
const SEAT = [0, 1, 3, 2];
export const AISLE = 10.8;
export const HALF_AISLE = 1.96;

export class Chorus {
  private readonly adds: Enemy[] = [];
  private held: Enemy | null = null;
  private shift = false;
  private carried = false;
  private flight = false;
  private launchX = 0;
  private launchZ = 0;
  private crossing = 0;
  private sounded = 0;
  private inhale = false;
  private passed = false;
  private shot = false;
  private readonly unregister: (() => void)[] = [];
  readonly body = new CantorPose();
  readonly wrist = [new Vector3(),new Vector3(),new Vector3(),new Vector3()];
  readonly chest = new Vector3();
  readonly arm = new Vector3();
  readonly landing = new Vector3();
  readonly baton = new Vector3();
  readonly target = new Vector3();
  readonly origin = new Vector3();
  readonly history: string[] = [];
  turn = 0;
  index = 0;
  lane = 0;
  alternate = NaN;
  armed = false;
  conducting = false;
  channel = false;
  side = 1;
  chord = 0;
  swings = 0;
  interrupts = 0;
  get answering() { return this.channel && this.armed && !this.passed; }
  silence = 0;
  breaths = 0;

  constructor(readonly owner: Cantor) {
    const combat = G.combat as Combat | undefined;
    const grip = combat?.addAnchor?.({
      id:'cantor_hand_' + owner.id, label:'Free arm', jointOf:owner, pos:this.arm, landing:this.landing, radius:0.76,
      available:() => owner.alive && this.conducting && !this.carried && owner.state==='fight',
      catch:() => {
        const x=P.x-owner.pos.x,z=P.z-owner.pos.z;
        const d=Math.max(.1,Math.hypot(x,z));
        this.launchX=x/d;
        this.launchZ=z/d;
        this.carried = true;
        this.swings++;
        return false;
      },
      popUp:0.63,
    });
    if(grip)this.unregister.push(grip);
  }

  /** Keeps the hand fixed to the animated joint. A rider exits just behind
   * the conductor, out of the next arc. Both positions are world-space. */
  pose() {
    const c = this.owner;
    const x=-Math.sin(c.yaw), z=-Math.cos(c.yaw);
    const p=c.pos, s=this.side;
    const pose=this.body.solve(c.pose);
    for(let i=0;i<4;i++)toWorld(this.wrist[i],pose.wrist[i],p,c.yaw);
    this.arm.copy(this.wrist[pose.anchor<0?0:pose.anchor]);
    toWorld(this.baton,pose.tip,p,c.yaw);
    toWorld(this.chest,pose.chest,p,c.yaw);
    this.landing.set(p.x-x*1.48-z*s*1.82,p.y+1.92,p.z-z*1.48+x*s*1.82);

    // Resolve a voice after the current frame's gesture and transform.
    // These transient cords start on a real wrist, even across a yaw wrap.
    if(this.sounded<this.chord){
      this.sounded=this.chord;
      this.origin.copy(this.wrist[this.chord-1]);
      this.cue(this.voice,this.origin);
      const a=this.origin,b=this.chest;
      G.events.emit('fx:spawn',{kind:'echo_cord',x:a.x,y:a.y,z:a.z,tx:b.x,ty:b.y,tz:b.z});
    }
    if(this.inhale){
      this.inhale=false;
      this.origin.copy(this.chest);
      this.cue('silence',this.origin,this.silence);
    }
  }

  get voice() { return ANSWERS[this.index]; }
  get tint() { return VOICE_COLOR[this.voice]; }

  cue(kind:string,at:Vector3,scale=1) {
    G.events?.emit('fx:spawn',{kind:'cantor_'+kind,x:at.x,y:at.y,z:at.z,scale,color:this.tint});
  }

  // The Echo is an actual hostile body. It conducts one announced lane
  // instead of casting its normal field attack on top of a reserved path.
  summon() {
    this.clearAdds();
    const a=this.owner.arena;
    for(const s of [-1,1]) {
      const x=a.x+5.65*s,z=a.z-1.9;
      const e:Enemy|undefined=G.spawner?.spawnGroup?.('echo',1,x,z,0,{
        level:this.owner.level, y:a.y,tag:'uc_cantor_adds',aggro:true,leash:60,summoned:true,
      })?.[0];
      if(!e)continue;
      this.adds.push(e);
      e.busy=null;
      e.altitude=1.08;
      e.brain={
        init(){},
        idle:o=>{o.stop();o.act='hover';},
        fight:o=>{o.moveTo(x,z,2.6);o.facePlayer(2);o.act=this.held===o?'cast':'hover';},
        tick:o=>{
          const calling=this.held===o;
          o.glow=calling?1:0.18;
          o.pose.beat=calling?'echo_reply':undefined;
          o.pose.opening=+calling;
          o.weakOpen=calling;
          o.altitude=0.94+0.17*Math.sin(G.time.now*2.3+s);
        },
        onStagger:o=>this.interrupt(o),
        onHurt:(o,hit,res)=>{ if(res.dealt>0 || hit.kind==='whip')this.interrupt(o); },
        onWhip:o=>this.interrupt(o),
        onDeath:o=>{this.interrupt(o);fx('signal',o.pos.x,o.pos.y,o.pos.z,0.8);},
      };
    }
  }

  private interrupt(e:Enemy) {
    if(!this.conducting || !this.channel || e!==this.held || this.passed)return false;
    this.interrupts++;
    this.channel=false;
    this.shift=true;
    this.alternate=e.pos.x;
    this.cue('shift',e.pos);
    abortToken(e);
    this.held=null;
    if(e.alive)e.react('stagger',1.2);
    return true;
  }

  start() {
    const c=this.owner,a=c.arena;
    this.clear();
    this.index=this.turn++ % 4;
    this.side=this.index%2 ? 1 : -1;
    this.lane=a.x+(this.shift?-1:1)*this.side*AISLE/4;
    this.shift=false;
    this.conducting=true;
    this.history.push(this.voice);
    const p=a.pillars[SEAT[this.index]] ?? {x:a.x+this.side*9,z:a.z};
    this.origin.set(p.x,a.y+1.94,p.z);
    this.cue(this.voice,this.origin);
    const pick=this.adds[this.index%2];
    const echo=pick?.alive?pick:this.adds.find(e=>e.alive);
    if (echo && tryToken(echo,'ranged')) {
      this.held=echo;
      this.channel=true;
      G.events.emit('fx:spawn',{kind:'echo_cord',x:p.x,y:a.y+1.8,z:p.z,tx:echo.pos.x,ty:echo.pos.y+0.6,tz:echo.pos.z});
    }
  }

  lock() {
    this.target.set(P.x,this.owner.arena.y+0.07,P.z);
    this.armed=true;
  }

  safe(x:number) {
    const d=x-this.lane;
    return Math.abs(d - Math.round(d/AISLE)*AISLE)<HALF_AISLE || Math.abs(x-this.alternate)<HALF_AISLE;
  }

  // The returning note hits only the marked footprint. Both ways to safety
  // (the repeated aisles and an interrupted line) cut through the whole pass.
  answer(progress:number) {
    if(this.passed || progress<0.58)return;
    this.passed=true;
    if(!this.channel || !this.held?.alive)return;
    const t=this.target,o=this.origin;
    G.events.emit('fx:spawn',{kind:'echo_cord',x:o.x,y:o.y,z:o.z,tx:t.x,ty:t.y,tz:t.z});
    fx('shock',t.x,t.y,t.z,0.78);
    if(!this.safe(P.x) && Math.hypot(P.x-t.x,P.z-t.z)<1.85 && P.y<t.y+1.36 && !this.shot) {
      this.shot=true;
      hurtPlayer(this.owner,Math.round(this.owner.stats.damage*0.5),'shock',{stagger:0.42,knockback:2});
    }
  }

  // A jump earns the extra opening only on the first landing. Sample
  // the live hazard band, including its hit marker, so a late jump or a
  // dodge followed by a stroll to the baton cannot qualify.
  landed(dt:number) {
    const h=this.owner.hazards.list.find(h=>h.shape==='ring');
    if(h?.hit) { this.crossing=0;return false; }
    this.crossing=Math.max(0,this.crossing-dt);
    if(!P.grounded) {
      if(h?.active && P.airTime>.05 && P.y>h.floorY+.68 &&
          Math.abs(Math.hypot(P.x-h.x,P.z-h.z)-HazardField.ringR(h))<h.w+P.radius) {
        this.crossing=.82;
      }
      return false;
    }
    if(this.crossing<=0)return false;
    this.crossing=0;
    return Math.abs(P.y-this.owner.arena.y)<.38 &&
      Math.hypot(P.x-this.baton.x,P.z-this.baton.z)<2.4;
  }

  // A fired lash alone cannot complete a transfer. Check the far side of
  // the conductor relative to the actual departure point, while airborne.
  transferred() {
    if(!this.carried)return false;
    if(G.motor?.state==='grapple')this.flight=true;
    else if(P.grounded)this.flight=false;
    const p=this.owner.pos;
    return this.flight && P.y>p.y+.92 &&
      (P.x-p.x)*this.launchX+(P.z-p.z)*this.launchZ<-.58;
  }

  beat(n:number) {
    this.chord=n;
    this.index=n-1;
  }

  open() {
    this.silence=this.breaths++===0?5.6:4.2;
    this.inhale=true;
  }

  clear() {
    if(this.held)abortToken(this.held);
    this.held=null;
    this.armed=this.conducting=this.channel=this.carried=this.passed=this.shot=false;
    this.alternate=NaN;
    this.chord=this.sounded=this.crossing=0;
    this.inhale=this.flight=false;
    this.silence=0;
  }

  clearAdds() {
    this.clear();
    this.turn=this.breaths=0;
    this.shift=false;
    for(const e of this.adds)if(e.alive)e.despawn();
    this.adds.length=0;
  }

  dispose() {
    this.clearAdds();
    for(const f of this.unregister)f();
    this.unregister.length=0;
  }
}
