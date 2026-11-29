import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ANYA } from '../character3d/anyaSpec';
import { createToonMaterial } from '../character3d/toonMaterial';
import { createOutline } from '../character3d/outline';
import { weld, outlineNormals } from '../character3d/weldSmooth';
import type { MeshData } from '../character3d/surfaceNets';

export interface ObjBBox { min: [number, number, number]; max: [number, number, number]; size: [number, number, number]; }
export interface ObjMetrics {
  loaded: boolean; error: string | null; buildMs: number;
  vertexCount: number; weldedVertexCount: number; triCount: number; drawCalls: number;
  vtCount: number; vnCount: number; groups: string[]; mtllibs: string[];
  hasUv: boolean; hasNormalsAttr: boolean; scaleFactor: number;
  rawBounds: ObjBBox | null; normalizedBounds: ObjBBox | null;
}
export interface ObjRig {
  group: THREE.Group;
  getMetrics: () => ObjMetrics;
  setVisible: (visible: boolean) => void;
  setOutlineVisible: (visible: boolean) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  dispose: () => void;
}

function boxToObjBBox(box: THREE.Box3): ObjBBox {
  const size = new THREE.Vector3();
  box.getSize(size);
  return {
    min: [box.min.x, box.min.y, box.min.z],
    max: [box.max.x, box.max.y, box.max.z],
    size: [size.x, size.y, size.z],
  };
}

function scanObjDirectives(text: string): {
  vtCount: number;
  vnCount: number;
  groups: string[];
  mtllibs: string[];
} {
  let vtCount = 0;
  let vnCount = 0;
  const groups: string[] = [];
  const mtllibs: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    if (line.startsWith('vt ')) vtCount++;
    else if (line.startsWith('vn ')) vnCount++;
    else if (line.startsWith('o ') || line.startsWith('g ')) groups.push(line);
    else if (line.startsWith('mtllib ')) mtllibs.push(line.slice(7).trim());
  }
  return { vtCount, vnCount, groups, mtllibs };
}

function geometryToMeshData(geo: THREE.BufferGeometry): MeshData {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrm = geo.getAttribute('normal') as THREE.BufferAttribute;
  let indices: Uint32Array;
  if (geo.index) {
    const arr = geo.index.array;
    indices = arr instanceof Uint32Array ? new Uint32Array(arr) : Uint32Array.from(arr);
  } else {
    indices = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) indices[i] = i;
  }
  return {
    positions: new Float32Array(pos.array as Float32Array),
    normals: new Float32Array(nrm.array as Float32Array),
    indices,
  };
}

export function buildObjPartsFromText(
  text: string,
  material: THREE.Material
): {
  meshes: THREE.Mesh[];
  outlines: THREE.Mesh[];
  metrics: ObjMetrics;
} {
  const t0 = performance.now();
  const directives = scanObjDirectives(text);
  const loader = new OBJLoader();
  const parsed = loader.parse(text);
  parsed.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(parsed);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);
  const scaleFactor = rawSize.y > 0 ? ANYA.height / rawSize.y : 1;

  const meshes: THREE.Mesh[] = [];
  const outlines: THREE.Mesh[] = [];
  let vertexCount = 0;
  let weldedVertexCount = 0;
  let triCount = 0;
  let hasUv = false;
  let hasNormalsAttr = false;

  parsed.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = obj.geometry as THREE.BufferGeometry;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;

    if (geo.getAttribute('uv')) hasUv = true;
    if (directives.vnCount > 0 && geo.getAttribute('normal')) hasNormalsAttr = true;

    for (let i = 0; i < pos.count; i++) {
      const x = (pos.getX(i) - rawCenter.x) * scaleFactor;
      const y = (pos.getY(i) - rawBox.min.y) * scaleFactor;
      const z = (pos.getZ(i) - rawCenter.z) * scaleFactor;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    if (!geo.getAttribute('normal') || directives.vnCount === 0) {
      geo.computeVertexNormals();
    }
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    const mesh = new THREE.Mesh(geo, material);
    mesh.name = obj.name ? `obj_${obj.name}` : 'obj_mesh';
    meshes.push(mesh);

    const meshData = geometryToMeshData(geo);
    const welded = weld(meshData, 1e-5);
    const smoothN = outlineNormals(welded);
    const outline = createOutline(welded, smoothN, ANYA.outline.body, ANYA.palette.outline);
    outline.name = `${mesh.name}_outline`;
    outlines.push(outline);

    vertexCount += pos.count;
    weldedVertexCount += welded.positions.length / 3;
    triCount += geo.index ? geo.index.count / 3 : pos.count / 3;
  });

  const normBox = new THREE.Box3();
  for (const m of meshes) normBox.expandByObject(m);

  const buildMs = performance.now() - t0;
  const mtllibs = Array.from(
    new Set([...directives.mtllibs, ...((parsed as THREE.Group & { materialLibraries?: string[] }).materialLibraries ?? [])])
  );

  return {
    meshes,
    outlines,
    metrics: {
      loaded: true,
      error: null,
      buildMs,
      vertexCount,
      weldedVertexCount,
      triCount,
      drawCalls: meshes.length + outlines.length,
      vtCount: directives.vtCount,
      vnCount: directives.vnCount,
      groups: directives.groups,
      mtllibs,
      hasUv,
      hasNormalsAttr,
      scaleFactor,
      rawBounds: boxToObjBBox(rawBox),
      normalizedBounds: normBox.isEmpty() ? null : boxToObjBBox(normBox),
    },
  };
}

