// Hask's run shares the opening with the slide off the Razor. Two broken
// lengths of saddle cloth hang clear of the line between the stone piers.
import * as THREE from 'three';
import { G } from '../../core/g';
import { ARCHES } from '../zone';
import { Batch, DUST, M, S, makePropMaterial, tubeGeo } from './kit';
import { loomPanel } from './shelter';

const eye = ARCHES.find(a => a.id === 'threadneedle')!;
const cx = (eye.ax + eye.bx) * .5, cz = (eye.az + eye.bz) * .5;
const yaw = -Math.atan2(eye.bz - eye.az, eye.bx - eye.ax);
const c = Math.cos(yaw), s = Math.sin(yaw);
const world = (u: number, y: number, v: number) => new THREE.Vector3(cx + c*u + s*v, y, cz - s*u + c*v);
const wood = { color: 0x41272a, color2: 0x93572b, surf: S.WOOD, ground: null, round: true };
const rope = { ...wood, color: 0x805138, color2: 0xdca96a };
const gold = { color: 0x7d4023, color2: 0xffce70, surf: S.METAL, ground: null, round: true };
const seam = 0xe5a138, flax = 0xffdfa6, ink = 0x192238;
const { sin, cos, abs } = Math;

function silk(b: Batch, w: number, h: number, seed: number, dye: number, drag: number) {
  const cols = w > 1 ? 16 : 8, rows = w > 1 ? 28 : 16;
  const g = loomPanel(cols, rows, (u,v) => {
    const fold = (sin(u*13 + seed + v*5) + .44*sin(27*u - 2*v)) * (.037 + .056*v);
    const curl = (sin(v*6 + seed) - sin(seed)) * .21*v;
    const tear = (.062*abs(sin(35*u + seed))**6 + .13*(1 - abs(2*u-1))) * v**9;
    return [(u-.5)*w*(1-.15*v**3) + drag*v*v + .28*v*sin(v*7+seed),
      -h*(v - tear + .031*v*fold + .018*v*sin(u*7+v*5)),
      w*fold + v*(.2 + .8*v) + curl];
  });
  const uv = g.attributes.uv, color = new THREE.Color();
  const tint = new Float32Array(uv.count*3);
  for (let i=0; i<uv.count; i++) {
    const u = uv.getX(i), v = uv.getY(i);
    const hem = Math.round(Math.min(u,1-u)*cols);
    const mark = abs(u-.5)*.84 + abs(v-.27)*3.1;
    const band = Math.round(v*rows);
    let thread = hem === 0 ? ink : hem === 1 ? seam : dye;
    if (hem > 1 && w > 1 && mark < .31) thread = mark < .13 ? ink : mark < .23 ? flax : seam;
    if (band === 1 || band === rows-4 || band === rows-6) thread = band === 1 ? seam : flax;
    color.setHex(thread).multiplyScalar(.75 + .14*cos(u*15 + seed + v*5) + .19*v +
      .055*sin(u*37 + v*85)).toArray(tint,i*3);
  }
  g.setAttribute('color',new THREE.BufferAttribute(tint,3));
  b.add(g,null,{ surf:w>1 ? S.FLY : S.CLOTH, dye:0xba7426, double:true, ground:null, shadowLevel:0,
    sway:(_,y)=>Math.min(1,Math.max(0,-y/h))**1.4 });
  g.dispose();
}

function makeBell(height: number, left: boolean) {
  const b = new Batch(68);
  b.beam(0,0,0,0,-height+.35,0,.033,rope);
  for (let j=0; j<3; j++) {
    const y = -height+.58+j*.22;
    b.cyl(0,y,0,.062,.074,.09,{...gold,seg:7});
    b.cyl(0,y+.085,0,.068,.052,.044,{...rope,seg:7});
  }
  // Hollow mouths. A darker lip inside the rim surrounds the free tongue.
  b.cyl(0,-height+.24,0,.088,.19,.2,{...gold,seg:13});
  b.cyl(0,-height,0,.19,.27,.245,{...gold,open:true,double:true,seg:13});
  b.cyl(0,-height-.04,0,.29,.29,.054,{...gold,open:true,double:true,seg:13});
  b.cyl(0,-height-.137,0,.046,.085,.41,{...wood,seg:7});
  b.cyl(0,-height-.18,0,.087,.056,.068,{...gold,seg:7});
  const bell = b.build(makePropMaterial(DUST.sand),left ? 'Drovers’ low bell' : 'Drovers’ high bell');
  bell.matrixAutoUpdate = true;
  return bell;
}

