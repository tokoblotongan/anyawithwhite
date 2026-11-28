import { describe, it, expect } from 'vitest';
import { faceUV, toPx, drawFaceTo, FACE } from '../../src/character3d/faceTexture';
import { ANYA } from '../../src/character3d/anyaSpec';

describe('faceTexture', () => {
  it('faceUV center and back', () => {
    expect(faceUV([0, 1.17, 0.1])).toEqual([0.5, 0.5]);
    expect(faceUV([0, 1.17, 0.01])).toEqual([0, 0]);
  });

  it('toPx inverse of faceUV', () => {
    const size = 1024;
    const [u, v] = faceUV([0.05, 1.2, 0.1]);
    const [px, py] = toPx(0.05, 1.2, size);
    expect(Math.abs(px - u * size)).toBeLessThan(1e-6);
    expect(Math.abs(py - (1 - v) * size)).toBeLessThan(1e-6);
  });

  it('drawFaceTo draws two eyes, two highlights, margin respected', () => {
    const calls: { type: string; args: number[]; style: string }[] = [];
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      globalAlpha: 1,
      fillRect: (x: number, y: number, w: number, h: number) => calls.push({ type: 'fillRect', args: [x, y, w, h], style: ctx.fillStyle }),
      beginPath: () => {},
      ellipse: (x: number, y: number, rx: number, ry: number) => calls.push({ type: 'ellipse', args: [x, y, rx, ry], style: ctx.fillStyle }),
      fill: () => {},
      stroke: () => {},
      moveTo: (x: number, y: number) => calls.push({ type: 'moveTo', args: [x, y], style: ctx.strokeStyle }),
      lineTo: (x: number, y: number) => calls.push({ type: 'lineTo', args: [x, y], style: ctx.strokeStyle }),
      arc: (x: number, y: number, r: number) => calls.push({ type: 'arc', args: [x, y, r], style: ctx.fillStyle }),
      quadraticCurveTo: (cpx: number, cpy: number, x: number, y: number) => calls.push({ type: 'quad', args: [cpx, cpy, x, y], style: ctx.strokeStyle }),
    };
    const size = 1024;
    drawFaceTo(ctx, size);
    expect(calls[0].type).toBe('fillRect');
    expect(calls[0].style).toBe('#e4d3c6');
    const ellipses = calls.filter(c => c.type === 'ellipse');
    expect(ellipses.length).toBe(2);
    const arcs = calls.filter(c => c.type === 'arc');
    expect(arcs.length).toBe(3); // 2 highlights + 1 nose
    const margin = size * 0.04;
    for (const c of calls) {
      if (c.type === 'ellipse' || c.type === 'arc') {
        const [x, y] = c.args;
        expect(x).toBeGreaterThan(margin);
        expect(x).toBeLessThan(size - margin);
        expect(y).toBeGreaterThan(margin);
        expect(y).toBeLessThan(size - margin);
      }
    }
  });

  it('eye size responds to ANYA.eye.width', () => {
    const orig = ANYA.eye.width;
    // @ts-expect-error - ANYA is `as const` but we mutate for test purposes
    ANYA.eye.width = 0.05;
    const calls: { type: string; args: number[] }[] = [];
    const ctx = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, globalAlpha: 1,
      fillRect: () => {},
      beginPath: () => {},
      ellipse: (x: number, y: number, rx: number) => calls.push({ type: 'ellipse', args: [x, y, rx] }),
      fill: () => {},
      stroke: () => {},
      moveTo: () => {},
      lineTo: () => {},
      arc: () => {},
      quadraticCurveTo: () => {},
    };
    drawFaceTo(ctx as any, 1024);
    const size = 1024;
    const scale = size / FACE.width;
    expect(Math.abs(calls[0].args[2] - (0.05 / 2) * scale)).toBeLessThan(1e-6);
    // @ts-expect-error - restore
    ANYA.eye.width = orig;
  });
});
