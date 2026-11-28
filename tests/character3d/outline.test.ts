import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createOutline } from '../../src/character3d/outline';
import type { MeshData } from '../../src/character3d/surfaceNets';

function tetra(): { m: MeshData; n: Float32Array } {
  const positions = new Float32Array([
    0, 0, 0,
    1, 0, 0,
    0, 1, 0,
    0, 0, 1,
  ]);
  const indices = new Uint32Array([0, 1, 2, 0, 2, 3, 0, 3, 1, 1, 3, 2]);
  const n = new Float32Array(positions.length);
  for (let i = 0; i < n.length; i += 3) { n[i] = 0; n[i + 1] = 1; n[i + 2] = 0; }
  return { m: { positions, normals: n, indices }, n };
}

describe('outline', () => {
  it('creates mesh with correct attributes', () => {
    const { m, n } = tetra();
    const mesh = createOutline(m, n, 0.004, 0x2b1b14);
    expect(mesh.geometry.getAttribute('position').count).toBe(4);
    expect(mesh.geometry.getAttribute('aOutlineNormal').count).toBe(4);
    expect(mesh.geometry.index!.count).toBe(12);
    const mat = mesh.material as THREE.ShaderMaterial;
    expect(mat.side).toBe(THREE.BackSide);
    expect(mat.uniforms.uThickness.value).toBe(0.004);
    const c = mat.uniforms.uColor.value as THREE.Vector3;
    expect(Math.abs(c.x - 0x2b / 255)).toBeLessThan(1e-6);
    expect(Math.abs(c.y - 0x1b / 255)).toBeLessThan(1e-6);
    expect(Math.abs(c.z - 0x14 / 255)).toBeLessThan(1e-6);
    expect(mat.vertexShader).toContain('aOutlineNormal');
    expect(mesh.name).toBe('outline');
  });

  it('throws when normals length mismatched', () => {
    const { m } = tetra();
    expect(() => createOutline(m, new Float32Array(3), 0.004, 0x000000)).toThrow();
  });
});
