import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type GirlAnimState = 'idle' | 'walk' | 'run' | 'crouch';

/** Kecepatan acuan (m/s) saat speedRatio = 1, supaya langkah tidak meluncur. */
export const GIRL_REF_SPEED: Record<GirlAnimState, number> = { idle: 0, walk: 1.1, run: 3.6, crouch: 0 };

export interface GirlCharacterRig {
  root: THREE.Group;
  joints: Record<string, THREE.Object3D>;
  height: number;
  drawCalls: number;
  update: (dt: number, state: GirlAnimState, speedRatio?: number) => void;
  dispose: () => void;
}

type V3 = [number, number, number];
type BoneKey = 'hips' | 'torso' | 'head' | 'hair' | 'shL' | 'shR' | 'elL' | 'elR' | 'cord'
  | 'hipL' | 'hipR' | 'kneeL' | 'kneeR' | 'ankL' | 'ankR';
type MatKey = 'skin' | 'face' | 'hair' | 'jacket' | 'trim' | 'pants' | 'boot' | 'sole' | 'cord';

const C = {
  skin: 0xdfd5ce, hair: 0x3b3330, jacket: 0xb45348, trim: 0x8f3e35, pants: 0x272424,
  boot: 0x5c544e, sole: 0x36312e, cord: 0x6e635d, outline: 0x2a211e,
};

/** Sisi helai rambut mencuat. -1 = kiri dari sudut pandang penonton (sisi -X). Ubah ke 1 untuk sebaliknya. */
const STRAY_SIDE = -1;

const R = 0.125; // radius dasar kepala
const HC: V3 = [0, 1.227, 0.012]; // pusat kepala (dunia, pose bind)
const FACE_SPAN = 0.26; // lebar proyeksi wajah (m) pada kanvas 256px

// Sendi: [kunci, induk, posisi dunia pada pose bind]. Kiri karakter = +X.
const BONE_DEFS: Array<[BoneKey, BoneKey | 'root', V3, string]> = [
  ['hips', 'root', [0, 0.66, 0], 'hipsPivot'],
  ['torso', 'hips', [0, 0.66, 0], 'torsoPivot'],
  ['head', 'torso', [0, 1.07, 0.012], 'headPivot'],
  ['hair', 'head', [0, 1.327, -0.058], 'hairPivot'],
  ['shL', 'torso', [0.125, 0.98, 0], 'leftShoulderPivot'],
  ['shR', 'torso', [-0.125, 0.98, 0], 'rightShoulderPivot'],
  ['elL', 'shL', [0.125, 0.795, 0], 'leftElbowPivot'],
  ['elR', 'shR', [-0.125, 0.795, 0], 'rightElbowPivot'],
  ['cord', 'torso', [0.012, 0.545, 0.168], 'waistCordPivot'],
  ['hipL', 'hips', [0.064, 0.64, 0], 'leftHipPivot'],
  ['hipR', 'hips', [-0.064, 0.64, 0], 'rightHipPivot'],
  ['kneeL', 'hipL', [0.064, 0.375, 0], 'leftKneePivot'],
  ['kneeR', 'hipR', [-0.064, 0.375, 0], 'rightKneePivot'],
  ['ankL', 'kneeL', [0.064, 0.045, 0], 'leftAnklePivot'],
  ['ankR', 'kneeR', [-0.064, 0.045, 0], 'rightAnklePivot'],
];

const L1 = 0.265; // pinggul ke lutut
const L2 = 0.33; // lutut ke pergelangan
const GROUND_OFFSET = 0.02 + 0.045; // pinggul ke sendi pinggul + pergelangan ke sol

// ---------- util matriks ----------
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _d = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const UP = new THREE.Vector3(0, 1, 0);

function xf(g: THREE.BufferGeometry, pos: V3, rot: V3 = [0, 0, 0], scl: V3 = [1, 1, 1]): THREE.BufferGeometry {
  _m.compose(_p.set(pos[0], pos[1], pos[2]), _q.setFromEuler(_e.set(rot[0], rot[1], rot[2])), _s.set(scl[0], scl[1], scl[2]));
  return g.applyMatrix4(_m);
}

