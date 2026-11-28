// SDF primitives and operations. All functions return signed distance (negative = inside).
// Units: meters. Coordinate system: Y-up.

export type Vec3 = [number, number, number];
export type SdfFn = (p: Vec3) => number;

export function sphere(p: Vec3, c: Vec3, r: number): number {
  const dx = p[0] - c[0];
  const dy = p[1] - c[1];
  const dz = p[2] - c[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

export function ellipsoid(p: Vec3, c: Vec3, radii: Vec3): number {
  const rx = p[0] - c[0];
  const ry = p[1] - c[1];
  const rz = p[2] - c[2];
  const r0 = radii[0], r1 = radii[1], r2 = radii[2];
  const k0 = Math.sqrt((rx / r0) ** 2 + (ry / r1) ** 2 + (rz / r2) ** 2);
  const k1 = Math.sqrt((rx / (r0 * r0)) ** 2 + (ry / (r1 * r1)) ** 2 + (rz / (r2 * r2)) ** 2);
  if (k1 === 0) return -Math.min(r0, r1, r2);
  return (k0 * (k0 - 1)) / k1;
}

export function cone(p: Vec3, a: Vec3, b: Vec3, ra: number, rb: number): number {
  const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
  const apx = p[0] - a[0], apy = p[1] - a[1], apz = p[2] - a[2];
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let h = 0;
  if (abLenSq > 1e-12) {
    h = (apx * abx + apy * aby + apz * abz) / abLenSq;
    h = Math.max(0, Math.min(1, h));
  }
  const cx = a[0] + abx * h;
  const cy = a[1] + aby * h;
  const cz = a[2] + abz * h;
  const dx = p[0] - cx, dy = p[1] - cy, dz = p[2] - cz;
  const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const radius = ra + (rb - ra) * h;
  return dist - radius;
}

export function roundBox(p: Vec3, c: Vec3, half: Vec3, r: number): number {
  const qx = Math.abs(p[0] - c[0]) - half[0] + r;
  const qy = Math.abs(p[1] - c[1]) - half[1] + r;
  const qz = Math.abs(p[2] - c[2]) - half[2] + r;
  const mx = Math.max(qx, 0);
  const my = Math.max(qy, 0);
  const mz = Math.max(qz, 0);
  const outside = Math.sqrt(mx * mx + my * my + mz * mz);
  const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
  return outside + inside - r;
}

export function smin(a: number, b: number, k: number): number {
  const h = Math.max(0, Math.min(1, 0.5 + 0.5 * (b - a) / k));
  return b + (a - b) * h - k * h * (1 - h);
}

export function smax(a: number, b: number, k: number): number {
  return -smin(-a, -b, k);
}
