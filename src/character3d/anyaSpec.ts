// Sumber kebenaran ukuran dan warna Anya. Satuan meter.
export const ANYA = {
  height: 1.36,            // bounding box seluruh model, toleransi 0.01
  headRatio: 5,            // tinggi badan / tinggi kepala
  headHeight: 1.36 / 5,    // 0.272, dagu sampai puncak rambut

  y: {
    sole: 0,
    bootTop: 0.26,
    knee: 0.36,
    hip: 0.64,
    waist: 0.72,           // tali di pinggang
    jacketHem: 0.50,       // jaket oversized, menutupi pinggul
    shoulder: 1.0,
    neckBase: 1.04,
    collarTop: 1.045,      // kerah tinggi, tapi di bawah dagu
    chin: 1.058,
    eyeLine: 1.18,         // sedikit di bawah tengah kepala (anak-anak)
    crown: 1.33,           // puncak massa rambut
    strandTip: 1.36,       // helai mencuat, tidak boleh lebih tinggi
  },

  head: { width: 0.215, depth: 0.225, chinClearance: 0.012 },
  body: { shoulderWidth: 0.26, jacketWidth: 0.34 },

  eye: {
    width: 0.036,          // besar, gelap, datar
    height: 0.046,
    spacing: 0.098,        // jarak antar pusat mata
    highlightRatio: 0.18,  // satu highlight kecil
  },

  palette: {                // desaturasi, jaket satu-satunya aksen hangat
    skin: 0xe4d3c6,
    jacket: 0xb5483a,
    jacketShadow: 0x7e2f28,
    trousers: 0x2a2628,
    boots: 0x3b3735,
    hair: 0x3a2a28,
    cord: 0xa89c88,
    outline: 0x2b1b14,      // cokelat tua, bukan hitam
    eye: 0x1e1618,
  },

  toon: { steps: 2, shadowStrength: 0.62 },
  outline: { body: 0.004, face: 0.0025 },   // tebal dalam meter, tipis
  budget: { drawCalls: 10 },
} as const;
