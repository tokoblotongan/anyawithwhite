/**
 * PartFactory — builds a PlaneGeometry mesh for a single part entry from the
 * manifest at public/assets/characters/anya/anya_parts.json.
 *
 * Kept under CutoutRig.js as a helper (<300 lines facade rule).
 * THREE dependency only (Geometry, Mesh, Vector2).
 */
import * as THREE from 'three';
import { makePlaceholderCanvas, colorForPart } from './PlaceholderTextures.js';

/**
 * @param {object} part manifest entry { name, file, size, pivot, position, z, order }
 * @param {object} cfg    Config.rig
 * @param {THREE.TextureLoader} loader
 * @param {(msg:string)=>void} warn
 * @returns {THREE.Mesh}
 */
export function buildPartMesh(part, cfg, loader, warn) {
  const [wpx, hpx] = part.size;
  const ppm = cfg.pixelsPerMeter;
  const w = wpx / ppm;
  const h = hpx / ppm;
  const geo = new THREE.PlaneGeometry(w, h);
  // Offset geometry so the pivot sits at the mesh origin
  const [px, py] = part.pivot;
  geo.translate(w / 2 - px / ppm, h / 2 - py / ppm, 0);

  const tex = loadOrPlaceholder(part, cfg, loader, warn);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: false,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
    fog: true
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = part.name;
  mesh.position.set(0, 0, (part.z || 0) * (cfg.zSpacing || 0.01));
  mesh.renderOrder = part.order || 0;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

/** Attaches a custom depth material so shadows follow the alpha silhouette. */
export function attachDepthMaterial(mesh) {
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: mesh.material.map, alphaTest: 0.5 });
  mesh.customDepthMaterial = depth;
}

/** Loads a PNG, or generates a placeholder canvas. */
export function loadOrPlaceholder(part, cfg, loader, warn) {
  const url = `${cfg.assetRoot}${part.file}`;
  if (typeof loader?.load === 'function') {
    // We create a placeholder immediately; swap when the real texture loads.
    const placeholder = makeTexture(part, cfg);
    try {
      const tex = loader.load(url, undefined, undefined, () => {
        warn?.(`placeholder for missing ${url}`);
      });
      if (tex) return tex;
    } catch (e) { warn?.(`failed to load ${url}: ${e?.message || e}`); }
    return placeholder;
  }
  return makeTexture(part, cfg);
}

function makeTexture(part, cfg) {
  const [wpx, hpx] = part.size;
  const color = colorForPart(part.name, cfg.placeholderColors);
  const canvas = makePlaceholderCanvas(wpx, hpx, color, cfg.outlineColor);
  if (typeof THREE.CanvasTexture === 'function') return new THREE.CanvasTexture(canvas);
  return null;
}