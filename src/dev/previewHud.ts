import type * as THREE from 'three';
import { ANYA } from '../character3d/anyaSpec';
import type { BakedMetrics } from './anyaBakedLoader';
import type { ObjMetrics } from './objRig';
import type { HeadRig } from './headRig';
import type { BodyRig } from './bodyRig';
import type { PreviewState } from './previewUI';

export interface HudInput {
  firstFrameMs: number;
  state: PreviewState;
  baked: BakedMetrics;
  obj: ObjMetrics | null;
  headRig: HeadRig | null;
  bodyRig: BodyRig | null;
  renderer: THREE.WebGLRenderer;
  dirLight: THREE.DirectionalLight;
  ambLight: THREE.AmbientLight;
}

export function formatPreviewHud(input: HudInput): string {
  const { firstFrameMs, state, baked, obj, headRig, bodyRig, renderer, dirLight, ambLight } = input;
  const bakeLine = baked.error
    ? `bake: gagal (${baked.error})`
    : baked.loaded
      ? `bake: fetch json ${baked.fetchJsonMs.toFixed(1)} ms, fetch bin ${baked.fetchBinMs.toFixed(1)} ms, geometri ${baked.geometryMs.toFixed(1)} ms, outline ${baked.outlineMs.toFixed(1)} ms, total ${baked.loadMs.toFixed(1)} ms`
      : `bake: memuat...`;
  const bakeMeshLine = baked.loaded
    ? `bake mesh: ${baked.vertexCount} vertex, ${baked.triCount} seg, ${baked.totalBytes} byte\n`
    : '';
  const objLine = !obj
    ? `OBJ: OFF`
    : obj.error
      ? `OBJ: gagal (${obj.error})`
      : obj.loaded
        ? `OBJ: ${obj.vertexCount} vertex, ${obj.triCount} seg, bangun ${obj.buildMs.toFixed(1)} ms, ${obj.drawCalls} draw call`
        : `OBJ: memuat...`;
  let sdfBlock = `Mode SDF lama: OFF`;
  if (state.legacySdf && headRig && bodyRig) {
    const m = headRig.getMetrics();
    const bm = bodyRig.getMetrics();
    sdfBlock =
      `build kepala: ${m.buildMs.toFixed(1)} ms (${state.fastMesher ? 'cepat' : 'standar'})\n` +
      `vertex: ${m.vertexCount}   segitiga: ${m.triCount}\n` +
      `tubuh (x${bm.cellScale}): ${state.body ? `${bm.triCount} seg  build ${bm.buildMs.toFixed(1)} ms` : 'OFF'}\n` +
      `skullTop: ${m.skullTop.toFixed(4)} m   chin: ${m.chinMinY.toFixed(4)} m   tinggi: ${m.headHeight.toFixed(4)} m\n` +
      `celah dagu-kolar: ${m.clearance.toFixed(4)} m (${headRig.getClearanceTag()}, min ${ANYA.head.chinClearance.toFixed(3)} m)`;
  }
  return (
    `halaman siap: ${firstFrameMs.toFixed(1)} ms\n` +
    `${bakeLine}\n` +
    `${bakeMeshLine}` +
    `${objLine}\n` +
    `${sdfBlock}\n` +
    `draw call: ${renderer.info.render.calls}   triangles: ${renderer.info.render.triangles}\n` +
    `cahaya: dir=${dirLight.intensity.toFixed(2)}   amb=${ambLight.intensity.toFixed(2)}`
  );
}
