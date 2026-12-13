import * as THREE from 'three';
import type { CreaturePose, WalkerAppearance } from '../core/contracts';
import { G } from '../core/g';
import { EWER, makeEwer } from './fennPose';
import type { HumanoidBody, Outfit } from '../entities/humanoidBody';
import { clamp01 } from '../core/math';
import { Batch, M, S, latheGeo, makePropMaterial, sheetGeo, type AddOpts } from '../world/dressing/kit';

const FLAX = 0xbda78a;
const DARK_LEATHER = { color: 0x543928, color2: 0x7c5840, surf: S.CLOTH };
const RAW_HIDE = { color: 0x71523b, color2: 0xa78557, surf: S.CLOTH };
const TWINE = { color: 0xbca074, color2: 0x89704b, surf: S.CLOTH };
const TIMBER = { color: 0x6c4930, color2: 0x8e6c46, surf: S.WOOD };
const STEEL = { color: 0x515a57, color2: 0xaeb2a3, surf: S.METAL };
const COPPER = { color: 0x82523a, color2: 0xb78458, surf: S.METAL };
const CLAY = { color: 0x9d5138, color2: 0xbc7452, surf: S.PLASTER };
const PAPER = { color: 0xbca982, color2: 0xe2d2ad, surf: S.CLOTH };

export function travelerOutfit(base: Outfit, seed: number, look: WalkerAppearance): Outfit {
  const dye = new THREE.Color(look.color);
  const linen = new THREE.Color(FLAX);
  const shade = new THREE.Color(0x312922);
  const trim = new THREE.Color(look.trim);
  const cloth = (blend: number) => dye.clone().lerp(linen, blend).getHex();
  return {
    ...base, seed,
    build: base.build * (.91 + (seed % 13) * .018),
    head: look.head, veil: look.veil ?? false, goggles: false,
    pauldron: look.gear === 'spear' && look.garment === 'shawl' ? 'left' : 'none',
    bracers: look.garment === 'jacket',
    mantle: look.garment === 'shawl',
    skirt: { shawl: .50, apron: .33, sash: .56, jacket: .30 }[look.garment] + (seed % 5) * .016,
    pack: false,
    colors: {
      ...base.colors,
      tunic: cloth(look.garment === 'apron' ? .28 : .10),
      cloak: dye.clone().lerp(shade, .14).getHex(),
      head: cloth(look.head === 'turban' ? .44 : .09),
      trim: trim.getHex(),
      scarf: trim.clone().lerp(dye, .12).getHex(),
      wraps: trim.clone().lerp(linen, .42).getHex(),
      trousers: dye.clone().lerp(shade, .62).getHex(),
      metal: 0x826c53,
    },
  };
}

function ring(batch: Batch, r: number, w: number, x: number, y: number, z: number, opts: AddOpts = TWINE, rotation = 0, yScale = 1): void {
  const geo = new THREE.TorusGeometry(r, w, 4, 12);
  batch.add(geo, M(x, y, z, 0, rotation, 0, [1, yScale, 1]), opts);
  geo.dispose();
}

function pot(batch: Batch, shape: [number, number][], color: AddOpts = CLAY, scale: number | [number, number, number] = 1): void {
  const geo = latheGeo(shape, 13);
  batch.add(geo, M(0, 0, 0, 0, 0, 0, scale), color);
  geo.dispose();
}

const BOTTLE = [[0, -.15], [.05, -.148], [.085, -.12], [.115, -.02], [.11, .07], [.077, .12], [.041, .14], [.034, .19], [.028, .19], [.023, .152], [0, .147]] as [number, number][];

