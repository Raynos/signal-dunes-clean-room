// Opaque, two-sided sand lips. World positions (including the lee side) come from the
// simulation. A single batched shadow caster survives recentering of the track texture.
import * as THREE from 'three';
import { G } from '../core/g';
import { atmo } from './atmosphere';
import { COLUMNS,LINES,roll,Spindrift } from './rollingLip';
import { WASH_COLS,WASH_SIZE,plough } from './thrownSand';
import type { WakeField } from '../combat/wakes';

// Four banks with at most 266 x 17 vertices each and a 57 x 17 cutting edge.
const CAPACITY = 22500 + WASH_SIZE;
const sand = new THREE.Color(0xd4a872);
const ash = new THREE.Color(0x928578);

// Same terrain pigment, ambient, noise, wind, depth shadows, skimming grains,
// wetness, heel contact and tracks as the dune underneath. Only the displaced
// geometry and the crest normal differ. No per-wake copies of the world maps.
function sandMaterial() {
  const source: THREE.ShaderMaterial | undefined = G.terrainMesh?.material;
  if (!source) return atmo(new THREE.MeshLambertMaterial({ vertexColors:true, side:THREE.DoubleSide }), { rim:0 });
  const vertexShader = /* glsl */ `
    #include <common>
    #include <shadowmap_pars_vertex>
    attribute vec3 crestData;
    varying vec3 vWorld;
    varying vec3 vFarN;
    varying float vOutside;
    varying vec3 vCrest;
    void main() {
      vec4 worldPosition = vec4(position,1.);
      vWorld = position;
      vFarN = normal;
      vOutside = 0.;
      vCrest = crestData;
      vec4 mvPosition = viewMatrix * worldPosition;
      gl_Position = projectionMatrix * mvPosition;
      vec3 transformedNormal = normalMatrix * normal;
      #include <shadowmap_vertex>
    }
  `;
  const normal = 'N = normalize(mix(N, vFarN, vOutside));';
  if (!source.fragmentShader.includes(normal)) throw new Error('Missing dune normal, check displaced sand integration');
  const fragmentShader = source.fragmentShader
    .replace('varying float vOutside;', 'varying float vOutside; varying vec3 vCrest;')
    .replace(normal, /* glsl */ `
      float raised = smoothstep(0.0, 0.34, vCrest.x);
      N = normalize(mix(N, normalize(vFarN), raised * 0.94));`)
    // Fresh sand carried up onto the ridge covers the older marks on the bed.
    .replace('rippleMask *= 1.0 - scar.r * 0.83;', /* glsl */ `
      scar *= (1.0 - raised * 0.88);
      rippleMask *= 1.0 - scar.r * 0.83;`)
    .replace('col *= footsteps(wp);', /* glsl */ `
      // A crest sheds pale loose sand, the slumped face below it is
      // compressed. Keep the two values distinct even out of direct sun.
      vec4 grit = texture2D(uNoiseTex, wp.xz * 1.75 + wp.y * .19);
      float h = vCrest.x + (grit.r - .5) * .21;
      float ridge = smoothstep(.54,.89,h);
      float slip = smoothstep(.08,.46,h) * (1. - smoothstep(.53,.84,h));
      float steep = 1. - smoothstep(.38,.56,vCrest.z);
      float fleck = smoothstep(.59,.72,grit.r * .46 + grit.a * .54);
      col *= 1. + raised * (grit.r - .5) * .33 - slip * (.06 + steep*.36);
      col *= 1. + vCrest.y * .16;
      if(vCrest.z>1.5) {
        // The rising wall is still dark with pressure until it breaks.
        float exposed=smoothstep(-.23,.68,vCrest.y);
        float cutting=step(2.5,vCrest.z);
        vec3 occluded=uColSand*(uAmbSky*(.92-.32*cutting)+uSunColor*(.14-.067*cutting));
        col=mix(col,occluded,(.75+.05*cutting)*raised*(1.-exposed));
        col=mix(col, uColSand * (uAmbSky+.37*uSunColor),.61*raised*exposed);
        // The underside of an overhanging fold, just before the sand
        // collapses. Narrow interruptions let light through the torn rim.
        float hollow=1.-smoothstep(-1.31,-.48,vCrest.y+.28*(grit.r-.5));
        col*=1.-hollow*raised*.64*cutting;
        col += uColSandLight * (uSunColor*(.45+.37*cutting) + uAmbSky) * raised * exposed * (.08+(.063+.16*fleck)*cutting);
      }
      col += (col + uColSandLight * atmoAmbient(vec3(0.,1.,0.))) * ridge * (.08+fleck*.36);
      if(vCrest.z < -.5) col *= vec3(.68,.82,1.06);
      col *= footsteps(wp);`);
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms:source.uniforms,
    lights:true, fog:false, side:THREE.DoubleSide });
}

