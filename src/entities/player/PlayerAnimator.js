/**
 * Procedural spring-driven animator for CutoutRig:
 * maps PlayerState poses to damped joint springs, secondary cloth/hair motion,
 * 0.12s scale.x mirror turn squash, face expressions, pose variants,
 * squash-and-stretch impulses, and floor contact shadow scaling.
 */
import * as THREE from 'three';
import { Config } from '../../core/Config.js';
import { Spring } from '../../utils/Spring.js';
import { PlayerState } from './PlayerStates.js';

export class PlayerAnimator {
  /**
   * @param {import('./CutoutRig.js').CutoutRig} rig
   */
  constructor(rig) {
    this.rig = rig;
    const a = Config.animation;
    const c = Config.character;
    const jS = a.jointStiffness;
    const jD = a.jointDamping;

    this.springs = {
      pelvisY: new Spring(0.68, jS, jD),
      torsoLean: new Spring(0, jS, jD),
      headPitch: new Spring(0, jS, jD),
      lHip: new Spring(0, jS, jD),
      lKnee: new Spring(0, jS, jD),
      rHip: new Spring(0, jS, jD),
      rKnee: new Spring(0, jS, jD),
      lShoulder: new Spring(0, jS, jD),
      lElbow: new Spring(0, jS, jD),
      rShoulder: new Spring(0, jS, jD),
      rElbow: new Spring(0, jS, jD),
      hemBack: new Spring(0, c.hemBackStiffness, c.hemBackDamping),
      hemFront: new Spring(0, c.hemFrontStiffness, c.hemFrontDamping),
      hairBack: new Spring(0, c.hairBackStiffness, c.hairBackDamping),
      strayHair: new Spring(0, c.hairStrayStiffness, c.hairStrayDamping),
      squashY: new Spring(1, 210, 18),
    };

    this._facingScaleX = 1;
    this._turnStartScaleX = 1;
    this._turnTargetScaleX = 1;
    this._turnElapsed = 1;
    this._cycle = 0;
  }

  triggerSquash(impulse) {
    this.springs.squashY.impulse(impulse);
  }

  _syncSpringTunables() {
    const a = Config.animation;
    const c = Config.character;
    for (const key of [
      'pelvisY',
      'torsoLean',
      'headPitch',
      'lHip',
      'lKnee',
      'rHip',
      'rKnee',
      'lShoulder',
      'lElbow',
      'rShoulder',
      'rElbow',
    ]) {
      this.springs[key].stiffness = a.jointStiffness;
      this.springs[key].damping = a.jointDamping;
    }
    this.springs.hemBack.stiffness = c.hemBackStiffness;
    this.springs.hemBack.damping = c.hemBackDamping;
    this.springs.hemFront.stiffness = c.hemFrontStiffness;
    this.springs.hemFront.damping = c.hemFrontDamping;
    this.springs.hairBack.stiffness = c.hairBackStiffness;
    this.springs.hairBack.damping = c.hairBackDamping;
    this.springs.strayHair.stiffness = c.hairStrayStiffness;
    this.springs.strayHair.damping = c.hairStrayDamping;
  }

