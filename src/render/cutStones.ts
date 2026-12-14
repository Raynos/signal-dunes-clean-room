// The two sides of the cutting lip throw salt, clay and grit. Each grain
// leaves the bank at one place and keeps that velocity even after the head
// has moved. The wake clock also freezes the spray during a hit pause.
import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, Vector3,
  type BufferAttribute, type Scene } from 'three';
import { clamp, mulberry32, smoothstep } from '../core/math';
import type { WakeField } from '../combat/wakes';
import { G } from '../core/g';
import { atmo } from './atmosphere';
import { splinter } from './breakFragments';

const COUNT=232, CAP=COUNT*2;
const rand=mulberry32(0x358b66);
const stone=[0x552e20,0x81462f,0x663220,0xffe5ac,0xb56534,0x783422,0xffdb8e];
const seeds=Array.from({length:COUNT},(_,i)=>({
  side:i%2===1?1:-1, spread:rand(), offset:rand(),
  period:.42+rand()*.079, toss:.22+.78*rand(), fwd:rand(), splay:rand(),
  tilt:new Vector3(rand()-.5,rand()-.5,rand()-.5).normalize(),
  spin:rand()*40-20, tint:new Color(stone[i%stone.length]).multiplyScalar(.74+.79*rand()),
  size:.025+.108*rand()**2, cut:.58+rand()*.37,
}));

export class CutStones {
  readonly mesh=new InstancedMesh(splinter(),atmo(new MeshStandardMaterial({
    vertexColors:true,roughness:.63,metalness:0,
  }),{rim:.2}),CAP);
  private readonly m=new Matrix4();
  private readonly p=new Vector3();
  private readonly q=new Quaternion();
  private readonly scale=new Vector3();
  constructor(scene:Scene) {
    const m=this.mesh;
    m.name='Wake • thrown crust';
    m.visible=false;
    m.castShadow=m.receiveShadow=true;
    m.frustumCulled=false;
    m.count=0;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.setColorAt(0,new Color());
    m.instanceColor!.setUsage(DynamicDrawUsage);
    scene.add(m);
  }

  update(field:WakeField|undefined, pos:BufferAttribute, grain:BufferAttribute, first:number) {
    const m=this.mesh;
    m.visible=false;
    m.count=0;
    if(!field||G.ui?.settings?.reduceMotion)return first;
    let count=0,used=first;
    const eye=G.camera?.position;
    for(const w of field.list) {
      if(!w.throwing || w.tip<=0 || w.age>=w.length/w.speed+.50)continue;
      const x=w.cut.x+w.dx*w.tip,z=w.cut.z+w.dz*w.tip;
      if(eye && (eye.x-x)**2+(eye.z-z)**2>61*61)continue;
      const n=G.quality?.isMobile?166:COUNT;
      for(let i=0;i<n&&count<CAP;i++) {
        const k=seeds[i];
        const t=(w.age/k.period+k.offset)%1*k.period, s=(w.age-t)*w.speed;
        if(s<.04 || s>w.length)continue;
        const u=smoothstep(.04,1.57,s)*smoothstep(.07,1.66,w.length-s);
        const side=k.side*(.35+.61*k.spread);
        const across=w.shift[clamp(Math.round(s/w.step),0,w.rows)]+side*w.frontWidth*.5;
        const fwd=s+.11-.32*side*side;
        const a=w.cut.x+w.dx*fwd-w.dz*across, b=w.cut.z+w.dz*fwd+w.dx*across;
        const base=G.terrain.heightAt(a,b)+w.frontHeight*u*(.92-.29*k.spread);
        // A few flakes skip ahead of the tooth. Heavy chips peel out
        // sideways, then fall behind it in the slower slipstream.
        const flight=w.speed*(.43+.82*k.fwd);
        const peel=k.side*(1.62+5.49*k.splay)*u;
        const dx=w.dx*flight-w.dz*peel,dz=w.dz*flight+w.dx*peel;
        // Launch along the tangent so uphill and downhill throws carry
        // similar distances in space above the bed.
        const slope=(G.terrain.heightAt(a+dx*.06,b+dz*.06)-G.terrain.heightAt(a,b))/.06;
        const dy=slope+u*(1.68+6.06*k.toss);
        const p=this.p.set(a+dx*t,base+(dy-15*t)*t,b+dz*t);
        const height=p.y-G.terrain.heightAt(p.x,p.z);
        if(height<.02)continue;
        const fade=smoothstep(.02,.17,height)*smoothstep(.0,.09,k.period-t)*(eye?smoothstep(.55,1.64,p.distanceTo(eye)):1);
        const size=k.size*fade*u*(w.cut.kind==='fin' ? .73 : 1);
        if(size<.004)continue;
        const q=this.q.setFromAxisAngle(k.tilt,k.spin*(t+k.offset));
        this.scale.set(size,size*k.cut,size*(1.24-k.cut*.3));
        m.setMatrixAt(count,this.m.compose(p,q,this.scale));
        m.setColorAt(count++,k.tint);
        // The fine spray loses speed before the stones reach the ground.
        for(let j=1;j<=4 && used<pos.count;j++){
          const dt=j*.012;
          if(dt>=t)break;
          const f=fade*u*(1-j*.17);
          pos.setXYZ(used,p.x-dx*dt,p.y-(dy-30*t+15*dt)*dt,p.z-dz*dt);
          grain.setXYZ(used++,size*(1.4+j*.39),.65+.54*k.offset,f*.42);
        }
      }
    }
    m.count=count;
    if(count){
      m.instanceMatrix.needsUpdate=m.instanceColor!.needsUpdate=true;
      m.visible=true;
    }
    return used;
  }
}
