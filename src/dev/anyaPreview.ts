import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ANYA } from '../character3d/anyaSpec';
import { buildHeadGeometry } from '../character3d/headMesh';
import { drawFace } from '../character3d/faceTexture';
import { createFaceSkinMaterial } from '../character3d/faceMaterial';
import { createOutline } from '../character3d/outline';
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

interface HeadMetrics {
  buildMs: number;
  vertexCount: number;
  triCount: number;
  skullTop: number;
  chinMinY: number;
  headHeight: number;
  clearance: number;
  clearancePass: boolean;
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
  controls.maxDistance = 3;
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

  const t0 = performance.now();
  const { geometry, data, outlineNormals } = buildHeadGeometry();
  const buildMs = performance.now() - t0;
  const metrics = measureHead(geometry, buildMs);

  const faceCanvas = drawFace(1024);
  const faceTexture = new THREE.CanvasTexture(faceCanvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  faceTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  faceTexture.needsUpdate = true;

  const headMatWithRim = createFaceSkinMaterial({
    color: ANYA.palette.skin,
    faceMap: faceTexture,
    rim: {},
  });
  const headMatNoRim = createFaceSkinMaterial({
    color: ANYA.palette.skin,
    faceMap: faceTexture,
  });
  const headNormalMat = new THREE.MeshNormalMaterial();

  const headMesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material> = new THREE.Mesh(
    geometry,
    headMatWithRim as THREE.Material
  );
  headMesh.name = 'anyaHead';
  scene.add(headMesh);

  const headOutline = createOutline(
    data,
    outlineNormals,
    ANYA.outline.face,
    ANYA.palette.outline
  );
  headOutline.position.copy(headMesh.position);
  headOutline.rotation.copy(headMesh.rotation);
  headOutline.scale.copy(headMesh.scale);
  scene.add(headOutline);

  const collar = createCollarPlaceholder();
  scene.add(collar.group);

  const hair = createHairCapPlaceholder();
  hair.group.visible = false;
  scene.add(hair.group);

  const state: PreviewState = {
    outline: true,
    hair: false,
    collar: true,
    faceMap: true,
    rim: true,
    darkBg: false,
    grid: false,
    debugNormals: false,
    uiHidden: false,
  };

  const syncFaceToggle = (): void => {
    const val = state.faceMap ? 1 : 0;
    headMatWithRim.userData.faceUniforms.uFaceOn.value = val;
    headMatNoRim.userData.faceUniforms.uFaceOn.value = val;
  };

  const syncHeadMaterial = (): void => {
    const targetMat: THREE.Material = state.debugNormals
      ? headNormalMat
      : state.rim
        ? headMatWithRim
        : headMatNoRim;
    headMesh.material = targetMat;
  };

  const applyCameraPreset = (preset: CameraPreset): void => {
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
          headOutline.visible = value;
          collar.setOutlineVisible(value);
          hair.setOutlineVisible(value);
        } else if (key === 'hair') {
          hair.group.visible = value;
        } else if (key === 'collar') {
          collar.group.visible = value;
        } else if (key === 'faceMap') {
          syncFaceToggle();
        } else if (key === 'debugNormals') {
          syncHeadMaterial();
        } else if (key === 'rim') {
          syncHeadMaterial();
          collar.setRim(value);
          hair.setRim(value);
        } else if (key === 'darkBg') {
          scene.background = value ? bgDark : bgNeutral;
        } else if (key === 'grid') {
          grid.visible = value;
        }
      },
      onToggleUI: (hidden) => {
        state.uiHidden = hidden;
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

  const clearanceTag = metrics.clearancePass ? 'LULUS' : 'GAGAL';
  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
    if (!state.uiHidden) {
      ui.setHudText(
        `build kepala: ${metrics.buildMs.toFixed(1)} ms\n` +
        `vertex: ${metrics.vertexCount}   segitiga: ${metrics.triCount}\n` +
        `skullTop: ${metrics.skullTop.toFixed(4)} m   chin: ${metrics.chinMinY.toFixed(4)} m   tinggi: ${metrics.headHeight.toFixed(4)} m\n` +
        `celah dagu-kolar: ${metrics.clearance.toFixed(4)} m (${clearanceTag}, min ${ANYA.head.chinClearance.toFixed(3)} m)\n` +
        `draw call: ${renderer.info.render.calls}   triangles: ${renderer.info.render.triangles}\n` +
        `cahaya: dir=${dirLight.intensity.toFixed(2)}   amb=${ambLight.intensity.toFixed(2)}`
      );
    }
  });

  const dispose = (): void => {
    renderer.setAnimationLoop(null);
    window.removeEventListener('resize', onResize);
    ui.dispose();
    controls.dispose();
    geometry.dispose();
    headOutline.geometry.dispose();
    (headOutline.material as THREE.Material).dispose();
    faceTexture.dispose();
    headMatWithRim.gradientMap?.dispose();
    headMatNoRim.gradientMap?.dispose();
    headMatWithRim.dispose();
    headMatNoRim.dispose();
    headNormalMat.dispose();
    collar.dispose();
    hair.dispose();
    grid.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };

  window.addEventListener('beforeunload', dispose);
  return dispose;
}
