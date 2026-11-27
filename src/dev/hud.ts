// Look-dev page for the HUD and menus: `?dev=hud`. Boots the systems the UI reads (input, rpg,
// quests, combat, mounts, worldlogic when present), stands a few dummies up for nameplates, and
// hangs helpers on `G.dev` to fake states from the console / shot script.

import * as THREE from 'three';
import { G } from '../core/g';
import type { Stage } from '../stage';
import { Input } from '../core/input';
import { PLAYER_START } from '../world/zone';
import { Actor, ActorManager } from '../entities/actor';
import { PlayerMotor } from '../entities/playerMotor';
import { PlayerRig } from '../entities/playerRig';
import { CameraRig } from '../entities/cameraRig';
import { Rpg } from '../rpg/rpg';
import { registerSave } from '../rpg/save';
import { initQuests } from '../quests';
import { bootCombat } from '../combat';
import { Fx } from '../render/fx';
import { installVisuals } from '../render/visuals';
import { initMounts, updateMounts } from '../mounts';
import { initUI } from '../ui';

class Dummy extends Actor {
  kind = 'dummy';
  constructor(name: string, level: number, rank: Actor['rank'], x: number, z: number, hp: number, h = 1.8) {
    super();
    this.name = name;
    this.level = level;
    this.rank = rank;
    this.hp = this.maxHp = hp;
    this.height = h;
    this.radius = h * 0.28;
    this.pos.set(x, G.terrain.heightAt(x, z), z);
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(this.radius, h - this.radius * 2, 4, 10),
      new THREE.MeshStandardMaterial({ color: rank === 'elite' ? 0x5a2a20 : rank === 'rare' ? 0x7a5a20 : 0x3a332c, roughness: 0.9 }),
    );
    body.position.y = h / 2;
    body.castShadow = true;
    this.root.add(body);
    this.root.position.copy(this.pos);
  }
  update(dt: number) {
    this.sinceHit += dt;
    if (!this.alive) this.root.visible = false;
  }
}

