import * as THREE from 'three';
import type { MeshData } from './surfaceNets';
import { surfaceNets } from './surfaceNets';
import { weld, outlineNormals } from './weldSmooth';
import { buildHeadField, HEAD_BOUNDS } from './headSdf';
import { faceUV } from './faceTexture';

export function buildHeadGeometry(cell = 0.005): {
  geometry: THREE.BufferGeometry;
  data: MeshData;
  outlineNormals: Float32Array;
} {
  const raw = surfaceNets(buildHeadField(), HEAD_BOUNDS.min, HEAD_BOUNDS.max, cell);
  const data = weld(raw, 1e-5);
  const on = outlineNormals(data);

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

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aOutlineNormal', new THREE.BufferAttribute(on, 3));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return { geometry: geo, data, outlineNormals: on };
}
