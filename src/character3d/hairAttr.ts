import { hairMask } from './hairline';

/**
 * Builds a per-vertex hair mask attribute from positions.
 */
export function buildHairAttribute(positions: Float32Array): Float32Array {
  const count = positions.length / 3;
  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const p: [number, number, number] = [
      positions[i * 3],
      positions[i * 3 + 1],
      positions[i * 3 + 2],
    ];
    out[i] = hairMask(p);
  }
  return out;
}