export default async function hudDev(stage: Stage) {
  const terrain = stage.terrain;
  G.actors = new ActorManager();
  G.input = new Input(G.canvas);
  G.rpg = new Rpg();
  const motor = new PlayerMotor();
  G.motor = motor;
  motor.teleport(PLAYER_START.x, terrain.heightAt(PLAYER_START.x, PLAYER_START.z), PLAYER_START.z, PLAYER_START.yaw);
  const cam = new CameraRig();
  G.cam = cam;
  cam.snap(PLAYER_START.yaw, -0.06);
  const playerRig = new PlayerRig();
  G.playerRig = playerRig;
  const fx = new Fx();
  G.fx = fx;
  const quests = initQuests();
  quests.registerSaves(registerSave);
  const { combat, projectiles, pickups } = bootCombat();
  installVisuals();
  initMounts();

  // Worldlogic (interactables, NPCs, discovery) is another slice: use it when it is in the tree.
  let wlUpdate: ((dt: number) => void) | null = null;
  const wlMods = import.meta.glob('../worldlogic/index.ts') as Record<string, () => Promise<any>>;
  const wlLoad = wlMods['../worldlogic/index.ts'];
  if (wlLoad && !new URLSearchParams(location.search).has('nowl')) {
    try {
      const wl = await wlLoad();
      wl.initWorldLogic();
      wlUpdate = wl.updateWorldLogic;
    } catch (err) {
      console.warn('[dev/hud] worldlogic not usable', err);
    }
  }

  // A character a few hours in, so every widget has something to show.
  const r = G.rpg;
  r.grantXp(2600);
  r.addGold(480);
  for (const id of ['whip_drover', 'repeater_scorpion', 'bow_horn', 'scimitar_saltsteel', 'garb_saltcutter', 'spear_reed', 'daggers_sister']) r.addItem(id);
  r.addItem('kite_jerky', 4);
  r.addItem('bitter_coffee', 2);
  r.addItem('grit_salve', 1);
  r.equip('whip_drover');
  r.equip('repeater_scorpion');
  r.equip('scimitar_saltsteel');
  r.unlockUltimate();
  r.setHp(r.maxHp);

  const px = PLAYER_START.x, pz = PLAYER_START.z;
  const dummies = [
    new Dummy('Dust Jackal', 6, 'normal', px - 2.5, pz - 7, 220, 1.3),
    new Dummy('Pale Howler', 8, 'rare', px + 2.2, pz - 9, 520, 1.5),
    new Dummy('Ironhorn Matriarch', 11, 'elite', px + 0.2, pz - 14, 2400, 2.6),
    new Dummy('Sand Skitterer', 3, 'normal', px - 6, pz - 12, 90, 0.9),
  ];
  for (const d of dummies) G.actors.add(d);
  dummies[0].hp = 150;
  dummies[1].hp = 380;

  const ui = initUI({ title: new URLSearchParams(location.search).has('title') });

  stage.update.push((dt, rawDt) => {
    G.input.update(rawDt);
    if (dt <= 0) return;
    G.rpg.update(dt);
    combat.update(dt);
    updateMounts(dt);
    motor.update(dt, cam.yaw);
    G.physics.step();
    wlUpdate?.(dt);
    G.actors.update(dt);
    projectiles.update(dt);
    pickups.update(dt);
    quests.update(dt);
    playerRig.update(dt);
    playerRig.handR.getWorldPosition(fx.whipHand);
    stage.focus.copy(motor.pos);
  });
  stage.camera = (_dt, rawDt) => cam.update(rawDt);
  stage.late.push((dt, rawDt) => {
    fx.update(dt);
    ui.update(rawDt);
  });
  stage.end.push(() => G.input.endFrame());

  const tap = (a: any, ms = 80) => {
    G.input.virtualPress(a, true);
    setTimeout(() => G.input.virtualPress(a, false), ms);
  };
  const ev = G.events;
  G.dev = {
    dummies,
    tap,
    hp: (f: number) => r.setHp(Math.max(1, r.maxHp * f)),
    hurt: (n = 30, i = 2) => G.player.takeDamage({ attacker: dummies[i], amount: n, kind: 'slash' }),
    hit: (i = 0, n = 42, crit = false) => dummies[i].takeDamage({ attacker: G.player, amount: n, kind: 'slash', crit, point: dummies[i].aimPoint(new THREE.Vector3()) }),
    volley: () => {
      G.dev.hit(0, 31);
      G.dev.hit(1, 148, true);
      G.dev.hit(2, 64);
      ev.emit('ui:damageNumber', { x: motor.pos.x, y: motor.pos.y, z: motor.pos.z, amount: 85, crit: false, kind: 'heal' });
    },
    lock: (i = 2) => { (combat as any).lockTarget = dummies[i]; },
    swap: () => tap('swap'),
    ranged: (id?: string) => {
      if (id) {
        r.addItem(id);
        r.equip(id);
      }
      let n = 0;
      const go = () => {
        if (combat.stance === 'ranged' || n++ > 3) return;
        tap('swap');
        setTimeout(go, 450);
      };
      go();
    },
    cool: () => {
      for (const s of r.skillsFor(combat.stance === 'ranged' ? 'ranged' : 'melee')) r.triggerCooldown(s.id);
      r.triggerCooldown('signal_burst', 40);
      r.waterskin.charges = 1;
    },
    loot: () => {
      r.addItem('scimitar_tulwar');
      r.addItem('kite_jerky', 2);
      r.addGold(37);
      ev.emit('rpg:loot', { itemId: 'spear_stormglass', count: 1, rarity: 'epic', name: 'Stormglass Spear' });
    },
    xp: (n = 400) => r.grantXp(n),
    toast: (text = 'The wind is turning. A storm walks the Glass Flats.', kind: any = 'info') => ev.emit('ui:toast', { text, kind }),
    banner: (kind: any = 'area', title = 'The Wormgrave', sub = 'Where the old Singers went to die') => ev.emit('ui:banner', { title, sub, kind }),
    prompt: (text: string | null = 'Talk to Nettle') => ev.emit('ui:prompt', { text, action: 'interact' }),
    boss: (on = true, hp = 0.62) => {
      G.boss = on ? {
        active: true, phase: 2, hpFrac: hp, name: 'The Sleeper', title: 'Engine of the Long Signal',
        cores: [{ id: 'a', hpFrac: 0, broken: true }, { id: 'b', hpFrac: 0.4, broken: false }, { id: 'c', hpFrac: 1, broken: false }, { id: 'd', hpFrac: 1, broken: false }],
      } : null;
    },
    open: (p: any, arg?: string) => ui.open(p, arg),
    close: () => ui.close(),
    dialog: (npc = 'nettle') => G.dialog.start(npc),
    shop: (id = 'brask') => ev.emit('shop:open', { shop: id }),
    die: () => G.player.takeDamage({ attacker: dummies[2], amount: 99999, kind: 'crush' }),
    title: () => ui.showTitle(),
    layout: (l: any) => ui.forceLayout(l),
    town: () => {
      motor.teleport(-6, terrain.heightAt(-6, 20), 20, 0.4);
      cam.snap(0.4, -0.08);
    },
    buff: () => {
      r.useItem('bitter_coffee');
      r.useItem('grit_salve');
    },
  };
}
