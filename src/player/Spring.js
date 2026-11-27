/**
 * Second-order damped spring for procedural animation (joints, cloth hem,
 * hair strand, and squash/stretch).
 */

export class Spring {
  /**
   * @param {number} initial
   * @param {number} stiffness
   * @param {number} damping
   */
  constructor(initial = 0, stiffness = 150, damping = 16) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  /**
   * Advance the spring by dt seconds using semi-implicit Euler integration
   * with sub-stepping for stability at high stiffness.
   * @param {number} dt
   * @param {number} [target]
   * @returns {number}
   */
  step(dt, target = this.target) {
    this.target = target;
    const clampedDt = Math.min(dt, 0.05);
    const subSteps = clampedDt > 0.018 ? 2 : 1;
    const h = clampedDt / subSteps;

    for (let i = 0; i < subSteps; i++) {
      const force = (this.target - this.value) * this.stiffness;
      const damper = -this.velocity * this.damping;
      this.velocity += (force + damper) * h;
      this.value += this.velocity * h;
    }

    return this.value;
  }

  /**
   * Immediately snap value and target, clearing velocity.
   * @param {number} value
   */
  snap(value) {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }

  /**
   * Add an instantaneous impulse to velocity.
   * @param {number} impulse
   */
  impulse(impulse) {
    this.velocity += impulse;
  }
}
