import type { Vec3 } from './sdf';
import type { MeshData } from './surfaceNets';

/**
 * Builds a flat ribbon mesh along path.
 * Cross-section: 3 points (left, center bulged outward, right) on front and back.
 * Thickness offsets front/back along normals. Tip width = widths[last] (0 = sharp).
 * tip[i] = 0 at root, 1 at tip.
 */
export function ribbonMesh(
  path: Vec3[],
  normals: Vec3[],
  widths: number[],
  thickness: number
): { data: MeshData; tip: Float32Array } {
  const n = path.length;
  const positions: number[] = [];
  const tipArr: number[] = [];
  const indices: number[] = [];

  const halfT = thickness / 2;
  const bulge = 0.004;

  // For each path point, compute tangent and width direction.
  const tangents: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(n - 1, i + 1)];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    const tz = next[2] - prev[2];
    const tl = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    tangents.push([tx / tl, ty / tl, tz / tl]);
  }

  const widthDirs: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const t = tangents[i];
    const nrm = normals[i];
    // width = cross(tangent, normal)
    const wx = t[1] * nrm[2] - t[2] * nrm[1];
    const wy = t[2] * nrm[0] - t[0] * nrm[2];
    const wz = t[0] * nrm[1] - t[1] * nrm[0];
    const wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
    widthDirs.push([wx / wl, wy / wl, wz / wl]);
  }

  // 3 cross-section points per path point (left, center, right), front and back.
  // Front: positions along +normal; back: along -normal.
  const crossOffsets = [-1, 0, 1];
  for (let i = 0; i < n; i++) {
    const p = path[i];
    const nrm = normals[i];
    const wd = widthDirs[i];
    const w = widths[i];
    const tipVal = i / (n - 1);

    for (let side = 0; side < 2; side++) {
      const sign = side === 0 ? 1 : -1;
      for (let c = 0; c < 3; c++) {
        const off = crossOffsets[c];
        const bulgeAmount = c === 1 ? bulge : 0;
        const px = p[0] + wd[0] * off * w * 0.5 + nrm[0] * (sign * halfT + bulgeAmount * sign);
        const py = p[1] + wd[1] * off * w * 0.5 + nrm[1] * (sign * halfT + bulgeAmount * sign);
        const pz = p[2] + wd[2] * off * w * 0.5 + nrm[2] * (sign * halfT + bulgeAmount * sign);
        positions.push(px, py, pz);
        tipArr.push(tipVal);
      }
    }
  }

  // Index: each segment between path i and i+1 has 2 sides × 2 quads (left-center, center-right) × 2 triangles.
  // Vertex layout: for path i, side s (0 front, 1 back), cross c (0..2) → index = i*6 + s*3 + c
  const idx = (i: number, s: number, c: number) => i * 6 + s * 3 + c;

  for (let i = 0; i < n - 1; i++) {
    for (let c = 0; c < 2; c++) {
      // Front quads
      const a = idx(i, 0, c), b = idx(i, 0, c + 1), cc = idx(i + 1, 0, c + 1), d = idx(i + 1, 0, c);
      indices.push(a, b, cc, a, cc, d);
      // Back quads (reversed winding)
      const e = idx(i, 1, c), f = idx(i, 1, c + 1), g = idx(i + 1, 1, c + 1), h = idx(i + 1, 1, c);
      indices.push(e, h, g, e, g, f);
    }
    // Edge caps: left (c=0), right (c=2)
    for (const c of [0, 2]) {
      const a = idx(i, 0, c), b = idx(i + 1, 0, c), cc = idx(i + 1, 1, c), d = idx(i, 1, c);
      indices.push(a, b, cc, a, cc, d);
    }
  }

  // Cap at root (i=0) and tip (i=n-1) if widths at tip = 0, vertices coincide.
  const capAt = (i: number) => {
    for (let c = 0; c < 2; c++) {
      const a = idx(i, 0, c), b = idx(i, 0, c + 1), cc = idx(i, 1, c + 1), d = idx(i, 1, c);
      indices.push(a, d, cc, a, cc, b);
    }
  };
  capAt(0);
  capAt(n - 1);

  return {
    data: {
      positions: new Float32Array(positions),
      normals: new Float32Array(positions.length), // filled by caller
      indices: new Uint32Array(indices),
    },
    tip: new Float32Array(tipArr),
  };
}
