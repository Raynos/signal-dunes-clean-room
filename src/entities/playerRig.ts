// The player's body: the wanderer outfit, a simulated cloak and scarf, driven by the motor.

import * as THREE from 'three';
import { G } from '../core/g';
import { angleDelta, damp, clamp } from '../core/math';
import { buildHumanoid, heroOutfit, humanoidGeometry, OUTFITS, type HumanoidBody } from './humanoidBody';
import { HumanoidAnimator, makeDrive, driveFromCombat, type HumanoidDrive, type HumanoidMode } from './humanoidAnim';
import { ClothSheet, type ClothSphere } from './cloth';
import { ITEMS } from '../rpg/items';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();

export class PlayerRig {
  readonly group = new THREE.Group();
  readonly body: HumanoidBody;
  readonly anim: HumanoidAnimator;
  readonly drive: HumanoidDrive = makeDrive();
  private readonly standing = makeDrive();
  readonly cloak: ClothSheet;
  readonly scarfA: ClothSheet;
  readonly scarfB: ClothSheet;
  /** Sockets for weapons: in the right hand, on the back, at the left hip. */
  readonly handR = new THREE.Group();
  readonly handL = new THREE.Group();
  readonly tipL = new THREE.Object3D();
  readonly tipR = new THREE.Object3D();
  readonly back = new THREE.Group();
  readonly hip = new THREE.Group();
  private spheres: ClothSphere[] = [];
  private lastYaw = 0;
  private visY = 0;
  private support = new THREE.Vector3();
  private started = false;
  private turn = 0;

  constructor() {
    const o = OUTFITS.wanderer;
    this.body = buildHumanoid(o, { unique: true, hero: true });
    this.anim = new HumanoidAnimator(this.body);
    this.group.add(this.body.group);
    G.scene.add(this.group);

    this.cloak = new ClothSheet({ cols: 11, rows: 10, topWidth: 0.62, bottomWidth: 1.05, length: 0.86, color: o.colors.cloak, trim: o.colors.trim, restOrigin: [0, 1.45, 0.2], worked: true });
    this.scarfA = new ClothSheet({ cols: 2, rows: 9, topWidth: 0.1, bottomWidth: 0.075, length: 0.86, color: o.colors.scarf, trim: 0xf1c15a, restOrigin: [0.4, 1.5, 0.3] });
    this.scarfB = new ClothSheet({ cols: 2, rows: 7, topWidth: 0.09, bottomWidth: 0.06, length: 0.6, color: o.colors.scarf, trim: 0xf1c15a, restOrigin: [0.6, 1.5, 0.3] });
    this.scarfA.gravity = 4.2; this.scarfA.windScale = 2.6; this.scarfA.drag = 1.6;
    this.scarfB.gravity = 4.6; this.scarfB.windScale = 2.9; this.scarfB.drag = 1.7;
    this.cloak.gravity = 8.5; this.cloak.windScale = 0.5; this.cloak.drag = 1.6;
    G.scene.add(this.cloak.mesh, this.scarfA.mesh, this.scarfB.mesh);
    for (let i = 0; i < 11; i++) this.spheres.push({ c: new THREE.Vector3(), r: 0.2 });

    const b = this.body.bones;
    this.handR.position.set(0, -0.075, -0.02);
    b.handR.add(this.handR);
    this.handL.position.set(0, -0.075, -0.02);
    b.handL.add(this.handL);
    this.handL.add(this.tipL);
    this.handR.add(this.tipR);
    this.back.position.set(0, 0.1, 0.19);
    b.chest.add(this.back);
    this.hip.position.set(-0.17, 0.02, 0.02);
    b.hips.add(this.hip);

    G.events.on('player:land', (e) => {
      this.drive.land = e.impact;
    });
    G.events.on('player:respawn', () => {
      this.started = false;
    });
    // the garb worn shows on the body
    G.events.on('rpg:equip', (e) => {
      if (e.slot !== 'garb') return;
      this.body.mesh.geometry = humanoidGeometry(heroOutfit((e.itemId && ITEMS[e.itemId]?.garb?.tier) || 1), true);
    });
  }

  /** Only the visual pose moves at the title. Saved actors, clock and input stay frozen. */
  title(dt: number, origin: THREE.Vector3, yaw: number, time: number) {
    this.group.position.copy(origin);
    this.group.rotation.y = yaw;
    this.standing.modeT = time;
    this.anim.update(dt, this.standing);
    this.dress(dt, time, true);
    this.started = false;
  }

