import * as THREE from 'three';
import { G } from '../../core/g';
import { addStaticBox } from '../../core/physics';
import { TOWN } from '../zone';
import { lineNest } from './roostClutch';
import type { Happenings } from '../../quests/happenings';
import { CaravanEvent } from '../../quests/caravanEvent';
import type { SideScenes } from '../../worldlogic/sideScenes';
import type { WorldScript } from '../../worldlogic/world';
import { Area, Batch, DUST, M, S, latheGeo, makePropMaterial, sheetGeo } from './kit';
import { PAL, awning, cart, crate, lanternBody, pot, sack } from './furniture';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const wood = { color: PAL.wood, color2: PAL.woodPale, surf: S.WOOD, ground: null };
const cloth = (color: number) => ({ color, surf: S.CLOTH, ground: null, double: true });
const brick = { color: 0x917461, color2: 0xb08e6d, surf: S.STONE, ground: null, tint: 0.11 };

interface Mark { x: number; z: number; kind: string }

function geometry(name: string, build: (b: Batch) => void): THREE.Mesh {
  const b = new Batch(309 + name.length * 11);
  build(b);
  // Batch freezes transforms for scenery authored directly in world space.
  // These meshes are authored locally and positioned after construction.
  // Clones, toll arms and the moving flank flag must inherit that behavior.
  const mesh = b.build(makePropMaterial(DUST.sand), name);
  mesh.matrixAutoUpdate = true;
  return mesh;
}

function rag(b: Batch, x: number, y: number, z: number, w: number, l: number, tint: number, lean = 0) {
  const strip = sheetGeo(V(x - w / 2, y, z), V(x + w / 2, y, z), V(x + w * 0.45 + lean, y - l, z + Math.abs(lean)),
    V(x - w * 0.44 + lean, y - l * 0.98, z), 4, 6, { sag: 0.10, scallop: 0.035 });
  b.add(strip, null, { ...cloth(tint), sway: (_x, v) => 0.54 * (y - v) / l });
  strip.dispose();
}

function coil(b: Batch, x: number, y: number, z: number, r: number, col: number = PAL.rope) {
  const g = new THREE.TorusGeometry(r, 0.022, 7, 29);
  b.add(g, M(x, y, z, 0, 0.18), { color: col, surf: S.CLOTH, ground: null });
  g.dispose();
}

function brokenJar(b: Batch) {
  const bowl = latheGeo([[0.05,0],[0.21,0.01],[0.27,0.09],[0.32,0.17],[0.30,0.29],[0.278,0.31],[0.282,0.19],[0.245,0.10],[0.045,0.034]], 24);
  b.add(bowl, M(0, 0.11, 0, 1.5, 0.06, -0.75), { color: 0x9d523b, color2: 0xc58765, surf: S.STONE, ground: null, tint: 0.08 });
  for (let i = 0; i < 6; i++) {
    const a = i * 2.399, r = 0.32 + 0.11 * i;
    b.box(Math.sin(a) * r, 0.035, Math.cos(a) * r, 0.12 + 0.018 * i, 0.043, 0.19, { color: 0xa45c43, color2: 0xc09269, surf: S.STONE, ground: null, taper: 0.3, ry: a, rx: 0.27 * Math.sin(i), tint: 0.18 });
  }
}

