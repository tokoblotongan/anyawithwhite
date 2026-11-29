import { describe, it, expect } from 'vitest';
import {
  pointSegmentDistance,
  computeSkinWeights,
  quantizeWeights,
} from '../../src/character3d/skinWeights';
import type { BoneSeg } from '../../src/character3d/skinWeights';

describe('pointSegmentDistance', () => {
  it('point at middle of segment', () => {
    const d = pointSegmentDistance([0.01, 0.5, 0], [0, 0, 0], [0, 1, 0]);
    expect(d).toBeCloseTo(0.01, 6);
  });
  it('point beyond end', () => {
    const d = pointSegmentDistance([0, 2, 0], [0, 0, 0], [0, 1, 0]);
    expect(d).toBeCloseTo(1, 6);
  });
  it('zero segment', () => {
    const d = pointSegmentDistance([1, 0, 0], [0, 0, 0], [0, 0, 0]);
    expect(d).toBeCloseTo(1, 6);
  });
});

describe('computeSkinWeights', () => {
  const bones: BoneSeg[] = [
    { name: 'A', head: [0, 0, 0], tail: [0, 0.5, 0], radius: 0, parent: -1 },
    { name: 'B', head: [0, 0.5, 0], tail: [0, 1, 0], radius: 0, parent: 0 },
  ];

  it('chain: A wins near bottom, B near top, blend at middle', () => {
    const positions = new Float32Array([
      0.01, 0.1, 0,
      0.01, 0.9, 0,
      0.01, 0.5, 0,
    ]);
    const r = computeSkinWeights(positions, bones);
    const weightOf = (v: number, boneIdx: number) => {
      let w = 0;
      for (let k = 0; k < 4; k++) {
        if (r.skinIndex[v * 4 + k] === boneIdx) w += r.skinWeight[v * 4 + k];
      }
      return w;
    };
    expect(weightOf(0, 0)).toBeGreaterThan(0.9);
    expect(weightOf(1, 1)).toBeGreaterThan(0.9);
    const wA2 = weightOf(2, 0), wB2 = weightOf(2, 1);
    expect(wA2).toBeGreaterThan(0.4);
    expect(wA2).toBeLessThan(0.6);
    expect(wB2).toBeGreaterThan(0.4);
    expect(wB2).toBeLessThan(0.6);
  });

  it('weights sum to 1, indices valid, no NaN', () => {
    const positions = new Float32Array([
      0.01, 0.1, 0, 0.01, 0.5, 0, 0.01, 0.9, 0,
    ]);
    const r = computeSkinWeights(positions, bones);
    for (let v = 0; v < 3; v++) {
      const s = r.skinWeight[v*4] + r.skinWeight[v*4+1] + r.skinWeight[v*4+2] + r.skinWeight[v*4+3];
      expect(Math.abs(s - 1)).toBeLessThan(1e-6);
      for (let k = 0; k < 4; k++) {
        expect(r.skinIndex[v*4+k]).toBeLessThan(bones.length);
        expect(Number.isFinite(r.skinWeight[v*4+k])).toBe(true);
      }
    }
  });

  it('maxInfluences = 2 zeros out slots 3 and 4', () => {
    const positions = new Float32Array([0.01, 0.5, 0]);
    const r = computeSkinWeights(positions, bones, { maxInfluences: 2 });
    expect(r.skinWeight[2]).toBe(0);
    expect(r.skinWeight[3]).toBe(0);
  });

  it('region: left bone ignored for right vertex', () => {
    const regionBones: BoneSeg[] = [
      { name: 'L', head: [-0.1, 0.5, 0], tail: [-0.1, 0, 0], radius: 0, parent: -1, region: { xSign: -1 } },
      { name: 'R', head: [0.1, 0.5, 0], tail: [0.1, 0, 0], radius: 0, parent: -1, region: { xSign: 1 } },
      { name: 'C', head: [0, 0.5, 0], tail: [0, 0, 0], radius: 0, parent: -1 },
    ];
    const positions = new Float32Array([
      0.06, 0.25, 0, // right vertex
      0, 0.25, 0,    // center vertex (|x| < xEpsilon)
    ]);
    const r = computeSkinWeights(positions, regionBones);
    // Right vertex must not have weight to L (index 0).
    for (let k = 0; k < 4; k++) {
      if (r.skinWeight[k] > 0) {
        expect(r.skinIndex[k]).not.toBe(0);
      }
    }
    // Center vertex: no region bone should influence it.
    for (let k = 0; k < 4; k++) {
      const idx = r.skinIndex[4 + k];
      if (r.skinWeight[4 + k] > 0) {
        expect(idx).toBe(2); // only C
      }
    }
  });

  it('deterministic: same input, same output', () => {
    const positions = new Float32Array([0.01, 0.5, 0]);
    const r1 = computeSkinWeights(positions, bones);
    const r2 = computeSkinWeights(positions, bones);
    expect(Array.from(r1.skinIndex)).toEqual(Array.from(r2.skinIndex));
    expect(Array.from(r1.skinWeight)).toEqual(Array.from(r2.skinWeight));
  });

  it('tie: lower index wins', () => {
    const tieBones: BoneSeg[] = [
      { name: 'A', head: [0, 0, 0], tail: [0, 1, 0], radius: 0, parent: -1 },
      { name: 'B', head: [0, 0, 0], tail: [0, 1, 0], radius: 0, parent: -1 },
    ];
    const positions = new Float32Array([0.01, 0.5, 0]);
    const r = computeSkinWeights(positions, tieBones);
    // Both have same distance, lower index wins.
    expect(r.skinWeight[0]).toBeGreaterThanOrEqual(r.skinWeight[1]);
  });

  it('NaN position throws with vertex index', () => {
    const positions = new Float32Array([0.01, 0.5, 0, NaN, 0, 0]);
    expect(() => computeSkinWeights(positions, bones)).toThrow(/vertex 1/);
  });

  it('stats.singleBoneVertices', () => {
    const positions = new Float32Array([
      0.01, 0.1, 0, // only A
      0.01, 0.9, 0, // only B
    ]);
    const r = computeSkinWeights(positions, bones);
    expect(r.stats.singleBoneVertices).toBe(2);
  });
});

describe('quantizeWeights', () => {
  it('single weight 1 becomes 255', () => {
    const w = new Float32Array([1, 0, 0, 0]);
    const q = quantizeWeights(w);
    expect(q[0]).toBe(255);
    expect(q[1]).toBe(0);
    expect(q[2]).toBe(0);
    expect(q[3]).toBe(0);
  });

  it('sum per vertex exactly 255 for random weights', () => {
    const n = 1000;
    const w = new Float32Array(n * 4);
    let seed = 12345;
    const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let v = 0; v < n; v++) {
      let s = 0;
      for (let k = 0; k < 4; k++) { w[v*4+k] = rand(); s += w[v*4+k]; }
      for (let k = 0; k < 4; k++) w[v*4+k] /= s;
    }
    const q = quantizeWeights(w);
    for (let v = 0; v < n; v++) {
      const sum = q[v*4] + q[v*4+1] + q[v*4+2] + q[v*4+3];
      expect(sum).toBe(255);
    }
  });
});
