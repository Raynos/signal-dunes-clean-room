/** Read only the currently painted HUD and its real hit test. */
function measureHud(focus = false) {
  const root = document.querySelector('.sd-ui');
  const selectors = {
    pad: '.btn.on', prompt: '.w-prompt.on', menu: '.w-menu button', map: '.w-map',
    target: '.w-target.on', boss: '.w-boss.on', tracker: '.w-tracker .q',
    event: '.w-event:not([hidden])', warning: '.w-warning:not([hidden])', caption: '.w-caption:not([hidden])',
    health: '.show-health .w-vitals', ammo: '.w-ammo.on', notice: '.w-banner.go', skill: '.skill-tray:not([hidden]) button',
  };
  if (focus) selectors.plate = '.np.on[data-fac="foe"]';
  const actionable = new Set(['pad', 'prompt', 'menu', 'map', 'skill', 'target']);
  const rects = [];
  const rounded = (n) => Math.round(n * 10) / 10;
  for (const [role, selector] of Object.entries(selectors)) {
    for (const node of root.querySelectorAll(selector)) {
      const css = getComputedStyle(node);
      const b = node.getBoundingClientRect();
      if (css.display === 'none' || css.visibility !== 'visible' || Number(css.opacity) < .2 || !b.width || !b.height) continue;
      const name = node.getAttribute('aria-label') || node.innerText.trim().replace(/\s+/g, ' ');
      const points = [[.5, .5], [.25, .5], [.75, .5], [.5, .25], [.5, .75]];
      const interactive = actionable.has(role) && css.pointerEvents !== 'none' && !node.matches(':disabled,[aria-disabled="true"]');
      const blocked = interactive ? points.filter(([u, v]) => !node.contains(document.elementFromPoint(b.left + b.width * u, b.top + b.height * v))).length : 0;
      rects.push({ role, name, x: rounded(b.x), y: rounded(b.y), w: rounded(b.width), h: rounded(b.height), blocked, interactive });
    }
  }
  const uiStyle = getComputedStyle(root);
  const [left, top, right, bottom] = ['--sal','--sat','--sar','--sab'].map(name=>parseFloat(uiStyle.getPropertyValue(name)) || 0);
  const outside = rects.filter(r => r.x < left - 1 || r.y < top - 1 || r.x + r.w > innerWidth - right + 1 || r.y + r.h > innerHeight - bottom + 1);
  const undersize = rects.filter(r => r.interactive && Math.min(r.w, r.h) < 47.9);
  const overlaps = [];
  for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
    const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (x <= 1 || y <= 1) continue;
    overlaps.push({ roles: [a.role, b.role], names: [a.name, b.name], area: rounded(x * y), interactive: a.interactive && b.interactive });
  }
  const result = { viewport: [innerWidth, innerHeight], safeArea: { left, top, right, bottom }, layout: root.dataset.layout,
    stance: G.combat.stance, textScale: G.ui.settings.textScale, controlScale: G.ui.settings.controlScale,
    lefty: G.ui.settings.lefty, boss: G.boss?.active ? G.boss.name : null, phase: G.boss?.phase,
    memory: G.trials?.current?.id, hp: G.rpg.hp, rects, overlaps, outside, undersize };
  return focus ? { ...result, sight: inspectFight(rects) } : result;
}

/** Compare the painted overlays with real projected anchors. A point in the
 * view can still be behind game geometry, so keep the shots for confirmation. */
function inspectFight(rects) {
  const { camera, cam, motor, playerRig, input } = G;
  const labels = [];
  const p = new G.THREE.Vector3();
  function add(name, world) {
    p.copy(world).project(camera);
    if (p.z < -1 || p.z > 1 || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) return;
    const x = Math.round((1 + p.x) * innerWidth / 2);
    const y = Math.round((1 - p.y) * innerHeight / 2);
    const under = rects.filter(r => r.role !== 'plate' && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)
      .map(({ role, name }) => ({ role, name }));
    labels.push({ name, x, y, under });
  }
  if (cam.mode !== 'first' && playerRig.group.visible) {
    const { head, chest } = playerRig.body.bones;
    add('Courier head', head.getWorldPosition(p));
    add('Courier chest', chest.getWorldPosition(p));
  }

  const fight = G.trials?.current?.fight;
  let tell;
  if (fight === 'rusk') {
    const e = G.actors.list.find(a => a.alive && a.name === 'Captain Rusk');
    if (e) {
      tell = e.atk?.id;
      if (e.visual?.point('head', p)) add('Rusk head', p);
      if (e.weak?.active) add('Unseat point', e.weak.center);
      if (e.bs?.tip && tell) add('Lance tip', e.bs.tip);
    }
  } else if (fight === 'cantor') {
    const e = G.dungeon.cantor;
    if (e) {
      tell = e.attack;
      const mask = e.visual?.bones?.find(bone => bone.name === 'mask');
      if (mask) add('Cantor mask', mask.localToWorld(p.set(0, .06, -.21)));
      e.score.wrist.forEach((wrist, i) => add(`Conducting hand ${i + 1}`, wrist));
      if (tell === 'hymn_ring') add('Baton', e.score.baton);
      if (e.open) add('Open chest', e.score.chest);
    }
  } else if (fight === 'uzur') {
    tell = G.uzur.move;
    for (const c of G.uzur.cores) if (c.exposed && !c.broken) add(c.name, c.aimPoint(p));
    const grip = G.combat.grappleCandidate;
    if (grip) add(G.combat.lashHint || 'Lash grip', grip);
  }
  return { mode: cam.mode, motor: motor.state, at: motor.pos.toArray(), direction: [cam.yaw, cam.pitch],
    device: input.device, fight, tell, labels };
}

export const hudMeasureScript = `(${measureHud.toString()})()`;
export const hudSightScript = `(() => { ${inspectFight.toString()}; return (${measureHud.toString()})(true); })()`;
