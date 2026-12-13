// Conductors, pulses and Echo answers. A fixed pool with one upload per frame.
// Endpoints are supplied by the encounter, so the end always touches its cue.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, Vector3, type Object3D } from 'three';
import { G } from '../core/g';

const SEGMENTS = 18;
const MAX = 12;
const V = 4 * (SEGMENTS+1);
const offsets = [-2.5,-0.55,0.55,2.5];
const axis = new Vector3();
const side = new Vector3();
const mid = new Vector3();
const normal = new Vector3();

class Thread {
  readonly from = new Vector3();
  readonly to = new Vector3();
  echo = false;
  life = 0;
  duration = 0;
  phase = 0;
}

export class StrikeLines {
  private readonly threads = Array.from({ length: MAX }, () => new Thread());
  private readonly pos = new BufferAttribute(new Float32Array(V * MAX * 3),3).setUsage(DynamicDrawUsage);
  private readonly col = new BufferAttribute(new Float32Array(V * MAX * 4),4).setUsage(DynamicDrawUsage);
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(parent: Object3D) {
    const geometry = new BufferGeometry(), ii = [];
    geometry.setAttribute('position',this.pos);
    geometry.setAttribute('color',this.col);
    for (let n=0;n<MAX;n++) for (let i=0;i<SEGMENTS;i++) for(let j=0;j<3;j++) {
      const k = n*V+i*4+j;
      ii.push(k,k+1,k+4,k+4,k+1,k+5);
    }
    geometry.setIndex(ii);
    this.mesh = new Mesh(geometry,new MeshBasicMaterial({
      transparent:true, vertexColors:true, depthWrite:false, fog:false, side:DoubleSide, forceSinglePass:true,
    }));
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 12;
    parent.add(this.mesh);
  }

  add(echo:boolean,x:number,y:number,z:number,tx:number,ty:number,tz:number) {
    let best = this.threads[0];
    for(const t of this.threads) if(t.life < best.life) best=t;
    best.from.set(x,y,z);
    best.to.set(tx,ty,tz);
    best.echo = echo;
    best.life = best.duration = echo ? 0.52 : 0.28;
    best.phase = (G.time.now*83)%13 + x + ty;
  }

  update(dt:number) {
    let k=0;
    const flash = G.ui?.settings?.flash ?? 1;
    const view = G.camera?.position ?? G.motor?.pos;
    if (!view) return;
    for (const t of this.threads) {
      if (t.life <= 0) continue;
      const now = 1 - t.life/t.duration;
      t.life -= dt;
      axis.subVectors(t.to,t.from);
      const d = axis.length();
      if (d<0.1)continue;
      side.subVectors(view,t.from).cross(axis).normalize();
      normal.crossVectors(side,axis).normalize();
      const pulse = Math.min(1,(1-now)*1.58);
      const spread = Math.min(0.16,d*0.023);
      const bloom = 1+0.9*flash*(1-now);
      for(let i=0;i<=SEGMENTS;i++){
        const u=i/SEGMENTS;
        const falloff = Math.sin(Math.PI*u);
        mid.lerpVectors(t.from,t.to,u);
        if(t.echo){
          const h = G.terrain?.heightAt(mid.x,mid.z);
          if(Number.isFinite(h) && Math.abs(h!-mid.y)<3)mid.y=Math.max(mid.y,h!+0.42);
          mid.y += falloff*(0.22+Math.sin(20*u - now*8)*0.22);
        } else {
          // Stable forks which settle into the arm. No random frame-by-frame flicker.
          mid.addScaledVector(side, Math.sin(t.phase+i*7.89)*falloff*spread*pulse);
          mid.addScaledVector(normal, Math.cos(t.phase+i*1.93)*falloff*spread*pulse);
        }
        const note = t.echo ? Math.max(0,1-Math.abs(u-now*1.5)*3) : 0;
        const w=(t.echo ? 0.092+note*0.17 : 0.055+spread*0.13) * (0.36+pulse*0.62);
        for(let j=0;j<4;j++){
          const r=offsets[j]*w;
          this.pos.setXYZ(k,mid.x+side.x*r,mid.y+side.y*r,mid.z+side.z*r);
          const a = j===0 || j===3 ? 0 : pulse;
          if(t.echo)this.col.setXYZW(k++,1.28*bloom,0.48*bloom+note*0.42,0.18+note*0.68,a*0.88);
          else this.col.setXYZW(k++,j===1?0.26:0.93,1.24*bloom,1.59*bloom,a);
        }
      }
    }
    this.mesh.visible = k>0;
    if(!k)return;
    this.mesh.geometry.setDrawRange(0,k/V * SEGMENTS*18);
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}
