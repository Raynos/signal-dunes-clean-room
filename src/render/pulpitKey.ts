import * as THREE from 'three';
import type { CreaturePose } from '../core/contracts';
import type { HumanoidBody } from '../entities/humanoidBody';
import { REST } from '../entities/humanoidKit';
import { keyRing } from '../entities/roadBelt';
import { Batch, M, S, latheGeo } from '../world/dressing/kit';

const copper={color:0x8b401e,color2:0xe88035,surf:S.METAL};
const brass={color:0xc98133,color2:0xffdc89,surf:S.METAL};
const worn={color:0xf0bb67,color2:0xffeaaf,surf:S.METAL};
const dark={color:0x491d18,color2:0x752823,surf:S.METAL};

// The same circular bow, copper lip, single tooth and stamped lozenge as
// pulpit_key in the pack. Everything below the stitched tab can come away.
function casting(material:THREE.Material) {
  const b=new Batch(34);
  b.add(new THREE.TorusGeometry(.022,.0037,6,18),M(0,-.019,0,Math.PI/2),copper);
  const centre=M(0,-.051,0,0,-Math.PI/2);
  b.add(latheGeo([[.045,-.006],[.048,-.003],[.048,.002],[.046,.006],[.036,.006],
    [.035,.004],[.035,-.004],[.036,-.006],[.045,-.006]],24),centre,copper);
  b.add(latheGeo([[.0355,-.006],[.037,-.003],[.037,.006],[.034,.009],[.019,.009],[.015,.006],
    [.015,-.005],[.017,-.008],[.0355,-.006]],24),centre,brass);
  for (const radius of [.035,.019]) b.add(new THREE.TorusGeometry(radius,.0015,5,24),M(0,-.051,-.009),worn);
  for(const s of [-1,1]) b.cyl(s*.029,-.066,-.008,.0045,.005,.004,{...worn,seg:8,rx:-Math.PI/2});
  b.cyl(0,-.193,0,.012,.010,.104,{...brass,seg:8});
  b.beam(-.004,-.092,-.011,-.004,-.186,-.009,.0025,worn);
  b.box(-.028,-.165,0,.052,.020,.017,{...brass,rz:-.12,center:true,taper:.08});
  b.box(-.048,-.164,0,.006,.019,.018,{...worn,rz:-.12,center:true});
  for(const h of [-.106,-.099,-.184]) b.cyl(0,h,0,.014,.014,.004,{...(h===-.099?dark:worn),seg:10});
  for(const [r,col,z] of [[.015,worn,-.010],[.010,dark,-.012]] as const) {
    b.cyl(.018,-.026,z,r,r,.003,{...col,seg:4,rx:-Math.PI/2});
  }
  for (let i=0;i<12;i++) {
    const a=Math.PI*(i-5.5)/9;
    b.box(Math.sin(a)*.025,-.051-Math.cos(a)*.025,-.009,.002,.007,.001,
      {...(i%2?copper:dark),rz:a,center:true});
  }
  // Keep the same worn brass response as the brow. A separate object lets
  // it leave the belt without replacing the rig or changing its draw range.
  const mesh=b.build(material,'Pulpit Key');
  const g=mesh.geometry;
  g.setAttribute('aFin',new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count).fill(6),1));
  g.deleteAttribute('aUv');
  g.deleteAttribute('aSurf');
  mesh.castShadow=false;
  return mesh;
}

/** A solid casting pivots from one vertex of the leather instead of stretching
 * with the tunic. Evaluate the same two bone weights in hip-local space. */
export class PulpitKey {
  private readonly mesh:THREE.Mesh;
  private readonly at=new THREE.Vector3();
  private readonly thigh=new THREE.Vector3();
  private readonly weight:number;

  constructor(private readonly body:HumanoidBody){
    this.mesh=casting(body.material);
    const {at,spine}=keyRing(body.outfit.build);
    this.at.fromArray(at).multiplyScalar(.001).y-=REST.hips[1];
    this.weight=spine;
    body.bones.hips.add(this.mesh);
    this.update({dead:-1});
  }

  update(p:Pick<CreaturePose,'dead'>){
    const m=this.mesh;
    m.visible=p.dead<0;
    if(!m.visible)return;
    const {spine,thighR}=this.body.bones;
    m.position.copy(this.at).sub(spine.position).applyQuaternion(spine.quaternion)
      .add(spine.position).lerp(this.at,1-this.weight);
    // The shaft rides the advancing leg when seated or stepping into a turn.
    const t=this.thigh.set(0,-1,0).applyQuaternion(thighR.quaternion);
    const lift=Math.max(0,Math.atan2(.44*t.x-.898*t.z,-t.y));
    m.rotation.set(.17+.84*lift,-.46,-.13+.16*t.x,'YXZ');
    m.updateMatrix();
  }

  dispose(){
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
  }
}
