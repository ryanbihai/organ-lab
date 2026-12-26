// 05 口腔与牙齿 · 磨牙冠状剖面浮雕：外层牙体（牙釉质 / 牙根）+ 阶梯切面露出牙本质层与牙髓腔 / 根管
// + 双牙根（略分叉）+ 牙龈袖口 + 牙槽骨（含骨小梁斑驳）
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, fbm, sdfMesh, sstep,
} from '../lib/organKit.js';

const COL = {
  enamel: '#fbf6ea', enamelHi: '#ffffff', enamelShade: '#f1ead9',
  root: '#efd7a8', rootHi: '#f7e6c6',
  dentin: '#f1d8a8', dentinHi: '#f8e7c8', dentinDeep: '#e4c48d',
  pulp: '#e87c78', pulpDeep: '#d96564', pulpHi: '#f5a39c',
  gum: '#f0998f', gumHi: '#f8b7ab', gumDeep: '#de7f78',
  bone: '#eedcc0', boneHi: '#f7ecd6', boneDeep: '#dcc6a4',
};

// ---------- 牙体外形（外层）：牙冠双牙尖 + 牙颈 + 双牙根 ----------
function toothOuterSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0.36, -0.02, 0.40, 0.26, 0.30);              // 牙冠主体
  d = smin(d, sdSphere(x, y, z, -0.16, 0.56, -0.02, 0.17), 0.10);              // 近中牙尖
  d = smin(d, sdSphere(x, y, z, 0.16, 0.56, -0.02, 0.17), 0.10);               // 远中牙尖
  d = smax(d, -sdEllipsoid(x, y, z, 0.0, 0.66, 0.10, 0.025, 0.20, 0.20), 0.04); // 咬合面中央沟
  d = smin(d, sdRoundCone(x, y, z, 0, 0.14, -0.04, 0, -0.02, -0.04, 0.30, 0.27), 0.10); // 牙颈
  // 双牙根：向外分叉后向内收，末端圆钝
  for (const sgn of [-1, 1]) {
    let r = sdRoundCone(x, y, z, sgn * 0.14, -0.05, -0.06, sgn * 0.22, -0.38, -0.07, 0.155, 0.100);
    r = smin(r, sdRoundCone(x, y, z, sgn * 0.22, -0.38, -0.07, sgn * 0.20, -0.74, -0.08, 0.100, 0.035), 0.06);
    d = smin(d, r, 0.10);
  }
  return d;
}

// ---------- 牙本质层（等比缩小版牙体） ----------
function dentinSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0.35, -0.02, 0.31, 0.20, 0.24);
  d = smin(d, sdSphere(x, y, z, -0.12, 0.52, -0.02, 0.12), 0.08);
  d = smin(d, sdSphere(x, y, z, 0.12, 0.52, -0.02, 0.12), 0.08);
  d = smin(d, sdRoundCone(x, y, z, 0, 0.14, -0.04, 0, 0.0, -0.04, 0.25, 0.23), 0.08);
  for (const sgn of [-1, 1]) {
    let r = sdRoundCone(x, y, z, sgn * 0.12, -0.04, -0.06, sgn * 0.19, -0.34, -0.07, 0.105, 0.070);
    r = smin(r, sdRoundCone(x, y, z, sgn * 0.19, -0.34, -0.07, sgn * 0.18, -0.66, -0.08, 0.070, 0.028), 0.05);
    d = smin(d, r, 0.08);
  }
  return d;
}

// ---------- 牙髓腔 + 髓角 + 双根管 ----------
function pulpSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, 0.28, -0.02, 0.15, 0.16, 0.14);
  for (const sgn of [-1, 1]) {
    d = smin(d, sdRoundCone(x, y, z, 0, 0.34, -0.02, sgn * 0.12, 0.50, -0.02, 0.050, 0.030), 0.06); // 髓角
    let c = sdRoundCone(x, y, z, sgn * 0.11, 0.12, 0.0, sgn * 0.20, -0.36, 0.02, 0.075, 0.042);
    c = smin(c, sdRoundCone(x, y, z, sgn * 0.20, -0.36, 0.02, sgn * 0.19, -0.66, 0.02, 0.042, 0.026), 0.04);
    d = smin(d, c, 0.05);
  }
  return d;
}

