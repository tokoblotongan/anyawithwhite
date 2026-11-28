import { describe, it, expect } from 'vitest';
import { buildHeadField, HEAD_BOUNDS, HEAD_PARAMS } from '../../src/character3d/headSdf';
import { surfaceNets } from '../../src/character3d/surfaceNets';
import { ANYA } from '../../src/character3d/anyaSpec';

function rand(min: number, max: number) { return min + Math.random() * (max - min); }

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

describe('headSdf', () => {
  const field = buildHeadField();
  const mesh = surfaceNets(field, HEAD_BOUNDS.min, HEAD_BOUNDS.max, 0.005);

  it('symmetric in x', () => {
    for (let i = 0; i < 500; i++) {
      const x = rand(-0.1, 0.1), y = rand(1.0, 1.34), z = rand(-0.1, 0.1);
      expect(Math.abs(field([x, y, z]) - field([-x, y, z]))).toBeLessThan(1e-9);
    }
  });

  it('crown near skullTop', () => {
    let prev = field([0, 1.34, -0.004]);
    let found = false;
    for (let y = 1.34; y > 1.0; y -= 0.001) {
      const cur = field([0, y, -0.004]);
      if ((prev > 0) !== (cur > 0)) {
        expect(Math.abs(y - HEAD_PARAMS.skullTop)).toBeLessThan(0.002);
        found = true;
        break;
      }
      prev = cur;
    }
    expect(found).toBe(true);
  });

  it('watertight and one component', () => {
    const edges = countEdges(mesh.indices);
    for (const c of edges.values()) expect(c).toBe(2);
    const n = mesh.positions.length / 3;
    const parent = new Int32Array(n).map((_, i) => i);
    const find = (x: number): number => parent[x] === x ? x : (parent[x] = find(parent[x]));
    const union = (a: number, b: number) => { parent[find(a)] = find(b); };
    for (let i = 0; i < mesh.indices.length; i += 3) {
      union(mesh.indices[i], mesh.indices[i + 1]);
      union(mesh.indices[i + 1], mesh.indices[i + 2]);
    }
    const roots = new Set<number>();
    for (let i = 0; i < n; i++) roots.add(find(i));
    expect(roots.size).toBe(1);
  });

  it('orientation outward', () => {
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
    expect(bad / total).toBeLessThan(0.01);
  });

  it('bounds y', () => {
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const y = mesh.positions[i + 1];
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    expect(Math.abs(maxY - HEAD_PARAMS.skullTop)).toBeLessThan(0.004);
    expect(Math.abs(minY - HEAD_PARAMS.neckCapY)).toBeLessThan(0.005);
  });

  it('chin y range', () => {
    let minChin = Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      if (z > 0.04 && y < minChin) minChin = y;
    }
    expect(minChin).toBeGreaterThanOrEqual(ANYA.y.chin - 0.008);
    expect(minChin).toBeLessThanOrEqual(ANYA.y.chin + 0.02);
  });

  it('neck radius', () => {
    let sum = 0, count = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], y = mesh.positions[i + 1], z = mesh.positions[i + 2];
      if (Math.abs(y - 1.02) < 0.004) {
        const dx = x, dz = z + 0.013;
        sum += Math.sqrt(dx * dx + dz * dz);
        count++;
      }
    }
    expect(count).toBeGreaterThan(0);
    const avg = sum / count;
    expect(avg).toBeGreaterThanOrEqual(0.036);
    expect(avg).toBeLessThanOrEqual(0.048);
  });

  it('width and depth', () => {
    let maxAbsX = 0, maxZ = -Infinity;
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const x = mesh.positions[i], z = mesh.positions[i + 2];
      if (Math.abs(x) > maxAbsX) maxAbsX = Math.abs(x);
      if (z > maxZ) maxZ = z;
    }
    expect(maxAbsX).toBeGreaterThanOrEqual(0.110);
    expect(maxAbsX).toBeLessThanOrEqual(0.122);
    expect(maxZ).toBeGreaterThanOrEqual(0.110);
    expect(maxZ).toBeLessThanOrEqual(0.122);
  });

  it('positive field on bounds faces', () => {
    const [minX, minY, minZ] = HEAD_BOUNDS.min;
    const [maxX, maxY, maxZ] = HEAD_BOUNDS.max;
    for (let i = 0; i < 3000; i++) {
      const axis = i % 6;
      const x = rand(minX, maxX), y = rand(minY, maxY), z = rand(minZ, maxZ);
      let p: [number, number, number];
      if (axis === 0) p = [minX, y, z];
      else if (axis === 1) p = [maxX, y, z];
      else if (axis === 2) p = [x, minY, z];
      else if (axis === 3) p = [x, maxY, z];
      else if (axis === 4) p = [x, y, minZ];
      else p = [x, y, maxZ];
      expect(field(p)).toBeGreaterThan(0);
    }
  });

  it('build under 1000ms', () => {
    const t0 = performance.now();
    surfaceNets(buildHeadField(), HEAD_BOUNDS.min, HEAD_BOUNDS.max, 0.005);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
