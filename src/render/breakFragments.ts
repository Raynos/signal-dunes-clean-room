// The small dust flecks remain in the alpha batch. The pieces big enough
// to turn an edge to the sun share one opaque draw, including during a hit.
import { BufferGeometry, Color, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh,
  Matrix4, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { G } from '../core/g';
import { mulberry32 } from '../core/math';
import { raycastWorld } from '../core/physics';
import { atmo } from './atmosphere';

const count = 44;
const up = new Vector3(0,1,0);
const pigments = {
  chitin:[0xffdda0,0xf4e5c9,0x416870,0xc69662,0x975037],
  glass_shards:[0x68318e,0xecd9ff,0x858ae7,0xbb73e8,0x84d2ed],
  stone_chips:[0x714533,0x9c6843,0xc58951,0xd7ab7c,0x5c3f33],
};
type FragmentSource = keyof typeof pigments;

// A lenticular flake with one long edge and a dark underside. The same
// fracture becomes a thin splinter of crystal or a thicker wedge of stone.
export function splinter() {
  const rim = [[-.63,-.39],[.18,-.54],[1,.03],[-.09,.52],[-.77,.31],[-.82,-.08]];
  const pos:number[]=[], color:number[]=[];
  const bed = rim.map(([x,z])=>new Vector3(x,0,z));
  const high = new Vector3(-.26,.53,-.13), low = new Vector3(-.14,-.36,.08);
  const tri = (a:Vector3,b:Vector3,d:Vector3,k:number)=>{
    for(const p of [a,b,d]){
      pos.push(p.x,p.y,p.z);
      const v = p.x > .9 ? 1.42 : k;
      color.push(v,v,v);
    }
  };
  for (let i=0; i<bed.length; i++) {
    const a = bed[i], b = bed[(i+1)%bed.length];
    tri(b,a,high,i===0 ? 1.36 : .85);
    tri(a,b,low,i===4 ? .62 : .26);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(pos,3));
  g.setAttribute('color',new Float32BufferAttribute(color,3));
  g.computeVertexNormals();
  return g;
}

class Chip {
  p = new Vector3();
  size = new Vector3();
  v = new Vector3();
  axis = new Vector3();
  spin = new Quaternion();
  tint = new Color();
  speed = 0;
  restitution = 0;
  age = 0;
  lifetime = 0;
  bounced = false;
  still = false;
}


export class BreakFragments {
  readonly mesh = new InstancedMesh(splinter(),atmo(new MeshStandardMaterial({
    vertexColors:true,roughness:.38,metalness:.04,
  }),{rim:.24}),count);
  private readonly slots = Array.from({length:count},()=>new Chip());
  private readonly rand = mulberry32(6802377);
  private readonly matrix = new Matrix4();
  private readonly delta = new Vector3();
  private readonly n = new Vector3();
  private readonly q = new Quaternion();
  private used = 0;
  private inside = false;

  constructor() {
    const m = this.mesh;
    m.name = 'Broken shell, glass and stone';
    m.visible = false;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.count = 0;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    // Allocate the colour attribute before shader warm-up.
    m.setColorAt(0,new Color());
    m.instanceColor!.setUsage(DynamicDrawUsage);
  }

  release(kind: FragmentSource, x:number, y:number, z:number, strength:number, dx=0, dy=0, dz=0) {
    if (G.ui?.settings?.reduceMotion || !G.physics) return;
    const from = G.camera?.position;
    if (from && (x-from.x)**2+(y-from.y)**2+(z-from.z)**2>63*63) return;
    const glass = kind==='glass_shards', shell = kind==='chitin';
    if (strength<(glass ? .8 : shell ? 1.75 : 1.49)) return;
    // A hit just after a door transition can precede the next draw.
    if (this.inside !== !!G.dungeon?.inside) this.used=0;
    const n = Math.min(count-this.used, Math.round((glass ? 13 : shell ? 17 : 10)*(G.quality?.particles??1)));
    const rand = this.rand, palette = pigments[kind];
    const push = Math.max(1,Math.hypot(dx,dz));
    const base = rand()*Math.PI*2;
    this.inside = !!G.dungeon?.inside;
    for (let i=0; i<n; i++) {
      const b = this.slots[this.used++];
      const a = base+2.399963*i, r = rand();
      const sx = Math.cos(a), sz = Math.sin(a);
      const size = (glass ? .225 : shell ? .17 : .195)*(.42+.84*r*r)*Math.min(1.56,.76+strength*.27);
      const speed = (2.2+rand()*4.1)*(1.27-.46*r);
      b.p.set(x,y+.037,z);
      b.v.set(speed*(sx*.77+dx/push*.82),2.4+rand()*4.4+dy*.61,speed*(sz*.77+dz/push*.82));
      b.tint.setHex(palette[i%palette.length]).multiplyScalar(.82+rand()*.56);
      b.size.set(size,size*(glass ? .32 : shell ? .26 : .89),size*(glass ? .53 : 1.14));
      b.axis.set(sz,.83-rand()*1.66,-sx).normalize();
      b.spin.setFromAxisAngle(b.axis,rand()*6.28);
      b.speed = (7+rand()*17)*(i%2?1:-1);
      b.restitution = glass ? .39 : shell ? .21 : .28;
      b.lifetime = 1.07+rand()*.69;
      b.age = 0;
      b.bounced = b.still = false;
    }
  }


  private flight(b:Chip, dt:number) {
    // Sweep the whole step. Small fast pieces can tunnel through a ridge
    // at 30 Hz if the query checks only the last point or the dune height.
    const d = this.delta.copy(b.v).multiplyScalar(dt);
    d.y -= 9*dt*dt;
    const len = d.length();
    b.v.y -= 18*dt;
    b.spin.premultiply(this.q.setFromAxisAngle(b.axis,b.speed*dt));
    if(len<1e-7) return;
    d.multiplyScalar(1/len);
    const hit = raycastWorld(b.p.x,b.p.y,b.p.z,d.x,d.y,d.z,len);
    if(!hit.hit) { b.p.addScaledVector(d,len); return; }
    const n = this.n.set(hit.nx,hit.ny,hit.nz);
    if(n.dot(d)>0) n.negate();
    b.p.set(hit.x,hit.y,hit.z).addScaledVector(n,b.size.y*.36+.002);
    const towards = b.v.dot(n);
    if (!b.bounced && towards<-.82) {
      b.v.addScaledVector(n,-towards).multiplyScalar(.53).addScaledVector(n,-towards*b.restitution);
      b.speed *= -.52;
      b.bounced = true;
    } else {
      b.still = true;
      b.spin.setFromUnitVectors(up,n).multiply(this.q.setFromAxisAngle(up,b.speed));
      // A chip skimming a wall cannot rest on a vertical surface.
      if(n.y<.5) b.lifetime = Math.min(b.lifetime,b.age+.1);
    }
  }

  update(dt:number) {
    const m = this.mesh;
    if(!this.used && !m.visible) return;
    if(!G.physics || !!G.dungeon?.inside!==this.inside || G.ui?.settings?.reduceMotion) this.used=0;
    for (let i=0; i<this.used;) {
      const b = this.slots[i];
      b.age += dt;
      if (b.age>=b.lifetime) {
        this.slots[i]=this.slots[--this.used];
        this.slots[this.used]=b;
        continue;
      }
      if (!b.still && dt>0) this.flight(b,dt);
      const k = Math.min(1,(b.lifetime-b.age)*4.1);
      const proximity = G.camera ? Math.min(1,Math.max(0,(b.p.distanceTo(G.camera.position)-.45)*2)) : 1;
      this.delta.copy(b.size).multiplyScalar(Math.max(.0001,k*proximity));
      m.setMatrixAt(i,this.matrix.compose(b.p,b.spin,this.delta));
      m.setColorAt(i++,b.tint);
    }
    m.count=this.used;
    m.visible=m.count>0;
    if(m.visible) {
      m.instanceMatrix.needsUpdate=true;
      m.instanceColor!.needsUpdate=true;
    }
  }
}
