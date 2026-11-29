import * as fs from 'fs';
import * as path from 'path';
import * as THREE from 'three';
import { buildObjPartsFromText } from '../src/dev/objMeshBuild';
import { decodeBakedMesh, type BakedMeshMeta } from '../src/dev/anyaBakedLoader';

function main(): void {
  const root = process.cwd();
  const objPath = path.resolve(root, process.argv[2] ?? path.join('public', 'ref', 'anya.obj'));
  const bakeDir = path.resolve(root, process.argv[3] ?? path.join('public', 'anya'));
  const jsonPath = path.join(bakeDir, 'anya.mesh.json');
  const binPath = path.join(bakeDir, 'anya.mesh.bin');

  const meta = JSON.parse(fs.readFileSync(jsonPath, 'utf8')) as BakedMeshMeta;
  const binNode = fs.readFileSync(binPath);
  const binAb = binNode.buffer.slice(binNode.byteOffset, binNode.byteOffset + binNode.byteLength);
  const decoded = decodeBakedMesh(meta, binAb);

  const objText = fs.readFileSync(objPath, 'utf8');
  const dummyMat = new THREE.MeshBasicMaterial();
  const built = buildObjPartsFromText(objText, dummyMat);
  const refGeo = built.meshes[0].geometry;

  const refPos = refGeo.getAttribute('position') as THREE.BufferAttribute;
  const refNrm = refGeo.getAttribute('normal') as THREE.BufferAttribute;
  const refIdx = refGeo.getIndex()!;

  const bakPos = decoded.geometry.getAttribute('position') as THREE.BufferAttribute;
  const bakNrm = decoded.geometry.getAttribute('normal') as THREE.BufferAttribute;
  const bakIdx = decoded.geometry.getIndex()!;

  let indexMismatchCount = 0;
  const minIdx = Math.min(refIdx.count, bakIdx.count);
  for (let i = 0; i < minIdx; i++) {
    if (refIdx.getX(i) !== bakIdx.getX(i)) indexMismatchCount++;
  }

  const count = Math.min(refPos.count, bakPos.count);
  let maxPosErrM = 0;
  let sumPosErrM = 0;
  let maxNormalAngleDeg = 0;

  for (let i = 0; i < count; i++) {
    const dx = refPos.getX(i) - bakPos.getX(i);
    const dy = refPos.getY(i) - bakPos.getY(i);
    const dz = refPos.getZ(i) - bakPos.getZ(i);
    const err = Math.hypot(dx, dy, dz);
    if (err > maxPosErrM) maxPosErrM = err;
    sumPosErrM += err;

    const rnx = refNrm.getX(i), rny = refNrm.getY(i), rnz = refNrm.getZ(i);
    const bnx = bakNrm.getX(i), bny = bakNrm.getY(i), bnz = bakNrm.getZ(i);
    const rLen = Math.hypot(rnx, rny, rnz) || 1;
    const bLen = Math.hypot(bnx, bny, bnz) || 1;
    const dot = Math.max(
      -1,
      Math.min(1, (rnx * bnx + rny * bny + rnz * bnz) / (rLen * bLen))
    );
    const deg = (Math.acos(dot) * 180) / Math.PI;
    if (deg > maxNormalAngleDeg) maxNormalAngleDeg = deg;
  }

  const report = {
    refVertexCount: refPos.count,
    bakedVertexCount: bakPos.count,
    vertexCountMatch: refPos.count === bakPos.count,
    refTriangleCount: refIdx.count / 3,
    bakedTriangleCount: bakIdx.count / 3,
    triangleCountMatch: refIdx.count === bakIdx.count,
    indexMismatchCount,
    maxPositionErrorMeters: maxPosErrM,
    meanPositionErrorMeters: count > 0 ? sumPosErrM / count : 0,
    maxNormalAngleErrorDeg: maxNormalAngleDeg,
  };

  decoded.geometry.dispose();
  for (const m of built.meshes) m.geometry.dispose();
  for (const o of built.outlines) {
    o.geometry.dispose();
    (o.material as THREE.Material).dispose();
  }
  dummyMat.dispose();

  console.log(JSON.stringify(report, null, 2));
}

main();
