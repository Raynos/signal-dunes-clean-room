// The answering Voices. One radius read from the actual release, one filament
// per earned Voice. The perimeter is the full range even in the wind-up.
// It brightens on the hit. The tails run out afterwards, doing no more damage.
import { BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Mesh,MeshBasicMaterial,Vector3,type Object3D } from 'three';
import { G } from '../core/g';
import { clamp01,lerp } from '../core/math';
import { raycastWorld } from '../core/physics';
import { VOICE_COLOR } from '../dungeon/signals';
import { SIGNAL_BURST as B } from '../rpg/moves';

const voices=['erg','marrow','glass','high'].map(id=>new Color(VOICE_COLOR[id]));
const steps=128,width=6,strip=(steps+1)*width;
const triangles=steps*(width-1)*2;
const turn=Math.PI*2;
const tethered=(elapsed:number)=>elapsed<.23;
const dye=new Color();
const tip=new Vector3();

export class SignalChord {
  private readonly pos=new BufferAttribute(new Float32Array(strip*6*3),3).setUsage(DynamicDrawUsage);
  private readonly col=new BufferAttribute(new Float32Array(strip*6*4),4).setUsage(DynamicDrawUsage);
  readonly mesh:Mesh<BufferGeometry,MeshBasicMaterial>;
  private readonly centre=new Vector3();
  private readonly survey=new Vector3();
  private readonly close=new Float32Array(steps);
  private readonly bed=new Float32Array(steps);
  private readonly edge=new Float32Array(steps);
  private readonly hands=[new Vector3(),new Vector3()];
  private voices=0;
  private radius=0;
  private elapsed=-1;
  private yaw=0;
  private gather=false;

  constructor(parent:Object3D){
    const geo=new BufferGeometry(),indices=[];
    geo.setAttribute('position',this.pos);
    geo.setAttribute('color',this.col);
    for(let n=0;n<=5;n++)for(let i=0;i<steps;i++)for(let j=0;j<width-1;j++){
      const k=n*strip+i*width+j;
      indices.push(k,k+1,k+width,k+width,k+1,k+width+1);
    }
    geo.setIndex(indices);
    this.mesh=new Mesh(geo,new MeshBasicMaterial({
      vertexColors:true,transparent:true,depthWrite:false,side:DoubleSide,fog:false,
      polygonOffset:true,polygonOffsetFactor:-1,forceSinglePass:true,
    }));
    this.mesh.renderOrder=12;
    this.mesh.visible=false;
    this.mesh.frustumCulled=false;
    parent.add(this.mesh);
  }

  emit(gather:boolean,x:number,y:number,z:number,radius:number){
    this.radius=radius;
    this.voices=Math.max(1,B.radius.indexOf(radius));
    this.centre.set(x,y,z);
    this.yaw=G.motor.yaw;
    this.elapsed=0;
    this.gather=gather;
    this.measure();
  }

  // Follow support, including the Undercroft and the spire steps. Fade out
  // across a rim instead of stretching a skirt to the next storey.
  private measure(){
    const p=this.centre;
    this.survey.copy(p);
    for(let i=0;i<steps;i++){
      const t=i/steps*turn;
      const x=p.x+Math.sin(t)*this.radius,z=p.z+Math.cos(t)*this.radius;
      const hit=G.physics&&raycastWorld(x,p.y+2.5,z,0,-1,0,6);
      const rise=(hit?.hit?hit.y:G.terrain.heightAt(x,z))-p.y;
      this.bed[i]=p.y+.12+Math.min(2.4,Math.max(-2.5,rise));
      this.edge[i]=clamp01((2.45-Math.abs(rise))/.58);
      const cx=p.x+Math.sin(t)*2,cz=p.z+Math.cos(t)*2;
      const near=G.physics&&raycastWorld(cx,p.y+1.25,cz,0,-1,0,3);
      this.close[i]=near?.hit?near.y+.074:p.y+.13;
    }
  }

