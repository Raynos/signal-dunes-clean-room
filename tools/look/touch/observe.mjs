// Read-only telemetry. This is a pilot with route knowledge, not a blind screen-reading test.
export function observe() {
  const g = globalThis.G;
  if (!g?.motor || !g?.ui) return null;
  const player = g.motor.pos;
  const point = (p) => p ? { x: p.x, y: p.y, z: p.z } : null;
  const screen = (pos, up = 0) => {
    const projected = g.motor.pos.clone().set(pos.x, pos.y + up, pos.z).project(g.camera);
    return { x: (projected.x + 1) * innerWidth / 2, y: (1 - projected.y) * innerHeight / 2,
      visible: projected.z >= -1 && projected.z <= 1 && Math.abs(projected.x) < .94 && Math.abs(projected.y) < .91 };
  };
  const distance = (p) => Math.hypot(p.x - player.x, p.z - player.z);
  const main = g.quests.getTracker().find((row) => row.kind === 'main');
  const pin = g.quests.getWaypoints().find((way) => way.kind === 'main');
  const mainStep = main && g.quests.currentStep(main.questId);
  const objective = main?.objectives?.find((o) => !o.done && !o.optional);
  const def = mainStep?.objectives.find((o) => o.text === objective?.text);
  const undertow = mainStep?.id === 'ride' && pin?.questId === 'main_05_undertow';
  const route = pin ? g.routes?.routeTo({ ...pin, name: pin.label, id: undertow ? pin.questId : pin.id }) : null;
  const scout = main?.questId === 'main_10_long_signal' && ['legs', 'chest', 'crown'].includes(mainStep?.id)
    ? g.interact?.get?.('uzur_scout_line') : null;
  const dock = mainStep?.id === 'tremor' ? g.interact?.get?.('pulpit_windlass') : null;
  const enemy = g.actors.list.filter((a) => a.kind !== 'target' && a.faction === 'hostile' && a.alive && a.targetable !== false
    && !(g.dungeon?.inside && ['uc_hall','uc_stair','uc_loft'].includes(a.tag) && a.tag !== g.dungeon.room?.tag)
    && (Math.abs(a.pos.y - player.y) < 9 || (a.tag === 'uc_loft' && g.dungeon?.room?.tag === a.tag))
    && distance(a.pos) <= 90).map((a) => ({
    ...point(a.pos), d: distance(a.pos), id: a.id, hp: a.hp, name: a.name, tag: a.tag, rank: a.rank,
    codes: [a.enemyId, a.eliteId, a.bossId, a.defId, a.baseId, a.kind].filter(Boolean),
    phase: a.atkPh, beat: a.atk?.id, mode: a.mode, mounted: Boolean(a.mounted), open: Boolean(a.weakOpen),
    draw: screen(a.pos, (a.height || 1) * .59), aimPoint: point(a.aimPoint(player.clone())),
  })).sort((a, b) => a.d - b.d);
  const nearby = g.interact?.alternatives?.() ?? [];
  const pads = Object.fromEntries(Array.from(document.querySelectorAll('.sd-ui [data-action]')).flatMap((pad) => {
    const r = pad.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!pad.contains(document.elementFromPoint(x, y)) || getComputedStyle(pad).visibility !== 'visible') return [];
    return [[pad.dataset.action, pad.getAttribute('aria-label') || pad.innerText]];
  }));
  const choices = Array.from(document.querySelectorAll('.scr.on [data-act="dlg-choice"]')).map((n) => ({ arg: Number(n.dataset.arg), label: n.textContent.trim() }));
  const target = g.combat.grappleCandidate;
  const rig = g.combat.lash;
  const grips = (g.grapplePoints?.list ?? []).filter((lip) => lip.enabled && distance(lip.pos) < 32)
    .map(({ index, pos, src, kind }) => ({ ...point(pos), index, src, kind, d: distance(pos) })).sort((a, b) => a.d - b.d);
  const targets = (g.targets?.list ?? []).filter((a) => a.up && a.targetable).map((a) => ({
    ...point(a.aimPoint(player.clone())), id: a.def.id, flying: Boolean(a.def.fly), d: distance(a.pos),
  })).sort((a, b) => a.d - b.d);
  const warnings = (g.threats?.warnings ?? []).map((w) => ({ ...point(w), kind: w.kind, source: w.source, remaining: w.remaining, d: distance(w) }));
  const camelTarget = g.camels.target;
  const skill = g.rpg.skillsFor(g.combat.stance === 'ranged' ? 'ranged' : 'melee')[0];
  const mountain = g.boss?.active && g.boss.id === 'sleeper' ? g.uzur : null;
  const ram = mountain?.phase === 2 ? mountain.cores[4].center.clone().lerp(mountain.cores[5].center, .5) : null;
  const cantor = g.dungeon?.cantor?.engaged ? g.dungeon.cantor : null;
  const dangers = mountain?.hazards.list.filter(hazard => !hazard.hit).flatMap((hazard) => {
    const { x, z, shape, r, r0, life, t, delay } = hazard;
    const d = distance(hazard);
    if (shape === 'circle' && d < r + 1.5) return [{ x, z, shape, left: delay - t }];
    if (shape !== 'ring' || life <= 0 || d < r0 - 1 || d > r + 1) return [];
    return [{ x, z, shape, left: (Math.max(d - r0 - 1.4, 0) / (r - r0)) * life - t + delay }];
  }) ?? [];
  if (mountain?.move === 'stomp' || mountain?.move === 'slam') {
    const stamp = mountain.stompAt;
    const slam = mountain.move === 'slam';
    const left = (slam ? 2.8 : 1.9) - mountain.moveT;
    if (left > 0 && distance(stamp) < (slam ? 24 : 18)) dangers.push({ ...point(stamp), left, shape: 'circle' });
  }
  return {
    x: player.x, y: player.y, z: player.z, cam: g.cam.yaw, pitch: g.cam.pitch,
    touch: g.input.settings.touchSensitivity * g.input.lookScale, mode: g.motor.state, grounded: g.motor.grounded,
    hp: g.rpg.hp, maxHp: g.rpg.maxHp, level: g.rpg.level, water: g.rpg.waterskin.charges,
    panel: g.ui.panel, title: g.titleActive, layout: g.ui.root.dataset.layout, pads, choices,
    device: g.input.device, audio: g.audio.unlocked, paused: g.paused, canPlay: g.input.gameplayEnabled, time: g.time.real,
    heading: g.motor.yaw, checkpoint: point(g.player.respawnPoint),
    area: g.discovery.areaName, inside: g.dungeon?.inside, reachedLanding: point(g.dungeon?.resumePoint?.()),
    quest: main?.questId, step: mainStep?.id, objective: objective?.text,
    objectiveProgress: objective?.have,
    requirement: def ? { kind: def.type, id: def.id, npc: def.npc, tag: def.tag, target: def.target, flag: def.flag } : null,
    pin, route: route ? { next: route.next, final: route.final, distance: route.distance, blocked: route.blocked } : null,
    scout: scout ? { x: scout.x, y: scout.gy, z: scout.z, near: scout.radius, name: scout.prompt } : null,
    nearby, prompt: g.interact?.nearest ? { id: g.interact.nearest.id, text: g.interact.nearest.prompt } : null,
    windlass: dock ? { x:dock.x, y:dock.gy, z:dock.z, ready:g.rpg.skillReady('signal_burst'),
      tray:g.ui.settings.skillTapMenu, lefty:g.ui.settings.lefty } : null,
    enemy, lock: g.combat.lockTarget?.id, duel: g.threats?.duel?.id, inCombat: g.combat.inCombat, action: g.combat.action?.anim,
    stance: g.combat.stance, ads: g.combat.adsOn, drawCharge: g.combat.charge,
    lash: target ? screen(target) : null, lashHint: g.combat.lashHint,
    grip: target ? { ...point(target), id: rig?.choice?.anchor?.id, actor: rig?.choice?.actor?.id,
      kind: rig?.choice?.kind, src: rig?.choice?.lip?.src } : null,
    grips, targets, aimOrigin: point(g.cam.aimOrigin), aimDir: point(g.cam.aimDir),
    load: g.worldState?.lesson.load.active ? point(g.worldState.lesson.load.pos) : null, warnings,
    skillReady: !!skill && g.rpg.skillReady(skill.id), rider: g.camels.mounted?.id || g.singer?.hasPlayer || false,
    camel: point(g.camels.owned?.pos), camelPrompt: camelTarget ? g.camels.promptFor(camelTarget) : null,
    camelCalled: Boolean(g.camels.called),
    singer: g.singer?.mode,
    singerCallerHere: Boolean(g.singer?.callerUsableHere()),
    singerHead: point(g.singer?.headPos), singerHeading: g.singer?.heading, singerStamina: g.singer?.stamina,
    singerPassHere: Boolean(g.singer?.finalePass && g.singer.callPt && distance(g.singer.callPt) < 38),
    singerDiving: Boolean(g.singer?.riderDucked), singerSurging: Boolean(g.singer?.surging),
    nests: mainStep?.id === 'barbs' ? (g.worldState?.barbNests ?? []).filter((n) => !g.story.has(`picked:${n.id}`)) : [],
    boss: g.boss?.active ? { id: g.boss.id, phase: g.boss.phase, name: g.boss.name, hp: g.boss.hpFrac } : null,
    cantor: cantor ? {
      id: cantor.id, phase: cantor.phase, attack: cantor.attack, stage: cantor.stage, state: cantor.state, silence: cantor.score.silence,
      windupLeft: cantor.stage === 1 ? cantor.windup(cantor.atk) - cantor.progress : null,
      aisle: cantor.score.conducting ? { x: cantor.score.lane, alternate: cantor.score.alternate, safe: cantor.score.safe(player.x),
        min: cantor.arena.x - cantor.arena.hw + 1, max: cantor.arena.x + cantor.arena.hw - 1 } : null,
      rings: cantor.hazards.list.filter((ring) => ring.shape === 'ring' && !ring.hit && ring.life > 0 && ring.r > ring.r0)
        .map((ring) => ((Math.hypot(player.x - ring.x, player.z - ring.z) - ring.r0) / (ring.r - ring.r0)) * ring.life - ring.t + ring.delay),
    } : null,
    mountain: mountain ? {
      root: point(mountain.root), crown: point(mountain.crown), move: mountain.move, support: mountain.supportId, dangers,
      ram: point(ram),
      transferring: Boolean(mountain.shoulder.transfer), braced: mountain.shoulder.braced,
      sweep: mountain.sweep.active ? {
        centre: point(mountain.sweep.centre), dx: mountain.sweep.dx, dz: mountain.sweep.dz,
        halfWidth: mountain.sweep.halfWidth, halfLength: mountain.sweep.halfLength,
        warning: mountain.sweep.warn, travel: mountain.sweep.travel, elapsed: mountain.sweep.time,
      } : null,
      cores: mountain.cores.filter((c) => !c.broken).map((c) => {
        const pos = c.aimPoint(player.clone());
        const station = c.index >= 4 && mountain.phase === 2
          ? mountain.skel.point('chest', c.index === 4 ? -16 : 16, 40, -29.5, player.clone()) : null;
        if (station) station.y = g.terrain.heightAt(station.x, station.z);
        return { ...point(pos), id: c.def.id, d: distance(pos), health: c.frac, open: c.exposed, planted: mountain.planted[c.index],
          // Include only the lift already granted for this particular target.
          assistedPitch: g.combat.aim.target === c ? g.combat.aim.ballisticLift(g.cam.aimOrigin,72,9.8) : 0,
          contact: c.index < 4 ? point(mountain.contacts[c.index]) : null, station: point(station), draw: screen(pos) };
      }),
      ledges: mountain.phase >= 2 ? mountain.shoulder.beds.filter((b) => b.active).map((b) => {
        const station = b.id.startsWith('elbow_')
          ? mountain.skel.point('chest', b.id.endsWith('_l') ? -77 : 77, 44, -15, player.clone()) : null;
        const rib = b.id.startsWith('rib_')
          ? mountain.skel.point('chest', b.id.endsWith('_l') ? -19 : 19, 42, -29.5, player.clone()) : null;
        const footing = station ?? rib;
        if (footing) footing.y = g.terrain.heightAt(footing.x, footing.z);
        return { id: b.id, grip: point(b.grip), centre: point(b.centre), station: point(footing), d: distance(b.grip) };
      }) : [],
    } : null,
  };
}

export const observeScript = `(${observe.toString()})()`;
