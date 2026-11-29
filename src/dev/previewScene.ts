import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ANYA } from '../character3d/anyaSpec';
import type { CameraPreset } from './previewUI';

export const BG_NEUTRAL = 0x2a2d31;
export const BG_DARK = 0x101417;
const TARGET_Y = 1.18;
const INITIAL_DIST = 1.16;

// Disesuaikan dari nilai awal (2.4 / 0.5) untuk shading toon Three r155+ (dibagi PI):
// 2.0 / PI + 0.36 ≈ 0.997, sehingga sisi terang kulit mendekati ANYA.palette.skin tanpa terbakar putih.
const DIR_INTENSITY = 2.0;
const AMB_INTENSITY = 0.36;

export interface PreviewSceneEnv {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  dirLight: THREE.DirectionalLight;
  ambLight: THREE.AmbientLight;
  grid: THREE.GridHelper;
  applyCameraPreset: (preset: CameraPreset) => void;
  setDarkBg: (dark: boolean) => void;
  dispose: () => void;
}

export function createPreviewScene(): PreviewSceneEnv {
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
    if (preset === 'front') camera.position.set(0, TARGET_Y, dist);
    else if (preset === 'side') camera.position.set(dist, TARGET_Y, 0);
    else if (preset === 'threeQuarter') {
      const k = dist * Math.SQRT1_2;
      camera.position.set(k, TARGET_Y, k);
    } else if (preset === 'back') camera.position.set(0, TARGET_Y, -dist);
    else if (preset === 'top') camera.position.set(0, TARGET_Y + dist, 0.02);
    controls.update();
  };

  return {
    renderer,
    scene,
    camera,
    controls,
    dirLight,
    ambLight,
    grid,
    applyCameraPreset,
    setDarkBg: (dark: boolean) => {
      scene.background = dark ? bgDark : bgNeutral;
    },
    dispose: () => {
      controls.dispose();
      grid.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
