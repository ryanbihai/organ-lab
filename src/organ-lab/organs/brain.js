// 01 大脑 · 端脑为一个连续的卵圆形整体（两半球在正中线无缝相接，仅顶部有一道窄而深的大脑纵裂）
//            饱满圆润的脑回 + 窄而蜿蜒的脑沟 · 颞叶横向回与淡紫-天蓝分区 · 深外侧沟
//            + 小脑横向叶片 + 脑干（成对大脑脚 / 脑桥鼓包 / 延髓锥体与前正中裂）
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, sdfMesh, clayMat, sstep, TAU,
} from '../lib/organKit.js';

const COL = {
  cerebrum: '#f6a189', cerebrumTop: '#f9b49c',
  purple: '#ad9edb', purpleTop: '#c2b5e9',
  blue: '#86b4e4', blueTop: '#a1caf0',
  cerebellum: '#e78b75', cerebellumRidge: '#f3a08a',
  pons: '#f3c9a1', ponsTop: '#f8d7b3', medulla: '#f0c39a', medullaLow: '#e6b48a',
};

// ---------- 端脑母体（ax = |x|：左右两半在中线 x=0 处自然重叠融合，无切面、无缝隙） ----------
// 比例（顶面观）：左右宽 ≈ 1.72、前后长 ≈ 2.0（前窄后宽）、上下高 ≈ 1.42 —— 一个饱满的卵圆形整体
function cerebrumBase(ax, y, z) {
  // 全脑主体：以中线为中心的完整卵圆 → 左右半球在中线处天然连续无缝，前后极圆润无凹口
  let d = sdEllipsoid(ax, y, z, 0.00, 0.26, -0.02, 0.84, 0.70, 0.98);           // 全脑主卵圆（宽 1.68 / 长 1.96 / 高 1.40）
  d = smin(d, sdEllipsoid(ax, y, z, 0.00, 0.18, 0.42, 0.64, 0.60, 0.58), 0.22);   // 额部（前窄）
  d = smin(d, sdEllipsoid(ax, y, z, 0.46, 0.28, -0.34, 0.42, 0.66, 0.60), 0.20);  // 顶叶外侧隆起（后宽）
  d = smin(d, sdEllipsoid(ax, y, z, 0.64, -0.15, 0.08, 0.30, 0.20, 0.50), 0.15);  // 颞叶体
  d = smin(d, sdRoundCone(ax, y, z, 0.62, -0.17, 0.34, 0.54, -0.20, 0.60, 0.18, 0.135), 0.13); // 颞极
  d = smin(d, sdEllipsoid(ax, y, z, 0.34, 0.02, -0.80, 0.34, 0.36, 0.28), 0.18); // 枕极
  // 脑底切迹：脑干 / 小脑让位
  d = smax(d, -sdEllipsoid(ax, y, z, 0.00, -0.58, 0.10, 0.30, 0.32, 0.50), 0.10);
  d = smax(d, -sdEllipsoid(ax, y, z, 0.00, -0.64, -0.42, 0.68, 0.42, 0.50), 0.10);
  return d;
}

// ---------- 外侧沟高度（>0 = 额顶叶一侧，<0 = 颞叶一侧）：前低后高 ----------
const sulcusY = (ax, z) => -0.04 + 0.26 * (ax - 0.50) - 0.18 * z;
const F_GR = 14.0;  // 脑回频率（回距 π/F ≈ 0.22）
const W_GR = 0.62;  // 脑沟槽宽参数

function temporalW(ax, y, z) {
  return sstep(-0.04, 0.04, sulcusY(ax, z) - y) * sstep(0.22, 0.36, ax);
}

// 脑沟强度 e：0 = 脑回脊顶，1 = 沟底（高斯槽：窄而圆底的沟 + 饱满圆拱的回；处处平滑无尖角）
function grooveMask(ax, y, z) {
  const wx = ax + 0.10 * Math.sin(2.5 * y + 1.8 * z + 0.7) + 0.05 * Math.sin(4.2 * z - 1.6 * y) + 0.04 * Math.sin(3.4 * y + 2.3);
  const wy = y + 0.10 * Math.sin(2.2 * z + 1.8 * ax + 1.3) + 0.05 * Math.sin(3.8 * ax - 2.0 * z) + 0.04 * Math.sin(3.1 * z + 1.7);
  const wz = z + 0.10 * Math.sin(2.4 * ax + 1.7 * y + 0.7) + 0.05 * Math.sin(3.6 * y - 1.8 * ax) + 0.04 * Math.sin(3.3 * ax + 2.1);
  const g = Math.sin(F_GR * wx) * Math.cos(F_GR * wy) + Math.sin(F_GR * wy) * Math.cos(F_GR * wz) + Math.sin(F_GR * wz) * Math.cos(F_GR * wx);
  const e1 = Math.exp(-(g * g) / (W_GR * W_GR)); // 主脑回场（额顶枕）
  // 颞叶横向平行回（回距 ≈ 0.17）
  const s = Math.sin(Math.PI * (y + 0.045 * Math.sin(2.4 * z + 1.6 * ax) + 0.028 * Math.sin(5.2 * z + 1.0)) / 0.165);
  const e2 = Math.exp(-(s * s) / (0.42 * 0.42));
  return e1 + (e2 - e1) * temporalW(ax, y, z);
}

function cerebrumSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = cerebrumBase(ax, y, z);
  const e = grooveMask(ax, y, z);
  const rel = 1 - 0.34 * temporalW(ax, y, z); // 颞叶横向回浅一些、更圆润
  d = d - 0.030 * rel * (1 - e) + 0.014 * rel * e; // 回顶外凸 0.030 / 沟底内凹 0.014
  // 外侧沟主沟（连续深沟，分隔额顶叶与颞叶）
  const yS = sulcusY(ax, z);
  const sul = Math.exp(-((y - yS) * (y - yS)) / (0.085 * 0.085));
  d += 0.046 * sul * sstep(0.28, 0.40, ax) * sstep(-0.88, -0.66, z) * sstep(0.80, 0.62, z);
  // 大脑纵裂：自顶向下的窄而深直沟（只切顶部，底部由胼胝体侧融合相连 → 两半球基本无缝）
  d = smax(d, -sdEllipsoid(x, y, z, 0.00, 0.99, -0.06, 0.047, 0.68, 1.05), 0.026);
  return d;
}

// ---------- 小脑（左右半球 + 横向叶片 + 中线小脑溪；叶片用平滑高斯槽） ----------
const CBL_PH = (ax, y, z) => (y + 0.055 * Math.sin(3.0 * z + 1.5 * ax) + 0.06 * (ax - 0.36) * (ax - 0.36) + 0.022 * Math.sin(6.0 * z)) / 0.125;
function cerebellumSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = sdEllipsoid(ax, y, z, 0.40, -0.60, -0.44, 0.36, 0.25, 0.38); // 小脑半球（比端脑窄）
  d = smin(d, sdEllipsoid(ax, y, z, 0.33, -0.72, -0.38, 0.24, 0.12, 0.26), 0.12); // 下份（扁桃体区）
  d = smax(d, 0.024 - ax, 0.03);
  d = smin(d, sdEllipsoid(x, y, z, 0.00, -0.55, -0.46, 0.115, 0.22, 0.40), 0.05); // 小脑蚓（中线填充）
  const s = Math.sin(TAU * CBL_PH(ax, y, z));
  const e = Math.exp(-(s * s) / (0.45 * 0.45));
  d = d - 0.022 * (1 - e) + 0.007 * e; // 叶脊外凸 / 叶沟内凹
  return d;
}

// ---------- 脑干（成对大脑脚 / 脑桥鼓包 / 延髓圆锥 + 前正中裂 / 小脑下脚） ----------
function brainstemSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = sdSphere(ax, y, z, 0.21, -0.30, 0.16, 0.160); // 大脑脚圆包
  d = smin(d, sdRoundCone(ax, y, z, 0.21, -0.34, 0.14, 0.25, -0.48, 0.05, 0.15, 0.15), 0.08);
  d = smin(d, sdEllipsoid(x, y, z, 0.00, -0.56, 0.08, 0.285, 0.200, 0.240), 0.10); // 脑桥（宽圆鼓包）
  d = smin(d, sdRoundCone(x, y, z, 0.00, -0.68, -0.02, 0.00, -1.05, -0.07, 0.165, 0.115), 0.12); // 延髓
  d = smin(d, sdRoundCone(ax, y, z, 0.052, -0.72, 0.070, 0.040, -0.96, 0.045, 0.060, 0.040), 0.05); // 延髓锥体
  d = smin(d, sdRoundCone(ax, y, z, 0.09, -0.67, -0.10, 0.30, -0.60, -0.36, 0.125, 0.135), 0.10); // 小脑下脚
  d = smin(d, sdRoundCone(x, y, z, 0.00, -0.64, -0.42, 0.00, -0.52, -0.48, 0.170, 0.160), 0.12); // 中脑被盖衔接（藏在纵裂底）
  // 前正中裂（延髓中上段竖向浅沟）
  d += 0.018 * Math.exp(-(x * x) / (0.028 * 0.028)) * sstep(-0.02, 0.07, z) * sstep(-0.70, -0.82, y);
  return d;
}

// ---------- 顶点着色 ----------
const _cPurple = new THREE.Color(COL.purple), _cPurpleTop = new THREE.Color(COL.purpleTop);
const _cBlue = new THREE.Color(COL.blue), _cBlueTop = new THREE.Color(COL.blueTop);
const _cTop = new THREE.Color(COL.cerebrumTop);
const _cRidge = new THREE.Color(COL.cerebellumRidge);
const _cPonsTop = new THREE.Color(COL.ponsTop), _cMedLow = new THREE.Color(COL.medullaLow);
const _t1 = new THREE.Color(), _t2 = new THREE.Color();

