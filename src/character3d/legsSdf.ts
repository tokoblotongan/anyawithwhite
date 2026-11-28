import type { Vec3, SdfFn } from './sdf';
import { cone, roundBox, smin, smax } from './sdf';
import { ANYA } from './anyaSpec';

const L = ANYA.body.legs;
const B = ANYA.body.boots;

export const TROUSERS_BOUNDS = {
  min: [-0.20, 0.20, -0.20] as Vec3,
  max: [0.20, 0.80, 0.20] as Vec3,
};

export const BOOTS_BOUNDS = {
  min: [-0.20, -0.05, -0.20] as Vec3,
  max: [0.20, 0.30, 0.20] as Vec3,
};

/** One leg: hip -> knee -> ankle. Mirrored by |x|. */
function legSdf(p: Vec3): number {
  const hip: Vec3 = [L.hipX, L.hipY, 0];
  const knee: Vec3 = [L.hipX, L.kneeY, 0];
  const ankle: Vec3 = [L.hipX, L.ankleY, L.ankleZ];
  const upper = cone(p, hip, knee, L.radii[0], L.radii[1]);
  const lower = cone(p, knee, ankle, L.radii[1], L.radii[2]);
  return smin(upper, lower, L.blend);
}

export function buildTrousersField(): SdfFn {
  const pelvis = {
    center: [0, L.pelvis.y, 0] as Vec3,
    half: [L.pelvis.halfW, L.pelvis.halfH, L.pelvis.halfD] as Vec3,
    round: 0.02,
  };

  return (p: Vec3): number => {
    // Pelvis
    const pelvisD = roundBox(p, pelvis.center, pelvis.half, pelvis.round);

    // Legs (mirrored)
    const pRight: Vec3 = [Math.abs(p[0]), p[1], p[2]];
    const leg = legSdf(pRight);

    // Union
    const body = smin(pelvisD, leg, L.blend);

    // Cut at bootTop
    const cut = smax(body, ANYA.y.bootTop - p[1], 0.004);
    return cut;
  };
}

/** One boot: shaft + foot. Mirrored by |x|. */
function bootSdf(p: Vec3): number {
  const shaftTop = ANYA.y.bootTop;
  const shaftBottom = ANYA.y.sole;
  const shaftTopP: Vec3 = [L.hipX, shaftTop, B.shaftZ];
  const shaftBottomP: Vec3 = [L.hipX, shaftBottom, B.shaftZ];
  const shaft = cone(p, shaftTopP, shaftBottomP, B.shaftRadius, B.shaftRadius);

  // Foot: rounded box centered at z = 0, base at y = 0
  const footCenter: Vec3 = [
    L.hipX,
    B.foot.height / 2,
    0,
  ];
  const footHalf: Vec3 = [
    B.foot.width / 2,
    B.foot.height / 2 - B.foot.soleThickness / 2,
    B.foot.length / 2,
  ];
  const foot = roundBox(p, footCenter, footHalf, B.foot.toeRound);

  const boot = smin(shaft, foot, B.round);
  // Flat sole at y = 0
  return smax(boot, -p[1], 0.002);
}

export function buildBootsField(): SdfFn {
  return (p: Vec3): number => {
    const pRight: Vec3 = [Math.abs(p[0]), p[1], p[2]];
    return bootSdf(pRight);
  };
}
