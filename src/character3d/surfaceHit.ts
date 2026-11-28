import type { Vec3, SdfFn } from './sdf';

/**
 * Sphere-tracing hit against an SDF. Returns { t, point } or null.
 * Step = 0.8 * |f|, min 0.002. Bisection refines the hit point.
 */
export function hitSdf(
  f: SdfFn,
  origin: Vec3,
  dir: Vec3,
  maxT: number,
  opts: { steps?: number; bisect?: number } = {}
): { t: number; point: Vec3 } | null {
  const maxSteps = opts.steps ?? 200;
  const bisectIters = opts.bisect ?? 8;

  const dl = Math.sqrt(dir[0] * dir[0] + dir[1] * dir[1] + dir[2] * dir[2]);
  if (dl < 1e-12) return null;
  const dx = dir[0] / dl, dy = dir[1] / dl, dz = dir[2] / dl;

  let t = 0;
  for (let i = 0; i < maxSteps; i++) {
    const px = origin[0] + dx * t;
    const py = origin[1] + dy * t;
    const pz = origin[2] + dz * t;
    const d = f([px, py, pz]);
    if (d < 1e-4) {
      // Bisect between t - step and t
      let lo = Math.max(0, t - 0.01);
      let hi = t;
      for (let b = 0; b < bisectIters; b++) {
        const mid = (lo + hi) / 2;
        const mx = origin[0] + dx * mid;
        const my = origin[1] + dy * mid;
        const mz = origin[2] + dz * mid;
        if (f([mx, my, mz]) < 0) hi = mid; else lo = mid;
      }
      const tt = (lo + hi) / 2;
      return {
        t: tt,
        point: [origin[0] + dx * tt, origin[1] + dy * tt, origin[2] + dz * tt],
      };
    }
    const step = Math.max(0.002, 0.8 * Math.abs(d));
    t += step;
    if (t > maxT) return null;
  }
  return null;
}
