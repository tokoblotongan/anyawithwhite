import * as THREE from 'three';
import { ANYA } from './anyaSpec';

/**
 * Builds a 1-row gradient texture used by MeshToonMaterial.
 * VERSION-SENSITIVE: uses THREE.RedFormat (stable r150+).
 */
export function makeGradientMap(steps: number, shadowStrength: number): THREE.DataTexture {
  const data = new Uint8Array(steps);
  const first = Math.round(shadowStrength * 255);
  for (let i = 0; i < steps; i++) {
    if (i === steps - 1) data[i] = 255;
    else if (i === 0) data[i] = first;
    else data[i] = Math.round(first + (255 - first) * (i / (steps - 1)));
  }
  const tex = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

function luminance(hex: number): number {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export function createToonMaterial(opts: {
  color: number;
  shadow?: number;
  map?: THREE.Texture;
  steps?: number;
  rim?: { color?: number; edge?: number; strength?: number };
}): THREE.MeshToonMaterial {
  const steps = opts.steps ?? ANYA.toon.steps;
  let shadowStrength: number = ANYA.toon.shadowStrength;
  if (opts.shadow !== undefined) {
    const ratio = luminance(opts.shadow) / Math.max(1e-6, luminance(opts.color));
    shadowStrength = Math.min(0.95, Math.max(0.3, ratio));
  }
  const gradientMap = makeGradientMap(steps, shadowStrength);

  // Only include `map` in params if defined, to avoid Three.js warning.
  const params: any = { color: opts.color, gradientMap };
  if (opts.map !== undefined) params.map = opts.map;

  const mat = new THREE.MeshToonMaterial(params);
  if (opts.rim) addRim(mat, opts.rim);
  return mat;
}

/**
 * Injects a two-tone rim light into MeshToonMaterial's fragment shader.
 * VERSION-SENSITIVE: token '#include <opaque_fragment>' (r154+) or
 * '#include <output_fragment>' (older). Falls back with a warning.
 */
export function addRim(
  material: THREE.MeshToonMaterial,
  rim: { color?: number; edge?: number; strength?: number }
): void {
  const c = rim.color ?? 0x8fa3b0;
  const edge = rim.edge ?? 0.62;
  const strength = rim.strength ?? 0.35;
  const cc = new THREE.Color(c);
  const cr = cc.r, cg = cc.g, cb = cc.b;

  const prevOnBeforeCompile = material.onBeforeCompile;
  const prevCacheKey = material.customProgramCacheKey;

  material.onBeforeCompile = (shader, renderer) => {
    if (prevOnBeforeCompile) (prevOnBeforeCompile as any).call(material, shader, renderer);

    shader.uniforms.uRimColor = { value: new THREE.Vector3(cr, cg, cb) };
    shader.uniforms.uRimEdge = { value: edge };
    shader.uniforms.uRimStrength = { value: strength };

    const decl = `
uniform vec3 uRimColor;
uniform float uRimEdge;
uniform float uRimStrength;
`;
    let fs = shader.fragmentShader;
    if (!fs.includes('uRimColor')) {
      fs = fs.replace('#include <common>', '#include <common>\n' + decl);
    }
    const inject = `
float rimV = 1.0 - saturate(dot(normalize(normal), normalize(vViewPosition)));
rimV = smoothstep(uRimEdge - 0.04, uRimEdge + 0.04, rimV) * uRimStrength;
outgoingLight += uRimColor * rimV;
`;
    let replaced = false;
    if (fs.includes('#include <opaque_fragment>')) {
      fs = fs.replace('#include <opaque_fragment>', inject + '\n#include <opaque_fragment>');
      replaced = true;
    } else if (fs.includes('#include <output_fragment>')) {
      fs = fs.replace('#include <output_fragment>', inject + '\n#include <output_fragment>');
      replaced = true;
    }
    if (!replaced) {
      console.warn('[toonMaterial] No known fragment include token; rim not applied.');
    }
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => {
    const base = prevCacheKey ? (prevCacheKey as any).call(material) : '';
    return `${base}|rim_${c}_${edge}_${strength}`;
  };
  material.needsUpdate = true;
}
