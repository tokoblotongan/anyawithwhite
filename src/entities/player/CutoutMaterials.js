/**
 * Cut-out puppet material factory:
 * - Uses MeshStandardMaterial (lit by scene lights + normalMap) when normalMap exists.
 * - Falls back to MeshBasicMaterial (flat unlit color) when no normalMap exists.
 * - Injects thin cool alpha-silhouette rim light + normal Fresnel (when lit) and preserves fog.
 * - Builds alphaTest customDepthMaterial & customDistanceMaterial for silhouette shadows.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';

/**
 * Shared uniform state synchronized from Config.character.
 * @returns {{ uRimColor: { value: THREE.Color }, uRimStrength: { value: number }, uRimPower: { value: number } }}
 */
export function createSharedRimUniforms() {
  return {
    uRimColor: { value: new THREE.Color(Config.character.rimColor) },
    uRimStrength: { value: Config.character.rimStrength },
    uRimPower: { value: Config.character.rimPower },
  };
}

export function syncSharedRimUniforms(sharedUniforms) {
  sharedUniforms.uRimColor.value.setHex(Config.character.rimColor);
  sharedUniforms.uRimStrength.value = Config.character.rimStrength;
  sharedUniforms.uRimPower.value = Config.character.rimPower;
}

function patchRimShader(material, sharedUniforms, texSize, isLit) {
  const stepX = (Config.character.rimThicknessPx / Math.max(16, texSize[0])).toFixed(6);
  const stepY = (Config.character.rimThicknessPx / Math.max(16, texSize[1])).toFixed(6);

  material.customProgramCacheKey = () =>
    `${isLit ? 'cutout-lit' : 'cutout-unlit'}-${stepX}-${stepY}`;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = sharedUniforms.uRimColor;
    shader.uniforms.uRimStrength = sharedUniforms.uRimStrength;
    shader.uniforms.uRimPower = sharedUniforms.uRimPower;
    shader.uniforms.uRimTexel = { value: new THREE.Vector2(Number(stepX), Number(stepY)) };

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uRimPower;
        uniform vec2 uRimTexel;`
      )
      .replace(
        '#include <opaque_fragment>',
        `
        #ifdef USE_MAP
          float rimAUp = texture2D(map, vMapUv + vec2(0.0, uRimTexel.y)).a;
          float rimALeft = texture2D(map, vMapUv + vec2(-uRimTexel.x, 0.0)).a;
          float rimARight = texture2D(map, vMapUv + vec2(uRimTexel.x, 0.0)).a;
          float rimADown = texture2D(map, vMapUv + vec2(0.0, -uRimTexel.y)).a;
          float rimMinAlpha = min(min(rimAUp, rimALeft), min(rimARight, rimADown));
          float silhouetteRim = smoothstep(0.56, 0.06, rimMinAlpha);
          ${
            isLit
              ? `float fresnelRim = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), uRimPower) * 0.45;
                 float totalRim = max(silhouetteRim * 0.65, fresnelRim);`
              : `float totalRim = silhouetteRim * 0.65;`
          }
          outgoingLight += uRimColor * (totalRim * uRimStrength);
        #endif
        #include <opaque_fragment>`
      );
  };
}

/**
 * Create a cut-out material + silhouette shadow materials for a part.
 */
export function createCutoutMaterialBundle({
  albedo,
  normalMap = null,
  tint = '#ffffff',
  size = [32, 32],
  sharedUniforms,
  castShadow = true,
}) {
  const isLit = Boolean(normalMap);

  const material = isLit
    ? new THREE.MeshStandardMaterial({
        map: albedo,
        normalMap,
        color: new THREE.Color(tint),
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.78,
        metalness: 0.04,
        fog: true,
      })
    : new THREE.MeshBasicMaterial({
        map: albedo,
        color: new THREE.Color(tint),
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        fog: true,
      });

  patchRimShader(material, sharedUniforms, size, isLit);

  let depthMaterial = null;
  let distanceMaterial = null;
  if (castShadow) {
    depthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: albedo,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
    distanceMaterial = new THREE.MeshDistanceMaterial({
      map: albedo,
      alphaTest: 0.5,
      side: THREE.DoubleSide,
    });
  }

  return { material, depthMaterial, distanceMaterial, isLit };
}