function makeAftermath(kind: string): THREE.Mesh {
  return geometry(kind, (b) => {
    switch (kind) {
      case 'broken_jar':
        brokenJar(b);
        return;
      case 'abandoned_harness': case 'cleared_trail':
        coil(b, 0, 0.22, 0, 0.35);
        b.beam(-0.64, 0.10, 0.3, 0.7, 0.12, -0.48, 0.055, wood);
        rag(b, 0.05, 0.35, 0.15, 0.22, 0.32, PAL.saffron, 0.11);
        return;
      case 'blocked_trail':
        b.beam(-1.1, 0.11, 0, 0.8, 0.31, -0.3, 0.075, wood);
        b.beam(-0.9, 0.26, 0.44, 0.84, 0.20, -0.62, 0.060, wood);
        crate(b, 0.4, -0.08, 0.16, 0.45, -0.32);
        return;
      case 'survivors':
        for (const s of [-1, 1]) b.beam(s * 1.46, -0.10, 0, s * 1.36, 1.81, -0.19, 0.047, wood);
        rag(b, 0, 1.67, 0.1, 2.8, 1.88, 0x816663, 0.49);
        crate(b, -0.84, 0.02, 0.86, 0.39, 0.5);
        sack(b, 0.59, 0.11, 0.51, 0.77, 0.67, 0x9c6f50);
        pot(b, -0.42, 0, 0.66, 0, 0.46, 0xb06246, 0.17);
        lanternBody(b, 1.12, 0.25, 0.46, 0.72);
        return;
      case 'glass_charge':
      case 'glass_scar': {
        const charging = kind === 'glass_charge';
        const glaze = { color: charging ? 0x87cdce : 0x6f8381, color2: 0xc1d4c9, surf: S.GLASS, ground: null,
          glow: charging ? 0.52 : 0.04 };
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3 + Math.sin(i * 1.81) * 0.15;
          const x = Math.sin(a), z = Math.cos(a);
          b.beam(x * 0.18, 0.024, z * 0.18, x * 0.95, 0.052, z * 0.95, 0.021, glaze);
          b.beam(x * 0.95, 0.052, z * 0.95, x * 1.74 - z * 0.22, 0.027, z * 1.74 + x * 0.22, 0.016, glaze);
        }
        return;
      }
      case 'cool_glass': case 'live_glass':
        for (let i = 0; i < 7; i++) {
          const a = i * 2.11, d = i * 0.25;
          b.cyl(Math.sin(a) * d, -0.04, Math.cos(a) * d, 0.015, 0.12, 0.18 + 0.35 * Math.abs(Math.cos(i)), {
            color: kind === 'live_glass' ? 0x549598 : 0x557f83, color2: 0xa4bdad, surf: S.GLASS, ground: null, seg: 5,
            rx: 0.18, rz: 0.24 * Math.sin(i), glow: kind === 'live_glass' ? 0.58 : 0.12,
          });
        }
        return;
      case 'fallen_feather':
        for (let i = 0; i < 6; i++) {
          const x = i * 0.17 - 0.48, y = 0.05 + Math.abs(x) * 0.08;
          b.beam(x, y, 0, x + 0.1, y + 0.06, 0.55 + Math.sin(i) * 0.19, 0.022, { color: i % 3 ? 0x8f7353 : PAL.cream, surf: S.BONE, ground: null });
          b.box(x, y, 0.21, 0.095, 0.015, 0.42, { ...cloth(i % 3 ? 0x896d55 : 0xb7a880), ry: 0.36 * Math.sin(i), taper: 0.34 });
        }
        return;
      case 'rare_tracks':
        for (let i = 0; i < 6; i++) {
          const z = (i - 3) * 0.82, x = (i % 2 ? -0.48 : 0.49);
          b.box(x, 0.014, z, 0.36, 0.024, 0.53, { ...brick, color: 0x8e745e, color2: 0xaa886a, ry: 0.23 * Math.sin(i), taper: 0.32 });
          for (const toe of [-1, 0, 1]) b.box(x + toe * 0.13, 0.020, z + 0.34 - Math.abs(toe) * 0.1, 0.085, 0.018, 0.14, brick);
        }
        return;
      case 'singer_wake':
        for (let i = 0; i < 9; i++) b.box((i - 4) * 0.34, 0.013, Math.sin(i * 0.48) * 0.55, 0.5, 0.039, 0.36,
          { ...brick, color: 0xb49b80, color2: 0xc8a787, ry: i * 0.3, taper: 0.36 });
        return;
      case 'toll_rut':
        for (let i = 0; i < 5; i++) {
          b.beam(-0.8 + Math.sin(i) * 0.4, 0.12, (i - 2) * 0.32, 1.16, 0.29, (i - 2) * 0.31, 0.048, {
            color: i % 2 ? 0x342b23 : 0x554032, surf: S.WOOD, ground: null,
          });
        }
        for (const s of [-1, 1]) b.box(s * 1.85, 0.018, 0.1, 0.18, 0.034, 4.0, { ...brick, color: 0x836a56, ry: 0.14 });
        return;
    }
  });
}

