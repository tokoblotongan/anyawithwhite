import * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import { buildHeadGeometry } from '../character3d/headMesh';
import { drawFace, drawFaceTo, FACE } from '../character3d/faceTexture';
import { createFaceSkinMaterial } from '../character3d/faceMaterial';
import { createOutline } from '../character3d/outline';
import { buildHairAttribute } from '../character3d/hairAttr';

export interface HeadMetrics {
  buildMs: number;
  vertexCount: number;
  triCount: number;
  skullTop: number;
  chinMinY: number;
  headHeight: number;
  clearance: number;
  clearancePass: boolean;
}

export interface HeadRig {
  headMesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  getOutline: () => THREE.Mesh;
  getMetrics: () => HeadMetrics;
  getClearanceTag: () => string;
  rebuildMesh: (cell: number, fast: boolean) => void;
  redrawFace: () => void;
  refreshHairAttr: () => void;
  setOutlineVisible: (visible: boolean) => void;
  setVisible: (visible: boolean) => void;
  setFaceMapVisible: (visible: boolean) => void;
  setHairMaskVisible: (visible: boolean) => void;
  setBlink: (amount: number) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  dispose: () => void;
}

function measureHead(geo: THREE.BufferGeometry, buildMs: number): HeadMetrics {
  const pos = geo.getAttribute('position');
  let skullTop = -Infinity;
  let chinMinY = Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y > skullTop) skullTop = y;
    if (z > 0.04 && y < chinMinY) chinMinY = y;
  }
  const triCount = geo.index ? geo.index.count / 3 : pos.count / 3;
  const clearance = chinMinY - ANYA.y.collarTop;
  return {
    buildMs,
    vertexCount: pos.count,
    triCount,
    skullTop,
    chinMinY,
    headHeight: skullTop - chinMinY,
    clearance,
    clearancePass: clearance >= ANYA.head.chinClearance,
  };
}

