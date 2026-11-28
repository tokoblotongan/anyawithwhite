import type { MeshData } from './surfaceNets';

/**
 * Merge multiple MeshData into one. Indices are offset correctly.
 */
export function mergeMeshData(parts: MeshData[]): MeshData {
  let totalVerts = 0;
  let totalIdx = 0;
  for (const m of parts) {
    totalVerts += m.positions.length / 3;
    totalIdx += m.indices.length;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const indices = new Uint32Array(totalIdx);

  let vOff = 0;
  let iOff = 0;
  for (const m of parts) {
    positions.set(m.positions, vOff * 3);
    normals.set(m.normals, vOff * 3);
    for (let i = 0; i < m.indices.length; i++) {
      indices[iOff + i] = m.indices[i] + vOff;
    }
    vOff += m.positions.length / 3;
    iOff += m.indices.length;
  }

  return { positions, normals, indices };
}

/**
 * Concatenate multiple Float32Array normals buffers.
 */
export function mergeNormals(list: Float32Array[]): Float32Array {
  let total = 0;
  for (const a of list) total += a.length;
  const out = new Float32Array(total);
  let off = 0;
  for (const a of list) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}