export function createObjRig(parent: THREE.Object3D, url = '/ref/anya.obj'): ObjRig {
  const group = new THREE.Group();
  group.name = 'anyaObjRef';
  parent.add(group);

  const matWithRim = createToonMaterial({ color: 0xb8b8b8, rim: {} });
  const matNoRim = createToonMaterial({ color: 0xb8b8b8 });
  const normalMat = new THREE.MeshNormalMaterial();

  let rimEnabled = true;
  let debugNormalsEnabled = false;
  let outlineVisible = true;
  let disposed = false;
  let meshes: THREE.Mesh[] = [];
  let outlines: THREE.Mesh[] = [];

  let metrics: ObjMetrics = {
    loaded: false,
    error: null,
    buildMs: 0,
    vertexCount: 0,
    weldedVertexCount: 0,
    triCount: 0,
    drawCalls: 0,
    vtCount: 0,
    vnCount: 0,
    groups: [],
    mtllibs: [],
    hasUv: false,
    hasNormalsAttr: false,
    scaleFactor: 1,
    rawBounds: null,
    normalizedBounds: null,
  };

  const resolveMat = (): THREE.Material =>
    debugNormalsEnabled ? normalMat : rimEnabled ? matWithRim : matNoRim;

  const updateDrawCalls = (): void => {
    if (!metrics.loaded) return;
    metrics.drawCalls = group.visible
      ? meshes.length + (outlineVisible ? outlines.length : 0)
      : 0;
  };

  fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status} (${url})`);
      return res.text();
    })
    .then((text) => {
      if (disposed) return;
      const built = buildObjPartsFromText(text, resolveMat());
      meshes = built.meshes;
      outlines = built.outlines;
      metrics = built.metrics;
      for (const m of meshes) group.add(m);
      for (const o of outlines) {
        o.visible = outlineVisible;
        group.add(o);
      }
      updateDrawCalls();
      console.log('[objRig]', metrics);
    })
    .catch((err: unknown) => {
      if (disposed) return;
      metrics.error = err instanceof Error ? err.message : String(err);
      console.error('[objRig] gagal memuat:', metrics.error);
    });

  return {
    group,
    getMetrics: () => metrics,
    setVisible: (visible: boolean) => {
      group.visible = visible;
      updateDrawCalls();
    },
    setOutlineVisible: (visible: boolean) => {
      outlineVisible = visible;
      for (const o of outlines) o.visible = visible;
      updateDrawCalls();
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      rimEnabled = rim;
      debugNormalsEnabled = debugNormals;
      const mat = resolveMat();
      for (const m of meshes) m.material = mat;
    },
    dispose: () => {
      disposed = true;
      for (const m of meshes) {
        group.remove(m);
        m.geometry.dispose();
      }
      for (const o of outlines) {
        group.remove(o);
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      meshes = [];
      outlines = [];
      matWithRim.gradientMap?.dispose();
      matNoRim.gradientMap?.dispose();
      matWithRim.dispose();
      matNoRim.dispose();
      normalMat.dispose();
      parent.remove(group);
    },
  };
}
