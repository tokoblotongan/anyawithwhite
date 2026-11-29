import * as fs from 'fs';
import * as path from 'path';

interface CompSummary {
  id: number;
  triangleCount: number;
  vertexCount: number;
  boundingBox: { min: [number, number, number]; max: [number, number, number] };
  center: [number, number, number];
}

function streamLines(filePath: string, onLine: (line: string) => void): void {
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.allocUnsafe(64 * 1024);
  let carry = '';
  try {
    while (true) {
      const n = fs.readSync(fd, buf, 0, buf.length, null);
      if (n === 0) break;
      const chunk = carry + buf.toString('utf8', 0, n);
      let s = 0;
      while (true) {
        const nl = chunk.indexOf('\n', s);
        if (nl === -1) break;
        onLine(chunk.slice(s, nl).replace(/\r$/, ''));
        s = nl + 1;
      }
      carry = chunk.slice(s);
    }
    if (carry.length > 0) onLine(carry.replace(/\r$/, ''));
  } finally {
    fs.closeSync(fd);
  }
}

function run(): void {
  const root = process.cwd();
  const objPath = path.join(root, 'public', 'ref', 'anya.obj');
  if (!fs.existsSync(objPath)) {
    console.log(`Berkas tidak ditemukan: ${path.relative(root, objPath)}`);
    return;
  }

  const rawPos: number[] = [];
  const rawTris: number[] = [];

  streamLines(objPath, (raw) => {
    const line = raw.trim();
    if (!line || line[0] === '#') return;
    const sp = line.search(/\s/);
    const cmd = sp === -1 ? line : line.slice(0, sp);
    const rest = sp === -1 ? '' : line.slice(sp + 1).trim();
    if (cmd === 'v') {
      const p = rest.split(/\s+/);
      rawPos.push(Number(p[0]), Number(p[1]), Number(p[2]));
    } else if (cmd === 'f') {
      const toks = rest ? rest.split(/\s+/) : [];
      const vCount = rawPos.length / 3;
      const fIdx: number[] = [];
      for (const tok of toks) {
        const r = Number.parseInt(tok.split('/')[0], 10);
        if (!Number.isFinite(r) || r === 0) continue;
        const idx = r < 0 ? vCount + r : r - 1;
        if (idx >= 0 && idx < vCount) fIdx.push(idx);
      }
      for (let i = 1; i + 1 < fIdx.length; i++) {
        rawTris.push(fIdx[0], fIdx[i], fIdx[i + 1]);
      }
    }
  });

  const tol = 1e-5;
  const inv = 1 / tol;
  const rawVertCount = rawPos.length / 3;
  const weldMap = new Map<string, number>();
  const remap = new Int32Array(rawVertCount);
  const wPos: number[] = [];

  for (let i = 0; i < rawVertCount; i++) {
    const x = rawPos[i * 3], y = rawPos[i * 3 + 1], z = rawPos[i * 3 + 2];
    const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`;
    let idx = weldMap.get(key);
    if (idx === undefined) {
      idx = wPos.length / 3;
      weldMap.set(key, idx);
      wPos.push(x, y, z);
    }
    remap[i] = idx;
  }

  const wVertCount = wPos.length / 3;
  const tris: number[] = [];
  let degenerateTriangleCount = 0;

  for (let i = 0; i < rawTris.length; i += 3) {
    const a = remap[rawTris[i]], b = remap[rawTris[i + 1]], c = remap[rawTris[i + 2]];
    if (a === b || b === c || a === c) {
      degenerateTriangleCount++;
      continue;
    }
    const ax = wPos[a * 3], ay = wPos[a * 3 + 1], az = wPos[a * 3 + 2];
    const e1x = wPos[b * 3] - ax, e1y = wPos[b * 3 + 1] - ay, e1z = wPos[b * 3 + 2] - az;
    const e2x = wPos[c * 3] - ax, e2y = wPos[c * 3 + 1] - ay, e2z = wPos[c * 3 + 2] - az;
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    if (cx * cx + cy * cy + cz * cz <= 1e-24) {
      degenerateTriangleCount++;
      continue;
    }
    tris.push(a, b, c);
  }

  const edgeCounts = new Map<string, number>();
  const addEdge = (u: number, v: number): void => {
    const key = u < v ? `${u}_${v}` : `${v}_${u}`;
    edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
  };
  for (let i = 0; i < tris.length; i += 3) {
    addEdge(tris[i], tris[i + 1]);
    addEdge(tris[i + 1], tris[i + 2]);
    addEdge(tris[i + 2], tris[i]);
  }

  let boundaryEdgeCount = 0;
  let nonManifoldEdgeCount = 0;
  for (const cnt of edgeCounts.values()) {
    if (cnt === 1) boundaryEdgeCount++;
    else if (cnt > 2) nonManifoldEdgeCount++;
  }

  const parent = new Int32Array(wVertCount);
  const vertUsed = new Uint8Array(wVertCount);
  for (let i = 0; i < wVertCount; i++) parent[i] = i;
  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    while (parent[x] !== r) { const nx = parent[x]; parent[x] = r; x = nx; }
    return r;
  };
  const unite = (a: number, b: number): void => {
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], b = tris[i + 1], c = tris[i + 2];
    vertUsed[a] = 1; vertUsed[b] = 1; vertUsed[c] = 1;
    unite(a, b); unite(b, c);
  }

  const triCountByRoot = new Map<number, number>();
  for (let i = 0; i < tris.length; i += 3) {
    const r = find(tris[i]);
    triCountByRoot.set(r, (triCountByRoot.get(r) ?? 0) + 1);
  }

  const vertsByRoot = new Map<number, number[]>();
  for (let v = 0; v < wVertCount; v++) {
    if (!vertUsed[v]) continue;
    const r = find(v);
    let list = vertsByRoot.get(r);
    if (!list) { list = []; vertsByRoot.set(r, list); }
    list.push(v);
  }

  const allComponents: CompSummary[] = [];
  for (const [rootId, tCount] of triCountByRoot.entries()) {
    const verts = vertsByRoot.get(rootId) ?? [];
    const min: [number, number, number] = [Infinity, Infinity, Infinity];
    const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    let sx = 0, sy = 0, sz = 0;
    for (const v of verts) {
      const x = wPos[v * 3], y = wPos[v * 3 + 1], z = wPos[v * 3 + 2];
      if (x < min[0]) min[0] = x; if (y < min[1]) min[1] = y; if (z < min[2]) min[2] = z;
      if (x > max[0]) max[0] = x; if (y > max[1]) max[1] = y; if (z > max[2]) max[2] = z;
      sx += x; sy += y; sz += z;
    }
    const vc = verts.length || 1;
    allComponents.push({
      id: 0,
      triangleCount: tCount,
      vertexCount: verts.length,
      boundingBox: { min, max },
      center: [sx / vc, sy / vc, sz / vc],
    });
  }

  allComponents.sort((a, b) => b.triangleCount - a.triangleCount || b.vertexCount - a.vertexCount);
  allComponents.forEach((c, idx) => { c.id = idx; });

  const shown = allComponents.slice(0, 40);
  const remainingComponentCount = Math.max(0, allComponents.length - 40);

  const report = {
    file: path.relative(root, objPath),
    weldTolerance: tol,
    rawVertexCount: rawVertCount,
    weldedVertexCount: wVertCount,
    totalTriangles: tris.length / 3,
    degenerateTriangleCount,
    boundaryEdgeCount,
    nonManifoldEdgeCount,
    totalEdgeCount: edgeCounts.size,
    componentCount: allComponents.length,
    shownComponentCount: shown.length,
    remainingComponentCount,
    components: shown,
  };

  const outDir = path.join(root, 'tools', 'out');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'objComponents.json'), JSON.stringify({ ...report, components: allComponents }, null, 2), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

run();