function orient(g: THREE.BufferGeometry, center: THREE.Vector3, dir: THREE.Vector3): THREE.BufferGeometry {
  _q.setFromUnitVectors(UP, _d.copy(dir).normalize());
  _m.compose(center, _q, _one);
  return g.applyMatrix4(_m);
}

// ---------- tekstur ----------
function createTwoToneGradient(): THREE.DataTexture {
  const data = new Uint8Array([120, 120, 120, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 2, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Wajah dipetakan planar (bukan equirectangular) supaya mata tidak melar. 1 px = ~1 mm. */
function createFaceTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#DFD5CE';
  ctx.fillRect(0, 0, 256, 256);
  const PX = 256 / FACE_SPAN;
  const fx = (x: number): number => 128 + x * PX;
  const fy = (y: number): number => 128 - y * PX;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const s of [-1, 1]) {
    const ex = fx(s * 0.044);
    const ey = fy(-0.022);
    const rx = 19;
    const ry = 22;
    const lidIn = ey - ry * 0.42 - 0.8;
    const lidOut = ey - ry * 0.42 + 1.4;

    // alis tipis datar, ujung luar sedikit turun
    ctx.strokeStyle = '#2B2220';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(ex - s * 20, fy(0.022) - 1.5);
    ctx.lineTo(ex + s * 20, fy(0.022) + 1.2);
    ctx.stroke();

    // mata besar gelap datar, kelopak atas turun
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(ex, ey, rx, ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#231E1D';
    ctx.beginPath();
    ctx.moveTo(ex - s * (rx + 2), lidIn);
    ctx.lineTo(ex + s * (rx + 2), lidOut);
    ctx.lineTo(ex + s * (rx + 2), ey + ry + 2);
    ctx.lineTo(ex - s * (rx + 2), ey + ry + 2);
    ctx.closePath();
    ctx.fill();
    // satu kilau putih kecil di kiri atas iris
    ctx.fillStyle = '#F6F3F0';
    ctx.beginPath();
    ctx.arc(ex - 5.5, ey - 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // garis bulu mata atas
    ctx.strokeStyle = '#1B1514';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.moveTo(ex - s * (rx + 0.5), lidIn);
    ctx.lineTo(ex + s * (rx + 0.5), lidOut);
    ctx.lineTo(ex + s * (rx + 3.5), lidOut + 1.6);
    ctx.stroke();
  }

  // hidung titik kecil
  ctx.fillStyle = '#7A645A';
  ctx.beginPath();
  ctx.arc(fx(0), fy(-0.052), 2.2, 0, Math.PI * 2);
  ctx.fill();

  // mulut kecil tertutup datar
  ctx.strokeStyle = '#4B3834';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(fx(0) - 9, fy(-0.082));
  ctx.quadraticCurveTo(fx(0), fy(-0.082) + 0.9, fx(0) + 9, fy(-0.082));
  ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// ---------- geometri kepala ----------
function deformHead(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = y < 0 ? Math.min(1, -y / R) : 0;
    const taper = 1 - 0.12 * Math.pow(t, 1.5); // dagu agak tirus
    p.setXYZ(i, p.getX(i) * 0.97 * taper, y * 1.0, p.getZ(i) * 0.95 * taper);
  }
  g.computeVertexNormals();
}

function projectFaceUV(g: THREE.BufferGeometry): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + p.getX(i) / FACE_SPAN, 0.5 + p.getY(i) / FACE_SPAN);
}

/** Titik pada permukaan elips kepala (koordinat relatif pusat kepala). */
function headPoint(theta: number, psi: number, k: number): THREE.Vector3 {
  return new THREE.Vector3(
    0.97 * R * k * Math.sin(theta) * Math.sin(psi),
    1.0 * R * k * Math.cos(theta),
    0.95 * R * k * Math.sin(theta) * Math.cos(psi),
  );
}

// ---------- jaket ----------
const TORSO_Y = 0.66;
const JY = [-0.14, -0.1, 0.0, 0.12, 0.24, 0.31, 0.345, 0.362];
const JR = [0.19, 0.183, 0.16, 0.132, 0.112, 0.105, 0.085, 0.04];
const JX = 1.1;
const JZ = 0.9;

function jacketR(y: number): number {
  if (y <= JY[0]) return JR[0];
  for (let i = 1; i < JY.length; i++) {
    if (y <= JY[i]) {
      const t = (y - JY[i - 1]) / (JY[i] - JY[i - 1]);
      return JR[i - 1] + (JR[i] - JR[i - 1]) * t;
    }
  }
  return JR[JR.length - 1];
}

function jacketZ(x: number, y: number): number {
  const r = jacketR(y);
  const k = r * r - (x / JX) * (x / JX);
  return JZ * Math.sqrt(Math.max(k, 1e-6));
}

/** Strip datar yang menempel pada permukaan jaket (plaket, saku). Koordinat relatif torso. */
function surfacePatch(w: number, h: number, cx: number, cy: number, rotZ: number, lift: number, ws: number, hs: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h, ws, hs);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const c = Math.cos(rotZ);
  const s = Math.sin(rotZ);
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    const ly = p.getY(i);
    const x = cx + lx * c - ly * s;
    const y = cy + lx * s + ly * c;
    p.setXYZ(i, x, y, jacketZ(x, y) + lift);
  }
  g.computeVertexNormals();
  g.translate(0, TORSO_Y, 0);
  return g;
}

