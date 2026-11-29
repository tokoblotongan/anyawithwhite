import * as THREE from 'three';
import { createToonMaterial } from '../character3d/toonMaterial';
import {
  buildObjPartsFromText,
  type ObjBBox,
  type ObjMetrics,
} from './objMeshBuild';

export type { ObjBBox, ObjMetrics };
export { buildObjPartsFromText };

export interface ObjRig {
  group: THREE.Group;
  getMetrics: () => ObjMetrics;
  setVisible: (visible: boolean) => void;
  setOutlineVisible: (visible: boolean) => void;
  setComponentColors: (enabled: boolean) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  dispose: () => void;
}

export function createObjRig(parent: THREE.Object3D, url = '/ref/anya.obj'): ObjRig {
  const group = new THREE.Group();
  group.name = 'anyaObjRef';
  parent.add(group);

  const matWithRim = createToonMaterial({ color: 0xb8b8b8, rim: {} });
  const matNoRim = createToonMaterial({ color: 0xb8b8b8 });
  const matColorWithRim = createToonMaterial({ color: 0xffffff, rim: {} });
  matColorWithRim.vertexColors = true;
  matColorWithRim.needsUpdate = true;
  const matColorNoRim = createToonMaterial({ color: 0xffffff });
  matColorNoRim.vertexColors = true;
  matColorNoRim.needsUpdate = true;
  const normalMat = new THREE.MeshNormalMaterial();

  let rimEnabled = true;
  let debugNormalsEnabled = false;
  let componentColorsEnabled = false;
  let outlineVisible = true;
  let disposed = false;
  let meshes: THREE.Mesh[] = [];
  let outlines: THREE.Mesh[] = [];

  let metrics: ObjMetrics = {
    loaded: false,
    error: null,
    buildMs: 0,
    rawVertexCount: 0,
    vertexCount: 0,
    triCount: 0,
    drawCalls: 0,
    componentCount: 0,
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

  const resolveMat = (): THREE.Material => {
    if (debugNormalsEnabled) return normalMat;
    if (componentColorsEnabled) return rimEnabled ? matColorWithRim : matColorNoRim;
    return rimEnabled ? matWithRim : matNoRim;
  };

  const applyMaterial = (): void => {
    const mat = resolveMat();
    for (const m of meshes) m.material = mat;
  };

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
    setComponentColors: (enabled: boolean) => {
      componentColorsEnabled = enabled;
      applyMaterial();
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      rimEnabled = rim;
      debugNormalsEnabled = debugNormals;
      applyMaterial();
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
      for (const mat of [matWithRim, matNoRim, matColorWithRim, matColorNoRim]) {
        mat.gradientMap?.dispose();
        mat.dispose();
      }
      normalMat.dispose();
      parent.remove(group);
    },
  };
}
