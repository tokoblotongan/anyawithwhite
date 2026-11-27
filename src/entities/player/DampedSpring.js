/**
 * DampedSpring — stable semi-implicit spring for joint angles and scalar values.
 *
 * Referenced by: public/assets/characters/anya/anya_parts.json
 * (rig spring parameters strength/lag are combined with Config.animation
 *  springStiffness/springDamping; this utility is used by PlayerAnimator
 *  and CutoutRig for hair/jacket sway).
 *
 * Stable at dt up to 0.05. No THREE dependency.
 */

export class DampedSpring {
  /**
   * @param {number} value initial value
   * @param {number} [stiffness]
   * @param {number} [damping]
   */
  constructor(value = 0, stiffness = 120, damping = 14) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  /** @param {number} v */
  set(v) { this.value = v; this.target = v; this.velocity = 0; }

  /** @param {number} v */
  setTarget(v) { this.target = v; }

  /** @param {number} dt seconds, clamped to 0.05 for stability */
  update(dt) {
    if (!isFinite(dt) || dt <= 0) return this.value;
    const h = Math.min(dt, 0.05);
    const omega = Math.sqrt(Math.max(0, this.stiffness));
    const steps = Math.min(128, Math.max(1, Math.ceil(omega * h * 0.8)));
    const subH = h / steps;
    for (let i = 0; i < steps; i++) {
      const a = this.stiffness * (this.target - this.value) - this.damping * this.velocity;
      this.velocity += a * subH;
      this.value += this.velocity * subH;
    }
    if (!isFinite(this.value)) { this.value = this.target; this.velocity = 0; }
    return this.value;
  }
}

/** Angle variant: same math, values treated as radians, no wrapping needed. */
export class AngleSpring extends DampedSpring {}
