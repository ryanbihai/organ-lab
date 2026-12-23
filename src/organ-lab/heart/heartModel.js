// 心脏模型装配：SDF 心肌 + 大血管扫掠管 + 表面冠状血管 / 心外膜脂肪 + 双风格材质
import * as THREE from 'three';
import {
  heartMass, sdfVentricles, sdfAtria, fbm,
  VESSELS, GROOVE_FAT, ARTERIES, VEINS, HEART_BOUNDS,
} from './heartSdf.js';
import { marchTetrahedra, projectPoint, sweepTube } from './heartGeometry.js';
import { enhanceOrganicMat } from '../lib/organMaterial.js';

// ---------- 双风格调色板 ----------
export const PAL = {
  A: {
    ventricle: '#e95b4c', ventricleApex: '#f17b64', atria: '#f59d86',
    aorta: '#ef6b56', pulmonary: '#87aae8', systemicVein: '#9b96de', pulmonaryVein: '#d0616f',
    fat: '#f8e2a0', artery: '#f47a3a', vein: '#6ea4ea',
    rimMix: '#fff1e2', lumen: '#7f3a38',
  },
  B: {
    ventricle: '#8c2d2c', ventricleApex: '#a23c37', atria: '#a54f4e',
    aorta: '#c16a62', pulmonary: '#7e87aa', systemicVein: '#6c79a6', pulmonaryVein: '#9a4e50',
    fat: '#ead28c', artery: '#d8493b', vein: '#5469a0',
    rimMix: '#f0c8bc', lumen: '#431a1b',
  },
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---------- 组织微法线贴图（风格 B 湿润心肌 / 血管纹理） ----------
let _tissueNormal = null;
function tissueNormalTex() {
  if (_tissueNormal) return _tissueNormal;
  const S = 256;
  const data = new Uint8Array(S * S * 4);
  const h = new Float32Array(S * S);
  const w = (v) => ((v % S) + S) % S;
  const hash = (x, y) => {
    const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return n - Math.floor(n);
  };
  const vn = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const c00 = hash(w(ix), w(iy)), c10 = hash(w(ix + 1), w(iy));
    const c01 = hash(w(ix), w(iy + 1)), c11 = hash(w(ix + 1), w(iy + 1));
    return c00 + (c10 - c00) * ux + (c01 - c00) * uy + (c00 - c10 - c01 + c11) * ux * uy;
  };
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      h[y * S + x] = vn(x / 16, y / 16) * 0.55 + vn(x / 8 + 5, y / 8 + 9) * 0.3 + vn(x / 4 + 2, y / 4 + 7) * 0.15;
    }
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h[y * S + w(x + 1)] - h[y * S + w(x - 1)];
      const dy = h[w(y + 1) * S + x] - h[w(y - 1) * S + x];
      let nx = -dx * 3.4, ny = -dy * 3.4, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const i = (y * S + x) * 4;
      data[i] = (nx * 0.5 + 0.5) * 255;
      data[i + 1] = (ny * 0.5 + 0.5) * 255;
      data[i + 2] = (nz * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  _tissueNormal = tex;
  return tex;
}

// ---------- 材质 ----------
function makeMaterial(style, kind, normalTex) {
  const isA = style === 'A';
  const organicKind = kind === 'muscle' ? 'tissue' : kind;
  if (isA) {
    return enhanceOrganicMat(new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: kind === 'fat' ? 0.9 : kind === 'vessel' ? 0.7 : 0.86,
      metalness: 0,
      clearcoat: kind === 'vessel' ? 0.38 : 0.14,
      clearcoatRoughness: kind === 'vessel' ? 0.42 : 0.62,
      sheen: 0.85,
      sheenRoughness: 0.72,
      sheenColor: new THREE.Color('#ffe9d4'),
    }), organicKind);
  }
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: kind === 'fat' ? 0.5 : kind === 'vessel' ? 0.28 : 0.3,
    metalness: 0,
    clearcoat: kind === 'fat' ? 0.5 : 1.0,
    clearcoatRoughness: kind === 'fat' ? 0.35 : 0.14,
    sheen: 0.18,
    sheenRoughness: 0.4,
    sheenColor: new THREE.Color('#ffd6c8'),
    ior: 1.42,
    specularIntensity: 1.0,
    normalMap: normalTex,
    normalScale: new THREE.Vector2(kind === 'fat' ? 0.6 : 0.62, kind === 'fat' ? 0.6 : 0.62),
  });
  return enhanceOrganicMat(mat, organicKind);
}

function mixLight(a, b, t) {
  return new THREE.Color(a).lerp(new THREE.Color(b), t);
}

