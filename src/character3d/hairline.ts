import type { Vec3 } from './sdf';
import { ANYA } from './anyaSpec';
import { keyedCR } from './keyedCR';

/**
 * Returns 1 for hair (above hairline), 0 for skin.
 * Smoothstep transition of width ANYA.hairline.feather.
 * Symmetric in x. Azimuth = atan2(|x|, z).
 */
export function hairMask(p: Vec3): number {
  const chinY = ANYA.y.chin;
  const crownY = ANYA.y.crown;
  const t = (p[1] - chinY) / (crownY - chinY);

  const az = Math.atan2(Math.abs(p[0]), p[2]);
  const curve = keyedCR(ANYA.hairline.keys);
  const hairlineT = curve(az);

  const feather = ANYA.hairline.feather / (crownY - chinY);
  const d = t - hairlineT;
  // smoothstep from -feather/2 to +feather/2
  const x = Math.max(0, Math.min(1, (d + feather / 2) / feather));
  return x * x * (3 - 2 * x);
}
