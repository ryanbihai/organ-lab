// 预烘焙器官几何（v2：按器官拆分独立 .bin + 16-bit 高精度法线消除高光断层 + SDF 厚度/曲率 aBio）
// 修改任何器官模型后请重新运行： npm run prebake
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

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
const CHUNKS_DIR = path.join(OUT_DIR, 'organs');
const SKIP = new Set(['eye', 'artery_cutaway', 'blood_vessel', 'skin_block', 'alveolus']);

const { ORGANS } = await import('../src/organ-lab/organs/index.js');
const { materialDescriptor } = await import('../src/organ-lab/lib/geometryIO.js');

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const align4 = (n) => (n + 3) & ~3;

function extractArrays(geo, mat, out) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, bio = geo.attributes.aBio;
  const n = pos.count;
  const nm = new THREE.Matrix3().getNormalMatrix(mat);
  const p = new THREE.Vector3(), nn = new THREE.Vector3();
  const posOut = new Float32Array(n * 3), norOut = new Float32Array(n * 3), colOut = new Float32Array(n * 3);
  const bioOut = new Uint8Array(n * 2);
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
  if (bio && bio.itemSize === 2) {
    if (bio.array instanceof Uint8Array) bioOut.set(bio.array.subarray(0, n * 2));
    else for (let i = 0; i < n * 2; i++) bioOut[i] = Math.max(0, Math.min(255, Math.round(bio.array[i] * 255)));
  } else {
    for (let i = 0; i < n; i++) { bioOut[i * 2] = 112; bioOut[i * 2 + 1] = 128; }
  }
  out.pos = posOut; out.nor = norOut; out.col = colOut; out.bio = bioOut; out.count = n;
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
    const bio = new Uint8Array(totalV * 2);
    const idx = totalV <= 65535 ? new Uint16Array(totalI) : new Uint32Array(totalI);
    let vo = 0, io = 0;
    for (const arr of parts) {
      pos.set(arr.pos, vo * 3); nor.set(arr.nor, vo * 3); col.set(arr.col, vo * 3); bio.set(arr.bio, vo * 2);
      for (let i = 0; i < arr.idx.length; i++) idx[io + i] = arr.idx[i] + vo;
      vo += arr.count; io += arr.idx.length;
    }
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
      pos, nor, col, bio, idx, indexType: idx instanceof Uint16Array ? 'u16' : 'u32',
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

fs.mkdirSync(CHUNKS_DIR, { recursive: true });
const tAll = performance.now();
const organsManifest = {};
let grandBytes = 0;

for (const meta of ORGANS) {
  if (SKIP.has(meta.id)) continue;
  const t0 = performance.now();
  const group = meta.build();
  const buildMs = performance.now() - t0;
  const baked = mergeIndexedByMaterial(group);
  const chunks = [];
  const meshesManifest = [];
  let offset = 0, tris = 0;

  for (const m of baked.meshes) {
    const vcount = m.pos.length / 3;
    const icount = m.idx.length;
    const posBytes = vcount * 3 * 4;
    const norBytes = vcount * 3 * 2; // Int16 ×3（高精度消除曲率高光断层）
    const colBytes = vcount * 3;     // Uint8 ×3
    const bioBytes = vcount * 2;     // Uint8 ×2（thickness + curvature）
    const idxBytes = icount * (m.indexType === 'u16' ? 2 : 4);

    const oPos = align4(offset); offset = oPos + posBytes;
    const oNor = align4(offset); offset = oNor + norBytes;
    const oCol = align4(offset); offset = oCol + colBytes;
    const oBio = align4(offset); offset = oBio + bioBytes;
    const oIdx = m.indexType === 'u16' ? ((offset + 1) & ~1) : align4(offset);
    offset = oIdx + idxBytes;

    chunks.push({ off: oPos, buf: Buffer.from(m.pos.buffer) });
    const n16 = new Int16Array(vcount * 3);
    for (let i = 0; i < vcount * 3; i++) n16[i] = Math.max(-32767, Math.min(32767, Math.round(m.nor[i] * 32767)));
    chunks.push({ off: oNor, buf: Buffer.from(n16.buffer) });
    const cu = new Uint8Array(vcount * 3);
    for (let i = 0; i < vcount * 3; i++) cu[i] = Math.max(0, Math.min(255, Math.round(m.col[i] * 255)));
    chunks.push({ off: oCol, buf: Buffer.from(cu.buffer) });
    chunks.push({ off: oBio, buf: Buffer.from(m.bio.buffer) });
    chunks.push({ off: oIdx, buf: Buffer.from(m.idx.buffer) });

    meshesManifest.push({
      name: m.name, cast: m.cast, receive: m.receive, mat: m.mat,
      vcount, icount, indexType: m.indexType, norType: 'i16',
      pos: oPos, nor: oNor, col: oCol, bio: oBio, idx: oIdx,
      bbox: m.bbox.map((v) => +v.toFixed(4)), sphere: m.sphere.map((v) => +v.toFixed(4)),
    });
    tris += m.tris;
  }

  const totalBytes = align4(offset);
  const bin = Buffer.alloc(totalBytes);
  for (const c of chunks) c.buf.copy(bin, c.off);
  const relFile = `organs/${meta.id}.bin`;
  fs.writeFileSync(path.join(OUT_DIR, relFile), bin);
  grandBytes += totalBytes;

  organsManifest[meta.id] = {
    file: relFile,
    tris: Math.round(tris), buildMs: Math.round(buildMs), byteLength: totalBytes,
    root: { pos: baked.root.pos, quat: baked.root.quat, scale: baked.root.scale },
    name: baked.name, meshes: meshesManifest,
  };
  console.log(meta.id.padEnd(12), 'build=' + Math.round(buildMs).toString().padStart(5) + 'ms', 'tris=' + Math.round(tris).toString().padStart(7), 'chunk=' + (totalBytes / 1048576).toFixed(2) + 'MB', 'meshes=' + meshesManifest.length);
}

// 清理旧版单体 organs.bin（已拆分为按器官按需加载分块）
const legacyBin = path.join(OUT_DIR, 'organs.bin');
if (fs.existsSync(legacyBin)) fs.unlinkSync(legacyBin);

const manifest = {
  version: 2,
  generated: new Date().toISOString(),
  bytes: grandBytes,
  tris: Object.values(organsManifest).reduce((s, o) => s + o.tris, 0),
  organs: organsManifest,
};
fs.writeFileSync(path.join(OUT_DIR, 'index.json'), JSON.stringify(manifest));
console.log(`\nTOTAL ${Object.keys(organsManifest).length} organs, ${manifest.tris} tris, ${(grandBytes / 1048576).toFixed(2)} MB (split chunks, Int16 normals + aBio), bake ${((performance.now() - tAll) / 1000).toFixed(1)} s → ${path.relative(ROOT, OUT_DIR)}`);