function trimApron(batch: Batch, look: WalkerAppearance): void {
  const material = { color: look.trim, color2: look.color, surf: S.CLOTH };
  const a = new THREE.Vector3(-.18, -.12, -.149), b = new THREE.Vector3(.18, -.11, -.152);
  const c = new THREE.Vector3(.155, -.52, -.185), d = new THREE.Vector3(-.156, -.54, -.190);
  const mesh = new THREE.BufferGeometry();
  // Curved centre and rolled selvage keep the apron off the knees and around the hips.
  const points = [a, b, c, d, new THREE.Vector3(0, -.33, -.226)];
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(points.flatMap(v => v.toArray()), 3));
  mesh.setIndex([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]);
  mesh.computeVertexNormals();
  batch.add(mesh, null, { ...material, double: true });
  mesh.dispose();
  batch.beam(-.194, -.11, -.15, .194, -.1, -.152, .026, { ...RAW_HIDE, round: true });
  batch.box(.064, -.32, -.205, .128, .101, .025, { ...DARK_LEATHER, rz: -.085 });
  batch.beam(.001, -.225, -.223, .13, -.224, -.22, .009, { ...TWINE, round: true });
}

function beltMesh(outfit: Outfit, look: WalkerAppearance): THREE.Mesh | null {
  if (look.garment !== 'apron' && look.garment !== 'sash' && look.gear !== 'patch' && look.gear !== 'visor') return null;
  const batch = new Batch(outfit.seed);
  if (look.garment === 'apron') trimApron(batch, look);
  if (look.garment === 'sash') {
    const band = { color: look.trim, color2: look.color, surf: S.CLOTH };
    batch.beam(-.199, -.112, -.151, .184, -.13, -.172, .048, { ...band, round: true });
    batch.box(.16, -.18, -.185, .086, .055, .04, { ...band, rz: .23 });
    batch.beam(.153, -.13, -.183, .195, -.396, -.177, .046, { ...band, round: true, t2: .029 });
    batch.beam(.193, -.15, -.173, .238, -.318, -.16, .035, { ...band, round: true, t2: .018 });
  }
  if (look.gear === 'patch') {
    batch.box(-.123, .14, -.168, .126, .13, .013, { color: 0x667479, surf: S.CLOTH, rz: .13 });
    for (let i = 0; i < 5; i++) {
      const y = .146 + i * .025;
      batch.beam(-.18, y, -.178, -.168, y + .011, -.178, .0035, { ...TWINE, round: true });
    }
  }
  if (look.gear === 'visor') {
    batch.beam(.12, -.21, .183, .285, .078, .19, .095, { ...RAW_HIDE, round: true });
    batch.beam(.139, -.176, .184, .162, -.136, .184, .108, { ...TWINE, round: true });
    batch.beam(.237, -.006, .188, .258, .033, .188, .108, { ...TWINE, round: true });
    batch.beam(.259, .034, .188, .298, .103, .190, .073, { ...PAPER, round: true, t2: .058 });
  }
  return batch.build(makePropMaterial(), 'Walker dressings');
}

