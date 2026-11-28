import type { Vec3 } from './sdf';
import { ANYA } from './anyaSpec';

export const FACE = {
  width: 0.20,
  height: 0.20,
  centerY: 1.17,
  minZ: 0.02,
};

export function faceUV(p: Vec3): [number, number] {
  if (p[2] < FACE.minZ) return [0, 0];
  const u = p[0] / FACE.width + 0.5;
  const v = (p[1] - FACE.centerY) / FACE.height + 0.5;
  return [u, v];
}

export function toPx(x: number, y: number, size: number): [number, number] {
  const px = (x / FACE.width + 0.5) * size;
  const py = (1 - ((y - FACE.centerY) / FACE.height + 0.5)) * size;
  return [px, py];
}

type Ctx2D = {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  globalAlpha: number;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  beginPath: () => void;
  ellipse: (x: number, y: number, rx: number, ry: number, rot: number, start: number, end: number) => void;
  fill: () => void;
  stroke: () => void;
  moveTo: (x: number, y: number) => void;
  lineTo: (x: number, y: number) => void;
  arc: (x: number, y: number, r: number, start: number, end: number) => void;
  quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => void;
};

export function drawFaceTo(
  ctx: Ctx2D,
  size: number,
  expression: 'neutral' | 'eyes_closed' = 'neutral'
): void {
  const scale = size / FACE.width;
  const w = size;

  ctx.fillStyle = hex(ANYA.palette.skin);
  ctx.fillRect(0, 0, w, w);

  const eyeY = ANYA.y.eyeLine;
  const eyeHalfSpacing = ANYA.eye.spacing / 2;
  const eyeW = ANYA.eye.width;
  const eyeH = ANYA.eye.height;
  const hlR = eyeW * ANYA.eye.highlightRatio;
  const eyeXs = [-eyeHalfSpacing, eyeHalfSpacing];

  if (expression === 'eyes_closed') {
    // Draw closed eyes as curved eyelash lines only.
    for (const ex of eyeXs) {
      const [cx, cy] = toPx(ex, eyeY, size);
      ctx.strokeStyle = hex(ANYA.palette.outline);
      ctx.lineWidth = 0.0016 * scale;
      ctx.beginPath();
      ctx.moveTo(cx - (eyeW / 2) * scale, cy);
      ctx.quadraticCurveTo(cx, cy + (eyeH / 2) * scale, cx + (eyeW / 2) * scale, cy);
      ctx.stroke();
    }
  } else {
    for (const ex of eyeXs) {
      const [cx, cy] = toPx(ex, eyeY, size);
      ctx.fillStyle = hex(ANYA.palette.eye);
      ctx.beginPath();
      ctx.ellipse(cx, cy, (eyeW / 2) * scale, (eyeH / 2) * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      const hx = cx - 0.2 * (eyeW * scale);
      const hy = cy - 0.25 * (eyeH * scale);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(hx, hy, hlR * scale, 0, Math.PI * 2);
      ctx.fill();

      const lidW = eyeW * 1.1 * scale;
      const lidY = cy - (eyeH / 2) * scale - 0.002 * scale;
      ctx.strokeStyle = hex(ANYA.palette.outline);
      ctx.lineWidth = 0.0016 * scale;
      ctx.beginPath();
      ctx.moveTo(cx - lidW / 2, lidY);
      ctx.quadraticCurveTo(cx, lidY - 0.004 * scale, cx + lidW / 2, lidY);
      ctx.stroke();
    }
  }

  // Brows (unchanged)
  const browY = eyeY + 0.045;
  for (const ex of eyeXs) {
    const [cx, cy] = toPx(ex, browY, size);
    const bw = 0.04 * scale;
    ctx.strokeStyle = hex(ANYA.palette.hair);
    ctx.lineWidth = 0.0018 * scale;
    ctx.beginPath();
    ctx.moveTo(cx - bw / 2, cy);
    ctx.quadraticCurveTo(cx, cy - 0.004 * scale, cx + bw / 2, cy + 0.003 * scale);
    ctx.stroke();
  }

  // Nose
  const [nx, ny] = toPx(0, eyeY - 0.04, size);
  ctx.fillStyle = darken(ANYA.palette.skin, 0.12);
  ctx.beginPath();
  ctx.arc(nx, ny, 0.003 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Mouth
  const mouthY = eyeY - 0.075;
  const [mx, my] = toPx(0, mouthY, size);
  const mw = 0.022 * scale;
  ctx.strokeStyle = hex(ANYA.palette.outline);
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 0.0016 * scale;
  ctx.beginPath();
  ctx.moveTo(mx - mw / 2, my);
  ctx.quadraticCurveTo(mx, my + 0.002 * scale, mx + mw / 2, my);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawFace(size = 1024, expression: 'neutral' | 'eyes_closed' = 'neutral'): HTMLCanvasElement {
  let canvas: HTMLCanvasElement;
  if (typeof document !== 'undefined') {
    canvas = document.createElement('canvas');
  } else if (typeof OffscreenCanvas !== 'undefined') {
    canvas = new OffscreenCanvas(size, size) as unknown as HTMLCanvasElement;
  } else {
    throw new Error('No canvas implementation available');
  }
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  if (!ctx) throw new Error('2D context unavailable');
  drawFaceTo(ctx as unknown as Ctx2D, size, expression);
  return canvas;
}

function hex(n: number | string): string {
  if (typeof n === 'string') return n;
  return '#' + n.toString(16).padStart(6, '0');
}

function darken(n: number | string, amount: number): string {
  if (typeof n === 'string') {
    const c = parseInt(n.replace('#', ''), 16);
    return darken(c, amount);
  }
  const r = Math.max(0, Math.round(((n >> 16) & 0xff) * (1 - amount)));
  const g = Math.max(0, Math.round(((n >> 8) & 0xff) * (1 - amount)));
  const b = Math.max(0, Math.round((n & 0xff) * (1 - amount)));
  return hex((r << 16) | (g << 8) | b);
}
