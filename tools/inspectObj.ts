import * as fs from 'fs';
import * as path from 'path';

interface BBox {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
}

interface GroupAccumulator {
  name: string;
  kind: 'o' | 'g' | 'ungrouped';
  faceCount: number;
  uniqueVertices: Set<number>;
  min: [number, number, number];
  max: [number, number, number];
}

interface MtlMaterial {
  name: string;
  kd: [number, number, number] | null;
}

class FloatVec3List {
  private data = new Float64Array(4096 * 3);
  private len = 0;

  push(x: number, y: number, z: number): void {
    const needed = (this.len + 1) * 3;
    if (needed > this.data.length) {
      const next = new Float64Array(this.data.length * 2);
      next.set(this.data);
      this.data = next;
    }
    const off = this.len * 3;
    this.data[off] = x;
    this.data[off + 1] = y;
    this.data[off + 2] = z;
    this.len++;
  }

  get count(): number {
    return this.len;
  }

  getX(i: number): number { return this.data[i * 3]; }
  getY(i: number): number { return this.data[i * 3 + 1]; }
  getZ(i: number): number { return this.data[i * 3 + 2]; }
}

function finalizeBBox(min: [number, number, number], max: [number, number, number]): BBox | null {
  if (!Number.isFinite(min[0])) return null;
  return {
    min: [min[0], min[1], min[2]],
    max: [max[0], max[1], max[2]],
    size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]],
  };
}

function expandBox(min: [number, number, number], max: [number, number, number], x: number, y: number, z: number): void {
  if (x < min[0]) min[0] = x;
  if (y < min[1]) min[1] = y;
  if (z < min[2]) min[2] = z;
  if (x > max[0]) max[0] = x;
  if (y > max[1]) max[1] = y;
  if (z > max[2]) max[2] = z;
}

function streamLines(filePath: string, onLine: (line: string) => void): void {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(64 * 1024);
  let carry = '';
  try {
    while (true) {
      const bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead === 0) break;
      const chunk = carry + buf.toString('utf8', 0, bytesRead);
      let start = 0;
      while (true) {
        const nl = chunk.indexOf('\n', start);
        if (nl === -1) break;
        const line = chunk.slice(start, nl).replace(/\r$/, '');
        onLine(line);
        start = nl + 1;
      }
      carry = chunk.slice(start);
    }
    if (carry.length > 0) {
      onLine(carry.replace(/\r$/, ''));
    }
  } finally {
    fs.closeSync(fd);
  }
}

function parseMtlFile(mtlPath: string): { file: string; materials: MtlMaterial[] } {
  const materials: MtlMaterial[] = [];
  let current: MtlMaterial | null = null;
  streamLines(mtlPath, (raw) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const parts = line.split(/\s+/);
    if (parts[0] === 'newmtl') {
      current = { name: parts.slice(1).join(' ') || '(unnamed)', kd: null };
      materials.push(current);
    } else if (parts[0] === 'Kd' && current && parts.length >= 4) {
      const r = Number(parts[1]);
      const g = Number(parts[2]);
      const b = Number(parts[3]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        current.kd = [r, g, b];
      }
    }
  });
  return { file: mtlPath, materials };
}

