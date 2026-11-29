import * as fs from 'fs';
import * as path from 'path';
import * as THREE from 'three';
import { buildObjPartsFromText } from '../src/dev/objMeshBuild';
import type { BakedMeshMeta } from '../src/dev/anyaBakedLoader';

const align4 = (n: number): number => (n + 3) & ~3;

function main(): void {
  const t0 = performance.now();
  const root = process.cwd();
  const objPath = path.resolve(root, process.argv[2] ?? path.join('public', 'ref', 'anya.obj'));
  const outDir = path.resolve(root, process.argv[3] ?? path.join('public', 'anya'));

  if (!fs.existsSync(objPath)) {
    throw new Error(`Berkas OBJ tidak ditemukan: ${objPath}`);
  }

  const objText = fs.readFileSync(objPath, 'utf8');
  const dummyMat = new THREE.MeshBasicMaterial();
  const built = buildObjPartsFromText(objText, dummyMat);
  if (built.meshes.length === 0) {
    throw new Error('Tidak ada mesh pada berkas OBJ');
  }

  const mesh = built.meshes[0];
  const geo = mesh.geometry;
  const posAttr = geo.getAttribute('position') as THREE.BufferAttribute;
  const nrmAttr = geo.getAttribute('normal') as THREE.BufferAttribute;
  const idxAttr = geo.getIndex();
  if (!idxAttr) throw new Error('Geometri hasil las tidak memiliki indeks');

  const vertexCount = posAttr.count;
  const indexCount = idxAttr.count;
  if (vertexCount > 65535) {
    throw new Error(`Jumlah vertex (${vertexCount}) melebihi kapasitas Uint16 (65535)`);
  }

  const box = geo.boundingBox ?? new THREE.Box3().setFromBufferAttribute(posAttr);
  const min: [number, number, number] = [box.min.x, box.min.y, box.min.z];
  const max: [number, number, number] = [box.max.x, box.max.y, box.max.z];
  const range: [number, number, number] = [
    max[0] - min[0],
    max[1] - min[1],
    max[2] - min[2],
  ];

  const qPos = new Int16Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) {
    for (let k = 0; k < 3; k++) {
      const v = k === 0 ? posAttr.getX(i) : k === 1 ? posAttr.getY(i) : posAttr.getZ(i);
      const t = range[k] > 0 ? (v - min[k]) / range[k] : 0.5;
      qPos[i * 3 + k] = Math.max(-32767, Math.min(32767, Math.round(t * 65534 - 32767)));
    }
  }

  const qNrm = new Int8Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) {
    const nx = nrmAttr.getX(i), ny = nrmAttr.getY(i), nz = nrmAttr.getZ(i);
    const len = Math.hypot(nx, ny, nz) || 1;
    qNrm[i * 3] = Math.max(-127, Math.min(127, Math.round((nx / len) * 127)));
    qNrm[i * 3 + 1] = Math.max(-127, Math.min(127, Math.round((ny / len) * 127)));
    qNrm[i * 3 + 2] = Math.max(-127, Math.min(127, Math.round((nz / len) * 127)));
  }

  const qIdx = new Uint16Array(indexCount);
  for (let i = 0; i < indexCount; i++) {
    qIdx[i] = idxAttr.getX(i);
  }

  const posOffset = 0;
  const posLen = qPos.byteLength;
  const nrmOffset = align4(posOffset + posLen);
  const nrmLen = qNrm.byteLength;
  const idxOffset = align4(nrmOffset + nrmLen);
  const idxLen = qIdx.byteLength;
  const totalBinBytes = idxOffset + idxLen;

  const binBuf = Buffer.alloc(totalBinBytes);
  Buffer.from(qPos.buffer, qPos.byteOffset, qPos.byteLength).copy(binBuf, posOffset);
  Buffer.from(qNrm.buffer, qNrm.byteOffset, qNrm.byteLength).copy(binBuf, nrmOffset);
  Buffer.from(qIdx.buffer, qIdx.byteOffset, qIdx.byteLength).copy(binBuf, idxOffset);

  const meta: BakedMeshMeta = {
    version: 1,
    vertexCount,
    indexCount,
    triangleCount: Math.floor(indexCount / 3),
    boundingBox: { min, max },
    quantization: {
      positions: 'int16-bbox-32767',
      normals: 'int8-unit-127',
      indices: 'uint16',
      colors: 'uint8-3',
      skinJoints: 'uint8-4',
      skinWeights: 'uint8-4',
    },
    order: ['positions', 'normals', 'indices'],
    sections: {
      positions: { byteOffset: posOffset, byteLength: posLen },
      normals: { byteOffset: nrmOffset, byteLength: nrmLen },
      indices: { byteOffset: idxOffset, byteLength: idxLen },
      colors: null,
      skin: null,
    },
    optionalParts: {
      colors: false,
      skin: false,
    },
    binByteLength: totalBinBytes,
  };

  fs.mkdirSync(outDir, { recursive: true });
  const jsonPath = path.join(outDir, 'anya.mesh.json');
  const binPath = path.join(outDir, 'anya.mesh.bin');
  const jsonStr = JSON.stringify(meta, null, 2);
  fs.writeFileSync(jsonPath, jsonStr, 'utf8');
  fs.writeFileSync(binPath, binBuf);

  for (const m of built.meshes) m.geometry.dispose();
  for (const o of built.outlines) {
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  }
  dummyMat.dispose();

  const elapsedMs = performance.now() - t0;
  console.log(
    JSON.stringify(
      {
        inputObj: path.relative(root, objPath),
        vertexCount,
        triangleCount: meta.triangleCount,
        jsonPath: path.relative(root, jsonPath),
        jsonBytes: Buffer.byteLength(jsonStr, 'utf8'),
        binPath: path.relative(root, binPath),
        binBytes: binBuf.byteLength,
        optionalParts: meta.optionalParts,
        elapsedMs,
      },
      null,
      2
    )
  );
}

main();
