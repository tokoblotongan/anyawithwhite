import * as THREE from 'three';
import type { MeshData } from './surfaceNets';
import { surfaceNets } from './surfaceNets';
import { surfaceNetsFast } from './surfaceNetsFast';
import { weld, outlineNormals } from './weldSmooth';
import { buildHeadField, HEAD_BOUNDS } from './headSdf';
import { faceUV } from './faceTexture';
import { buildHairAttribute } from './hairAttr';

export function buildHeadGeometry(
  arg?: number | { cell?: number; fast?: boolean }
): {
  geometry: THREE.BufferGeometry;
  data: MeshData;
  outlineNormals: Float32Array;
} {
  let cell = 0.005;
  let fast = false;
  if (typeof arg === 'number') {
    cell = arg;
    fast = false;
  } else if (arg && typeof arg === 'object') {
    cell = arg.cell ?? 0.005;
    fast = arg.fast ?? false;
  }

  let data: MeshData;
  let on: Float32Array;

  if (fast) {
    const raw = surfaceNetsFast(buildHeadField(), HEAD_BOUNDS.min, HEAD_BOUNDS.max, cell, {
      gradientNormals: true,
    });
    data = raw;
    on = new Float32Array(raw.normals);
  } else {
    const raw = surfaceNets(buildHeadField(), HEAD_BOUNDS.min, HEAD_BOUNDS.max, cell);
    data = weld(raw, 1e-5);
    on = outlineNormals(data);
  }

  const count = data.positions.length / 3;
  const uv = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const p: [number, number, number] = [
      data.positions[i * 3],
      data.positions[i * 3 + 1],
      data.positions[i * 3 + 2],
    ];
    const [u, v] = faceUV(p);
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }

  const aHair = buildHairAttribute(data.positions);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aOutlineNormal', new THREE.BufferAttribute(on, 3));
  geo.setAttribute('aHair', new THREE.BufferAttribute(aHair, 1));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return { geometry: geo, data, outlineNormals: on };
}
