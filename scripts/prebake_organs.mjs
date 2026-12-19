// 预烘焙器官几何：在 Node 中构建全部器官（除含 Canvas 虹膜贴图的 eye 外），把「合并 + 索引化 + 量化」后的
// 几何写入 public/organ-lab/prebaked/organs.bin + index.json。
// 页面优先加载预烘焙数据（首屏/切换器官仅 fetch + 解析，无需现场跑 SDF），失败时自动回退 Worker / 主线程构建。
// 修改任何器官模型后请重新运行： npm run prebake   （= node scripts/prebake_organs.mjs）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

// ---- 只为模块求值兜底的最小 document（eye 模块顶层不调用 canvas；这里仍提供以防万一） ----
const noop = () => {};
const fakeCtx = new Proxy({}, {
  get: (t, k) => {
    if (k === 'createRadialGradient') return () => ({ addColorStop: noop });
    if (k === 'canvas') return { width: 1024, height: 1024 };
    return noop;
  },
  set: () => true,
});
if (typeof globalThis.document === 'undefined') {
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => fakeCtx }) };
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'organ-lab', 'prebaked');
const SKIP = new Set(['eye']); // 虹膜为 Canvas 贴图材质，保持运行时主线程构建

const { ORGANS } = await import('../src/organ-lab/organs/index.js');
const { materialDescriptor } = await import('../src/organ-lab/lib/geometryIO.js');

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const align4 = (n) => (n + 3) & ~3;

// 取几何的 position / normal / color（统一转成 Float32 拷贝），并烘焙矩阵
function extractArrays(geo, mat, out) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color;
  const n = pos.count;
  const nm = new THREE.Matrix3().getNormalMatrix(mat);
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  const posOut = new Float32Array(n * 3), norOut = new Float32Array(n * 3), colOut = new Float32Array(n * 3);
  const pe = pos.itemSize || 3, ne = nor ? (nor.itemSize || 3) : 3, ce = col ? (col.itemSize || 3) : 3;
  const pa = pos.array, na = nor ? nor.array : null, ca = col ? col.array : null;
  const identity = mat.equals(new THREE.Matrix4());
  for (let i = 0; i < n; i++) {
    p.set(pa[i * pe], pa[i * pe + 1], pa[i * pe + 2]);
    if (!identity) p.applyMatrix4(mat);
    posOut[i * 3] = p.x; posOut[i * 3 + 1] = p.y; posOut[i * 3 + 2] = p.z;
    if (na) {
      nn.set(na[i * ne], na[i * ne + 1], na[i * ne + 2]);
      if (!identity) nn.applyMatrix3(nm).normalize();
      norOut[i * 3] = nn.x; norOut[i * 3 + 1] = nn.y; norOut[i * 3 + 2] = nn.z;
    } else {
      norOut[i * 3 + 1] = 1;
    }
    if (ca) {
      colOut[i * 3] = clamp01(ca[i * ce]); colOut[i * 3 + 1] = clamp01(ca[i * ce + 1]); colOut[i * 3 + 2] = clamp01(ca[i * ce + 2]);
    } else {
      colOut[i * 3] = colOut[i * 3 + 1] = colOut[i * 3 + 2] = 1;
    }
  }
  out.pos = posOut; out.nor = norOut; out.col = colOut; out.count = n;
  if (geo.index) {
    const src = geo.index.array;
    const idx = new Uint32Array(src.length);
    for (let i = 0; i < src.length; i++) idx[i] = src[i];
    out.idx = idx;
  } else {
    const idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    out.idx = idx;
  }
  return out;
}