function landmark(kind: string): THREE.Mesh {
  return geometry(kind, (b) => {
    if (kind === 'race_notches') {
      b.box(0, -.10, 0, .64, 1.26, .11, wood);
      for (let row = 0; row < 3; row++) for (let i = 0; i < 4; i++) {
        b.box((i - 1.5) * .104 + .016, .48 + row * .17, .056, .016, .11, .007,
          { color: PAL.cream, surf: S.WOOD, ground: null, rz: 0.08 + 0.08 * row });
      }
    } else if (kind === 'braided_fall' || kind === 'old_salt_trace') {
      b.beam(0, -0.16, 0, 0.04, 1.63, 0.03, 0.06, wood);
      for (let i = 0; i < 3; i++) coil(b, -0.07 + 0.045 * i, 1.07 - 0.12 * i, 0.12, 0.17 + i * 0.06, i % 2 ? PAL.clayDark : PAL.rope);
      b.cyl(0.08, 0.46, 0.1, 0.033, 0.057, 0.26, { color: PAL.brass, surf: S.METAL, seg: 8, ground: null });
    } else if (kind === 'proved_jezail' || kind === 'cutter_spear_rack') {
      b.beam(-0.69, -0.07, 0, -0.63, 1.16, 0.05, 0.055, wood);
      b.beam(0.69, -0.06, 0.06, 0.65, 1.16, 0.1, 0.055, wood);
      b.beam(-0.74, 1.12, 0.12, 0.74, 1.06, -0.003, 0.04, wood);
      for (let i = 0; i < (kind === 'proved_jezail' ? 1 : 2); i++) {
        b.beam(-0.70, 0.68 + i * 0.20, 0.07, 0.87, 0.98 + i * 0.20, 0.17, 0.026,
          { color: PAL.iron, color2: PAL.brass, surf: S.METAL, round: true, ground: null });
        b.beam(-0.91, 0.57 + i * 0.2, 0.07, -0.34, 0.78 + i * 0.20, 0.17, 0.044, wood);
      }
    } else if (kind === 'full_cistern') {
      b.cyl(0, 0.68, 0, 1.17, 1.17, 0.045, { color: 0x173f45, color2: 0x277077, surf: S.CERAMIC, seg: 22, ground: null });
      pot(b, 1.64, 0.01, 0.12, 0, 0.78, 0x9f6d53, 0.18);
    } else if (kind === 'survey_rubbing' || kind === 'courier_ledger') {
      // One roll of names at the gate, two overlapping surveys at the scar.
      const ledger = kind === 'courier_ledger';
      for (const x of [-.46,.46]) {
        b.beam(x,-.14,.012,x,.97,-.07,.061,wood);
        b.beam(x,.03,-.52,x,.71,-.08,.042,wood);
        b.cyl(x,.925,-.068,.059,.063,.055,{color:PAL.brass,surf:S.METAL,ground:null});
      }
      for (let i=0;i<4;i++) b.box(0,.347+i*.138,-.049,1.19,.135,.085,wood);
      b.box(0,.328,.012,1.25,.08,.109,wood);
      b.beam(-.61,.948,-.007,.61,.948,-.007,.032,{...wood,round:true});
      const sheet={color:0xb79861,color2:0xf3dbab,surf:S.BONE,ground:null};
      const ink={color:0x47362c,surf:S.WOOD,ground:null};
      for (const x of [-.26,.26]) {
        b.box(x,.43,.016,.479,.472,.011,sheet);
        b.beam(x-.25,.9,.028,x+.25,.9,.028,.024,{...sheet,round:true});
        for(const side of [-1,1]) b.cyl(x+side*.15,.938,.019,.01,.01,.071,{color:PAL.rope,surf:S.CLOTH,ground:null,seg:6,rx:Math.PI});
        if(ledger) {
          for(let i=0;i<8;i++) {
            const h=.828-i*.049;
            const missing=x>0&&i===5;
            const length=missing ? .34:.155+.093*Math.sin(i*8+x);
            b.box(x-.168+length*.5,h,.028,length,missing ? .013:.007,.005,missing?{...ink,color:PAL.madder}:ink);
            if(!missing)for(let j=0;j<3;j++)b.box(x+.09+j*.033,h,.028,.007,.02,.006,{...ink,rz:-.37});
          }
        }else{
          for(let i=0;i<2;i++) {
            let last=.59;
            for(let j=1;j<=15;j++) {
              const next=.608+.083*Math.sin(.34*j-i*.3)+.035*Math.cos(1.15*j)+Math.max(0,x)*.34*i;
              b.beam(x-.199+.026*(j-1),last,.028,x-.199+.026*j,next,.028,.008,{...ink,color:i?PAL.madder:ink.color});
              last=next;
            }
          }
          for(let j=-1;j<=1;j++)b.box(x+j*.129,.478,.028,.009,.153,.005,ink);
        }
      }
      b.cyl(.433,.497,.03,.039,.042,.018,{color:PAL.madder,surf:S.CLOTH,seg:9,rx:Math.PI/2});
    } else if (kind === 'plain_flag') {
      b.beam(0, -0.26, 0, 0.12, 3.1, -0.21, 0.065, { ...wood, round: true });
      b.beam(-0.36, 2.79, -0.21, 0.88, 2.92, -0.20, 0.027, wood);
      const banner = sheetGeo(V(-.24,2.80,-.16),V(.79,2.914,-.16),V(1.12,1.93,.47),V(.106,1.48,-.08),
        15,13,{sag:.07,scallop:.021});
      const p=banner.getAttribute('position');
      for(let i=0;i<p.count;i++){
        const u=(i%16)/15,v=Math.floor(i/16)/13;
        p.setZ(i,p.getZ(i)+(.044+.032*v)*Math.sin(u*19+v*1.33)+.038*v*Math.sin(u*31-v));
      }
      banner.computeVertexNormals();
      b.add(banner,null,{...cloth(0xe2c89a),sway:(_x,h)=>.46*Math.max(0,2.8-h)});
      for(let i=0;i<15;i++){
        const j=13*16+i, t=i===14 ? .057 : .024;
        b.beam(p.getX(j),p.getY(j)+.026,p.getZ(j)+.008,p.getX(j+1)-.014,p.getY(j+1)+t,p.getZ(j+1)+.008,.009,
          {...cloth(0x7a5640),sway:(_x,h)=>.46*Math.max(0,2.8-h)});
      }
      banner.dispose();
    } else if (kind === 'aerie_nest') {
      lineNest(b);
    } else if (kind === 'vigil_bell') {
      b.beam(-0.9, -0.19, 0, -0.77, 2.58, 0.1, 0.064, wood);
      b.beam(0.9, -0.16, 0, 0.77, 2.58, 0.1, 0.064, wood);
      b.beam(-0.95, 2.54, 0.1, 0.95, 2.54, 0.1, 0.088, wood);
      const bell = latheGeo([[0.36,0],[0.37,0.045],[0.30,0.12],[0.24,0.29],[0.21,0.45],[0.12,0.53],[0,0.55]], 30);
      b.add(bell, M(0, 1.61, 0.1), { color: 0x675543, color2: 0xb19151, surf: S.METAL, ground: null, double: true });
      b.beam(0, 1.48, 0.1, 0, 2.55, 0.1, 0.028, { color: PAL.rope, surf: S.CLOTH, ground: null });
    }
  });
}

