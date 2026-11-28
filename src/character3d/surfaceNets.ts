import type { Vec3, SdfFn } from './sdf';

export type MeshData = {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint32Array;
};

// Surface Nets mesher. Field must be positive on the bounding box borders.
// Returns empty mesh if no surface is found.
export function surfaceNets(
  f: SdfFn,
  min: Vec3,
  max: Vec3,
  cell: number,
  opts: { coarse?: number; bandScale?: number; maxNodes?: number } = {}
): MeshData {
  const coarse = opts.coarse ?? 4;
  const bandScale = opts.bandScale ?? 2.5;
  const maxNodes = opts.maxNodes ?? 8_000_000;

  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const total = nx * ny * nz;
  if (total > maxNodes) throw new Error(`Grid too large: ${total} > ${maxNodes}`);

  const values = new Float32Array(total);
  const cGridX = Math.max(1, Math.ceil(nx / coarse));
  const cGridY = Math.max(1, Math.ceil(ny / coarse));
  const cGridZ = Math.max(1, Math.ceil(nz / coarse));
  const coarseVals = new Float32Array(cGridX * cGridY * cGridZ);

  const idx = (x: number, y: number, z: number) => x + nx * (y + ny * z);
  const cIdx = (x: number, y: number, z: number) => x + cGridX * (y + cGridY * z);

  for (let cz = 0; cz < cGridZ; cz++) {
    for (let cy = 0; cy < cGridY; cy++) {
      for (let cx = 0; cx < cGridX; cx++) {
        const x = Math.min(cx * coarse, nx - 1);
        const y = Math.min(cy * coarse, ny - 1);
        const z = Math.min(cz * coarse, nz - 1);
        const px: Vec3 = [min[0] + x * cell, min[1] + y * cell, min[2] + z * cell];
        coarseVals[cIdx(cx, cy, cz)] = f(px);
      }
    }
  }

  const band = cell * coarse * bandScale;
  for (let z = 0; z < nz; z++) {
    for (let y = 0; y < ny; y++) {
      for (let x = 0; x < nx; x++) {
        const cx = Math.min(Math.floor(x / coarse), cGridX - 1);
        const cy = Math.min(Math.floor(y / coarse), cGridY - 1);
        const cz = Math.min(Math.floor(z / coarse), cGridZ - 1);
        const coarseVal = coarseVals[cIdx(cx, cy, cz)];
        if (Math.abs(coarseVal) > band) {
          values[idx(x, y, z)] = coarseVal;
        } else {
          const px: Vec3 = [min[0] + x * cell, min[1] + y * cell, min[2] + z * cell];
          values[idx(x, y, z)] = f(px);
        }
      }
    }
  }

  const cellX = nx - 1, cellY = ny - 1, cellZ = nz - 1;
  const cellVertex = new Int32Array(cellX * cellY * cellZ).fill(-1);
  const cIdx3 = (x: number, y: number, z: number) => x + cellX * (y + cellY * z);

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const edgeCorners: [number, number][] = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7]
  ];
  const cornerOffsets: Vec3[] = [
    [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
    [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
  ];

  for (let z = 0; z < cellZ; z++) {
    for (let y = 0; y < cellY; y++) {
      for (let x = 0; x < cellX; x++) {
        const v: number[] = [];
        let neg = 0, pos = 0;
        for (let i = 0; i < 8; i++) {
          const off = cornerOffsets[i];
          const val = values[idx(x + off[0], y + off[1], z + off[2])];
          v.push(val);
          if (val < 0) neg++; else pos++;
        }
        if (neg === 0 || pos === 0) continue;

        let sx = 0, sy = 0, sz = 0, count = 0;
        for (const [a, b] of edgeCorners) {
          const va = v[a], vb = v[b];
          if ((va < 0) !== (vb < 0)) {
            const t = va / (va - vb);
            const oa = cornerOffsets[a], ob = cornerOffsets[b];
            sx += oa[0] + (ob[0] - oa[0]) * t;
            sy += oa[1] + (ob[1] - oa[1]) * t;
            sz += oa[2] + (ob[2] - oa[2]) * t;
            count++;
          }
        }
        if (count === 0) continue;
        const px = min[0] + (x + sx / count) * cell;
        const py = min[1] + (y + sy / count) * cell;
        const pz = min[2] + (z + sz / count) * cell;

        const e = cell * 0.5;
        const gx = f([px + e, py, pz]) - f([px - e, py, pz]);
        const gy = f([px, py + e, pz]) - f([px, py - e, pz]);
        const gz = f([px, py, pz + e]) - f([px, py, pz - e]);
        let len = Math.sqrt(gx * gx + gy * gy + gz * gz);
        const nxv = len > 1e-9 ? gx / len : 0;
        const nyv = len > 1e-9 ? gy / len : 1;
        const nzv = len > 1e-9 ? gz / len : 0;

        cellVertex[cIdx3(x, y, z)] = positions.length / 3;
        positions.push(px, py, pz);
        normals.push(nxv, nyv, nzv);
      }
    }
  }

  const getV = (x: number, y: number, z: number) => cellVertex[cIdx3(x, y, z)];

  // Helper: emit a quad (a,b,c,d) with consistent outward winding.
  // Normal geometris dihitung dari (b-a) x (c-a); dibandingkan dengan rata-rata
  // normal vertex a dan c. Jika dot < 0, urutan dibalik.
  function emitQuad(a: number, b: number, c: number, d: number) {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const bx = positions[b * 3], by = positions[b * 3 + 1], bz = positions[b * 3 + 2];
    const cx = positions[c * 3], cy = positions[c * 3 + 1], cz = positions[c * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let gx = e1y * e2z - e1z * e2y;
    let gy = e1z * e2x - e1x * e2z;
    let gz = e1x * e2y - e1y * e2x;
    const navgx = (normals[a * 3] + normals[c * 3]) * 0.5;
    const navy = (normals[a * 3 + 1] + normals[c * 3 + 1]) * 0.5;
    const navgz = (normals[a * 3 + 2] + normals[c * 3 + 2]) * 0.5;
    const dot = gx * navgx + gy * navy + gz * navgz;
    if (dot >= 0) {
      indices.push(a, b, c, a, c, d);
    } else {
      indices.push(a, c, b, a, d, c);
    }
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const val = values[idx(x, y, z)];
        const nxv = values[idx(x + 1, y, z)];
        if ((val < 0) !== (nxv < 0)) {
          emitQuad(getV(x, y - 1, z - 1), getV(x, y, z - 1), getV(x, y, z), getV(x, y - 1, z));
        }
      }
    }
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const val = values[idx(x, y, z)];
        const nyv = values[idx(x, y + 1, z)];
        if ((val < 0) !== (nyv < 0)) {
          emitQuad(getV(x - 1, y, z - 1), getV(x, y, z - 1), getV(x, y, z), getV(x - 1, y, z));
        }
      }
    }
  }

  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const val = values[idx(x, y, z)];
        const nzv = values[idx(x, y, z + 1)];
        if ((val < 0) !== (nzv < 0)) {
          emitQuad(getV(x - 1, y - 1, z), getV(x, y - 1, z), getV(x, y, z), getV(x - 1, y, z));
        }
      }
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
  };
}