  update(dt:number){
    const m=this.mesh;
    if(this.elapsed<0)return;
    const a=G.combat?.action;
    if(G.titleActive||!G.player?.alive||(this.gather&&a?.id!==B.id)){
      m.visible=false;this.elapsed=-1;
      return;
    }
    const duration=G.ui?.settings?.reduceMotion?.36:.58;
    if(!this.gather&&this.elapsed>duration){
      m.visible=false;this.elapsed=-1;
      return;
    }
    const p=this.centre;
    if(this.gather){
      p.copy(G.motor.pos);
      if(p.distanceToSquared(this.survey)>.28)this.measure();
    }
    if(this.gather||this.elapsed===0||(a?.id===B.id&&tethered(this.elapsed))){
      const rig=G.playerRig;
      if(rig?.handL&&rig?.handR){
        rig.handL.getWorldPosition(this.hands[0]);
        rig.handR.getWorldPosition(this.hands[1]);
      }else{
        for(const hand of this.hands)hand.set(p.x,p.y+1.24,p.z);
      }
    }
    const t=clamp01(this.gather?(a?.t??this.elapsed)/B.windup:this.elapsed/duration);
    const power=this.gather?clamp01(t*5)*(.38+.45*t):1-t*t;
    const gain=.45+.55*(G.ui?.settings?.flash??1);
    this.perimeter(t,power,gain);
    this.chime(t,power,gain);
    for(let i=0;i<this.voices;i++)this.filament(i,t,power,gain);
    m.geometry.setDrawRange(0,(this.voices+2)*triangles*3);
    m.visible=true;
    this.pos.needsUpdate=this.col.needsUpdate=true;
    this.elapsed+=dt;
  }

  private perimeter(t:number,power:number,gain:number){
    const p=this.centre;
    const impact=this.gather?0:(1-t)**3;
    const secs=this.gather?-.55*(1-t):.58*t;
    for(let i=0;i<=steps;i++){
      const a=turn*i/steps,u=i%steps;
      const x=Math.sin(a),z=Math.cos(a);
      const crest=.5+.5*Math.cos(a*16-secs*12);
      const bell=.5+.5*Math.cos(a*4+secs*10);
      const voice=voices[Math.floor(i/steps*this.voices)%this.voices];
      const light=1+gain*(.35*crest+1.55*impact);
      const alpha=power*this.edge[u];
      const h=.035+impact*(.22+.36*bell*crest);
      for(let j=0;j<width;j++){
        const r=this.radius-(j===0?.86:j===1?.29:j===2?.13:j===3?.048:j===4?.01:0);
        const k=i*width+j;
        const ridge=j===2||j===3;
        const lift=j===2?h:j===3?h*.72:0;
        this.pos.setXYZ(k,p.x+x*r,this.bed[u]+lift,p.z+z*r);
        if(ridge)this.col.setXYZW(k,voice.r*light,voice.g*light,voice.b*light,alpha);
        else this.col.setXYZW(k,.09,.12,.17,j===0||j===5?0:alpha*.71);
      }
    }
  }

  // A contact under the boots stays visible when the boundary is behind
  // the player. As the arms open it travels out to the footprint and fades.
  private chime(t:number,power:number,gain:number){
    const centre=this.centre;
    const progress=this.gather?0:1-(1-t)**2;
    const r=this.gather?1.95-1.15*t:lerp(.8,this.radius,progress);
    const pulse=this.gather?.4*t:(1-t)**2;
    const glow=gain*(1.07+2.08*pulse);
    const shade=power*(this.gather?.73:.98);
    for(let i=0;i<=steps;i++){
      const a=turn*i/steps,u=i%steps;
      const x=Math.sin(a),z=Math.cos(a);
      const key=Math.min(this.voices-1,Math.floor(i*this.voices/steps));
      const c=voices[key];
      const harmonics=.5+.5*Math.sin(a*(8+this.voices*2)+t*6);
      const keyline=i%8===0||i%8===1;
      const rise=Math.sqrt(progress)*(.06+.12*harmonics);
      const ripple=(.028+.023*pulse)*Math.sin(a*5+t*7)*Math.sin(a*3-t*11);
      const clip=r<=2?1:lerp(1,this.edge[u],progress);
      const y=r<=2?lerp(centre.y+.082,this.close[u],r*.5):
        lerp(this.close[u],this.bed[u],(r-2)/(this.radius-2));
      for(let j=0;j<width;j++){
        const k=(this.voices+1)*strip+i*width+j;
        const d=(j===0?-.19:j===1?-.07:j===2?-.028:j===3?.005:j===4?.047:.11)*(1+.55*progress);
        const wire=j===2||j===3;
        const lift=(j===3?1:j===2?.6:j===5?.18:0)*(.026+rise);
        this.pos.setXYZ(k,centre.x+x*(r+d+ripple),y+lift,centre.z+z*(r+d+ripple));
        const shine=glow*(keyline?1.95:.88+.33*harmonics);
        if(wire)this.col.setXYZW(k,c.r*shine,c.g*shine,c.b*shine,clip*shade);
        else this.col.setXYZW(k,.026,.018,.08,clip*shade*(j===0||j===5?0:.72));
      }
    }
  }

