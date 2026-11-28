import * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import { createToonMaterial } from '../character3d/toonMaterial';
import { createOutline } from '../character3d/outline';
import { weld, outlineNormals } from '../character3d/weldSmooth';
import type { MeshData } from '../character3d/surfaceNets';

export interface PlaceholderPart {
  group: THREE.Group;
  mesh: THREE.Mesh;
  outlineMesh: THREE.Mesh;
  setRim: (enabled: boolean) => void;
  setOutlineVisible: (visible: boolean) => void;
  dispose: () => void;
}

function geometryToMeshData(geo: THREE.BufferGeometry): MeshData {
  const pos = geo.getAttribute('position').array as Float32Array;
  const nrm = geo.getAttribute('normal').array as Float32Array;
  const rawIdx = geo.index ? geo.index.array : [];
  const indices = rawIdx instanceof Uint32Array ? rawIdx : Uint32Array.from(rawIdx);
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nrm),
    indices,
  };
}

/**
 * SEMENTARA: silinder berongga merah untuk menguji celah dagu terhadap batas kolar.
 * Akan diganti oleh geometri jaket penuh pada fase berikutnya.
 */
export function createCollarPlaceholder(): PlaceholderPart {
  const outerR = 0.065;
  const innerR = 0.055;
  const height = 0.05;
  const topY = ANYA.y.collarTop;
  const botY = topY - height;

  const profile = [
    new THREE.Vector2(innerR, botY),
    new THREE.Vector2(outerR, botY),
    new THREE.Vector2(outerR, topY),
    new THREE.Vector2(innerR, topY),
    new THREE.Vector2(innerR, botY),
  ];

  const geo = new THREE.LatheGeometry(profile, 48);
  geo.computeVertexNormals();

  const matNoRim = createToonMaterial({
    color: ANYA.palette.jacket,
    shadow: ANYA.palette.jacketShadow,
  });
  const matWithRim = createToonMaterial({
    color: ANYA.palette.jacket,
    shadow: ANYA.palette.jacketShadow,
    rim: {},
  });

  const mesh = new THREE.Mesh(geo, matWithRim);
  mesh.name = 'tempCollar';

  const welded = weld(geometryToMeshData(geo), 1e-5);
  const smoothN = outlineNormals(welded);
  const outlineMesh = createOutline(
    welded,
    smoothN,
    ANYA.outline.body,
    ANYA.palette.outline
  );
  outlineMesh.name = 'tempCollarOutline';

  const group = new THREE.Group();
  group.name = 'tempCollarGroup';
  group.add(mesh);
  group.add(outlineMesh);

  return {
    group,
    mesh,
    outlineMesh,
    setRim: (enabled: boolean) => {
      const mat = enabled ? matWithRim : matNoRim;
      mesh.material = mat;
      mat.needsUpdate = true;
    },
    setOutlineVisible: (visible: boolean) => {
      outlineMesh.visible = visible;
    },
    dispose: () => {
      geo.dispose();
      outlineMesh.geometry.dispose();
      (outlineMesh.material as THREE.Material).dispose();
      matNoRim.gradientMap?.dispose();
      matWithRim.gradientMap?.dispose();
      matNoRim.dispose();
      matWithRim.dispose();
    },
  };
}

/**
 * SEMENTARA: topi rambut bola untuk tampilan "dengan rambut" sebelum SDF rambut dibuat.
 */
export function createHairCapPlaceholder(): PlaceholderPart {
  const geo = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, 1.27);

  const hairHex =
    typeof ANYA.palette.hair === 'string'
      ? parseInt(ANYA.palette.hair.replace('#', ''), 16)
      : ANYA.palette.hair;

  const matNoRim = createToonMaterial({
    color: hairHex,
  });
  matNoRim.side = THREE.DoubleSide;

  const matWithRim = createToonMaterial({
    color: hairHex,
    rim: {},
  });
  matWithRim.side = THREE.DoubleSide;

  const mesh = new THREE.Mesh(geo, matWithRim);
  mesh.name = 'tempHairCap';
  mesh.position.set(0, 1.195, -0.004);
  mesh.scale.set(0.1125 + 0.02, 0.115 + 0.02, 0.1125 + 0.02);

  const outlineMat = new THREE.MeshBasicMaterial({
    color: ANYA.palette.outline,
    side: THREE.BackSide,
  });
  const outlineMesh = new THREE.Mesh(geo, outlineMat);
  outlineMesh.name = 'tempHairCapOutline';
  outlineMesh.scale.setScalar(1.03);
  mesh.add(outlineMesh);

  const group = new THREE.Group();
  group.name = 'tempHairCapGroup';
  group.add(mesh);

  return {
    group,
    mesh,
    outlineMesh,
    setRim: (enabled: boolean) => {
      const mat = enabled ? matWithRim : matNoRim;
      mesh.material = mat;
      mat.needsUpdate = true;
    },
    setOutlineVisible: (visible: boolean) => {
      outlineMesh.visible = visible;
    },
    dispose: () => {
      geo.dispose();
      outlineMat.dispose();
      matNoRim.gradientMap?.dispose();
      matWithRim.gradientMap?.dispose();
      matNoRim.dispose();
      matWithRim.dispose();
    },
  };
}
