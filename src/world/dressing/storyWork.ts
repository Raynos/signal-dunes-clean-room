import * as THREE from 'three';
import { GroundWire } from '../../render/groundWire';
import { G } from '../../core/g';
import { ERG_RUNOUT, THREADNEEDLE_EAST_ARC, THREADNEEDLE_TRAVERSE } from '../razorTrail';
import { buildRazorWaymarks } from './razorWaymarks';
import { buildDroversBells } from './droversBells';
import { wreckStone } from './wreckShelters';
import { NettleBraid } from './nettleBraid';
import { nettlePracticeFrame, nettlePracticeWeight } from './lastwaterNettle';
import { POI } from '../zone';
import type { LastwaterLife } from '../../worldlogic/life';
import type { WorldScript } from '../../worldlogic/world';
import { ERG_REST, QUEST_SITES, UZUR_SCOUT } from '../../worldlogic/sites';
import { Area, Batch, DUST, M, S, latheGeo, makePropMaterial, sheetGeo } from './kit';
import { PAL, campfire, lanternBody, pot } from './furniture';

const UP = new THREE.Vector3(0, 1, 0);
const TETHER = new THREE.CylinderGeometry(0.024, 0.024, 1, 6);
const HEMP = new THREE.MeshLambertMaterial({ color: 0x786344 });
const SEA = new THREE.MeshLambertMaterial({ color: 0x8ba5a3, transparent: true, opacity: 0.65, depthWrite: false });
const WOOD = { color: PAL.wood, color2: PAL.woodPale, surf: S.WOOD, ground: null };
const IRON = { color: PAL.iron, color2: 0x635a4a, surf: S.METAL, ground: null };
const HIDE = { color: 0x705239, color2: 0xa48259, surf: S.CLOTH, ground: null };
const HEMP_PROP = { color: PAL.rope, surf: S.WOOD, ground: null };
const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const h = (x: number, z: number) => G.terrain.heightAt(x, z);
const axis = new THREE.Vector3();

function prop(parent: THREE.Object3D, name: string, draw: (b: Batch) => void): THREE.Mesh {
  const b = new Batch(560 + name.length);
  draw(b);
  const m = b.build(makePropMaterial(DUST.sand), name);
  parent.add(m);
  return m;
}

function tie(parent: THREE.Object3D, mat: THREE.Material = HEMP): THREE.Mesh {
  const rope = new THREE.Mesh(TETHER, mat);
  rope.visible = false;
  parent.add(rope);
  return rope;
}

function stretch(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  axis.subVectors(b, a);
  mesh.scale.y = axis.length();
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, axis.normalize());
}

function skinPack(batch: Batch, scale: number): void {
  const bag = latheGeo([[0,-0.5],[0.21,-0.48],[0.35,-0.34],[0.4,-0.06],[0.39,0.12],[0.32,0.22],[0.18,0.26],[0.13,0.34],[0,0.35]], 28);
  batch.add(bag, M(0, 0, 0, 0.3, 0, 0, [scale * 0.67, scale, scale * 1.13]), HIDE);
  // Follow the same elliptical section and turn as the hide.
  for (const [a, r] of [[.05,.398],[-.25,.371],[.285,.172]]) {
    const strap = new THREE.TorusGeometry(r * scale, .018 * scale, 5, 25);
    batch.add(strap, M(0, a * scale, 0, .3, Math.PI / 2, 0, [.67, 1.13, 1]), HEMP_PROP);
    strap.dispose();
  }
  for (let i = 0; i < 10; i++) {
    const y = (-0.44 + i * 0.06) * scale;
    const z = (0.44 - Math.abs(y / scale + 0.08) * 0.39) * scale;
    batch.beam(-0.021 * scale, y, z, 0.021 * scale, y + 0.029 * scale, z, 0.01 * scale, HEMP_PROP);
  }
  batch.cyl(0, 0.29 * scale, 0, 0.090 * scale, 0.12 * scale, 0.09 * scale, { ...WOOD, seg: 12 });
}

