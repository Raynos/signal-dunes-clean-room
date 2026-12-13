import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { G } from '../src/core/g';
import { DialogueLens, dialogueAperture } from '../src/ui/dialogueLens';

const { blocks } = vi.hoisted(() => ({ blocks: { east: false } }));
vi.mock('../src/core/physics', () => ({
  QUERY_WORLD: 1,
  raycastWorld: (x: number) => ({ hit: blocks.east && x > 0 }),
}));

const saved = { camera:G.camera, motor:G.motor, npcs:G.npcs, ui:G.ui, physics:G.physics, RAPIER:G.RAPIER, terrain:G.terrain, dungeon:G.dungeon };
afterEach(() => { Object.assign(G, saved); blocks.east = false; vi.unstubAllGlobals(); });

function setup(width: number, height: number, panel: number, distance: number) {
  const hero = new Vector3(0, 0, distance / 2);
  const npc = new Vector3(0, 0, -distance / 2);
  const camera = G.camera = new PerspectiveCamera(52, width / height, .05, 200);
  G.motor = { pos:hero } as typeof G.motor;
  G.npcs = { get:() => ({ pos:npc,height:1.75 }) };
  G.ui = { panel:'dialog' } as typeof G.ui;
  G.physics = undefined as any;
  G.RAPIER = undefined as any;
  G.terrain = undefined as any;
  G.dungeon = undefined;
  vi.stubGlobal('document',{ querySelector:() => ({ getBoundingClientRect:() => ({ top:panel * height }) }) });
  vi.stubGlobal('innerHeight', height);
  const lens = new DialogueLens();
  lens.open('speaker');
  const base = new Vector3(2, 2.3, 3);
  const baseForward = new Vector3(0, 0, -1);
  function frame(looking = false) {
    const pos = base.clone(), forward = baseForward.clone();
    camera.fov = lens.apply(1 / 60, pos, forward, 52, looking, false);
    camera.position.copy(pos);
    camera.lookAt(pos.clone().add(forward));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    return { pos, forward };
  }
  function heads() {
    return [hero.clone().add(new Vector3(0, 1.64, 0)), npc.clone().add(new Vector3(0, 1.6275, 0))].map(point => point.project(camera));
  }
  return { base, baseForward, camera, lens, frame, heads };
}

describe('interaction composition above the live line of text', () => {
  test.each([[402,874,.74,.65],[874,402,.53,.65],[640,360,.33,2.6],[1440,900,.73,2.8]])(
    'places both faces inside %i × %i with a panel top of %f', (width, height, panel, distance) => {
      const { frame, heads, lens } = setup(width,height,panel,distance);
      for(let i=0;i<62;i++) frame();
      expect(lens.debug?.open).toBeCloseTo(3.7);
      for (const point of heads()) {
        expect(Math.abs(point.x)).toBeLessThan(.88);
        expect(point.y).toBeGreaterThan(1 - 2 * panel + .10);
        expect(point.y).toBeLessThan(.96);
        expect(Math.abs(point.z)).toBeLessThan(1);
      }
    },
  );

  test('chooses the open side of an alcove and immediately hands look back after a line', () => {
    blocks.east = true;
    const { camera, frame, heads, lens, base, baseForward } = setup(402,874,.74,1.7);
    for(let i=0;i<80;i++) frame();
    expect(camera.position.x).toBeLessThan(-.8);
    expect(lens.debug?.open).toBeCloseTo(3.7);
    expect(Math.abs(heads()[0].x - heads()[1].x)).toBeGreaterThan(.25);
    lens.close();
    const restored = frame(true);
    expect(restored.pos.equals(base)).toBe(true);
    expect(restored.forward.equals(baseForward)).toBe(true);
    expect(camera.fov).toBe(52);
  });

  test('reserves more lens distance as the text panel grows or the aperture narrows', () => {
    expect(dialogueAperture(2,.34,.9).distance).toBeGreaterThan(dialogueAperture(2,.7,.9).distance);
    expect(dialogueAperture(.46,.74,2.8).distance).toBeGreaterThan(dialogueAperture(1.6,.74,2.8).distance);
  });
});
