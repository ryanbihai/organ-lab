// 拟真器官 Lab · 公共建模工具箱（v2：11 类组织微材质 DNA + SDF 厚度/曲率烘焙 aBio + 暖色凹槽着色）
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
// 沿中心线周期收缩（结肠袋 etc.）：扫掠管 bump(t, a) 直接可用，无需重新网格化。
// count=节数 · depth=节间沟收缩幅度 · bulge=袋顶外鼓 · power=袋形圆度(0.45~0.8)
// bands/bandDepth 可按方位角叠加 N 条纵行带压迹（如 3 条结肠带）；envelope(t) 控制首尾渐隐。
export function periodicConstriction(opts = {}) {
  const {
    count = 14, depth = 0.24, bulge = 0, power = 0.55, phase = 0,
    bands = 0, bandDepth = 0, bandPower = 0.7, bandPhase = 0, bandTwist = 0,
    ripple = 0, rippleA = 2, rippleFreq = 82,
    envelope = null,
  } = opts;
  const profile = (t) => Math.pow(0.5 + 0.5 * Math.cos(t * TAU * count + phase), power);
  const bump = (t, a = 0) => {
    const env = envelope ? envelope(t) : 1;
    if (env <= 0) return 1;
    const sac = profile(t);
    let m = 1 + bulge - depth * (1 - sac);
    if (bands > 0 && bandDepth > 0) {
      const band = Math.pow(0.5 + 0.5 * Math.cos(a * bands + bandPhase + bandTwist * t * TAU), bandPower);
      m *= 1 - bandDepth * band;
    }
    if (ripple) m += ripple * Math.sin(a * rippleA + t * rippleFreq) * (0.35 + 0.65 * sac);
    return 1 + (m - 1) * env;
  };
  bump.profile = profile;
  return bump;
}
export const radialPts = (n, r, cx = 0, cy = 0, phase = 0) =>
  Array.from({ length: n }, (_, i) => {
    const a = phase + (i / n) * TAU;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

// ---------- 材质（升级软胶硅胶科普风 · 宽柔丝滑高光，临床高湿润交给 Clinical 模式） ----------
const KINDS = {
  tissue:     { rough: 0.68, cc: 0.22, ccR: 0.50, sheen: 0.68, sheenColor: '#ffe7d2' },
  myocardium: { rough: 0.62, cc: 0.26, ccR: 0.46, sheen: 0.60, sheenColor: '#ffdcc8' },
  parenchyma: { rough: 0.60, cc: 0.28, ccR: 0.46, sheen: 0.54, sheenColor: '#ffe0cc' },
  cortex:     { rough: 0.60, cc: 0.26, ccR: 0.48, sheen: 0.58, sheenColor: '#ffe4d6' },
  pleura:     { rough: 0.64, cc: 0.24, ccR: 0.48, sheen: 0.64, sheenColor: '#ffe6d8' },
  vessel:     { rough: 0.54, cc: 0.38, ccR: 0.36, sheen: 0.52, sheenColor: '#ffe6d6' },
  fat:        { rough: 0.72, cc: 0.18, ccR: 0.54, sheen: 0.72, sheenColor: '#fff0cc' },
  membrane:   { rough: 0.60, cc: 0.26, ccR: 0.44, sheen: 0.64, sheenColor: '#fff2e2' },
  bone:       { rough: 0.64, cc: 0.26, ccR: 0.46, sheen: 0.48, sheenColor: '#fff5e8' },
  gloss:      { rough: 0.20, cc: 0.94, ccR: 0.12, sheen: 0.25, sheenColor: '#ffffff' },
  sclera:     { rough: 0.52, cc: 0.44, ccR: 0.34, sheen: 0.44, sheenColor: '#fff4ea' },
};
const _mats = new Map();
export function clayMat(kind = 'tissue') {
  const kName = KINDS[kind] ? kind : 'tissue';
  if (_mats.has(kName)) return _mats.get(kName);
  const k = KINDS[kName];
  const m = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: k.rough, metalness: 0,
    clearcoat: k.cc, clearcoatRoughness: k.ccR,
    sheen: k.sheen, sheenRoughness: 0.66, sheenColor: new THREE.Color(k.sheenColor),
    side: THREE.DoubleSide,
  });
  m.name = `clay:${kName}`;
  enhanceOrganicMat(m, kName);
  _mats.set(kName, m);
  return m;
}
const _solids = new Map();
export function solidMat(hex, kind = 'tissue', opts = {}) {
  const kName = KINDS[kind] ? kind : 'tissue';
  const key = `${hex}|${kName}|${opts.side || ''}|${opts.opacity ?? ''}|${opts.rough ?? ''}|${opts.cc ?? ''}`;
  if (_solids.has(key)) return _solids.get(key);
  const k = KINDS[kName];
  const transparent = opts.opacity !== undefined;
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: opts.rough ?? k.rough, metalness: 0,
    clearcoat: opts.cc ?? k.cc, clearcoatRoughness: k.ccR,
    sheen: opts.sheen ?? k.sheen, sheenRoughness: 0.66, sheenColor: new THREE.Color(k.sheenColor),
    side: opts.side === 'single' ? THREE.FrontSide : THREE.DoubleSide,
    transparent, opacity: opts.opacity ?? 1, depthWrite: !transparent,
  });
  if (opts.emissive) { m.emissive = new THREE.Color(opts.emissive); m.emissiveIntensity = opts.emiInt ?? 0.6; }
  m.name = `solid:${kName}:${key}`;
  m.userData.organicKind = kName;
  enhanceOrganicMat(m, kName);
  _solids.set(key, m);
  return m;
}
export function mixHex(a, b, t) {
  return '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();
}