// One of Lastwater's delivery skins hangs from the crosspiece. Its
// two wet-blue tails are visible above the ridge before the coals.
function wayfarersFire(parent:THREE.Object3D){
  const area=new Area('Erg wayfarer’s fire',348,DUST.sand);
  const {x,z}=ERG_REST;
  campfire(area,x,z,true);
  const b=area.props,px=x-1.15,pz=z-.36,py=h(px,pz);
  b.frame(px,py,pz,-.62,()=>{
    for(let i=0;i<5;i++){
      const r=.43-i*.057;
      wreckStone(b,-.08+.045*Math.sin(4*i),-.14+i*.122,-.06+.07*Math.cos(i),r,.165,.84,328+i*13,
        {color:i%2?0x957358:0xc4a787,ground:py,slate:true});
    }
    b.beam(0,-.08,0,-.14,2.74,0,.063,{...WOOD,t2:.043,round:true});
    b.beam(-.7,1.69,.04,.26,1.8,.04,.038,{...WOOD,round:true});
    b.beam(-.53,1.67,.05,-.07,1.29,.05,.024,{...WOOD,round:true});
    for(const y of [.53,.62,1.72,1.765,1.81,2.09,2.58,2.64]){
      b.cyl(-y*.051,y,0,.073,.076,.032,{...HEMP_PROP,seg:9});
    }
    const buckle=new THREE.TorusGeometry(.103,.018,5,17);
    b.add(buckle,M(-.14,2.82,0),{...IRON,color:PAL.brass});
    buckle.dispose();
    for(const side of [-1,1]){
      b.beam(-.56,1.71,.04,-.54+side*.09,1.18,.04,.013,{...HEMP_PROP,round:true});
    }
    b.frame(-.54,1.04,.04,-.99,()=>skinPack(b,.64));
    // The split runs to the striped seam. Pleats catch alternating
    // sun and sky as the long ends roll over each other in the wind.
    for(let j=0;j<2;j++){
      const y=2.59-j*.28,len=j===0?1.43:1.08;
      const strip=sheetGeo(p(-.13,y,0),p(-.13-len,y-.1-j*.12,.28),
        p(-.1-len,y-.24-j*.16,.31),p(-.11,y-.275,0),16,4,{sag:.032,scallop:.025});
      const pos=strip.getAttribute('position'),color=strip.getAttribute('color');
      const c=new THREE.Color();
      for(let i=0;i<pos.count;i++){
        const u=(i%17)/16, v=Math.floor(i/17)/4;
        pos.setZ(i,pos.getZ(i)+Math.sin(13*u+j+v)*.107*u);
        pos.setY(i,pos.getY(i)+Math.sin(8*u+v+j*.45)*.104*u);
        c.setHex(i%17===3||i%17===13?PAL.cream:i%17===4||i%17===14?PAL.saffron:j?0x19747e:0x1d4771);
        color.setXYZ(i,c.r,c.g,c.b);
      }
      strip.computeVertexNormals();strip.computeBoundingBox();
      b.add(strip,null,{surf:S.CLOTH,ground:null,double:true,sway:localX=>Math.max(0,(-.13-localX)*.67)});
      strip.dispose();
    }
  });
  return area.finish(parent);
}

