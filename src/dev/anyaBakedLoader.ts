import * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import { createToonMaterial } from '../character3d/toonMaterial';
import { createOutline } from '../character3d/outline';
import type { MeshData } from '../character3d/surfaceNets';

export interface BakedSectionMeta {
  byteOffset: number;
  byteLength: number;
}

export interface BakedMeshMeta {
  version: number;
  vertexCount: number;
  indexCount: number;
  triangleCount: number;
  boundingBox: { min: [number, number, number]; max: [number, number, number] };
  quantization: {
    positions: string;
    normals: string;
    indices: string;
    colors: string;
    skinJoints: string;
    skinWeights: string;
  };
  order: string[];
  sections: {
    positions: BakedSectionMeta;
    normals: BakedSectionMeta;
    indices: BakedSectionMeta;
    colors: BakedSectionMeta | null;
    skin: { joints: BakedSectionMeta; weights: BakedSectionMeta } | null;
  };
  optionalParts: { colors: boolean; skin: boolean };
  binByteLength: number;
}

export interface BakedMetrics {
  loaded: boolean;
  error: string | null;
  vertexCount: number;
  triCount: number;
  totalBytes: number;
  loadMs: number;
}

export interface BakedRig {
  group: THREE.Group;
  getMetrics: () => BakedMetrics;
  setVisible: (visible: boolean) => void;
  setOutlineVisible: (visible: boolean) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  dispose: () => void;
}

export function decodeBakedMesh(meta: BakedMeshMeta, buffer: ArrayBuffer): {
  geometry: THREE.BufferGeometry;
  meshData: MeshData;
} {
  const vCount = meta.vertexCount;
  const iCount = meta.indexCount;
  const { min, max } = meta.boundingBox;
  const range: [number, number, number] = [
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2],
  ];

  const qPos = new Int16Array(buffer, meta.sections.positions.byteOffset, vCount * 3);
  const positions = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const o = i * 3;
    positions[o] = min[0] + ((qPos[o] + 32767) / 65534) * range[0];
    positions[o + 1] = min[1] + ((qPos[o + 1] + 32767) / 65534) * range[1];
    positions[o + 2] = min[2] + ((qPos[o + 2] + 32767) / 65534) * range[2];
  }

  const qNrm = new Int8Array(buffer, meta.sections.normals.byteOffset, vCount * 3);
  const normals = new Float32Array(vCount * 3);
  for (let i = 0; i < vCount; i++) {
    const o = i * 3;
    const nx = qNrm[o], ny = qNrm[o + 1], nz = qNrm[o + 2];
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-6) {
      normals[o] = nx / len;
      normals[o + 1] = ny / len;
      normals[o + 2] = nz / len;
    } else {
      normals[o + 1] = 1;
    }
  }

  const qIdx = new Uint16Array(buffer, meta.sections.indices.byteOffset, iCount);
  const indices = new Uint32Array(qIdx);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  if (meta.optionalParts?.colors && meta.sections.colors) {
    const cArr = new Uint8Array(buffer, meta.sections.colors.byteOffset, vCount * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(cArr, 3, true));
  }
  if (meta.optionalParts?.skin && meta.sections.skin) {
    const jArr = new Uint8Array(buffer, meta.sections.skin.joints.byteOffset, vCount * 4);
    const wArr = new Uint8Array(buffer, meta.sections.skin.weights.byteOffset, vCount * 4);
    geometry.setAttribute('skinIndex', new THREE.BufferAttribute(jArr, 4));
    geometry.setAttribute('skinWeight', new THREE.BufferAttribute(wArr, 4, true));
  }

  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  return { geometry, meshData: { positions, normals, indices } };
}

