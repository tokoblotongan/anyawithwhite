import type * as THREE from 'three';
import { createHeadRig, type HeadRig } from './headRig';
import { createBodyRig, type BodyRig } from './bodyRig';
import {
  createCollarPlaceholder,
  createHairCapPlaceholder,
  type PlaceholderPart,
} from './previewPlaceholders';
import type { PreviewState } from './previewUI';

export interface LegacySdfRig {
  ensureBuilt: (state: PreviewState) => void;
  getHeadRig: () => HeadRig | null;
  getBodyRig: () => BodyRig | null;
  syncVisibility: (showProc: boolean, state: PreviewState) => void;
  setMaterialMode: (rim: boolean, debugNormals: boolean) => void;
  setRim: (rim: boolean) => void;
  scheduleHeadMesh: (phase: 'input' | 'change', fastMesher: boolean) => void;
  dispose: () => void;
}

export function createLegacySdfRig(
  parent: THREE.Object3D,
  renderer: THREE.WebGLRenderer
): LegacySdfRig {
  let headRig: HeadRig | null = null;
  let bodyRig: BodyRig | null = null;
  let collar: PlaceholderPart | null = null;
  let hair: PlaceholderPart | null = null;

  let meshTimer: number | null = null;
  let meshBuilding = false;
  let queuedMeshReq: { cell: number; fast: boolean } | null = null;

  const runMeshBuild = (cell: number, fast: boolean): void => {
    if (!headRig) return;
    if (meshBuilding) {
      queuedMeshReq = { cell, fast };
      return;
    }
    meshBuilding = true;
    try {
      headRig.rebuildMesh(cell, fast);
    } finally {
      meshBuilding = false;
    }
    if (queuedMeshReq) {
      const next = queuedMeshReq;
      queuedMeshReq = null;
      window.setTimeout(() => runMeshBuild(next.cell, next.fast), 0);
    }
  };

  const scheduleHeadMesh = (phase: 'input' | 'change', fastMesher: boolean): void => {
    const req =
      phase === 'input'
        ? { cell: 0.010, fast: true }
        : { cell: 0.005, fast: fastMesher };
    if (meshTimer !== null) {
      window.clearTimeout(meshTimer);
      meshTimer = null;
    }
    if (phase === 'change') {
      runMeshBuild(req.cell, req.fast);
      return;
    }
    queuedMeshReq = req;
    meshTimer = window.setTimeout(() => {
      meshTimer = null;
      const latest = queuedMeshReq;
      queuedMeshReq = null;
      if (latest) runMeshBuild(latest.cell, latest.fast);
    }, 60);
  };

  const ensureBuilt = (state: PreviewState): void => {
    if (!headRig) {
      headRig = createHeadRig(parent, renderer, 0.005, state.fastMesher);
      headRig.setFaceMapVisible(state.faceMap);
      headRig.setHairMaskVisible(state.hairMask);
      headRig.setMaterialMode(state.rim, state.debugNormals);
      headRig.setOutlineVisible(state.outline);
    }
    if (!bodyRig) {
      bodyRig = createBodyRig(parent, state.bodyCellScale);
      bodyRig.setMaterialMode(state.rim, state.debugNormals);
      bodyRig.setOutlineVisible(state.outline);
    }
    if (!collar) {
      collar = createCollarPlaceholder();
      collar.setRim(state.rim);
      collar.setOutlineVisible(state.outline);
      parent.add(collar.group);
    }
    if (!hair) {
      hair = createHairCapPlaceholder();
      hair.setRim(state.rim);
      hair.setOutlineVisible(state.outline);
      parent.add(hair.group);
    }
  };

  return {
    ensureBuilt,
    getHeadRig: () => headRig,
    getBodyRig: () => bodyRig,
    syncVisibility: (showProc: boolean, state: PreviewState) => {
      if (headRig) {
        headRig.setVisible(showProc);
        headRig.setOutlineVisible(state.outline);
      }
      if (bodyRig) {
        bodyRig.setVisible(showProc && state.body);
        bodyRig.setOutlineVisible(state.outline);
      }
      if (collar) {
        collar.group.visible = showProc && state.collar;
        collar.setOutlineVisible(state.outline);
      }
      if (hair) {
        hair.group.visible = showProc && state.hair;
        hair.setOutlineVisible(state.outline);
      }
    },
    setMaterialMode: (rim: boolean, debugNormals: boolean) => {
      headRig?.setMaterialMode(rim, debugNormals);
      bodyRig?.setMaterialMode(rim, debugNormals);
    },
    setRim: (rim: boolean) => {
      collar?.setRim(rim);
      hair?.setRim(rim);
    },
    scheduleHeadMesh,
    dispose: () => {
      if (meshTimer !== null) {
        window.clearTimeout(meshTimer);
        meshTimer = null;
      }
      headRig?.dispose();
      bodyRig?.dispose();
      collar?.dispose();
      hair?.dispose();
    },
  };
}