  private filament(n:number,t:number,power:number,gain:number){
    const p=this.centre;
    const colour=voices[n],hand=this.hands[n%2];
    const side=n%2?1:-1;
    const spin=side*(G.ui?.settings?.reduceMotion?.29:1);
    const bow=G.combat?.stance==='ranged';
    // A first-person archer looks over the near edge. Lead a strand
    // along either flank of the bow so an early one-Voice cast still reads.
    const final=bow?G.cam.yaw+side*(n<2?2.72:2.27):this.yaw+side*(n<2?1.71:2.41);
    const wind=this.gather?1-t:0;
    const travel=this.gather?0:clamp01(t*1.5);
    const end=clamp01(.38+.62*wind+.84*Math.sqrt(travel));
    const loose=clamp01((this.elapsed-.23)/.18)*(this.gather?0:1);
    for(let i=0;i<=steps;i++){
      const u=i/steps,v=lerp(loose,end,u);
      const a=final+spin*(bow?.11*Math.sin(wind*4+n+v*12):.26*wind-.32*v+.37*Math.sin(v*7.1+wind*3+n*.38));
      const x=Math.sin(a),z=Math.cos(a);
      const toHand=clamp01(1-v*3);
      const gainAtHand=toHand*toHand;
      const h=v*steps;
      const bed=(a/turn-Math.floor(a/turn))*steps;
      const j=Math.floor(bed)%steps,k=(j+1)%steps;
      const y=lerp(this.bed[j],this.bed[k],bed-Math.floor(bed));
      const line=Math.sin(v*Math.PI);
      const packet=Math.max(0,Math.cos(14*v+turn*(1-wind-travel)+n))**5;
      const arc=((n<2?.41:.96)+.21*packet+.13*wind+.29*Math.cos(.08*h+n))*line;
      const light=(.38+.62*gain)*(1.12+packet*2.41+.74*(1-u));
      const dyeLevel=.81+.19*packet;
      dye.copy(colour).multiplyScalar(light);
      const opacity=(bow?Math.sqrt(power):power)*clamp01((1-u)*6)*clamp01(.28+u*10)*dyeLevel*
        (1-v*v*(1-this.edge[j]))*(bow?clamp01(v*6-.26):1);
      const r=bow?lerp(1.6,this.radius,v*v):lerp(5.48,this.radius,v*v)*v;
      const lift=bow?.73+.35*Math.sin(v*7+n+wind*3):arc;
      const floor=bow?lerp(p.y+.44,y,v*v*v):lerp(p.y+.38,y,v);
      tip.set(p.x+x*r,floor+lift+.06,p.z+z*r).lerp(hand,gainAtHand);
      const size=(.029+.029*packet+.006*v)*(1-.75*loose)*clamp01(.47+u*5)*(bow&&n>0?.58:1);
      for(let q=0;q<width;q++){
        const d=(q===0?-3:q===1?-1.1:q===2?-.45:q===3?.45:q===4?1.1:3)*size;
        const at=(n+1)*strip+i*width+q;
        this.pos.setXYZ(at,tip.x+z*d*.5,tip.y+d,tip.z-x*d*.5);
        if(q===2||q===3)this.col.setXYZW(at,dye.r,dye.g,dye.b,opacity);
        else this.col.setXYZW(at,.014,.014,.062,opacity*(q===0||q===5?0:bow?.94:.68));
      }
    }
  }
}
