import * as fs from 'fs';
import * as path from 'path';

type Mat4 = number[];
interface BBox { min: [number, number, number]; max: [number, number, number]; size: [number, number, number]; }
interface GltfAccessor { bufferView?: number; byteOffset?: number; componentType: number; count: number; type: string; max?: number[]; }
interface GltfBufferView { byteOffset?: number; byteLength: number; byteStride?: number; }
interface GltfPrimitive { attributes?: Record<string, number>; indices?: number; material?: number; mode?: number; targets?: Array<Record<string, number>>; extras?: { targetNames?: string[] }; }
interface GltfNode { name?: string; children?: number[]; translation?: [number, number, number]; rotation?: [number, number, number, number]; scale?: [number, number, number]; matrix?: number[]; mesh?: number; skin?: number; }
interface GltfJson {
  extensionsUsed?: string[];
  extensionsRequired?: string[];
  scenes?: Array<{ name?: string; nodes?: number[] }>;
  nodes?: GltfNode[];
  meshes?: Array<{ name?: string; primitives?: GltfPrimitive[]; extras?: { targetNames?: string[] } }>;
  materials?: Array<{ name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[] } }>;
  textures?: unknown[];
  skins?: Array<{ name?: string; joints?: number[] }>;
  animations?: Array<{ name?: string; samplers?: Array<{ input: number }> }>;
  accessors?: GltfAccessor[];
  bufferViews?: GltfBufferView[];
}

const COMP_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_COMPS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const MODE_NAMES: Record<number, string> = { 0: 'POINTS', 1: 'LINES', 2: 'LINE_LOOP', 3: 'LINE_STRIP', 4: 'TRIANGLES', 5: 'TRIANGLE_STRIP', 6: 'TRIANGLE_FAN' };

const idMat4 = (): Mat4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mulMat4(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}
function trsMat4(t: [number, number, number], q: [number, number, number, number], s: [number, number, number]): Mat4 {
  const [x, y, z, w] = q;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
const xfPt = (m: Mat4, x: number, y: number, z: number): [number, number, number] => [
  m[0] * x + m[4] * y + m[8] * z + m[12],
  m[1] * x + m[5] * y + m[9] * z + m[13],
  m[2] * x + m[6] * y + m[10] * z + m[14],
];
const mkBounds = (): { min: [number, number, number]; max: [number, number, number] } => ({
  min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity],
});
function addPt(b: { min: [number, number, number]; max: [number, number, number] }, p: [number, number, number]): void {
  for (let i = 0; i < 3; i++) { if (p[i] < b.min[i]) b.min[i] = p[i]; if (p[i] > b.max[i]) b.max[i] = p[i]; }
}
const toBBox = (b: { min: [number, number, number]; max: [number, number, number] }): BBox | null =>
  Number.isFinite(b.min[0]) ? { min: b.min, max: b.max, size: [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]] } : null;

function readAccessor(gltf: GltfJson, bin: Buffer | null, idx: number): number[] {
  const acc = gltf.accessors?.[idx];
  if (!acc || acc.bufferView === undefined || !bin) return [];
  const bv = gltf.bufferViews?.[acc.bufferView];
  if (!bv) return [];
  const nComp = TYPE_COMPS[acc.type] ?? 0;
  const cSz = COMP_BYTES[acc.componentType] ?? 0;
  const stride = bv.byteStride && bv.byteStride > 0 ? bv.byteStride : nComp * cSz;
  const base = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const out: number[] = [];
  for (let i = 0; i < acc.count; i++) {
    const off = base + i * stride;
    for (let c = 0; c < nComp; c++) {
      const p = off + c * cSz;
      if (p + cSz > bin.length) break;
      if (acc.componentType === 5126) out.push(bin.readFloatLE(p));
      else if (acc.componentType === 5121) out.push(bin.readUInt8(p));
      else if (acc.componentType === 5123) out.push(bin.readUInt16LE(p));
      else if (acc.componentType === 5125) out.push(bin.readUInt32LE(p));
      else if (acc.componentType === 5120) out.push(bin.readInt8(p));
      else if (acc.componentType === 5122) out.push(bin.readInt16LE(p));
    }
  }
  return out;
}

