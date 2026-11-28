import type { Vec3, SdfFn } from './sdf';
import { sphere, ellipsoid, cone, roundBox, smin, smax } from './sdf';
import { ANYA } from './anyaSpec';
import { keyedCR } from './keyedCR';

const J = ANYA.body.jacket;
const C = ANYA.body.collar;
const S = ANYA.body.sleeve;

const halfW = keyedCR(J.halfW);
const halfD = keyedCR(J.halfD);

/** Superellipse cross-section distance, with safe clamping inside. */
function superEllipse(p: Vec3, a: number, b: number, n: number): number {
  const x = Math.abs(p[0]) / a;
  const z = Math.abs(p[2]) / b;
  const k = Math.pow(Math.pow(x, n) + Math.pow(z, n), 1 / n);
  return (k - 1) * Math.min(a, b);
}

/** Elliptical cylinder distance (infinite in Y). */
function ellipCyl(p: Vec3, rx: number, rz: number): number {
  const x = p[0] / rx;
  const z = p[2] / rz;
  return (Math.sqrt(x * x + z * z) - 1) * Math.min(rx, rz);
}

/** Rotate p around Z axis by angle (radians) around origin (0,0,0). */
function rotZ(p: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
}

/** Build one sleeve SDF (right side), mirrored by |x| in buildJacketField. */
function sleeveSdf(p: Vec3): number {
  const abduct = (S.abductDeg * Math.PI) / 180;
  const root: Vec3 = [S.rootX, S.rootY, 0];
  // Direction: down and outward
  const dir: Vec3 = [Math.sin(abduct), -Math.cos(abduct), 0];
  const elbow: Vec3 = [
    root[0] + dir[0] * S.upperLen,
    root[1] + dir[1] * S.upperLen,
    0,
  ];
  const wrist: Vec3 = [
    elbow[0] + dir[0] * S.foreLen,
    elbow[1] + dir[1] * S.foreLen,
    0,
  ];
  // Extend wrist by cuffExtra
  const wristExt: Vec3 = [
    wrist[0] + dir[0] * S.cuffExtra,
    wrist[1] + dir[1] * S.cuffExtra,
    0,
  ];

  const upper = cone(p, root, elbow, S.radius[0], S.radius[1]);
  const fore = cone(p, elbow, wristExt, S.radius[1], S.radius[2]);
  const arm = smin(upper, fore, S.round);
  return arm;
}

/** Collar as elliptical cylinder with flare and rounded top. */
function collarSdf(p: Vec3): number {
  const y0 = ANYA.y.shoulder;
  const y1 = ANYA.y.collarTop;
  const t = Math.max(0, Math.min(1, (p[1] - y0) / (y1 - y0)));
  const rx = C.radiusX + C.flare * t;
  const rz = C.radiusZ + C.flare * t;
  const d = ellipCyl(p, rx, rz);
  // Clip to [y0, y1]
  const yClip = Math.max(y0 - p[1], p[1] - y1);
  const rounded = smax(yClip, d, C.round);
  return rounded;
}

export const JACKET_BOUNDS = {
  min: [-0.25, ANYA.y.jacketHem - 0.05, -0.25] as Vec3,
  max: [0.25, ANYA.y.collarTop + 0.08, 0.25] as Vec3,
};

export function buildJacketField(): SdfFn {
  const n = J.exponent;
  const y0 = ANYA.y.jacketHem;
  const y1 = J.topY;

  return (p: Vec3): number => {
    const y = p[1];

    // Body: superellipse cross-section
    const a = halfW(y);
    const b = halfD(y);
    const body = superEllipse(p, a, b, n);

    // Clip bottom and top with rounded edges
    const bottom = smax(body, y0 - y, J.hemRound);
    const top = smax(bottom, y - y1, J.topRound);

    // Collar (united)
    const collar = collarSdf(p);
    const withCollar = smin(top, collar, 0.02);

    // Collar hole: cylinder of radius openRadius from y1 - openDepth upward.
    const holeY0 = ANYA.y.collarTop - C.openDepth;
    const holeY = smax(
      Math.sqrt(p[0] * p[0] + p[2] * p[2]) - C.openRadius,
      holeY0 - p[1],
      0.004
    );
    const withHole = smax(withCollar, -holeY, 0.004);

    // Sleeves (mirrored by |x|)
    const pRight: Vec3 = [Math.abs(p[0]), p[1], p[2]];
    const arm = sleeveSdf(pRight);
    const withArms = smin(withHole, arm, S.blend);

    return withArms;
  };
}
