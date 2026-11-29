import * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import { blinkAmount } from '../character3d/blink';
import { createHeadRig } from './headRig';
import { createBodyRig } from './bodyRig';
import { createObjRig } from './objRig';
import { createBakedRig } from './anyaBakedLoader';
import { createParamTuner } from './paramTuner';
import { createTunerUI } from './tunerUI';
import { createPreviewScene } from './previewScene';
import {
  createCollarPlaceholder,
  createHairCapPlaceholder,
} from './previewPlaceholders';
import { createPreviewUI, type PreviewState } from './previewUI';

export function startAnyaHeadPreview(): () => void {
  const env = createPreviewScene();
  const { renderer, scene, camera, controls, dirLight, ambLight, grid } = env;

  const characterRoot = new THREE.Group();
  characterRoot.name = 'characterRoot';
  scene.add(characterRoot);

  const state: PreviewState = {
    objModel: true,
    bakedModel: false,
    componentColors: false,
    outline: true,
    body: true,
    hair: false,
    collar: false,
    faceMap: true,
    hairMask: true,
    autoBlink: false,
    rim: true,
    darkBg: false,
    grid: false,
    debugNormals: false,
    fastMesher: true,
    uiHidden: false,
    bodyCellScale: 1.5,
  };
  let collarPref = true;

  let headRigRef: ReturnType<typeof createHeadRig> | null = null;
  let meshTimer: number | null = null;
  let meshBuilding = false;
  let queuedMeshReq: { cell: number; fast: boolean } | null = null;

  const runMeshBuild = (cell: number, fast: boolean): void => {
    if (!headRigRef) return;
    if (meshBuilding) {
      queuedMeshReq = { cell, fast };
      return;
    }
    meshBuilding = true;
    try {
      headRigRef.rebuildMesh(cell, fast);
    } finally {
      meshBuilding = false;
    }
    if (queuedMeshReq) {
      const next = queuedMeshReq;
      queuedMeshReq = null;
      window.setTimeout(() => runMeshBuild(next.cell, next.fast), 0);
    }
  };

  const scheduleMeshBuild = (phase: 'input' | 'change'): void => {
    const req =
      phase === 'input'
        ? { cell: 0.010, fast: true }
        : { cell: 0.005, fast: state.fastMesher };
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

  const tuner = createParamTuner((effect, phase) => {
    if (!headRigRef) return;
    if (effect === 'mesh') scheduleMeshBuild(phase);
    else if (effect === 'face') headRigRef.redrawFace();
    else if (effect === 'hair') headRigRef.refreshHairAttr();
  });

  const headRig = createHeadRig(characterRoot, renderer, 0.005, state.fastMesher);
  headRigRef = headRig;

  const bodyRig = createBodyRig(characterRoot, state.bodyCellScale);
  const objRig = createObjRig(characterRoot);
  const bakedRig = createBakedRig(characterRoot);

  const collar = createCollarPlaceholder();
  characterRoot.add(collar.group);

  const hair = createHairCapPlaceholder();
  characterRoot.add(hair.group);

  const syncVisibility = (): void => {
    const showBaked = state.bakedModel;
    const showObj = !showBaked && state.objModel;
    const showProc = !showBaked && !showObj;
    bakedRig.setVisible(showBaked);
    bakedRig.setOutlineVisible(state.outline);
    objRig.setVisible(showObj);
    objRig.setOutlineVisible(state.outline);
    headRig.setVisible(showProc);
    headRig.setOutlineVisible(state.outline);
    bodyRig.setVisible(showProc && state.body);
    bodyRig.setOutlineVisible(state.outline);
    collar.group.visible = showProc && state.collar;
    collar.setOutlineVisible(state.outline);
    hair.group.visible = showProc && state.hair;
    hair.setOutlineVisible(state.outline);
  };
  syncVisibility();

  const tunerUI = createTunerUI(tuner);

  const ui = createPreviewUI(
    {
      onCameraPreset: env.applyCameraPreset,
      onToggle: (key, value) => {
        state[key] = value;
        if (key === 'bakedModel') {
          if (value) {
            state.objModel = false;
            ui.setToggleState('objModel', false);
          } else {
            state.objModel = true;
            ui.setToggleState('objModel', true);
          }
          syncVisibility();
        } else if (key === 'objModel') {
          if (value && state.bakedModel) {
            state.bakedModel = false;
            ui.setToggleState('bakedModel', false);
          }
          syncVisibility();
        } else if (key === 'outline' || key === 'hair' || key === 'collar') {
          if (key === 'collar') collarPref = value;
          syncVisibility();
        } else if (key === 'componentColors') {
          objRig.setComponentColors(value);
        } else if (key === 'body') {
          if (value) {
            state.collar = false;
            ui.setToggleState('collar', false);
          } else {
            state.collar = collarPref;
            ui.setToggleState('collar', collarPref);
          }
          syncVisibility();
        } else if (key === 'faceMap') {
          headRig.setFaceMapVisible(value);
        } else if (key === 'hairMask') {
          headRig.setHairMaskVisible(value);
        } else if (key === 'autoBlink') {
          if (!value) headRig.setBlink(0);
        } else if (key === 'debugNormals' || key === 'rim') {
          headRig.setMaterialMode(state.rim, state.debugNormals);
          bodyRig.setMaterialMode(state.rim, state.debugNormals);
          objRig.setMaterialMode(state.rim, state.debugNormals);
          bakedRig.setMaterialMode(state.rim, state.debugNormals);
          if (key === 'rim') {
            collar.setRim(value);
            hair.setRim(value);
          }
        } else if (key === 'darkBg') {
          env.setDarkBg(value);
        } else if (key === 'grid') {
          grid.visible = value;
        } else if (key === 'fastMesher') {
          headRig.rebuildMesh(0.005, value);
        }
      },
      onBodyCellScale: (scale) => {
        state.bodyCellScale = scale;
        bodyRig.rebuild(scale);
      },
      onToggleUI: (hidden) => {
        state.uiHidden = hidden;
        tunerUI.setHidden(hidden);
      },
    },
    state
  );

  const onResize = (): void => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const startTimeMs = performance.now();
  renderer.setAnimationLoop(() => {
    if (state.autoBlink) {
      const elapsedSec = (performance.now() - startTimeMs) * 0.001;
      headRig.setBlink(
        blinkAmount(elapsedSec, { seed: 7, min: 3, max: 6, duration: 0.16 })
      );
    }
    controls.update();
    renderer.render(scene, camera);
    if (!state.uiHidden) {
      const m = headRig.getMetrics();
      const bm = bodyRig.getMetrics();
      const om = objRig.getMetrics();
      const bkm = bakedRig.getMetrics();
      const objLine = om.error
        ? `OBJ: gagal (${om.error})`
        : om.loaded
          ? `OBJ: ${om.vertexCount} vertex, ${om.triCount} seg, bangun ${om.buildMs.toFixed(1)} ms, ${om.drawCalls} draw call`
          : `OBJ: memuat...`;
      const bakeLine = bkm.error
        ? `bake: gagal (${bkm.error})`
        : bkm.loaded
          ? `bake: ${bkm.vertexCount} vertex, ${bkm.triCount} seg, ${bkm.totalBytes} byte, muat ${bkm.loadMs.toFixed(1)} ms`
          : `bake: memuat...`;
      ui.setHudText(
        `build kepala: ${m.buildMs.toFixed(1)} ms (${state.fastMesher ? 'cepat' : 'standar'})\n` +
        `vertex: ${m.vertexCount}   segitiga: ${m.triCount}\n` +
        `tubuh (x${bm.cellScale}): ${state.body ? `${bm.triCount} seg  build ${bm.buildMs.toFixed(1)} ms` : 'OFF'}\n` +
        `${objLine}\n` +
        `${bakeLine}\n` +
        `skullTop: ${m.skullTop.toFixed(4)} m   chin: ${m.chinMinY.toFixed(4)} m   tinggi: ${m.headHeight.toFixed(4)} m\n` +
        `celah dagu-kolar: ${m.clearance.toFixed(4)} m (${headRig.getClearanceTag()}, min ${ANYA.head.chinClearance.toFixed(3)} m)\n` +
        `draw call: ${renderer.info.render.calls}   triangles: ${renderer.info.render.triangles}\n` +
        `cahaya: dir=${dirLight.intensity.toFixed(2)}   amb=${ambLight.intensity.toFixed(2)}`
      );
    }
  });

  const dispose = (): void => {
    if (meshTimer !== null) {
      window.clearTimeout(meshTimer);
      meshTimer = null;
    }
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    tunerUI.dispose();
    ui.dispose();
    headRig.dispose();
    bodyRig.dispose();
    objRig.dispose();
    bakedRig.dispose();
    collar.dispose();
    hair.dispose();
    scene.remove(characterRoot);
    env.dispose();
  };

  window.addEventListener('beforeunload', dispose);
  return dispose;
}
