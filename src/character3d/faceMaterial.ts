import * as THREE from 'three';
import { createToonMaterial } from './toonMaterial';
import { FACE } from './faceTexture';
import { ANYA } from './anyaSpec';

/**
 * Face skin material: toon material without base map, with a procedural
 * face texture injected via shader so the skin color is not double-tinted.
 * VERSION-SENSITIVE: relies on Three.js r187 tokens.
 */
export function createFaceSkinMaterial(opts: {
  color: number;
  shadow?: number;
  faceMap: THREE.Texture;
  faceMapClosed?: THREE.Texture;
  hairColor?: number | string;
  rim?: { color?: number; edge?: number; strength?: number };
}): THREE.MeshToonMaterial {
  const mat = createToonMaterial({ color: opts.color, shadow: opts.shadow, rim: opts.rim });
  mat.map = null;

  const hairColor = opts.hairColor ?? ANYA.palette.hair;
  const hc = typeof hairColor === 'string'
    ? new THREE.Color(hairColor)
    : new THREE.Color(hairColor);

  const faceUniforms: Record<string, any> = {
    uFaceMap: { value: opts.faceMap },
    uFaceOn: { value: 1 },
    uFaceRect: { value: new THREE.Vector4(FACE.width, FACE.height, FACE.centerY, FACE.minZ) },
    uHairOn: { value: 1 },
    uBlink: { value: 0 },
    uHairColor: { value: new THREE.Vector3(hc.r, hc.g, hc.b) },
  };
  if (opts.faceMapClosed) {
    faceUniforms.uFaceMapClosed = { value: opts.faceMapClosed };
  }
  mat.userData.faceUniforms = faceUniforms;

  const prevOnBeforeCompile = mat.onBeforeCompile;
  const prevCacheKey = mat.customProgramCacheKey;

  mat.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) (prevOnBeforeCompile as any).call(mat, shader, renderer);

    for (const key of Object.keys(faceUniforms)) {
      shader.uniforms[key] = faceUniforms[key];
    }

    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    let ok = true;

    if (vs.includes('#include <common>')) {
      vs = vs.replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;\nattribute float aHair;\nvarying float vHair;'
      );
    } else { ok = false; }

    if (vs.includes('#include <begin_vertex>')) {
      vs = vs.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvObjPos = position;\nvObjNrm = normal;\nvHair = aHair;'
      );
    } else { ok = false; }

    if (fs.includes('#include <common>')) {
      fs = fs.replace(
        '#include <common>',
        '#include <common>\nuniform sampler2D uFaceMap;\nuniform sampler2D uFaceMapClosed;\nuniform float uFaceOn;\nuniform float uHairOn;\nuniform float uBlink;\nuniform vec3 uHairColor;\nuniform vec4 uFaceRect;\nvarying vec3 vObjPos;\nvarying vec3 vObjNrm;\nvarying float vHair;'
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

    // Hair overlay (after face).
    const hairBlock = `
{
  float hm = smoothstep(0.35, 0.65, vHair) * uHairOn;
  diffuseColor.rgb = mix(diffuseColor.rgb, uHairColor, hm);
}
`;
    if (fs.includes('#include <opaque_fragment>')) {
      fs = fs.replace('#include <opaque_fragment>', hairBlock + '\n#include <opaque_fragment>');
    } else if (fs.includes('#include <output_fragment>')) {
      fs = fs.replace('#include <output_fragment>', hairBlock + '\n#include <output_fragment>');
    } else { ok = false; }

    // Blink mix (texture swap).
    if (opts.faceMapClosed) {
      const blinkBlock = `
{
  vec2 fuv = vec2(vObjPos.x / uFaceRect.x + 0.5, (vObjPos.y - uFaceRect.z) / uFaceRect.y + 0.5);
  float fm = smoothstep(uFaceRect.w, uFaceRect.w + 0.03, vObjPos.z) * smoothstep(0.15, 0.5, normalize(vObjNrm).z) * uFaceOn;
  vec4 c1 = texture2D(uFaceMap, clamp(fuv, 0.0, 1.0));
  vec4 c2 = texture2D(uFaceMapClosed, clamp(fuv, 0.0, 1.0));
  vec3 ft = mix(c1.rgb, c2.rgb, uBlink);
  diffuseColor.rgb = mix(diffuseColor.rgb, ft, fm);
}
`;
      if (fs.includes(faceBlock)) {
        fs = fs.replace(faceBlock, blinkBlock);
      }
    }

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
