// PlayerAnimator
animator.setPose(poseKey, params)
// params = {
//   speed:number, facing:1|-1, grounded:boolean, fallHeight:number,
//   velocity:{x:number,y:number},
//   progress?:number,   // 0..1, used by climb
//   stateTime?:number,  // seconds since state enter, used by timed poses
//   panting?:boolean    // chest heave driven by animator; Player sets this flag
// }
animator.update(dt)
animator.getTunables() -> {
  globalStiffnessMultiplier, cycleSpeedMultiplier, breathingAmount
} // each = { min, max, step, get(), set(v) }

// CutoutRig additions (beyond section 11)
rig.setGroundDistance(d:number)       // meters above ground, scales contact shadow
rig.setDebug({ pivots:boolean })      // toggles colored pivot dots
rig.getTunables() -> {
  rimStrength, springStiffness, springDamping, zSpacing, pixelsPerMeter
} // same shape as animator.getTunables()

// FaceController
face.setExpression(name, holdSeconds?)  // exact names:
//   neutral, blank, scared, surprised, panting, sad, eyes_closed, look_away
face.update(dt)