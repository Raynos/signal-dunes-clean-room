/** Read only the currently painted HUD and its real hit test. */
function measureHud() {
  const root = document.querySelector('.sd-ui');
  const selectors = {
    pad: '.btn.on', prompt: '.w-prompt.on', menu: '.w-menu button', map: '.w-map',
    target: '.w-target.on', boss: '.w-boss.on', tracker: '.w-tracker .q',
    event: '.w-event:not([hidden])', warning: '.w-warning:not([hidden])', caption: '.w-caption:not([hidden])',
    health: '.show-health .w-vitals', ammo: '.w-ammo.on', notice: '.w-banner.go', skill: '.skill-tray:not([hidden]) button',
  };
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
  return { viewport: [innerWidth, innerHeight], safeArea: { left, top, right, bottom }, layout: root.dataset.layout, stance: G.combat.stance, textScale: G.ui.settings.textScale,
    controlScale: G.ui.settings.controlScale, lefty: G.ui.settings.lefty, boss: G.boss?.active ? G.boss.name : null,
    phase: G.boss?.phase, memory: G.trials?.current?.id, hp: G.rpg.hp, rects, overlaps, outside, undersize };
}

export const hudMeasureScript = `(${measureHud.toString()})()`;