function toolMesh(seed: number, look: WalkerAppearance, waterseller: boolean): THREE.Mesh {
  const b = new Batch(seed);
  const binding = { ...TWINE, color: look.trim };
  switch (look.gear) {
    case 'jug':
      if (waterseller) { makeEwer(b); break; }
      pot(b, BOTTLE);
      ring(b, .094, .011, 0, .025, 0, binding, Math.PI / 2);
      b.beam(-.055, .14, -.005, -.12, .052, -.004, .021, { ...RAW_HIDE, round: true });
      b.beam(-.121, .052, -.004, -.092, -.083, -.001, .021, { ...RAW_HIDE, round: true });
      break;
    case 'waterskin':
      pot(b, [[0, -.15], [.078, -.134], [.137, -.035], [.143, .055], [.086, .132], [.041, .16], [.028, .21], [0, .21]], RAW_HIDE, [1, 1, .72]);
      b.cyl(0, .2, 0, .027, .03, .031, { ...TIMBER, seg: 8 });
      for (let i = 0; i < 7; i++) {
        const y = -.12 + i * .040;
        b.beam(-.012, y, .103, .013, y + .013, .101, .008, { ...TWINE, round: true });
      }
      b.beam(-.1, -.06, .035, .03, .25, .063, .022, { ...binding, round: true });
      break;
    case 'spear': {
      const bend = seed % 2 ? .019 : -.014;
      b.beam(0, -.72, 0, bend, .24, .004, .028, { ...TIMBER, round: true });
      b.beam(bend, .24, .004, bend + .028, .68, .009, .025, { ...TIMBER, round: true });
      b.cyl(bend + .028, .655, .009, .002, .042, .16, { ...STEEL, seg: 4, rz: -.045 });
      b.cyl(bend + .021, .635, .009, .022, .02, .048, { ...COPPER, seg: 8 });
      for (let i = 0; i < 4; i++) ring(b, .017, .006, bend, .102 + .014 * i, .004, binding, Math.PI / 2);
      break;
    }
    case 'pole':
    case 'lever':
      b.beam(.027, -.46, .008, -.028, .72, -.012, look.gear === 'pole' ? .041 : .049, { ...TIMBER, round: true, t2: .028 });
      for (const y of [-.33, .38]) ring(b, .025, .009, 0, y, 0, binding, Math.PI / 2);
      if (look.gear === 'lever') b.box(-.028, .68, -.01, .078, .114, .021, { ...STEEL, rz: -.033 });
      break;
    case 'spade':
      b.beam(0, -.33, .023, .01, .54, -.019, .033, { ...TIMBER, round: true });
      b.box(0, -.47, .041, .207, .178, .034, { ...STEEL, taper: .14, rx: -.18 });
      b.box(.011, .53, -.019, .173, .036, .043, RAW_HIDE);
      break;
    case 'slate':
      b.box(0, -.17, .006, .22, .29, .039, { ...TIMBER, taper: .035, rz: .04 });
      b.box(.002, -.148, .028, .177, .247, .016, { color: 0x303c40, color2: 0x56605e, surf: S.STONE, rz: .043 });
      for (let i = 0; i < 3; i++) b.beam(-.057, -.06 + i * .031, .040, .048, -.037 + i * .023, .040, .006, PAPER);
      b.beam(-.085, -.06, .046, -.056, .022, .043, .016, { ...PAPER, round: true });
      break;
    case 'visor':
      b.box(0, .108, -.094, .163, .028, .073, { ...COPPER, taper: .11, rx: -.14 });
      b.box(0, .129, -.099, .148, .012, .044, { ...RAW_HIDE, rx: -.14 });
      for (const side of [-1, 1]) {
        b.box(side * .092, .101, -.075, .051, .032, .084, { ...COPPER, ry: side * -.32, rz: side * -.14 });
        b.box(side * .113, .081, -.025, .024, .032, .077, { ...RAW_HIDE, ry: side * -.28 });
      }
      break;
    case 'rubbing':
      b.cyl(0, -.19, .001, .059, .06, .348, { ...RAW_HIDE, seg: 11 });
      b.cyl(0, .15, .001, .063, .061, .041, { ...COPPER, seg: 12 });
      b.cyl(0, .183, .001, .041, .048, .068, { ...PAPER, seg: 11, open: true });
      b.beam(-.056, -.104, .025, .072, .14, .038, .021, { ...binding, round: true });
      break;
    case 'basket':
      pot(b, [[0, -.15], [.11, -.147], [.16, -.10], [.19, .10], [.185, .11], [.176, .094], [.155, -.084], [.11, -.13]], { ...TWINE, surf: S.WOOD }, [1, 1, .73]);
      for (const y of [-.1, -.05, 0, .054, .104]) ring(b, .17 + y * .19, .012, 0, y, 0, RAW_HIDE, Math.PI / 2, .73);
      ring(b, .10, .014, -.015, .126, .016, TWINE, 0, .72);
      break;
    case 'reel':
      b.cyl(0,-.023,0,.041,.043,.147,{ ...TIMBER, seg:10 });
      for (const y of [-.087,.035]) {
        b.cyl(0,y,0,.086,.091,.017,{ ...TIMBER, seg:14 });
        ring(b,.084,.006,0,y-.008,0,RAW_HIDE,Math.PI/2);
        b.cyl(0,y+.008,0,.024,.026,.013,{ ...COPPER, seg:9 });
      }
      b.cyl(0,-.025,0,.069,.067,.100,{ ...TWINE, seg:13 });
      for (const y of [-.068,-.054,-.04,-.026,-.012,.002,.015,.026]) {
        ring(b,.07,.006,0,y,0,y===-.026?binding:TWINE,Math.PI/2);
      }
      b.beam(.065,.034,0,.088,.090,.012,.016,{ ...TIMBER, round:true });
      b.beam(.071,-.008,.012,.091,-.047,.032,.005,TWINE);
      b.beam(.091,-.047,.032,.116,-.056,.041,.005,TWINE);
      break;
    case 'banner_strip': {
      const a = new THREE.Vector3(-.082,.025,.014), c = new THREE.Vector3(.096,-.216,-.028);
      const z = new THREE.Vector3(.082,.006,.014), end = new THREE.Vector3(-.063,-.273,.029);
      const cloth = sheetGeo(a,z,c,end,8,9,{ sag:.024, stripes:[0x794943,0xae8664,2] });
      b.add(cloth,null,{ surf:S.CLOTH, double:true, ground:null });
      b.beam(-.075,.018,.016,.079,.002,.013,.022,{ ...DARK_LEATHER,round:true });
      for (let i=0; i<6; i++) {
        const x = -.056+i*.024, y = -.268+i*.008;
        b.beam(x,y,.019-i*.007,x+.012,y-.017,.022-i*.006,.003,TWINE);
      }
      break;
    }
    case 'snuffer':
      b.beam(0, -.154, 0, .012, .166, -.02, .015, { ...TIMBER, round: true });
      b.cyl(.012, .136, -.021, .017, .043, .055, { ...COPPER, seg: 10, open: true });
      ring(b, .02, .006, 0, -.13, 0, COPPER, Math.PI / 2);
      break;
    case 'cup':
      pot(b, [[0, -.081], [.05, -.079], [.074, .042], [.07, .054], [.066, .044], [.043, -.069]], RAW_HIDE);
      ring(b, .079, .008, 0, .042, 0, binding, Math.PI / 2);
      break;
    case 'reeds':
      for (let i = 0; i < 7; i++) {
        const x = Math.sin(i * 1.87) * .045, z = Math.cos(i * 1.87) * .05;
        b.beam(x, -.22 + .015 * i, z, x * 1.7, .21 + .029 * i, z * 1.25, .014, { ...TIMBER, round: true, t2: .006 });
      }
      for (const y of [-.13, .083]) ring(b, .059, .012, 0, y, 0, TWINE, Math.PI / 2);
      break;
    case 'trace':
      for (let i = 0; i < 3; i++) ring(b, .086 + i * .009, .013, .002 * i, -.018 + i * .013, 0, RAW_HIDE, .14, 1.5);
      b.beam(.058, -.09, .006, .16, -.22, .035, .018, { ...RAW_HIDE, round: true });
      ring(b, .024, .008, -.04, .1, 0, COPPER);
      break;
    case 'shears':
      for (const side of [-1, 1]) {
        ring(b, .041, .009, side * .04, -.097, 0, COPPER, .13, 1.2);
        b.beam(side * .034, -.052, .001, -side * .018, .148, .004, .019, STEEL);
      }
      b.cyl(0, -.014, .004, .019, .018, .021, { ...COPPER, seg: 6, rx: Math.PI / 2 });
      break;
    case 'pouch':
      pot(b, [[0, -.117], [.074, -.115], [.105, -.072], [.103, .048], [.074, .082], [.025, .098], [0, .099]], DARK_LEATHER, [1, 1, .63]);
      ring(b, .088, .007, 0, .025, 0, binding, Math.PI / 2, .69);
      break;
    case 'hammer':
      b.beam(0, -.115, .018, .008, .29, .010, .026, { ...TIMBER, round: true, t2: .021 });
      b.box(.008, .267, .013, .147, .073, .068, { ...STEEL, taper: .11 });
      b.box(-.068, .267, .013, .023, .077, .075, { ...STEEL, color: 0x89908d });
      b.box(.081, .267, .013, .017, .056, .063, { ...STEEL, taper: .42 });
      ring(b,.015,.006,.001,-.097,.018,binding,Math.PI/2);
      break;
    case 'brush':
      b.beam(0, -.105, .002, .002, .100, -.008, .021, { ...TIMBER, round: true, t2: .015 });
      b.box(0, .148, -.007, .095, .132, .041, { ...TIMBER, taper: .38 });
      for (let i=0;i<15;i++) {
        const x=(i%3-1)*.027, y=.105+Math.floor(i/3)*.021;
        b.beam(x,y,-.023,x*1.11,y,-.067-((i*7)%5)*.002,.022,{ ...TWINE, round: true, t2: .011 });
      }
      break;
  }
  return b.build(makePropMaterial(), `Walker kit · ${look.gear}`);
}

