/**
 * Standalone preview page for the Anya cut-out rig.
 *
 * Uses public/assets/characters/anya/anya_parts.json as the manifest.
 * Runs without the rest of the game and with zero PNG files (placeholders).
 */
import * as THREE from 'three';
import { CutoutRig } from '../src/entities/player/CutoutRig.js';
import { PlayerAnimator } from '../src/entities/player/PlayerAnimator.js';
import { Config } from '../src/core/Config.js';

const overlay = document.getElementById('overlay');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0d1117);
scene.fog = new THREE.FogExp2(0x0d1117, 0.06);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 1.2, 6);
camera.lookAt(0, 0.9, 0);

// Lights
const key = new THREE.DirectionalLight(0xcfe3ff, 2.2);
key.position.set(-4, 6, 5);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.left = -4; key.shadow.camera.right = 4;
key.shadow.camera.top = 4; key.shadow.camera.bottom = -4;
scene.add(key);
scene.add(new THREE.AmbientLight(0x1a2430, 0.6));

// Floor
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(20, 20),
  new THREE.MeshStandardMaterial({ color: 0x1c2530, roughness: 1 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Rig
Config.rig.assetRoot = '/assets/characters/anya/';
const rig = new CutoutRig(scene, Config.rig);
const manifest = await fetch(Config.rig.assetRoot + 'anya_parts.json').then(r => r.json());
rig.buildFromManifest(manifest);

const animator = new PlayerAnimator(rig, Config);

// Simple state
const state = {
  pose: 'idle', speed: 0, facing: 1, expression: 'neutral',
  grounded: true, fallHeight: 0, panting: false, progress: 0
};

const POSE_KEYS = ['idle','walk','run','skid','crouch','crawl','jump','fall','land','hang'];
const POSES_EXTRA = ['climb','push','pull','dead','stumble'];
let extraIdx = 0;

function setPose(name) {
  state.pose = name;
  state.speed = (name === 'walk') ? 1.0 : (name === 'run') ? 4.8 : (name === 'crawl') ? 0.6 : 0;
  updateOverlay();
}
function cycleExtra(dir) {
  extraIdx = (extraIdx + dir + POSES_EXTRA.length) % POSES_EXTRA.length;
  setPose(POSES_EXTRA[extraIdx]);
}
function updateOverlay() {
  overlay.innerHTML = `Pose: <b>${state.pose}</b> &nbsp; Expr: <b>${state.expression}</b> &nbsp; Facing: <b>${state.facing > 0 ? '→' : '←'}</b> &nbsp; Speed: <b>${state.speed.toFixed(2)}</b>`;
}

// Input
addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === '1') setPose('idle');
  else if (k === '2') setPose('walk');
  else if (k === '3') setPose('run');
  else if (k === '4') setPose('skid');
  else if (k === '5') setPose('crouch');
  else if (k === '6') setPose('crawl');
  else if (k === '7') setPose('jump');
  else if (k === '8') setPose('fall');
  else if (k === '9') setPose('land');
  else if (k === '0') setPose('hang');
  else if (k === 'q' || k === 'Q') cycleExtra(-1);
  else if (k === 'e' || k === 'E') cycleExtra(1);
  else if (k === 'a' || k === 'A') { state.facing = -state.facing; updateOverlay(); }
  else if (k === 'd' || k === 'D') { state.facing = -state.facing; updateOverlay(); }
  else if (k === 'p' || k === 'P') rig.setDebug({ pivots: true });
  else if (k === 'o' || k === 'O') rig.setDebug({ pivots: false });
});

// Simple lil-gui-style controls (avoid dependency in preview)
const gui = document.getElementById('gui');
gui.innerHTML = `
  <label>Speed <input id="gSpeed" type="range" min="0" max="8" step="0.1" value="0"></label><br>
  <label>Expr
    <select id="gExpr">
      ${['neutral','blank','scared','surprised','panting','sad','eyes_closed','look_away']
        .map(n => `<option>${n}</option>`).join('')}
    </select>
  </label><br>
  <label>Progress <input id="gProg" type="range" min="0" max="1" step="0.01" value="0"></label><br>
  <label>Panting <input id="gPant" type="checkbox"></label>
`;
gui.style.cssText = 'background:rgba(0,0,0,.5);padding:6px 10px;border-radius:4px';
gui.querySelector('#gSpeed').oninput = (e) => { state.speed = +e.target.value; updateOverlay(); };
gui.querySelector('#gExpr').onchange = (e) => { state.expression = e.target.value; rig.setExpression(state.expression); updateOverlay(); };
gui.querySelector('#gProg').oninput = (e) => { state.progress = +e.target.value; };
gui.querySelector('#gPant').onchange = (e) => { state.panting = e.target.checked; };

setPose('idle');
updateOverlay();

// Loop
let last = performance.now();
function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  animator.setPose(state.pose, {
    speed: state.speed, facing: state.facing,
    grounded: state.grounded, fallHeight: state.fallHeight,
    velocity: { x: state.speed * state.facing, y: 0 },
    progress: state.progress, panting: state.panting
  });
  animator.update(dt);
  rig.update(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});