  update(dt: number) {
    const m = G.motor;
    const d = this.drive;
    const b = this.body.bones;
    if (!this.started) {
      this.visY = m.pos.y;
      this.lastYaw = m.yaw;
      this.started = true;
    }
    // Visual height: smooth out auto-steps and heightfield facets without lagging real falls.
    const dy = m.pos.y - this.visY;
    this.visY = !m.grounded || Math.abs(dy) > 0.7 ? m.pos.y : damp(this.visY, m.pos.y, 26, dt);
    this.group.position.set(m.pos.x, this.visY, m.pos.z);
    this.group.rotation.y = m.yaw;

    // ---- drive ----
    const sy = Math.sin(m.yaw), cy = Math.cos(m.yaw);
    const sp = m.speed;
    d.speed = sp;
    if (sp > 0.2) {
      d.moveF = (-sy * m.vel.x - cy * m.vel.z) / sp;
      d.moveX = (cy * m.vel.x - sy * m.vel.z) / sp;
    } else {
      d.moveF = 1;
      d.moveX = 0;
    }
    const st = m.state;
    const mode: HumanoidMode = st === 'external' ? 'ride' : (st as HumanoidMode);
    d.modeT = m.stateTime;
    d.mode = mode;
    d.vy = m.vel.y;
    const rawTurn = dt > 0 ? angleDelta(this.lastYaw, m.yaw) / dt : 0;
    this.turn = damp(this.turn, clamp(rawTurn, -8, 8), 10, dt);
    this.lastYaw = m.yaw;
    d.turn = this.turn;
    d.carve = m.carve;
    d.tuck = (m as any).tuck ?? 0;
    const n = m.groundNormal;
    d.slope = m.grounded && n.y > 0.3 ? clamp(-(n.x * -sy + n.z * -cy) / n.y, -0.8, 0.8) : 0;
    d.support=undefined;
    if (m.grounded && (mode==='ground'||mode==='stagger')) {
      const normal=G.uzur?.onBoard ? G.uzur.supportNormal : n;
      if(normal && normal.y>.48) {
        d.support=this.support.set(cy*normal.x-sy*normal.z,normal.y,sy*normal.x+cy*normal.z).normalize();
        d.floorOffset=clamp(m.pos.y-this.visY,-.115,.115);
      }
    }
    d.sprint = m.sprinting ? 1 : 0;
    const combat = G.combat;
    driveFromCombat(d, combat as any);
    const stance = combat?.stance ?? 'none';
    d.aimPitch = G.cam && (m.strafe || stance === 'ranged') ? G.cam.pitch : 0;

    this.anim.update(dt, d);

    this.dress(dt, G.time.now, (G.cam?.fpBlend ?? 0) < 0.82);
  }

  private dress(dt: number, now: number, show: boolean) {
    const b = this.body.bones;
    this.body.mesh.visible = show;
    this.cloak.mesh.visible = show;
    this.scarfA.mesh.visible = show;
    this.scarfB.mesh.visible = show;

    // ---- cloth ----
    this.group.updateMatrixWorld(true);
    const S = this.spheres;
    b.chest.getWorldPosition(S[0].c); S[0].c.y += 0.06; S[0].r = 0.225;
    b.spine.getWorldPosition(S[1].c); S[1].r = 0.2;
    b.hips.getWorldPosition(S[2].c); S[2].c.y -= 0.02; S[2].r = 0.225;
    b.thighL.getWorldPosition(_v); b.shinL.getWorldPosition(_w);
    S[3].c.copy(_v).lerp(_w, 0.45); S[3].r = 0.125;
    S[5].c.copy(_v).lerp(_w, 0.95); S[5].r = 0.1;
    b.thighR.getWorldPosition(_v); b.shinR.getWorldPosition(_w);
    S[4].c.copy(_v).lerp(_w, 0.45); S[4].r = 0.125;
    S[6].c.copy(_v).lerp(_w, 0.95); S[6].r = 0.1;
    // upper back and shoulders, so the cloak lies over them instead of through them
    S[7].c.set(0, 0.12, 0.04).applyMatrix4(b.chest.matrixWorld); S[7].r = 0.19;
    b.armL.getWorldPosition(S[9].c); S[9].r = 0.105;
    b.armR.getWorldPosition(S[10].c); S[10].r = 0.105;
    b.head.getWorldPosition(S[8].c); S[8].c.y += 0.1; S[8].r = 0.15;

    const pins = this.cloak.pins;
    const nPin = pins.length;
    for (let i = 0; i < nPin; i++) {
      const u = (i / (nPin - 1)) * 2 - 1; // -1 .. 1 across the shoulders
      // hung from under the back of the shoulder mantle
      const a = u * 1.3;
      pins[i].set(Math.sin(a) * 0.25, -0.02 - 0.13 * Math.pow(Math.cos(a), 3), Math.cos(a) * 0.168 + 0.012).applyMatrix4(b.chest.matrixWorld);
    }
    this.cloak.update(dt, S, now);
    this.scarfA.pins[0].set(-0.1, 0.02, 0.085).applyMatrix4(b.neck.matrixWorld);
    this.scarfA.pins[1].set(-0.02, 0.03, 0.105).applyMatrix4(b.neck.matrixWorld);
    this.scarfA.update(dt, S, now + 1.7);
    this.scarfB.pins[0].set(-0.03, 0.0, 0.1).applyMatrix4(b.neck.matrixWorld);
    this.scarfB.pins[1].set(0.05, 0.0, 0.095).applyMatrix4(b.neck.matrixWorld);
    this.scarfB.update(dt, S, now + 4.1);
  }
}