class TollBarricade {
  private readonly model = new THREE.Group();
  private readonly rails: THREE.Mesh[];
  private key = '';
  private footings: { x: number; y: number; z: number; yaw: number; box?: ReturnType<typeof addStaticBox> }[] = [];

  constructor(parent: THREE.Object3D) {
    parent.add(this.model);
    const arm = geometry('Hollow Banner’s toll rails', (b) => {
      const x0 = 1.63, x1 = 4.77;
      for (const x of [x0 + 0.08, x1 - 0.17]) {
        b.beam(x, -0.33, 0, x + 0.06, 1.28, 0.13, 0.10, wood);
        b.beam(x, 0.72, 0, x - 0.28, -0.08, 0.76, 0.065, wood);
      }
      b.beam(x0, 0.61, 0.09, x1, 0.71, 0.01, 0.092, wood);
      b.beam(x0 + 0.14, 0.96, 0.02, x1 - 0.02, 0.85, 0.11, 0.077, wood);
      for (let i = 0; i < 4; i++) b.beam(2.0 + 0.68 * i, 0.38, 0.1, 2.12 + 0.68 * i, 1.0, 0.09, 0.041, wood);
      rag(b, 3.05, 1.19, 0.19, 0.83, 0.69, 0x9d5545, 0.18);
      b.box(3.01, 0.68, 0.2, 0.29, 0.17, 0.02, { ...cloth(0x54433b), rz: 0.12 });
    });
    this.rails = [arm, arm.clone()];
    this.rails[1].rotation.y = Math.PI;
    this.model.add(...this.rails);
    this.model.visible = false;
  }