// 按材质合并且保留索引
function mergeIndexedByMaterial(root) {
  root.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const m4 = new THREE.Matrix4();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || Array.isArray(o.material)) return;
    const geo = o.geometry;
    if (!geo || !geo.attributes || !geo.attributes.position || !geo.attributes.normal) return;
    const mat = o.material;
    const key = `${mat.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { mat, cast: !!o.castShadow, receive: !!o.receiveShadow, parts: [] });
    const local = m4.multiplyMatrices(invRoot, o.matrixWorld).clone();
    buckets.get(key).parts.push({ geo, local, name: o.name || '' });
  });
  const meshes = [];
  for (const b of buckets.values()) {
    let totalV = 0, totalI = 0;
    const parts = b.parts.map((pt) => {
      const arr = extractArrays(pt.geo, pt.local, {});
      totalV += arr.count; totalI += arr.idx.length;
      return arr;
    });
    const pos = new Float32Array(totalV * 3), nor = new Float32Array(totalV * 3), col = new Float32Array(totalV * 3);
    const idx = totalV <= 65535 ? new Uint16Array(totalI) : new Uint32Array(totalI);
    let vo = 0, io = 0;
    for (const arr of parts) {
      pos.set(arr.pos, vo * 3); nor.set(arr.nor, vo * 3); col.set(arr.col, vo * 3);
      for (let i = 0; i < arr.idx.length; i++) idx[io + i] = arr.idx[i] + vo;
      vo += arr.count; io += arr.idx.length;
    }
    // 包围盒 / 包围球（写入清单，运行时免算）
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
    }
    const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
    let r2 = 0;
    for (let i = 0; i < pos.length; i += 3) {
      const dx = pos[i] - cx, dy = pos[i + 1] - cy, dz = pos[i + 2] - cz;
      const d = dx * dx + dy * dy + dz * dz;
      if (d > r2) r2 = d;
    }
    meshes.push({
      name: b.parts[0].name, cast: b.cast, receive: b.receive,
      mat: materialDescriptor(b.mat),
      pos, nor, col, idx, indexType: idx instanceof Uint16Array ? 'u16' : 'u32',
      bbox: [minX, minY, minZ, maxX, maxY, maxZ], sphere: [cx, cy, cz, Math.sqrt(r2)],
      tris: totalI / 3,
    });
  }
  return {
    root: { pos: root.position.toArray(), quat: root.quaternion.toArray(), scale: root.scale.toArray() },
    name: root.name || '',
    meshes,
  };
}

const tAll = performance.now();
const chunks = [];
let offset = 0;
const organsManifest = {};
for (const meta of ORGANS) {
  if (SKIP.has(meta.id)) continue;
  const t0 = performance.now();
  const group = meta.build();
  const buildMs = performance.now() - t0;
  const baked = mergeIndexedByMaterial(group);
  const meshesManifest = [];
  let tris = 0, bytes = 0;
  for (const m of baked.meshes) {
    const vcount = m.pos.length / 3;
    const icount = m.idx.length;
    const posBytes = vcount * 3 * 4;
    const norBytes = vcount * 3; // Int8 ×3
    const colBytes = vcount * 3; // Uint8 ×3
    const idxBytes = icount * (m.indexType === 'u16' ? 2 : 4);
    const oPos = align4(offset);
    offset = oPos + posBytes;
    const oNor = align4(offset); offset = oNor + norBytes;
    const oCol = align4(offset); offset = oCol + colBytes;
    const oIdx = oCol + colBytes; // 已对齐（colBytes 可能非 4 对齐 → 对齐到 2/4）
    const oIdxAl = m.indexType === 'u16' ? (oIdx + 1) & ~1 : align4(oIdx);
    offset = oIdxAl + idxBytes;
    chunks.push({ off: oPos, buf: Buffer.from(m.pos.buffer) });
    // normals: Float32 → Int8 量化
    const ni = new Int8Array(vcount * 3);
    for (let i = 0; i < vcount * 3; i++) ni[i] = Math.max(-127, Math.min(127, Math.round(m.nor[i] * 127)));
    chunks.push({ off: oNor, buf: Buffer.from(ni.buffer) });
    // colors: Float32 → Uint8 量化
    const cu = new Uint8Array(vcount * 3);
    for (let i = 0; i < vcount * 3; i++) cu[i] = Math.max(0, Math.min(255, Math.round(m.col[i] * 255)));
    chunks.push({ off: oCol, buf: Buffer.from(cu.buffer) });
    chunks.push({ off: oIdxAl, buf: Buffer.from(m.idx.buffer) });
    meshesManifest.push({
      name: m.name, cast: m.cast, receive: m.receive, mat: m.mat,
      vcount, icount, indexType: m.indexType,
      pos: oPos, nor: oNor, col: oCol, idx: oIdxAl,
      bbox: m.bbox.map((v) => +v.toFixed(4)), sphere: m.sphere.map((v) => +v.toFixed(4)),
    });
    tris += m.tris;
    bytes += posBytes + norBytes + colBytes + idxBytes;
  }
  organsManifest[meta.id] = {
    tris: Math.round(tris), buildMs: Math.round(buildMs), offset: 0, byteLength: bytes,
    root: { pos: baked.root.pos, quat: baked.root.quat, scale: baked.root.scale },
    name: baked.name, meshes: meshesManifest,
  };
  console.log(meta.id.padEnd(12), 'build=' + Math.round(buildMs).toString().padStart(5) + 'ms', 'tris=' + Math.round(tris).toString().padStart(7), 'bytes=' + (bytes / 1048576).toFixed(2) + 'MB', 'meshes=' + meshesManifest.length);
}
const totalBytes = align4(offset);
const bin = Buffer.alloc(totalBytes);
for (const c of chunks) c.buf.copy(bin, c.off);
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'organs.bin'), bin);
const manifest = {
  version: 1,
  generated: new Date().toISOString(),
  bin: 'organs.bin',
  bytes: totalBytes,
  tris: Object.values(organsManifest).reduce((s, o) => s + o.tris, 0),
  organs: organsManifest,
};
fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(manifest));
console.log(`\nTOTAL ${Object.keys(organsManifest).length} organs, ${manifest.tris} tris, ${(totalBytes / 1048576).toFixed(2)} MB, bake ${((performance.now() - tAll) / 1000).toFixed(1)} s → ${path.relative(ROOT, OUT_DIR)}`);