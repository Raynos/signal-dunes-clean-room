import { PerspectiveCamera, Vector3 } from 'three';
import type { Ball } from '@dimforge/rapier3d-compat';
import type { Actor } from '../entities/actor';
import { G } from '../core/g';
import { angleDelta, clamp, damp, lerp } from '../core/math';
import { QUERY_WORLD, raycastWorld } from '../core/physics';

type Speaker = Pick<Actor, 'pos' | 'height'>;
const up = new Vector3(0, 1, 0);
const identity = { x: 0, y: 0, z: 0, w: 1 };
const angles = [-.42, -.12, -.69, .25, -.94, .54];

export function dialogueAperture(aspect: number, available: number, separation: number) {
  const fov = aspect < .9 ? 66 : 49;
  const vertical = Math.tan(fov * Math.PI / 360);
  const opening = clamp(available, .19, .91);
  const height = .86 / (2 * vertical * Math.max(.22, opening * .66));
  const width = (separation + .66) / (1.54 * vertical * aspect);
  return { fov, vertical, distance: clamp(Math.max(height, width), 2.25, 5.1), faceNdc: 1 - 2 * opening * .40 };
}

function clearLine(from: Vector3, to: Vector3): boolean {
  const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  return length < .13 || !raycastWorld(from.x, from.y, from.z, dx / length, dy / length, dz / length, length - .09).hit;
}

/** A conversation has two subjects and a live panel. Leave ordinary look and
 * combat aiming on the same camera rig throughout the cut in and back. */
export class DialogueLens {
  private speaker?: Speaker;
  private lens?: Ball;
  private blend = 0;
  private picked = false;
  private aspect = 0;
  private fov = 49;
  private panel = 0;
  private probeTime = 0;
  private readonly probe = new PerspectiveCamera();
  private readonly hero = new Vector3();
  private readonly guest = new Vector3();
  private readonly middle = new Vector3();
  private readonly axis = new Vector3();
  private readonly side = new Vector3();
  private readonly eye = new Vector3();
  private readonly direction = new Vector3();
  private readonly right = new Vector3();
  private readonly work = new Vector3();
  private readonly projected = new Vector3();
  private readonly shot = new Vector3();
  private readonly forward = new Vector3();
  private readonly eyeTarget = new Vector3();
  private readonly viewTarget = new Vector3();
  private readonly stagedAt = new Vector3();

  debug?: { open: number; score: number };

  open(id: string): Speaker | undefined {
    this.speaker = G.npcs?.get?.(id) ?? G.social?.people?.find((person: { id: string }) => person.id === id)?.actor;
    this.picked = false;
    this.aspect = 0;
    this.probeTime = 0;
    this.debug = undefined;
    return this.speaker;
  }

  close() { this.speaker = undefined; }

  apply(dt: number, position: Vector3, forward: Vector3, fov: number, looking: boolean, reduced: boolean): number {
    const active = !!this.speaker && G.ui?.panel === 'dialog';
    if (!active && this.blend < .001) return fov;
    const aspect = G.camera.aspect;
    if (active) {
      this.probeTime -= dt;
      if (this.probeTime <= 0 || this.aspect !== aspect) {
        const box = document.querySelector('.scr.dlg.on .dbox');
        const panel = (box?.getBoundingClientRect().top ?? innerHeight * .62) / Math.max(1, innerHeight);
        if (!this.picked || Math.abs(panel - this.panel) > .025 || this.aspect !== aspect || this.stagedAt.distanceToSquared(G.motor.pos) > .075 ** 2) {
          this.pick(position, aspect, panel);
          this.stagedAt.copy(G.motor.pos);
          this.panel = panel;
          this.aspect = aspect;
        }
        this.probeTime = .18;
      }
    }
    const want = active && this.picked ? 1 : 0;
    this.blend = looking && !active ? 0 : damp(this.blend, want, reduced ? 24 : want ? 9 : 13, dt);
    if (this.blend < .001) return fov;
    if (active) {
      this.shot.lerp(this.eyeTarget, 1 - Math.exp(-dt * 13));
      this.forward.lerp(this.viewTarget, 1 - Math.exp(-dt * 13)).normalize();
    }
    const weight = this.blend * this.blend * (3 - 2 * this.blend);
    position.lerp(this.shot, weight);
    const baseYaw = Math.atan2(-forward.x, -forward.z);
    const targetYaw = Math.atan2(-this.forward.x, -this.forward.z);
    const yaw = baseYaw + angleDelta(baseYaw, targetYaw) * weight;
    const pitch = lerp(Math.asin(clamp(forward.y, -1, 1)), Math.asin(clamp(this.forward.y, -1, 1)), weight);
    const cp = Math.cos(pitch);
    forward.set(-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp);
    return lerp(fov, this.fov, weight);
  }

