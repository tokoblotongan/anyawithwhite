import { describe, it, expect } from 'vitest';
import { surfaceNets } from '../../src/character3d/surfaceNets';
import { sphere, smin } from '../../src/character3d/sdf';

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

// Tes bantu: pastikan minimal 99% segitiga punya dot(normal geometris, rata-rata normal vertex) > 0.
// Jika gagal, laporkan sumbu dominan mana yang terbalik.
function checkOrientation(mesh: { positions: Float32Array; normals: Float32Array; indices: Uint32Array }) {
  const { positions, normals, indices } = mesh;
  const axisFail = [0, 0, 0];
  const axisTotal = [0, 0, 0];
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
    const navgx = normals[ia * 3] + normals[ib * 3] + normals[ic * 3];
    const navy = normals[ia * 3 + 1] + normals[ib * 3 + 1] + normals[ic * 3 + 1];
    const navgz = normals[ia * 3 + 2] + normals[ib * 3 + 2] + normals[ic * 3 + 2];
    const dot = gx * navgx + gy * navy + gz * navgz;
    const axAbs = Math.abs(gx), ayAbs = Math.abs(gy), azAbs = Math.abs(gz);
    let axis = 0;
    if (ayAbs >= axAbs && ayAbs >= azAbs) axis = 1;
    else if (azAbs >= axAbs && azAbs >= ayAbs) axis = 2;
    axisTotal[axis]++;
    if (dot <= 0) { bad++; axisFail[axis]++; }
    total++;
  }
  if (bad / total > 0.01) {
    const names = ['X', 'Y', 'Z'];
    const detail = names.map((n, i) => `${n}: ${axisFail[i]}/${axisTotal[i]}`).join(', ');
    throw new Error(`Orientation check failed: ${bad}/${total} tris inverted. Per-axis: ${detail}`);
  }
  expect(bad / total).toBeLessThanOrEqual(0.01);
}

describe('surfaceNets', () => {
  it('sphere properties', () => {
    const r = 0.1;
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], r);
    const mesh = surfaceNets(f, [-0.12, -0.12, -0.12], [0.12, 0.12, 0.12], 0.005);
    const pos = mesh.positions;
    const nrm = mesh.normals;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      const dist = Math.sqrt(x * x + y * y + z * z);
      expect(Math.abs(dist - r)).toBeLessThanOrEqual(0.005 + 1e-6);
      const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
      expect(Math.abs(Math.sqrt(nx * nx + ny * ny + nz * nz) - 1)).toBeLessThan(1e-3);
      expect((x * nx + y * ny + z * nz) / dist).toBeGreaterThan(0.9);
    }
  });

  it('watertight', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const mesh = surfaceNets(f, [-0.12, -0.12, -0.12], [0.12, 0.12, 0.12], 0.005);
    const edges = countEdges(mesh.indices);
    for (const c of edges.values()) expect(c).toBe(2);
  });

  it('volume and orientation', () => {
    const r = 0.1;
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], r);
    const mesh = surfaceNets(f, [-0.12, -0.12, -0.12], [0.12, 0.12, 0.12], 0.005);
    let vol = 0;
    const p = mesh.positions;
    const idx = mesh.indices;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      vol += (
        p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) -
        p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) +
        p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])
      ) / 6;
    }
    const expected = (4 / 3) * Math.PI * r * r * r;
    expect(vol).toBeGreaterThan(0);
    expect(Math.abs(vol - expected) / expected).toBeLessThan(0.03);
    checkOrientation(mesh);
  });

  it('coarse=1 vs coarse=4 same vertex count', () => {
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], 0.1);
    const m1 = surfaceNets(f, [-0.12, -0.12, -0.12], [0.12, 0.12, 0.12], 0.005, { coarse: 1 });
    const m4 = surfaceNets(f, [-0.12, -0.12, -0.12], [0.12, 0.12, 0.12], 0.005, { coarse: 4 });
    expect(m1.positions.length).toBe(m4.positions.length);
  });

  it('thin capsule watertight', () => {
    // Bounds diperlebar: kapsul ujung y = +-0.05, radius 0.01; butuh margin > cell
    // agar batas grid tidak menyentuh permukaan (SDF harus positif di batas).
    const f = (p: [number, number, number]) => {
      const r = 0.01;
      const y = Math.max(-0.05, Math.min(0.05, p[1]));
      return sphere([p[0], p[1] - y, p[2]], [0, 0, 0], r);
    };
    const mesh = surfaceNets(f, [-0.04, -0.075, -0.04], [0.04, 0.075, 0.04], 0.004);
    const edges = countEdges(mesh.indices);
    for (const c of edges.values()) expect(c).toBe(2);
    checkOrientation(mesh);
  });

  it('two spheres merged with smin connected', () => {
    const f = (p: [number, number, number]) => {
      const d1 = sphere(p, [0, 0, 0], 0.05);
      const d2 = sphere(p, [0.06, 0, 0], 0.05);
      return smin(d1, d2, 0.03);
    };
    const mesh = surfaceNets(f, [-0.1, -0.1, -0.1], [0.1, 0.1, 0.1], 0.005);
    const n = mesh.positions.length / 3;
    const parent = new Int32Array(n).map((_, i) => i);
    const find = (x: number): number => parent[x] === x ? x : (parent[x] = find(parent[x]));
    const union = (a: number, b: number) => { parent[find(a)] = find(b); };
    const idx = mesh.indices;
    for (let i = 0; i < idx.length; i += 3) {
      union(idx[i], idx[i + 1]);
      union(idx[i + 1], idx[i + 2]);
    }
    const roots = new Set<number>();
    for (let i = 0; i < n; i++) roots.add(find(i));
    expect(roots.size).toBe(1);
  });

  it('no surface returns empty', () => {
    const f = () => 1;
    const mesh = surfaceNets(f, [-1, -1, -1], [1, 1, 1], 0.1);
    expect(mesh.positions.length).toBe(0);
  });

  it('maxNodes throws', () => {
    const f = () => 1;
    expect(() => surfaceNets(f, [-10, -10, -10], [10, 10, 10], 0.001, { maxNodes: 1000 })).toThrow();
  });

  it('performance under 500ms', () => {
    const r = 0.15;
    const f = (p: [number, number, number]) => sphere(p, [0, 0, 0], r);
    const t0 = performance.now();
    surfaceNets(f, [-0.2, -0.2, -0.2], [0.2, 0.2, 0.2], 0.004);
    const dt = performance.now() - t0;
    expect(dt).toBeLessThan(500);
  });
});
