import * as THREE from 'three';
import type { HuntRecord } from '../quests/bounties';
import { REPEAT_BOUNTIES, THREADS } from '../quests/content/bounties';

const turns=21, sides=5, capacity=12, rings=turns+1;
const size=capacity*rings*sides;
const tau=Math.PI*2;
const dye=REPEAT_BOUNTIES.map(b=>new THREE.Color(THREADS[b.id]));
const silk=new THREE.Color(0xffe5a1);
const origin=new THREE.Vector3(),axis=origin.clone(),radial=axis.clone(),side=axis.clone();
const t=axis.clone(),n=axis.clone(),v=axis.clone(),p=axis.clone(),q=axis.clone();
const centres=Array.from({length:rings},()=>new THREE.Vector3());

/** Two turns, caught back over the first one, ending in two loose tips.
 * Walk the actual cast curve in metres. Knots stay beside the throwing
 * hand and slip into its grip as the player gathers in the lash. */
export class LashKnots {
  private readonly pos=new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly normal=new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly color=new THREE.BufferAttribute(new Float32Array(size*3),3).setUsage(THREE.DynamicDrawUsage);
  private readonly order=new Int8Array(capacity).fill(-1);
  readonly mesh:THREE.Mesh;
  constructor(material:THREE.Material|THREE.Material[]){
    const g=new THREE.BufferGeometry();
    const idx:number[]=[];
    for(let k=0;k<capacity;k++)for(let j=0;j<turns;j++)for(let i=0;i<sides;i++){
      const o=(k*rings+j)*sides,a=o+i,b=o+(i+1)%sides;
      idx.push(a,b,a+sides,b,b+sides,a+sides);
    }
    g.setAttribute('position',this.pos);
    g.setAttribute('normal',this.normal);
    g.setAttribute('color',this.color);
    g.setIndex(idx);g.setDrawRange(0,0);
    this.mesh=new THREE.Mesh(g,material);
    this.mesh.frustumCulled=false;
    this.mesh.name='Lastwater • mastery knots';
    this.mesh.visible=false;
  }

  update(spine:THREE.Vector3[],cam:THREE.Vector3,now:number,fade:number,records?:Readonly<Record<string,HuntRecord>>){
    const g=this.mesh.geometry;
    g.setDrawRange(0,0);this.mesh.visible=false;
    if(!records||fade<=0)return;
    let k=0,segment=1,at=0,dirty=false;
    // Represent every mastered contract before doubling a colour. The
    // board retains the full tally even after the dressed section fills.
    for(let layer=0;layer<capacity&&k<capacity;layer++){
      const before=k;
      for(let d=0;d<REPEAT_BOUNTIES.length&&k<capacity;d++){
        if((records[REPEAT_BOUNTIES[d].id]?.stamps??0)<=layer)continue;
        const station=.41+.29*k;
        let len=0;
        for(;segment<spine.length;segment++){
          len=spine[segment].distanceTo(spine[segment-1]);
          if(len>.00001&&at+len>=station)break;
          at+=len;
        }
        if(segment===spine.length)break;
        origin.lerpVectors(spine[segment-1],spine[segment],(station-at)/len);
        if(origin.distanceToSquared(spine[spine.length-1])<.11)break;
        axis.subVectors(spine[segment],spine[segment-1]).normalize();
        radial.set(-axis.z,0,axis.x);
        if(radial.lengthSq()<.00001)radial.set(1,0,0);
        radial.normalize();
        side.crossVectors(axis,radial);
        const scale=(1+Math.min(.48,cam.distanceTo(origin)*.022))*fade;
        const roll=2.38*k+.15*Math.sin(6*now+k);
        for(let j=0;j<=turns;j++){
          const u=(j-3)/(turns-6);
          const ends=Math.max(0,-u,u-1)*5;
          const a=roll+tau*(2.22*THREE.MathUtils.clamp(u,0,1)+.05*ends);
          const r=scale*(.056+.015*Math.sin(2*a)+ends*(.134+.018*Math.sin(8*now+k)));
          centres[j].copy(origin).addScaledVector(axis,scale*(.114*(u-.5)+.014*Math.sin(a)))
            .addScaledVector(radial,r*Math.cos(a)).addScaledVector(side,r*Math.sin(a));
          centres[j].y-=ends*ends*.054*scale;
        }
        const paint=this.order[k]!==d;
        if(paint){this.order[k]=d;dirty=true;}
        for(let j=0;j<=turns;j++){
          const edge=Math.min(j,turns-j);
          const r=scale*(edge===0?.004:edge===1?.021:.03);
          t.subVectors(centres[Math.min(turns,j+1)],centres[Math.max(0,j-1)]).normalize();
          n.crossVectors(t,axis).normalize();v.crossVectors(t,n);
          for(let i=0;i<sides;i++){
            const f=(k*rings+j)*sides+i,a=i*tau/sides;
            q.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a));
            this.normal.setXYZ(f,q.x,q.y,q.z);
            p.copy(centres[j]).addScaledVector(q,r);
            this.pos.setXYZ(f,p.x,p.y,p.z);
            if(paint){
              const c=edge===1||edge===8?silk:dye[d];
              const value=edge===2?.29:(i+j)%5===0?.65:1.3;
              this.color.setXYZ(f,c.r*value,c.g*value,c.b*value);
            }
          }
        }
        k++;
      }
      if(k===before||segment>=spine.length)break;
    }
    if(k){
      g.setDrawRange(0,k*turns*sides*6);
      this.normal.needsUpdate=this.pos.needsUpdate=true;
      if(dirty)this.color.needsUpdate=true;
      this.mesh.visible=true;
    }
  }
}