  _computePose(dt, s) {
    const a = Config.animation;
    const absVx = Math.abs(s.vx);
    const pose = {
      pelvisY: 0.68,
      torsoLean: 0,
      headPitch: 0,
      lHip: 0,
      lKnee: 0,
      rHip: 0,
      rKnee: 0,
      lShoulder: 0,
      lElbow: 0.15,
      rShoulder: 0,
      rElbow: 0.15,
    };

    if (s.state === PlayerState.IDLE || s.state === PlayerState.LAND_LIGHT) {
      const freq = s.pant > 0.25 ? a.pantBreathFreq : a.idleBreathFreq;
      const amp = 0.012 + s.pant * 0.025;
      const breath = Math.sin(s.time * freq);
      pose.pelvisY = 0.675 + breath * amp * 0.5;
      pose.torsoLean = -0.04 + breath * amp * 1.6;
      pose.headPitch = -breath * amp * 1.1;
      pose.lHip = 0.05;
      pose.lKnee = -0.08;
      pose.rHip = -0.04;
      pose.rKnee = -0.04;
      pose.lShoulder = -0.06;
      pose.rShoulder = 0.06;
      pose.lElbow = 0.22;
      pose.rElbow = 0.22;
    } else if (s.state === PlayerState.WALK) {
      this._cycle += dt * a.walkCycleFreq * Math.max(0.55, Math.min(1.2, absVx / Config.player.walkSpeed));
      const ph = this._cycle;
      pose.pelvisY = 0.67 + Math.abs(Math.sin(ph)) * 0.035;
      pose.torsoLean = -0.09;
      pose.headPitch = 0.04;
      pose.lHip = Math.sin(ph) * 0.56;
      pose.rHip = Math.sin(ph + Math.PI) * 0.56;
      pose.lKnee = Math.min(0, -Math.max(0, Math.cos(ph)) * 0.72 - 0.1);
      pose.rKnee = Math.min(0, -Math.max(0, Math.cos(ph + Math.PI)) * 0.72 - 0.1);
      pose.lShoulder = Math.sin(ph + Math.PI) * 0.42;
      pose.rShoulder = Math.sin(ph) * 0.42;
      pose.lElbow = 0.35 + Math.max(0, pose.lShoulder) * 0.35;
      pose.rElbow = 0.35 + Math.max(0, pose.rShoulder) * 0.35;
    } else if (s.state === PlayerState.RUN) {
      this._cycle += dt * a.runCycleFreq * Math.max(0.7, Math.min(1.25, absVx / Config.player.runSpeed));
      const ph = this._cycle;
      pose.pelvisY = 0.63 + Math.abs(Math.sin(ph)) * 0.065;
      pose.torsoLean = -0.26;
      pose.headPitch = 0.16;
      pose.lHip = Math.sin(ph) * 0.92;
      pose.rHip = Math.sin(ph + Math.PI) * 0.92;
      pose.lKnee = Math.min(0, -Math.max(0, Math.cos(ph)) * 1.18 - 0.12);
      pose.rKnee = Math.min(0, -Math.max(0, Math.cos(ph + Math.PI)) * 1.18 - 0.12);
      pose.lShoulder = Math.sin(ph + Math.PI) * 0.85;
      pose.rShoulder = Math.sin(ph) * 0.85;
      pose.lElbow = 0.95;
      pose.rElbow = 0.95;
    } else if (s.state === PlayerState.SKID) {
      Object.assign(pose, {
        pelvisY: 0.56, torsoLean: 0.24, headPitch: -0.14,
        lHip: 0.62, lKnee: -0.35, rHip: -0.42, rKnee: -0.58,
        lShoulder: -0.65, rShoulder: 0.52, lElbow: 0.45, rElbow: 0.45,
      });
    } else if (s.state === PlayerState.CROUCH) {
      const moving = absVx > 0.15;
      if (moving) this._cycle += dt * a.crouchCycleFreq;
      const ph = this._cycle;
      const stride = moving ? Math.sin(ph) * 0.42 : 0;
      Object.assign(pose, {
        pelvisY: 0.44 + (moving ? Math.abs(Math.sin(ph)) * 0.025 : 0),
        torsoLean: -0.48, headPitch: 0.38,
        lHip: 0.68 + stride, lKnee: -1.25, rHip: 0.62 - stride, rKnee: -1.2,
        lShoulder: 0.25 - stride * 0.5, rShoulder: 0.25 + stride * 0.5, lElbow: 0.85, rElbow: 0.85,
      });
    } else if (s.state === PlayerState.CRAWL) {
      const moving = absVx > 0.1;
      if (moving) this._cycle += dt * a.crawlCycleFreq;
      const ph = this._cycle;
      const swing = moving ? Math.sin(ph) * 0.48 : 0;
      Object.assign(pose, {
        pelvisY: 0.22, torsoLean: -1.32, headPitch: 1.05,
        lHip: 0.85 + swing, lKnee: -1.55, rHip: 0.85 - swing, rKnee: -1.55,
        lShoulder: 1.15 - swing, rShoulder: 1.15 + swing, lElbow: 0.3, rElbow: 0.3,
      });
    } else if (s.state === PlayerState.JUMP) {
      Object.assign(pose, {
        pelvisY: 0.7, torsoLean: -0.14, headPitch: 0.06,
        lHip: 0.65, lKnee: -0.95, rHip: -0.25, rKnee: -0.45,
        lShoulder: 1.1, rShoulder: -0.45, lElbow: 0.45, rElbow: 0.55,
      });
    } else if (s.state === PlayerState.FALL) {
      const flail = Math.sin(s.time * a.fallFlailFreq);
      Object.assign(pose, {
        pelvisY: 0.69, torsoLean: 0.08, headPitch: -0.12,
        lHip: 0.35 + flail * 0.12, lKnee: -0.65, rHip: -0.15 - flail * 0.12, rKnee: -0.55,
        lShoulder: 1.45 + flail * 0.32, rShoulder: 1.25 - flail * 0.32, lElbow: 0.35, rElbow: 0.35,
      });
    } else if (s.state === PlayerState.LAND_HEAVY) {
      Object.assign(pose, {
        pelvisY: 0.42, torsoLean: -0.45, headPitch: 0.25,
        lHip: 0.78, lKnee: -1.35, rHip: 0.64, rKnee: -1.2,
        lShoulder: 0.42, rShoulder: -0.35, lElbow: 0.7, rElbow: 0.7,
      });
    } else if (s.state === PlayerState.STUMBLE) {
      Object.assign(pose, {
        pelvisY: 0.35, torsoLean: -0.82, headPitch: 0.45,
        lHip: 0.9, lKnee: -1.45, rHip: -0.25, rKnee: -0.85,
        lShoulder: 1.1, rShoulder: 0.95, lElbow: 0.6, rElbow: 0.6,
      });
    } else if (s.state === PlayerState.HANG) {
      const sway = Math.sin(s.time * 2.4) * 0.05;
      Object.assign(pose, {
        pelvisY: 0.56, torsoLean: -0.06, headPitch: 0.22,
        lHip: 0.14 + sway, lKnee: -0.25, rHip: -0.05 + sway, rKnee: -0.35,
        lShoulder: 2.85, rShoulder: 2.85, lElbow: 0.15, rElbow: 0.15,
      });
    } else if (s.state === PlayerState.CLIMB) {
      const p = s.climbProgress || 0;
      Object.assign(pose, {
        pelvisY: THREE.MathUtils.lerp(0.48, 0.66, p),
        torsoLean: -0.52 * (1 - p * 0.6),
        headPitch: 0.28 * (1 - p),
        lHip: THREE.MathUtils.lerp(0.85, 0.25, p),
        lKnee: THREE.MathUtils.lerp(-1.35, -0.4, p),
        rHip: THREE.MathUtils.lerp(0.4, -0.1, p),
        rKnee: THREE.MathUtils.lerp(-0.9, -0.2, p),
        lShoulder: THREE.MathUtils.lerp(2.4, 0.5, p),
        rShoulder: THREE.MathUtils.lerp(2.4, 0.5, p),
        lElbow: 0.9, rElbow: 0.9,
      });
    } else if (s.state === PlayerState.PUSH || s.state === PlayerState.PULL) {
      const moving = absVx > 0.08;
      if (moving) this._cycle += dt * 6.5;
      const stride = moving ? Math.sin(this._cycle) * 0.46 : 0.15;
      const isPush = s.state === PlayerState.PUSH;
      Object.assign(pose, {
        pelvisY: 0.58,
        torsoLean: isPush ? -0.42 : 0.24,
        headPitch: isPush ? 0.22 : -0.1,
        lHip: 0.25 + stride, lKnee: -0.55, rHip: -0.15 - stride, rKnee: -0.45,
        lShoulder: 1.48, rShoulder: 1.48,
        lElbow: isPush ? 0.28 : 0.12, rElbow: isPush ? 0.28 : 0.12,
      });
    }
    return pose;
  }

