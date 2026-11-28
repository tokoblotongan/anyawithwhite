export const ANYA = {
  height: 1.36,
  headRatio: 5,
  headHeight: 1.36 / 5,

  y: {
    sole: 0,
    bootTop: 0.26,
    knee: 0.36,
    hip: 0.64,
    waist: 0.72,
    jacketHem: 0.50,
    shoulder: 1.0,
    neckBase: 1.04,
    collarTop: 1.0396,
    chin: 1.058,
    eyeLine: 1.18,
    crown: 1.33,
    strandTip: 1.36,
  },

  head: { width: 0.215, depth: 0.225, chinClearance: 0.012 },

  body: {
    shoulderWidth: 0.26, jacketWidth: 0.34,
    jacket: {
      halfW: [[0.50,0.170],[0.60,0.164],[0.72,0.155],[0.88,0.158],[0.97,0.145],[1.00,0.125]] as [number, number][],
      halfD: [[0.50,0.120],[0.60,0.113],[0.72,0.105],[0.88,0.105],[0.97,0.095],[1.00,0.085]] as [number, number][],
      exponent: 2.6, hemRound: 0.010, topY: 1.010, topRound: 0.035, cell: 0.008,
    },
    collar: { radiusX: 0.078, radiusZ: 0.072, flare: 0.008, round: 0.008, openRadius: 0.050, openDepth: 0.012 },
    sleeve: { rootX: 0.145, rootY: 0.975, upperLen: 0.19, foreLen: 0.19, abductDeg: 15,
              radius: [0.054, 0.050, 0.047] as [number, number, number], cuffExtra: 0.02, round: 0.010, blend: 0.020, cell: 0.008 },
    hand: { alongArm: 0.055, radii: [0.024, 0.050, 0.018] as [number, number, number], cell: 0.005 },
    legs: { hipX: 0.055, hipY: 0.64, kneeY: 0.36, ankleY: 0.085, ankleZ: -0.035,
            radii: [0.060, 0.047, 0.037] as [number, number, number],
            pelvis: { y: 0.66, halfW: 0.105, halfD: 0.085, halfH: 0.07 }, blend: 0.020, cell: 0.008 },
    boots: { shaftRadius: 0.050, shaftZ: -0.035,
             foot: { length: 0.215, width: 0.088, height: 0.080, toeRound: 0.030, soleThickness: 0.022 }, round: 0.012, cell: 0.007 },
  },

  eye: {
    width: 0.036,
    height: 0.046,
    spacing: 0.098,
    highlightRatio: 0.18,
  },

  palette: {
    skin: 0xe4d3c6,
    jacket: 0xb5483a,
    jacketShadow: 0x7e2f28,
    trousers: 0x2a2628,
    trousersShadow: 0x1b181a,
    boots: 0x3b3735,
    bootsShadow: 0x2a2726,
    hair: '#3B2F2C',
    cord: 0xa89c88,
    outline: 0x2b1b14,
    eye: 0x1e1618,
    skinShadow: 0xb8a89a,
  },

  hairline: {
    keys: [
      [0, 0.66],
      [0.8, 0.66],
      [1.2, 0.52],
      [1.571, 0.38],
      [2.0, 0.20],
      [2.6, 0.06],
      [3.1416, 0.04],
    ] as [number, number][],
    feather: 0.004,
  },

  hair: {
    seed: 11, surfaceOffset: 0.014, thickness: 0.005, segments: 10,
    bangs: { count: 11, azimuthSpan: [-0.85, 0.85] as [number, number], rootT: 0.88, tipY: 1.208,
             widthRoot: 0.030, jitterLen: 0.008, jitterAngle: 0.05, forwardFlare: 0.006, layerStep: 0.003 },
    sides: { countPerSide: 5, azimuthRange: [0.95, 2.1] as [number, number], rootT: 0.80, endY: 1.05,
             widthRoot: 0.040, widthTip: 0.012, flare: 0.012, jitterLen: 0.015, layerStep: 0.003 },
    back:  { count: 7, halfSpan: 1.04, rootT: 0.80, endY: 1.05, widthRoot: 0.040, widthTip: 0.012, flare: 0.012, jitterLen: 0.015, layerStep: 0.003 },
    stray: { rootAz: -1.1, rootT: 0.92, offsets: [[-0.012, 0.020, 0], [-0.030, 0.040, 0], [-0.050, 0.052, 0]] as [number, number, number][], widthRoot: 0.012 },
  },

  toon: { steps: 2, shadowStrength: 0.62 },
  outline: { body: 0.004, face: 0.0025 },
  budget: { drawCalls: 10 },
} as const;
