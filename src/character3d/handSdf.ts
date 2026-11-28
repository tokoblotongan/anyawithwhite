import type { Vec3, SdfFn } from './sdf';
import { ellipsoid } from './sdf';
import { ANYA } from './anyaSpec';

const H = ANYA.body.hand;
const S = ANYA.body.sleeve;

export const HAND_BOUNDS = {
  min: [-0.25, 0.40, -0.15] as Vec3,
  max: [0.25, 0.90, 0.15] as Vec3,
};

export function buildHandField(): SdfFn {
  const abduct = (S.abductDeg * Math.PI) / 180;
  const root: Vec3 = [S.rootX, S.rootY, 0];
  const dir: Vec3 = [Math.sin(abduct), -Math.cos(abduct), 0];
  const wrist: Vec3 = [
    root[0] + dir[0] * (S.upperLen + S.foreLen),
    root[1] + dir[1] * (S.upperLen + S.foreLen),
    0,
  ];
  const center: Vec3 = [
    wrist[0] + dir[0] * H.alongArm,
    wrist[1] + dir[1] * H.alongArm,
    0,
  ];

  return (p: Vec3): number => {
    // Mirror by |x|
    const pRight: Vec3 = [Math.abs(p[0]), p[1], p[2]];
    // Translate to center, rotate by -abduct to align with arm direction
    const local: Vec3 = [
      pRight[0] - center[0],
      pRight[1] - center[1],
      pRight[2] - center[2],
    ];
    // Rotate around Z by -abduct
    const c = Math.cos(-abduct), s = Math.sin(-abduct);
    const rotated: Vec3 = [
      local[0] * c - local[1] * s,
      local[0] * s + local[1] * c,
      local[2],
    ];
    // Ellipsoid with radii: width (X), length along arm (Y), thickness (Z)
    return ellipsoid(rotated, [0, 0, 0], [H.radii[0], H.radii[1], H.radii[2]]);
  };
}