  _resolvePoseVariant(state) {
    const preview = Config.character.previewPoseVariant;
    if (preview && preview !== 'auto') {
      return preview === 'base' ? null : preview;
    }
    if (state === PlayerState.CRAWL) return 'crawl';
    if (state === PlayerState.HANG) return 'hang';
    if (state === PlayerState.PUSH || state === PlayerState.PULL) return 'push';
    return null;
  }

  _stepFacingScale(dt, facing) {
    const target = facing >= 0 ? 1 : -1;
    if (target !== this._turnTargetScaleX) {
      this._turnStartScaleX = this._facingScaleX;
      this._turnTargetScaleX = target;
      this._turnElapsed = 0;
    }
    const dur = Math.max(0.02, Config.character.turnDuration || 0.12);
    if (this._turnElapsed < dur) {
      this._turnElapsed = Math.min(dur, this._turnElapsed + dt);
      const t = this._turnElapsed / dur;
      const smooth = t * t * (3 - 2 * t);
      this._facingScaleX = THREE.MathUtils.lerp(this._turnStartScaleX, this._turnTargetScaleX, smooth);
    } else {
      this._facingScaleX = this._turnTargetScaleX;
    }
    const minAbs = Config.character.minSquashScaleX || 0.04;
    if (Math.abs(this._facingScaleX) < minAbs) {
      return this._facingScaleX >= 0 ? minAbs : -minAbs;
    }
    return this._facingScaleX;
  }