  update(site: { x: number; z: number } | undefined): void {
    const key = site ? `${site.x},${site.z}` : '';
    if (key !== this.key) this.place(site, key);
    const hero = G.motor?.pos;
    for (const f of this.footings) {
      if (f.box || !G.physics || hero && Math.hypot(hero.x - f.x, hero.z - f.z) < 2.2) continue;
      f.box = addStaticBox(f.x, f.y + 0.51, f.z, 1.49, 0.49, 0.16, f.yaw);
    }
  }

  private place(site: { x: number; z: number } | undefined, key: string): void {
    this.key = key;
    for (const f of this.footings) if (f.box) G.physics.removeCollider(f.box, true);
    this.footings = [];
    this.model.visible = !!site;
    if (!site) return;
    const { x, z } = site;
    const yaw = Math.atan2(TOWN.x - x, TOWN.z - z);
    const dx = Math.cos(yaw), dz = -Math.sin(yaw);
    const floor = (px: number, pz: number) => G.terrain.heightAt(px, pz);
    const y = floor(x, z);
    this.model.position.set(x, y, z);
    this.model.rotation.y = yaw;
    for (const [i, s] of [1, -1].entries()) {
      const px = x + dx * s * 3.17, pz = z + dz * s * 3.17, ground = floor(px, pz);
      this.rails[i].position.y = ground - y;
      this.footings.push({ x: px, y: ground, z: pz, yaw });
    }
  }
}