// ---------- 顶点着色 ----------
function paintMyocardium(geo, style) {
  const pal = PAL[style];
  const cV = new THREE.Color(pal.ventricle);
  const cVA = new THREE.Color(pal.ventricleApex);
  const cA = new THREE.Color(pal.atria);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  const col = new THREE.Color();
  const isA = style === 'A';
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    const wA = sstep(-0.03, 0.05, sdfVentricles(x, y, z) - sdfAtria(x, y, z));
    const tApex = sstep(0.1, -1.6, y); // 心尖方向 0→1（a>b 的 smoothstep 变体）
    col.copy(cV).lerp(cVA, tApex * (isA ? 0.45 : 0.55)).lerp(cA, wA);

    // 褶皱 / 沟槽遮蔽：沿法线往外采样，若仍在心肌内部说明处于凹陷处
    const d2 = heartMass(x + nx * 0.15, y + ny * 0.15, z + nz * 0.15);
    const occ = clamp01(-d2 / 0.15);
    const d3 = heartMass(x + nx * 0.4, y + ny * 0.4, z + nz * 0.4);
    const occ2 = clamp01(-d3 / 0.4);
    const ao = 1 - 0.34 * occ - 0.24 * occ2;

    // 心肌纹理色差（房室沟附近略深）
    const nz1 = fbm(x * 2.7 + 1.1, y * 2.7 + 4.2, z * 2.7 - 0.7);
    const baseShade = (isA ? 0.95 : 0.88) + (isA ? 0.09 : 0.24) * nz1;
    const k = baseShade * ao;
    colors[i * 3] = col.r * k;
    colors[i * 3 + 1] = col.g * k;
    colors[i * 3 + 2] = col.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function paintSurfacePart(geo, style, baseHex, kind) {
  const pal = PAL[style];
  const base = new THREE.Color(baseHex);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const n = pos.count;
  const colors = new Float32Array(n * 3);
  const isA = style === 'A';
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i);
    const d2 = heartMass(x + nx * 0.14, y + ny * 0.14, z + nz * 0.14);
    const occ = clamp01(-d2 / 0.14);
    const d3 = heartMass(x + nx * 0.34, y + ny * 0.34, z + nz * 0.34);
    const occ2 = clamp01(-d3 / 0.34);
    const ao = 1 - (kind === 'fat' ? 0.34 : 0.44) * occ - 0.24 * occ2;
    let shade;
    if (kind === 'fat') {
      const nz1 = fbm(x * 5.6 + 2.3, y * 5.6 - 1.4, z * 5.6 + 0.8);
      shade = 0.88 + 0.24 * nz1;
    } else {
      const nz1 = fbm(x * 3.2 + 0.4, y * 3.2 + 2.2, z * 3.2 - 1.1);
      shade = (isA ? 0.95 : 0.9) + (isA ? 0.08 : 0.16) * nz1;
    }
    const k = ao * shade;
    colors[i * 3] = base.r * k;
    colors[i * 3 + 1] = base.g * k;
    colors[i * 3 + 2] = base.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

// ---------- 切面封口（管壁圆环 + 暗色管腔） ----------
const _zAxis = new THREE.Vector3(0, 0, 1);
function addCap(group, info, facing, rimMat, lumenMat) {
  const t = info.tangent.clone().multiplyScalar(facing).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_zAxis, t);
  const R = info.radius;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(Math.max(0.01, R - 0.012), 0.02, 8, 20), rimMat);
  rim.position.copy(info.pos).addScaledVector(t, -0.002);
  rim.quaternion.copy(q);
  const lumen = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.008, R - 0.018), 20), lumenMat);
  lumen.position.copy(info.pos).addScaledVector(t, -0.022);
  lumen.quaternion.copy(q);
  group.add(rim, lumen);
}

// ---------- 脂肪条表面起伏（分叶状） ----------
function fatBump(t, a) {
  return 1 + 0.11 * Math.sin(a * 3 + t * 22) + 0.075 * Math.sin(a * 4 - t * 14 + 1.3) + 0.1 * Math.sin(t * 44 + 0.5) + 0.05 * Math.sin(t * 79 + a * 2);
}
function vesselBump(t, a) {
  return 1 + 0.03 * Math.sin(t * 37 + a * 2.0) + 0.014 * Math.sin(t * 83 - a * 3 + 1.0);
}

const VESSEL_GROUPS = [
  { name: 'aorta', pal: 'aorta', keys: ['aorta', 'brachiocephalic', 'lcc', 'lsca'] },
  { name: 'pulmonary', pal: 'pulmonary', keys: ['pulmonaryTrunk', 'lpa', 'rpa'] },
  { name: 'systemicVein', pal: 'systemicVein', keys: ['svc', 'ivc'] },
  { name: 'pulmonaryVein', pal: 'pulmonaryVein', keys: ['lspv', 'lipv', 'rspv', 'ripv'] },
];

