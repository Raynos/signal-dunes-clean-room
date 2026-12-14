// A brief record of the stroke in world space. The geometry samples the
// gear itself after pose and equip have settled. A cut carries its own arc.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh,
  MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { G } from '../core/g';
import { clamp01 } from '../core/math';
import { actionClipTime } from '../entities/humanoidMoves';

const N=19;
const steps=8;
const bands=[0,.49,.68,.724,.768,.86,.947,.977,1];
const levels=[0,.038,.085,.235,.079,.167,.32,.84,0];
const gleam=[0,.1,.22,.5,1,.5,.22,.1,0];
// Two hands and the captain can cross the same draw.
const rows=N*3*steps;
const per=bands.length;
const hand=new Vector3(),tip=new Vector3(),direction=new Vector3();
const half=new Vector3(),arc=new Vector3();
const d0=new Vector3(),d1=new Vector3(),chord=new Vector3();
const side=new Vector3(),eye=new Vector3(),last=new Vector3();

// The wrist and point take different paths. A centripetal tangent flattens
// on reversals and follows short steps on either side of a fast keyframe.
function stroke(out:Vector3,p:Vector3,a:Vector3,b:Vector3,q:Vector3,f:number) {
  chord.subVectors(b,a);
  const mid=Math.max(.0001,Math.sqrt(chord.length()));
  const before=Math.max(.0001,Math.sqrt(d0.subVectors(a,p).length()));
  const after=Math.max(.0001,Math.sqrt(d1.subVectors(q,b).length()));
  if(p===a)d0.copy(chord);
  else d0.multiplyScalar(mid*mid/before).addScaledVector(chord,before).multiplyScalar(1/(before+mid));
  if(b===q)d1.copy(chord);
  else d1.multiplyScalar(mid*mid/after).addScaledVector(chord,after).multiplyScalar(1/(after+mid));
  const x=1-f;
  out.copy(a).addScaledVector(chord,f*f*(3-2*f)).addScaledVector(d0,x*x*f).addScaledVector(d1,-f*f*x);
}

class Sample {
  readonly hand=new Vector3();
  readonly tip=new Vector3();
  time=0;
  strength=0;
}

class Edge {
  readonly list=Array.from({length:N},()=>new Sample());
  count=0;
  private head=0;
  at(i:number){return this.list[(N+this.head-i)%N];}
  take(grip:Object3D,end:Object3D,now:number,dt:number){
    grip.getWorldPosition(hand);
    end.getWorldPosition(tip);
    this.record(hand,tip,now,dt);
  }
  record(hand:Vector3,tip:Vector3,now:number,dt:number) {
    if(hand.distanceToSquared(tip)<.025){this.count=0;return;}
    const prev=this.at(0);
    const dist=tip.distanceTo(prev.tip);
    if(this.count && (now-prev.time>dt+.001 || prev.hand.distanceToSquared(hand)>8.5))this.count=0;
    this.head=(this.head+1)%N;
    const sample=this.at(0);
    sample.time=now;
    sample.strength=this.count?clamp01((dist/dt-2.42)/10):0;
    sample.hand.copy(hand);
    sample.tip.copy(tip);
    if(this.count===1)prev.strength=sample.strength*.67;
    this.count=Math.min(N,this.count+1);
  }
}

export class BladeTrail {
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly pos=new BufferAttribute(new Float32Array(rows*per*3),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(rows*per*4),4).setUsage(DynamicDrawUsage);
  private readonly index=new BufferAttribute(new Uint16Array(rows*(per-1)*6),1).setUsage(DynamicDrawUsage);
  private readonly right=new Edge();
  private readonly left=new Edge();
  private readonly banner=new Edge();
  private captain=-1;
  private previous='';
  private prior=0;
  private now=0;
  private v=0;
  private k=0;
  private lit=false;

  constructor(parent:Object3D) {
    const g=new BufferGeometry();
    g.setAttribute('position',this.pos);
    g.setAttribute('color',this.col);
    g.setIndex(this.index);
    const m=this.mesh=new Mesh(g,new MeshBasicMaterial({
      transparent:true,vertexColors:true,depthWrite:false,fog:false,
      side:DoubleSide,forceSinglePass:true,
    }));
    m.name='Stroke • held edges';
    m.frustumCulled=false;
    m.renderOrder=11;
    m.visible=false;
    parent.add(m);
  }

