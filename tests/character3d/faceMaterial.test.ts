import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { createFaceSkinMaterial } from '../../src/character3d/faceMaterial';
import { FACE } from '../../src/character3d/faceTexture';

function makeShader() {
  return {
    uniforms: {} as Record<string, any>,
    vertexShader: '#include <common>\nvoid main(){\n#include <begin_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main(){\n#include <map_fragment>\n#include <opaque_fragment>\n}',
  };
}

describe('faceMaterial', () => {
  it('no base map, uniforms present', () => {
    const tex = new THREE.Texture();
    const m = createFaceSkinMaterial({ color: 0xe4d3c6, faceMap: tex });
    expect(m.map == null).toBe(true);
    const fu = m.userData.faceUniforms;
    expect(fu.uFaceMap.value).toBe(tex);
    expect(fu.uFaceOn.value).toBe(1);
    const r = fu.uFaceRect.value as THREE.Vector4;
    expect(r.x).toBe(FACE.width);
    expect(r.y).toBe(FACE.height);
    expect(r.z).toBe(FACE.centerY);
    expect(r.w).toBe(FACE.minZ);
  });

  it('injects face shader and shares uniform objects', () => {
    const tex = new THREE.Texture();
    const m = createFaceSkinMaterial({ color: 0xe4d3c6, faceMap: tex });
    const shader = makeShader();
    m.onBeforeCompile(shader as any, {} as any);
    expect(shader.vertexShader).toContain('vObjPos = position;');
    expect(shader.vertexShader).toContain('varying vec3 vObjPos');
    expect(shader.fragmentShader).toContain('uniform sampler2D uFaceMap;');
    expect(shader.fragmentShader.indexOf('uniform sampler2D uFaceMap;'))
      .toBeLessThan(shader.fragmentShader.indexOf('void main'));
    expect(shader.fragmentShader).toContain('smoothstep(uFaceRect.w');
    expect(shader.uniforms.uFaceOn).toBe(m.userData.faceUniforms.uFaceOn);
    shader.uniforms.uFaceOn.value = 0;
    expect(m.userData.faceUniforms.uFaceOn.value).toBe(0);
  });

  it('works with rim too', () => {
    const tex = new THREE.Texture();
    const m = createFaceSkinMaterial({ color: 0xe4d3c6, faceMap: tex, rim: {} });
    const shader = makeShader();
    m.onBeforeCompile(shader as any, {} as any);
    expect(shader.uniforms.uRimColor).toBeDefined();
    expect(shader.uniforms.uRimEdge).toBeDefined();
    expect(shader.uniforms.uRimStrength).toBeDefined();
    expect(shader.uniforms.uFaceOn).toBeDefined();
    expect(shader.fragmentShader).toContain('uRimStrength');
    expect(shader.fragmentShader).toContain('uFaceMap');
  });

  it('warns without tokens and leaves shader unchanged', () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const tex = new THREE.Texture();
    const m = createFaceSkinMaterial({ color: 0xe4d3c6, faceMap: tex });
    const shader = { uniforms: {}, vertexShader: 'nope', fragmentShader: 'nope' };
    m.onBeforeCompile(shader as any, {} as any);
    expect(spy).toHaveBeenCalled();
    expect(shader.vertexShader).toBe('nope');
    expect(shader.fragmentShader).toBe('nope');
    spy.mockRestore();
  });

  it('cache key contains |face', () => {
    const tex = new THREE.Texture();
    const m = createFaceSkinMaterial({ color: 0xe4d3c6, faceMap: tex });
    expect(m.customProgramCacheKey()).toContain('|face');
  });
});