function perch(b: Batch, rock: THREE.Mesh, top: number, left: boolean) {
  // Drill the two pegs along the normal of the approach plane, directly
  // into the rendered shoulder. Both cloth and clapper use the same spar.
  const side = left ? -1 : 1;
  const y = top - (left ? 2.74 : 7.39);
  const posts = left ? [-10.8,-6.57] : [8.67,11.4];
  const depths = posts.map(u => {
    const ray = new THREE.Raycaster(world(u,y,12),new THREE.Vector3(-s,0,-c));
    const hit = ray.intersectObject(rock,false)[0];
    return hit ? 12 - hit.distance : NaN;
  });
  if (!depths.every(Number.isFinite)) return;
  const z = Math.max(...depths) + (left ? 1.38 : 1.2);
  const arm = left ? -5.93 : 7.06;
  const end = posts[left ? 0 : 1] + side*.24;
  const ring = new THREE.TorusGeometry(.135,.024,5,11);
  b.frame(cx,y,cz,yaw,()=>{
    b.beam(end,0,z,arm-side*.22,0,z,.096,wood);
    for(let i=0; i<2; i++){
      const u = posts[i], base = depths[i];
      b.beam(u,-.08,base-.32,u,-.08,z+.24,.101,wood);
      b.beam(u,-.12,base+.08,u,-.12,base+.2,.16,gold);
      for(let j=-1;j<=1;j++) b.add(ring,M(u+j*.061,-.038,z,Math.PI*.5),rope);
    }
    const knot = (t:number) => new THREE.Vector3(arm+(end-arm)*t,-.14-1.12*t*(1-t),z+.07*sin(t*3.14));
    const cord = tubeGeo(Array.from({length:15},(_,i)=>knot(i/14)),.022,5);
    b.add(cord,null,rope);
    cord.dispose();
    for (const t of [.025,.14,.44,.49,.77,.84,.89,.963]) {
      const p = knot(t);
      b.add(ring,M(p.x,p.y-.105,p.z,.45*sin(t*111)),gold);
    }
    const lengths = left ? [
      [-10.49,.51,4.2,0xdb882a],[-9.78,.29,6.3,0xefc685],[-8.59,1.72,7.8,0x193862],
      [-7.34,.47,5.2,0x12636a],[-6.8,.21,3.1,0xeaa43a],
    ] : [
      [7.96,.39,3.2,0xe39526],[8.4,.21,4.1,0x277279],[9.44,1.54,5.5,0x1c4165],
      [10.86,.53,2.62,0xe5a74d],
    ];
    for (const [u,w,h,dye] of lengths) {
      b.frame(u,.02,z+.04,0,()=>silk(b,w,h,Math.cos(u*4)*2,dye,h*.183));
    }
    b.add(ring,M(arm,-.033,z,Math.PI*.5),gold);
  });
  ring.dispose();
  const length = left ? 3.98 : 2.65;
  const bell = makeBell(length,left);
  bell.position.copy(world(arm,y-.135,z));
  const mouth = world(arm,y-.135-length,z);
  return {bell,mouth};
}

/** Signed velocity through the eye. A sprint around the pier, a Continue
 * at the landing and a slow walk through it are all quiet. */
export class NeedlePass {
  private prior = NaN;
  private across = 0;
  private wait = 0;
  sample(x: number, y: number, z: number, dt: number, roof: number) {
    const u = (x-cx)*c - (z-cz)*s, v = (x-cx)*s + (z-cz)*c;
    const old = this.prior, from = this.across;
    this.prior = v;
    this.across = u;
    this.wait = Math.max(0,this.wait-dt);
    if (!(dt>0 && dt<=.1) || this.wait || !Number.isFinite(old) || (old<0)===(v<0) ||
      y>roof-3.2 || y<roof-25 || Math.hypot(v-old,u-from)>dt*46) return 0;
    const speed = (old-v)/dt;
    if (abs(speed)<9 || abs(from+(u-from)*old/(old-v))>6.7) return 0;
    this.wait = 2;
    return speed;
  }
}

export function buildDroversBells(parent: THREE.Object3D) {
  const rock = G.scene.getObjectByName(eye.id) as THREE.Mesh | undefined;
  if (!rock) return;
  const top = Math.max(G.terrain.heightAt(eye.ax,eye.az),G.terrain.heightAt(eye.bx,eye.bz)) + eye.rise;
  const b = new Batch(8031);
  const low = perch(b,rock,top,true), high = perch(b,rock,top,false);
  if (!low || !high) return;
  const bells = [low,high];
  const silk = b.build(makePropMaterial(DUST.sand),'Hask’s racing silks on Threadneedle');
  silk.userData.sunCaster = true;
  parent.add(silk,...bells.map(p=>p.bell));
  const pass = new NeedlePass();
  let since = 10, force = 0;
  return (dt: number) => {
    const p = G.motor?.pos;
    if (!p) return;
    const speed = pass.sample(p.x,p.y,p.z,dt,top);
    since += dt;
    if (speed) {
      since = 0;
      force = Math.max(-1,Math.min(1,speed/20));
      for (let i=0; i<2; i++) {
        const {x,y,z} = bells[i].mouth;
        G.audio?.play('drover_bell',{x,y,z,pitch:i===0 ? 1 : 1.5,delay:i*.128,vol:.68+.41*abs(force)});
      }
    }
    if (since>6+dt) return;
    for (let i=0; i<2; i++) {
      const t = Math.max(0,since-i*.128);
      const swing = t>5.8 ? 0 : force*.36*Math.exp(-1.22*t)*sin((4.2+i*.9)*t);
      bells[i].bell.rotation.set(swing*c,0,-swing*s);
    }
  };
}