function run(): void {
  const root = process.cwd();
  const objPath = path.join(root, 'public', 'ref', 'anya.obj');
  const refDir = path.join(root, 'public', 'ref');
  if (!fs.existsSync(objPath)) {
    const refEntries = fs.existsSync(refDir) ? fs.readdirSync(refDir) : [];
    console.log(`Berkas tidak ditemukan: ${path.relative(root, objPath)}`);
    console.log(`Isi public/ref/: ${refEntries.length ? refEntries.join(', ') : '(kosong)'}`);
    return;
  }

  const byteLength = fs.statSync(objPath).size;
  const vertices = new FloatVec3List();
  let vCount = 0;
  let vnCount = 0;
  let vtCount = 0;
  let fCount = 0;
  let coloredVCount = 0;
  let nonFiniteVCount = 0;
  let triFaces = 0;
  let quadFaces = 0;
  let ngonFaces = 0;
  let fanTriangulatedTotal = 0;
  const faceFormatCounts = { vOnly: 0, vVt: 0, vVtVn: 0, vVn: 0 };
  let negativeIndexCount = 0;

  const mtllibs: string[] = [];
  const usemtls: string[] = [];
  const groups: GroupAccumulator[] = [];
  const groupByKey = new Map<string, GroupAccumulator>();
  let currentGroup: GroupAccumulator | null = null;
  let hasExplicitGroups = false;

  const globalMin: [number, number, number] = [Infinity, Infinity, Infinity];
  const globalMax: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  const getOrCreateGroup = (kind: 'o' | 'g' | 'ungrouped', name: string): GroupAccumulator => {
    const key = `${kind}:${name}`;
    let g = groupByKey.get(key);
    if (!g) {
      g = {
        name,
        kind,
        faceCount: 0,
        uniqueVertices: new Set<number>(),
        min: [Infinity, Infinity, Infinity],
        max: [-Infinity, -Infinity, -Infinity],
      };
      groupByKey.set(key, g);
      groups.push(g);
    }
    return g;
  };

  streamLines(objPath, (raw) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const sp = line.search(/\s/);
    const cmd = sp === -1 ? line : line.slice(0, sp);
    const rest = sp === -1 ? '' : line.slice(sp + 1).trim();

    if (cmd === 'v') {
      vCount++;
      const parts = rest.split(/\s+/);
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const z = Number(parts[2]);
      if (parts.length >= 6) coloredVCount++;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) {
        nonFiniteVCount++;
      } else {
        expandBox(globalMin, globalMax, x, y, z);
      }
      vertices.push(x, y, z);
    } else if (cmd === 'vn') {
      vnCount++;
    } else if (cmd === 'vt') {
      vtCount++;
    } else if (cmd === 'mtllib') {
      if (rest) mtllibs.push(rest);
    } else if (cmd === 'usemtl') {
      if (rest) usemtls.push(rest);
    } else if (cmd === 'o' || cmd === 'g') {
      hasExplicitGroups = true;
      currentGroup = getOrCreateGroup(cmd, rest || `(unnamed_${cmd})`);
    } else if (cmd === 'f') {
      fCount++;
      const tokens = rest ? rest.split(/\s+/) : [];
      const nVerts = tokens.length;
      if (nVerts === 3) triFaces++;
      else if (nVerts === 4) quadFaces++;
      else if (nVerts > 4) ngonFaces++;
      if (nVerts >= 3) fanTriangulatedTotal += nVerts - 2;

      const targetGroup = currentGroup ?? getOrCreateGroup('ungrouped', '(ungrouped)');
      targetGroup.faceCount++;

      for (const tok of tokens) {
        const slashes = tok.split('/');
        if (slashes.length === 1) faceFormatCounts.vOnly++;
        else if (slashes.length === 2) faceFormatCounts.vVt++;
        else if (slashes[1] === '') faceFormatCounts.vVn++;
        else faceFormatCounts.vVtVn++;

        const rawIdx = Number.parseInt(slashes[0], 10);
        if (!Number.isFinite(rawIdx) || rawIdx === 0) continue;
        if (rawIdx < 0) negativeIndexCount++;
        const vIdx = rawIdx < 0 ? vertices.count + rawIdx : rawIdx - 1;
        if (vIdx >= 0 && vIdx < vertices.count) {
          targetGroup.uniqueVertices.add(vIdx);
          const x = vertices.getX(vIdx);
          const y = vertices.getY(vIdx);
          const z = vertices.getZ(vIdx);
          if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
            expandBox(targetGroup.min, targetGroup.max, x, y, z);
          }
        }
      }
    }
  });

  const mtlFilesChecked: string[] = [];
  const mtlMaterials: Array<{ file: string; materials: MtlMaterial[] }> = [];
  const candidateMtls = new Set<string>();
  const defaultMtl = path.join(refDir, 'anya.mtl');
  if (fs.existsSync(defaultMtl)) candidateMtls.add(defaultMtl);
  for (const lib of mtllibs) {
    const p = path.join(path.dirname(objPath), lib);
    if (fs.existsSync(p)) candidateMtls.add(p);
  }
  for (const mtlPath of candidateMtls) {
    const parsed = parseMtlFile(mtlPath);
    mtlFilesChecked.push(path.relative(root, mtlPath));
    mtlMaterials.push({ file: path.relative(root, parsed.file), materials: parsed.materials });
  }

  const groupReport = hasExplicitGroups
    ? groups.map((g) => ({
        kind: g.kind,
        name: g.name,
        faceCount: g.faceCount,
        uniqueVertexCount: g.uniqueVertices.size,
        boundingBox: finalizeBBox(g.min, g.max),
      }))
    : 'tidak ada pembagian grup';

  const report = {
    file: path.relative(root, objPath),
    byteLength,
    lineCounts: { v: vCount, vn: vnCount, vt: vtCount, f: fCount },
    coloredVertexCount: coloredVCount,
    nonFiniteVertexCount: nonFiniteVCount,
    mtllib: mtllibs,
    usemtl: usemtls,
    mtlChecked: mtlFilesChecked.length > 0 ? mtlMaterials : 'public/ref/anya.mtl tidak ditemukan',
    groups: groupReport,
    faces: {
      triangles: triFaces,
      quads: quadFaces,
      ngons: ngonFaces,
      fanTriangulatedTotal,
      negativeIndexRefs: negativeIndexCount,
      vertexTokenFormats: faceFormatCounts,
    },
    combinedBoundingBox: finalizeBBox(globalMin, globalMax),
  };

  const outDir = path.join(root, 'tools', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'objInspect.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

run();
