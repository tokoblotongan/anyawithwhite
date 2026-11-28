import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ANYA } from '../character3d/anyaSpec';
import { blinkAmount } from '../character3d/blink';
import { createHeadRig } from './headRig';
import { createBodyRig } from './bodyRig';
import { createParamTuner } from './paramTuner';
import { createTunerUI } from './tunerUI';
import {
  createCollarPlaceholder,
  createHairCapPlaceholder,
} from './previewPlaceholders';
import {
  createPreviewUI,
  type CameraPreset,
  type PreviewState,
} from './previewUI';

const BG_NEUTRAL = 0x2a2d31;
const BG_DARK = 0x101417;
const TARGET_Y = 1.18;
const INITIAL_DIST = 1.16;

// Disesuaikan dari nilai awal (2.4 / 0.5) untuk shading toon Three r155+ (dibagi PI):
// 2.0 / PI + 0.36 ≈ 0.997, sehingga sisi terang kulit mendekati ANYA.palette.skin tanpa terbakar putih.
const DIR_INTENSITY = 2.0;
const AMB_INTENSITY = 0.36;

export function startAnyaHeadPreview(): () => void {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const bgNeutral = new THREE.Color(BG_NEUTRAL);
  const bgDark = new THREE.Color(BG_DARK);
  scene.background = bgNeutral;

  const camera = new THREE.PerspectiveCamera(
    22,
    window.innerWidth / window.innerHeight,
    0.05,
    20
  );
  camera.position.set(0, TARGET_Y, INITIAL_DIST);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, TARGET_Y, 0);
  controls.enableDamping = true;
  controls.minDistance = 0.5;
  controls.maxDistance = 6;
  controls.update();

  const dirLight = new THREE.DirectionalLight(0xffffff, DIR_INTENSITY);
  dirLight.position.set(-0.6, 0.9, 0.8);
  scene.add(dirLight);

  const ambLight = new THREE.AmbientLight(0xffffff, AMB_INTENSITY);
  scene.add(ambLight);

  const grid = new THREE.GridHelper(1.0, 10, 0x5c636a, 0x3f444a);
  grid.position.y = ANYA.y.neckBase;
  grid.visible = false;
  scene.add(grid);

  const state: PreviewState = {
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

  const headRig = createHeadRig(scene, renderer, 0.005, state.fastMesher);
  headRigRef = headRig;

  const bodyRig = createBodyRig(scene, state.bodyCellScale);

  const collar = createCollarPlaceholder();
  collar.group.visible = state.collar;
  scene.add(collar.group);

  const hair = createHairCapPlaceholder();
  hair.group.visible = false;
  scene.add(hair.group);

  const tunerUI = createTunerUI(tuner);

  const applyCameraPreset = (preset: CameraPreset): void => {
    if (preset === 'fullBody') {
      const centerY = 0.7;
      const fullDist = 0.7 / Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
      controls.target.set(0, centerY, 0);
      camera.position.set(0, centerY, fullDist);
      controls.update();
      return;
    }
    const dist = Math.max(0.5, Math.min(3, camera.position.distanceTo(controls.target) || INITIAL_DIST));
    controls.target.set(0, TARGET_Y, 0);
    if (preset === 'front') {
      camera.position.set(0, TARGET_Y, dist);
    } else if (preset === 'side') {
      camera.position.set(dist, TARGET_Y, 0);
    } else if (preset === 'threeQuarter') {
      const k = dist * Math.SQRT1_2;
      camera.position.set(k, TARGET_Y, k);
    } else if (preset === 'back') {
      camera.position.set(0, TARGET_Y, -dist);
    } else if (preset === 'top') {
      camera.position.set(0, TARGET_Y + dist, 0.02);
    }
    controls.update();
  };

  const ui = createPreviewUI(
    {
      onCameraPreset: applyCameraPreset,
      onToggle: (key, value) => {
        state[key] = value;
        if (key === 'outline') {
          headRig.setOutlineVisible(value);
          bodyRig.setOutlineVisible(value);
          collar.setOutlineVisible(value);
          hair.setOutlineVisible(value);
        } else if (key === 'body') {
          bodyRig.setVisible(value);
          if (value) {
            state.collar = false;
            collar.group.visible = false;
            ui.setToggleState('collar', false);
          } else {
            state.collar = collarPref;
            collar.group.visible = collarPref;
            ui.setToggleState('collar', collarPref);
          }
        } else if (key === 'hair') {
          hair.group.visible = value;
        } else if (key === 'collar') {
          collarPref = value;
          collar.group.visible = value;
        } else if (key === 'faceMap') {
          headRig.setFaceMapVisible(value);
        } else if (key === 'hairMask') {
          headRig.setHairMaskVisible(value);
        } else if (key === 'autoBlink') {
          if (!value) headRig.setBlink(0);
        } else if (key === 'debugNormals' || key === 'rim') {
          headRig.setMaterialMode(state.rim, state.debugNormals);
          bodyRig.setMaterialMode(state.rim, state.debugNormals);
          if (key === 'rim') {
            collar.setRim(value);
            hair.setRim(value);
          }
        } else if (key === 'darkBg') {
          scene.background = value ? bgDark : bgNeutral;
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
      ui.setHudText(
        `build kepala: ${m.buildMs.toFixed(1)} ms (${state.fastMesher ? 'cepat' : 'standar'})\n` +
        `vertex: ${m.vertexCount}   segitiga: ${m.triCount}\n` +
        `tubuh (x${bm.cellScale}): ${state.body ? `${bm.triCount} seg  build ${bm.buildMs.toFixed(1)} ms` : 'OFF'}\n` +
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
    controls.dispose();
    headRig.dispose();
    bodyRig.dispose();
    collar.dispose();
    hair.dispose();
    grid.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  window.addEventListener('beforeunload', dispose);
  return dispose;
}
