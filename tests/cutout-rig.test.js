// Plain Node, imports three, uses a minimal fake scene. Run: node tests/cutout-rig.test.js
import fs from 'node:fs';
import * as THREE from 'three';
import { CutoutRig } from '../src/entities/player/CutoutRig.js';
import { PlayerAnimator } from '../src/entities/player/PlayerAnimator.js';
import { Config } from '../src/core/Config.js';

let passed = 0;
let failed = 0;
function check(name, cond, detail = '') {
  if (cond) {
    passed++;
    console.log(`PASS ${name}`);
  } else {
    failed++;
    console.log(`FAIL ${name}${detail ? ` (${detail})` : ''}`);
  }
}

const manifest = JSON.parse(
  fs.readFileSync(new URL('../public/assets/characters/anya/anya_parts.json', import.meta.url), 'utf8')
);

function makeFakeScene() {
  return {
    children: [],
    add(obj) {
      this.children.push(obj);
    },
    remove(obj) {
      const idx = this.children.indexOf(obj);
      if (idx >= 0) this.children.splice(idx, 1);
    },
  };
}

function measurePartBounds(rig) {
  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const mesh of rig.parts.values()) {
    if (!mesh.visible) continue;
    box.expandByObject(mesh);
  }
  const size = new THREE.Vector3();
  box.getSize(size);
  return { box, width: size.x, height: size.y, depth: size.z, minY: box.min.y, maxY: box.max.y };
}

function checkJointsAndPartsScale(rig) {
  const offenders = [];
  for (const [name, joint] of Object.entries(rig.joints)) {
    const s = joint.scale;
    const p = joint.position;
    const finite =
      Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z) &&
      Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
    if (!finite || Math.abs(s.x) <= 0.5) {
      offenders.push(`joint:${name}(sx=${s.x.toFixed(4)},sy=${s.y.toFixed(4)},sz=${s.z.toFixed(4)})`);
    }
  }
  for (const [name, mesh] of rig.parts.entries()) {
    const s = mesh.scale;
    const p = mesh.position;
    const finite =
      Number.isFinite(s.x) && Number.isFinite(s.y) && Number.isFinite(s.z) &&
      Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
    if (!finite || Math.abs(s.x) <= 0.5) {
      offenders.push(`part:${name}(sx=${s.x.toFixed(4)},sy=${s.y.toFixed(4)},sz=${s.z.toFixed(4)})`);
    }
  }
  return offenders;
}

function checkRootScale(rig) {
  const s = rig.root.scale;
  return (
    Math.abs(s.x) >= 0.95 && Math.abs(s.x) <= 1.05 &&
    s.y >= 0.9 && s.y <= 1.1 &&
    s.z >= 0.9 && s.z <= 1.1
  );
}

const scene = makeFakeScene();
const rig = new CutoutRig(scene, { ...Config.rig, loadArt: false });
rig.buildFromManifest(manifest);
const animator = new PlayerAnimator(rig, Config);

// Idle for 120 frames
animator.setPose('idle', { speed: 0, facing: 1, grounded: true, velocity: { x: 0, y: 0 } });
for (let i = 0; i < 120; i++) {
  animator.update(1 / 60);
  rig.update(1 / 60);
}

const idleBounds = measurePartBounds(rig);
const idleOffenders = checkJointsAndPartsScale(rig);
console.log(
  `[MEASURED idle@120] rootScale=(${rig.root.scale.x.toFixed(4)}, ${rig.root.scale.y.toFixed(4)}, ${rig.root.scale.z.toFixed(4)}) ` +
  `bboxW=${idleBounds.width.toFixed(4)} bboxH=${idleBounds.height.toFixed(4)} minY=${idleBounds.minY.toFixed(4)}`
);

// (a) root scale after 120 frames of idle
check(
  'a) idle root.scale within bounds',
  checkRootScale(rig),
  `scale=(${rig.root.scale.x.toFixed(4)},${rig.root.scale.y.toFixed(4)},${rig.root.scale.z.toFixed(4)})`
);

// (b) every joint group and part mesh has finite scale/position and |scale.x| > 0.5
check(
  'b) idle all joints & parts finite and |scale.x| > 0.5',
  idleOffenders.length === 0,
  idleOffenders.join(', ')
);

// (c) world-space bounding box of part meshes in idle
check(
  'c) idle world bbox height 1.2..1.5m, width >= 0.25m, feet ~ 0',
  idleBounds.height >= 1.2 && idleBounds.height <= 1.5 &&
    idleBounds.width >= 0.25 &&
    Math.abs(idleBounds.minY) < 0.08,
  `w=${idleBounds.width.toFixed(3)}, h=${idleBounds.height.toFixed(3)}, minY=${idleBounds.minY.toFixed(3)}`
);

// (d) near-side limb meshes have greater world z than far-side ones
{
  rig.root.updateMatrixWorld(true);
  const pairs = [
    ['upper_arm_near', 'upper_arm_far'],
    ['forearm_near', 'forearm_far'],
    ['hand_near', 'hand_far'],
    ['thigh_near', 'thigh_far'],
    ['shin_near', 'shin_far'],
    ['boot_near', 'boot_far'],
  ];
  const wpNear = new THREE.Vector3();
  const wpFar = new THREE.Vector3();
  const bad = [];
  for (const [n, f] of pairs) {
    rig.parts.get(n).getWorldPosition(wpNear);
    rig.parts.get(f).getWorldPosition(wpFar);
    if (!(wpNear.z > wpFar.z)) bad.push(`${n}(${wpNear.z.toFixed(4)}) <= ${f}(${wpFar.z.toFixed(4)})`);
  }
  check('d) near-side limbs have greater world z than far-side limbs', bad.length === 0, bad.join(', '));
}