export function createHeadRig(
  parent: THREE.Object3D,
  renderer: THREE.WebGLRenderer,
  initialCell: number,
  initialFast: boolean
): HeadRig {
  const faceSize = 1024;
  const faceCanvas = drawFace(faceSize, 'neutral');
  const faceCanvasClosed = drawFace(faceSize, 'eyes_closed');

  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  faceTexture.needsUpdate = true;

  const faceTextureClosed = new THREE.CanvasTexture(faceCanvasClosed);
  faceTextureClosed.colorSpace = THREE.SRGBColorSpace;
  faceTextureClosed.anisotropy = renderer.capabilities.getMaxAnisotropy();
  faceTextureClosed.needsUpdate = true;

  const headMatWithRim = createFaceSkinMaterial({
    color: ANYA.palette.skin,
    faceMap: faceTexture,
    faceMapClosed: faceTextureClosed,
    rim: {},
  });
  const headMatNoRim = createFaceSkinMaterial({
    color: ANYA.palette.skin,
    faceMap: faceTexture,
    faceMapClosed: faceTextureClosed,
  });
  const headNormalMat = new THREE.MeshNormalMaterial();

  const buildParts = (cell: number, fast: boolean) => {
    const t0 = performance.now();
    const { geometry, data, outlineNormals } = buildHeadGeometry({ cell, fast });
    const buildMs = performance.now() - t0;
    const metrics = measureHead(geometry, buildMs);
    const outline = createOutline(
      data,
      outlineNormals,
      ANYA.outline.face,
      ANYA.palette.outline
    );
    return {
      geometry,
      metrics,
      clearanceTag: metrics.clearancePass ? 'LULUS' : 'GAGAL',
      outline,
    };
  };

  let parts = buildParts(initialCell, initialFast);
  let outlineVisible = true;
  let headVisible = true;

  const headMesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(
    parts.geometry,
    headMatWithRim as THREE.Material
  );
  headMesh.name = 'anyaHead';
  parent.add(headMesh);

  let headOutline = parts.outline;
  headOutline.position.copy(headMesh.position);
  headOutline.rotation.copy(headMesh.rotation);
  headOutline.scale.copy(headMesh.scale);
  parent.add(headOutline);

  const rebuildMesh = (cell: number, fast: boolean): void => {
    const next = buildParts(cell, fast);
    const oldGeo = headMesh.geometry;
    headMesh.geometry = next.geometry;
    oldGeo.dispose();

    parent.remove(headOutline);
    headOutline.geometry.dispose();
    (headOutline.material as THREE.Material).dispose();

    headOutline = next.outline;
    headOutline.visible = headVisible && outlineVisible;
    headOutline.position.copy(headMesh.position);
    headOutline.rotation.copy(headMesh.rotation);
    headOutline.scale.copy(headMesh.scale);
    parent.add(headOutline);

    parts = next;
  };

  const redrawFace = (): void => {
    const ctxOpen = faceCanvas.getContext('2d');
    if (ctxOpen) {
      drawFaceTo(ctxOpen, faceSize, 'neutral');
      faceTexture.needsUpdate = true;
    }
    const ctxClosed = faceCanvasClosed.getContext('2d');
    if (ctxClosed) {
      drawFaceTo(ctxClosed, faceSize, 'eyes_closed');
      faceTextureClosed.needsUpdate = true;
    }
    for (const mat of [headMatWithRim, headMatNoRim]) {
      const rect = mat.userData.faceUniforms?.uFaceRect?.value as THREE.Vector4 | undefined;
      if (rect) rect.set(FACE.width, FACE.height, FACE.centerY, FACE.minZ);
    }
  };

  const refreshHairAttr = (): void => {
    const posAttr = headMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const hairAttr = headMesh.geometry.getAttribute('aHair') as THREE.BufferAttribute | undefined;
    if (!posAttr || !hairAttr) return;
    const nextHair = buildHairAttribute(posAttr.array as Float32Array);
    (hairAttr.array as Float32Array).set(nextHair);
    hairAttr.needsUpdate = true;
  };

  return {
    headMesh,
    getOutline: () => headOutline,
    getMetrics: () => parts.metrics,
    getClearanceTag: () => parts.clearanceTag,
    rebuildMesh,
    redrawFace,
    refreshHairAttr,
    setOutlineVisible: (visible: boolean) => {
      outlineVisible = visible;
      headOutline.visible = headVisible && visible;
    },
    setVisible: (visible: boolean) => {
      headVisible = visible;
      headMesh.visible = visible;
      headOutline.visible = visible && outlineVisible;
    },
    setFaceMapVisible: (visible: boolean) => {
      const v = visible ? 1 : 0;
      headMatWithRim.userData.faceUniforms.uFaceOn.value = v;
      headMatNoRim.userData.faceUniforms.uFaceOn.value = v;
    },
    setHairMaskVisible: (visible: boolean) => {
      const v = visible ? 1 : 0;
      headMatWithRim.userData.faceUniforms.uHairOn.value = v;
      headMatNoRim.userData.faceUniforms.uHairOn.value = v;
    },
    setBlink: (amount: number) => {
      headMatWithRim.userData.faceUniforms.uBlink.value = amount;
      headMatNoRim.userData.faceUniforms.uBlink.value = amount;
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      headMesh.material = debugNormals
        ? headNormalMat
        : rim
          ? headMatWithRim
          : headMatNoRim;
    },
    dispose: () => {
      parent.remove(headMesh);
      parent.remove(headOutline);
      headMesh.geometry.dispose();
      headOutline.geometry.dispose();
      (headOutline.material as THREE.Material).dispose();
      faceTexture.dispose();
      faceTextureClosed.dispose();
      headMatWithRim.gradientMap?.dispose();
      headMatNoRim.gradientMap?.dispose();
      headMatWithRim.dispose();
      headMatNoRim.dispose();
      headNormalMat.dispose();
    },
  };
}
