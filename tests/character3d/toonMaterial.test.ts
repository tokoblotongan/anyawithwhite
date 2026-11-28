import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { makeGradientMap, createToonMaterial, addRim } from '../../src/character3d/toonMaterial';
import { ANYA } from '../../src/character3d/anyaSpec';

describe('toonMaterial', () => {
  it('gradient map 2 steps', () => {
    const t = makeGradientMap(2, 0.62);
    expect(t.image.data![0]).toBe(Math.round(0.62 * 255));
    expect(t.image.data![1]).toBe(255);
    expect(t.minFilter).toBe(THREE.NearestFilter);
    expect(t.magFilter).toBe(THREE.NearestFilter);
    expect(t.generateMipmaps).toBe(false);
  });

  it('gradient map 4 steps monotonic', () => {
    const t = makeGradientMap(4, 0.5);
    const d = t.image.data!;
    expect(d[0]).toBe(Math.round(0.5 * 255));
    expect(d[3]).toBe(255);
    for (let i = 1; i < 4; i++) expect(d[i]).toBeGreaterThan(d[i - 1]);
  });

  it('createToonMaterial with shadow ratio', () => {
    const m = createToonMaterial({ color: 0xb5483a, shadow: 0x7e2f28 });
    expect(m).toBeInstanceOf(THREE.MeshToonMaterial);
    const first = (m.gradientMap as THREE.DataTexture).image.data![0];
    expect(first).toBeGreaterThanOrEqual(Math.round(0.62 * 255));
    expect(first).toBeLessThanOrEqual(Math.round(0.72 * 255));
  });

  it('createToonMaterial default shadow strength', () => {
    const m = createToonMaterial({ color: 0xb5483a });
    expect((m.gradientMap as THREE.DataTexture).image.data![0]).toBe(Math.round(ANYA.toon.shadowStrength * 255));
  });

  it('createToonMaterial without map does not warn and map is null', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = createToonMaterial({ color: 0xb5483a });
    expect(m.map == null).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('rim with opaque_fragment', () => {
    const m = createToonMaterial({ color: 0xffffff });
    addRim(m, {});
    const shader: any = { uniforms: {}, fragmentShader: '...\n#include <opaque_fragment>\n...' };
    m.onBeforeCompile(shader, {} as any);
    expect(shader.uniforms.uRimColor).toBeDefined();
    expect(shader.uniforms.uRimEdge).toBeDefined();
    expect(shader.uniforms.uRimStrength).toBeDefined();
    expect(shader.fragmentShader).toContain('uRimStrength');
    const idx = shader.fragmentShader.indexOf('uRimStrength');
    const token = shader.fragmentShader.indexOf('#include <opaque_fragment>');
    expect(idx).toBeLessThan(token);
  });

  it('rim with output_fragment fallback', () => {
    const m = createToonMaterial({ color: 0xffffff });
    addRim(m, {});
    const shader: any = { uniforms: {}, fragmentShader: '...\n#include <output_fragment>\n...' };
    m.onBeforeCompile(shader, {} as any);
    expect(shader.fragmentShader).toContain('uRimStrength');
  });

  it('rim warns when no token', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = createToonMaterial({ color: 0xffffff });
    addRim(m, {});
    const shader: any = { uniforms: {}, fragmentShader: 'no tokens here' };
    m.onBeforeCompile(shader, {} as any);
    expect(spy).toHaveBeenCalled();
    expect(shader.fragmentShader).toBe('no tokens here');
    spy.mockRestore();
  });
});
