/**
 * Central configuration store for all tunable gameplay, physics, camera,
 * lighting, fog, post-processing, animation, and arena layout values.
 */

export const Config = {
  renderer: {
    maxPixelRatio: 2,
    toneMappingExposure: 1.05,
    environmentIntensity: 0.22,
  },

  colors: {
    background: 0x101721,
    backdropTop: 0x0b1018,
    backdropBottom: 0x1a2533,
    slateDark: 0x222a33,
    slateMid: 0x303b46,
    slateLight: 0x414e5b,
    nightBlue: 0x141e2b,
    mossGreen: 0x2c3c35,
    mossMuted: 0x364940,
    foregroundBlack: 0x070a0e,
    jacketRed: 0xb8474b,
    skinPale: 0xd5c4bd,
    hairDark: 0x18171c,
    trousersDark: 0x1b2029,
    bootsDark: 0x12151a,
    outlineBrown: 0x2a1d1a,
    boxSlate: 0x3b454f,
    boxTrim: 0x28313a,
    plankWood: 0x363e42,
    plankBroken: 0x23292d,
  },

  physics: {
    fixedHz: 60,
    maxFrameDt: 0.08,
    gravity: -28.0,
    maxFallSpeed: -24.0,
    groundSnapDist: 0.14,
    slopeMaxStepUp: 0.35,
    skinWidth: 0.002,
    raycastStep: 0.02,
  },

  player: {
    spawnX: 2.0,
    spawnY: 0.05,
    width: 0.44,
    depth: 0.44,
    standingHeight: 1.38,
    crouchHeight: 0.92,
    crawlHeight: 0.56,
    outlineWidth: 0.012,

    // Horizontal locomotion
    walkSpeed: 3.1,
    runSpeed: 6.2,
    crouchSpeed: 1.65,
    crawlSpeed: 0.9,
    pushSpeed: 1.5,
    pullSpeed: 1.3,

    walkAccel: 22.0,
    runAccel: 26.0,
    crouchAccel: 16.0,
    crawlAccel: 12.0,
    groundDecel: 24.0,
    airAccel: 14.0,
    airDecel: 4.5,

    // Skid
    skidTriggerSpeed: 4.6,
    skidDuration: 0.24,
    skidDecel: 15.0,

    // Jump & Landing
    jumpVelocity: 10.6,
    jumpCutMultiplier: 0.46,
    coyoteTime: 0.13,
    jumpBufferTime: 0.15,
    landLightHeight: 0.8,
    landHeavyHeight: 2.4,
    stumbleFallHeight: 4.8,
    landLightDuration: 0.12,
    landHeavyDuration: 0.28,
    stumbleDuration: 0.56,

    // Ledge hang & climb
    ledgeGrabWallDist: 0.42,
    ledgeMinDropBelowTop: 0.05,
    ledgeMaxDropBelowTop: 0.55,
    ledgeHangOffsetX: 0.26,
    ledgeHangOffsetY: 1.15,
    climbDuration: 0.44,
    climbStepIn: 0.32,
    climbLedgeCooldown: 0.25,

    // Box grab
    boxGrabRange: 0.58,
    boxGrabVerticalTol: 0.45,
    boxAttachmentGap: 0.06,

    // Panting
    pantRunThreshold: 2.2,
    pantDecayRate: 0.55,
    pantMaxLevel: 1.0,

    // Stealth noise levels (0 to 1)
    noise: {
      idle: 0.02,
      crouch: 0.07,
      crawl: 0.05,
      walk: 0.28,
      run: 0.82,
      skid: 0.92,
      jump: 0.55,
      fall: 0.15,
      landLight: 0.42,
      landHeavy: 0.78,
      stumble: 0.98,
      hang: 0.1,
      climb: 0.36,
      push: 0.64,
      pull: 0.6,
    },
  },

  animation: {
    jointStiffness: 170,
    jointDamping: 20,
    hemStiffness: 120,
    hemDamping: 10,
    hairStiffness: 150,
    hairDamping: 11,
    turnSmoothSpeed: 12.0,
    walkCycleFreq: 8.4,
    runCycleFreq: 12.8,
    crouchCycleFreq: 6.2,
    crawlCycleFreq: 5.4,
    idleBreathFreq: 2.1,
    pantBreathFreq: 5.8,
    headLookYaw: 0.24,
    fallFlailFreq: 14.0,
  },

  camera: {
    fov: 25,
    near: 0.5,
    far: 140,
    distance: 21.0,
    heightOffset: 2.15,
    lookAtHeightOffset: 1.05,
    lookAheadX: 2.4,
    smoothX: 5.5,
    smoothY: 4.5,
    lookAheadSmooth: 3.2,
    foregroundParallax: 0.12,
    farParallax: -0.05,
  },

  light: {
    ambientColor: 0x456384,
    ambientIntensity: 0.32,
    hemiSkyColor: 0x4a6b8c,
    hemiGroundColor: 0x101720,
    hemiIntensity: 0.38,

    // Primary shadow-casting moonlight from upper-left
    dirColor: 0xaac4de,
    dirIntensity: 2.35,
    dirOffsetX: -11,
    dirOffsetY: 15,
    dirOffsetZ: 8,
    shadowBounds: 18,
    shadowMapSize: 2048,
    shadowBias: -0.0004,
    shadowNormalBias: 0.02,
    shadowRadius: 2.6,

    // Flickering overhead pool lamp (cool pale cyan-silver, keeping red jacket unique)
    lampColor: 0xc2d8e8,
    lampIntensity: 7.5,
    lampDistance: 12.0,
    lampDecay: 1.7,
    lampPosX: 35.0,
    lampPosY: 4.2,
    lampPosZ: 1.4,
    lampFlickerSpeed: 13.0,
    lampFlickerAmount: 0.28,
  },

  fog: {
    color: 0x101721,
    density: 0.026,
  },

  postProcessing: {
    bloomStrength: 0.26,
    bloomRadius: 0.42,
    bloomThreshold: 0.78,
    vignetteDarkness: 0.44,
    vignetteOffset: 1.05,
    grainIntensity: 0.045,
    desaturation: 0.24,
    coolTintStrength: 0.16,
    ditherStrength: 0.006,
  },

  arena: {
    floorThickness: 2.0,
    platformDepth: 3.4,
    pitY: -7.5,
    respawnFadeOutMs: 240,
    respawnFadeInMs: 360,
    plankBreakTime: 0.6,
    plankRunMultiplier: 1.85,
    plankCrawlMultiplier: 0.45,
    plankHangMultiplier: 0.4,
    plankRespawnTime: 3.2,
    plankFallGravity: -22.0,

    // Arena sections left to right along Z = 0
    sections: {
      // 1. Flat ground (walk/run)
      startGround: { x: 0, width: 12, topY: 0 },
      // 2a. Small gap, middle landing, 2b. Large gap needing run jump
      midIsland: { x: 14.0, width: 5.5, topY: 0 },
      postGapGround: { x: 23.8, width: 4.2, topY: 0 },
      // 3. Slope up and slope down
      slopeUp: { x0: 28.0, x1: 32.5, yLeft: 0.0, yRight: 1.5, thickness: 2.0 },
      slopeCrest: { x: 32.5, width: 3.0, topY: 1.5 },
      slopeDown: { x0: 35.5, x1: 40.0, yLeft: 1.5, yRight: 0.0, thickness: 2.0 },
      // 4. Low bar (crouch) and very low tunnel (crawl)
      crawlAreaFloor: { x: 40.0, width: 14.0, topY: 0 },
      lowBar: { x: 42.2, width: 1.8, bottomY: 1.04, height: 1.2 },
      lowTunnel: { x: 46.5, width: 5.2, bottomY: 0.66, height: 1.6 },
      // 5. Pushable box + high wall to climb
      boxSpawn: { x: 56.2, y: 0.0, size: 0.92 },
      boxFloor: { x: 54.0, width: 7.5, topY: 0 },
      climbWall: { x: 61.5, width: 4.5, topY: 2.25 },
      // 6. Ledge hang & climb step
      ledgeLowerFloor: { x: 66.0, width: 3.2, topY: 1.1 },
      ledgeHighPlatform: { x: 69.2, width: 4.5, topY: 3.05 },
      // 7. Floating beams with varying spacing
      beams: [
        { x: 75.4, width: 1.5, topY: 3.05, height: 0.45 },
        { x: 79.1, width: 1.3, topY: 3.25, height: 0.45 },
        { x: 83.2, width: 1.4, topY: 2.95, height: 0.45 },
        { x: 87.9, width: 1.3, topY: 3.15, height: 0.45 },
      ],
      // 8. Fragile plank bridge
      bridgeStartAnchor: { x: 91.2, width: 2.2, topY: 3.15 },
      fragileBridge: {
        startX: 93.6,
        plankCount: 5,
        plankWidth: 1.35,
        plankGap: 0.25,
        topY: 3.15,
        height: 0.16,
      },
      // 9. Final overlook before the pit
      endPlatform: { x: 101.8, width: 4.8, topY: 3.15 },
    },

    checkpoints: [
      { x: 2.0, y: 0.05 },
      { x: 24.8, y: 0.05 },
      { x: 54.8, y: 0.05 },
      { x: 70.4, y: 3.1 },
      { x: 92.2, y: 3.2 },
    ],

    depthLayers: {
      foregroundZ: 3.0,
      midBackgroundZ: -4.0,
      farBackgroundZ: -12.0,
      backdropZ: -25.0,
      arenaLength: 120,
    },
  },
};
