import * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import { buildBodyParts } from '../character3d/bodyMesh';
import { createToonMaterial } from '../character3d/toonMaterial';
import { createOutline } from '../character3d/outline';
import type { MeshData } from '../character3d/surfaceNets';

export interface BodyMetrics {
  buildMs: number;
  vertexCount: number;
  triCount: number;
  cellScale: number;
}

export interface BodyRig {
  group: THREE.Group;
  getMetrics: () => BodyMetrics;
  rebuild: (cellScale: number) => void;
  setVisible: (visible: boolean) => void;
  setOutlineVisible: (visible: boolean) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  dispose: () => void;
}

interface PartMaterials {
  withRim: THREE.MeshToonMaterial;
  noRim: THREE.MeshToonMaterial;
}

function makeBufferGeometry(data: MeshData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function createBodyRig(
  parent: THREE.Object3D,
  initialCellScale = 1.5
): BodyRig {
  const group = new THREE.Group();
  group.name = 'anyaBody';
  parent.add(group);

  const normalMat = new THREE.MeshNormalMaterial();
  const matCache = new Map<string, PartMaterials>();
  const partMeshes: Array<{ name: string; mesh: THREE.Mesh }> = [];
  let outlineMesh: THREE.Mesh | null = null;

  let outlineVisible = true;
  let rimEnabled = true;
  let debugNormalsEnabled = false;
  let metrics: BodyMetrics = {
    buildMs: 0,
    vertexCount: 0,
    triCount: 0,
    cellScale: initialCellScale,
  };

  const getPartMaterials = (
    name: string,
    color: number,
    shadow: number
  ): PartMaterials => {
    const existing = matCache.get(name);
    if (existing) return existing;
    const created: PartMaterials = {
      withRim: createToonMaterial({ color, shadow, rim: {} }),
      noRim: createToonMaterial({ color, shadow }),
    };
    matCache.set(name, created);
    return created;
  };

  const resolveMaterial = (mats: PartMaterials): THREE.Material =>
    debugNormalsEnabled ? normalMat : rimEnabled ? mats.withRim : mats.noRim;

  const clearMeshes = (): void => {
    for (const item of partMeshes) {
      group.remove(item.mesh);
      item.mesh.geometry.dispose();
    }
    partMeshes.length = 0;

    if (outlineMesh) {
      group.remove(outlineMesh);
      outlineMesh.geometry.dispose();
      (outlineMesh.material as THREE.Material).dispose();
      outlineMesh = null;
    }
  };

  const rebuild = (cellScale: number): void => {
    clearMeshes();

    const t0 = performance.now();
    const built = buildBodyParts({ cellScale });
    const buildMs = performance.now() - t0;

    let vertexCount = 0;
    let triCount = 0;

    for (const part of built.parts) {
      const geo = makeBufferGeometry(part.data);
      const mats = getPartMaterials(part.name, part.color, part.shadow);
      const mesh = new THREE.Mesh(geo, resolveMaterial(mats));
      mesh.name = `anyaBody_${part.name}`;
      group.add(mesh);
      partMeshes.push({ name: part.name, mesh });

      vertexCount += part.data.positions.length / 3;
      triCount += part.data.indices.length / 3;
    }

    outlineMesh = createOutline(
      built.outlineData,
      built.outlineNormals,
      ANYA.outline.body,
      ANYA.palette.outline
    );
    outlineMesh.name = 'anyaBodyOutline';
    outlineMesh.visible = outlineVisible;
    group.add(outlineMesh);

    metrics = { buildMs, vertexCount, triCount, cellScale };
  };

  rebuild(initialCellScale);

  return {
    group,
    getMetrics: () => metrics,
    rebuild,
    setVisible: (visible: boolean) => {
      group.visible = visible;
    },
    setOutlineVisible: (visible: boolean) => {
      outlineVisible = visible;
      if (outlineMesh) outlineMesh.visible = visible;
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      rimEnabled = rim;
      debugNormalsEnabled = debugNormals;
      for (const item of partMeshes) {
        const mats = matCache.get(item.name);
        if (mats) item.mesh.material = resolveMaterial(mats);
      }
    },
    dispose: () => {
      clearMeshes();
      for (const mats of matCache.values()) {
        mats.withRim.gradientMap?.dispose();
        mats.noRim.gradientMap?.dispose();
        mats.withRim.dispose();
        mats.noRim.dispose();
      }
      matCache.clear();
      normalMat.dispose();
      parent.remove(group);
    },
  };
}
