/**
 * RigMaterials — shared material tweaks for the cut-out rig (rim light,
 * normal map wiring). Referenced by: public/assets/characters/anya/anya_parts.json
 * (normal map filename = part file + "_n.png"; alphaTest 0.5; fog compatible).
 */
import * as THREE from 'three';

/**
 * Adds a cool rim light term to a MeshStandardMaterial via onBeforeCompile.
 * Safe on missing shader chunks — falls back silently.
 * @param {THREE.MeshStandardMaterial} mat
 * @param {object} cfg Config.rig
 */
export function applyRim(mat, cfg) {
  const strength = cfg.rimStrength ?? 0.35;
  const color = new THREE.Color(cfg.rimColor ?? 0x9ab4d8);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rimStrength = { value: strength };
    shader.uniforms.rimColor = { value: color };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float rimStrength;\nuniform vec3 rimColor;')
      .replace(
        '#include <dithering_fragment>',
        '#include <dithering_fragment>\n' +
        'float rim = pow(1.0 - max(dot(normalize(vNormal), vec3(0.0,0.0,1.0)), 0.0), 2.0);\n' +
        'gl_FragColor.rgb += rimColor * rim * rimStrength;\n'
      );
  };
  mat.needsUpdate = true;
}

/**
 * Checks existence with a single request and wires a normal map if present.
 * Silent when missing or when loadArt is false.
 * @param {THREE.MeshStandardMaterial} mat
 * @param {string} normalUrl
 * @param {THREE.TextureLoader} loader
 * @param {object} cfg
 */
export function attachNormalMap(mat, normalUrl, loader, cfg) {
  if (!cfg?.loadArt || !loader?.load || typeof fetch !== 'function') return;
  fetch(normalUrl, { method: 'HEAD' })
    .then((res) => {
      if (!res.ok) return;
      const tex = loader.load(normalUrl, undefined, undefined, () => {});
      if (tex) {
        tex.colorSpace = THREE.NoColorSpace;
        mat.normalMap = tex;
        const s = cfg.normalScale ?? 1;
        mat.normalScale = new THREE.Vector2(s, s);
        mat.needsUpdate = true;
      }
    })
    .catch(() => { /* silent */ });
}