// ---------- pegas & pose ----------
class Spring {
  x = 0;
  v = 0;
  step(target: number, omega: number, zeta: number, dt: number): void {
    const n = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      const a = omega * omega * (target - this.x) - 2 * zeta * omega * this.v;
      this.v += a * h;
      this.x += this.v * h;
    }
  }
}

const POSE_KEYS = [
  'torsoX', 'torsoY', 'torsoZ', 'headX', 'headY', 'shLx', 'shLz', 'shRx', 'shRz', 'elLx', 'elRx',
  'hipLx', 'hipRx', 'kneeLx', 'kneeRx', 'hairX', 'cordX', 'gait', 'air', 'hipsDy',
] as const;
type PoseKey = (typeof POSE_KEYS)[number];
type Pose = Record<PoseKey, number>;

const OMEGA: Record<PoseKey, number> = {
  torsoX: 16, torsoY: 16, torsoZ: 14, headX: 12, headY: 10, shLx: 22, shLz: 18, shRx: 22, shRz: 18,
  elLx: 22, elRx: 22, hipLx: 26, hipRx: 26, kneeLx: 26, kneeRx: 26, hairX: 12, cordX: 14, gait: 12, air: 14, hipsDy: 20,
};
const ZETA: Record<PoseKey, number> = {
  torsoX: 1, torsoY: 1, torsoZ: 1, headX: 0.9, headY: 0.85, shLx: 1, shLz: 1, shRx: 1, shRz: 1,
  elLx: 1, elRx: 1, hipLx: 1, hipRx: 1, kneeLx: 1, kneeRx: 1, hairX: 0.4, cordX: 0.35, gait: 1, air: 1, hipsDy: 1,
};