export function buildStoryWork(parent: THREE.Object3D, life: LastwaterLife, world: WorldScript): (dt: number) => void {
  const mesh = new THREE.Group();
  mesh.name = 'Lastwater’s water and field equipment';
  parent.add(mesh);
  buildRazorWaymarks(mesh);
  const ringPass = buildDroversBells(mesh);
  const skin = prop(mesh, 'seamed morning delivery skin', (b) => skinPack(b, 0.89));
  skin.matrixAutoUpdate = true;
  const lead = new LeadTrace(mesh);
  const braid = new NettleBraid(mesh);
  const scoutCord = prop(mesh, 'blue cord at the evacuation gate', (b) => {
    b.beam(0, -0.12, 0, -0.04, 2.31, 0, 0.056, { ...WOOD, round: true });
    b.beam(-0.04, 2.21, 0, 0.42, 2.26, 0.09, 0.034, { ...WOOD, round: true });
    b.box(0.21, 2.06, 0.02, 0.41, 0.22, 0.022, { color: 0x315f86, color2: 0x8eb7c4, surf: S.CLOTH, rz: 0.098 });
    const brass = new THREE.TorusGeometry(0.093, 0.019, 6, 15);
    b.add(brass, M(0.31, 1.92, 0.09), { ...IRON, color: PAL.brass });
    brass.dispose();
    for (let i = 0; i < 10; i++) {
      const x = 0.31 - i * 0.012, y = 1.85 - i * 0.107;
      b.beam(x, y, 0.09, x - 0.012, y - 0.12, 0.09, 0.025,
        { color: i % 2 ? 0x294c73 : 0x507899, surf: S.CLOTH, round: true });
    }
  });
  scoutCord.position.set(UZUR_SCOUT.x, h(UZUR_SCOUT.x, UZUR_SCOUT.z), UZUR_SCOUT.z);
  scoutCord.updateMatrix();
  scoutCord.visible = false;
  const cairns = prop(mesh, 'wind-frayed cairns along Threadneedle’s runout', (b) => {
    for (const i of [1, 3, 5]) {
      const [px, pz] = ERG_RUNOUT[i];
      const x = px - 2.8, z = pz + 0.25, y = h(x, z);
      for (let j = 0; j < 5; j++) {
        wreckStone(b,x+.054*Math.sin(j*1.66+i),y-.11+j*.125,z+.047*Math.cos(j*1.62+i),
          .466-j*.067,.159,.83,6127+i*974+j*31,{color:j%2?0xb79a73:0x946e57,ground:y,slate:true});
      }
      b.beam(x + 0.08, y + 0.28, z, x - 0.10, y + 1.51, z + 0.01, 0.039, { ...WOOD, round: true });
      const cloth = sheetGeo(p(x - 0.09, y + 1.43, z), p(x + 0.54, y + 1.37, z - 0.12),
        p(x + 0.4, y + 1.16, z - 0.14), p(x - 0.07, y + 1.19, z), 6, 3,
        { sag: 0.04, scallop: 0.045, stripes: [0xc09a76, PAL.madder, 5] });
      b.add(cloth, null, { surf: S.CLOTH, ground: null, double: true, sway: (v) => Math.max(0, (v - x) * 0.85) });
      cloth.dispose();
    }
    const outerCairns = [
      [THREADNEEDLE_EAST_ARC[0][0] + 1.5, THREADNEEDLE_EAST_ARC[0][1] + .48],
      [THREADNEEDLE_EAST_ARC[2][0], THREADNEEDLE_EAST_ARC[2][1] + 1.5],
      ...[0,2].map(i=>[THREADNEEDLE_TRAVERSE[i][0],THREADNEEDLE_TRAVERSE[i][1] + 1.9]),
    ];
    for (const [x,z] of outerCairns) {
      const y = h(x,z);
      for (let j = 0; j < 4; j++) {
        wreckStone(b,x+.034*j,y-.061+.113*j,z-.016*j,.366-.059*j,.151,.86,
          Math.round(x*61+z*83)+j*43,{color:j%2?0x987354:0xceb88c,ground:y,slate:true});
      }
      b.beam(x+.02,y+.19,z,x+.14,y+1.19,z+.08,.036,{ ...WOOD, round:true });
      const cloth = sheetGeo(p(x+.13,y+1.14,z+.08),p(x-.29,y+1.10,z+.16),
        p(x-.25,y+.92,z+.24),p(x+.10,y+.93,z+.09),5,3,{ sag:.027, scallop:.025, stripes:[0xbd9d58,0xd4bf85,3] });
      b.add(cloth,null,{ surf:S.CLOTH, ground:null, double:true, sway:v=>Math.max(0,(x-v)*.83) });
      cloth.dispose();
    }
  });
  const fire=wayfarersFire(mesh);
  const makeHandLamp = (lit: boolean) => prop(mesh, lit ? 'lamp keeper’s lit lantern' : 'lamp keeper’s unlit lantern', (b) => {
    if (lit) lanternBody(b, 0, -0.43, 0, 0.78);
    else {
      b.box(0, -.454, 0, .132, .024, .132, { ...IRON, color: PAL.brass });
      b.box(0, -.43, 0, .101, .156, .101, { ...IRON, surf: S.GLASS, color: 0x8f8068 });
      b.cyl(0, -.274, 0, .016, .086, .070, { ...IRON, color: PAL.brass, seg: 4, ry: Math.PI / 4 });
    }
    for (const x of [-.053, .053]) for (const z of [-.053, .053]) {
      b.beam(x, -.449, z, x, -.268, z, .012, { ...IRON, color: PAL.brass, round: true });
    }
    const handle = new THREE.TorusGeometry(0.067, 0.012, 6, 14, Math.PI);
    b.add(handle, M(0, -0.211, 0, 0, 0, 0, [1, 2.8, 1]), { ...IRON, color: 0xa48953 });
    handle.dispose();
    for (const side of [-1, 1]) {
      b.beam(side * .067, -.219, 0, side * .053, -.273, 0, .019, { ...IRON, color: PAL.brass, round: true });
    }
  });
  const nightLamp = makeHandLamp(true), dayLamp = makeHandLamp(false);
  nightLamp.matrixAutoUpdate = dayLamp.matrixAutoUpdate = true;
  nightLamp.visible = dayLamp.visible = false;
  const left = tie(mesh), right = tie(mesh), stream = tie(mesh, SEA);
  stream.scale.x = stream.scale.z = 0.42;
  const pourFrom = new THREE.Vector3(), pourTo = new THREE.Vector3();

  const { x: lx, z: lz } = QUEST_SITES.find((s) => s.id === 'nettle_load')!;
  const ly = h(lx, lz);
  const hook = p(lx, ly + 3.40, lz);
  prop(mesh, 'notched lash training crosspiece', b => nettlePracticeFrame(b, lx, ly, lz));
  const load = prop(mesh, 'nettle’s weighted hide and brass eye', nettlePracticeWeight);
  load.matrixAutoUpdate = true;
  const lashLine = tie(mesh);
  const loadTop = new THREE.Vector3();
  const fulcrum = p(lx, ly + 0.42, lz);

  const nests = world.barbNests.map((n) => {
    const brood = barbNest(mesh, n.id);
    brood.holder.position.set(n.x, h(n.x, n.z) + 0.09, n.z);
    return { ...brood, id: n.id };
  });
  const wire = new GroundWire(mesh);
  const conductors = ['west', 'east', 'south'].map((side, i) => {
    const site = QUEST_SITES.find((s) => s.id === `glass_conductor_${i + 1}`)!;
    return makeConductorHandle(mesh, side, site.x, site.z);
  });
  let age = 0;
  return (dt) => {
    age += dt;
    const eye = G.camera?.position;
    cairns.visible = !eye || Math.hypot(eye.x + 134, eye.z - 138) < 120;
    ringPass?.(dt);
    lead.update(dt);
    braid.update(eye);
    scoutCord.visible = world.canReturnToUzur;
    // The hearth and water flag stand here before the guards are
    // cleared. The event only changes permission to take a rest.
    fire.visible = cairns.visible;
    const d = life.delivery;
    const lamp = life.nightLamp.lit ? nightLamp : dayLamp;
    nightLamp.visible = life.nightLamp.visible && life.nightLamp.lit;
    dayLamp.visible = life.nightLamp.visible && !life.nightLamp.lit;
    if (lamp.visible) {
      lamp.position.copy(life.nightLamp.pos);
      lamp.rotation.set(Math.sin(age * 4) * 0.11, life.nightLamp.yaw, Math.cos(age * 3.4) * 0.10);
    }
    skin.visible = left.visible = right.visible = d.visible;
    stream.visible = d.visible && d.state === 'pouring';
    if (d.visible) {
      const tilt = d.state === 'pouring' ? Math.sin(Math.PI * d.progress) * 1.22 : Math.sin(age * 1.75) * 0.11;
      skin.position.copy(d.pos);
      skin.rotation.set(tilt, Math.atan2(d.right.x - d.left.x, d.right.z - d.left.z), Math.sin(age * 2.5) * 0.10);
      if (d.state === 'stacking') skin.scale.y = 0.72; else skin.scale.y = 1;
      pourFrom.copy(d.pos);
      pourFrom.y += 0.28;
      stretch(left, d.left, pourFrom);
      stretch(right, d.right, pourFrom);
      if (stream.visible) {
        pourFrom.z += 0.35;
        pourTo.copy(pourFrom).y -= 0.8;
        stretch(stream, pourFrom, pourTo);
      }
    }
    const l = world.lesson.load;
    load.visible = true;
    load.position.copy(l.active ? l.pos : fulcrum);
    load.rotation.z = l.caught ? 0.27 : Math.sin(l.age * 3) * 0.18;
    lashLine.visible = l.active && !l.caught;
    if (lashLine.visible) { loadTop.copy(load.position).y += 0.45; stretch(lashLine, hook, loadTop); }
    for (const n of nests) n.barb.visible = !G.story?.has(`picked:${n.id}`);
    const via = Number(G.story?.get('glass_grounded_via')) || 0;
    for (const [i, c] of conductors.entries()) {
      // The plinth still marks the site at a distance. Its moving lever and
      // small contact only matter within sight of the working assembly.
      c.mount.visible = !eye || eye.distanceToSquared(c.mount.position) < (c.mount.visible ? 66 : 62) ** 2;
      const pull = via === i + 1 && world.conduction.active && !G.ui?.settings?.reduceMotion
        ? THREE.MathUtils.smoothstep(world.conduction.age,0,.31) : 1;
      c.handle.rotation.x = via === i + 1 ? -.13-.73*pull : G.story?.has('glass_key_placed') ? -.13 : .18;
      c.core.visible = !!G.story?.has(`set:glass_conductor_${i + 1}`);
    }
    wire.update(world.conduction, via > 0);
  };
}

