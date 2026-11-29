/**
 * Automatic skin weights from vertex positions and bone segments.
 * Pure: no three, no DOM. Runs in Node and browser.
 */

export interface BoneSeg {
  name: string;
  head: [number, number, number];
  tail: [number, number, number];
  radius: number;
  parent: number;
  region?: { xSign?: -1 | 1; yMin?: number; yMax?: number };
}

export interface SkinOptions {
  maxInfluences?: number;
  blendWidth?: number;
  power?: number;
  xEpsilon?: number;
}

export interface SkinResult {
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
  stats: { vertexCount: number; singleBoneVertices: number; maxActive: number };
}

/** Distance from point p to segment ab, parameter clamped to [0,1]. */
export function pointSegmentDistance(
  p: [number, number, number],
  a: [number, number, number],
  b: [number, number, number]
): number {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const apx = p[0] - a[0];
  const apy = p[1] - a[1];
  const apz = p[2] - a[2];
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-12) {
    t = (apx * abx + apy * aby + apz * abz) / abLenSq;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
  }
  const cx = a[0] + abx * t;
  const cy = a[1] + aby * t;
  const cz = a[2] + abz * t;
  const dx = p[0] - cx;
  const dy = p[1] - cy;
  const dz = p[2] - cz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function inRegion(
  p: [number, number, number],
  region: { xSign?: -1 | 1; yMin?: number; yMax?: number },
  xEpsilon: number
): boolean {
  if (region.xSign !== undefined) {
    if (p[0] * region.xSign < xEpsilon) return false;
  }
  if (region.yMin !== undefined && p[1] < region.yMin) return false;
  if (region.yMax !== undefined && p[1] > region.yMax) return false;
  return true;
}

export function computeSkinWeights(
  positions: Float32Array,
  bones: BoneSeg[],
  opts: SkinOptions = {}
): SkinResult {
  const maxInfluences = opts.maxInfluences ?? 4;
  const blendWidth = opts.blendWidth ?? 0.04;
  const power = opts.power ?? 2;
  const xEpsilon = opts.xEpsilon ?? 0.004;

  const vertexCount = positions.length / 3;
  const skinIndex = new Uint8Array(vertexCount * 4);
  const skinWeight = new Float32Array(vertexCount * 4);
  let singleBoneVertices = 0;
  let maxActive = 0;

  const B = bones.length;

  for (let v = 0; v < vertexCount; v++) {
    const px = positions[v * 3];
    const py = positions[v * 3 + 1];
    const pz = positions[v * 3 + 2];
    if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) {
      throw new Error(`Non-finite position at vertex ${v}`);
    }
    const p: [number, number, number] = [px, py, pz];

    // Compute raw distances, respecting regions.
    const dist: number[] = new Array(B);
    let anyRegionMatch = false;
    for (let b = 0; b < B; b++) {
      const bone = bones[b];
      if (bone.region) {
        if (!inRegion(p, bone.region, xEpsilon)) {
          dist[b] = Infinity;
          continue;
        }
        anyRegionMatch = true;
      }
      const d = pointSegmentDistance(p, bone.head, bone.tail) - bone.radius;
      dist[b] = Math.max(0, d);
    }

    // If no bone with region matched for this vertex, ignore regions.
    if (!anyRegionMatch) {
      for (let b = 0; b < B; b++) {
        if (bones[b].region) {
          const d = pointSegmentDistance(p, bones[b].head, bones[b].tail) - bones[b].radius;
          dist[b] = Math.max(0, d);
        }
      }
    }

    // Find d_min over finite distances.
    let dMin = Infinity;
    for (let b = 0; b < B; b++) if (dist[b] < dMin) dMin = dist[b];

    // Raw weights.
    const weights: number[] = new Array(B).fill(0);
    for (let b = 0; b < B; b++) {
      if (!Number.isFinite(dist[b])) continue;
      const d = dist[b];
      const w = Math.max(0, 1 - (d - dMin) / blendWidth);
      weights[b] = Math.pow(w, power);
    }

    // Pick top maxInfluences. Deterministic: lower index wins on ties.
    const order: number[] = [];
    for (let b = 0; b < B; b++) if (weights[b] > 0) order.push(b);
    order.sort((a, b) => {
      if (weights[b] !== weights[a]) return weights[b] - weights[a];
      return a - b;
    });
    const top = order.slice(0, maxInfluences);

    // Normalize.
    let sum = 0;
    for (const b of top) sum += weights[b];
    if (sum <= 0) {
      // Fallback: nearest bone.
      let best = 0, bestD = Infinity;
      for (let b = 0; b < B; b++) if (dist[b] < bestD) { bestD = dist[b]; best = b; }
      skinIndex[v * 4] = best;
      skinWeight[v * 4] = 1;
      maxActive = Math.max(maxActive, 1);
      singleBoneVertices++;
      continue;
    }

    let active = 0;
    for (let k = 0; k < maxInfluences; k++) {
      if (k < top.length) {
        const b = top[k];
        skinIndex[v * 4 + k] = b;
        skinWeight[v * 4 + k] = weights[b] / sum;
        if (skinWeight[v * 4 + k] > 0) active++;
      } else {
        skinIndex[v * 4 + k] = 0;
        skinWeight[v * 4 + k] = 0;
      }
    }
    if (active === 1) singleBoneVertices++;
    if (active > maxActive) maxActive = active;
  }

  return {
    skinIndex,
    skinWeight,
    stats: { vertexCount, singleBoneVertices, maxActive },
  };
}

/** Quantize weights to Uint8 summing exactly 255 per vertex. */
export function quantizeWeights(skinWeight: Float32Array): Uint8Array {
  const vertexCount = skinWeight.length / 4;
  const out = new Uint8Array(vertexCount * 4);
  for (let v = 0; v < vertexCount; v++) {
    const w0 = skinWeight[v * 4];
    const w1 = skinWeight[v * 4 + 1];
    const w2 = skinWeight[v * 4 + 2];
    const w3 = skinWeight[v * 4 + 3];
    const vals = [w0, w1, w2, w3];
    const q = [0, 0, 0, 0];
    let sum = 0;
    for (let i = 0; i < 4; i++) {
      q[i] = Math.round(vals[i] * 255);
      sum += q[i];
    }
    // Adjust to make sum exactly 255.
    let diff = 255 - sum;
    if (diff !== 0) {
      // Give diff to the largest weight.
      let maxI = 0;
      for (let i = 1; i < 4; i++) if (vals[i] > vals[maxI]) maxI = i;
      q[maxI] += diff;
    }
    for (let i = 0; i < 4; i++) out[v * 4 + i] = Math.max(0, Math.min(255, q[i]));
  }
  return out;
}
