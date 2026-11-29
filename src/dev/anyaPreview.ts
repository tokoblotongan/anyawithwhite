import * as THREE from 'three';
import { blinkAmount } from '../character3d/blink';
import { createObjRig, type ObjRig } from './objRig';
import { createBakedRig } from './anyaBakedLoader';
import { createParamTuner } from './paramTuner';
import { createTunerUI } from './tunerUI';
import { createPreviewScene } from './previewScene';
import { createPreviewUI, type PreviewState } from './previewUI';
import { createLegacySdfRig } from './legacySdfRig';
import { formatPreviewHud } from './previewHud';

const SCRIPT_START_MS = performance.now();

export function startAnyaHeadPreview(): () => void {
  const env = createPreviewScene();
  const { renderer, scene, camera, controls, dirLight, ambLight, grid } = env;

  const characterRoot = new THREE.Group();
  characterRoot.name = 'characterRoot';
  scene.add(characterRoot);

  const state: PreviewState = {
    legacySdf: false,
    objModel: false,
    bakedModel: true,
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
  let firstFrameMs: number | null = null;
  let objRigRef: ObjRig | null = null;

  const legacySdf = createLegacySdfRig(characterRoot, renderer);
  const tuner = createParamTuner((effect, phase) => {
    const headRig = legacySdf.getHeadRig();
    if (!headRig) return;
    if (effect === 'mesh') legacySdf.scheduleHeadMesh(phase, state.fastMesher);
    else if (effect === 'face') headRig.redrawFace();
    else if (effect === 'hair') headRig.refreshHairAttr();
  });

  const bakedRig = createBakedRig(characterRoot);

  const ensureObjRig = (): ObjRig => {
    if (!objRigRef) {
      objRigRef = createObjRig(characterRoot);
      objRigRef.setComponentColors(state.componentColors);
      objRigRef.setMaterialMode(state.rim, state.debugNormals);
      objRigRef.setOutlineVisible(state.outline);
    }
    return objRigRef;
  };

  const tunerUI = createTunerUI(tuner);
  const syncTunerVisibility = (): void => {
    tunerUI.setHidden(state.uiHidden || !state.legacySdf);
  };
  syncTunerVisibility();

  const syncVisibility = (): void => {
    const showBaked = state.bakedModel;
    const showObj = !showBaked && state.objModel;
    const showProc = state.legacySdf && !showBaked && !showObj;
    bakedRig.setVisible(showBaked);
    bakedRig.setOutlineVisible(state.outline);
    if (objRigRef) {
      objRigRef.setVisible(showObj);
      objRigRef.setOutlineVisible(state.outline);
    }
    legacySdf.syncVisibility(showProc, state);
  };
  syncVisibility();

  const ui = createPreviewUI(
    {
      onCameraPreset: env.applyCameraPreset,
      onToggle: (key, value) => {
        state[key] = value;
        if (key === 'legacySdf') {
          if (value) {
            legacySdf.ensureBuilt(state);
            state.bakedModel = false;
            state.objModel = false;
            ui.setToggleState('bakedModel', false);
            ui.setToggleState('objModel', false);
          } else if (!state.bakedModel && !state.objModel) {
            state.bakedModel = true;
            ui.setToggleState('bakedModel', true);
          }
          syncTunerVisibility();
          syncVisibility();
        } else if (key === 'bakedModel') {
          state.objModel = !value;
          ui.setToggleState('objModel', !value);
          if (!value) ensureObjRig();
          state.legacySdf = false;
          ui.setToggleState('legacySdf', false);
          syncTunerVisibility();
          syncVisibility();
        } else if (key === 'objModel') {
          if (value) ensureObjRig();
          state.bakedModel = !value;
          ui.setToggleState('bakedModel', !value);
          state.legacySdf = false;
          ui.setToggleState('legacySdf', false);
          syncTunerVisibility();
          syncVisibility();
        } else if (key === 'outline') {
          syncVisibility();
        } else if (key === 'componentColors') {
          objRigRef?.setComponentColors(value);
        } else if (key === 'debugNormals' || key === 'rim') {
          bakedRig.setMaterialMode(state.rim, state.debugNormals);
          objRigRef?.setMaterialMode(state.rim, state.debugNormals);
          legacySdf.setMaterialMode(state.rim, state.debugNormals);
          if (key === 'rim') legacySdf.setRim(value);
        } else if (key === 'darkBg') {
          env.setDarkBg(value);
        } else if (key === 'grid') {
          grid.visible = value;
        } else {
          if (!state.legacySdf) return;
          const headRig = legacySdf.getHeadRig();
          if (key === 'hair' || key === 'collar') {
            if (key === 'collar') collarPref = value;
            syncVisibility();
          } else if (key === 'body') {
            state.collar = value ? false : collarPref;
            ui.setToggleState('collar', state.collar);
            syncVisibility();
          } else if (key === 'faceMap') {
            headRig?.setFaceMapVisible(value);
          } else if (key === 'hairMask') {
            headRig?.setHairMaskVisible(value);
          } else if (key === 'autoBlink') {
            if (!value) headRig?.setBlink(0);
          } else if (key === 'fastMesher') {
            headRig?.rebuildMesh(0.005, value);
          }
        }
      },
      onBodyCellScale: (scale) => {
        const bodyRig = legacySdf.getBodyRig();
        if (!state.legacySdf || !bodyRig) return;
        state.bodyCellScale = scale;
        bodyRig.rebuild(scale);
      },
      onToggleUI: (hidden) => {
        state.uiHidden = hidden;
        syncTunerVisibility();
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

  const blinkStartMs = performance.now();
  renderer.setAnimationLoop(() => {
    const headRig = legacySdf.getHeadRig();
    if (state.legacySdf && state.autoBlink && headRig) {
      const elapsedSec = (performance.now() - blinkStartMs) * 0.001;
      headRig.setBlink(blinkAmount(elapsedSec, { seed: 7, min: 3, max: 6, duration: 0.16 }));
    }
    controls.update();
    renderer.render(scene, camera);
    if (firstFrameMs === null) firstFrameMs = performance.now() - SCRIPT_START_MS;
    if (!state.uiHidden) {
      ui.setHudText(
        formatPreviewHud({
          firstFrameMs,
          state,
          baked: bakedRig.getMetrics(),
          obj: objRigRef?.getMetrics() ?? null,
          headRig: legacySdf.getHeadRig(),
          bodyRig: legacySdf.getBodyRig(),
          renderer,
          dirLight,
          ambLight,
        })
      );
    }
  });

  const dispose = (): void => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    tunerUI.dispose();
    ui.dispose();
    legacySdf.dispose();
    objRigRef?.dispose();
    bakedRig.dispose();
    scene.remove(characterRoot);
    env.dispose();
  };

  window.addEventListener('beforeunload', dispose);
  return dispose;
}
