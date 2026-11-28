/**
 * Deterministic blink pulse. No state.
 * Slot length L = (min + max) / 2, spread W = (max - min) / 2.
 * Blink k starts at k*L + hash(k, seed) * W.
 * Pulse shape: 0->1 on first 40% duration, 1->0 on remaining 60%.
 * Outside pulse = 0. If duration > W, clamp duration to W.
 */
export function blinkAmount(
  time: number,
  opts: { seed: number; min: number; max: number; duration: number }
): number {
  const { seed, min, max } = opts;
  const duration = Math.min(opts.duration, (max - min) / 2);
  const L = (min + max) / 2;
  const W = (max - min) / 2;

  const k0 = Math.floor(time / L);
  for (let k = k0 - 1; k <= k0 + 1; k++) {
    const start = k * L + hash(k, seed) * W;
    const end = start + duration;
    if (time >= start && time <= end) {
      const t = (time - start) / duration;
      if (t <= 0.4) {
        const u = t / 0.4;
        return u * u * (3 - 2 * u);
      } else {
        const u = (t - 0.4) / 0.6;
        const s = 1 - u;
        return s * s * (3 - 2 * s);
      }
    }
  }
  return 0;
}

function hash(k: number, seed: number): number {
  let h = (k * 374761393 + seed * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}
