import { describe, it, expect } from 'vitest';
import { weld, outlineNormals } from '../../src/character3d/weldSmooth';
import type { MeshData } from '../../src/character3d/surfaceNets';

function makeCube(): MeshData {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const faces: [number[], number[]][] = [
    [[0, 0, 1], [1, 0, 0]],
    [[0, 0, -1], [-1, 0, 0]],
    [[0, 1, 0], [0, 1, 0]],
    [[0, -1, 0], [0, -1, 0]],
    [[1, 0, 0], [1, 0, 0]],
    [[-1, 0, 0], [-1, 0, 0]]
  ];
  // Build 6 quads (2 tris each), 24 verts total.
  const s = 0.5;
  for (let f = 0; f < 6; f++) {
    const n = faces[f][1];
    const base = positions.length / 3;
    const quad = quadForFace(f, s);
    for (const v of quad) {
      positions.push(v[0], v[1], v[2]);
      normals.push(n[0], n[1], n[2]);
    }
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), indices: new Uint32Array(indices) };
}

function quadForFace(f: number, s: number): number[][] {
  const t = (x: number, y: number, z: number) => [x * s, y * s, z * s];
  switch (f) {
    case 0: return [t(-1, -1, 1), t(1, -1, 1), t(1, 1, 1), t(-1, 1, 1)];
    case 1: return [t(-1, -1, -1), t(-1, 1, -1), t(1, 1, -1), t(1, -1, -1)];
    case 2: return [t(-1, 1, -1), t(-1, 1, 1), t(1, 1, 1), t(1, 1, -1)];
    case 3: return [t(-1, -1, 1), t(-1, -1, -1), t(1, -1, -1), t(1, -1, 1)];
    case 4: return [t(1, -1, 1), t(1, -1, -1), t(1, 1, -1), t(1, 1, 1)];
    default: return [t(-1, -1, -1), t(-1, -1, 1), t(-1, 1, 1), t(-1, 1, -1)];
  }
}

describe('weldSmooth', () => {
  it('weld cube', () => {
    const cube = makeCube();
    expect(cube.positions.length / 3).toBe(24);
    expect(cube.indices.length / 3).toBe(12);
    const m = weld(cube, 1e-4);
    expect(m.positions.length / 3).toBe(8);
    expect(m.indices.length / 3).toBe(12);
  });

  it('outlineNormals on cube', () => {
    const cube = makeCube();
    const n = outlineNormals(cube);
    expect(n.length).toBe(cube.positions.length);
    const s = 1 / Math.sqrt(3);
    for (let i = 0; i < n.length; i += 3) {
      expect(Math.abs(n[i])).toBeCloseTo(s, 3);
      expect(Math.abs(n[i + 1])).toBeCloseTo(s, 3);
      expect(Math.abs(n[i + 2])).toBeCloseTo(s, 3);
    }
  });

  it('weld idempotent', () => {
    const cube = makeCube();
    const m1 = weld(cube, 1e-4);
    const m2 = weld(m1, 1e-4);
    expect(m2.positions.length).toBe(m1.positions.length);
    expect(m2.indices.length).toBe(m1.indices.length);
  });
});
