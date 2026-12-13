import { describe, expect, test } from 'vitest';
import { detectQuality } from '../src/render/renderer';

describe('graphics profile before world construction', () => {
  test('portrait desktop play can explicitly run phone geometry', () => {
    expect(detectQuality(new URLSearchParams('tier=phone&q=3'), false, 'Chrome', 900))
      .toMatchObject({ tier: 2, isMobile: true, isTouch: true, shadows: true });
  });
  test('fixed desktop shots override the capture harness touch shim', () => {
    expect(detectQuality(new URLSearchParams('tier=desktop&q=2'), true, 'iPhone', 402))
      .toMatchObject({ tier: 3, isMobile: false, isTouch: false });
  });
  test('legacy custom quality settings still work on an automatic device', () => {
    expect(detectQuality(new URLSearchParams('q=0'), true, 'Android', 420))
      .toMatchObject({ tier: 0, isMobile: true, shadows: false });
    expect(detectQuality(new URLSearchParams(''), false, 'Chrome', 402).tier).toBe(3);
    expect(detectQuality(new URLSearchParams(''), true, 'Safari', 402).tier).toBe(2);
  });
});
