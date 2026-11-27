/**
 * Plain Node tests for DampedSpring, PlayerAnimator, FaceController.
 * No framework, no browser APIs. Run: node tests/animator.test.js
 *
 * Joints are mocked as plain objects with { rotation: {z} } and
 * { scale: {x,y} } and { position: {x,y} }. The animator only touches
 * those fields through rig.joints.
 *
 * Manifest: public/assets/characters/anya/anya_parts.json (not read here;
 * mocks are shaped to match its joint names).
 */
import { DampedSpring } from '../src/entities/player/DampedSpring.js';
import { PlayerAnimator } from '../src/entities/player/PlayerAnimator.js';
import { FaceController } from '../src/entities/player/FaceController.js';
import { POSES } from '../src/entities/player/poses.js';

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`PASS ${name}`); }
  else { failed++; console.log(`FAIL ${name}`); }
}

// --- DampedSpring ---
{
  const s = new DampedSpring(0, 120, 14);
  s.setTarget(1);
  for (let i = 0; i < 100; i++) s.update(0.05);
  check('DampedSpring converges at dt 0.05', Math.abs(s.value - 1) < 0.05 && isFinite(s.value));
}
{
  const s = new DampedSpring(0, 1e6, 0);
  s.setTarget(1);
  for (let i = 0; i < 50; i++) s.update(0.05);
  check('DampedSpring never explodes', isFinite(s.value) && Math.abs(s.value) < 10);
}

// --- Mock rig ---
function makeMockRig() {
  const joints = {};
  const names = ['torso','neck','head','shoulderNear','elbowNear','handNear',
                 'shoulderFar','elbowFar','handFar','hipNear','kneeNear','footNear',
                 'hipFar','kneeFar','footFar','hips'];
  for (const n of names) {
    joints[n] = { rotation: { z: 0 }, scale: { x: 1, y: 1 }, position: { x: 0, y: 0 } };
  }
  return {
    joints,
    _variant: null,
    setPoseVariant(v) { this._variant = v; },
    setFacing() {},
    setSpringTargets() {}
  };
}

// --- Animator reaches idle targets ---
{
  const rig = makeMockRig();
  const a = new PlayerAnimator(rig, { animation: { springStiffness: 200, springDamping: 22 } });
  a.setPose('idle', { speed: 0, facing: 1, grounded: true });
  for (let i = 0; i < 200; i++) a.update(1 / 60);
  const target = (POSES.idle.torso * Math.PI) / 180;
  check('animator reaches idle torso target', Math.abs(rig.joints.torso.rotation.z - target) < 0.1);
}

// --- Walk phase advances with distance, stops at speed 0 ---
{
  const rig = makeMockRig();
  const a = new PlayerAnimator(rig, { animation: { springStiffness: 200, springDamping: 22 } });
  a.setPose('walk', { speed: 0, facing: 1, grounded: true });
  const p0 = a._phase;
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  const p1 = a._phase;
  check('walk phase still at speed 0', Math.abs(p1 - p0) < 1e-6);
  a.setPose('walk', { speed: 2, facing: 1, grounded: true });
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  const p2 = a._phase;
  check('walk phase advances with distance', p2 > p1);
}

// --- Pose switch blends without one-frame jump ---
{
  const rig = makeMockRig();
  const a = new PlayerAnimator(rig, { animation: { springStiffness: 200, springDamping: 22 } });
  a.setPose('idle', { speed: 0, facing: 1, grounded: true });
  for (let i = 0; i < 60; i++) a.update(1 / 60);
  const before = rig.joints.torso.rotation.z;
  a.setPose('run', { speed: 4.8, facing: 1, grounded: true });
  a.update(1 / 60);
  const after = rig.joints.torso.rotation.z;
  check('pose switch does not jump', Math.abs(after - before) < 0.3);
}

// --- FaceController ---
{
  const meshes = {};
  for (const n of ['eye_open','eye_half','eye_closed','eye_scared','eye_look_away',
                    'brow_neutral','brow_scared','brow_sad',
                    'mouth_closed','mouth_open_small','mouth_panting','mouth_scared']) {
    meshes[n] = { visible: true };
  }
  const fc = new FaceController(meshes, { blinkMin: 0.1, blinkMax: 0.2 });
  fc.setExpression('scared');
  check('FC scared shows eye_scared', meshes.eye_scared.visible && !meshes.eye_open.visible);
  fc.setExpression('neutral');
  fc.update(0.5);
  check('FC blinking shows eye_closed or returns', meshes.eye_open.visible || meshes.eye_closed.visible);
  fc.setExpression('made_up');
  check('FC unknown falls back to neutral', meshes.eye_open.visible);
  const fc2 = new FaceController({}, {});
  fc2.setExpression('neutral'); fc2.update(0.5);
  check('FC missing layers do not throw', true);
}

// --- Climb progress 0 vs 1 differ ---
{
  const rig = makeMockRig();
  const a = new PlayerAnimator(rig, { animation: { springStiffness: 200, springDamping: 22 } });
  a.setPose('climb', { speed: 0, facing: 1, grounded: false, progress: 0 });
  for (let i = 0; i < 120; i++) a.update(1 / 60);
  const z0 = rig.joints.torso.rotation.z;
  a.setPose('climb', { speed: 0, facing: 1, grounded: false, progress: 1 });
  for (let i = 0; i < 120; i++) a.update(1 / 60);
  const z1 = rig.joints.torso.rotation.z;
  check('climb progress 0 vs 1 differ', Math.abs(z1 - z0) > 0.02);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
