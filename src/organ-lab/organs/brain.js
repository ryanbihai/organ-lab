// 01 大脑（v2 精修版）· 1.32:1 真实卵圆比例 + 贯通额枕极的完整纵裂 + 左右半球真实非对称脑回
//                     + 窄深 V 形脑沟与饱满圆拱脑回 + 显性中央沟与斜行外侧裂（无缝一体颞叶，消除紫色裙边）
//                     + 细密小脑叶片 + 饱满脑桥 + 严格贴壁嵌合的 Willis 环与椎-基底动脉（零悬空牙签血管）
import * as THREE from 'three';
import {
  smin, smax, sdSphere, sdEllipsoid, sdRoundCone, sdfMesh, addSweep, addSphere, sstep, TAU,
} from '../lib/organKit.js';

const COL = {
  cerebrum: '#d47b67', cerebrumTop: '#e3907c',
  temporal: '#cf7870', temporalTop: '#df8c83',
  sulcus: '#a84e46',
  cerebellum: '#c8705d', cerebellumRidge: '#de8974',
  pons: '#e2b48d', ponsTop: '#edc59f', medulla: '#dba980', medullaLow: '#cf9972',
  artery: '#e25a48', arteryHi: '#ec7c6a',
  pituitary: '#e6b482', pituitaryStalk: '#d8a06c',
};

// ---------- 端脑母体（前后拉长 1.32:1 卵圆，颞叶柔和收拢在轮廓内，外侧裂清晰自然） ----------
function cerebrumBase(ax, y, z) {
  let d = sdEllipsoid(ax, y, z, 0.00, 0.25, -0.02, 0.78, 0.68, 1.04);           // 主卵圆（宽 1.56 / 长 2.08 → 1.33:1）
  d = smin(d, sdEllipsoid(ax, y, z, 0.00, 0.16, 0.46, 0.58, 0.56, 0.58), 0.24);   // 额极（前窄圆润）
  d = smin(d, sdEllipsoid(ax, y, z, 0.40, 0.28, -0.34, 0.40, 0.62, 0.62), 0.22);  // 顶叶外侧隆起
  d = smin(d, sdEllipsoid(ax, y, z, 0.50, -0.10, 0.06, 0.28, 0.23, 0.50), 0.18);  // 颞叶体（自然收拢不外翻）
  d = smin(d, sdRoundCone(ax, y, z, 0.48, -0.13, 0.30, 0.42, -0.16, 0.54, 0.18, 0.13), 0.14); // 颞极
  d = smin(d, sdEllipsoid(ax, y, z, 0.30, 0.02, -0.84, 0.32, 0.34, 0.28), 0.20);  // 枕极
  // 脑底切迹：为脑干与小脑腾出贴合窝
  d = smax(d, -sdEllipsoid(ax, y, z, 0.00, -0.56, 0.08, 0.30, 0.32, 0.46), 0.10);
  d = smax(d, -sdEllipsoid(ax, y, z, 0.00, -0.60, -0.44, 0.64, 0.38, 0.48), 0.10);
  return d;
}

// 外侧裂（Sylvian fissure）：仅作用于外侧颞叶区间（z ∈ [-0.46, 0.62]），绝不蔓延至枕叶背面变成平行横条
const sulcusY = (ax, z) => 0.02 + 0.16 * (ax - 0.46) - 0.30 * z;
const F_GR = 14.4;
const W_GR = 0.42; // 紧致窄深 V 缝 + 饱满凸圆脑回顶

function temporalW(ax, y, z) {
  return sstep(-0.04, 0.05, sulcusY(ax, z) - y) * sstep(0.28, 0.44, ax) * sstep(-0.52, -0.22, z) * sstep(0.68, 0.42, z);
}