// (e) Turn left (-1) and back right (+1)
{
  rig.setFacing(-1);
  animator.setPose('idle', { speed: 0, facing: -1, grounded: true, velocity: { x: 0, y: 0 } });
  for (let i = 0; i < 60; i++) {
    animator.update(1 / 60);
    rig.update(1 / 60);
  }
  const leftScaleX = rig.root.scale.x;
  const leftOk = Math.abs(leftScaleX) >= 0.95 && Math.abs(leftScaleX) <= 1.05 && leftScaleX < 0;

  rig.setFacing(1);
  animator.setPose('idle', { speed: 0, facing: 1, grounded: true, velocity: { x: 0, y: 0 } });
  for (let i = 0; i < 60; i++) {
    animator.update(1 / 60);
    rig.update(1 / 60);
  }
  const rightScaleX = rig.root.scale.x;
  const rightOk = Math.abs(rightScaleX) >= 0.95 && Math.abs(rightScaleX) <= 1.05 && rightScaleX > 0;
  console.log(`[MEASURED turn] leftScaleX=${leftScaleX.toFixed(4)} rightScaleX=${rightScaleX.toFixed(4)}`);

  check(
    'e) turn left then right restores |root.scale.x| in [0.95, 1.05]',
    leftOk && rightOk,
    `left=${leftScaleX.toFixed(4)}, right=${rightScaleX.toFixed(4)}`
  );
}

// (f) Repeat (a)-(c) across poses
const poseCases = [
  { pose: 'walk', params: { speed: 3.1, facing: 1, grounded: true, velocity: { x: 3.1, y: 0 } } },
  { pose: 'run', params: { speed: 6.2, facing: 1, grounded: true, velocity: { x: 6.2, y: 0 } } },
  { pose: 'crouch', params: { speed: 0, facing: 1, grounded: true, velocity: { x: 0, y: 0 } } },
  { pose: 'crawl', params: { speed: 0.9, facing: 1, grounded: true, velocity: { x: 0.9, y: 0 } } },
  { pose: 'jump', params: { speed: 3.0, facing: 1, grounded: false, velocity: { x: 3.0, y: 5.0 } } },
  { pose: 'fall', params: { speed: 2.0, facing: 1, grounded: false, velocity: { x: 2.0, y: -6.0 } } },
  { pose: 'land', params: { speed: 0, facing: 1, grounded: true, velocity: { x: 0, y: 0 } } },
  { pose: 'hang', params: { speed: 0, facing: 1, grounded: false, velocity: { x: 0, y: 0 } } },
  { pose: 'climb', params: { speed: 0, facing: 1, grounded: false, progress: 0.5, velocity: { x: 0, y: 0 } } },
  { pose: 'push', params: { speed: 1.5, facing: 1, grounded: true, velocity: { x: 1.5, y: 0 } } },
];

for (const tc of poseCases) {
  animator.setPose(tc.pose, tc.params);
  for (let i = 0; i < 60; i++) {
    animator.update(1 / 60);
    rig.update(1 / 60);
  }
  const b = measurePartBounds(rig);
  const offenders = checkJointsAndPartsScale(rig);
  const rootOk = checkRootScale(rig);
  // Crouch/crawl/land compress height via bent knees and negative hipsOffset
  const uprightHeight = tc.pose === 'crawl' ? (b.height >= 0.45 && b.height <= 1.5)
    : (tc.pose === 'crouch' || tc.pose === 'land') ? (b.height >= 0.7 && b.height <= 1.5)
    : (b.height >= 1.2 && b.height <= 1.5);
  const feetOk = (tc.pose === 'crouch' || tc.pose === 'crawl' || tc.pose === 'land' || tc.pose === 'hang')
    ? Math.abs(b.minY) < 0.7
    : Math.abs(b.minY) < 0.25;
  const ok = rootOk && offenders.length === 0 && uprightHeight && b.width >= 0.25 && feetOk;
  check(
    `f) pose ${tc.pose}: rootScale, joints, bbox`,
    ok,
    `sx=${rig.root.scale.x.toFixed(3)}, w=${b.width.toFixed(3)}, h=${b.height.toFixed(3)}, minY=${b.minY.toFixed(3)}${offenders.length ? ', offenders=' + offenders.join(';') : ''}`
  );
}

// (g) resetToBindPose restores zero rotations, unit scales, and A-pose bbox
{
  rig.resetToBindPose();
  const b = measurePartBounds(rig);
  const offenders = checkJointsAndPartsScale(rig);
  const allZeroRot = Object.values(rig.joints).every(
    (j) => j === rig.root || (j.rotation.z === 0 && j.scale.x === 1 && j.scale.y === 1)
  );
  console.log(
    `[MEASURED bindPose] rootScale=(${rig.root.scale.x.toFixed(4)}, ${rig.root.scale.y.toFixed(4)}, ${rig.root.scale.z.toFixed(4)}) ` +
    `bboxW=${b.width.toFixed(4)} bboxH=${b.height.toFixed(4)} minY=${b.minY.toFixed(4)}`
  );
  check(
    'g) resetToBindPose restores A-pose with unit scales and zero rotations',
    allZeroRot && offenders.length === 0 && b.width >= 0.25 && b.height >= 1.2 && b.height <= 1.5 && Math.abs(b.minY) < 0.02,
    `w=${b.width.toFixed(3)}, h=${b.height.toFixed(3)}, minY=${b.minY.toFixed(3)}`
  );
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