type Mount = [x: number, y: number, z: number, rx?: number, ry?: number, rz?: number];
const IDLE: Partial<Record<WalkerAppearance['gear'], Mount>> = {
  pole: [.03, .035, .181, .065, -.10, -.46],
  spear: [.04, .04, .192, -.016, -.05, -.24],
  spade: [-.119, -.023, .17, .12, .06, .46],
  visor: [0, 0, 0],
  slate: [-.203, -.18, -.11, .07, 2.67, -.12],
  rubbing: [.176, -.182, .15, .02, 0, -.30],
  basket: [-.04, -.04, .23, .15, 0, .10],
  waterskin: [.14, -.11, .205, .02, .12, -.16],
  lever: [.04, -.085, .18, 0, 0, -.45],
  reeds: [-.01, -.097, .19, .15, .13, .54],
  shears: [.19, -.32, -.14, 0, -.34, .72],
  hammer: [.19, -.22, -.133, 0, -.29, .93],
  brush: [.22, -.22, -.06, 0, .48, .68],
  banner_strip: [-.218, -.25, -.03, .08, -.7, -.19],
};

export class TravelerGear {
  private readonly cloth: THREE.Mesh | null;
  private readonly prop: THREE.Mesh | null;
  private placement: 'body' | 'right' | 'left' = 'body';
  private handoff = 1;
  private readonly source = new THREE.Vector3();
  private readonly destination = new THREE.Vector3();
  private readonly wearer = new THREE.Vector3();
  private readonly strikingFace = new THREE.Vector3();
  private readonly sourceRotation = new THREE.Quaternion();
  private readonly destinationRotation = new THREE.Quaternion();