// 脑沟强度 e（左右非对称 + 颞叶保留 65% 自然蜿蜒脑回，彻底消除背面光滑横条纹）
function grooveMask(x, y, z) {
  const ax = Math.abs(x);
  const asym = sstep(-0.16, 0.16, x);
  const px = asym * 0.42, py = asym * 0.67, pz = asym * 0.53;
  const wx = ax + 0.12 * Math.sin(2.1 * y + 1.6 * z + 0.7 + px) + 0.055 * Math.sin(4.1 * z - 1.7 * y + 0.5 + py) + 0.035 * Math.sin(3.3 * y + 2.4 * ax + pz);
  const wy = y  + 0.12 * Math.sin(2.0 * z + 1.7 * ax + 1.3 + py) + 0.055 * Math.sin(3.7 * ax - 2.1 * z - 0.3 + pz) + 0.035 * Math.sin(3.0 * z + 1.8 * y + px);
  const wz = z  + 0.12 * Math.sin(2.3 * ax + 1.5 * y + 0.7 + pz) + 0.055 * Math.sin(3.5 * y - 1.9 * ax + 0.8 + px) + 0.035 * Math.sin(3.2 * ax + 2.0 * z + py);
  const fLocal = F_GR * (0.94 + 0.10 * sstep(0.65, -0.55, z));
  const g = Math.sin(fLocal * wx) * Math.cos(fLocal * wy) + Math.sin(fLocal * wy) * Math.cos(fLocal * wz) + Math.sin(fLocal * wz) * Math.cos(fLocal * wx);
  const e1 = Math.exp(-(g * g) / (W_GR * W_GR));
  // 颞叶：仅叠加 35% 斜行颞上/中沟趋势，主体仍为真实立体蜿蜒脑回
  const s = Math.sin(Math.PI * (y + 0.28 * z + 0.06 * Math.sin(3.2 * z + 2.0 * ax + px)) / 0.19);
  const e2 = Math.exp(-(s * s) / (0.36 * 0.36));
  const tw = temporalW(ax, y, z);
  return e1 * (1 - 0.35 * tw) + e2 * (0.35 * tw);
}

function cerebrumSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = cerebrumBase(ax, y, z);
  const e = grooveMask(x, y, z);
  d = d - 0.032 * (1 - e) + 0.022 * e; // 饱满紧贴的脑回与窄深 V 沟

  // 1) 中央沟（Central sulcus / Rolando）
  const zCentral = -0.08 + 0.38 * (0.85 - y) + 0.045 * Math.sin(y * 6.5 + (x < 0 ? 0.5 : 0));
  const cen = Math.exp(-((z - zCentral) * (z - zCentral)) / (0.046 * 0.046));
  d += 0.040 * cen * sstep(0.08, 0.20, ax) * sstep(0.08, 0.28, y);

  // 2) 外侧裂（Sylvian fissure）：显性深沟，仅止于顶颞交界（不横穿枕叶）
  const yS = sulcusY(ax, z);
  const sul = Math.exp(-((y - yS) * (y - yS)) / (0.062 * 0.062));
  d += 0.058 * sul * sstep(0.28, 0.42, ax) * sstep(-0.56, -0.30, z) * sstep(0.76, 0.50, z);

  // 3) 光滑完整大脑纵裂：略宽唇缘圆角 (k=0.044) 彻底消除拉链状网格锯齿，并向下贯通至额极底面
  const fisCut = sdEllipsoid(x, y, z, 0.00, 0.38, -0.02, 0.044, 0.96, 1.28);
  d = smax(d, -fisCut, 0.044);
  return d;
}

// ---------- 小脑（细密清晰的平行弧形小脑叶 folia：波距 0.090 + 步长 0.024 → 3.8 体素/波，零混叠清晰锐利） ----------
const CBL_PH = (ax, y, z) => (y + 0.035 * Math.sin(3.0 * z + 1.4 * ax) + 0.065 * (ax - 0.34) * (ax - 0.34)) / 0.090;
function cerebellumSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = sdEllipsoid(ax, y, z, 0.37, -0.52, -0.46, 0.34, 0.23, 0.36);
  d = smin(d, sdEllipsoid(ax, y, z, 0.30, -0.64, -0.40, 0.22, 0.11, 0.24), 0.10);
  d = smax(d, 0.020 - ax, 0.028);
  d = smin(d, sdEllipsoid(x, y, z, 0.00, -0.48, -0.48, 0.11, 0.20, 0.36), 0.05);
  const s = Math.sin(TAU * CBL_PH(ax, y, z));
  const e = Math.exp(-(s * s) / (0.36 * 0.36));
  d = d - 0.015 * (1 - e) + 0.010 * e; // 清晰精致的平行弧形叶片
  return d;
}