  private pick(current: Vector3, aspect: number, panel: number) {
    if (!this.speaker) return;
    const { hero, guest, middle, axis, side, eye, direction, right, work, projected, probe } = this;
    hero.copy(G.motor.pos); hero.y += 1.64;
    guest.copy(this.speaker.pos); guest.y += Math.min(1.69, this.speaker.height * .93);
    middle.addVectors(hero, guest).multiplyScalar(.5);
    axis.subVectors(guest, hero); axis.y = 0;
    const separation = axis.length();
    if (separation < .1) return;
    axis.multiplyScalar(1 / separation);
    side.crossVectors(axis, up);
    const fit = dialogueAperture(aspect, panel, separation);
    probe.fov = fit.fov;
    probe.aspect = aspect;
    probe.updateProjectionMatrix();
    this.lens ??= G.RAPIER ? new G.RAPIER.Ball(.22) : undefined;
    let high = -Infinity;
    let bestOpen = 0;
    const previous = this.picked ? this.shot : current;
    const camSide = work.copy(previous).sub(middle).dot(side) >= 0 ? 1 : -1;
    for (const reach of [1, .82, 1.2]) {
      for (const angle of angles) {
        for (const hand of [camSide,-camSide]) {
          const distance = fit.distance * reach;
          eye.copy(middle).addScaledVector(axis, Math.sin(angle) * distance).addScaledVector(side, hand * Math.cos(angle) * distance);
          eye.y -= .055;
          if (this.lens && G.physics?.intersectionWithShape(eye, identity, this.lens, undefined, QUERY_WORLD)) continue;
          if (!G.dungeon?.inside && eye.y < (G.terrain?.heightAt(eye.x,eye.z) ?? -Infinity) + .26) continue;
          let open = Number(clearLine(eye, hero)) + 2 * Number(clearLine(eye, guest));
          if (!open) continue;
          for (const head of [hero, guest]) {
            work.copy(head); work.y -= .42;
            open += .35 * Number(clearLine(eye, work));
          }
          direction.subVectors(middle, eye).normalize();
          right.crossVectors(direction, up).normalize();
          direction.applyAxisAngle(right, -Math.atan(fit.faceNdc * fit.vertical));
          probe.position.copy(eye);
          probe.lookAt(work.copy(eye).add(direction));
          probe.updateMatrixWorld(true);
          const hx = projected.copy(hero).project(probe).x, hy = projected.y;
          const nx = projected.copy(guest).project(probe).x, ny = projected.y;
          if (Math.abs(hx) > .87 || Math.abs(nx) > .87 || Math.min(hy, ny) < 1 - 2 * panel + .07) continue;
          const balance = Math.min(.68, Math.abs(hx - nx));
          const turnCost = eye.distanceTo(previous) * .025;
          const score = open * 6 + balance * 1.2 - turnCost - Math.abs(angle + .40) * .28 - Math.abs(1 - reach) * .5;
          if (score <= high) continue;
          high = score;
          bestOpen = open;
          this.eyeTarget.copy(eye);
          this.viewTarget.copy(direction);
        }
      }
      if (bestOpen >= 3.69) break;
    }
    if (!Number.isFinite(high)) return;
    if (!this.picked) {
      this.shot.copy(this.eyeTarget);
      this.forward.copy(this.viewTarget);
    }
    this.picked = true;
    this.fov = fit.fov;
    this.debug = { open: bestOpen, score: high };
  }
}
