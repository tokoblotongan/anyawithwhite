import type { Vec3, SdfFn } from './sdf';

/**
 * Wraps an SDF with a bounding sphere. If the query point is outside the
 * sphere (radius R, center at cx,cy,cz) plus margin, returns the exact
 * distance to the sphere surface. Otherwise calls the original f.
 *
 * Assumption: f(x) is the true signed distance to the surface of a shape that
 * lies entirely inside the sphere of radius R. For points outside the sphere
 * with distance > margin, the sphere surface is closer than any point on the
 * shape, so the returned lower bound is safe.
 */
export function boundSdf(
  f: SdfFn,
  cx: number,
  cy: number,
  cz: number,
  R: number,
  margin = 0.22
): SdfFn {
  return (p: Vec3): number => {
    const dx = p[0] - cx;
    const dy = p[1] - cy;
    const dz = p[2] - cz;
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - R;
    if (d > margin) return d;
    return f(p);
  };
}