// ---------- 顶点着色 + SDF 厚度/曲率烘焙（aBio） ----------
export function paint(geo, color, opts = {}) {
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const n = pos.count;
  const cols = new Float32Array(n * 3);
  const bio = new Uint8Array(n * 2);
  const base = new THREE.Color(color);
  const c = new THREE.Color();
  const occ = opts.occ || null;
  const amt = opts.occAmt ?? [0.34, 0.24];
  const dep = opts.occDepth ?? [0.15, 0.4];
  const varAmp = opts.varAmp ?? 0.09, varFreq = opts.varFreq ?? 3.1;
  const fn = opts.fn || null;
  const defaultThin = opts.thinness ?? 0.44;
  const defaultCurv = opts.curvature ?? 0.0;

  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    c.copy(base);
    if (fn) fn(c, x, y, z, i);
    const nVar = 1 + varAmp * (fbm(x * varFreq + 1.3, y * varFreq - 0.7, z * varFreq + 2.1) - 0.5) * 2;
    let ao = 1.0;
    let thin = defaultThin;
    let curv = defaultCurv;
    if (occ && nor) {
      const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
      const dOut1 = occ(x + nx * dep[0], y + ny * dep[0], z + nz * dep[0]);
      const dOut2 = occ(x + nx * dep[1], y + ny * dep[1], z + nz * dep[1]);
      ao = clamp01(1 - amt[0] * clamp01(-dOut1 / dep[0]) - amt[1] * clamp01(-dOut2 / dep[1]));

      // 向内步进测量局部厚度（thinness: 1=薄缘透光，0=厚实内核）
      const dIn1 = occ(x - nx * 0.16, y - ny * 0.16, z - nz * 0.16);
      const dIn2 = occ(x - nx * 0.42, y - ny * 0.42, z - nz * 0.42);
      const thick1 = clamp01(-dIn1 / 0.16);
      const thick2 = clamp01(-dIn2 / 0.42);
      thin = clamp01(1.0 - (0.42 * thick1 + 0.58 * thick2));

      // SDF 拉普拉斯近似平均曲率：凸脊 > 0，凹沟 < 0
      const ch = 0.09;
      const dP = occ(x + nx * ch, y + ny * ch, z + nz * ch);
      const dM = occ(x - nx * ch, y - ny * ch, z - nz * ch);
      curv = Math.max(-1, Math.min(1, ((dP + dM) / ch) * 1.15));
    }
    // 凹陷阴影向暖红/暖色微偏移，替代线性压黑（消除灰泥感）
    const aoR = Math.pow(ao, 0.80);
    const aoG = Math.pow(ao, 1.04);
    const aoB = Math.pow(ao, 1.12);
    cols[i * 3]     = clamp01(c.r * nVar * aoR);
    cols[i * 3 + 1] = clamp01(c.g * nVar * aoG);
    cols[i * 3 + 2] = clamp01(c.b * nVar * aoB);
    bio[i * 2]      = Math.round(clamp01(thin) * 255);
    bio[i * 2 + 1]  = Math.round(clamp01(curv * 0.5 + 0.5) * 255);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
  return geo;
}