// ---------- 牙龈袖口（包绕牙颈） ----------
function gumSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, -0.12, 0.0, 0.58, 0.16, 0.17);
  // 减去包绕牙颈的通道（留浅龈沟）
  d = smax(d, -sdEllipsoid(x, y, z, 0, -0.02, 0.0, 0.295, 0.27, 0.30), 0.045);
  return d;
}

// ---------- 牙槽骨（托住双牙根） ----------
function boneSdf(x, y, z) {
  let d = sdEllipsoid(x, y, z, 0, -0.58, 0.0, 0.60, 0.46, 0.16);
  d = smax(d, -(toothOuterSdf(x, y, -0.04) - 0.020), 0.035);
  // 骨小梁多孔质感
  d += 0.020 * (fbm(x * 7.0 + 1.3, y * 7.0 - 0.5, z * 7.0 + 2.0) - 0.5)
     + 0.012 * (fbm(x * 14.0 + 3.6, y * 14.0 + 1.1, z * 14.0 - 1.2) - 0.5);
  return d;
}

const _cHi = new THREE.Color(COL.enamelHi);
const _cShade = new THREE.Color(COL.enamelShade);
const _cRoot = new THREE.Color(COL.root);
const _cRootHi = new THREE.Color(COL.rootHi);

function outerFn(c, x, y, z) {
  // 牙冠釉质：洁白温润；靠近牙颈向根部象牙黄过渡
  const wRoot = sstep(0.12, -0.06, y);
  c.lerp(_cRoot, wRoot);
  c.lerp(_cRootHi, 0.30 * wRoot);
  // 牙尖受光提亮
  c.lerp(_cHi, 0.35 * sstep(0.30, 0.60, y) * (1 - wRoot));
  // 切面边缘略压灰（釉质厚度的层次感）
  c.lerp(_cShade, 0.22 * sstep(-0.04, 0.0, z) * (1 - wRoot));
  c.multiplyScalar(0.97 + 0.06 * fbm(x * 5.0, y * 5.0 + 0.4, z * 5.0 + 1.2));
}

const _cDentinHi = new THREE.Color(COL.dentinHi);
const _cDentinDeep = new THREE.Color(COL.dentinDeep);
function dentinFn(c, x, y, z) {
  c.lerp(_cDentinHi, 0.40 * sstep(0.08, 0.02, z));
  c.lerp(_cDentinDeep, 0.30 * sstep(-0.02, -0.08, z));
  c.multiplyScalar(0.95 + 0.09 * fbm(x * 6.0 + 0.8, y * 6.0 - 0.3, z * 6.0 + 1.7));
}

const _cPulpDeep = new THREE.Color(COL.pulpDeep);
const _cPulpHi = new THREE.Color(COL.pulpHi);
function pulpFn(c, x, y, z) {
  c.lerp(_cPulpHi, 0.40 * sstep(0.10, 0.03, y));
  c.lerp(_cPulpDeep, 0.35 * sstep(0.0, -0.5, y));
  c.multiplyScalar(0.95 + 0.08 * fbm(x * 5.5 + 0.2, y * 5.5 + 1.1, z * 5.5 - 0.4));
}

const _cGumHi = new THREE.Color(COL.gumHi);
const _cGumDeep = new THREE.Color(COL.gumDeep);
function gumFn(c, x, y, z) {
  c.lerp(_cGumHi, 0.52 * sstep(0.0, 0.03, z));
  c.lerp(_cGumDeep, 0.35 * sstep(0.0, -0.10, y));
  c.multiplyScalar(0.95 + 0.09 * fbm(x * 4.4 + 1.0, y * 4.4 - 0.6, z * 4.4 + 0.9));
}

const _cBoneHi = new THREE.Color(COL.boneHi);
const _cBoneDeep = new THREE.Color(COL.boneDeep);
function boneFn(c, x, y, z) {
  c.lerp(_cBoneHi, 0.45 * sstep(-0.04, -0.01, z));
  c.lerp(_cBoneDeep, 0.45 * sstep(0.50, 0.20, fbm(x * 7.0 + 1.3, y * 7.0 - 0.5, z * 7.0 + 2.0)));
  c.multiplyScalar(0.95 + 0.10 * fbm(x * 13.0 + 3.6, y * 13.0 + 1.1, z * 13.0 - 1.2));
}

