/**
 * PlayerAnimator — procedural animator driving CutoutRig joints.
 *
 * Joint angle convention (documented here and in poses.js):
 *   rotation about Z (radians). A limb hanging downward with a POSITIVE
 *   angle swings FORWARD (toward facing, +X by default). Poses store
 *   DEGREES; this animator converts to radians.
 *
 * Referenced by: public/assets/characters/anya/anya_parts.json
 * (joint names, spring parts, pose variant names all come from the manifest
 *  and the rig built from it).
 *
 * Interface (contract addition):
 *   animator.setPose(poseKey, params)
 *   animator.update(dt, [stateInfo])
 *   params = { speed, facing, grounded, fallHeight,
 *              velocity:{x,y}, progress?, stateTime?, panting? }
 */
import { POSES } from './poses.js';
import { DampedSpring } from './DampedSpring.js';
import { Config } from '../../core/Config.js';

const D2R = Math.PI / 180;
const JOINT_KEYS = [
  'torso', 'neck', 'head',
  'shoulderNear', 'elbowNear', 'handNear',
  'shoulderFar', 'elbowFar', 'handFar',
  'hipNear', 'kneeNear', 'footNear',
  'hipFar', 'kneeFar', 'footFar'
];

function mapStateToPose(state) {
  if (state === 'landLight' || state === 'landHeavy') return 'land';
  return POSES[state] ? state : 'idle';
}

export class PlayerAnimator {
  /** @param {object} rig CutoutRig instance @param {object} [cfg] */
  constructor(rig, cfg) {
    this.rig = rig;
    this.cfg = cfg || Config;
    this._poseKey = 'idle';
    this._pose = POSES.idle;
    this._params = {};
    this._phase = 0;
    this._time = 0;
    this._pantTime = 0;
    this._springs = {};
    this._hipX = new DampedSpring(0, 160, 18);
    this._hipY = new DampedSpring(0, 160, 18);
    this._squashX = new DampedSpring(1, 200, 22);
    this._squashY = new DampedSpring(1, 200, 22);
    for (const k of JOINT_KEYS) this._springs[k] = new DampedSpring(0, this._stiffness(1), this._damping());
    this._blend = 1;
    this._warned = new Set();
  }

  triggerSquash(impulse) {
    this._squashY.velocity += impulse * 0.45;
    this._squashX.velocity -= impulse * 0.3;
  }

  /**
   * @param {string} poseKey
   * @param {object} params
   */
  setPose(poseKey, params) {
    if (!POSES[poseKey]) {
      this._warn(`unknown pose "${poseKey}", keeping ${this._poseKey}`);
      this._params = params || this._params;
      return;
    }
    if (poseKey !== this._poseKey) {
      this._poseKey = poseKey;
      this._pose = POSES[poseKey];
      this._blend = this._pose.blend ?? 1;
      for (const s of Object.values(this._springs)) {
        s.stiffness = this._stiffness(this._blend);
        s.damping = this._damping();
      }
      if (this.rig?.setPoseVariant) this.rig.setPoseVariant(this._pose.variant || null);
    }
    this._params = params || {};
    if (this._params.panting) this._pantTime = this.cfg.animation?.pantingDuration ?? 4;
  }

