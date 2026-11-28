import type { Vec3, SdfFn } from './sdf';

export type MeshData = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
};

/**
 * Fast Surface Nets with block skipping, Newton snapping, and gradient normals.
 * Bounds and output type match the original surfaceNets.
 */
export function surfaceNetsFast(
  f: SdfFn,
  min: Vec3,
  max: Vec3,
  cell: number,
  opts: {
    block?: number;
    snapIters?: number;
    gradientNormals?: boolean;
    farFactor?: number;
    stats?: { evals: number };
  } = {}
): MeshData {
  const block = opts.block ?? 4;
  const snapIters = opts.snapIters ?? 3;
  const gradientNormals = opts.gradientNormals ?? true;
  const farFactor = opts.farFactor ?? 2;
  const stats = opts.stats;

  // Grid dimensions: 2-cell margin on each side.
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1 + 4;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1 + 4;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1 + 4;
  const originX = min[0] - 2 * cell;
  const originY = min[1] - 2 * cell;
  const originZ = min[2] - 2 * cell;

  const total = nx * ny * nz;
  const values = new Float32Array(total).fill(NaN);
  const exact = new Uint8Array(total);
  const idx = (x: number, y: number, z: number) => x + nx * (y + ny * z);

  let evals = 0;
  const evalF = (x: number, y: number, z: number, px: number, py: number, pz: number): number => {
    evals++;
    const v = f([px, py, pz]);
    values[idx(x, y, z)] = v;
    exact[idx(x, y, z)] = 1;
    return v;
  };

  // Block skipping: evaluate block centers.
  const bx = Math.ceil(nx / block);
  const by = Math.ceil(ny / block);
  const bz = Math.ceil(nz / block);

  for (let bz_i = 0; bz_i < bz; bz_i++) {
    for (let by_i = 0; by_i < by; by_i++) {
      for (let bx_i = 0; bx_i < bx; bx_i++) {
        const x0 = bx_i * block;
        const y0 = by_i * block;
        const z0 = bz_i * block;
        const x1 = Math.min(x0 + block, nx - 1);
        const y1 = Math.min(y0 + block, ny - 1);
        const z1 = Math.min(z0 + block, nz - 1);

        const cx = originX + (x0 + x1) * 0.5 * cell;
        const cy = originY + (y0 + y1) * 0.5 * cell;
        const cz = originZ + (z0 + z1) * 0.5 * cell;

        evals++;
        const d = f([cx, cy, cz]);
        const far = block * cell * 0.866 * farFactor + cell;

        if (Math.abs(d) <= far) {
          // Near block: evaluate exact at every grid corner (skip already-exact).
          for (let z = z0; z <= z1; z++) {
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                if (exact[idx(x, y, z)]) continue;
                const px = originX + x * cell;
                const py = originY + y * cell;
                const pz = originZ + z * cell;
                evalF(x, y, z, px, py, pz);
              }
            }
          }
        } else {
          // Far block: fill NaN with d, but don't overwrite exact values.
          for (let z = z0; z <= z1; z++) {
            for (let y = y0; y <= y1; y++) {
              for (let x = x0; x <= x1; x++) {
                const i = idx(x, y, z);
                if (exact[i]) continue;
                if (Number.isNaN(values[i])) values[i] = d;
              }
            }
          }
        }
      }
    }
  }

  // Ensure all grid nodes are filled (safety).
  for (let i = 0; i < total; i++) {
    if (Number.isNaN(values[i])) {
      const x = i % nx;
      const y = Math.floor((i / nx) % ny);
      const z = Math.floor(i / (nx * ny));
      evalF(x, y, z, originX + x * cell, originY + y * cell, originZ + z * cell);
    }
  }

  // Cell grid (nx-1 by ny-1 by nz-1) → one vertex per mixed-sign cell.
  const cxN = nx - 1;
  const cyN = ny - 1;
  const czN = nz - 1;
  const cellV = new Int32Array(cxN * cyN * czN).fill(-1);
  const cIdx = (x: number, y: number, z: number) => x + cxN * (y + cyN * z);

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const edgeCorners: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  const cornerOff: Vec3[] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
  ];

  for (let z = 0; z < czN; z++) {
    for (let y = 0; y < cyN; y++) {
      for (let x = 0; x < cxN; x++) {
        const v: number[] = [];
        let neg = 0, pos = 0;
        for (let i = 0; i < 8; i++) {
          const o = cornerOff[i];
          const val = values[idx(x + o[0], y + o[1], z + o[2])];
          v.push(val);
          if (val < 0) neg++; else pos++;
        }
        if (neg === 0 || pos === 0) continue;

        let sx = 0, sy = 0, sz = 0, count = 0;
        for (const [a, b] of edgeCorners) {
          const va = v[a], vb = v[b];
          if ((va < 0) !== (vb < 0)) {
            const t = va / (va - vb);
            const oa = cornerOff[a], ob = cornerOff[b];
            sx += oa[0] + (ob[0] - oa[0]) * t;
            sy += oa[1] + (ob[1] - oa[1]) * t;
            sz += oa[2] + (ob[2] - oa[2]) * t;
            count++;
          }
        }
        if (count === 0) continue;
        let px = originX + (x + sx / count) * cell;
        let py = originY + (y + sy / count) * cell;
        let pz = originZ + (z + sz / count) * cell;

        // Newton snap.
        const e = cell * 0.55;
        for (let it = 0; it < snapIters; it++) {
          const fx = f([px + e, py, pz]) - f([px - e, py, pz]);
          const fy = f([px, py + e, pz]) - f([px, py - e, pz]);
          const fz = f([px, py, pz + e]) - f([px, py, pz - e]);
          const gl = Math.sqrt(fx * fx + fy * fy + fz * fz);
          if (gl < 1e-12) break;
          const nxv = fx / gl, nyv = fy / gl, nzv = fz / gl;
          const d0 = f([px, py, pz]);
          const d = Math.max(-cell, Math.min(cell, d0));
          px -= nxv * d;
          py -= nyv * d;
          pz -= nzv * d;
        }

        // Normal.
        let nxv = 0, nyv = 1, nzv = 0;
        if (gradientNormals) {
          const gx = f([px + e, py, pz]) - f([px - e, py, pz]);
          const gy = f([px, py + e, pz]) - f([px, py - e, pz]);
          const gz = f([px, py, pz + e]) - f([px, py, pz - e]);
          const gl = Math.sqrt(gx * gx + gy * gy + gz * gz);
          if (gl > 1e-12) { nxv = gx / gl; nyv = gy / gl; nzv = gz / gl; }
        }

        cellV[cIdx(x, y, z)] = positions.length / 3;
        positions.push(px, py, pz);
        normals.push(nxv, nyv, nzv);
      }
    }
  }

  const getV = (x: number, y: number, z: number) => cellV[cIdx(x, y, z)];

  function emitQuad(a: number, b: number, c: number, d: number) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    const gx = e1y * e2z - e1z * e2y;
    const gy = e1z * e2x - e1x * e2z;
    const gz = e1x * e2y - e1y * e2x;
    const navgx = normals[a * 3] + normals[c * 3];
    const navy = normals[a * 3 + 1] + normals[c * 3 + 1];
    const navgz = normals[a * 3 + 2] + normals[c * 3 + 2];
    const dot = gx * navgx + gy * navy + gz * navgz;
    if (dot >= 0) indices.push(a, b, c, a, c, d);
    else indices.push(a, c, b, a, d, c);
  }

  for (let z = 1; z < nz - 2; z++) {
    for (let y = 1; y < ny - 2; y++) {
      for (let x = 1; x < nx - 2; x++) {
        const val = values[idx(x, y, z)];
        if ((val < 0) !== (values[idx(x + 1, y, z)] < 0))
          emitQuad(getV(x, y - 1, z - 1), getV(x, y, z - 1), getV(x, y, z), getV(x, y - 1, z));
        if ((val < 0) !== (values[idx(x, y + 1, z)] < 0))
          emitQuad(getV(x - 1, y, z - 1), getV(x, y, z - 1), getV(x, y, z), getV(x - 1, y, z));
        if ((val < 0) !== (values[idx(x, y, z + 1)] < 0))
          emitQuad(getV(x - 1, y - 1, z), getV(x, y - 1, z), getV(x, y, z), getV(x - 1, y, z));
      }
    }
  }

  if (stats) stats.evals = evals;

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
  };
}
