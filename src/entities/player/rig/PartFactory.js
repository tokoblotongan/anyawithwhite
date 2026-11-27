/**
 * PartFactory — builds a PlaneGeometry mesh for a single part entry from the
 * manifest at public/assets/characters/anya/anya_parts.json.
 *
 * Kept under CutoutRig.js as a helper (<300 lines facade rule).
 */
import * as THREE from 'three';
import { makePlaceholderCanvas, colorForPart } from './PlaceholderTextures.js';
import { attachNormalMap } from './RigMaterials.js';

/**
 * @param {object} part manifest entry { name, file, size, pivot, position, z, order }
 * @param {object} cfg Config.rig
 * @param {THREE.TextureLoader} loader
 * @param {(msg:string)=>void} warn
 * @param {{ localX:number, localY:number, localZ:number }} [layoutPos]
 * @returns {THREE.Mesh}
 */
export function buildPartMesh(part, cfg, loader, warn, layoutPos = null) {
  const [wpx, hpx] = part.size;
  const ppm = cfg.pixelsPerMeter || 1037;
  const w = wpx / ppm;
  const h = hpx / ppm;
  const geo = new THREE.PlaneGeometry(w, h);
  // Offset geometry so the pivot sits at the mesh origin (+x right, +y UP)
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

  if (cfg.loadArt) {
    const normalUrl = `${cfg.assetRoot}${part.file.replace(/\.png$/i, '_n.png')}`;
    attachNormalMap(mat, normalUrl, loader, cfg);
  }

  const [posX = 0, posY = 0] = part.position || [0, 0];
  const lx = layoutPos ? layoutPos.localX : (posX / ppm);
  const ly = layoutPos ? layoutPos.localY : (posY / ppm);
  const lz = layoutPos ? layoutPos.localZ : ((part.z || 0) * (cfg.zSpacing || 0.01));

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = part.name;
  mesh.position.set(lx, ly, lz);
  mesh.renderOrder = part.order || 0;
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  return mesh;
}

/** Attaches a custom depth material so shadows follow the alpha silhouette. */
export function attachDepthMaterial(mesh) {
  const depth = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: mesh.material.map,
    alphaTest: 0.5
  });
  mesh.customDepthMaterial = depth;
}

/** Loads a PNG only when cfg.loadArt is true; otherwise generates a placeholder canvas silently. */
export function loadOrPlaceholder(part, cfg, loader, warn) {
  if (!cfg?.loadArt || typeof loader?.load !== 'function') {
    return makeTexture(part, cfg);
  }
  const url = `${cfg.assetRoot}${part.file}`;
  const placeholder = makeTexture(part, cfg);
  try {
    const tex = loader.load(
      url,
      undefined,
      undefined,
      () => {
        if (placeholder && tex) {
          tex.image = placeholder.image;
          tex.needsUpdate = true;
        }
        warn?.(`placeholder for missing ${url}`);
      }
    );
    if (tex) return tex;
  } catch (e) {
    warn?.(`failed to load ${url}: ${e?.message || e}`);
  }
  return placeholder;
}

function makeTexture(part, cfg) {
  const [wpx, hpx] = part.size;
  const color = colorForPart(part.name, cfg.placeholderColors);
  const canvas = makePlaceholderCanvas(wpx, hpx, color, cfg.outlineColor);
  if (typeof THREE.CanvasTexture === 'function') return new THREE.CanvasTexture(canvas);
  return null;
}
