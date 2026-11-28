import { describe, it, expect } from 'vitest';
import { sphere, ellipsoid, cone, smin, smax } from '../../src/character3d/sdf';

describe('sdf', () => {
  it('sphere signs', () => {
    const c: [number, number, number] = [0, 0, 0];
    const r = 1;
    expect(sphere([0, 0, 0], c, r)).toBeLessThan(0);
    expect(sphere([1, 0, 0], c, r)).toBeCloseTo(0, 5);
    expect(sphere([2, 0, 0], c, r)).toBeGreaterThan(0);
  });

  it('smin and smax bounds', () => {
    const a = 0.1, b = 0.5, k = 0.3;
    expect(smin(a, b, k)).toBeLessThanOrEqual(Math.min(a, b));
    expect(smin(a, b, k)).toBeCloseTo(Math.min(a, b), 10);
    expect(smax(a, b, k)).toBeGreaterThanOrEqual(Math.max(a, b));
  });

  it('cone values', () => {
    const a: [number, number, number] = [0, 0, 0];
    const b: [number, number, number] = [0, 1, 0];
    expect(cone(a, a, b, 0.2, 0.1)).toBeCloseTo(-0.2, 5);
    expect(cone(b, a, b, 0.2, 0.1)).toBeCloseTo(-0.1, 5);
    const mid = cone([0, 0.5, 0], a, b, 0.2, 0.1);
    expect(mid).toBeGreaterThanOrEqual(-0.2);
    expect(mid).toBeLessThanOrEqual(-0.1);
  });

  it('ellipsoid signs', () => {
    const c: [number, number, number] = [0, 0, 0];
    const radii: [number, number, number] = [1, 2, 3];
    expect(ellipsoid([0, 0, 0], c, radii)).toBeLessThan(0);
    expect(ellipsoid([1, 0, 0], c, radii)).toBeCloseTo(0, 5);
    expect(ellipsoid([0, 2, 0], c, radii)).toBeCloseTo(0, 5);
    expect(ellipsoid([0, 0, 3], c, radii)).toBeCloseTo(0, 5);
    expect(ellipsoid([2, 0, 0], c, radii)).toBeGreaterThan(0);
  });
});
