import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createGirlCharacter, GIRL_REF_SPEED, type GirlAnimState } from './render/girlCharacter';
import { startAnyaHeadPreview } from './dev/anyaPreview';

const PREVIEW: 'head' | 'old' = 'head';

function startOldDemo(): void {

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x151a1e);
scene.fog = new THREE.Fog(0x151a1e, 8, 22);

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 60);
camera.position.set(2.6, 1.3, 3.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.68, 0);
controls.enableDamping = true;

// cahaya (intensitas fisik three >= r155; sesuaikan bila terlalu terang/gelap)
scene.add(new THREE.HemisphereLight(0xdfe8f0, 0x3a3532, 1.2));
const key = new THREE.DirectionalLight(0xfff2e6, 2.4);
key.position.set(2.5, 4.5, 3);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -3;
key.shadow.camera.right = 3;
key.shadow.camera.top = 3;
key.shadow.camera.bottom = -3;
scene.add(key);
const rim = new THREE.DirectionalLight(0x8fb0ff, 1.2);
rim.position.set(-3, 2.5, -3);
scene.add(rim);

// lantai + grid yang bergulir untuk memeriksa langkah meluncur
const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 48), new THREE.MeshToonMaterial({ color: 0x242a2e }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);
const grid = new THREE.GridHelper(24, 24, 0x59646b, 0x3a4348);
grid.position.y = 0.002;
scene.add(grid);

const girl = createGirlCharacter();
scene.add(girl.root);
const charMeshes = girl.root.children.filter((c) => (c as THREE.SkinnedMesh).isSkinnedMesh);
console.log(`Anya height=${girl.height.toFixed(3)} drawCalls=${girl.drawCalls}`);

let state: GirlAnimState = 'idle';
let speedRatio = 1;
let turntable = false;
let scroll = 0;

const hud = document.createElement('div');
hud.style.cssText = 'position:fixed;left:12px;top:12px;color:#cfd8dc;font:12px/1.5 monospace;white-space:pre;pointer-events:none';
document.body.appendChild(hud);

window.addEventListener('keydown', (e) => {
  if (e.key === '1') state = 'idle';
  else if (e.key === '2') state = 'walk';
  else if (e.key === '3') state = 'run';
  else if (e.key === '4') state = 'crouch';
  else if (e.key === 't' || e.key === 'T') turntable = !turntable;
  else if (e.key === '+' || e.key === '=') speedRatio = Math.min(2, speedRatio + 0.1);
  else if (e.key === '-') speedRatio = Math.max(0.3, speedRatio - 0.1);
  else if (e.key === 'ArrowLeft') girl.root.rotation.y -= Math.PI / 4;
  else if (e.key === 'ArrowRight') girl.root.rotation.y += Math.PI / 4;
  else if (e.key === 'f' || e.key === 'F') {
    camera.position.set(0.0, 1.22, 0.75);
    controls.target.set(0, 1.2, 0);
    camera.fov = 28;
    camera.updateProjectionMatrix();
  } else if (e.key === 'g' || e.key === 'G') {
    camera.position.set(1.0, 1.2, 0.2);
    controls.target.set(0, 1.2, 0);
  } else if (e.key === 'h' || e.key === 'H') {
    camera.fov = 35;
    camera.updateProjectionMatrix();
    camera.position.set(2.6, 1.3, 3.6);
    controls.target.set(0, 0.68, 0);
  } else if (e.key === 'o' || e.key === 'O') {
    if (charMeshes[9]) charMeshes[9].visible = !charMeshes[9].visible;
  } else if (e.key === 'k' || e.key === 'K') {
    if (charMeshes[2]) charMeshes[2].visible = !charMeshes[2].visible;
  } else if (e.key === 'l' || e.key === 'L') {
    if (charMeshes[1]) charMeshes[1].visible = !charMeshes[1].visible;
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta(); // detik
  girl.update(dt, state, speedRatio);
  if (turntable) girl.root.rotation.y += dt * 0.6;

  scroll = (scroll + GIRL_REF_SPEED[state] * speedRatio * dt) % 1;
  grid.position.z = -scroll; // karakter menghadap +Z, lantai bergulir ke -Z

  controls.update();
  renderer.render(scene, camera);
  hud.textContent =
    `state: ${state}   speedRatio: ${speedRatio.toFixed(1)}\n` +
    `[1]idle [2]walk [3]run [4]crouch  [T]turntable  [+/-]speed  [</>]putar  [F]wajah [G]samping [H]awal  [O]outline [K]rambut [L]wajah\n` +
    `tinggi: ${girl.height.toFixed(3)} m   draw call karakter: ${girl.drawCalls}   draw call scene: ${renderer.info.render.calls}`;
});

window.addEventListener('beforeunload', () => girl.dispose());
}

if (PREVIEW === 'head') {
  startAnyaHeadPreview();
} else {
  startOldDemo();
}