  constructor(private readonly body: HumanoidBody, private readonly look: WalkerAppearance, private readonly streetRange = Infinity, private readonly waterseller = false) {
    this.cloth = beltMesh(body.outfit, look);
    if (this.cloth) {
      // Thin belts lie against the clothed body. Keep their own shadows
      // at conversation distance, then let the body carry the outline.
      this.cloth.userData.walkerKit=true;
      this.cloth.userData.liesOnCoat=true;
      body.bones.spine.add(this.cloth);
    }
    this.prop = look.gear === 'patch' ? null : toolMesh(body.outfit.seed, look, waterseller);
    if (this.prop) {
      this.prop.userData.walkerKit=true;
      this.prop.matrixAutoUpdate = true;
      this.mount('body', false);
    }
  }

  private mount(place: TravelerGear['placement'], transition: boolean): void {
    const mesh = this.prop!;
    const bone = place === 'right' ? this.body.bones.handR : place === 'left' ? this.body.bones.handL :
      this.look.gear === 'visor' ? this.body.bones.head : this.body.bones.spine;
    const hip = this.look.gear === 'snuffer' || this.look.gear === 'cup' ? -.229 : .23;
    const grip: Mount = this.waterseller && this.look.gear === 'jug' ?
      [EWER.lateral, -EWER.forward, -EWER.drop, Math.PI / 2] : this.look.gear === 'snuffer' ? [0, -.075, -.083, -Math.PI / 2, .04] :
      [0, -.09, -.04, (this.look.gear === 'hammer' || this.look.gear === 'brush' ? -1 : 1) * Math.PI / 2];
    const m: Mount = place === 'body' ? IDLE[this.look.gear] ?? [hip, -.29, -.017, 0, .3, -.13] : grip;
    if (transition) {
      mesh.getWorldPosition(this.source);
      mesh.getWorldQuaternion(this.sourceRotation);
      bone.worldToLocal(this.source);
      bone.getWorldQuaternion(this.destinationRotation);
      this.sourceRotation.premultiply(this.destinationRotation.invert());
    }
    bone.add(mesh);
    mesh.position.set(m[0], m[1], m[2]);
    mesh.rotation.set(m[3] ?? 0, m[4] ?? 0, m[5] ?? 0);
    this.destination.copy(mesh.position);
    this.destinationRotation.copy(mesh.quaternion);
    this.handoff = transition ? 0 : 1;
    this.placement = place;
  }

