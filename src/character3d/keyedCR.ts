/**
 * 1D Catmull-Rom curve through key points. Outside range: clamp to endpoints.
 */
export function keyedCR(keys: [number, number][]): (x: number) => number {
  const n = keys.length;
  if (n === 0) return () => 0;
  if (n === 1) return () => keys[0][1];

  const xs = keys.map(k => k[0]);
  const ys = keys.map(k => k[1]);

  return (x: number): number => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];

    // Find segment i such that xs[i] <= x <= xs[i+1]
    let i = 0;
    while (i < n - 2 && x > xs[i + 1]) i++;

    const x0 = xs[i], x1 = xs[i + 1];
    const y0 = ys[i], y1 = ys[i + 1];
    const t = (x - x0) / (x1 - x0);

    // Tangents via Catmull-Rom
    const yPrev = i > 0 ? ys[i - 1] : y0;
    const xPrev = i > 0 ? xs[i - 1] : x0 - (x1 - x0);
    const yNext = i < n - 2 ? ys[i + 2] : y1;
    const xNext = i < n - 2 ? xs[i + 2] : x1 + (x1 - x0);

    const m0 = (y1 - yPrev) / (x1 - xPrev) * (x1 - x0);
    const m1 = (yNext - y0) / (xNext - x0) * (x1 - x0);

    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    return h00 * y0 + h10 * m0 + h01 * y1 + h11 * m1;
  };
}