// ---------- 脑干（饱满前凸脑桥 + 清晰脑桥延髓沟阶梯分界 + 延髓锥体） ----------
function brainstemSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = sdSphere(ax, y, z, 0.19, -0.28, 0.15, 0.165);
  d = smin(d, sdRoundCone(ax, y, z, 0.19, -0.32, 0.13, 0.22, -0.46, 0.05, 0.155, 0.155), 0.08);
  d = smin(d, sdEllipsoid(x, y, z, 0.00, -0.50, 0.12, 0.315, 0.220, 0.295), 0.08); // 饱满前凸脑桥
  d = smin(d, sdRoundCone(x, y, z, 0.00, -0.68, -0.02, 0.00, -1.04, -0.06, 0.165, 0.115), 0.07); // 较细延髓（清晰阶梯分界）
  d = smin(d, sdRoundCone(ax, y, z, 0.052, -0.72, 0.075, 0.040, -0.96, 0.048, 0.058, 0.040), 0.045);
  d = smin(d, sdRoundCone(ax, y, z, 0.09, -0.62, -0.10, 0.28, -0.54, -0.36, 0.125, 0.135), 0.10);
  d = smin(d, sdRoundCone(x, y, z, 0.00, -0.58, -0.42, 0.00, -0.46, -0.48, 0.170, 0.160), 0.12);
  // 清晰脑桥延髓横沟（Pontomedullary sulcus）
  d += 0.026 * Math.exp(-((y + 0.67) * (y + 0.67)) / (0.036 * 0.036)) * sstep(-0.05, 0.14, z);
  // 脑桥前正中基底沟 + 延髓前正中裂
  d += 0.018 * Math.exp(-(x * x) / (0.040 * 0.040)) * sstep(0.10, 0.28, z) * sstep(-0.70, -0.50, y) * sstep(-0.28, -0.38, y);
  d += 0.016 * Math.exp(-(x * x) / (0.026 * 0.026)) * sstep(-0.02, 0.08, z) * sstep(-0.68, -0.82, y);
  return d;
}

// 供脑底血管严格贴壁投影的联合 SDF
const brainHostSdf = (x, y, z) => Math.min(cerebrumSdf(x, y, z), brainstemSdf(x, y, z));

// ---------- 顶点着色 ----------
const _cTemp = new THREE.Color(COL.temporal), _cTempTop = new THREE.Color(COL.temporalTop);
const _cTop = new THREE.Color(COL.cerebrumTop);
const _cSulcus = new THREE.Color(COL.sulcus);
const _cRidge = new THREE.Color(COL.cerebellumRidge);
const _cPonsTop = new THREE.Color(COL.ponsTop), _cMedLow = new THREE.Color(COL.medullaLow);
const _t1 = new THREE.Color();

function cortexFn(c, x, y, z) {
  const ax = Math.abs(x);
  const e = grooveMask(x, y, z);
  const ridge = 1 - e;
  const yS = sulcusY(ax, z);
  const wW = temporalW(ax, y, z);
  if (wW > 0.001) {
    _t1.copy(_cTemp).lerp(_cTempTop, 0.45 * ridge);
    c.lerp(_t1, wW);
  }
  c.lerp(_cTop, 0.30 * ridge * (1 - wW));
  // 脑沟 + 外侧裂 + 中央沟暖暗红软脑膜微血管层次
  const zCentral = -0.08 + 0.38 * (0.85 - y);
  const cen = Math.exp(-((z - zCentral) * (z - zCentral)) / (0.052 * 0.052)) * sstep(0.08, 0.20, ax) * sstep(0.08, 0.28, y);
  const syl = Math.exp(-((y - yS) * (y - yS)) / (0.072 * 0.072)) * sstep(0.28, 0.42, ax);
  const sulDeep = Math.max(sstep(0.45, 0.94, e), syl, cen * 0.85);
  c.lerp(_cSulcus, 0.34 * sulDeep);
  const fis = Math.exp(-(x * x) / (0.075 * 0.075)) * sstep(-0.10, 0.35, y);
  const k = (1.0 + 0.07 * (ridge - 0.5) - 0.08 * e) * (0.94 + 0.08 * THREE.MathUtils.clamp((y + 0.7) / 1.8, 0, 1)) * (1 - 0.12 * fis);
  c.multiplyScalar(k);
}

