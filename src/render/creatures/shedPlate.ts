// A broken valve is the same piece of nacre from the last intact pose.
// Preserve its rest coordinates for the calcite finish, but let it leave
// the body, its hit flash, and the moving creature's culling bounds.
import { Bone, BufferGeometry, Float32BufferAttribute, Matrix4, Mesh, Object3D, Quaternion, Vector3 } from 'three';
import { G } from '../../core/g';
import { BeastModel, makeBeastMaterial, ramp } from './beastKit';

const cache = new WeakMap<BufferGeometry, Map<number, BufferGeometry>>();
function plateGeometry(model:BeastModel, bone:number) {
  const source=model.geometry;
  let parts=cache.get(source);
  if(!parts)cache.set(source,parts=new Map());
  let part=parts.get(bone);
  if(part)return part;
  part=new BufferGeometry();
  const skin=source.attributes.skinIndex, index=source.index!;
  const ids:number[]=[], triangles:number[]=[];
  const local=new Map<number,number>();
  // Both scutes and all four teeth use a single rigid bind.
  for(let k=0;k<index.count;k+=3){
    if(skin.getX(index.getX(k))!==bone)continue;
    for(let j=k;j<k+3;j++) {
      const id=index.getX(j);
      let n=local.get(id);
      if(n==null){n=ids.length;ids.push(id);local.set(id,n);}
      triangles.push(n);
    }
  }
  for(const name of ['position','normal','color','aGlow','valve']) {
    const a=source.attributes[name], stride=a.itemSize;
    const values=new Float32Array(stride*ids.length);
    for(let j=0;j<ids.length;j++)
      for(let k=0;k<stride;k++) values[stride*j+k]=a.array[stride*ids[j]+k];
    part.setAttribute(name,new Float32BufferAttribute(values,stride));
  }
  part.setIndex(triangles);
  parts.set(bone,part);
  return part;
}

const inverse=new Matrix4(), omega=new Quaternion(), delta=new Vector3(), normal=new Vector3();
const sample=(x:number,z:number)=>G.terrain?.heightAt(x,z)??0;

export class ShedPlate {
  private readonly mesh;
  private readonly centre:Vector3;
  private readonly spinAxis=new Vector3();
  private readonly speed=new Vector3();
  private readonly rot=new Quaternion();
  private readonly point=new Vector3();
  private readonly scale=new Vector3();
  private readonly startRest=new Quaternion();
  private readonly endRest=new Quaternion();
  private readonly shift=new Matrix4();
  private age=Infinity;
  private contact=-1;

  constructor(model:BeastModel, private readonly bone:Bone,private readonly side:number){
    const index=model.rig.names.indexOf(bone.name);
    const {material}=makeBeastMaterial(model.mat);
    this.mesh=new Mesh(plateGeometry(model,index),material);
    this.mesh.name='Detached nacre · '+bone.name;
    this.mesh.castShadow=this.mesh.receiveShadow=true;
    this.mesh.matrixAutoUpdate=false;
    this.mesh.visible=false;
    this.centre=new Vector3(side*1.266,1.641,.282);
    this.shift.makeTranslation(-this.centre.x,-this.centre.y,-this.centre.z);
  }

  attach(root:Object3D) {root.add(this.mesh);}
  dispose(){this.mesh.material.dispose();this.mesh.removeFromParent();}

  /** Capture the hinge transform after all torso and shell posing. */
  follow(bind:Matrix4) {
    this.mesh.visible=false;
    this.age=this.contact=-1;
    inverse.multiplyMatrices(this.bone.matrixWorld,bind);
    this.point.copy(this.centre).applyMatrix4(inverse);
    inverse.decompose(delta,this.rot,this.scale);
  }

  step(dt:number) {
    if(this.age>=2.9){this.mesh.visible=false;return;}
    const root=this.mesh.parent!;
    if(this.age<0) {
      this.age=0;
      this.mesh.visible=true;
      this.speed.set(1.83*this.side,4.22,1.42).applyQuaternion(root.getWorldQuaternion(omega));
      this.spinAxis.set(.58,.83,-this.side).transformDirection(root.matrixWorld);
    } else if(this.contact<0) {
      this.point.addScaledVector(this.speed,dt);
      this.point.y-=8.5*dt*dt;
      this.speed.y-=17*dt;
      this.rot.premultiply(omega.setFromAxisAngle(this.spinAxis,7.82*dt));
      const floor=this.support();
      if(this.speed.y<0&&this.point.y<=floor) {
        this.contact=this.age;
        this.point.y=floor;
        this.startRest.copy(this.rot);
        // Bring the nearer face to rest against the grade, teeth proud.
        delta.set(this.side,.443,-.071).normalize().applyQuaternion(this.rot);
        if(delta.dot(normal)<0)delta.negate();
        this.endRest.setFromUnitVectors(delta,normal).multiply(this.rot);
        const {x,z}=this.point;
        G.events?.emit('fx:spawn',{kind:'sand_puff',x,z,y:sample(x,z),scale:.64});
      }
    } else if(this.age-this.contact<.5) {
      const t=this.age-this.contact;
      this.rot.slerpQuaternions(this.startRest,this.endRest,ramp(t,0,.29));
      this.point.y=this.support()+.055*Math.sin(Math.PI*Math.min(t/.18,1))-.09*ramp(t,0,.45);
    }
    // The plate sinks into loose sand as the wake subsides.
    delta.copy(this.point);
    delta.y-=2.28*this.scale.y*ramp(this.age,1.82,2.89);
    this.mesh.matrix.compose(delta,this.rot,this.scale).multiply(this.shift);
    this.mesh.matrix.premultiply(inverse.copy(root.matrixWorld).invert());
    this.mesh.matrixWorldNeedsUpdate=true;
    this.age+=dt;
  }

  /** Support the actual tooth or scute touching the tangent plane. */
  private support(){
    const {x,z}=this.point, p=this.mesh.geometry.attributes.position;
    normal.set(sample(x-.38,z)-sample(x+.38,z),.76,sample(x,z-.38)-sample(x,z+.38)).normalize();
    delta.copy(normal).applyQuaternion(omega.copy(this.rot).invert()).multiply(this.scale);
    let lo=Infinity;
    for(let i=0;i<p.count;i++)
      lo=Math.min(lo,p.getX(i)*delta.x+p.getY(i)*delta.y+p.getZ(i)*delta.z);
    return sample(x,z)+(this.centre.dot(delta)-lo)/normal.y;
  }
}