  update(dt, s) {
    const clampedDt = Math.min(dt, 0.05);
    this._syncSpringTunables();

    const mirrorX = this._stepFacingScale(clampedDt, s.facing);
    this.rig.facingGroup.rotation.y = 0;
    this.rig.head.rotation.y = 0;

    this.rig.setPoseVariant(this._resolvePoseVariant(s.state));
    this.rig.faceController?.update(clampedDt, s);

    const p = this._computePose(clampedDt, s);
    const basePpm = this.rig._builtPpm || 220;
    const ppmScale = basePpm / Math.max(80, Config.character.pixelsPerMeter || basePpm);
    this.rig.pelvis.position.y = this.springs.pelvisY.step(clampedDt, p.pelvisY) * ppmScale;
    this.rig.torso.rotation.z = this.springs.torsoLean.step(clampedDt, p.torsoLean);
    this.rig.head.rotation.z = this.springs.headPitch.step(clampedDt, p.headPitch);

    this.rig.leftLeg.hip.rotation.z = this.springs.lHip.step(clampedDt, p.lHip);
    this.rig.leftLeg.knee.rotation.z = this.springs.lKnee.step(clampedDt, p.lKnee);
    this.rig.rightLeg.hip.rotation.z = this.springs.rHip.step(clampedDt, p.rHip);
    this.rig.rightLeg.knee.rotation.z = this.springs.rKnee.step(clampedDt, p.rKnee);

    this.rig.leftArm.shoulder.rotation.z = this.springs.lShoulder.step(clampedDt, p.lShoulder);
    this.rig.leftArm.elbow.rotation.z = this.springs.lElbow.step(clampedDt, p.lElbow);
    this.rig.rightArm.shoulder.rotation.z = this.springs.rShoulder.step(clampedDt, p.rShoulder);
    this.rig.rightArm.elbow.rotation.z = this.springs.rElbow.step(clampedDt, p.rElbow);

    const localForward = s.vx * s.facing;
    const hemLag = THREE.MathUtils.clamp(localForward * 0.085, -0.45, 0.55);
    const vFlare = THREE.MathUtils.clamp(-s.vy * 0.035, -0.2, 0.45);
    this.rig.hemBack.rotation.z = this.springs.hemBack.step(clampedDt, -0.08 - hemLag - vFlare);
    this.rig.hemFront.rotation.z = this.springs.hemFront.step(clampedDt, 0.05 - hemLag * 0.4 + vFlare * 0.5);

    const hairBackTarget = -0.06 - hemLag * 0.72 - THREE.MathUtils.clamp(s.vy * 0.035, -0.24, 0.36);
    const strayTarget = -0.15 - hemLag * 0.95 - THREE.MathUtils.clamp(s.vy * 0.045, -0.32, 0.42);
    if (this.rig.hairBack) {
      this.rig.hairBack.rotation.z = this.springs.hairBack.step(clampedDt, hairBackTarget);
    }
    this.rig.strayHair.rotation.z = this.springs.strayHair.step(clampedDt, strayTarget);

    const sy = THREE.MathUtils.clamp(this.springs.squashY.step(clampedDt, 1), 0.72, 1.28);
    const sxz = 1 / Math.sqrt(sy);
    this.rig.facingGroup.scale.set(sxz * mirrorX, sy, 1);

    this._updateContactShadow(s);
  }

  _updateContactShadow(s) {
    const cs = Config.player.contactShadow;
    const shadow = this.rig.contactShadow;
    const mat = this.rig.contactShadowMat;

    if (s.groundY === null || s.state === PlayerState.HANG || s.state === PlayerState.CLIMB) {
      shadow.visible = false;
      return;
    }

    const heightAboveGround = Math.max(0, s.y - s.groundY);
    const fade = Math.max(0, 1 - heightAboveGround / cs.maxFadeHeight);
    if (fade <= 0.01) {
      shadow.visible = false;
      return;
    }

    shadow.visible = true;
    shadow.position.y = s.groundY - s.y + cs.yOffset;
    const scaleX = (s.state === PlayerState.CRAWL ? 1.35 : 1.0) * (0.65 + 0.35 * fade);
    const scaleZ = 0.7 + 0.3 * fade;
    shadow.scale.set(scaleX, 1, scaleZ);
    mat.opacity = cs.maxOpacity * fade * fade;
  }
}