// ---------- SDF → 网格 ----------
export function sdfMesh(group, sdf, min, max, step, color, opts = {}) {
  const geo = marchTetrahedra(sdf, min, max, step);
  paint(geo, color, {
    occ: opts.noOcc ? null : sdf, occAmt: opts.occAmt, occDepth: opts.occDepth,
    varAmp: opts.varAmp ?? 0.09, varFreq: opts.varFreq ?? 3.0, fn: opts.fn,
    thinness: opts.thinness, curvature: opts.curvature,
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
  const rimMat = solidMat(opts.rim || mixHex(colorHex, '#fff1e2', 0.42), kind, { cc: 0.36, rough: 0.54 });
  const lumenMat = solidMat(opts.lumen || '#6e2e2d', 'tissue', { rough: 0.78, cc: 0.20, side: 'double' });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.004, R - tube * 0.6), tube, 8, 20), rimMat);
  rim.position.copy(info.pos).addScaledVector(t, -0.002);
  rim.quaternion.copy(q);
  const lumen = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.005, R - tube), 20), lumenMat);
  lumen.position.copy(info.pos).addScaledVector(t, -Math.min(0.022, tube * 1.2));
  lumen.quaternion.copy(q);
  group.add(rim, lumen);
}

// ---------- 扫掠管（支持 SDF 逐环贴附 / 扁带截面 aspect / 首尾埋入渐细 / 切口封口 / 顶点着色） ----------
export function addSweep(group, def) {
  let pts = def.pts;
  if (def.sdf && !def.projectDense) pts = pts.map((p) => projectPoint(def.sdf, p, def.push ?? 0, def.iters ?? 9));
  const sw = sweepTube(pts, def.radii, {
    radial: def.radial ?? 14, segT: def.segT, bump: def.bump,
    aspect: def.aspect ?? 1.0,
    sdf: def.projectDense || def.alignSdf ? def.sdf : null,
    alignSdf: !!def.alignSdf,
    projectDense: !!def.projectDense,
    push: def.push ?? 0,
    buryStart: def.buryStart ?? 0,
    buryEnd: def.buryEnd ?? 0,
    taperStart: def.taperStart ?? 0,
    taperEnd: def.taperEnd ?? 0,
  });
  const kind = def.kind || 'vessel';
  const avgR = Array.isArray(def.radii) ? def.radii.reduce((a, b) => a + b, 0) / def.radii.length : 0.08;
  const tubeThin = def.thinness ?? clamp01(1.0 - avgR * 2.4);
  paint(sw.geometry, def.color, {
    occ: def.occ || null, occAmt: def.occAmt, occDepth: def.occDepth,
    varAmp: def.varAmp ?? 0.08, varFreq: def.varFreq ?? 3.0, fn: def.fn,
    thinness: tubeThin, curvature: def.curvature ?? 0.18,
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

// ---------- 简单几何体（带顶点着色与 aBio，共用软胶材质） ----------
export function addSphere(group, r, pos, color, kind = 'tissue', opts = {}) {
  const geo = new THREE.SphereGeometry(r, opts.seg ?? 24, opts.segH ?? 16);
  paint(geo, color, { varAmp: opts.varAmp ?? 0.05, thinness: opts.thinness ?? clamp01(1.0 - r * 1.4), curvature: 0.22 });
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
  paint(geo, color, { varAmp: opts.varAmp ?? 0.05, thinness: opts.thinness ?? clamp01(1.0 - tube * 3.0), curvature: 0.25 });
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
  paint(geo, color, { varAmp: opts.varAmp ?? 0.06, thinness: opts.thinness ?? clamp01(1.0 - (rt + rb) * 1.2), curvature: 0.16 });
  const m = new THREE.Mesh(geo, clayMat(kind));
  m.position.set(...pos);
  if (opts.rot) m.rotation.set(...opts.rot);
  m.castShadow = true; m.receiveShadow = true;
  group.add(m);
  return m;
}

// ---------- 器官内部静态合批（按材质合并，保留顶点色与 aBio） ----------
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
      if (!['position', 'normal', 'uv', 'color', 'aBio'].includes(name)) gg.deleteAttribute(name);
    }
    const cnt = gg.attributes.position.count;
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    if (!gg.attributes.color) {
      const c = new Float32Array(cnt * 3); c.fill(1);
      gg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    if (!gg.attributes.aBio) {
      const bio = new Uint8Array(cnt * 2);
      for (let i = 0; i < cnt; i++) { bio[i * 2] = 112; bio[i * 2 + 1] = 128; }
      gg.setAttribute('aBio', new THREE.BufferAttribute(bio, 2, true));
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
