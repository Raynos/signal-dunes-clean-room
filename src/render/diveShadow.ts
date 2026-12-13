// The warning is the outline at the intercept. A shallow falloff along each
// leading/trailing edge keeps the dark fill readable on ivory without a glow.
import { BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, Mesh, MeshBasicMaterial, type Object3D } from 'three';
import { G } from '../core/g';
import { enemies } from '../enemies/util';
import type { DiveCast } from '../enemies/brains/flyer';

const ribs = [
  [0, -0.39, 0.66], [0.065, -0.35, 0.69], [0.109, -0.2, 0.47], [0.15, -0.19, 0.21],
  [0.29, -0.24, 0.18], [0.46, -0.28, 0.15], [0.60, -0.24, 0.19], [0.71,-0.16,0.14],
  [0.76,-0.13,0.21], [0.79,-0.12,0.11], [0.86,-0.09,0.20], [0.87,-0.08,0.09],
  [0.94,-0.06,0.17], [0.93,-0.04,0.06], [1.06,0.045,0.11],
];
const N = 8, count = 2 * N * ribs.length;

export class DiveShadows {
  private readonly positions = new BufferAttribute(new Float32Array(2*count*3), 3).setUsage(DynamicDrawUsage);
  private readonly colors = new BufferAttribute(new Float32Array(2*count*4), 4).setUsage(DynamicDrawUsage);
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(parent: Object3D) {
    const geometry = new BufferGeometry(), ii = [];
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('color', this.colors);
    for (let side=0;side<4;side++) for(let r=0;r<ribs.length-1;r++) for(let j=0;j<N-1;j++) {
      const k = (side*ribs.length+r)*N+j;
      ii.push(k, k+1, k+N, k+N, k+1, k+N+1);
    }
    geometry.setIndex(ii);
    this.mesh = new Mesh(geometry, new MeshBasicMaterial({
      transparent: true, vertexColors: true, side: DoubleSide, forceSinglePass: true,
      fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, depthWrite: false,
    }));
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
    parent.add(this.mesh);
  }

  update() {
    let k = 0;
    for (const e of enemies) {
      if (!e.flyer || !e.alive || !e.inCombat || e.sleeping) continue;
      const c: DiveCast | undefined = e.bs.cast;
      if (!c?.alpha) continue;
      const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
      for (let side=-1;side<=1;side+=2) for(let i=0;i<ribs.length;i++) {
        const [reach, front, back] = ribs[i];
        // Keep both wingtips in portrait at the player's feet. This is a
        // directional ground cue. The body/hit volume is unchanged.
        const span = (G.camera?.aspect ?? 1) < 0.78 ? c.span * 0.76 : c.span;
        const sx = span * reach * side;
        const sweep = reach*reach*(c.spread * 0.34 + side * 0.06);
        for(let j=0;j<N;j++) {
          const rim = Math.min(0.041, (back-front)*0.19);
          const across = j===0 ? -rim : j===1 ? 0 : j===2 ? rim*0.45
            : j===N-1 ? back-front+rim : j===N-2 ? back-front : (back-front)*(j-2)/(N-4);
          const sz = span * (front + across + sweep);
          const x = c.x + sx*cs + sz*sn, z = c.z - sx*sn + sz*cs;
          const y = G.terrain.heightAt(x,z) + (G.wakes?.heightAt(x,z) ?? 0);
          this.positions.setXYZ(k, x,y+0.092,z);
          const a = j===0 || j===N-1 || i===ribs.length-1 ? 0 : c.alpha;
          // The edge catches sand kicked forward by the diving animal.
          // A pale leading edge remains legible in the deep shade under the Skull.
          if(j===1) this.colors.setXYZW(k++,0.97,0.54,0.16,a*0.88);
          else if(j===N-2) this.colors.setXYZW(k++,0.36,0.14,0.062,a*0.41);
          else this.colors.setXYZW(k++,0.008,0.003,0.015,a);
        }
      }
      if(k>=count*2) break;
    }
    this.mesh.visible = k>0;
    if (!k) return;
    this.mesh.geometry.setDrawRange(0, k/count * (ribs.length-1)*(N-1)*12);
    this.positions.needsUpdate = this.colors.needsUpdate = true;
  }
}
