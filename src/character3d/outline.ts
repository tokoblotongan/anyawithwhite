import * as THREE from 'three';
import type { MeshData } from './surfaceNets';

const OUTLINE_VS = `
attribute vec3 aOutlineNormal;
uniform float uThickness;
void main() {
  vec3 p = position + normalize(aOutlineNormal) * uThickness;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const OUTLINE_FS = `
uniform vec3 uColor;
void main() {
  gl_FragColor = vec4(uColor, 1.0);
}
`;

export function createOutline(
  m: MeshData,
  n: Float32Array,
  thickness: number,
  color: number
): THREE.Mesh {
  if (n.length !== m.positions.length) {
    throw new Error(`Outline normals length ${n.length} !== positions ${m.positions.length}`);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  geo.setAttribute('aOutlineNormal', new THREE.BufferAttribute(n, 3));
  geo.setIndex(new THREE.BufferAttribute(m.indices, 1));

  const r = ((color >> 16) & 0xff) / 255;
  const g = ((color >> 8) & 0xff) / 255;
  const b = (color & 0xff) / 255;

  const mat = new THREE.ShaderMaterial({
    vertexShader: OUTLINE_VS,
    fragmentShader: OUTLINE_FS,
    uniforms: {
      uThickness: { value: thickness },
      uColor: { value: new THREE.Vector3(r, g, b) },
    },
    side: THREE.BackSide,
    toneMapped: false,
    depthWrite: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'outline';
  return mesh;
}