export async function loadBakedAnya(baseUrl = '/anya'): Promise<{
  geometry: THREE.BufferGeometry;
  meshData: MeshData;
  meta: BakedMeshMeta;
  totalBytes: number;
  loadMs: number;
}> {
  const t0 = performance.now();
  const [jsonRes, binRes] = await Promise.all([
    fetch(`${baseUrl}/anya.mesh.json`),
    fetch(`${baseUrl}/anya.mesh.bin`),
  ]);
  if (!jsonRes.ok) throw new Error(`HTTP ${jsonRes.status} (${baseUrl}/anya.mesh.json)`);
  if (!binRes.ok) throw new Error(`HTTP ${binRes.status} (${baseUrl}/anya.mesh.bin)`);

  const [jsonText, binBuf] = await Promise.all([jsonRes.text(), binRes.arrayBuffer()]);
  const meta = JSON.parse(jsonText) as BakedMeshMeta;
  const { geometry, meshData } = decodeBakedMesh(meta, binBuf);
  const loadMs = performance.now() - t0;
  const jsonBytes = new TextEncoder().encode(jsonText).byteLength;
  return {
    geometry,
    meshData,
    meta,
    totalBytes: jsonBytes + binBuf.byteLength,
    loadMs,
  };
}

export function createBakedRig(parent: THREE.Object3D, baseUrl = '/anya'): BakedRig {
  const group = new THREE.Group();
  group.name = 'anyaBaked';
  group.visible = false;
  parent.add(group);

  const matWithRim = createToonMaterial({ color: 0xb8b8b8, rim: {} });
  const matNoRim = createToonMaterial({ color: 0xb8b8b8 });
  const normalMat = new THREE.MeshNormalMaterial();

  let rimEnabled = true;
  let debugNormalsEnabled = false;
  let outlineVisible = true;
  let disposed = false;
  let mesh: THREE.Mesh | null = null;
  let outline: THREE.Mesh | null = null;

  let metrics: BakedMetrics = {
    loaded: false,
    error: null,
    vertexCount: 0,
    triCount: 0,
    totalBytes: 0,
    loadMs: 0,
  };

  const resolveMat = (): THREE.Material =>
    debugNormalsEnabled ? normalMat : rimEnabled ? matWithRim : matNoRim;

  loadBakedAnya(baseUrl)
    .then((res) => {
      if (disposed) {
        res.geometry.dispose();
        return;
      }
      mesh = new THREE.Mesh(res.geometry, resolveMat());
      mesh.name = 'anyaBakedMesh';
      group.add(mesh);

      outline = createOutline(
        res.meshData,
        res.meshData.normals,
        ANYA.outline.body,
        ANYA.palette.outline
      );
      outline.name = 'anyaBakedOutline';
      outline.visible = outlineVisible;
      group.add(outline);

      metrics = {
        loaded: true,
        error: null,
        vertexCount: res.meta.vertexCount,
        triCount: res.meta.triangleCount,
        totalBytes: res.totalBytes,
        loadMs: res.loadMs,
      };
      console.log('[anyaBakedLoader]', metrics);
    })
    .catch((err: unknown) => {
      if (disposed) return;
      metrics.error = err instanceof Error ? err.message : String(err);
      console.error('[anyaBakedLoader] gagal memuat:', metrics.error);
    });

  return {
    group,
    getMetrics: () => metrics,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setOutlineVisible: (visible: boolean) => {
      outlineVisible = visible;
      if (outline) outline.visible = visible;
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      rimEnabled = rim;
      debugNormalsEnabled = debugNormals;
      if (mesh) mesh.material = resolveMat();
    },
    dispose: () => {
      disposed = true;
      if (mesh) {
        group.remove(mesh);
        mesh.geometry.dispose();
        mesh = null;
      }
      if (outline) {
        group.remove(outline);
        outline.geometry.dispose();
        (outline.material as THREE.Material).dispose();
        outline = null;
      }
      matWithRim.gradientMap?.dispose();
      matNoRim.gradientMap?.dispose();
      matWithRim.dispose();
      matNoRim.dispose();
      normalMat.dispose();
      parent.remove(group);
    },
  };
}