/** Small story objects sit on the same grounds and positions as their affordances. */
export function buildRoadStory(parent: THREE.Object3D, events: Happenings | null, scenes: SideScenes, world: WorldScript): (dt: number) => void {
  const stand = CaravanEvent.shadeSpot;
  const A = new Area('returned caravan’s mended shade', 57, DUST.sand);
  const y = A.h(stand.x, stand.z);
  A.props.frame(stand.x, y, stand.z, 1.16, () => {
    awning(A.props, 0, 2.43, 0, 4.2, 2.2, [0xb29a79, PAL.indigo], A.rng);
    for (const s of [-1, 1]) A.props.beam(s * 2.05, -0.08, 0.35, s * 1.98, 2.43, 0.04, 0.05, wood);
    crate(A.props, -1.08, 0.015, 1.24, 0.58, 0.26);
    sack(A.props, 0.85, 0.035, 0.56, 0.83, 0.54, 0xb29a76);
    lanternBody(A.props, 1.62, 1.93, 0.68, 0.8);
  });
  const repairs = A.finish(parent);
  repairs.visible = false;
  const landmarks = scenes.markers.filter(mark => mark.model !== 'rubbing_wall').map((mark) => {
    const model = landmark(mark.model);
    model.position.set(mark.x, A.h(mark.x, mark.z) + 0.061, mark.z);
    model.rotation.y = mark.model === 'race_notches' ? -Math.PI / 2 : .74;
    model.visible = false;
    parent.add(model);
    return { mark, model };
  });
  const flag = geometry('caravan’s threatened flank', (b) => {
    b.beam(0, -0.3, 0, 0.19, 2.35, 0.18, 0.052, { ...wood, round: true });
    b.beam(0.12, 2.30, 0.15, 1.05, 2.1, 0.35, 0.025, wood);
    rag(b, 0.58, 2.12, 0.23, 0.83, 0.70, 0xb77844, 0.12);
    for (let i = 0; i < 4; i++) b.box(0.26 * i - 0.29, -0.03, Math.sin(i) * 0.21, 0.24, 0.21, 0.23, brick);
  });
  flag.visible = false;
  parent.add(flag);
  const live = new Map<string, THREE.Object3D>();
  const models = new Map<string, THREE.Mesh>();
  const toll = new TollBarricade(parent);
  let refresh = 0;

  return (dt) => {
    refresh -= dt;
    if (refresh > 0) return;
    refresh = 0.25;
    toll.update(events?.roadBlocked('east') ? events.active?.site : undefined);
    repairs.visible = !!G.story?.has('caravan_shade_repaired');
    for (const { mark, model } of landmarks) model.visible = mark.active;
    const c = events?.caravan;
    flag.visible = c?.stage === 'defend' && c.timeToWave <= 5 && !events?.frozen;
    if (flag.visible && c) {
      flag.position.set(c.flankPoint.x, A.h(c.flankPoint.x, c.flankPoint.z) + 0.06, c.flankPoint.z);
      flag.rotation.y = Math.atan2(c.site.x - c.flankPoint.x, c.site.z - c.flankPoint.z);
    }
    const escape = events?.intercept;
    if (escape?.status === 'moving') {
      const { x, z } = escape.site;
      flag.visible = true;
      flag.position.set(x, A.h(x, z) + 0.06, z);
      flag.rotation.y = escape.heading;
    }
    const marks: Mark[] = events?.aftermath.flatMap((a) => a.markers) ?? [];
    if (!events?.frozen) for (const s of world.glassSeeds) {
      if (s.live) marks.push({ x: s.x, z: s.z, kind: s.harvested ? 'glass_scar' : 'live_glass' });
      else if (s.warned) marks.push({ x: s.x, z: s.z, kind: 'glass_charge' });
    }
    const active = new Set<string>();
    for (const m of marks) {
      if (m.kind === 'repaired_shade' || m.kind === 'evacuation') continue;
      const key = `${m.kind}:${m.x}:${m.z}`;
      active.add(key);
      if (live.has(key)) continue;
      if (m.kind === 'wrecked_wagon') {
        const broken = new Area('wrecked wagon of the string', 892, DUST.sand);
        cart(broken, m.x, m.z, Math.atan2(TOWN.x - m.x, TOWN.z - m.z), { wreck: true, load: 'goods', collide: false });
        live.set(key, broken.finish(parent));
      } else {
        let shape = models.get(m.kind);
        if (!shape) { shape = makeAftermath(m.kind); models.set(m.kind, shape); }
        const model = shape.clone();
        model.position.set(m.x, A.h(m.x, m.z) + 0.03, m.z);
        model.rotation.y = Math.sin(m.z * 0.81 + m.x * 1.3) * Math.PI;
        parent.add(model);
        live.set(key, model);
      }
    }
    for (const [key, model] of live) {
      if (active.has(key)) continue;
      model.removeFromParent();
      if (key.startsWith('wrecked_wagon:')) model.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      live.delete(key);
    }
  };
}