function cortexFn(c, x, y, z) {
  const ax = Math.abs(x);
  const e = grooveMask(ax, y, z);
  const ridge = 1 - e; // 1 = 回顶，0 = 沟底
  const yS = sulcusY(ax, z);
  const wW = sstep(-0.04, 0.04, yS - y) * sstep(0.22, 0.36, ax); // 颞叶
  const wB = wW * sstep(-0.05, 0.05, yS - 0.16 - y); // 蓝带（颞中 / 下回）
  if (wW > 0.001) {
    _t1.copy(_cPurple).lerp(_cPurpleTop, 0.55 * ridge);
    _t2.copy(_cBlue).lerp(_cBlueTop, 0.55 * ridge);
    c.lerp(_t1, wW * (1 - wB));
    c.lerp(_t2, wB);
  }
  c.lerp(_cTop, 0.34 * ridge * (1 - wW)); // 珊瑚回顶提亮
  // 纵裂壁略深（靠近中线的上部）
  const fis = Math.exp(-(x * x) / (0.09 * 0.09)) * sstep(0.42, 0.72, y);
  const k = (1.0 + 0.06 * (ridge - 0.5) - 0.05 * e) * (0.95 + 0.08 * THREE.MathUtils.clamp((y + 0.7) / 1.8, 0, 1)) * (1 - 0.10 * fis);
  c.multiplyScalar(k);
}

function cerebellumFn(c, x, y, z) {
  const ax = Math.abs(x);
  const s = Math.sin(TAU * CBL_PH(ax, y, z));
  const e = Math.exp(-(s * s) / (0.45 * 0.45));
  const ridge = 1 - e;
  c.lerp(_cRidge, 0.55 * ridge);
  c.multiplyScalar((1 - 0.13 * e) * (0.94 + 0.08 * sstep(-0.90, -0.42, y)));
}

function brainstemFn(c, x, y, z) {
  c.lerp(_cPonsTop, 0.55 * sstep(-0.68, -0.50, y));
  c.lerp(_cMedLow, 0.35 * sstep(-0.76, -1.04, y));
}

// 镜像几何：x → −x 并翻转三角形绕序，保持朝外法线（mergeByMaterial 会烘焙变换，不能只靠负缩放）
function mirrorGeoX(geo) {
  const g2 = geo.clone();
  g2.scale(-1, 1, 1);
  const idx = g2.index.array;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  g2.index.needsUpdate = true;
  return g2;
}

export default {
  id: 'brain',
  name: '大脑',
  en: 'BRAIN',
  detail: '端脑为连续卵圆形整体（左右半球在中线无缝相接，顶部一道窄深大脑纵裂）· 饱满脑回与蜿蜒脑沟 · 深外侧沟 · 颞叶横向回（淡紫 / 天蓝分区）· 小脑横向叶片与中线小脑溪 · 脑干（成对大脑脚 / 脑桥鼓包 / 延髓锥体与前正中裂）',
  anchors: [
    { id: 'frontal', name: '额叶', p: [0.3, 0.44, 0.82] },
    { id: 'parietal', name: '顶叶', p: [0.46, 0.86, -0.34]  },
    { id: 'temporal', name: '颞叶', p: [0.86, -0.2, 0.25] },
    { id: 'occipital', name: '枕叶', p: [0.22, 0.15, -0.98] , n: [0, 0, -1] },
    { id: 'cerebellum', name: '小脑', p: [-0.42, -0.62, -0.74] , n: [0, 0, -1] },
    { id: 'brainstem', name: '脑干', p: [0.0, -0.6, 0.36] },
    { id: 'mca-territory', name: '大脑中动脉供血区', p: [0.88, 0.24, 0.14] },
    { id: 'longitudinal-fissure', name: '大脑纵裂', p: [0.0, 0.92, 0.05] , n: [0, 1, 0] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 端脑：单侧（x≥0）网格化后镜像；中线上两半共享同一连续 SDF 曲面，无缝融合 ----
    const hemi = sdfMesh(g, cerebrumSdf, [0.0, -0.74, -1.14], [1.16, 1.10, 1.06], 0.0305, COL.cerebrum, {
      varAmp: 0.04, varFreq: 2.6, occAmt: [0.26, 0.15], occDepth: [0.08, 0.22], name: 'cerebrum-r', fn: cortexFn,
    });
    const leftGeo = mirrorGeoX(hemi.geo);
    const left = new THREE.Mesh(leftGeo, clayMat('tissue'));
    left.name = 'cerebrum-l';
    left.castShadow = true; left.receiveShadow = true;
    g.add(left);

    // ---- 小脑 ----
    sdfMesh(g, cerebellumSdf, [-0.84, -0.94, -0.92], [0.84, -0.26, -0.02], 0.031, COL.cerebellum, {
      varAmp: 0.04, varFreq: 2.8, occAmt: [0.28, 0.16], occDepth: [0.08, 0.22], name: 'cerebellum', fn: cerebellumFn,
    });

    // ---- 脑干 ----
    sdfMesh(g, brainstemSdf, [-0.48, -1.20, -0.62], [0.48, -0.08, 0.38], 0.038, COL.pons, {
      varAmp: 0.04, varFreq: 2.8, occAmt: [0.26, 0.15], occDepth: [0.08, 0.22], name: 'brainstem', fn: brainstemFn,
    });

    return g;
  },
};