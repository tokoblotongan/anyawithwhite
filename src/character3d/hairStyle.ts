import type { Vec3 } from './sdf';
import { ANYA } from './anyaSpec';
import { HEAD_PARAMS, buildHeadField } from './headSdf';
import { hitSdf } from './surfaceHit';

export type Lock = {
  path: Vec3[];
  normals: Vec3[];
  widths: number[];
  layer: number;
  kind: 'bangs' | 'side' | 'back' | 'stray';
};

function hash(a: number, b: number): number {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}

function hash2(a: number, b: number, c: number): number {
  return hash(a, hash(b, c));
}

/** Sumbu kepala: x = 0, z = craniumCenter[2]. */
const axisZ = HEAD_PARAMS.craniumCenter[2];

/** Konversi t relatif ke y absolut. */
function yFromT(t: number): number {
  return ANYA.y.chin + t * (ANYA.y.crown - ANYA.y.chin);
}

/** Cari permukaan kepala pada azimut dan tinggi tertentu. */
function hitHead(azimut: number, y: number): { radius: number; point: Vec3 } | null {
  const f = buildHeadField();
  const r = 0.3;
  const ox = r * Math.sin(azimut);
  const oz = axisZ + r * Math.cos(azimut);
  const dir: Vec3 = [-Math.sin(azimut), 0, -Math.cos(azimut)];
  const hit = hitSdf(f, [ox, y, oz], dir, 0.3);
  if (!hit) return null;
  const dx = hit.point[0];
  const dz = hit.point[2] - axisZ;
  return { radius: Math.sqrt(dx * dx + dz * dz), point: hit.point };
}

function buildLock(
  azimut: number,
  rootT: number,
  endY: number,
  widthRoot: number,
  widthTip: number,
  layer: number,
  jitterLen: number,
  jitterAngle: number,
  flare: number,
  forwardFlare: number,
  seed: number,
  kind: 'bangs' | 'side' | 'back'
): Lock {
  const segs = ANYA.hair.segments;
  const rootY = yFromT(rootT);
  const path: Vec3[] = [];
  const normals: Vec3[] = [];
  const widths: number[] = [];

  let prevRadius = 0;
  for (let i = 0; i <= segs; i++) {
    const s = i / segs;
    const y = rootY + (endY - rootY) * s;
    const az = azimut + (hash2(seed, i, 1) - 0.5) * jitterAngle;
    const hit = hitHead(az, y);
    let radius = prevRadius;
    if (hit) {
      radius = Math.max(prevRadius, hit.radius + ANYA.hair.surfaceOffset + layer * ANYA.hair.bangs.layerStep + flare * smoothstep(0.6, 1, s));
    }
    prevRadius = radius;

    // Forward flare for bangs: push +z near tip
    const fwd = forwardFlare * smoothstep(0.6, 1, s);
    const px = radius * Math.sin(az);
    const pz = axisZ + radius * Math.cos(az) + fwd;
    path.push([px, y, pz]);
    normals.push([Math.sin(az), 0, Math.cos(az)]);
    const w = widthRoot + (widthTip - widthRoot) * s;
    widths.push(w);
  }

  // Jitter length: scale endY slightly per lock.
  const jlen = (hash2(seed, 0, 0) - 0.5) * 2 * jitterLen;
  const last = path[path.length - 1];
  last[1] += jlen;
  for (let i = path.length - 2; i >= 0; i--) {
    path[i][1] += jlen * (i / (path.length - 1));
  }

  return { path, normals, widths, layer, kind };
}

export function buildLocks(seed?: number): Lock[] {
  const H = ANYA.hair;
  const s = seed ?? H.seed;
  const locks: Lock[] = [];

  // Bangs
  const [az0, az1] = H.bangs.azimuthSpan;
  for (let i = 0; i < H.bangs.count; i++) {
    const t = i / (H.bangs.count - 1);
    const az = az0 + (az1 - az0) * t;
    const layer = i % 2;
    locks.push(buildLock(
      az, H.bangs.rootT, H.bangs.tipY,
      H.bangs.widthRoot, 0, layer,
      H.bangs.jitterLen, H.bangs.jitterAngle,
      0, H.bangs.forwardFlare, s, 'bangs'
    ));
  }

  // Sides (left and right)
  const [sr0, sr1] = H.sides.azimuthRange;
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < H.sides.countPerSide; i++) {
      const t = i / (H.sides.countPerSide - 1);
      const az = (sr0 + (sr1 - sr0) * t) * side;
      locks.push(buildLock(
        az, H.sides.rootT, H.sides.endY,
        H.sides.widthRoot, H.sides.widthTip, i % 2,
        H.sides.jitterLen, (H.sides as { jitterAngle?: number }).jitterAngle ?? 0,
        H.sides.flare, 0, s, 'side'
      ));
    }
  }

  // Back
  const halfSpan = H.back.halfSpan;
  for (let i = 0; i < H.back.count; i++) {
    const t = i / (H.back.count - 1);
    const az = Math.PI - halfSpan + 2 * halfSpan * t;
    locks.push(buildLock(
      az, H.back.rootT, H.back.endY,
      H.back.widthRoot, H.back.widthTip, i % 2,
      H.back.jitterLen, (H.back as { jitterAngle?: number }).jitterAngle ?? 0,
      H.back.flare, 0, s, 'back'
    ));
  }

  // Stray
  {
    const st = H.stray;
    const rootAz = st.rootAz;
    const rootY = yFromT(st.rootT);
    const hit = hitHead(rootAz, rootY);
    const baseR = hit ? hit.radius + H.surfaceOffset : 0.12;
    const path: Vec3[] = [];
    const normals: Vec3[] = [];
    const widths: number[] = [];
    for (let i = 0; i < st.offsets.length; i++) {
      const o = st.offsets[i];
      const r = baseR + o[0];
      const y = rootY + o[1];
      const z = axisZ + r * Math.cos(rootAz) + o[2];
      const x = r * Math.sin(rootAz);
      path.push([x, y, z]);
      normals.push([Math.sin(rootAz), 0, Math.cos(rootAz)]);
      widths.push(st.widthRoot * (1 - i / st.offsets.length));
    }
    locks.push({ path, normals, widths, layer: 0, kind: 'stray' });
  }

  return locks;
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
