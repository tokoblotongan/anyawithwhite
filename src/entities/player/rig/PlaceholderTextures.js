/**
 * PlaceholderTextures — draws flat colored part textures on canvas when a PNG
 * is missing. Referenced by: public/assets/characters/anya/anya_parts.json
 * (colors come from Config.rig.placeholderColors; outline color from
 *  Config.rig.outlineColor).
 *
 * No THREE dependency. Returns an HTMLCanvasElement, which CutoutRig wraps
 * in a THREE.CanvasTexture.
 */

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