const triCount = (mode: number, n: number): number => (mode === 4 ? Math.floor(n / 3) : mode === 5 || mode === 6 ? Math.max(0, n - 2) : 0);

function parseGlb(filePath: string): { gltf: GltfJson; bin: Buffer | null; byteLength: number } {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 12) throw new Error('GLB terlalu pendek (< 12 byte)');
  const magic = buf.readUInt32LE(0), version = buf.readUInt32LE(4), length = buf.readUInt32LE(8);
  if (magic !== 0x46546c67) throw new Error(`Magic GLB tidak valid: 0x${magic.toString(16)}`);
  if (version !== 2) throw new Error(`Versi GLB tidak didukung: ${version}`);
  let off = 12, gltf: GltfJson | null = null, bin: Buffer | null = null;
  while (off + 8 <= Math.min(buf.length, length)) {
    const cLen = buf.readUInt32LE(off), cType = buf.readUInt32LE(off + 4);
    const start = off + 8, end = start + cLen;
    if (end > buf.length) throw new Error('Potongan GLB melampaui panjang berkas');
    if (cType === 0x4e4f534a && !gltf) gltf = JSON.parse(buf.subarray(start, end).toString('utf8')) as GltfJson;
    else if (cType === 0x004e4942 && !bin) bin = buf.subarray(start, end);
    off = end;
  }
  if (!gltf) throw new Error('Potongan JSON GLB tidak ditemukan');
  return { gltf, bin, byteLength: buf.length };
}

