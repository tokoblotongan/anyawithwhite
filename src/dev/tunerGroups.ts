export const TUNER_GROUPS = [
  'Dagu dan rahang',
  'Tengkorak',
  'Mata',
  'Alis',
  'Hidung',
  'Mulut',
  'Garis rambut',
  'Lainnya',
] as const;

export type TunerGroupName = (typeof TUNER_GROUPS)[number];
export type TunerEffect = 'mesh' | 'face' | 'hair';
export type SourceKey = 'HEAD_PARAMS' | 'FACE' | 'eye' | 'hairline';

export interface RangeOverride {
  min: number;
  max: number;
  step?: number;
}

export interface ParamMeta {
  group: TunerGroupName;
  label: string;
  effect: TunerEffect;
  range?: RangeOverride;
  pairRanges?: [RangeOverride, RangeOverride];
}

const META: Record<string, ParamMeta> = {
  // Dagu dan rahang
  'HEAD_PARAMS.jawCenter': { group: 'Dagu dan rahang', label: 'Pusat rahang', effect: 'mesh' },
  'HEAD_PARAMS.jawRadii': { group: 'Dagu dan rahang', label: 'Radius rahang', effect: 'mesh' },
  'HEAD_PARAMS.chinCenter': { group: 'Dagu dan rahang', label: 'Pusat dagu', effect: 'mesh' },
  'HEAD_PARAMS.chinRadius': { group: 'Dagu dan rahang', label: 'Radius dagu', effect: 'mesh' },
  'HEAD_PARAMS.chinK': { group: 'Dagu dan rahang', label: 'Kehalusan dagu (K)', effect: 'mesh' },
  'HEAD_PARAMS.faceK': { group: 'Dagu dan rahang', label: 'Kehalusan rahang (K)', effect: 'mesh' },

  // Tengkorak
  'HEAD_PARAMS.skullTop': { group: 'Tengkorak', label: 'Puncak tengkorak', effect: 'mesh' },
  'HEAD_PARAMS.craniumCenter': { group: 'Tengkorak', label: 'Pusat kranium', effect: 'mesh' },
  'HEAD_PARAMS.craniumRadii': { group: 'Tengkorak', label: 'Radius kranium', effect: 'mesh' },

  // Mata
  'eye.width': { group: 'Mata', label: 'Lebar mata', effect: 'face' },
  'eye.height': { group: 'Mata', label: 'Tinggi mata', effect: 'face' },
  'eye.spacing': { group: 'Mata', label: 'Jarak mata', effect: 'face' },
  'eye.highlightRatio': {
    group: 'Mata',
    label: 'Rasio kilau mata',
    effect: 'face',
    range: { min: 0.02, max: 0.5, step: 0.005 },
  },

  // Hidung
  'HEAD_PARAMS.noseCenter': { group: 'Hidung', label: 'Pusat hidung', effect: 'mesh' },
  'HEAD_PARAMS.noseRadius': { group: 'Hidung', label: 'Radius hidung', effect: 'mesh' },
  'HEAD_PARAMS.noseK': { group: 'Hidung', label: 'Kehalusan hidung (K)', effect: 'mesh' },

  // Garis rambut
  'hairline.keys': {
    group: 'Garis rambut',
    label: 'Kunci garis rambut',
    effect: 'hair',
    pairRanges: [
      { min: 0, max: 3.1416, step: 0.01 },
      { min: 0, max: 1, step: 0.005 },
    ],
  },
  'hairline.feather': {
    group: 'Garis rambut',
    label: 'Lebar transisi rambut',
    effect: 'hair',
    range: { min: 0.0005, max: 0.05, step: 0.0005 },
  },

  // Lainnya (telinga, leher, proyeksi wajah)
  'HEAD_PARAMS.hairThickness': { group: 'Lainnya', label: 'Tebal rambut (SDF)', effect: 'mesh' },
  'HEAD_PARAMS.earRadii': { group: 'Lainnya', label: 'Radius telinga', effect: 'mesh' },
  'HEAD_PARAMS.earX': { group: 'Lainnya', label: 'Posisi X telinga', effect: 'mesh' },
  'HEAD_PARAMS.earY': { group: 'Lainnya', label: 'Posisi Y telinga', effect: 'mesh' },
  'HEAD_PARAMS.earZ': { group: 'Lainnya', label: 'Posisi Z telinga', effect: 'mesh' },
  'HEAD_PARAMS.earK': { group: 'Lainnya', label: 'Kehalusan telinga (K)', effect: 'mesh' },
  'HEAD_PARAMS.neckA': { group: 'Lainnya', label: 'Leher titik atas', effect: 'mesh' },
  'HEAD_PARAMS.neckB': { group: 'Lainnya', label: 'Leher titik bawah', effect: 'mesh' },
  'HEAD_PARAMS.neckRa': { group: 'Lainnya', label: 'Radius atas leher', effect: 'mesh' },
  'HEAD_PARAMS.neckRb': { group: 'Lainnya', label: 'Radius bawah leher', effect: 'mesh' },
  'HEAD_PARAMS.neckK': { group: 'Lainnya', label: 'Kehalusan leher (K)', effect: 'mesh' },
  'HEAD_PARAMS.neckCapY': { group: 'Lainnya', label: 'Batas potong leher (Y)', effect: 'mesh' },
  'FACE.width': { group: 'Lainnya', label: 'Lebar proyeksi wajah', effect: 'face' },
  'FACE.height': { group: 'Lainnya', label: 'Tinggi proyeksi wajah', effect: 'face' },
  'FACE.centerY': { group: 'Lainnya', label: 'Pusat Y proyeksi wajah', effect: 'face' },
  'FACE.minZ': { group: 'Lainnya', label: 'Batas Z minimum wajah', effect: 'face' },
};

function defaultEffect(source: SourceKey): TunerEffect {
  if (source === 'HEAD_PARAMS') return 'mesh';
  if (source === 'hairline') return 'hair';
  return 'face';
}

export function getParamMeta(source: SourceKey, key: string): ParamMeta {
  const full = `${source}.${key}`;
  const found = META[full];
  if (found) return found;
  return {
    group: 'Lainnya',
    label: `${key} (${source})`,
    effect: defaultEffect(source),
  };
}