  update(dt:number) {
    const c=G.combat,a=c?.action,rig=G.playerRig;
    const m=this.mesh;
    const id=a?.id??'',kit=c?.weaponClass;
    if (G.titleActive || !G.player?.alive || G.paused || G.input?.gameplayEnabled===false) {
      this.previous='';
      this.banner.count=0;
      m.visible=false;
      return;
    }
    const swing=rig?.tipR && a && c.stance==='melee' &&
      /^(scim_|spear_|dag_|maul_)/.test(id) && !id.endsWith('_charge') &&
      id!=='maul_juggernaut' && id!=='maul_roar' && id!=='dag_fan';
    const e=G.threats?.duel;
    const sweep=e?.eliteId==='captain_rusk' && e.alive && !e.mounted &&
      (e.atkPh===2||e.atkPh===1 && e.actT>.93) &&
      (e.atk?.id==='rusk_feint'||e.atk?.id==='rusk_heel');
    if(!swing)this.previous='';
    if(!sweep)this.banner.count=0;
    if(!sweep&&!swing){m.visible=false;return;}
    if(dt<=0)return;
    this.now+=dt;
    this.v=this.k=0;
    this.lit=false;
    const shortTime=G.ui?.settings?.reduceMotion?.61:1;
    const brightness=.42+.58*(G.ui?.settings?.flash??1);
    if(sweep) {
      if(this.captain!==e.id||dt>.092)this.banner.count=0;
      this.captain=e.id;
      // The cut describes an arc over the ducking courier. A low
      // thrust carries only a line of light across the road.
      this.banner.record(e.bs.grip,e.bs.tip,this.now,dt);
      const high=e.atk.id==='rusk_feint';
      this.paint(this.banner,(high?.104:.082)*shortTime,high?3.23:1.25,high?.5:1,
        brightness,1.74,.51,.091);
    }
    if(swing && a)this.weapon(dt,id,a,kit,shortTime,brightness);
    m.visible=this.lit && this.k>0;
    if(!m.visible)return;
    m.geometry.setDrawRange(0,this.k);
    this.upload(this.pos,this.v);
    this.upload(this.col,this.v);
    this.upload(this.index,this.k);
  }

  private weapon(dt:number,id:string,a:NonNullable<typeof G.combat.action>,kit:string|null,
                 shortTime:number,brightness:number) {
    const c=G.combat,rig=G.playerRig;
    if(id!==this.previous || a.t<this.prior || dt>.092)this.left.count=this.right.count=0;
    this.previous=id;
    this.prior=a.t;
    const phase=actionClipTime(a.id,a.anim,a.t,a.dur,c.charge);
    const maul=kit==='maul',short=kit==='daggers',spear=kit==='spear';
    const begin=id==='spear_vault'?1.46:maul?.89:.68;
    if(phase>=begin && phase<=(id==='dag_shadowcut'?2.32:2.17)){
      this.right.take(rig.handR,rig.tipR,this.now,dt);
      if(short)this.left.take(rig.handL,rig.tipL,this.now,dt);
    }
    const duration=(maul?.13:short?.073:.101)*shortTime;
    const thrust=spear && id!=='spear_sweep';
    const root=thrust?1:maul?.66:spear?.76:short?.14:.32;
    const distanceLimit=maul?2.95:short?1:thrust?1.26:2.25;
    this.paint(this.right,duration,distanceLimit,root,brightness,maul?1.34:1.08,maul?.62:.86,maul?.24:.57);
    if(short)this.paint(this.left,duration,distanceLimit,root,brightness,.61,.97,1.12);
  }

  private upload(attr:BufferAttribute,count:number){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
  }

  private paint(edge:Edge,dur:number,limit:number,base:number,light:number,r:number,g:number,b:number){
    if(edge.count<2)return;
    const first=this.v;
    let length=0;
    for(let i=1;i<edge.count;i++){
      const s=edge.at(i-1),e=edge.at(i);
      if(this.now-s.time>=dur || length>=limit)break;
      const p=i===1?s:edge.at(i-2),q=i+1===edge.count?e:edge.at(i+1);
      const gap=s.tip.distanceTo(e.tip);
      const n=Math.min(steps,Math.max(1,Math.ceil(gap/.185)));
      for(let k=i===1?0:1;k<=n;k++) {
        const f=k/n;
        stroke(half,p.hand,s.hand,e.hand,q.hand,f);
        stroke(arc,p.tip,s.tip,e.tip,q.tip,f);
        if(k)length+=arc.distanceTo(last);
        const age=(this.now-s.time+(s.time-e.time)*f)/dur;
        const t=clamp01(1-Math.max(age,length/limit));
        const gain=light*(s.strength+(e.strength-s.strength)*f);
        const join=this.v!==first;
        if(base===1){
          // A thrust produces almost no surface across the shaft. Stretch
          // a fine glint perpendicular to the live path through the point.
          if(join)chord.subVectors(last,arc);
          else chord.subVectors(s.tip,e.tip);
          eye.subVectors(G.camera?.position??half,arc).cross(chord);
          if(!join || eye.lengthSq()>1e-9){
            if(join && eye.dot(side)<0)eye.negate();
            side.copy(eye).setLength(.045);
          }
        }
        this.row(half,arc,t,gain,base,r,g,b,join);
        if(!t)return;
        last.copy(arc);
      }
    }
  }

  private row(start:Vector3,end:Vector3,t:number,gain:number,base:number,
              r:number,g:number,b:number,join:boolean){
    const point=base===1;
    if(gain*t*t>.014)this.lit=true;
    if(point)direction.copy(side);
    else direction.subVectors(end,start);
    for(let i=0;i<per;i++) {
      const f=(point?(i-4)*.25:(bands[i]-1)*(1-base))*(.14+.86*t);
      this.pos.setXYZ(this.v,end.x+direction.x*f,end.y+direction.y*f,end.z+direction.z*f);
      const shade=point?1:.43+bands[i]*.68;
      this.col.setXYZW(this.v,r*shade,g*shade,b*shade,gain*(point?gleam[i]:levels[i])*t*t);
      if(join && i) {
        const j=this.v;
        this.index.setX(this.k++,j-per-1);this.index.setX(this.k++,j-per);this.index.setX(this.k++,j);
        this.index.setX(this.k++,j-per-1);this.index.setX(this.k++,j);this.index.setX(this.k++,j-1);
      }
      this.v++;
    }
  }
}
