physics: {
  fixedStep: 1 / 60,
  gravity: 22,
  maxFallSpeed: 18,
  // --- new for PhysicsSystem ---
  skin: 0.01,            // penetration skin (m)
  groundProbe: 0.05,     // ground probe distance (m)
  cellSize: 2,           // spatial hash cell size (m)
  maxStep: 0.25,         // max sub-step distance (m)
  slopeMaxAngleDeg: 50,  // slopes steeper than this block movement
},