function cerebellumFn(c, x, y, z) {
  const ax = Math.abs(x);
  const s = Math.sin(TAU * CBL_PH(ax, y, z));
  const e = Math.exp(-(s * s) / (0.36 * 0.36));
  const ridge = 1 - e;
  c.lerp(_cRidge, 0.56 * ridge);
  c.lerp(_cSulcus, 0.24 * e);
  c.multiplyScalar((1 - 0.18 * e) * (0.93 + 0.08 * sstep(-0.85, -0.35, y)));
}

function brainstemFn(c, x, y, z) {
  c.lerp(_cPonsTop, 0.52 * sstep(-0.66, -0.46, y));
  c.lerp(_cMedLow, 0.35 * sstep(-0.74, -1.04, y));
}

export default {
  id: 'brain',
  name: '大脑',
  en: 'BRAIN',
  detail: '1.33:1 卵圆端脑（贯通额枕极完整大脑纵裂 · 左右非对称饱满脑回与窄深 V 沟 · 显性中央沟与斜行外侧裂）· 细密横向叶片小脑 · 饱满脑桥与延髓锥体 · 严格贴壁嵌合的 Willis 环与椎-基底动脉 · 垂体',
  anchors: [
    { id: 'frontal', name: '额叶', p: [0.30, 0.44, 0.84] },
    { id: 'parietal', name: '顶叶', p: [0.42, 0.84, -0.34] },
    { id: 'temporal', name: '颞叶', p: [0.76, -0.16, 0.22] },
    { id: 'occipital', name: '枕叶', p: [0.22, 0.15, -1.00], n: [0, 0, -1] },
    { id: 'cerebellum', name: '小脑', p: [-0.38, -0.54, -0.74], n: [0, 0, -1] },
    { id: 'brainstem', name: '脑干', p: [0.0, -0.54, 0.36] },
    { id: 'mca-territory', name: '大脑中动脉供血区', p: [0.76, 0.24, 0.14] },
    { id: 'longitudinal-fissure', name: '大脑纵裂', p: [0.0, 0.90, 0.05], n: [0, 1, 0] },
    { id: 'circle-of-willis', name: '脑血管（Willis 环）', p: [0.18, -0.38, 0.34] },
    { id: 'pituitary', name: '垂体', p: [0.0, -0.38, 0.38] },
  ],
  build() {
    const g = new THREE.Group();

    // ---- 端脑（左右全脑非对称单一网格，step=0.036 控制在 ~145k 面且零镜像伪影） ----
    sdfMesh(g, cerebrumSdf, [-1.06, -0.70, -1.16], [1.06, 1.08, 1.12], 0.036, COL.cerebrum, {
      kind: 'cortex', varAmp: 0.045, varFreq: 2.6, occAmt: [0.28, 0.16], occDepth: [0.07, 0.20], name: 'cerebrum', fn: cortexFn,
    });

    // ---- 小脑（step=0.024 保证细密平行小脑叶纹 folia 清晰锐利，零混叠） ----
    sdfMesh(g, cerebellumSdf, [-0.80, -0.84, -0.90], [0.80, -0.22, -0.06], 0.024, COL.cerebellum, {
      kind: 'cortex', varAmp: 0.04, varFreq: 2.8, occAmt: [0.30, 0.18], occDepth: [0.07, 0.20], name: 'cerebellum', fn: cerebellumFn,
    });

    // ---- 脑干 ----
    sdfMesh(g, brainstemSdf, [-0.46, -1.16, -0.60], [0.46, -0.06, 0.42], 0.036, COL.pons, {
      kind: 'tissue', varAmp: 0.04, varFreq: 2.8, occAmt: [0.26, 0.15], occDepth: [0.07, 0.20], name: 'brainstem', fn: brainstemFn,
    });

    // ---- 脑底脑血管 Willis 环 + 椎-基底动脉（全部严格投影贴壁半嵌入脑干/脑底，彻底清零悬空牙签血管） ----
    const artBump = (t, a) => 1 + 0.025 * Math.sin(2 * a + 7 * t + 0.4);
    const artFn = (c, x, y, z) => {
      c.multiplyScalar(0.95 + 0.07 * sstep(-0.95, -0.35, y));
      c.lerp(new THREE.Color(COL.arteryHi), 0.24 * sstep(0.18, 0.40, z));
    };
    const vessel = (name, pts, radii, opts = {}) => addSweep(g, {
      pts, radii, color: COL.artery, kind: 'vessel',
      radial: opts.radial ?? 11, segT: opts.segT ?? 26,
      bump: artBump, varAmp: 0.04, fn: artFn, name,
      sdf: opts.sdf || brainHostSdf, projectDense: true, alignSdf: true,
      push: opts.push ?? 0.004,
      buryStart: opts.buryStart ?? 0.022,
      buryEnd: opts.buryEnd ?? 0.028,
      taperStart: opts.taperStart ?? 0.12,
      taperEnd: opts.taperEnd ?? 0.34,
    });

    // 椎动脉（紧贴延髓前外侧面上行汇合，起点自然潜入延髓底端）
    for (const sg of [1, -1]) {
      vessel(`vertebral-artery-${sg > 0 ? 'l' : 'r'}`,
        [[sg * 0.12, -1.00, 0.06], [sg * 0.09, -0.88, 0.14], [sg * 0.04, -0.76, 0.20], [0.0, -0.68, 0.28]],
        [0.024, 0.028, 0.028, 0.027], { sdf: brainstemSdf, push: 0.004, buryStart: 0.028, buryEnd: 0.012, taperEnd: 0.0 });
    }
    // 基底动脉（严格嵌于脑桥前正中基底沟）
    vessel('basilar-artery',
      [[0.0, -0.70, 0.26], [0.0, -0.58, 0.36], [0.0, -0.48, 0.37], [0.0, -0.38, 0.32], [0.0, -0.33, 0.26]],
      [0.032, 0.034, 0.034, 0.032, 0.026], { sdf: brainstemSdf, radial: 12, segT: 36, push: 0.004, buryStart: 0.016, buryEnd: 0.024, taperStart: 0.05, taperEnd: 0.20 });

    // 小脑前下动脉（紧贴脑桥腹外侧潜入小脑脚）
    for (const sg of [1, -1]) {
      vessel(`aica-${sg > 0 ? 'l' : 'r'}`,
        [[sg * 0.02, -0.54, 0.36], [sg * 0.14, -0.54, 0.34], [sg * 0.26, -0.52, 0.22]],
        [0.018, 0.015, 0.008], { sdf: brainstemSdf, radial: 9, segT: 18, push: 0.002, buryStart: 0.012, buryEnd: 0.026, taperEnd: 0.42 });
    }
    // 大脑后动脉（自基底动脉顶分出，沿大脑脚贴壁潜入枕叶底面）
    for (const sg of [1, -1]) {
      vessel(`pca-${sg > 0 ? 'l' : 'r'}`,
        [[sg * 0.02, -0.35, 0.28], [sg * 0.16, -0.35, 0.26], [sg * 0.30, -0.36, 0.16]],
        [0.024, 0.021, 0.012], { sdf: brainHostSdf, radial: 10, segT: 22, push: 0.003, buryStart: 0.012, buryEnd: 0.032, taperEnd: 0.44 });
    }
    // 大脑中动脉与前动脉（贴合脑底及外侧裂底缘潜入皮层）
    for (const sg of [1, -1]) {
      vessel(`mca-${sg > 0 ? 'l' : 'r'}`,
        [[sg * 0.14, -0.36, 0.32], [sg * 0.28, -0.34, 0.30], [sg * 0.44, -0.26, 0.24]],
        [0.026, 0.022, 0.012], { sdf: brainHostSdf, radial: 10, segT: 22, push: 0.003, buryStart: 0.018, buryEnd: 0.032, taperEnd: 0.44 });
      vessel(`aca-${sg > 0 ? 'l' : 'r'}`,
        [[sg * 0.14, -0.36, 0.32], [sg * 0.07, -0.34, 0.40], [sg * 0.02, -0.30, 0.48]],
        [0.022, 0.019, 0.011], { sdf: brainHostSdf, radial: 9, segT: 20, push: 0.003, buryStart: 0.014, buryEnd: 0.028, taperEnd: 0.40 });
    }

    // 垂体（紧凑嵌于脑桥前上方鞍区）
    addSphere(g, 0.074, [0.0, -0.38, 0.34], COL.pituitary, 'tissue', {
      seg: 20, segH: 14, scale: [1.0, 0.86, 0.88], varAmp: 0.04,
    }).name = 'pituitary';

    return g;
  },
};