  /** @param {number} dt @param {object} [stateInfo] */
  update(dt, stateInfo) {
    if (!isFinite(dt) || dt <= 0) return;
    if (stateInfo) {
      const poseKey = mapStateToPose(stateInfo.state);
      this.setPose(poseKey, {
        speed: Math.abs(stateInfo.vx || 0),
        facing: stateInfo.facing ?? 1,
        grounded: stateInfo.groundY !== null,
        velocity: { x: stateInfo.vx || 0, y: stateInfo.vy || 0 },
        progress: stateInfo.climbProgress || 0,
        panting: (stateInfo.pant || 0) > 0.35,
      });
      if (this.rig?.setGroundDistance) {
        const d = stateInfo.groundY !== null ? Math.max(0, (stateInfo.y || 0) - stateInfo.groundY) : 99;
        this.rig.setGroundDistance(d);
      }
      if (this.rig?.setExpression) {
        const expr = stateInfo.state === 'fall'
          ? 'scared'
          : (stateInfo.state === 'landLight' || stateInfo.state === 'landHeavy' || stateInfo.state === 'stumble')
            ? 'surprised'
            : (stateInfo.pant || 0) > 0.35
              ? 'panting'
              : 'neutral';
        this.rig.setExpression(expr);
      }
    }

    this._time += dt;
    const p = this._params;
    const pose = this._pose;
    const speed = Math.abs(p.speed || 0);
    const facing = p.facing >= 0 ? 1 : -1;

    if (this.rig?.setFacing) this.rig.setFacing(facing);

    // ------- cycles -------
    const cyc = pose.cycle || { type: 'none' };
    const cycleSpeedMultiplier = this.cfg.animation?.cycleSpeedMultiplier ?? 1;
    if (cyc.type !== 'none' && speed > 0.01) {
      this._phase += (speed * dt * cycleSpeedMultiplier) / (cyc.strideLength || 1);
    }

    // ------- targets -------
    const tgt = {};
    for (const k of JOINT_KEYS) tgt[k] = (pose[k] ?? 0) * D2R;

    if (cyc.type !== 'none') {
      const amp = cyc.amplitude || {};
      const ph = this._phase * Math.PI * 2;
      const phFar = (this._phase + (cyc.phaseOffsetFar ?? 0.5)) * Math.PI * 2;
      for (const [k, a] of Object.entries(amp)) {
        if (!(k in tgt)) continue;
        const phase = k.endsWith('Far') ? phFar : ph;
        tgt[k] += Math.sin(phase) * a * D2R;
      }
    }

    // Climb interpolates hang -> standing using params.progress
    if (this._poseKey === 'climb') {
      const pr = clamp01(p.progress ?? 0);
      const hang = POSES.hang, stand = POSES.idle;
      for (const k of JOINT_KEYS) {
        const a = (hang[k] ?? 0), b = (stand[k] ?? 0);
        tgt[k] = (a + (b - a) * pr) * D2R;
      }
    }

    // Idle breathing and weight shift
    const idle = this._poseKey === 'idle' || this._poseKey === 'crouch';
    const breathAmt = this.cfg.animation?.breathingAmount ?? 0.02;
    this._breath = Math.sin(this._time * 1.6) * breathAmt;
    if (idle) {
      tgt.torso += this._breath * 0.5;
      const shift = Math.sin(this._time * 0.7) * 0.01;
      this._hipX.setTarget((pose.hipsOffset?.[0] || 0) + shift);
    } else {
      this._hipX.setTarget(pose.hipsOffset?.[0] || 0);
    }
    this._hipY.setTarget(pose.hipsOffset?.[1] || 0);

    // Panting chest pulse
    if (this._pantTime > 0) {
      this._pantTime -= dt;
      const k = 1 + Math.sin(this._time * 12) * 0.02;
      this._squashY.setTarget((pose.squash?.[1] ?? 1) * k);
    } else {
      this._squashY.setTarget(pose.squash?.[1] ?? 1);
    }
    this._squashX.setTarget(pose.squash?.[0] ?? 1);

    // ------- springs -------
    for (const k of JOINT_KEYS) this._springs[k].setTarget(tgt[k]);
    for (const k of JOINT_KEYS) this._springs[k].update(dt);
    this._hipX.update(dt); this._hipY.update(dt);
    this._squashX.update(dt); this._squashY.update(dt);

    // ------- apply -------
    const rig = this.rig;
    if (rig?.joints) {
      for (const k of JOINT_KEYS) {
        const joint = rig.joints[k];
        if (joint) joint.rotation.z = this._springs[k].value;
      }
      if (rig.joints.hips) {
        rig.joints.hips.position.x = this._hipX.value;
        rig.joints.hips.position.y = this._hipY.value;
      }
      if (rig.joints.torso) {
        rig.joints.torso.scale.x = this._squashX.value;
        rig.joints.torso.scale.y = this._squashY.value;
      }
    }
    if (rig?.setSpringTargets) {
      rig.setSpringTargets({ x: p.velocity?.x || 0, y: p.velocity?.y || 0 });
    }
    if (stateInfo && rig?.update) {
      rig.update(dt);
    }
  }

  /** @returns {object} tunables description for DebugPanel */
  getTunables() {
    return {
      globalStiffnessMultiplier: {
        min: 0.2, max: 3, step: 0.05,
        get: () => this.cfg.animation?.globalStiffnessMultiplier ?? 1,
        set: (v) => { if (this.cfg.animation) this.cfg.animation.globalStiffnessMultiplier = v; }
      },
      cycleSpeedMultiplier: {
        min: 0.2, max: 3, step: 0.05,
        get: () => this.cfg.animation?.cycleSpeedMultiplier ?? 1,
        set: (v) => { if (this.cfg.animation) this.cfg.animation.cycleSpeedMultiplier = v; }
      },
      breathingAmount: {
        min: 0, max: 0.1, step: 0.001,
        get: () => this.cfg.animation?.breathingAmount ?? 0.02,
        set: (v) => { if (this.cfg.animation) this.cfg.animation.breathingAmount = v; }
      }
    };
  }

  // ---------- internals ----------
  _stiffness(blend) {
    const base = this.cfg.animation?.springStiffness ?? 120;
    const g = this.cfg.animation?.globalStiffnessMultiplier ?? 1;
    return base * g * (blend || 1);
  }
  _damping() { return this.cfg.animation?.springDamping ?? 14; }
  _warn(m) { if (this._warned.has(m)) return; this._warned.add(m); console.warn(`[PlayerAnimator] ${m}`); }
}

function clamp01(v) { return Math.min(1, Math.max(0, v)); }
