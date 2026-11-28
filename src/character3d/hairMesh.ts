import type { Vec3 } from './sdf';
import type { MeshData } from './surfaceNets';
import { weld, outlineNormals as computeOutlineNormals } from './weldSmooth';
import { ribbonMesh } from './hairRibbon';
import { buildLocks } from './hairStyle';
import { ANYA } from './anyaSpec';

/** Local merge: concatenate MeshData parts. */
function mergeParts(parts: MeshData[]): MeshData {
  let totalV = 0, totalI = 0;
  for (const m of parts) {
    totalV += m.positions.length / 3;
    totalI += m.indices.length;
  }
  const positions = new Float32Array(totalV * 3);
  const normals = new Float32Array(totalV * 3);
  const indices = new Uint32Array(totalI);
  let vo = 0, io = 0;
  for (const m of parts) {
    positions.set(m.positions, vo * 3);
    normals.set(m.normals, vo * 3);
    for (let i = 0; i < m.indices.length; i++) indices[io + i] = m.indices[i] + vo;
    vo += m.positions.length / 3;
    io += m.indices.length;
  }
  return { positions, normals, indices };
}

/** Compute smooth vertex normals from triangle geometry. */
function computeVertexNormals(data: MeshData): Float32Array {
  const n = data.positions.length / 3;
  const out = new Float32Array(n * 3);
  const p = data.positions, idx = data.indices;
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const e1x = p[b] - p[a], e1y = p[b + 1] - p[a + 1], e1z = p[b + 2] - p[a + 2];
    const e2x = p[c] - p[a], e2y = p[c + 1] - p[a + 1], e2z = p[c + 2] - p[a + 2];
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    for (const v of [a, b, c]) {
      out[v] += nx; out[v + 1] += ny; out[v + 2] += nz;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2);
    if (l > 1e-9) { out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  }
  return out;
}

export function buildHairGeometry(): {
  data: MeshData;
  tip: Float32Array;
  outlineNormals: Float32Array;
  lockCount: number;
} {
  const locks = buildLocks();
  const parts: MeshData[] = [];
  const tips: Float32Array[] = [];

  for (const lock of locks) {
    const { data, tip } = ribbonMesh(lock.path, lock.normals, lock.widths, ANYA.hair.thickness);
    // Fill normals via triangle normals
    data.normals = computeVertexNormals(data);
    parts.push(data);
    tips.push(tip);
  }

  let merged = mergeParts(parts);
  const totalTip = new Float32Array(tips.reduce((a, t) => a + t.length, 0));
  let to = 0;
  for (const t of tips) { totalTip.set(t, to); to += t.length; }

  merged = weld(merged, 1e-5);
  const on = computeOutlineNormals(merged);

  return {
    data: merged,
    tip: totalTip,
    outlineNormals: on,
    lockCount: locks.length,
  };
}
