// --- new top-level section ---
rig: {
  assetRoot: '/assets/characters/anya/',
  pixelsPerMeter: 1037,          // 1400 px / 1.35 m
  zSpacing: 0.01,                // manifest z units -> meters
  rimStrength: 0.35,
  rimColor: 0x9ab4d8,
  normalScale: 1,
  outlineColor: '#2A1D1A',
  contactShadowOpacity: 0.35,
  springStiffness: 120,          // mirrors animation default for rig springs
  springDamping: 14,
  placeholderColors: {
    skin: '#E6C6AC',
    jacket: '#B8474B',
    trousers: '#1F1A1C',
    hair: '#1F1A1C',
    boots: '#2B2F33'
  }
},
animation: {
  springStiffness: 120,
  springDamping: 14,
  turnDuration: 0.12,
  blinkMin: 3,
  blinkMax: 6,
  // --- new ---
  globalStiffnessMultiplier: 1,
  cycleSpeedMultiplier: 1,
  breathingAmount: 0.02,
  pantingDuration: 4
},