function run(): void {
  const root = process.cwd();
  const glbPath = path.join(root, 'public', 'ref', 'anya.glb');
  const refDir = path.join(root, 'public', 'ref');
  if (!fs.existsSync(glbPath)) {
    const refEntries = fs.existsSync(refDir) ? fs.readdirSync(refDir) : [];
    console.log(`Berkas tidak ditemukan: ${path.relative(root, glbPath)}`);
    console.log(`Isi public/ref/: ${refEntries.length ? refEntries.join(', ') : '(kosong)'}`);
    return;
  }

  const { gltf, bin, byteLength } = parseGlb(glbPath);
  const extensionsUsed = gltf.extensionsUsed ?? [];
  const extensionsRequired = gltf.extensionsRequired ?? [];
  const blocked = [...extensionsUsed, ...extensionsRequired].filter(
    (e) => e === 'KHR_draco_mesh_compression' || e === 'EXT_meshopt_compression'
  );
  if (blocked.length > 0) {
    console.log(`GLB dilewati karena ekstensi kompresi: ${Array.from(new Set(blocked)).join(', ')}`);
    return;
  }

  const nodes = gltf.nodes ?? [];
  const worldMats: Mat4[] = nodes.map(() => idMat4());
  const hasParent = new Set<number>();
  nodes.forEach((n) => (n.children ?? []).forEach((c) => hasParent.add(c)));
  const visit = (idx: number, pMat: Mat4): void => {
    const n = nodes[idx];
    if (!n) return;
    const local = n.matrix && n.matrix.length === 16 ? n.matrix : trsMat4(n.translation ?? [0, 0, 0], n.rotation ?? [0, 0, 0, 1], n.scale ?? [1, 1, 1]);
    const w = mulMat4(pMat, local);
    worldMats[idx] = w;
    (n.children ?? []).forEach((c) => visit(c, w));
  };
  nodes.forEach((_, i) => { if (!hasParent.has(i)) visit(i, idMat4()); });

  const nodeTree = nodes.map((n, index) => ({
    index, name: n.name ?? `(node_${index})`, children: n.children ?? [],
    translation: n.translation ?? null, rotation: n.rotation ?? null, scale: n.scale ?? null,
    matrix: n.matrix ?? null, mesh: n.mesh ?? null, skin: n.skin ?? null,
  }));

  const meshNodes = new Map<number, number[]>();
  nodes.forEach((n, ni) => { if (n.mesh !== undefined) meshNodes.set(n.mesh, [...(meshNodes.get(n.mesh) ?? []), ni]); });

  const globalBounds = mkBounds();
  let totalVertices = 0, totalTriangles = 0;
  const primitives: Array<Record<string, unknown>> = [];

  (gltf.meshes ?? []).forEach((mesh, meshIndex) => {
    const instNodes = meshNodes.get(meshIndex) ?? [-1];
    (mesh.primitives ?? []).forEach((prim, primitiveIndex) => {
      const mode = prim.mode ?? 4, attrs = prim.attributes ?? {}, posIdx = attrs.POSITION;
      const vertexCount = posIdx !== undefined ? (gltf.accessors?.[posIdx]?.count ?? 0) : 0;
      const idxCount = prim.indices !== undefined ? (gltf.accessors?.[prim.indices]?.count ?? 0) : vertexCount;
      const triangleCount = triCount(mode, idxCount);
      const posData = posIdx !== undefined ? readAccessor(gltf, bin, posIdx) : [];
      const mat = prim.material !== undefined ? gltf.materials?.[prim.material] : undefined;
      const targetNames = prim.extras?.targetNames ?? mesh.extras?.targetNames ?? [];

      instNodes.forEach((nodeIndex) => {
        const wMat = nodeIndex >= 0 ? worldMats[nodeIndex] : idMat4();
        const pBounds = mkBounds();
        for (let i = 0; i + 2 < posData.length; i += 3) {
          const tp = xfPt(wMat, posData[i], posData[i + 1], posData[i + 2]);
          addPt(pBounds, tp);
          addPt(globalBounds, tp);
        }
        totalVertices += vertexCount;
        totalTriangles += triangleCount;
        primitives.push({
          meshIndex, meshName: mesh.name ?? `(mesh_${meshIndex})`, primitiveIndex,
          nodeIndex: nodeIndex >= 0 ? nodeIndex : null,
          nodeName: nodeIndex >= 0 ? (nodes[nodeIndex]?.name ?? `(node_${nodeIndex})`) : null,
          mode, modeName: MODE_NAMES[mode] ?? `UNKNOWN(${mode})`,
          vertexCount, triangleCount, worldBounds: toBBox(pBounds),
          materialName: mat?.name ?? null,
          baseColorFactor: mat?.pbrMetallicRoughness?.baseColorFactor ?? null,
          attributes: { TEXCOORD_0: attrs.TEXCOORD_0 !== undefined, NORMAL: attrs.NORMAL !== undefined, JOINTS_0: attrs.JOINTS_0 !== undefined, WEIGHTS_0: attrs.WEIGHTS_0 !== undefined },
          morphTargetCount: prim.targets?.length ?? 0, morphTargetNames: targetNames,
        });
      });
    });
  });

  const skins = (gltf.skins ?? []).map((s, index) => ({
    index, name: s.name ?? `(skin_${index})`, jointCount: s.joints?.length ?? 0,
    jointNames: (s.joints ?? []).map((ji) => nodes[ji]?.name ?? `(node_${ji})`),
  }));
  const animations = (gltf.animations ?? []).map((a, index) => {
    let duration = 0;
    (a.samplers ?? []).forEach((sm) => {
      const acc = gltf.accessors?.[sm.input];
      if (acc?.max?.length) duration = Math.max(duration, acc.max[0]);
      else for (const t of readAccessor(gltf, bin, sm.input)) if (t > duration) duration = t;
    });
    return { index, name: a.name ?? `(anim_${index})`, duration };
  });

  const report = {
    file: path.relative(root, glbPath), byteLength, extensionsUsed, extensionsRequired,
    counts: {
      scenes: gltf.scenes?.length ?? 0, nodes: nodes.length, meshes: gltf.meshes?.length ?? 0,
      materials: gltf.materials?.length ?? 0, textures: gltf.textures?.length ?? 0,
      skins: skins.length, animations: animations.length,
    },
    nodeTree, primitives, skins, animations,
    totals: { vertices: totalVertices, triangles: totalTriangles, worldBoundingBox: toBBox(globalBounds) },
  };
  const outDir = path.join(root, 'tools', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'glbInspect.json'), JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

run();