// Konvensi rotasi.x: kaki/lengan ke belakang = positif, ke depan = negatif. Torso condong ke depan = positif.
function writePose(o: Pose, state: GirlAnimState, t: number, ph: number): void {
  const b = Math.sin(t * 2.1);
  const s = Math.sin(ph);
  const c = Math.cos(ph);

  // dasar: idle dengan postur waspada sedikit membungkuk
  Object.assign(o, {
    torsoX: 0.075 + b * 0.012, torsoY: 0, torsoZ: 0.012 * Math.sin(t * 0.7),
    headX: -0.035 - b * 0.008, headY: Math.sin(t * 0.45) * 0.1 + Math.sin(t * 0.17) * 0.05,
    shLx: -0.07 + b * 0.015, shRx: -0.07 + b * 0.015, shLz: 0.09, shRz: -0.09,
    elLx: -0.17, elRx: -0.17,
    hipLx: 0.03, hipRx: -0.02, kneeLx: 0.05, kneeRx: 0.08,
    hairX: 0.015 * b, cordX: 0, gait: 0, air: 0, hipsDy: b * 0.003,
  });

  if (state === 'walk') {
    Object.assign(o, {
      torsoX: 0.11, torsoY: -s * 0.08, torsoZ: -c * 0.02, headX: -0.07, headY: s * 0.05,
      shLx: -0.05 - s * 0.3, shRx: -0.05 + s * 0.3, shLz: 0.08, shRz: -0.08,
      elLx: -0.25 - 0.08 * s, elRx: -0.25 + 0.08 * s,
      hipLx: s * 0.36, hipRx: -s * 0.36,
      kneeLx: 0.1 + Math.max(0, -c) * 0.75, kneeRx: 0.1 + Math.max(0, c) * 0.75,
      hairX: 0.05 + Math.abs(s) * 0.04, cordX: 0.1 + c * 0.1, gait: 1, hipsDy: 0,
    });
  } else if (state === 'run') {
    Object.assign(o, {
      torsoX: 0.24, torsoY: -s * 0.16, torsoZ: -c * 0.02, headX: -0.16, headY: s * 0.05,
      shLx: -0.1 - s * 0.85, shRx: -0.1 + s * 0.85, shLz: 0.12, shRz: -0.12,
      elLx: -0.95 - 0.2 * s, elRx: -0.95 + 0.2 * s,
      hipLx: 0.08 + s * 0.62, hipRx: 0.08 - s * 0.62,
      kneeLx: 0.2 + Math.max(0, -c) * 1.35, kneeRx: 0.2 + Math.max(0, c) * 1.35,
      hairX: 0.2 + 0.1 * Math.cos(ph * 2), cordX: 0.25 + s * 0.15, gait: 1, air: 0.035, hipsDy: 0,
    });
  } else if (state === 'crouch') {
    Object.assign(o, {
      torsoX: 0.5 + b * 0.01, torsoY: Math.sin(t * 0.5) * 0.04, torsoZ: 0,
      headX: -0.38, headY: Math.sin(t * 0.9) * 0.18,
      shLx: -0.55, shRx: -0.5, shLz: 0.14, shRz: -0.14, elLx: -0.85, elRx: -0.8,
      hipLx: -0.9, hipRx: -0.85, kneeLx: 1.7, kneeRx: 1.65,
      hairX: 0, cordX: 0,
    });
  }
  // rambut dan tali tetap menggantung terhadap gravitasi saat badan condong
  o.hairX += -(o.torsoX + o.headX) * 0.5;
  o.cordX += -o.torsoX * 0.9;
}

