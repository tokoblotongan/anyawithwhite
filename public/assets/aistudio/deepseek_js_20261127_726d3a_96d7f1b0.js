animator.setPose(this.state.name.toLowerCase(), {
  speed: this.velocity.x * this.facing,
  facing: this.facing,
  grounded: this.physicsResult.grounded,
  fallHeight: this.lastFallHeight,
  velocity: { x: this.velocity.x, y: this.velocity.y },
  progress: this.state.name === 'CLIMB' ? this.state.progress01 : undefined,
  stateTime: this.state.time,
  panting: this.pantingTimer > 0
});
animator.update(dt);
rig.update(dt);
rig.setGroundDistance(this.feetAboveGround);   // from physics.getGroundInfo