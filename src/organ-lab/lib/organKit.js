// 拟真器官 Lab · 风格 A（半写实玩具解剖 · 哑光软胶）公共建模工具箱
// 复用心脏试点的 SDF 行进四面体 / 扫掠管 / 表面投影，并补充统一的顶点着色与材质
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfGrad } from '../heart/heartSdf.js';
import { marchTetrahedra, projectPoint, sweepTube, sampleRadii } from '../heart/heartGeometry.js';
import { enhanceOrganicMat } from './organMaterial.js';
export { smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfGrad, marchTetrahedra, projectPoint, sweepTube, sampleRadii };

export const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const sstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const radialPts = (n, r, cx = 0, cy = 0, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

// ---------- 材质（风格 A：哑光软胶 / 黏土） ----------
const KINDS = {
  tissue: { rough: 0.86, cc: 0.14, ccR: 0.62, sheen: 0.85, sheenColor: '#ffe9d4' },
  vessel: { rough: 0.70, cc: 0.38, ccR: 0.42, sheen: 0.70, sheenColor: '#ffe9d4' },
  fat: { rough: 0.90, cc: 0.14, ccR: 0.62, sheen: 0.85, sheenColor: '#ffe9d4' },
  bone: { rough: 0.78, cc: 0.22, ccR: 0.50, sheen: 0.65, sheenColor: '#fff4e6' },
  gloss: { rough: 0.30, cc: 0.85, ccR: 0.18, sheen: 0.35, sheenColor: '#ffffff' },
  sclera: { rough: 0.78, cc: 0.30, ccR: 0.50, sheen: 0.55, sheenColor: '#fff4ea' }, // 巩膜：比软组织更平滑湿润
};
const _mats = new Map();
export function clayMat(kind = 'tissue') {
  if (_mats.has(kind)) return _mats.get(kind);
  const k = KINDS[kind] || KINDS.tissue;
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: k.rough, metalness: 0,
    clearcoat: k.cc, clearcoatRoughness: k.ccR,
    sheen: k.sheen, sheenRoughness: 0.72, sheenColor: new THREE.Color(k.sheenColor),
    side: THREE.DoubleSide, // 双面渲染（剖开结构 / 薄壁更稳）
  });
  m.name = `clay:${kind}`; // 供 Worker 序列化识别（重建时复用同一缓存材质）
  enhanceOrganicMat(m, KINDS[kind] ? kind : 'tissue');
  _mats.set(kind, m);
  return m;
}
const _solids = new Map();
export function solidMat(hex, kind = 'tissue', opts = {}) {
  const key = `${hex}|${kind}|${opts.side || ''}|${opts.opacity ?? ''}|${opts.rough ?? ''}|${opts.cc ?? ''}`;
  if (_solids.has(key)) return _solids.get(key);
  const k = KINDS[kind] || KINDS.tissue;
  const transparent = opts.opacity !== undefined;
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: opts.rough ?? k.rough, metalness: 0,
    clearcoat: opts.cc ?? k.cc, clearcoatRoughness: k.ccR,
    sheen: opts.sheen ?? k.sheen, sheenRoughness: 0.72, sheenColor: new THREE.Color(k.sheenColor),
    side: opts.side === 'single' ? THREE.FrontSide : THREE.DoubleSide,
    transparent, opacity: opts.opacity ?? 1, depthWrite: !transparent,
  });
  if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emiInt ?? 0.6; }
  m.name = `solid:${key}`;
  enhanceOrganicMat(m, KINDS[kind] ? kind : 'tissue');
  _solids.set(key, m);
  return m;
}
export function mixHex(a, b, t) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

// ---------- 顶点着色（着色 + 噪声色差 + 可选 SDF 凹陷遮蔽） ----------
export function paint(geo, color, opts = {}) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const n = pos.count;
  const cols = new Float32Array(n * 3);
  const base = new THREE.Color(color);
  const c = new THREE.Color();
  const occ = opts.occ || null;
  const amt = opts.occAmt ?? [0.34, 0.24];
  const dep = opts.occDepth ?? [0.15, 0.4];
  const varAmp = opts.varAmp ?? 0.09, varFreq = opts.varFreq ?? 3.1;
  const fn = opts.fn || null;
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    c.copy(base);
    if (fn) fn(c, x, y, z, i);
    let k = 1 + varAmp * (fbm(x * varFreq + 1.3, y * varFreq - 0.7, z * varFreq + 2.1) - 0.5) * 2;
    if (occ) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      const d2 = occ(x + nx * dep[0], y + ny * dep[0], z + nz * dep[0]);
      const d3 = occ(x + nx * dep[1], y + ny * dep[1], z + nz * dep[1]);
      k *= 1 - amt[0] * clamp01(-d2 / dep[0]) - amt[1] * clamp01(-d3 / dep[1]);
    }
    cols[i * 3] = c.r * k; cols[i * 3 + 1] = c.g * k; cols[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

// ---------- SDF → 网格 ----------
export function sdfMesh(group, sdf, min, max, step, color, opts = {}) {
  const geo = marchTetrahedra(sdf, min, max, step);
  paint(geo, color, {
    occ: opts.noOcc ? null : sdf, occAmt: opts.occAmt, occDepth: opts.occDepth,
    varAmp: opts.varAmp ?? 0.09, varFreq: opts.varFreq ?? 3.0, fn: opts.fn,
  });
  const mesh = new THREE.Mesh(geo, clayMat(opts.kind || 'tissue'));
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (opts.name) mesh.name = opts.name;
  group.add(mesh);
  return { mesh, geo, tris: geo.index.count / 3 };
}

// ---------- 切面封口（管壁圆环 + 暗色管腔） ----------
const _zAxis = new THREE.Vector3(0, 0, 1);
export function addCap(group, info, facing, colorHex, kind = 'vessel', opts = {}) {
  const t = info.tangent.clone().multiplyScalar(facing).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_zAxis, t);
  const R = Math.max(0.012, info.radius);
  const tube = Math.max(0.006, Math.min(0.022, R * 0.18));
  const rimMat = solidMat(opts.rim || mixHex(colorHex, '#fff1e2', 0.42), kind, { cc: 0.3, rough: 0.6 });
  const lumenMat = solidMat(opts.lumen || '#7f3a38', 'tissue', { rough: 0.85, cc: 0.15, side: 'double' });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.004, R - tube * 0.6), tube, 8, 20), rimMat);
  rim.position.copy(info.pos).addScaledVector(t, -0.002);
  rim.quaternion.copy(q);
  const lumen = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.005, R - tube), 20), lumenMat);
  lumen.position.copy(info.pos).addScaledVector(t, -Math.min(0.022, tube * 1.2));
  lumen.quaternion.copy(q);
  group.add(rim, lumen);
}