/** One lead rope pays out from the selected camel to Imra and the courier. */
class LeadTrace {
  private readonly segments = 22;
  private readonly sides = 6;
  private readonly mesh: THREE.Mesh;
  private readonly points = new THREE.Float32BufferAttribute(new Float32Array((this.segments + 1) * this.sides * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly halter = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private readonly courier = new THREE.Vector3();
  private time = 0;

  constructor(scene: THREE.Object3D) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.points);
    const tris: number[] = [];
    for (let i = 0; i < this.segments; i++) for (let j = 0; j < this.sides; j++) {
      const m = i * this.sides;
      const a = m + j, b = m + (j + 1) % this.sides;
      tris.push(a, a + this.sides, b, b, a + this.sides, b + this.sides);
    }
    geometry.setIndex(tris);
    this.mesh = new THREE.Mesh(geometry, HEMP);
    this.mesh.name = 'Imra’s paid-out lead rope';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    G.events?.on('story:cue', ({ id }) => {
      if (id !== 'epilogue_old_salt' && id !== 'epilogue_borrowed_camel' && id !== 'old_salt_reunion') return;
      this.time = 10;
      G.npcs?.get?.('imra')?.react('pass_lead');
    });
  }

  update(dt: number): void {
    this.time = Math.max(0, this.time - dt);
    const imra = G.npcs?.get?.('imra');
    const hasLead = G.camels?.storyLead && G.camels.getLeadHalter?.(this.halter);
    this.mesh.visible = this.time > 0 && !!imra && !!hasLead;
    if (!this.mesh.visible || !imra) return;
    if (!imra.body?.point('hand_r', this.hand)) this.hand.set(imra.pos.x + 0.31, imra.pos.y + 0.94, imra.pos.z + 0.21);
    const distance = this.hand.distanceTo(this.halter);
    if (distance > 7.5) { this.mesh.visible = false; return; }
    const hero = G.playerRig?.handL;
    if (hero && this.time < 8.7) {
      hero.getWorldPosition(this.courier);
      if (this.courier.distanceTo(this.hand) < 1.95) this.hand.lerp(this.courier, Math.min(1, (8.7 - this.time) / 1.2) * 0.82);
    }
    const from = this.halter, to = this.hand;
    const dx = to.x - from.x, dz = to.z - from.z;
    const length = Math.max(0.001, Math.hypot(dx, dz));
    const sag = Math.min(0.46, length * 0.17);
    for (let i = 0; i <= this.segments; i++) {
      const t = i / this.segments;
      const y = THREE.MathUtils.lerp(from.y, to.y, t) - 4 * sag * t * (1 - t);
      for (let j = 0; j < this.sides; j++) {
        const pitch = 2 * Math.PI * j / this.sides;
        const rib = Math.cos(pitch) * (0.021 + 0.003 * Math.sin(i * 3.9 + j));
        this.points.setXYZ(i * this.sides + j, from.x + dx * t - dz * rib / length,
          y + Math.sin(pitch) * 0.022, from.z + dz * t + dx * rib / length);
      }
    }
    this.points.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

function barbNest(parent: THREE.Object3D, id: string): { holder: THREE.Group; barb: THREE.Mesh } {
  const holder = new THREE.Group();
  holder.name = id;
  parent.add(holder);
  prop(holder, 'rib-nest wicker and catch straps', (b) => {
    for (let i = 0; i < 21; i++) {
      const a = i * 1.96, d = 0.29 + 0.4 * Math.abs(Math.sin(i * 3.11));
      const s = Math.sin(a), c = Math.cos(a);
      b.beam(s * d, 0.04 + 0.03 * (i % 3), c * d, Math.sin(a + 1.7) * 0.71, 0.15 + 0.035 * (i % 5), Math.cos(a + 1.7) * 0.73,
        0.018 + 0.007 * (i % 3), { ...WOOD, color: i % 4 ? PAL.frondDead : PAL.rope, round: true });
    }
    pot(b, 0.69, 0, -0.17, 2, 0.40, 0x825b42, 0.75);
  });
  const barb = prop(holder, 'Singer barb snagged in reeds', (b) => {
    for (const a of [-0.67, 0.09, 0.51]) {
      b.frame(a * 0.36, 0.08 + Math.abs(a) * 0.13, 0.16, a, () => {
        const tip = new THREE.BufferGeometry();
        tip.setAttribute('position', new THREE.Float32BufferAttribute([-0.095,0,0.26,0.095,0,0.26,0,0.16,0.23,-0.043,0.20,-0.16,0.04,0.18,-0.16,0,0.42,-0.34], 3));
        tip.setIndex([0,2,1,0,3,2,1,2,4,2,3,5,2,5,4,0,1,4,0,4,3,3,4,5]);
        tip.computeVertexNormals();
        b.add(tip, null, { color: 0xc2b696, color2: 0xf1dfb2, surf: S.BONE, ground: null });
        tip.dispose();
      });
    }
  });
  return { holder, barb };
}

function makeConductorHandle(parent: THREE.Object3D, side: string, x: number, z: number): { mount: THREE.Group; handle: THREE.Group; core: THREE.Mesh } {
  const a = Math.atan2(POI.spire_glass.x - x, POI.spire_glass.z - z);
  const mount = new THREE.Group();
  mount.name = `${side} conductor linkage`;
  mount.position.set(x - Math.sin(a) * 1.08, h(x, z) + 0.10, z - Math.cos(a) * 1.08);
  mount.rotation.y = a;
  parent.add(mount);
  const gilded = { color: 0xd99949, color2: 0xf8cb80, surf: S.METAL, ground: null, round:true };
  const copper = { color: 0x703a2a, color2: 0xc2784f, surf:S.METAL, ground:null, round:true };
  const jade = { color: 0x2b615e, color2: 0x42877e, surf:S.CERAMIC, ground:null, round:true };
  const pin = .474, socket=.345;
  prop(mount, 'bronze grounded lever saddle', (b) => {
    b.box(0, -.19, .08, 1.01, .29, .62, { color: PAL.stoneDark, color2: PAL.stone, surf: S.CHERT, ground: null, taper: .166 });
    b.box(0, .097, .09, .81, .072, .41, { ...IRON, taper:.1 });
    for (const s of [-1, 1]) {
      const x=.298*s;
      b.beam(x,.164,-.082,x,pin,0,.092,copper);
      b.beam(x,.156,.227,x,pin,0,.072,jade);
      b.beam(x,.13,-.07,x,.217,-.073,.106,gilded);
      b.beam(.224*s,pin,0,.374*s,pin,0,.146,copper);
      b.beam(.35*s,pin,0,.4*s,pin,0,.121,gilded);
      b.beam(.39*s,pin,0,.433*s,pin,0,.081,jade);
      b.beam(x,.876,.415,s*.145,1.092,socket,.042,copper);
      b.beam(x,.892,.432,s*.11,1.372,.511,.043,gilded);
    }
    b.beam(-.46,pin,0,.46,pin,0,.052,{ ...IRON,round:true });
    b.cyl(0,.832,socket,.165,.223,.145,{ ...copper,seg:8 });
    b.cyl(0,.936,socket,.184,.186,.056,{...gilded,seg:8});
    b.cyl(0,.984,socket,.142,.144,.021,{ ...IRON,seg:8 });
  });
  const handle = new THREE.Group();
  handle.position.y = pin;
  mount.add(handle);
  prop(handle, 'copper branch lever', (b) => {
    b.beam(-.206,0,0,.206,0,0,.097,gilded);
    for(const s of [-1,1]){
      b.beam(s*.165,0,0,s*.177,.27,-.14,.056,copper);
      b.beam(s*.177,.259,-.14,s*.243,.806,-.326,.041,gilded);
      b.beam(s*.165,.211,-.11,s*.187,.348,-.17,.074,jade);
      b.beam(s*.206,.799,-.33,s*.32,.799,-.33,.094,gilded);
      b.beam(s*.27,.799,-.33,s*.312,.799,-.33,.098,copper);
    }
    b.beam(-.221,.799,-.33,.221,.799,-.33,.072,{color:0xc43822,color2:0xf77839,surf:S.CLOTH,ground:null,round:true,glow:.16});
    for(let j=-2;j<=2;j++)b.beam(j*.085-.009,.8,-.33,j*.085+.009,.8,-.33,.076,gilded);
  });
  const core = prop(mount, 'seated fulgurite', (b) => {
    b.cyl(0,.981,socket,.183,.097,.219,{color:0x149ea9,color2:0x9df3e3,surf:S.GLASS,glow:.76,seg:6,ground:null});
    b.cyl(0,1.2,socket,.036,.183,.227,{color:0x8ce8db,color2:0xe4ffec,surf:S.GLASS,glow:1.16,seg:6,ground:null});
    b.cyl(0,1.171,socket,.194,.183,.04,{...gilded,seg:6});
    for (const s of [-1,1]) b.beam(.088*s,.994,socket,.152*s,1.206,socket-.085,.02,gilded);
  });
  return { mount, handle, core };
}