// ---------- karakter ----------
export function createGirlCharacter(): GirlCharacterRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(o: T): T => {
    disposables.push(o);
    return o;
  };

  const root = new THREE.Group();
  root.name = 'GirlCharacterRoot';

  // --- skeleton ---
  const bones: THREE.Bone[] = [];
  const byKey = {} as Record<BoneKey, THREE.Bone>;
  const boneIndex = {} as Record<BoneKey, number>;
  const worldOf = { root: [0, 0, 0] as V3 } as Record<BoneKey | 'root', V3>;
  const joints: Record<string, THREE.Object3D> = { root };
  for (const [key, parent, w, name] of BONE_DEFS) {
    const bone = new THREE.Bone();
    bone.name = name;
    const pw = worldOf[parent];
    bone.position.set(w[0] - pw[0], w[1] - pw[1], w[2] - pw[2]);
    (parent === 'root' ? root : byKey[parent]).add(bone);
    byKey[key] = bone;
    boneIndex[key] = bones.length;
    worldOf[key] = w;
    bones.push(bone);
    joints[name] = bone;
  }

  // --- pengumpul bagian ---
  const buckets: Record<MatKey, THREE.BufferGeometry[]> = {
    skin: [], face: [], hair: [], jacket: [], trim: [], pants: [], boot: [], sole: [], cord: [],
  };
  const hulls: THREE.BufferGeometry[] = [];

  const addSkin = (g: THREE.BufferGeometry, bi: number): void => {
    const n = (g.getAttribute('position') as THREE.BufferAttribute).count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      si[i * 4] = bi;
      sw[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  };

  /** Outline inverted-hull: titik dilas lalu digeser sepanjang normal halus (tanpa celah di tepi). */
  const makeHull = (g: THREE.BufferGeometry, t: number): THREE.BufferGeometry => {
    const h = new THREE.BufferGeometry();
    h.setAttribute('position', (g.getAttribute('position') as THREE.BufferAttribute).clone());
    if (g.index) h.setIndex(g.index.clone());
    const w = mergeVertices(h, 1e-4);
    w.computeVertexNormals();
    const p = w.getAttribute('position') as THREE.BufferAttribute;
    const n = w.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + n.getX(i) * t, p.getY(i) + n.getY(i) * t, p.getZ(i) + n.getZ(i) * t);
    w.deleteAttribute('normal');
    return w;
  };

  const part = (mat: MatKey, bone: BoneKey, g: THREE.BufferGeometry, outline = 0): void => {
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    }
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const n = (g.getAttribute('position') as THREE.BufferAttribute).count;
      g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (outline > 0) {
      const h = makeHull(g, outline);
      addSkin(h, boneIndex[bone]);
      hulls.push(h);
    }
    addSkin(g, boneIndex[bone]);
    buckets[mat].push(g);
  };

  const HCv = new THREE.Vector3(HC[0], HC[1], HC[2]);

  // ===== KEPALA =====
  {
    const head = new THREE.SphereGeometry(R, 32, 24);
    deformHead(head);
    xf(head, HC);
    part('skin', 'head', head, 0.0034);

    // tambalan wajah: titik grid identik dengan kepala, radius +0.3%
    const dphi = (Math.PI * 2) / 32;
    const dth = Math.PI / 24;
    const patch = new THREE.SphereGeometry(R * 1.003, 10, 19, 3 * dphi, 10 * dphi, 5 * dth, 19 * dth);
    deformHead(patch);
    projectFaceUV(patch);
    xf(patch, HC);
    part('face', 'head', patch, 0);

    part('skin', 'head', xf(new THREE.CylinderGeometry(0.034, 0.04, 0.1, 12), [0, 1.095, 0.006]), 0);
  }

  // ===== RAMBUT =====
  {
    // tutup kepala
    const crown = new THREE.SphereGeometry(R * 1.045, 28, 12, 0, Math.PI * 2, 0, 1.2);
    xf(crown, HC, [0, 0, 0], [0.97, 1.0, 0.95]);
    part('hair', 'head', crown, 0.0032);

    // poni tebal rata alis, 9 helai meruncing
    for (let i = 0; i < 9; i++) {
      const psi = (i - 4) * 0.2;
      const theta = 0.85 - Math.abs(psi) * 0.05;
      const len = 0.085 + (i % 2 ? 0.012 : 0) + Math.abs(psi) * 0.02;
      const center = headPoint(theta, psi, 1.065).add(HCv);
      const dir = headPoint(theta - 0.03, psi, 1.065).sub(headPoint(theta + 0.03, psi, 1.065));
      const g = new THREE.CylinderGeometry(0.0155, 0.009, len, 6, 1);
      g.scale(1, 1, 0.55);
      part('hair', 'head', orient(g, center, dir), 0.0026);
    }

    // dua helai samping membingkai pipi
    for (const s of [-1, 1]) {
      const g = new THREE.ConeGeometry(0.016, 0.17, 8);
      g.rotateX(Math.PI);
      g.scale(0.7, 1, 1.15);
      xf(g, [HC[0] + s * 0.094, HC[1] - 0.06, HC[2] + 0.012], [0, 0, s * 0.05]);
      part('hair', 'head', g, 0.0035);
    }

    // satu helai pendek mencuat di sisi atas kepala (dua ruas agar melengkung)
    {
      const sd = STRAY_SIDE;
      const P = headPoint(0.95, sd * 1.45, 1.03).add(HCv);
      const d1 = new THREE.Vector3(sd * 0.95, 0.30, 0.08).normalize();
      const d2 = new THREE.Vector3(sd * 0.80, 0.55, 0.08).normalize();
      const c1 = P.clone().addScaledVector(d1, 0.034);
      const c2 = P.clone().addScaledVector(d1, 0.066).addScaledVector(d2, 0.02);
      part('hair', 'head', orient(new THREE.ConeGeometry(0.0105, 0.075, 6), c1, d1), 0.0028);
      part('hair', 'head', orient(new THREE.ConeGeometry(0.0075, 0.045, 6), c2, d2), 0.0028);
    }

    // helm rambut belakang sebahu: lathe + ujung berhelai (titik bawah digeser bergantian)
    {
      const raw: Array<[number, number]> = [
        [0.14, -0.19], [0.1405, -0.15], [0.137, -0.09], [0.1325, -0.02], [0.12, 0.04], [0.09, 0.07], [0.06, 0.1], [0.02, 0.128],
      ]; // y naik agar normal menghadap keluar
      const pts = raw.map(([r, y]) => new THREE.Vector2(r, y));
      const seg = 36;
      const g = new THREE.LatheGeometry(pts, seg, 1.082, 4.119);
      const p = g.getAttribute('position') as THREE.BufferAttribute;
      const nP = pts.length;
      for (let i = 0; i <= seg; i++) {
        const k = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
        const jag = (i % 2 === 0 ? 1 : 0.2) * (0.55 + 0.45 * k);
        const i0 = i * nP;
        const i1 = i * nP + 1;
        p.setY(i0, p.getY(i0) - jag * 0.04);
        p.setX(i0, p.getX(i0) * (1 - jag * 0.2));
        p.setZ(i0, p.getZ(i0) * (1 - jag * 0.2));
        p.setY(i1, p.getY(i1) - jag * 0.012);
      }
      g.computeVertexNormals();
      xf(g, HC);
      part('hair', 'hair', g, 0.0034);
    }
  }

  // ===== JAKET =====
  {
    const jp = JY.map((y, i) => new THREE.Vector2(JR[i], y));
    jp.push(new THREE.Vector2(0.001, 0.368));
    const body = new THREE.LatheGeometry(jp, 28);
    xf(body, [0, TORSO_Y, 0], [0, 0, 0], [JX, 1, JZ]);
    part('jacket', 'torso', body, 0.0048);

    // kerah tinggi berdiri dengan lekukan leher di depan
    const collar = new THREE.CylinderGeometry(0.1, 0.09, 0.09, 20, 1, true);
    const cp = collar.getAttribute('position') as THREE.BufferAttribute;
    for (let x = 0; x <= 20; x++) {
      const th = (x / 20) * Math.PI * 2;
      const wrap = Math.min(th, Math.PI * 2 - th);
      cp.setY(x, 0.045 - 0.04 * Math.exp(-Math.pow(wrap / 0.75, 2)));
    }
    xf(collar, [0, TORSO_Y + 0.372, 0.006], [0, 0, 0], [1.05, 1, 0.95]);
    part('jacket', 'torso', collar, 0.0035);

    // plaket ritsleting, dua saku miring, jahitan bawah
    part('trim', 'torso', surfacePatch(0.024, 0.46, 0, 0.11, 0, 0.0018, 1, 10), 0);
    for (const s of [-1, 1]) part('trim', 'torso', surfacePatch(0.011, 0.1, s * 0.085, -0.05, s * 0.52, 0.0018, 1, 6), 0);
    const rr = jacketR(-0.105) + 0.0016;
    const stitch = new THREE.LatheGeometry([new THREE.Vector2(rr, -0.112), new THREE.Vector2(rr, -0.103)], 28);
    xf(stitch, [0, TORSO_Y, 0], [0, 0, 0], [JX, 1, JZ]);
    part('trim', 'torso', stitch, 0);

    // tali serut tipis
    part('cord', 'cord', xf(new THREE.CylinderGeometry(0.0035, 0.003, 0.1, 6), [0.012, 0.495, 0.168]), 0);
    part('cord', 'cord', xf(new THREE.SphereGeometry(0.0075, 8, 6), [0.012, 0.443, 0.168]), 0);
  }

  // ===== LENGAN =====
  for (const s of [1, -1]) {
    const sh: BoneKey = s > 0 ? 'shL' : 'shR';
    const el: BoneKey = s > 0 ? 'elL' : 'elR';
    const X = s * 0.125;
    part('jacket', sh, xf(new THREE.SphereGeometry(0.04, 14, 10), [X, 0.975, 0]), 0.004);
    part('jacket', sh, xf(new THREE.CylinderGeometry(0.036, 0.049, 0.19, 14), [X, 0.89, 0]), 0.0042);
    part('jacket', el, xf(new THREE.CylinderGeometry(0.05, 0.052, 0.08, 14), [X, 0.755, 0]), 0.0042);
    for (const y of [0.775, 0.745]) {
      part('trim', el, xf(new THREE.TorusGeometry(0.0505, 0.005, 6, 16), [X, y, 0], [Math.PI / 2, 0, 0]), 0); // kerutan siku
    }
    part('trim', el, xf(new THREE.TorusGeometry(0.05, 0.017, 8, 18), [X, 0.712, 0], [Math.PI / 2, 0, 0]), 0.003); // ujung tergulung tebal
    part('skin', el, xf(new THREE.CylinderGeometry(0.027, 0.021, 0.1, 10), [X, 0.67, 0]), 0.0032); // lengan bawah pucat
    part('skin', el, xf(new THREE.SphereGeometry(0.026, 12, 10), [X, 0.58, 0.004], [0, 0, 0], [0.85, 1.4, 0.7]), 0.003); // telapak
    part('skin', el, xf(new THREE.SphereGeometry(0.011, 8, 6), [X - s * 0.018, 0.585, 0.014]), 0.0025); // ibu jari
  }

  // ===== KAKI =====
  for (const s of [1, -1]) {
    const hp: BoneKey = s > 0 ? 'hipL' : 'hipR';
    const kn: BoneKey = s > 0 ? 'kneeL' : 'kneeR';
    const ak: BoneKey = s > 0 ? 'ankL' : 'ankR';
    const X = s * 0.064;
    part('pants', hp, xf(new THREE.CylinderGeometry(0.055, 0.045, 0.27, 14), [X, 0.505, 0]), 0.0042);
    part('pants', kn, xf(new THREE.SphereGeometry(0.045, 12, 10), [X, 0.375, 0]), 0);
    part('pants', kn, xf(new THREE.CylinderGeometry(0.044, 0.041, 0.2, 14), [X, 0.275, 0]), 0.0035);
    part('pants', kn, xf(new THREE.TorusGeometry(0.047, 0.009, 8, 16), [X, 0.222, 0], [Math.PI / 2, 0, 0]), 0); // celana berkerut di atas bot
    part('boot', kn, xf(new THREE.CylinderGeometry(0.05, 0.046, 0.16, 16), [X, 0.125, 0]), 0.0042);
    part('sole', kn, xf(new THREE.TorusGeometry(0.0505, 0.0065, 8, 18), [X, 0.205, 0], [Math.PI / 2, 0, 0]), 0); // bibir atas bot
    part('boot', ak, xf(new THREE.SphereGeometry(0.047, 12, 10), [X, 0.047, 0]), 0.0035);
    const foot = new THREE.CapsuleGeometry(0.04, 0.085, 6, 12);
    foot.rotateX(Math.PI / 2);
    part('boot', ak, xf(foot, [X, 0.056, 0.035], [0, 0, 0], [1.05, 0.9, 1]), 0.0042);
    part('sole', ak, xf(new THREE.BoxGeometry(0.09, 0.022, 0.17), [X, 0.011, 0.035]), 0.003);
  }

  // --- material ---
  const gradientMap = track(createTwoToneGradient());
  const faceMap = track(createFaceTexture());
  const toon = (color: number, extra: THREE.MeshToonMaterialParameters = {}): THREE.MeshToonMaterial =>
    track(new THREE.MeshToonMaterial({ color, gradientMap, ...extra }));
  const mats: Record<MatKey, THREE.Material> = {
    skin: toon(C.skin),
    face: track(new THREE.MeshToonMaterial({ map: faceMap, gradientMap, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })),
    hair: toon(C.hair, { side: THREE.DoubleSide }),
    jacket: toon(C.jacket, { side: THREE.DoubleSide }),
    trim: toon(C.trim),
    pants: toon(C.pants),
    boot: toon(C.boot),
    sole: toon(C.sole),
    cord: toon(C.cord),
  };
  const outlineMat = track(new THREE.MeshBasicMaterial({ color: C.outline, side: THREE.BackSide }));

  // --- mesh berkulit (satu per material + satu outline) ---
  const meshes: THREE.SkinnedMesh[] = [];
  const box = new THREE.Box3();
  const matBounds = {} as Record<MatKey, { minY: number; maxY: number }>;
  const build = (geos: THREE.BufferGeometry[], mat: THREE.Material, cast: boolean, measure: boolean, key?: MatKey): void => {
    if (geos.length === 0) return;
    const merged = mergeGeometries(geos, false);
    if (!merged) throw new Error('girlCharacter: mergeGeometries gagal (atribut tidak seragam)');
    track(merged);
    for (const g of geos) g.dispose();
    const mesh = new THREE.SkinnedMesh(merged, mat);
    mesh.frustumCulled = false;
    mesh.castShadow = cast;
    root.add(mesh);
    meshes.push(mesh);
    if (measure) {
      merged.computeBoundingBox();
      box.union(merged.boundingBox!);
      if (key) {
        matBounds[key] = {
          minY: merged.boundingBox!.min.y,
          maxY: merged.boundingBox!.max.y,
        };
      }
    }
  };
  (Object.keys(buckets) as MatKey[]).forEach((k) => build(buckets[k], mats[k], true, true, k));
  build(hulls, outlineMat, false, false);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones);
  track(skeleton);
  for (const m of meshes) m.bind(skeleton, m.matrixWorld);
  const height = box.max.y - box.min.y;

  // --- animasi ---
  const pose = Object.fromEntries(POSE_KEYS.map((k) => [k, 0])) as Pose;
  const springs = Object.fromEntries(POSE_KEYS.map((k) => [k, new Spring()])) as Record<PoseKey, Spring>;
  writePose(pose, 'idle', 0, 0);
  for (const k of POSE_KEYS) springs[k].x = pose[k];
  let t = 0;
  let phase = 0;

  const apply = (): void => {
    const g = (k: PoseKey): number => springs[k].x;
    byKey.torso.rotation.set(g('torsoX'), g('torsoY'), g('torsoZ'));
    byKey.head.rotation.set(g('headX'), g('headY'), 0);
    byKey.hair.rotation.x = g('hairX');
    byKey.cord.rotation.x = g('cordX');
    byKey.shL.rotation.set(g('shLx'), 0, g('shLz'));
    byKey.shR.rotation.set(g('shRx'), 0, g('shRz'));
    byKey.elL.rotation.x = g('elLx');
    byKey.elR.rotation.x = g('elRx');

    const aL = g('hipLx');
    const aR = g('hipRx');
    const kL = g('kneeLx');
    const kR = g('kneeRx');
    const gait = g('gait');
    byKey.hipL.rotation.x = aL;
    byKey.hipR.rotation.x = aR;
    byKey.kneeL.rotation.x = kL;
    byKey.kneeR.rotation.x = kR;
    // telapak sepatu dijaga rata terhadap lantai; ujung kaki turun sedikit saat kaki terayun
    byKey.ankL.rotation.x = -(aL + kL) + 0.3 * Math.max(0, kL - 0.35) * gait;
    byKey.ankR.rotation.x = -(aR + kR) + 0.3 * Math.max(0, kR - 0.35) * gait;

    // tinggi pinggul dihitung dari kaki terpanjang agar sol selalu menyentuh y = 0
    const ext = (a: number, k: number): number => L1 * Math.cos(a) + L2 * Math.cos(a + k);
    const split = Math.min(1, Math.abs(aL - aR) / 1.24);
    byKey.hips.position.y = GROUND_OFFSET + Math.max(ext(aL, kL), ext(aR, kR)) + g('air') * split * split + g('hipsDy');
  };
  apply();

  function update(dt: number, state: GirlAnimState, speedRatio = 1): void {
    const d = Math.min(Math.max(dt, 0), 0.05);
    t += d;
    const rate = state === 'walk' ? 8.0 : state === 'run' ? 11.3 : 0;
    phase = (phase + d * rate * Math.max(0.2, speedRatio)) % (Math.PI * 2);
    writePose(pose, state, t, phase);
    for (const k of POSE_KEYS) springs[k].step(pose[k], OMEGA[k], ZETA[k], d);
    apply();
  }

  function dispose(): void {
    root.removeFromParent();
    for (const m of meshes) root.remove(m);
    for (const item of disposables) item.dispose();
    disposables.length = 0;
    meshes.length = 0;
  }

  console.log('[girlCharacter height diagnosis]', {
    height: Number(height.toFixed(4)),
    minY: Number(box.min.y.toFixed(4)),
    maxY: Number(box.max.y.toFixed(4)),
    matBounds: Object.fromEntries(
      Object.entries(matBounds).map(([k, b]) => [
        k,
        { minY: Number(b.minY.toFixed(4)), maxY: Number(b.maxY.toFixed(4)) },
      ]),
    ),
  });

  return { root, joints, height, drawCalls: meshes.length, update, dispose };
}
