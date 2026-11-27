/**
 * poses.js — pure data: target joint angles (DEGREES) per pose key used by Player.
 *
 * Referenced by: public/assets/characters/anya/anya_parts.json
 * (the manifest describes the parts these angles drive; this file only
 *  stores numbers — no logic, no THREE).
 *
 * Convention: rotation about Z (radians in runtime). A limb hanging downward
 * with a POSITIVE angle swings FORWARD (toward facing, +X by default).
 * poses.js stores DEGREES; PlayerAnimator converts to radians.
 * hips offset in meters. squash = [sx, sy] torso scale.
 *
 * Each pose comment is one line.
 */

export const POSES = {
  // standing alert, slight hunch, breathing
  idle: {
    blend: 1.0, variant: null,
    hipsOffset: [0, 0], squash: [1, 1],
    torso: 6, neck: -3, head: -2,
    shoulderNear: 4, elbowNear: 14, handNear: 0,
    shoulderFar: -4, elbowFar: 12, handFar: 0,
    hipNear: 2, kneeNear: 4, footNear: 0,
    hipFar: -2, kneeFar: 4, footFar: 0,
    cycle: { type: 'none' }
  },
  // upright walk, arms swing gently
  walk: {
    blend: 1.0, variant: null,
    hipsOffset: [0, -0.01], squash: [1, 1],
    torso: 8, neck: -3, head: -2,
    shoulderNear: 0, elbowNear: 20, handNear: 0,
    shoulderFar: 0, elbowFar: 18, handFar: 0,
    hipNear: 0, kneeNear: 8, footNear: 0,
    hipFar: 0, kneeFar: 8, footFar: 0,
    cycle: {
      type: 'walk', strideLength: 1.0,
      amplitude: { shoulderNear: 18, shoulderFar: -18, hipNear: 22, hipFar: -22,
                   kneeNear: 14, kneeFar: 14, elbowNear: 10, elbowFar: 10 },
      phaseOffsetFar: 0.5
    }
  },
  // forward lean, long arm swing, bigger stride
  run: {
    blend: 1.4, variant: null,
    hipsOffset: [0, -0.02], squash: [1, 1],
    torso: 18, neck: -6, head: -4,
    shoulderNear: 6, elbowNear: 40, handNear: 0,
    shoulderFar: -6, elbowFar: 36, handFar: 0,
    hipNear: 4, kneeNear: 10, footNear: 0,
    hipFar: -4, kneeFar: 10, footFar: 0,
    cycle: {
      type: 'run', strideLength: 1.8,
      amplitude: { shoulderNear: 34, shoulderFar: -34, hipNear: 40, hipFar: -40,
                   kneeNear: 26, kneeFar: 26, elbowNear: 18, elbowFar: 18 },
      phaseOffsetFar: 0.5
    }
  },
  // braking, lean back, arms out
  skid: {
    blend: 1.6, variant: null,
    hipsOffset: [0.05, -0.03], squash: [1.02, 0.98],
    torso: -14, neck: 6, head: 4,
    shoulderNear: -22, elbowNear: 10, handNear: 0,
    shoulderFar: -30, elbowFar: 10, handFar: 0,
    hipNear: 18, kneeNear: -6, footNear: 0,
    hipFar: -10, kneeFar: 20, footFar: 0,
    cycle: { type: 'none' }
  },
  // low crouch, arms drawn in
  crouch: {
    blend: 1.0, variant: null,
    hipsOffset: [0, -0.35], squash: [1, 0.95],
    torso: 24, neck: -6, head: -4,
    shoulderNear: 10, elbowNear: 50, handNear: 0,
    shoulderFar: -10, elbowFar: 46, handFar: 0,
    hipNear: 55, kneeNear: -80, footNear: 20,
    hipFar: 55, kneeFar: -80, footFar: 20,
    cycle: { type: 'none' }
  },
  // hands and knees, alternating limbs
  crawl: {
    blend: 0.9, variant: 'crawl',
    hipsOffset: [0, -0.55], squash: [1, 1],
    torso: 55, neck: -20, head: -15,
    shoulderNear: 60, elbowNear: 30, handNear: 0,
    shoulderFar: 60, elbowFar: 30, handFar: 0,
    hipNear: 50, kneeNear: -70, footNear: 10,
    hipFar: 50, kneeFar: -70, footFar: 10,
    cycle: {
      type: 'crawl', strideLength: 0.8,
      amplitude: { shoulderNear: 22, shoulderFar: -22, hipNear: 18, hipFar: -18 },
      phaseOffsetFar: 0.5
    }
  },
  // tuck legs, arms up and back
  jump: {
    blend: 1.3, variant: null,
    hipsOffset: [0, 0.05], squash: [0.95, 1.05],
    torso: 10, neck: -4, head: -2,
    shoulderNear: -40, elbowNear: 20, handNear: 0,
    shoulderFar: -40, elbowFar: 20, handFar: 0,
    hipNear: 40, kneeNear: -70, footNear: 15,
    hipFar: 40, kneeFar: -70, footFar: 15,
    cycle: { type: 'none' }
  },
  // arms flail slightly, legs loose
  fall: {
    blend: 0.8, variant: null,
    hipsOffset: [0, 0.02], squash: [1, 1],
    torso: 4, neck: 2, head: 0,
    shoulderNear: -30, elbowNear: 25, handNear: 0,
    shoulderFar: -30, elbowFar: 25, handFar: 0,
    hipNear: 15, kneeNear: -15, footNear: 10,
    hipFar: -10, kneeFar: 20, footFar: -5,
    cycle: { type: 'none' }
  },
  // squash, knees bend, recover over time
  land: {
    blend: 1.6, variant: null,
    hipsOffset: [0, -0.20], squash: [1.05, 0.9],
    torso: 20, neck: -8, head: -6,
    shoulderNear: 20, elbowNear: 40, handNear: 0,
    shoulderFar: -20, elbowFar: 40, handFar: 0,
    hipNear: 60, kneeNear: -85, footNear: 20,
    hipFar: 60, kneeFar: -85, footFar: 20,
    cycle: { type: 'none' }
  },
  // forward pitch, one arm forward, recover
  stumble: {
    blend: 1.5, variant: null,
    hipsOffset: [0.10, -0.15], squash: [1.03, 0.97],
    torso: 35, neck: -10, head: -8,
    shoulderNear: 50, elbowNear: 20, handNear: 0,
    shoulderFar: -20, elbowFar: 30, handFar: 0,
    hipNear: 30, kneeNear: -40, footNear: 10,
    hipFar: 20, kneeFar: -30, footFar: 10,
    cycle: { type: 'none' }
  },
  // both arms straight up, body hanging
  hang: {
    blend: 1.0, variant: 'hang',
    hipsOffset: [0, 0.05], squash: [0.97, 1.03],
    torso: 2, neck: 2, head: 0,
    shoulderNear: -160, elbowNear: 5, handNear: 0,
    shoulderFar: -160, elbowFar: 5, handFar: 0,
    hipNear: 6, kneeNear: -8, footNear: 0,
    hipFar: -4, kneeFar: 10, footFar: 0,
    cycle: { type: 'none' }
  },
  // progress 0..1 interpolates from hang to standing, legs swing over
  climb: {
    blend: 1.0, variant: null,
    hipsOffset: [0, 0.05], squash: [1, 1],
    torso: 2, neck: 2, head: 0,
    shoulderNear: -160, elbowNear: 5, handNear: 0,
    shoulderFar: -160, elbowFar: 5, handFar: 0,
    hipNear: 6, kneeNear: -8, footNear: 0,
    hipFar: -4, kneeFar: 10, footFar: 0,
    cycle: { type: 'none' }
  },
  // leaning into object, feet dug in
  push: {
    blend: 1.2, variant: 'push',
    hipsOffset: [0.10, -0.05], squash: [1.02, 0.98],
    torso: 35, neck: -12, head: -10,
    shoulderNear: 55, elbowNear: 15, handNear: 0,
    shoulderFar: 55, elbowFar: 15, handFar: 0,
    hipNear: 20, kneeNear: -25, footNear: 15,
    hipFar: -10, kneeFar: 20, footFar: -10,
    cycle: { type: 'none' }
  },
  // leaning back, feet forward
  pull: {
    blend: 1.2, variant: 'push',
    hipsOffset: [-0.05, -0.05], squash: [1, 1],
    torso: -20, neck: 8, head: 6,
    shoulderNear: -50, elbowNear: 40, handNear: 0,
    shoulderFar: -50, elbowFar: 40, handFar: 0,
    hipNear: 25, kneeNear: -35, footNear: 20,
    hipFar: 25, kneeFar: -35, footFar: 20,
    cycle: { type: 'none' }
  },
  // collapse and settle
  dead: {
    blend: 0.7, variant: null,
    hipsOffset: [0, -0.55], squash: [1.05, 0.85],
    torso: 70, neck: 10, head: 10,
    shoulderNear: 20, elbowNear: 60, handNear: 0,
    shoulderFar: 20, elbowFar: 60, handFar: 0,
    hipNear: 80, kneeNear: -100, footNear: 30,
    hipFar: 80, kneeFar: -100, footFar: 30,
    cycle: { type: 'none' }
  }
};
