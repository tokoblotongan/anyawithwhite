import { HEAD_PARAMS } from '../character3d/headSdf';
import { FACE } from '../character3d/faceTexture';
import { ANYA } from '../character3d/anyaSpec';
import {
  TUNER_GROUPS,
  getParamMeta,
  type RangeOverride,
  type SourceKey,
  type TunerEffect,
  type TunerGroupName,
} from './tunerGroups';

export const TUNER_STORAGE_KEY = 'anya.tuner.v1';

export interface ParamSlot {
  id: string;
  axisLabel: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  get: () => number;
  set: (v: number) => void;
}

export interface ParamEntry {
  id: string;
  source: SourceKey;
  sourceKey: string;
  group: TunerGroupName;
  label: string;
  effect: TunerEffect;
  locked: boolean;
  slots: ParamSlot[];
}

export interface ParamTuner {
  getGroups: () => Array<{ name: TunerGroupName; entries: ParamEntry[] }>;
  setSlotValue: (slotId: string, value: number, phase: 'input' | 'change') => void;
  setLocked: (entryId: string, locked: boolean) => void;
  resetEntry: (entryId: string) => void;
  resetAll: () => void;
  lockAllChanged: () => void;
  clearStorage: () => void;
  getChangedJson: () => Record<string, Record<string, unknown>>;
  hasEntryChanged: (entry: ParamEntry) => boolean;
}

function autoRange(v: number, override?: RangeOverride): { min: number; max: number; step: number } {
  if (override) {
    return {
      min: override.min,
      max: override.max,
      step: override.step ?? (Math.abs(v) < 2 ? 0.0005 : 0.01),
    };
  }
  const r = Math.max(Math.abs(v) * 0.5, 0.02);
  return {
    min: Number((v - r).toFixed(6)),
    max: Number((v + r).toFixed(6)),
    step: Math.abs(v) < 2 ? 0.0005 : 0.01,
  };
}

const approxEqual = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-7;

