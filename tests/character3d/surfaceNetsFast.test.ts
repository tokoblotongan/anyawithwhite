import { describe, it, expect } from 'vitest';
import { surfaceNetsFast } from '../../src/character3d/surfaceNetsFast';
import { surfaceNets } from '../../src/character3d/surfaceNets';
import { sphere, smin } from '../../src/character3d/sdf';

function checkOrientation(
  mesh: { positions: Float32Array; normals: Float32Array; indices: Uint32Array },
  label = ''
) {
  const { positions, normals, indices } = mesh;
  let bad = 0, total = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i], ib = indices[i + 1], ic = indices[i + 2];
    const ax = positions[ia * 3], ay = positions[ia * 3 + 1], az = positions[ia * 3 + 2];
    const bx = positions[ib * 3], by = positions[ib * 3 + 1], bz = positions[ib * 3 + 2];
    const cx = positions[ic * 3], cy = positions[ic * 3 + 1], cz = positions[ic * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const gx = e1y * e2z - e1z * e2y;
    const gy = e1z * e2x - e1x * e2z;
    const gz = e1x * e2y - e1y * e2x;
    const nx = normals[ia * 3] + normals[ib * 3] + normals[ic * 3];
    const ny = normals[ia * 3 + 1] + normals[ib * 3 + 1] + normals[ic * 3 + 1];
    const nz = normals[ia * 3 + 2] + normals[ib * 3 + 2] + normals[ic * 3 + 2];
    if (gx * nx + gy * ny + gz * nz <= 0) bad++;
    total++;
  }
  expect(bad / total, `${label}: ${bad}/${total} inverted`).toBeLessThan(0.01);
}

function countEdges(indices: Uint32Array): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2];
    for (const [x, y] of [[a, b], [b, c], [c, a]]) {
      const key = x < y ? `${x},${y}` : `${y},${x}`;
      m.set(key, (m.get(key) ?? 0) + 1);
    }
  }
  return m;
}

describe('surfaceNetsFast', () => {
  it('sphere snap and normals', () => {
    const r = 0.1;
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], r);
    const mesh = surfaceNetsFast(f, [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.005);
    let maxF = 0;
    let sumDot = 0, minDot = 1, count = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      const d = f([x, y, z]);
      if (Math.abs(d) > maxF) maxF = Math.abs(d);
      const nx = mesh.normals[i], ny = mesh.normals[i + 1], nz = mesh.normals[i + 2];
      const len = Math.sqrt(x * x + y * y + z * z);
      const dot = (x * nx + y * ny + z * nz) / len;
      sumDot += dot;
      if (dot < minDot) minDot = dot;
      count++;
    }
    expect(maxF).toBeLessThan(0.1 * 0.005);
    expect(sumDot / count).toBeGreaterThan(0.998);
    expect(minDot).toBeGreaterThan(0.99);
  });

  it('watertight and no NaN', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const mesh = surfaceNetsFast(f, [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.005);
    const edges = countEdges(mesh.indices);
    for (const c of edges.values()) expect(c).toBe(2);
    for (const v of mesh.positions) expect(Number.isFinite(v)).toBe(true);
    for (const v of mesh.normals) expect(Number.isFinite(v)).toBe(true);
    for (let i = 0; i < mesh.normals.length; i += 3) {
      const len = Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
      expect(Math.abs(len - 1)).toBeLessThan(1e-3);
    }
  });

  it('orientation', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const mesh = surfaceNetsFast(f, [-0.15, -0.15, -0.15], [0.15, 0.15, 0.15], 0.005);
    checkOrientation(mesh, 'sphere');
  });

  it('block equivalence with snap 0, gradient false', () => {
    const fields: { name: string; f: (p: [number, number, number]) => number }[] = [
      { name: 'sphere', f: (p) => sphere(p, [0, 0, 0], 0.1) },
      {
        name: 'capsule',
        f: (p) => {
          const y = Math.max(-0.05, Math.min(0.05, p[1]));
          return sphere([p[0], p[1] - y, p[2]], [0, 0, 0], 0.02);
        },
      },
      {
        name: 'smin',
        f: (p) => smin(sphere(p, [0, 0, 0], 0.05), sphere(p, [0.06, 0, 0], 0.05), 0.05),
      },
    ];
    for (const { name, f } of fields) {
      const bounds: [number, number, number] = [-0.15, -0.15, -0.15];
      const bmax: [number, number, number] = [0.15, 0.15, 0.15];
      const m4 = surfaceNetsFast(f, bounds, bmax, 0.005, { block: 4, snapIters: 0, gradientNormals: false });
      const m1 = surfaceNetsFast(f, bounds, bmax, 0.005, { block: 1, snapIters: 0, gradientNormals: false });
      expect(m4.positions.length, `${name} vertex count`).toBe(m1.positions.length);
      expect(m4.indices.length, `${name} index count`).toBe(m1.indices.length);
      for (let i = 0; i < m4.positions.length; i++) {
        expect(Math.abs(m4.positions[i] - m1.positions[i])).toBeLessThan(1e-6);
      }
    }
  });

  it('eval savings', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const stats = { evals: 0 };
    surfaceNetsFast(f, [-0.3, -0.3, -0.3], [0.3, 0.3, 0.3], 0.005, { stats });
    const nx = Math.ceil(0.6 / 0.005) + 1 + 4;
    const full = nx * nx * nx;
    expect(stats.evals).toBeLessThan(0.15 * full);
  });

  it('thin tube watertight, block 4 == block 1', () => {
    const f = (p: [number, number, number]) => {
      const r = 0.003;
      const t = Math.max(-0.1, Math.min(0.1, p[1]));
      return sphere([p[0], p[1] - t, p[2]], [0, 0, 0], r);
    };
    const bmin: [number, number, number] = [-0.01, -0.11, -0.01];
    const bmax: [number, number, number] = [0.01, 0.11, 0.01];
    const m4 = surfaceNetsFast(f, bmin, bmax, 0.0015, { block: 4 });
    const m1 = surfaceNetsFast(f, bmin, bmax, 0.0015, { block: 1 });
    expect(m4.indices.length).toBeGreaterThan(0);
    expect(m4.indices.length / 3).toBe(m1.indices.length / 3);
    const edges = countEdges(m4.indices);
    for (const c of edges.values()) expect(c).toBe(2);
  });

  it('vertex count within 10% of legacy', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const bounds: [number, number, number] = [-0.15, -0.15, -0.15];
    const bmax: [number, number, number] = [0.15, 0.15, 0.15];
    const legacy = surfaceNets(f, bounds, bmax, 0.005);
    const fast = surfaceNetsFast(f, bounds, bmax, 0.005);
    const ratio = (fast.positions.length / 3) / (legacy.positions.length / 3);
    expect(ratio).toBeGreaterThan(0.9);
    expect(ratio).toBeLessThan(1.1);
  });

  it('non-multiple bounds still watertight', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const mesh = surfaceNetsFast(f, [-0.123, -0.147, -0.119], [0.131, 0.153, 0.127], 0.005);
    const edges = countEdges(mesh.indices);
    for (const c of edges.values()) expect(c).toBe(2);
    for (const v of mesh.positions) expect(Number.isFinite(v)).toBe(true);
  });
});
