// The player's body: the wanderer outfit, a simulated cloak and scarf, driven by the motor.

import * as THREE from 'three';
import { G } from '../core/g';
import { angleDelta, damp, clamp, smoothstep } from '../core/math';
import { singerFrame } from '../mounts/singerFrame';
import { SINGER_TUNING as T, type Singer } from '../mounts/singer';
import { buildHumanoid, heroOutfit, humanoidGeometry, OUTFITS, type HumanoidBody } from './humanoidBody';
import { HumanoidAnimator, makeDrive, driveFromCombat, type HumanoidDrive, type HumanoidMode } from './humanoidAnim';
import { ClothSheet, type ClothSphere } from './cloth';
import { Reins, saddleFrame } from './saddle';
import { GarmentWear } from './garmentWear';
import { immersion } from '../world/waterLevel';
import { HeartStone } from './heartStone';
import { hoodFabric, hoodCoverage, setHoodCoverage } from './nearHood';
import { ITEMS } from '../rpg/items';

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _axis = new THREE.Vector3(), _side = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _deck = new THREE.Quaternion();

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
  private heart?:HeartStone;
  private readonly saddle=new THREE.Matrix4();
  private readonly lastSeat=new THREE.Vector3();
  private astride=false;
  private swingSide=1;
  private leaveTime=0;
  private stepOff=false;
  private readonly reins=new Reins();
  readonly wear=new GarmentWear();
  private spheres: ClothSphere[] = [];
  private lastYaw = 0;
  private visY = 0;
  private support = new THREE.Vector3();
  private lash = new THREE.Vector3();
  private started = false;
  private turn = 0;

  constructor() {
    const o = OUTFITS.wanderer;
    this.body = buildHumanoid(o, { unique: true, hero: true });
    this.anim = new HumanoidAnimator(this.body);
    this.group.add(this.body.group);
    G.scene.add(this.group);

    this.cloak = new ClothSheet({ cut:'skirt', cols: 17, rows: 10, topWidth: .45, bottomWidth: .73, length: .565, color: o.colors.cloak, trim: o.colors.trim, restOrigin: [0, 1.00, 0.15], worked: true, smooth:2 });
    this.scarfA = new ClothSheet({ cut:'left', cols: 4, rows: 13, topWidth: .085, bottomWidth: .072, length: .784, smooth:2, color: o.colors.scarf, trim: 0xf1c15a, restOrigin: [0.4, 1.5, 0.3] });
    this.scarfB = new ClothSheet({ cut:'right', cols: 4, rows: 10, topWidth: .063, bottomWidth: .059, length: .586, smooth:2, color: o.colors.scarf, trim: 0xf1c15a, restOrigin: [0.6, 1.5, 0.3] });
    hoodFabric(this.body.material);
    hoodFabric(this.cloak.mesh.material as THREE.Material); // one cloth material for all three sheets
    this.scarfA.gravity = 4.2; this.scarfA.windScale = 2.3; this.scarfA.drag = 4.9;
    this.scarfB.gravity = 4.6; this.scarfB.windScale = 2.3; this.scarfB.drag = 5.5;
    this.cloak.gravity = 8.5; this.cloak.windScale = 0.5; this.cloak.drag = 6.3;
    G.scene.add(this.cloak.mesh, this.scarfA.mesh, this.scarfB.mesh, this.reins.mesh);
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
      this.astride=false;
      this.leaveTime=0;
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
    const heart = G.uzur?.state==='heart' ? G.uzur : null;
    if (!this.started) {
      this.visY = m.pos.y;
      this.lastYaw = m.yaw;
      this.started = true;
    }
    // Visual height: smooth out auto-steps and heightfield facets without lagging real falls.
    const dy = m.pos.y - this.visY;
    this.visY = !m.grounded || Math.abs(dy) > 0.7 ? m.pos.y : damp(this.visY, m.pos.y, 26, dt);
    this.group.position.set(m.pos.x, this.visY, m.pos.z);
    this.group.rotation.set(0, m.yaw, 0);
    const singer: Singer|undefined = m.state==='external' && G.singer?.hasPlayer ? G.singer : undefined;
    d.undertow=singer?.climbProgress;
    d.towSide=singer?.towSide;
    d.ducked=singer?.riderDucked;
    if(singer) {
      this.visY=m.pos.y;
      this.group.position.copy(m.pos);
      const progress=smoothstep(.57,1,singer.climbProgress);
      const deck=singerFrame(singer.segments[T.riderSeg],singer.bank,_basis);
      this.group.quaternion.slerp(_deck.setFromRotationMatrix(deck),progress);
    }
    if(heart) {
      // The last step happens on moving stone. Take the full rigid frame,
      // without the terrain step filter that would leave the rider behind.
      this.visY=m.pos.y;
      this.group.position.copy(heart.ritual.feet);
      const up=heart.supportNormal, yaw=heart.ritual.yaw;
      _side.set(Math.cos(yaw),0,-Math.sin(yaw));
      _axis.crossVectors(_side,up).normalize();
      _side.crossVectors(up,_axis).normalize();
      this.group.quaternion.setFromRotationMatrix(_basis.makeBasis(_side,up,_axis));
    }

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
    d.lookYaw = singer ? clamp(this.turn*.58,-.5,.5) : 0;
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
    driveFromCombat(d, heart ? null : combat as any);
    if(heart)d.support=undefined;
    const stance = combat?.stance ?? 'none';
    d.aimPitch = G.cam && (m.strafe || stance === 'ranged') ? G.cam.pitch : 0;
    d.lashGrip=undefined;
    if (mode==='grapple' && combat?.whip?.phase==='latched') {
      const {x,y,z}=combat.whip.tip;
      const dx=x-m.pos.x,dz=z-m.pos.z;
      d.lashGrip=this.lash.set(cy*dx-sy*dz,y-m.pos.y,sy*dx+cy*dz);
    }

    const depth=immersion(m.pos.x,m.pos.y,m.pos.z,G.terrain);
    d.wade=mode==='ground'?depth:0;
    this.wear.cross(dt,sp,m.surface,m.grounded,mode==='slide',depth);
    this.body.material.userData.journey.copy(this.wear.state);
    (this.cloak.mesh.material as THREE.Material).userData.journey.copy(this.wear.state);
    this.anim.update(dt, d);
    const ride=mode==='ride'&&!singer&&!heart ? G.camels : undefined;
    const progress=ride?.saddleProgress ?? 0;
    let riding:'bare'|'saddled'|undefined;
    const free=d.armed==='none'&&!d.action;
    if(progress>0){
      this.leaveTime=0;
      const mount=ride.mounted;
      if(mount&&progress<.39){
        this.swingSide=(mount.pos.x-m.pos.x)*Math.cos(mount.yaw)-(mount.pos.z-m.pos.z)*Math.sin(mount.yaw)<0?-1:1;
      }
      const weight=smoothstep(.19,.94,progress);
      const sweep=Math.sin(Math.PI*smoothstep(.19,.91,progress))*this.swingSide;
      this.anim.sitOnCamel(weight,1,sweep,free);
      // Read the animated cushion after the actors have advanced, not
      // last frame's bone or the unpitched collision origin.
      const visual=mount?.body;
      if(visual && saddleFrame(visual,this.saddle)) {
        this.group.position.lerp(_v.setFromMatrixPosition(this.saddle),smoothstep(.68,1,progress));
        if(progress>.86)riding=mount.saddled?'saddled':'bare';
      }
      this.astride=progress>.82;
      this.lastSeat.copy(this.group.position);
    }else{
      const origin=this.lastSeat, target=this.group.position;
      if(this.astride){
        this.astride=false;
        this.stepOff=target.y<origin.y-.68;
        this.swingSide=(origin.x-target.x)*cy-(origin.z-target.z)*sy<0?-1:1;
        this.leaveTime=this.stepOff?.302:.197;
      }
      // Input and collisions already belong to the player on foot.
      // Carry the pose across the reference change without dragging
      // the capsule through the animal or delaying the next action.
      if(this.leaveTime>0) {
        if(singer||heart||mode==='ride'||mode==='dead'||target.distanceToSquared(origin)>14)this.leaveTime=0;
        else {
          this.leaveTime=Math.max(0,this.leaveTime-dt);
          const t=1-this.leaveTime/(this.stepOff?.302:.197);
          const decay=1-smoothstep(0,1,t);
          const sweep=this.swingSide*Math.sin(Math.PI*t);
          this.anim.sitOnCamel(decay,1,sweep,free);
          if(this.stepOff){
            target.lerp(origin,decay);
            target.y+=.3*Math.sin(Math.PI*t);
          }else {
            // Preserve forward velocity. Only remove the offset between
            // saddle and motor, never ease the leap itself.
            target.addScaledVector(origin,decay);
            target.addScaledVector(m.pos,-decay);
            target.addScaledVector(m.vel,decay*t*.197);
          }
        }
      }
    }
    if (heart) this.anim.offerHeart(heart.stateT, this.group.worldToLocal(_v.copy(heart.ritual.palm)));

    this.dress(dt, G.time.now, !!heart || (G.cam?.fpBlend ?? 0) < 0.82, riding);
    if(heart) {
      if(!this.heart) {
        this.heart=new HeartStone();
        this.group.add(this.heart.mesh);
      }
      this.heart.update(heart.stateT,this.handR,heart.ritual.palm);
    } else if(this.heart?.mesh.visible)this.heart.hide();
  }

  /** Run after the final lens cast. Worn objects use shared materials, so
   * withdraw them at their sockets rather than changing every other actor. */
  clearLens() {
    const k=G.titleActive||G.view?.on?1:hoodCoverage(G.camera.position,this.group.position,G.camera.rotation.x);
    this.back.visible=this.hip.visible=this.handL.visible=this.handR.visible=k>.46;
    if(k<=.46)this.reins.mesh.visible=false;
    setHoodCoverage(k);
    return k;
  }

  private dress(dt: number, now: number, show: boolean, riding?:'bare'|'saddled') {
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

    const speed = G.titleActive ? 0 : this.drive.speed;
    const deck=riding?this.saddle:G.uzur?.state==='heart'?this.group.matrixWorld:undefined;
    this.cloak.update(dt, S, now, b.hips.matrixWorld, speed,deck,riding);
    this.scarfA.update(dt, S, now + 1.7, b.neck.matrixWorld, speed,deck,riding);
    this.scarfB.update(dt, S, now + 4.1, b.neck.matrixWorld, speed,deck,riding);
    if(riding==='saddled'&&show&&this.drive.armed==='none'&&!this.drive.action)
      this.reins.take(this.saddle,this.handL,this.handR,speed);
    else this.reins.mesh.visible=false;
  }
}
