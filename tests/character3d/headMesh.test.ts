import { describe, it, expect } from 'vitest';
import { buildHeadGeometry } from '../../src/character3d/headMesh';
import { HEAD_PARAMS } from '../../src/character3d/headSdf';

describe('headMesh', () => {
  const { geometry, data, outlineNormals } = buildHeadGeometry(0.005);

  it('attributes aligned', () => {
    const count = geometry.getAttribute('position').count;
    expect(geometry.getAttribute('normal').count).toBe(count);
    expect(geometry.getAttribute('aOutlineNormal').count).toBe(count);
    expect(geometry.getAttribute('uv').count).toBe(count);
    expect(outlineNormals.length).toBe(data.positions.length);
  });

  it('uv zero for back vertices', () => {
    const pos = geometry.getAttribute('position').array as Float32Array;
    const uv = geometry.getAttribute('uv').array as Float32Array;
    for (let i = 0; i < pos.length / 3; i++) {
      if (pos[i * 3 + 2] < 0.02) {
        expect(uv[i * 2]).toBe(0);
        expect(uv[i * 2 + 1]).toBe(0);
      }
    }
  });

  it('outline normals unit length', () => {
    for (let i = 0; i < outlineNormals.length; i += 3) {
      const x = outlineNormals[i], y = outlineNormals[i + 1], z = outlineNormals[i + 2];
      const len = Math.sqrt(x * x + y * y + z * z);
      expect(Math.abs(len - 1)).toBeLessThan(1e-3);
    }
  });

  it('bounding box matches head spec', () => {
    const bb = geometry.boundingBox!;
    expect(Math.abs(bb.max.y - HEAD_PARAMS.skullTop)).toBeLessThan(0.004);
    expect(Math.abs(bb.min.y - 1.005)).toBeLessThan(0.005);
  });

  it('indices in range and no NaN', () => {
    const idx = geometry.index!.array as Uint32Array;
    const count = geometry.getAttribute('position').count;
    for (const i of idx) expect(i).toBeLessThan(count);
    for (const attr of ['position', 'normal', 'uv', 'aOutlineNormal']) {
      const arr = geometry.getAttribute(attr).array as Float32Array;
      for (const v of arr) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it('build under 2000ms', () => {
    const t0 = performance.now();
    buildHeadGeometry(0.005);
    expect(performance.now() - t0).toBeLessThan(2000);
  });
});
