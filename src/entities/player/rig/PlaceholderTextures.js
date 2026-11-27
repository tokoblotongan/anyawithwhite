/**
 * PlaceholderTextures — draws flat colored part textures on canvas when a PNG
 * is missing in the browser, and falls back to a THREE.DataTexture in Node
 * (no browser APIs in the Node path).
 *
 * Referenced by: public/assets/characters/anya/anya_parts.json
 * (colors come from Config.rig.placeholderColors; outline color from
 *  Config.rig.outlineColor).
 */
import * as THREE from 'three';

export function makePlaceholderCanvas(w, h, color, outline) {
  const c = (typeof document !== 'undefined') ? document.createElement('canvas')
                                              : { width: w, height: h, getContext: () => null };
  c.width = w; c.height = h;
  const ctx = c.getContext && c.getContext('2d');
  if (!ctx) return c;
  const r = Math.min(w, h) * 0.18;
  const pad = Math.max(2, Math.min(w, h) * 0.02);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.strokeStyle = outline;
  ctx.lineWidth = Math.max(1, Math.min(w, h) * 0.01);
  ctx.beginPath();
  roundRect(ctx, pad, pad, w - pad * 2, h - pad * 2, r);
  ctx.fill();
  ctx.stroke();
  return c;
}

/**
 * Create a Three.js Texture for a placeholder part: CanvasTexture in browser,
 * solid-color DataTexture in Node / headless environments.
 * @param {number} w
 * @param {number} h
 * @param {string} color
 * @param {string} outline
 * @returns {THREE.Texture}
 */
export function makePlaceholderTexture(w, h, color, outline) {
  if (typeof document !== 'undefined' && typeof THREE.CanvasTexture === 'function') {
    const canvas = makePlaceholderCanvas(w, h, color, outline);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const c = new THREE.Color(color || '#B8474B');
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  const data = new Uint8Array([
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
    r, g, b, 255,
  ]);
  const tex = new THREE.DataTexture(data, 2, 2, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Picks a placeholder color for a part name. */
export function colorForPart(name, colors) {
  if (!name) return colors.skin;
  if (name.startsWith('jacket') || name.startsWith('torso') || name.startsWith('sleeve')) return colors.jacket;
  if (name.startsWith('hip') || name.startsWith('thigh') || name.startsWith('shin') || name.startsWith('trouser')) return colors.trousers;
  if (name.startsWith('boot')) return colors.boots;
  if (name.startsWith('hair') || name.startsWith('brow') || name.startsWith('eye') || name.startsWith('nose') || name.startsWith('mouth')) return colors.hair;
  return colors.skin;
}
