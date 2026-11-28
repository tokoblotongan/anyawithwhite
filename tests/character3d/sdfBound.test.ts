import { describe, it, expect, vi } from 'vitest';
import { boundSdf } from '../../src/character3d/sdfBound';
import { sphere } from '../../src/character3d/sdf';

describe('sdfBound', () => {
  it('far point returns sphere distance and skips f', () => {
    const f = vi.fn((p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1));
    const bound = boundSdf(f, 0, 0, 0, 0.1);
    const d = bound([1, 0, 0]);
    expect(d).toBeCloseTo(1 - 0.1, 6);
    expect(f).not.toHaveBeenCalled();
  });

  it('near point calls f', () => {
    const f = vi.fn((p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1));
    const bound = boundSdf(f, 0, 0, 0, 0.1);
    const d = bound([0.05, 0, 0]);
    expect(f).toHaveBeenCalledWith([0.05, 0, 0]);
    expect(d).toBeCloseTo(-0.05, 6);
  });

  it('lower bound property', () => {
    const r = 0.1;
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], r);
    const bound = boundSdf(f, 0, 0, 0, r);
    for (let i = 0; i < 200; i++) {
      const p: [number, number, number] = [
        (Math.random() - 0.5) * 1,
        (Math.random() - 0.5) * 1,
        (Math.random() - 0.5) * 1,
      ];
      expect(bound(p)).toBeLessThanOrEqual(f(p) + 1e-9);
    }
  });
});
