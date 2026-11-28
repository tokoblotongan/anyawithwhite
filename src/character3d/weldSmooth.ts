import type { MeshData } from './surfaceNets';

export function weld(m: MeshData, tol: number): MeshData {
  const n = m.positions.length / 3;
  const inv = 1 / tol;
  const map = new Map<string, number>();
  const remap = new Int32Array(n).fill(-1);
  const uniquePos: number[] = [];
  const sumN: number[] = [];
  const countN: number[] = [];

  for (let i = 0; i < n; i++) {
    const x = Math.round(m.positions[i * 3] * inv);
    const y = Math.round(m.positions[i * 3 + 1] * inv);
    const z = Math.round(m.positions[i * 3 + 2] * inv);
    const key = `${x},${y},${z}`;
    let idx = map.get(key);
    if (idx === undefined) {
      idx = uniquePos.length / 3;
      map.set(key, idx);
      uniquePos.push(m.positions[i * 3], m.positions[i * 3 + 1], m.positions[i * 3 + 2]);
      sumN.push(m.normals[i * 3], m.normals[i * 3 + 1], m.normals[i * 3 + 2]);
      countN.push(1);
    } else {
      sumN[idx * 3] += m.normals[i * 3];
      sumN[idx * 3 + 1] += m.normals[i * 3 + 1];
      sumN[idx * 3 + 2] += m.normals[i * 3 + 2];
      countN[idx]++;
    }
    remap[i] = idx;
  }

  const normals: number[] = [];
  for (let i = 0; i < uniquePos.length / 3; i++) {
    let nx = sumN[i * 3] / countN[i];
    let ny = sumN[i * 3 + 1] / countN[i];
    let nz = sumN[i * 3 + 2] / countN[i];
    const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (len > 1e-9) { nx /= len; ny /= len; nz /= len; } else { ny = 1; }
    normals.push(nx, ny, nz);
  }

  const indices: number[] = [];
  for (let i = 0; i < m.indices.length; i += 3) {
    const a = remap[m.indices[i]];
    const b = remap[m.indices[i + 1]];
    const c = remap[m.indices[i + 2]];
    if (a === b || b === c || a === c) continue;
    indices.push(a, b, c);
  }

  return {
    positions: new Float32Array(uniquePos),
    normals: new Float32Array(normals),
    indices: new Uint32Array(indices),
  };
}

export function outlineNormals(m: MeshData): Float32Array {
  const n = m.positions.length / 3;
  const tol = 1e-5;
  const inv = 1 / tol;
  const posMap = new Map<string, number[]>();
  for (let i = 0; i < n; i++) {
    const x = Math.round(m.positions[i * 3] * inv);
    const y = Math.round(m.positions[i * 3 + 1] * inv);
    const z = Math.round(m.positions[i * 3 + 2] * inv);
    const key = `${x},${y},${z}`;
    const list = posMap.get(key);
    if (list) list.push(i); else posMap.set(key, [i]);
  }

  const smooth = new Float32Array(n * 3);
  const tmpN = new Float32Array(n * 3);
  const tmpC = new Float32Array(n);

  for (let i = 0; i < m.indices.length; i += 3) {
    const ia = m.indices[i], ib = m.indices[i + 1], ic = m.indices[i + 2];
    const ax = m.positions[ia * 3], ay = m.positions[ia * 3 + 1], az = m.positions[ia * 3 + 2];
    const bx = m.positions[ib * 3], by = m.positions[ib * 3 + 1], bz = m.positions[ib * 3 + 2];
    const cx = m.positions[ic * 3], cy = m.positions[ic * 3 + 1], cz = m.positions[ic * 3 + 2];
    const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
    const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const area = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (area < 1e-12) continue;
    nx /= area; ny /= area; nz /= area;

    const angles = [0, 0, 0];
    const verts = [ia, ib, ic];
    for (let k = 0; k < 3; k++) {
      const i0 = verts[k], i1 = verts[(k + 1) % 3], i2 = verts[(k + 2) % 3];
      const v1x = m.positions[i1 * 3] - m.positions[i0 * 3];
      const v1y = m.positions[i1 * 3 + 1] - m.positions[i0 * 3 + 1];
      const v1z = m.positions[i1 * 3 + 2] - m.positions[i0 * 3 + 2];
      const v2x = m.positions[i2 * 3] - m.positions[i0 * 3];
      const v2y = m.positions[i2 * 3 + 1] - m.positions[i0 * 3 + 1];
      const v2z = m.positions[i2 * 3 + 2] - m.positions[i0 * 3 + 2];
      const l1 = Math.sqrt(v1x * v1x + v1y * v1y + v1z * v1z);
      const l2 = Math.sqrt(v2x * v2x + v2y * v2y + v2z * v2z);
      if (l1 < 1e-9 || l2 < 1e-9) continue;
      const dot = (v1x * v2x + v1y * v2y + v1z * v2z) / (l1 * l2);
      angles[k] = Math.acos(Math.max(-1, Math.min(1, dot)));
    }

    for (let k = 0; k < 3; k++) {
      const idx = verts[k];
      const w = angles[k];
      tmpN[idx * 3] += nx * w;
      tmpN[idx * 3 + 1] += ny * w;
      tmpN[idx * 3 + 2] += nz * w;
      tmpC[idx] += w;
    }
  }

  for (const indices of posMap.values()) {
    let sx = 0, sy = 0, sz = 0, sw = 0;
    for (const idx of indices) {
      sx += tmpN[idx * 3]; sy += tmpN[idx * 3 + 1]; sz += tmpN[idx * 3 + 2];
      sw += tmpC[idx];
    }
    let len = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (len < 1e-9) {
      for (const idx of indices) {
        smooth[idx * 3] = m.normals[idx * 3];
        smooth[idx * 3 + 1] = m.normals[idx * 3 + 1];
        smooth[idx * 3 + 2] = m.normals[idx * 3 + 2];
      }
      continue;
    }
    sx /= len; sy /= len; sz /= len;
    for (const idx of indices) {
      smooth[idx * 3] = sx;
      smooth[idx * 3 + 1] = sy;
      smooth[idx * 3 + 2] = sz;
    }
  }

  return smooth;
}