// ---------- 扫掠管（可选：SDF 投影贴附 / 切口封口 / 顶点着色） ----------
export function addSweep(group, def) {
  let pts = def.pts;
  if (def.sdf) pts = pts.map((p) => projectPoint(def.sdf, p, def.push ?? 0, def.iters ?? 9));
  const sw = sweepTube(pts, def.radii, { radial: def.radial ?? 14, segT: def.segT, bump: def.bump });
  const kind = def.kind || 'vessel';
  paint(sw.geometry, def.color, {
    occ: def.occ || null, occAmt: def.occAmt, occDepth: def.occDepth,
    varAmp: def.varAmp ?? 0.08, varFreq: def.varFreq ?? 3.0, fn: def.fn,
  });
  const mesh = new THREE.Mesh(sw.geometry, clayMat(kind));
  mesh.castShadow = true; mesh.receiveShadow = true;
  if (def.name) mesh.name = def.name;
  group.add(mesh);
  const capColor = def.capColor || def.color;
  if (def.cutStart) addCap(group, sw.start, -1, capColor, kind, def.capOpts || {});
  if (def.cutEnd) addCap(group, sw.end, 1, capColor, kind, def.capOpts || {});
  return sw;
}

// ---------- 简单几何体（带顶点着色，共用软胶材质） ----------
export function addSphere(group, r, pos, color, kind = 'tissue', opts = {}) {
  const geo = new THREE.SphereGeometry(r, opts.seg ?? 24, opts.segH ?? 16);
  paint(geo, color, { varAmp: opts.varAmp ?? 0.05 });
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.position.set(...pos);
  if (opts.scale) m.scale.set(...opts.scale);
  if (opts.rot) m.rotation.set(...opts.rot);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  return m;
}

export function addTorus(group, R, tube, pos, color, kind = 'tissue', opts = {}) {
  const geo = new THREE.TorusGeometry(R, tube, opts.segR ?? 14, opts.segT ?? 32);
  paint(geo, color, { varAmp: opts.varAmp ?? 0.05 });
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.position.set(...pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  if (opts.scale) m.scale.set(...opts.scale);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  return m;
}

export function addCyl(group, rt, rb, h, pos, color, kind = 'tissue', opts = {}) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, opts.seg ?? 28, 1, !!opts.open, opts.thetaStart ?? 0, opts.thetaLen ?? TAU);
  paint(geo, color, { varAmp: opts.varAmp ?? 0.06 });
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.position.set(...pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  return m;
}

// ---------- 器官内部静态合批（按材质合并，保留顶点色） ----------
export function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const remove = [];
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.children.length > 0) return;
    const mat = o.material;
    if (!mat || Array.isArray(mat) || mat.transparent) return;
    const g = o.geometry;
    if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal) return;
    const key = `${mat.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
    if (!buckets.has(key)) buckets.set(key, { mat, cast: o.castShadow, receive: o.receiveShadow, geos: [], list: [] });
    const b = buckets.get(key);
    const gg = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(gg.attributes)) {
      if (!['position', 'normal', 'uv', 'color'].includes(name)) gg.deleteAttribute(name);
    }
    const cnt = gg.attributes.position.count;
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    if (!gg.attributes.color) {
      const c = new Float32Array(cnt * 3); c.fill(1);
      gg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (gg.attributes.color.itemSize !== 3) gg.deleteAttribute('color');
    gg.morphAttributes = {};
    const local = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    gg.applyMatrix4(local);
    b.geos.push(gg); b.list.push(o);
  });
  for (const b of buckets.values()) {
    if (b.list.length < 2) { b.geos.forEach((g) => g.dispose()); continue; }
    let merged = null;
    try { merged = mergeGeometries(b.geos, false); } catch (e) { merged = null; }
    if (!merged) { b.geos.forEach((g) => g.dispose()); continue; }
    merged.computeBoundingSphere(); merged.computeBoundingBox();
    const m = new THREE.Mesh(merged, b.mat);
    m.castShadow = b.cast; m.receiveShadow = b.receive;
    m.name = 'merged-' + (b.mat.name || 'mat');
    root.add(m);
    remove.push(...b.list);
    b.geos.forEach((g) => g.dispose());
  }
  for (const o of remove) {
    if (o.parent) o.parent.remove(o);
    o.geometry && o.geometry.dispose && o.geometry.dispose();
  }
  return root;
}