export function buildHeart(style = 'A') {
  const pal = PAL[style];
  const isA = style === 'A';
  const group = new THREE.Group();
  group.name = `heart-${style}`;

  const normalTex = isA ? null : tissueNormalTex();
  const mats = {
    muscle: makeMaterial(style, 'muscle', normalTex),
    vessel: makeMaterial(style, 'vessel', normalTex),
    fat: makeMaterial(style, 'fat', normalTex),
  };
  const capCache = new Map();
  const getCapMats = (baseHex) => {
    const key = baseHex;
    if (capCache.has(key)) return capCache.get(key);
    const rimMat = enhanceOrganicMat(new THREE.MeshPhysicalMaterial({
      color: mixLight(baseHex, pal.rimMix, 0.42),
      roughness: isA ? 0.7 : 0.38,
      clearcoat: isA ? 0.3 : 0.8,
      clearcoatRoughness: 0.3,
    }), 'vessel');
    const lumenMat = enhanceOrganicMat(new THREE.MeshPhysicalMaterial({
      color: pal.lumen,
      roughness: isA ? 0.85 : 0.6,
      clearcoat: 0.2,
      side: THREE.DoubleSide,
    }), 'tissue');
    const v = { rimMat, lumenMat };
    capCache.set(key, v);
    return v;
  };

  // ---- 1) 心肌（SDF 行进四面体） ----
  const t0 = performance.now();
  const muscleGeo = marchTetrahedra(heartMass, HEART_BOUNDS.min, HEART_BOUNDS.max, 0.044);
  paintMyocardium(muscleGeo, style);
  const muscle = new THREE.Mesh(muscleGeo, mats.muscle);
  muscle.castShadow = true; muscle.receiveShadow = true;
  muscle.name = 'myocardium';
  group.add(muscle);

  // ---- 2) 大血管（直接 3D 路径） ----
  for (const grp of VESSEL_GROUPS) {
    const baseHex = pal[grp.pal];
    for (const key of grp.keys) {
      const def = VESSELS[key];
      const sw = sweepTube(def.pts, def.radii, { radial: 18, segT: Math.max(20, Math.round(10 + (def.radii[0] || 0.2) * 140)), bump: vesselBump });
      paintSurfacePart(sw.geometry, style, baseHex, 'vessel');
      const mesh = new THREE.Mesh(sw.geometry, mats.vessel);
      mesh.castShadow = true; mesh.receiveShadow = true;
      mesh.name = `vessel-${key}`;
      group.add(mesh);
      const { rimMat, lumenMat } = getCapMats(baseHex);
      if (def.cutStart) addCap(group, sw.start, -1, rimMat, lumenMat);
      if (def.cutEnd) addCap(group, sw.end, 1, rimMat, lumenMat);
    }
  }

  // ---- 3) 心外膜脂肪（沿沟槽，控制点投影到心肌表面） ----
  for (const key of Object.keys(GROOVE_FAT)) {
    const def = GROOVE_FAT[key];
    const snapped = def.pts.map((p) => projectPoint(heartMass, p, 0));
    const radii = def.radii || [def.radius];
    const sw = sweepTube(snapped, radii, { radial: 14, bump: fatBump });
    paintSurfacePart(sw.geometry, style, pal.fat, 'fat');
    const mesh = new THREE.Mesh(sw.geometry, mats.fat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = `fat-${key}`;
    group.add(mesh);
  }

  // ---- 4) 冠状动脉（亮红细管，骑在脂肪上） ----
  for (const key of Object.keys(ARTERIES)) {
    const def = ARTERIES[key];
    const snapped = def.pts.map((p) => projectPoint(heartMass, p, def.push ?? 0.05));
    const sw = sweepTube(snapped, def.radii, { radial: 9, segT: Math.max(16, Math.round(def.pts.length * 10)), bump: vesselBump });
    paintSurfacePart(sw.geometry, style, pal.artery, 'vessel');
    const mesh = new THREE.Mesh(sw.geometry, mats.vessel);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = `artery-${key}`;
    group.add(mesh);
  }

  // ---- 5) 心脏静脉（蓝 / 紫蓝细管） ----
  for (const key of Object.keys(VEINS)) {
    const def = VEINS[key];
    const snapped = def.pts.map((p) => projectPoint(heartMass, p, def.push ?? 0.05));
    const sw = sweepTube(snapped, def.radii, { radial: 9, segT: Math.max(16, Math.round(def.pts.length * 10)), bump: vesselBump });
    paintSurfacePart(sw.geometry, style, pal.vein, 'vessel');
    const mesh = new THREE.Mesh(sw.geometry, mats.vessel);
    mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.name = `vein-${key}`;
    group.add(mesh);
  }

  group.userData.buildMs = performance.now() - t0;
  group.userData.triangles = muscleGeo.index.count / 3;
  return { group, muscle, mats };
}