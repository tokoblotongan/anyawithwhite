import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { ANYA } from '../character3d/anyaSpec';
import { createOutline } from '../character3d/outline';
import { weld, outlineNormals } from '../character3d/weldSmooth';
import type { MeshData } from '../character3d/surfaceNets';

export interface ObjBBox {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
}

export interface ObjMetrics {
  loaded: boolean;
  error: string | null;
  buildMs: number;
  rawVertexCount: number;
  vertexCount: number;
  triCount: number;
  drawCalls: number;
  componentCount: number;
  vtCount: number;
  vnCount: number;
  groups: string[];
  mtllibs: string[];
  hasUv: boolean;
  hasNormalsAttr: boolean;
  scaleFactor: number;
  rawBounds: ObjBBox | null;
  normalizedBounds: ObjBBox | null;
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

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

function buildComponentColors(m: MeshData): { colors: Float32Array; componentCount: number } {
  const nVerts = m.positions.length / 3;
  const parent = new Int32Array(nVerts);
  for (let i = 0; i < nVerts; i++) parent[i] = i;
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) { const nx = parent[x]; parent[x] = r; x = nx; }
    return r;
  };
  const unite = (a: number, b: number): void => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };
  for (let i = 0; i < m.indices.length; i += 3) {
    unite(m.indices[i], m.indices[i + 1]);
    unite(m.indices[i + 1], m.indices[i + 2]);
  }
  const triCounts = new Map<number, number>();
  for (let i = 0; i < m.indices.length; i += 3) {
    const r = find(m.indices[i]);
    triCounts.set(r, (triCounts.get(r) ?? 0) + 1);
  }
  const ranked = Array.from(triCounts.entries()).sort((a, b) => b[1] - a[1]);
  const rankMap = new Map<number, number>();
  ranked.forEach(([root], idx) => rankMap.set(root, idx));

  const gray = new THREE.Color(0xb8b8b8);
  const palette: THREE.Color[] = [];
  for (let i = 0; i < 12; i++) {
    const [r, g, b] = hsvToRgb(i / 12, 0.78, 0.92);
    palette.push(new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace));
  }

  const colors = new Float32Array(nVerts * 3);
  for (let v = 0; v < nVerts; v++) {
    const rank = rankMap.get(find(v));
    const col = rank !== undefined && rank < 12 ? palette[rank] : gray;
    colors[v * 3] = col.r;
    colors[v * 3 + 1] = col.g;
    colors[v * 3 + 2] = col.b;
  }
  return { colors, componentCount: ranked.length };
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
  const parsed = new OBJLoader().parse(text);
  parsed.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(parsed);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);
  const scaleFactor = rawSize.y > 0 ? ANYA.height / rawSize.y : 1;

  const meshes: THREE.Mesh[] = [];
  const outlines: THREE.Mesh[] = [];
  let rawVertexCount = 0;
  let vertexCount = 0;
  let triCount = 0;
  let componentCount = 0;
  let hasUv = false;
  let hasNormalsAttr = false;

  parsed.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const rawGeo = obj.geometry as THREE.BufferGeometry;
    const pos = rawGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!pos) return;

    if (rawGeo.getAttribute('uv')) hasUv = true;
    if (directives.vnCount > 0 && rawGeo.getAttribute('normal')) hasNormalsAttr = true;

    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(
        i,
        (pos.getX(i) - rawCenter.x) * scaleFactor,
        (pos.getY(i) - rawBox.min.y) * scaleFactor,
        (pos.getZ(i) - rawCenter.z) * scaleFactor
      );
    }
    pos.needsUpdate = true;
    if (!rawGeo.getAttribute('normal') || directives.vnCount === 0) {
      rawGeo.computeVertexNormals();
    }

    const welded = weld(geometryToMeshData(rawGeo), 1e-5);
    const smoothN = outlineNormals(welded);
    const { colors, componentCount: comps } = buildComponentColors(welded);

    const weldedGeo = new THREE.BufferGeometry();
    weldedGeo.setAttribute('position', new THREE.BufferAttribute(welded.positions, 3));
    weldedGeo.setAttribute('normal', new THREE.BufferAttribute(smoothN, 3));
    weldedGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    weldedGeo.setIndex(new THREE.BufferAttribute(welded.indices, 1));
    weldedGeo.computeBoundingBox();
    weldedGeo.computeBoundingSphere();
    rawGeo.dispose();

    const mesh = new THREE.Mesh(weldedGeo, material);
    mesh.name = obj.name ? `obj_${obj.name}` : 'obj_mesh';
    meshes.push(mesh);

    const outline = createOutline(welded, smoothN, ANYA.outline.body, ANYA.palette.outline);
    outline.name = `${mesh.name}_outline`;
    outlines.push(outline);

    rawVertexCount += pos.count;
    vertexCount += welded.positions.length / 3;
    triCount += welded.indices.length / 3;
    componentCount += comps;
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
      rawVertexCount,
      vertexCount,
      triCount,
      drawCalls: meshes.length + outlines.length,
      componentCount,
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