export class WakeMesh {
  private readonly position = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly crestData = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly color = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly normal = new THREE.BufferAttribute(new Float32Array(CAPACITY * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly indices = new THREE.BufferAttribute(new Uint16Array(CAPACITY * 6), 1).setUsage(THREE.DynamicDrawUsage);
  private readonly geometry = new THREE.BufferGeometry();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial | THREE.ShaderMaterial>;

  private readonly spindrift:Spindrift;

  constructor(scene: THREE.Scene) {
    this.spindrift=new Spindrift(scene);
    const g = this.geometry;
    g.setAttribute('position', this.position);
    g.setAttribute('normal', this.normal);
    g.setAttribute('color', this.color);
    g.setIndex(this.indices);
    const material = sandMaterial();
    if (material instanceof THREE.ShaderMaterial) {
      g.deleteAttribute('color');
      g.setAttribute('crestData',this.crestData);
    }
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.name = 'Wake shoulders';
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  update(wakes?: WakeField) {
    this.spindrift.update(wakes);
    let base = 0, n = 0;
    this.mesh.visible = false;
    if (!wakes?.list.length && !G.singer?.riding) return;
    const fallback = this.mesh.material instanceof THREE.MeshLambertMaterial;
    const idx = this.indices.array;
    for (const w of wakes?.list??[]) {
      if(w.throwing && w.tip>0 && w.tip<w.length && base+COLUMNS*LINES<CAPACITY){
        roll(w,this.position,this.crestData,base);
        for(let j=0;j<LINES;j++)for(let c=0;c<COLUMNS;c++){
          const i=base+j*COLUMNS+c;
          if(fallback)this.color.setXYZ(i,sand.r,sand.g,sand.b);
          if(c+1===COLUMNS || j+1===LINES)continue;
          const b=i+COLUMNS;
          idx[n++]=i;idx[n++]=i+1;idx[n++]=b;
          idx[n++]=b;idx[n++]=i+1;idx[n++]=b+1;
        }
        this.normals(base,COLUMNS,COLUMNS*LINES);
        base+=COLUMNS*LINES;
      }
      const cols = w.cols + 1;
      const rows = Math.min(w.rows, Math.ceil(w.tip / w.step));
      const count = (rows + 1) * cols;
      if (base + count > CAPACITY) continue;
      const tone = w.cut.kind === 'echo' ? ash : sand;
      for (let r = 0; r <= rows; r++) {
        const behind = w.tip - r * w.step;
        const edge = Math.max(0, 1 - Math.abs(behind - 0.25) * 1.8);
        const curl = Math.max(0, 1 - Math.abs(behind - 0.85) * 1.8);
        for (let c = 0; c < cols; c++) {
          const v = r * cols + c, i = base + v, j = i + cols;
          const rise = w.rise[v];
          const x = w.base[v * 3], y = w.base[v * 3 + 1], z = w.base[v * 3 + 2];
          // Sink the two feet just under the field. No floating sheet where the ridge has settled.
          this.position.setXYZ(i, x, y + rise - Math.max(0, 0.046 - rise * 0.7), z);
          const crest = rise / w.height;
          if (!fallback) this.crestData.setXYZ(i, crest, (curl-edge)*crest, tone===ash ? -1 : c/(cols-1));
          else this.color.setXYZ(i, tone.r, tone.g, tone.b);
          if (c + 1 === cols || r === rows) continue;
          if (rise + w.rise[v + 1] + w.rise[v + cols] + w.rise[v + cols + 1] < 0.02) continue;
          idx[n++] = i; idx[n++] = i + 1; idx[n++] = j;
          idx[n++] = j; idx[n++] = i + 1; idx[n++] = j + 1;
        }
      }
      this.normals(base,cols,count);
      base += count;
    }
    if (G.singer?.riding && G.terrain && plough(G.singer,G.terrain,G.time.now,this.position,this.crestData,base)) {
      for(let i=base;i<base+WASH_SIZE;i++){
        if(fallback)this.color.setXYZ(i,sand.r,sand.g,sand.b);
        if((i-base+1)%WASH_COLS===0 || i+WASH_COLS>=base+WASH_SIZE)continue;
        const b=i+WASH_COLS;
        idx[n++]=i;idx[n++]=i+1;idx[n++]=b;
        idx[n++]=b;idx[n++]=i+1;idx[n++]=b+1;
      }
      this.normals(base,WASH_COLS,WASH_SIZE);
      base+=WASH_SIZE;
    }
    if (!n) return;
    this.geometry.setDrawRange(0, n);
    for (const attr of [this.position, fallback ? this.color : this.crestData, this.normal, this.indices]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr === this.indices ? n : base * 3);
      attr.needsUpdate = true;
    }
    this.mesh.visible = true;
  }

  private normals(base:number,cols:number,count:number){
    const pos=this.position.array;
      for (let i = base; i < base + count; i++) {
        const c = (i - base) % cols;
        const p = (c === 0 ? i : i - 1) * 3, q = (c === cols - 1 ? i : i + 1) * 3;
        const a = (i - base < cols ? i : i - cols) * 3, b = (i - base + cols >= count ? i : i + cols) * 3;
        const x = pos[q] - pos[p], y = pos[q + 1] - pos[p + 1], z = pos[q + 2] - pos[p + 2];
        const u = pos[b] - pos[a], v = pos[b + 1] - pos[a + 1], w = pos[b + 2] - pos[a + 2];
        const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
        const inv = 1 / Math.max(1e-6, Math.hypot(nx, ny, nz));
        this.normal.setXYZ(i, nx * inv, ny * inv, nz * inv);
      }
  }
}