export default {
  id: 'oral',
  name: '口腔与牙齿',
  en: 'TOOTH',
  detail: '磨牙冠状剖面：牙冠双牙尖（牙釉质）· 阶梯切面露出牙本质层与牙髓腔 / 根管（珊瑚红）· 双牙根略分叉 · 牙龈袖口 · 牙槽骨（骨小梁斑驳）',
  anchors: [
    { id: 'crown', name: '牙冠', p: [0.0, 0.62, 0.02] },
    { id: 'enamel', name: '牙釉质', p: [-0.30, 0.44, 0.02] },
    { id: 'dentin', name: '牙本质', p: [-0.22, 0.34, 0.03] },
    { id: 'pulp', name: '牙髓', p: [0.0, 0.27, 0.04] },
    { id: 'root', name: '牙根', p: [0.22, -0.45, 0.02] },
    { id: 'neck', name: '牙颈', p: [0.30, 0.08, 0.02] },
    { id: 'gum', name: '牙龈', p: [-0.48, -0.10, 0.04] },
    { id: 'alveolar-bone', name: '牙槽骨', p: [0.52, -0.52, -0.01] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 外层牙体（釉质牙冠 + 牙根）：切面 z ≤ 0 ----
    sdfMesh(g, (x, y, z) => smax(toothOuterSdf(x, y, z), z - 0.0, 0.012), [-0.52, -0.86, -0.36], [0.52, 0.80, 0.06], 0.016, COL.enamel, {
      kind: 'gloss', varAmp: 0.03, varFreq: 2.8, occAmt: [0.30, 0.18], occDepth: [0.06, 0.18], name: 'tooth-outer', fn: outerFn,
    });

    // ---- 牙本质层：切面 z ≤ 0.014（高出釉质切面，形成阶梯剖面） ----
    sdfMesh(g, (x, y, z) => smax(dentinSdf(x, y, z), z - 0.014, 0.010), [-0.40, -0.72, -0.30], [0.40, 0.66, 0.05], 0.015, COL.dentin, {
      kind: 'bone', varAmp: 0.035, varFreq: 3.0, occAmt: [0.26, 0.16], occDepth: [0.05, 0.14], name: 'dentin', fn: dentinFn,
    });

    // ---- 牙髓：切面 z ≤ 0.028（最前层，露出髓腔与根管） ----
    sdfMesh(g, (x, y, z) => smax(pulpSdf(x, y, z), z - 0.028, 0.008), [-0.28, -0.70, -0.24], [0.28, 0.60, 0.06], 0.012, COL.pulp, {
      kind: 'vessel', varAmp: 0.04, varFreq: 3.2, occAmt: [0.24, 0.15], occDepth: [0.04, 0.12], name: 'pulp', fn: pulpFn,
    });

    // ---- 牙龈袖口：切面 z ≤ 0.020 ----
    sdfMesh(g, (x, y, z) => smax(gumSdf(x, y, z), z - 0.020, 0.014), [-0.62, -0.30, -0.22], [0.62, 0.14, 0.06], 0.020, COL.gum, {
      kind: 'tissue', varAmp: 0.05, varFreq: 3.0, occAmt: [0.28, 0.18], occDepth: [0.05, 0.14], name: 'gingiva', fn: gumFn,
    });

    // ---- 牙槽骨：切面 z ≤ -0.015（位于牙根之后） ----
    sdfMesh(g, (x, y, z) => smax(boneSdf(x, y, z), z + 0.015, 0.016), [-0.66, -1.06, -0.24], [0.66, -0.08, 0.02], 0.019, COL.bone, {
      kind: 'bone', varAmp: 0.05, varFreq: 3.0, occAmt: [0.36, 0.24], occDepth: [0.06, 0.16], name: 'alveolar-bone', fn: boneFn,
    });

    return g;
  },
};