export function createParamTuner(
  onEffect: (effect: TunerEffect, phase: 'input' | 'change') => void
): ParamTuner {
  const sources: Record<SourceKey, Record<string, unknown>> = {
    HEAD_PARAMS: HEAD_PARAMS as unknown as Record<string, unknown>,
    FACE: FACE as unknown as Record<string, unknown>,
    eye: ANYA.eye as unknown as Record<string, unknown>,
    hairline: ANYA.hairline as unknown as Record<string, unknown>,
  };

  const entries: ParamEntry[] = [];
  const slotToEntry = new Map<string, { entry: ParamEntry; slot: ParamSlot }>();
  const entryMap = new Map<string, ParamEntry>();

  const register = (entry: ParamEntry): void => {
    entries.push(entry);
    entryMap.set(entry.id, entry);
    for (const s of entry.slots) slotToEntry.set(s.id, { entry, slot: s });
  };

  for (const src of ['HEAD_PARAMS', 'FACE', 'eye', 'hairline'] as SourceKey[]) {
    const obj = sources[src];
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      const meta = getParamMeta(src, key);
      const idBase = `${src}.${key}`;
      if (typeof val === 'number') {
        register({
          id: idBase,
          source: src,
          sourceKey: key,
          group: meta.group,
          label: meta.label,
          effect: meta.effect,
          locked: false,
          slots: [{
            id: idBase,
            axisLabel: '',
            ...autoRange(val, meta.range),
            defaultValue: val,
            get: () => obj[key] as number,
            set: (v) => { obj[key] = v; },
          }],
        });
      } else if (Array.isArray(val) && val.length === 3 && typeof val[0] === 'number') {
        const vec = val as number[];
        register({
          id: idBase,
          source: src,
          sourceKey: key,
          group: meta.group,
          label: meta.label,
          effect: meta.effect,
          locked: false,
          slots: (['x', 'y', 'z'] as const).map((ax, i) => ({
            id: `${idBase}.${ax}`,
            axisLabel: ax,
            ...autoRange(vec[i], meta.range),
            defaultValue: vec[i],
            get: () => vec[i],
            set: (v) => { vec[i] = v; },
          })),
        });
      } else if (Array.isArray(val) && val.length > 0 && Array.isArray(val[0])) {
        (val as number[][]).forEach((pair, pIdx) => {
          const id = `${idBase}[${pIdx}]`;
          register({
            id,
            source: src,
            sourceKey: key,
            group: meta.group,
            label: `${meta.label} #${pIdx}`,
            effect: meta.effect,
            locked: false,
            slots: (['azimut', 'tinggi'] as const).map((ax, ai) => ({
              id: `${id}.${ax}`,
              axisLabel: ax,
              ...autoRange(pair[ai], meta.pairRanges?.[ai]),
              defaultValue: pair[ai],
              get: () => pair[ai],
              set: (v) => { pair[ai] = v; },
            })),
          });
        });
      }
    }
  }

  const hasEntryChanged = (e: ParamEntry): boolean =>
    e.slots.some((s) => !approxEqual(s.get(), s.defaultValue));

  const getChangedJson = (): Record<string, Record<string, unknown>> => {
    const out: Record<string, Record<string, unknown>> = {};
    let keysChanged = false;
    for (const e of entries) {
      if (!hasEntryChanged(e)) continue;
      if (e.source === 'hairline' && e.sourceKey === 'keys') {
        keysChanged = true;
        continue;
      }
      if (!out[e.source]) out[e.source] = {};
      out[e.source][e.sourceKey] =
        e.slots.length === 1
          ? Number(e.slots[0].get().toFixed(6))
          : e.slots.map((s) => Number(s.get().toFixed(6)));
    }
    if (keysChanged) {
      if (!out.hairline) out.hairline = {};
      out.hairline.keys = (sources.hairline.keys as number[][]).map((p) => [
        Number(p[0].toFixed(6)),
        Number(p[1].toFixed(6)),
      ]);
    }
    return out;
  };

  const save = (): void => {
    try {
      const locks = entries.filter((e) => e.locked).map((e) => e.id);
      window.localStorage.setItem(TUNER_STORAGE_KEY, JSON.stringify({ values: getChangedJson(), locks }));
    } catch { /* abaikan jika diblokir */ }
  };

  try {
    const raw = window.localStorage.getItem(TUNER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { values?: Record<string, Record<string, unknown>>; locks?: string[] };
      const values = parsed.values ?? (parsed as unknown as Record<string, Record<string, unknown>>);
      for (const src of ['HEAD_PARAMS', 'FACE', 'eye', 'hairline'] as SourceKey[]) {
        const patch = values[src];
        if (!patch || typeof patch !== 'object') continue;
        const target = sources[src];
        for (const [k, v] of Object.entries(patch)) {
          if (!(k in target)) continue;
          if (typeof v === 'number' && typeof target[k] === 'number') target[k] = v;
          else if (Array.isArray(v) && Array.isArray(target[k])) {
            const dst = target[k] as unknown[];
            if (typeof v[0] === 'number' && dst.length === v.length) {
              for (let i = 0; i < v.length; i++) dst[i] = v[i];
            } else if (Array.isArray(v[0])) {
              for (let i = 0; i < Math.min(v.length, dst.length); i++) {
                const pd = dst[i] as number[], ps = v[i] as number[];
                if (Array.isArray(pd) && Array.isArray(ps)) { pd[0] = ps[0]; pd[1] = ps[1]; }
              }
            }
          }
        }
      }
      if (Array.isArray(parsed.locks)) {
        for (const id of parsed.locks) {
          const e = entryMap.get(id);
          if (e) e.locked = true;
        }
      }
    }
  } catch { /* abaikan simpanan rusak */ }

  return {
    getGroups: () => TUNER_GROUPS.map((name) => ({ name, entries: entries.filter((e) => e.group === name) })),
    setSlotValue: (slotId, value, phase) => {
      const item = slotToEntry.get(slotId);
      if (!item || item.entry.locked || !Number.isFinite(value)) return;
      item.slot.set(value);
      save();
      onEffect(item.entry.effect, phase);
    },
    setLocked: (entryId, locked) => {
      const e = entryMap.get(entryId);
      if (!e) return;
      e.locked = locked;
      save();
    },
    resetEntry: (entryId) => {
      const e = entryMap.get(entryId);
      if (!e) return;
      for (const s of e.slots) s.set(s.defaultValue);
      save();
      onEffect(e.effect, 'change');
    },
    resetAll: () => {
      const effects = new Set<TunerEffect>();
      for (const e of entries) {
        if (hasEntryChanged(e)) effects.add(e.effect);
        for (const s of e.slots) s.set(s.defaultValue);
        e.locked = false;
      }
      save();
      for (const eff of effects) onEffect(eff, 'change');
    },
    lockAllChanged: () => {
      for (const e of entries) if (hasEntryChanged(e)) e.locked = true;
      save();
    },
    clearStorage: () => {
      try { window.localStorage.removeItem(TUNER_STORAGE_KEY); } catch { /* abaikan */ }
    },
    getChangedJson,
    hasEntryChanged,
  };
}
