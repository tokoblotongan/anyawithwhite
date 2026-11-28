import * as THREE from 'three';
import { createToonMaterial } from './toonMaterial';
import { FACE } from './faceTexture';

/**
 * Face skin material: toon material without base map, with a procedural
 * face texture injected via shader so the skin color is not double-tinted.
 *
 * VERSION-SENSITIVE: relies on Three.js r187 tokens
 * '#include <common>', '#include <begin_vertex>', '#include <map_fragment>'.
 */
export function createFaceSkinMaterial(opts: {
  color: number;
  shadow?: number;
  faceMap: THREE.Texture;
  rim?: { color?: number; edge?: number; strength?: number };
}): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ color: opts.color, shadow: opts.shadow, rim: opts.rim });
  // Explicitly ensure no base map to avoid double-tint.
  mat.map = null;

  const faceUniforms = {
    uFaceMap: { value: opts.faceMap },
    uFaceOn: { value: 1 },
    uFaceRect: { value: new THREE.Vector4(FACE.width, FACE.height, FACE.centerY, FACE.minZ) },
  };
  mat.userData.faceUniforms = faceUniforms;

  const prevOnBeforeCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) (prevOnBeforeCompile as any).call(mat, shader, renderer);

    // Bind the SAME objects so runtime edits affect the shader without recompilation.
    shader.uniforms.uFaceMap = faceUniforms.uFaceMap;
    shader.uniforms.uFaceOn = faceUniforms.uFaceOn;
    shader.uniforms.uFaceRect = faceUniforms.uFaceRect;

    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    let ok = true;

    if (vs.includes('#include <common>')) {
      vs = vs.replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;'
      );
    } else { ok = false; }

    if (vs.includes('#include <begin_vertex>')) {
      vs = vs.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvObjPos = position;\nvObjNrm = normal;'
      );
    } else { ok = false; }

    if (fs.includes('#include <common>')) {
      fs = fs.replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uFaceMap;\nuniform float uFaceOn;\nuniform vec4 uFaceRect;\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;'
      );
    } else { ok = false; }

    const faceBlock = `
{
  vec2 fuv = vec2(vObjPos.x / uFaceRect.x + 0.5, (vObjPos.y - uFaceRect.z) / uFaceRect.y + 0.5);
  float fm = smoothstep(uFaceRect.w, uFaceRect.w + 0.03, vObjPos.z) * smoothstep(0.15, 0.5, normalize(vObjNrm).z) * uFaceOn;
  vec3 ft = texture2D(uFaceMap, clamp(fuv, 0.0, 1.0)).rgb;
  diffuseColor.rgb = mix(diffuseColor.rgb, ft, fm);
}
`;
    if (fs.includes('#include <map_fragment>')) {
      fs = fs.replace('#include <map_fragment>', '#include <map_fragment>\n' + faceBlock);
    } else { ok = false; }

    if (!ok) {
      console.warn('[faceMaterial] Missing required shader token; face injection skipped.');
      return;
    }
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  };

  mat.customProgramCacheKey = () => {
    const base = prevCacheKey ? (prevCacheKey as any).call(mat) : '';
    return `${base}|face`;
  };
  mat.needsUpdate = true;
  return mat;
}
