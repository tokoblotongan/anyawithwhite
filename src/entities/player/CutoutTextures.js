/**
 * Texture resolver & high-DPI procedural cut-out shape generator.
 * Resolves bundled PNGs under /src/assets/characters/** with zero 404 errors,
 * falling back to crisp procedural CanvasTextures when PNGs are absent.
 */
import * as THREE from 'three';

const BUNDLED_PNGS = import.meta.glob('/src/assets/characters/**/*.png', {
  eager: true,
  import: 'default',
});

const DEFAULT_PALETTE = {
  jacket: '#B8474B',
  trousers: '#1F1A1C',
  skin: '#E6C6AC',
  hair: '#1F1A1C',
  boots: '#2B2F33',
  outline: '#121015',
};

const CANVAS_SCALE = 2;

function resolveBundledUrl(basePath, relativePath) {
  if (!relativePath) return null;
  if (relativePath.startsWith('data:') || relativePath.startsWith('http')) return relativePath;
  const cleanBase = (basePath || '/src/assets/characters/anya').replace(/\/+$/, '');
  const cleanRel = relativePath.replace(/^\/+/, '');
  const fullPath = `${cleanBase}/${cleanRel}`;
  return BUNDLED_PNGS[fullPath] || null;
}

function finalizeCanvasTexture(canvas, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedCapsule(ctx, x, y, w, h, r, fill, stroke, lineW = 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lineW;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawBodyShape(ctx, shape, w, h, fill, outline) {
  const pad = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (shape === 'torso_jacket' || shape === 'torso_crawl') {
    const collarY = h * 0.14;
    ctx.beginPath();
    ctx.moveTo(w * 0.25, collarY);
    ctx.lineTo(w * 0.75, collarY);
    ctx.quadraticCurveTo(w * 0.9, h * 0.42, w * 0.86, h - pad);
    ctx.lineTo(w * 0.14, h - pad);
    ctx.quadraticCurveTo(w * 0.1, h * 0.42, w * 0.25, collarY);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outline;
    ctx.stroke();

    // Hood / collar fold + subtle seam
    ctx.beginPath();
    ctx.ellipse(w * 0.45, collarY + 2, w * 0.27, h * 0.11, -0.08, 0, Math.PI * 2);
    ctx.fillStyle = '#9B373B';
    ctx.fill();
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(w * 0.56, collarY + 10);
    ctx.lineTo(w * 0.58, h - 6);
    ctx.strokeStyle = 'rgba(20, 12, 14, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  } else if (shape === 'hem_back' || shape === 'hem_front') {
    ctx.beginPath();
    ctx.moveTo(w * 0.24, pad);
    ctx.lineTo(w * 0.76, pad);
    ctx.quadraticCurveTo(w * 0.92, h * 0.65, w * 0.84, h - pad);
    ctx.quadraticCurveTo(w * 0.48, h - 1, w * 0.16, h - pad);
    ctx.quadraticCurveTo(w * 0.12, h * 0.55, w * 0.24, pad);
    ctx.closePath();
    ctx.fillStyle = shape === 'hem_back' ? '#9B373B' : fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } else if (shape === 'head' || shape === 'head_crawl') {
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.52, w * 0.42, h * 0.43, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = outline;
    ctx.stroke();
    // Subtle cheek blush/shadow
    ctx.beginPath();
    ctx.ellipse(w * 0.36, h * 0.62, w * 0.12, h * 0.08, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(176, 118, 98, 0.22)';
    ctx.fill();
  } else if (shape === 'hair_back') {
    ctx.beginPath();
    ctx.moveTo(w * 0.45, pad);
    ctx.quadraticCurveTo(w * 0.88, h * 0.18, w * 0.78, h * 0.82);
    ctx.lineTo(w * 0.42, h - pad);
    ctx.lineTo(w * 0.16, h * 0.88);
    ctx.quadraticCurveTo(w * 0.08, h * 0.35, w * 0.45, pad);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } else if (shape === 'hair_front') {
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.72);
    ctx.quadraticCurveTo(w * 0.08, h * 0.12, w * 0.52, pad);
    ctx.quadraticCurveTo(w * 0.92, h * 0.08, w * 0.88, h * 0.46);
    ctx.quadraticCurveTo(w * 0.74, h * 0.32, w * 0.58, h * 0.42);
    ctx.quadraticCurveTo(w * 0.42, h * 0.34, w * 0.28, h * 0.56);
    ctx.lineTo(w * 0.18, h * 0.88);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } else if (shape === 'hair_stray') {
    ctx.beginPath();
    ctx.moveTo(w * 0.7, h * 0.88);
    ctx.quadraticCurveTo(w * 0.12, h * 0.65, w * 0.14, h * 0.14);
    ctx.quadraticCurveTo(w * 0.52, h * 0.28, w * 0.82, h * 0.78);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = outline;
    ctx.stroke();
  } else if (shape === 'boot') {
    ctx.beginPath();
    ctx.roundRect(w * 0.12, pad, w * 0.44, h * 0.56, 4);
    ctx.roundRect(w * 0.1, h * 0.45, w * 0.82, h * 0.46, 6);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = outline;
    ctx.stroke();
    // Sole line
    ctx.fillStyle = '#15181C';
    ctx.fillRect(w * 0.12, h * 0.78, w * 0.76, h * 0.11);
  } else if (shape === 'hand' || shape === 'hand_grip') {
    drawRoundedCapsule(ctx, pad, pad, w - pad * 2, h - pad * 2, w * 0.42, fill, outline, 2);
  } else if (shape === 'forearm_brace') {
    drawRoundedCapsule(ctx, pad, pad, w - pad * 2, h - pad * 2, w * 0.36, fill, outline, 2.2);
    ctx.fillStyle = '#9B373B';
    ctx.fillRect(pad + 2, h - 10, w - pad * 2 - 4, 6);
  } else {
    drawRoundedCapsule(ctx, pad, pad, w - pad * 2, h - pad * 2, Math.min(w, h) * 0.38, fill, outline, 2.2);
  }
}

function drawFaceLayer(ctx, layerName, w, h) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const dark = '#16131A';
  const mouthDark = '#3E2225';

  if (layerName.startsWith('eyes_')) {
    const lx = w * 0.34;
    const rx = w * 0.68;
    const ey = h * 0.44;
    if (layerName === 'eyes_closed') {
      ctx.strokeStyle = dark;
      ctx.lineWidth = 2.2;
      for (const cx of [lx, rx]) {
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, ey);
        ctx.quadraticCurveTo(cx, ey + 2.6, cx + 4.5, ey);
        ctx.stroke();
      }
      return;
    }
    const wide = layerName === 'eyes_wide';
    const tired = layerName === 'eyes_tired' || layerName === 'eyes_sad';
    const rX = wide ? 4.3 : 3.2;
    const rY = wide ? 5.2 : tired ? 2.6 : 4.1;
    const pupilShiftX = layerName === 'eyes_look_away' ? -1.4 : 0.8;

    for (const cx of [lx, rx]) {
      ctx.fillStyle = '#ECEFF4';
      ctx.beginPath();
      ctx.ellipse(cx, ey, rX + 0.8, rY + 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.ellipse(cx + pupilShiftX, ey, rX * 0.72, rY * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx + pupilShiftX + 1.1, ey - 1.2, 1.1, 0, Math.PI * 2);
      ctx.fill();

      if (tired) {
        ctx.strokeStyle = dark;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(cx - 4.5, ey - 1.5);
        ctx.lineTo(cx + 4.5, ey - 1.5);
        ctx.stroke();
      }
    }
  } else if (layerName.startsWith('brows_')) {
    const lx = w * 0.34;
    const rx = w * 0.68;
    const by = h * 0.25;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.1;
    const tilt =
      layerName === 'brows_scared' || layerName === 'brows_sad'
        ? -2.4
        : layerName === 'brows_tired'
          ? 1.5
          : 0;
    const lift = layerName === 'brows_raised' || layerName === 'brows_scared' ? -2.4 : 0;

    ctx.beginPath();
    ctx.moveTo(lx - 4.5, by + lift + tilt);
    ctx.lineTo(lx + 4.5, by + lift - tilt * 0.5);
    ctx.moveTo(rx - 4.5, by + lift - tilt * 0.5);
    ctx.lineTo(rx + 4.5, by + lift + tilt);
    ctx.stroke();
  } else if (layerName.startsWith('mouth_')) {
    const mx = w * 0.54;
    const my = h * 0.74;
    ctx.strokeStyle = mouthDark;
    ctx.fillStyle = '#5B292D';
    ctx.lineWidth = 2.0;

    if (layerName === 'mouth_panting' || layerName === 'mouth_scared') {
      ctx.beginPath();
      ctx.ellipse(mx, my, 4.2, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (layerName === 'mouth_surprised') {
      ctx.beginPath();
      ctx.ellipse(mx, my, 3.0, 3.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (layerName === 'mouth_sad') {
      ctx.beginPath();
      ctx.moveTo(mx - 4.5, my + 1.5);
      ctx.quadraticCurveTo(mx, my - 2.2, mx + 4.5, my + 1.5);
      ctx.stroke();
    } else if (layerName === 'mouth_blank') {
      ctx.beginPath();
      ctx.moveTo(mx - 4, my);
      ctx.lineTo(mx + 4, my);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(mx - 4.2, my);
      ctx.quadraticCurveTo(mx, my + 2.0, mx + 4.5, my - 0.5);
      ctx.stroke();
    }
  }
}

export class CutoutTextureBank {
  /**
   * @param {object} manifest
   */
  constructor(manifest) {
    this.manifest = manifest;
    this.palette = { ...DEFAULT_PALETTE, ...(manifest.meta?.palette || {}) };
    this.basePath = manifest.meta?.assetsBasePath || '/src/assets/characters/anya';
    this.loader = new THREE.TextureLoader();
    this.textures = [];
  }

  _loadOptionalPng(relativePath, isColor) {
    const url = resolveBundledUrl(this.basePath, relativePath);
    if (!url) return null;
    const tex = this.loader.load(url);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    this.textures.push(tex);
    return tex;
  }

  getPartTextures(partDef) {
    const [w, h] = partDef.size;
    let albedo = this._loadOptionalPng(partDef.image, true);
    if (!albedo) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(16, Math.round(w * CANVAS_SCALE));
      canvas.height = Math.max(16, Math.round(h * CANVAS_SCALE));
      const ctx = canvas.getContext('2d');
      ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
      const fill = this.palette[partDef.colorKey] || DEFAULT_PALETTE.jacket;
      drawBodyShape(ctx, partDef.shape || 'capsule', w, h, fill, this.palette.outline);
      albedo = finalizeCanvasTexture(canvas, true);
      this.textures.push(albedo);
    }

    const normalMap = partDef.normalMap ? this._loadOptionalPng(partDef.normalMap, false) : null;
    return { albedo, normalMap };
  }

  getFaceLayerTexture(layerName, imagePath, size) {
    const [w, h] = size;
    const loaded = this._loadOptionalPng(imagePath, true);
    if (loaded) return loaded;

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(16, Math.round(w * CANVAS_SCALE));
    canvas.height = Math.max(16, Math.round(h * CANVAS_SCALE));
    const ctx = canvas.getContext('2d');
    ctx.scale(CANVAS_SCALE, CANVAS_SCALE);
    drawFaceLayer(ctx, layerName, w, h);
    const tex = finalizeCanvasTexture(canvas, true);
    this.textures.push(tex);
    return tex;
  }

  createContactShadowTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(4, 7, 11, 0.92)');
    grad.addColorStop(0.48, 'rgba(4, 7, 11, 0.55)');
    grad.addColorStop(1.0, 'rgba(4, 7, 11, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = finalizeCanvasTexture(canvas, true);
    this.textures.push(tex);
    return tex;
  }

  dispose() {
    for (const tex of this.textures) {
      tex.dispose();
    }
    this.textures.length = 0;
  }
}