  update(p: CreaturePose, dt: number): void {
    if (G.camera && Number.isFinite(this.streetRange)) {
      this.body.group.getWorldPosition(this.wearer);
      const visible = G.camera.position.distanceToSquared(this.wearer) < this.streetRange ** 2;
      if (this.cloth) this.cloth.visible = visible;
      if (this.prop) this.prop.visible = visible;
    }
    if (!this.prop) return;
    const job = p.gesture || (p.action === 'talk' ? '' : p.task);
    let place: TravelerGear['placement'] = 'body';
    if (p.dead < 0) {
      if (this.look.gear === 'jug' && (job === 'carry_jug' || job === 'fill_jug' || job === 'set_jug' ||
        job === 'carry_water_evacuation' || job === 'offer_water' || job === 'pour_cups' || job === 'pour_evacuation')) place = 'right';
      if ((this.look.gear === 'cup' || this.look.gear === 'waterskin') && (job === 'drink_cup' || job === 'pour_cups' ||
        job === 'refilling' || job === 'offer_water')) place = 'right';
      if (this.look.gear === 'snuffer' && (job === 'trim_lamp' || job === 'polish_lamp')) place = 'left';
      if (this.look.gear === 'reel' && (job === 'reel_kite' || job === 'splice_kite' || job === 'braid_lash' ||
        job === 'test_knot' || job === 'tie_evacuation' || job === 'mend_kite_tether')) place = 'left';
      if (this.look.gear === 'slate' && (job === 'check_names' || job === 'scratch_name' ||
        job === 'count_evacuation' || job === 'copy_wall' || job === 'carry_ledger' || job === 'count_strikes')) place = 'left';
      if (this.look.gear === 'banner_strip' && job === 'fold_banner') place = 'left';
      if (this.look.gear === 'trace' && job === 'mend_trace') place = 'left';
      if (this.look.gear === 'hammer' && job === 'tend_forge') place = 'right';
      if (this.look.gear === 'brush' && job === 'brush_camel') place = 'right';
    }
    if (place !== this.placement) this.mount(place, true);
    if (this.handoff < 1) {
      this.handoff = clamp01(this.handoff + dt / .26);
      const s = this.handoff * this.handoff * (3 - 2 * this.handoff);
      this.prop.position.copy(this.source).lerp(this.destination, s);
      this.prop.quaternion.copy(this.sourceRotation).slerp(this.destinationRotation, s);
    }
  }

  workTip(out: THREE.Vector3, base = false): boolean {
    if (!this.prop || this.placement !== 'right' || this.handoff < 1) return false;
    if (this.look.gear === 'jug') {
      this.prop.localToWorld(out.set(0, base ? -.15 : this.waterseller ? EWER.lip : .190, 0));
      return true;
    }
    if (base || this.look.gear !== 'hammer') return false;
    this.prop.localToWorld(out.set(-.079, .305, .013));
    this.prop.localToWorld(this.strikingFace.set(.089, .3, .013));
    if (this.strikingFace.y < out.y) out.copy(this.strikingFace);
    return true;
  }

  dispose(): void {
    for (const mesh of [this.prop, this.cloth]) {
      mesh?.removeFromParent();
      mesh?.geometry.dispose();
    }
  }
}
