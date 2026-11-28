import type { Vec3, SdfFn } from './sdf';
import { sphere, ellipsoid, cone, smin } from './sdf';
import { ANYA } from './anyaSpec';


export const HEAD_PARAMS = {
  hairThickness: 0.02,
  skullTop: ANYA.y.crown - 0.02,
  craniumRadii: [ANYA.head.width / 2, 0.115, ANYA.head.depth / 2] as Vec3,
  craniumCenter: [0, ANYA.y.crown - 0.02 - 0.115, -0.004] as Vec3,
  jawRadii: [0.086, 0.075, 0.09] as Vec3,
  jawCenter: [0, ANYA.y.chin + 0.075, 0.012] as Vec3,
  faceK: 0.045,
  chinRadius: 0.03,
  chinCenter: [0, ANYA.y.chin + 0.03, 0.055] as Vec3,
  chinK: 0.02,
  noseRadius: 0.009,
  noseCenter: [0, 1.15, 0.108] as Vec3,
  noseK: 0.012,
  earRadii: [0.012, 0.022, 0.015] as Vec3,
  earX: 0.104,
  earY: 1.17,
  earZ: -0.005,
  earK: 0.01,
  neckA: [0, 1.065, -0.012] as Vec3,
  neckB: [0, 0.995, -0.014] as Vec3,
  neckRa: 0.04,
  neckRb: 0.044,
  neckK: 0.03,
  neckCapY: 1.005,
};

export const HEAD_BOUNDS = {
  min: [-0.13, 0.99, -0.13] as Vec3,
  max: [0.13, 1.34, 0.14] as Vec3,
};

export function buildHeadField(): SdfFn {
  const P = HEAD_PARAMS;
  const e = ellipsoid;
  const s = sphere;
  const c = cone;
  const sm = smin;

  return (p: Vec3): number => {
    let face = e(p, P.craniumCenter, P.craniumRadii);
    const jaw = e(p, P.jawCenter, P.jawRadii);
    face = sm(face, jaw, P.faceK);
    const chin = s(p, P.chinCenter, P.chinRadius);
    face = sm(face, chin, P.chinK);
    const nose = s(p, P.noseCenter, P.noseRadius);
    face = sm(face, nose, P.noseK);
    const earL = e(p, [-P.earX, P.earY, P.earZ], P.earRadii);
    const earR = e(p, [P.earX, P.earY, P.earZ], P.earRadii);
    face = sm(face, earL, P.earK);
    face = sm(face, earR, P.earK);
    const neck = c(p, P.neckA, P.neckB, P.neckRa, P.neckRb);
    let field = sm(face, neck, P.neckK);
    field = Math.max(field, P.neckCapY - p[1]);
    return field;
  };
}
